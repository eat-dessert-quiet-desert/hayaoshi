#!/usr/bin/env bash
#
# 作業場所の `.env` を用意する。`pnpm env:init [<作業ツリー>]`。冪等。**値を出力しない**（出すのはポート番号だけ）。
#
#   本体のクローン: `.env` が無ければ `.env.example` から作る。ポートは雛形の既定値（8000・8080）のまま
#   worktree:       `.env` が無ければ本体の `.env`（無ければ `.env.example`）を写し、待受ポートをこの worktree の分に差し替える
#   どちらも:       APP_KEY が空なら `go run . key:generate --show` で生成し、ほかの更新と一緒に保存する（値は画面に出ない）
#                   WebSocket の資格情報（REVERB_APP_ID・REVERB_APP_KEY・REVERB_APP_SECRET）が空なら乱数で埋める
#                   BROADCAST_CONNECTION が雛形の昔の既定（log）のままなら reverb に直す
#
# なぜスクリプトが要るか:
#   秘密のファイルはエージェントから読めないようにしてある（settings.json の deny と
#   .claude/hooks/checks/secret-files.ts）。**読み取りを塞ぐと書き込みも塞がる**ので、エージェントは
#   `.env` を写せず、ポートも書き換えられない。この1本だけを通り道にする。
#
# 安全の決まり:
#   1. 値を出力しない。出すのはファイル名とポート番号だけ
#   2. 既にある `.env` は丸ごと上書きしない。worktree で差し替えるのは待受ポートのキー（WT_PORT_KEYS）と APP_URL だけ。
#      ほかに書くのは、空のキーを埋めるときと、BROADCAST_CONNECTION の log → reverb だけ
#   3. 割り当て済みのポート（範囲の中で、ほかの worktree と重ならない）は付け直さない
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$HERE/lib.sh"

say() { echo "env:init: $*" >&2; }

ROOT=$(cd "${1:-$PWD}" && pwd -P) || exit 2
ROOT=$(git -C "$ROOT" rev-parse --show-toplevel) || exit 2
ENV="$ROOT/.env"

# 同じ設定の初期化と、ほかの worktree のポート予約を一続きで扱う。
. "$HERE/../lib/single-run.sh"
single_run_lock hayaoshi-worktree-ports >&2 || exit 1
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
# 別の worktree の設定を指すリンクを、置換したり参照先ごと書き換えたりしない。
if [ -L "$ENV" ]; then
  say ".env がシンボリックリンクです。この作業場所専用の通常ファイルにコピーしてから env:init をやり直してください"
  exit 1
fi

linked=""
if wt_is_linked "$ROOT"; then
  linked=1
  main=$(wt_main_root "$ROOT") || exit 1
fi

source_file="$ENV"
if [ ! -e "$ENV" ]; then
  source_file="$ROOT/.env.example"
  if [ -n "$linked" ] && [ -f "$main/.env" ]; then source_file="$main/.env"; fi
  [ -f "$source_file" ] || { say "${source_file} が無い"; exit 1; }
fi

changes=""
set_key() { changes+="$1=$2"$'\n'; }

if [ -n "$linked" ]; then
  app=$(wt_env_get "$source_file" SERVER_PORT)
  reverb=$(wt_env_get "$source_file" REVERB_SERVER_PORT)
  used=" $(wt_used_ports "$main" "$ROOT" | tr '\n' ' ') "
  keep=""
  case "$app" in '' | *[!0-9]*) ;; *)
    if [ "$app" -ge "$WT_APP_PORT_BASE" ] && [ "$app" -lt $((WT_APP_PORT_BASE + WT_PORT_SLOTS)) ] &&
      [ "$reverb" = "$((app - WT_APP_PORT_BASE + WT_REVERB_PORT_BASE))" ]; then
      case "$used" in *" $app "* | *" $reverb "*) ;; *) keep=1 ;; esac
    fi
    ;;
  esac
  if [ -z "$keep" ]; then
    offset=$(wt_pick_offset "$main" "$ROOT") || {
      say "空いている待受ポートが範囲（${WT_APP_PORT_BASE}〜 と ${WT_REVERB_PORT_BASE}〜 の ${WT_PORT_SLOTS} 個）に無い。使っていない worktree を消す（pnpm wt:rm）"
      exit 1
    }
    app=$((WT_APP_PORT_BASE + offset))
    reverb=$((WT_REVERB_PORT_BASE + offset))
    set_key SERVER_PORT "$app"
    set_key APP_URL "http://localhost:$app"
    set_key REVERB_SERVER_PORT "$reverb"
    set_key REVERB_PORT "$reverb"
  fi
