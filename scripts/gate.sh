#!/usr/bin/env bash
# 品質ゲート。CI（.github/workflows/ci.yml の quality-gate）と、手元で任意に叩く `pnpm gate` が同じこれを回す。
# 入口を1本にしているのは、CI と手元で工程がずれないようにするため。工程を足すときはここに足す。
# git のフックからは呼ばない（push の前には回さない。必須の検査は PR と merge queue の CI が持つ）。
#
# ## 手元では1本ずつ（scripts/lib/single-run.sh）
#
# 複数の worktree で同時に回すと、1本ずつ回すより遅くなりマシンが唸るので、ゲート全体を重い工程の列に並ばせる
# （CI は並ぶ相手がいないので並ばない）。中で呼ぶ build・test などは入れ子なので待たない。
#
# ## レーン（並列）
#
#   A: types:check → check → build   … tsc・Vite Plus の lint と fmt（型情報つき）・Vite のビルド
#   B: test → test:shell              … node の層と、フック・このスクリプトをシェルごと起こす層
#   C: lockfile → go:fmt → go:vet → test:go → go:vuln … Go の層。lockfile は誰とも競合しないので先頭に置く
#   D: docker:build → test:browser     … イメージと実配信のブラウザテスト
#
# ## 落ちたときの出し方
#
# 各工程の出力は一旦ログへ溜め、落ちた工程の分だけまとめて出す（並列だと混ざって読めない）。
# レーンの中でも先に落ちた工程で打ち切らない。1回で全部の失敗を見せる方が、やり直しの回数が減る。
set -uo pipefail
cd "$(dirname "$0")/.."

# devEngines.runtime で入れた Node（.nvmrc と同じメジャー）を先に使う。
export PATH="$PWD/node_modules/.bin:$PATH"
. scripts/lib/gate-node.sh
check_node_major .nvmrc || exit 1

# ゲート全体を重い工程の列に並ばせる。レーンの trap より前に取る（取った後の INT / TERM は stop_lanes が抜けて、
# 抜けるときにロックが外れる）。
if [ -z "${CI:-}" ]; then
  . scripts/lib/single-run.sh
  single_run_lock "$SINGLE_RUN_HEAVY"
  [ "$SINGLE_RUN_WAITED" -eq 0 ] || printf '順番待ち %d秒 のあとに始める\n' "$SINGLE_RUN_WAITED"
fi

GATE_PID=$$

# 止められたら（Ctrl-C・kill・端末を閉じた）、まだ走っているレーンのプロセスグループを止めてから抜ける。
# bash の trap は抜けないので、何もしないと親だけ終わってレーンが走り続ける。
stop_lanes() {
  trap - INT TERM HUP
  echo
  echo "品質ゲートを止めた。レーンを止めてから抜ける"
  local running pid
  running=$(jobs -pr)
  for pid in $running; do
    kill -TERM -- "-$pid" 2>/dev/null
  done
  wait 2>/dev/null
  exit "$1"
}
trap 'stop_lanes 130' INT
trap 'stop_lanes 143' TERM
trap 'stop_lanes 129' HUP

# 親が trap を経ずに死んだとき（kill -9）に、自分のレーンのグループを止める見張り。
guard_lane() {
  (
    while kill -0 "$GATE_PID" 2>/dev/null; do sleep 2; done
    kill -TERM 0 2>/dev/null
  ) &
}

LOGDIR=$(mktemp -d "${TMPDIR:-/tmp}/hayaoshi-gate.XXXXXX")
STARTED=$(date +%s)
. scripts/lib/gate-step.sh

echo "品質ゲート（4レーン並列）"

# 各レーンを自分のプロセスグループで起こす（set -m）。止めるときに pnpm → node → vitest のワーカーまでまとめて止めるため。
# set -m の下では背景のジョブの標準入力が端末のままなので、</dev/null で起こす（端末を読むと止まる）。
set -m
lanes=""

(
  guard_lane
  rc=0
  step types:check pnpm run types:check || rc=1
  step check pnpm run check || rc=1
  step build pnpm run build || rc=1
  exit $rc
) </dev/null &
lanes="$lanes $!"

(
  guard_lane
  rc=0
  step test pnpm run test || rc=1
  step test:shell pnpm run test:shell || rc=1
  exit $rc
) </dev/null &
lanes="$lanes $!"

(
  guard_lane
  rc=0
  # package.json と pnpm-lock.yaml が食い違っていないか（node_modules には触らない）。
  step lockfile pnpm install --lockfile-only --frozen-lockfile --ignore-scripts || rc=1
  step go:fmt pnpm run go:fmt || rc=1
  step go:vet pnpm run go:vet || rc=1
  step test:go pnpm run test:go || rc=1
  step go:vuln pnpm run go:vuln || rc=1
  exit $rc
) </dev/null &
lanes="$lanes $!"

(
  guard_lane
  rc=0
  step docker:build pnpm run docker:build || rc=1
  step test:browser pnpm run test:browser || rc=1
  exit $rc
) </dev/null &
lanes="$lanes $!"
set +m

failed=0
for pid in $lanes; do
  wait "$pid" || failed=1
done

total=$(($(date +%s) - STARTED))

if [ "$failed" -eq 0 ]; then
  rm -rf "$LOGDIR"
  printf '品質ゲートを通過（%d秒）\n' "$total"
  exit 0
fi

echo
printf '品質ゲートで落ちた工程がある（%d秒）。ログ: %s\n' "$total" "$LOGDIR"
for rcfile in "$LOGDIR"/*.rc; do
  [ -f "$rcfile" ] || continue
  [ "$(cat "$rcfile")" = "0" ] && continue
  name=$(basename "$rcfile" .rc)
  echo
  echo "──── $name ────"
  cat "$LOGDIR/$name.log"
done
exit 1
