#!/usr/bin/env bash
#
# 作業場所の `.env` を用意する。`pnpm env:init [<作業ツリー>]`。冪等。**値を出力しない**（出すのはポート番号だけ）。
#
#   本体のクローン: `.env` が無ければ `.env.example` から作る。ポートは雛形の既定値（8000・8080）のまま
#   worktree:       `.env` が無ければ本体の `.env`（無ければ `.env.example`）を写し、待受ポートをこの worktree の分に差し替える
#   どちらも:       APP_KEY が空なら `go run . key:generate` で書き込む（値は画面に出ない）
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

# `.env` の1つのキーを書き換える（無ければ末尾に足す）。値は出さない。権限は元のファイルのまま。
env_set() {
  local key="$1" value="$2" tmp
  tmp=$(mktemp) || return 1
  awk -v k="$key" -v v="$value" '
    index($0, k "=") == 1 { if (!done) print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' "$ENV" >"$tmp" && cat "$tmp" >"$ENV"
  rm -f "$tmp"
}

if [ ! -e "$ENV" ]; then
  src="$ROOT/.env.example"
  if wt_is_linked "$ROOT"; then
    main=$(wt_main_root "$ROOT") || exit 1
    [ -f "$main/.env" ] && src="$main/.env"
  fi
  [ -f "$src" ] || {
    say "${src} が無い"
    exit 1
  }
  cp "$src" "$ENV" || exit 1
  chmod 600 "$ENV"
  if [ "$src" = "$ROOT/.env.example" ]; then say ".env.example から .env を作った"; else say "本体の .env を写した"; fi
fi

if wt_is_linked "$ROOT"; then
  main=$(wt_main_root "$ROOT") || exit 1
  app=$(wt_env_get "$ENV" SERVER_PORT)
  reverb=$(wt_env_get "$ENV" REVERB_SERVER_PORT)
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
    env_set SERVER_PORT "$app" || exit 1
    env_set APP_URL "http://localhost:$app" || exit 1
    env_set REVERB_SERVER_PORT "$reverb" || exit 1
    env_set REVERB_PORT "$reverb" || exit 1
  fi
  say "待受ポート: アプリ ${app}・WebSocket ${reverb}"
fi

# WebSocket のサーバー（`go run . reverb:start`）は、資格情報が1つでも空だと起きない。手元だけで使う値なので
# 乱数で足りる（アプリと WebSocket のサーバーが同じ `.env` を読む）。本体の `.env` を写した worktree は本体と同じ値になる。
for key in REVERB_APP_ID REVERB_APP_KEY REVERB_APP_SECRET; do
  if ! grep -q "^${key}=" "$ENV" || grep -Eq "^${key}=(\"\"|'')?\$" "$ENV"; then
    value=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n') && [ -n "$value" ] && env_set "$key" "$value" || {
      say "${key} を作れなかった"
      exit 1
    }
    say "${key} を作った"
  fi
done

# 画面は部屋のチャンネルを購読して勝者を受け取る。`log`（雛形の昔の既定）のままだと購読が 403 で断られ、
# 再読み込みするまで何も出ない。
if grep -q '^BROADCAST_CONNECTION=log$' "$ENV"; then
  env_set BROADCAST_CONNECTION reverb || exit 1
  say "BROADCAST_CONNECTION を log から reverb に直した"
fi

if ! grep -q '^APP_KEY=..*' "$ENV"; then
  if [ "${ENV_INIT_SKIP_KEY:-}" = "1" ]; then
    say "APP_KEY が空（ENV_INIT_SKIP_KEY=1 なので作らなかった）"
  elif (cd "$ROOT" && go run . key:generate) >/dev/null 2>&1; then
    say "APP_KEY を作った"
  else
    say "APP_KEY を作れなかった。中で \`go run . key:generate\` を流す"
    exit 1
  fi
fi
exit 0