fi

needs_value() {
  ! grep -q "^$1=" "$source_file" || grep -Eq "^$1=(\"\"|'')?\$" "$source_file"
}

for key in REVERB_APP_ID REVERB_APP_KEY REVERB_APP_SECRET; do
  if needs_value "$key"; then
    value=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n') && [ -n "$value" ] || {
      say "${key} を作れなかった"
      exit 1
    }
    set_key "$key" "$value"
  fi
done

if grep -q '^BROADCAST_CONNECTION=log$' "$source_file"; then
  set_key BROADCAST_CONNECTION reverb
fi

if needs_value APP_KEY; then
  if [ "${ENV_INIT_SKIP_KEY:-}" = "1" ]; then
    say "APP_KEY が空（ENV_INIT_SKIP_KEY=1 なので作らなかった）"
  else
    # 鍵の長さは雛形または元の設定の暗号方式に合わせる。変更途中の設定を Go に書かせない。
    cipher=$(wt_env_get "$source_file" APP_CIPHER) || exit 1
    value=$(cd "$ROOT" && APP_CIPHER="${APP_CIPHER:-$cipher}" BROADCAST_CONNECTION=log go run . key:generate --show 2>/dev/null) && [ -n "$value" ] || {
      say "APP_KEY を作れなかった。設定を確かめて env:init をやり直す"
      exit 1
    }
    set_key APP_KEY "$value"
  fi
fi

if [ -n "$changes" ] || [ "$source_file" != "$ENV" ]; then
  tmp=$(mktemp "${ENV}.tmp.XXXXXX") || exit 1
  trap 'rm -f "$tmp"; single_run_release' EXIT
  # 秘密を含む差分は引数に載せない。同一ディレクトリで変換を終え、最後の rename でまとめて公開する。
  printf '%s' "$changes" | awk '
    FILENAME == "-" {
      key = substr($0, 1, index($0, "=") - 1)
      updates[key] = $0
      keys[++count] = key
      next
    }
    {
      key = substr($0, 1, index($0, "=") - 1)
      if (key in updates) {
        if (!written[key]++) print updates[key]
      } else print
    }
    END {
      for (i = 1; i <= count; i++) if (!written[keys[i]]) print updates[keys[i]]
    }
  ' - "$source_file" >"$tmp" || exit 1
  if [ "$source_file" = "$ENV" ]; then
    # stat は GNU と BSD で書式の指定が異なる。
    mode=$(stat -c '%a' "$ENV" 2>/dev/null) || mode=$(stat -f '%Lp' "$ENV") || exit 1
    chmod "$mode" "$tmp" || exit 1
  fi
  mv -f "$tmp" "$ENV" || exit 1

  if [ "$source_file" != "$ENV" ]; then
    if [ "$source_file" = "$ROOT/.env.example" ]; then say ".env.example から .env を作った"; else say "本体の .env を写した"; fi
  fi
  if [[ $changes == *BROADCAST_CONNECTION=reverb* ]]; then say "BROADCAST_CONNECTION を log から reverb に直した"; fi
fi
if [ -n "$linked" ]; then say "待受ポート: アプリ ${app}・WebSocket ${reverb}"; fi
exit 0
