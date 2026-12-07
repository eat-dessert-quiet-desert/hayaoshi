#!/usr/bin/env bash
#
# worktree を**使える状態にする**。`pnpm wt:setup [<worktree のパス>]`。冪等。
#
#   1. `pnpm install --frozen-lockfile`（重い工程の列に並ぶ。husky の prepare が .husky/_ を作る）
#   2. `go mod download`（Go のモジュールはマシンで1つのキャッシュを共有する）
#   3. `.env` を用意し、待受ポートをこの worktree の分にする（env-init.sh）
#   4. git がこの worktree で husky のフック（pull 後の post-merge）を見つけられるかを確かめる
#
# 手元の SQLite は作業場所の中（storage/database.sqlite）に `go run . migrate` で作るので、ここでは何もしない。
#
# create.sh から呼ぶ。フックを通らずに作った worktree（手で git worktree add した）でも、これを1回流せば同じ状態になる。
# **stdout には何も出さない**（WorktreeCreate フックは stdout を worktree のパスとして読む）。経過はすべて stderr へ。
#
# 呼ぶのは本体に置いたこのスクリプト（フックは $CLAUDE_PROJECT_DIR から走る）。worktree 側のブランチが古くて
# この仕組みを持っていなくても揃えられるように、用意はこちら側の道具で行う。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$HERE/lib.sh"

DIR="$(cd "${1:-$PWD}" && pwd -P)"
DIR="$(git -C "$DIR" rev-parse --show-toplevel)"

say() { echo "wt:setup: $*" >&2; }

if ! wt_is_linked "$DIR"; then
  say "${DIR} は本体のクローン（worktree ではない）。本体では \`pnpm install\` だけを流す"
  exit 1
fi

say "pnpm install --frozen-lockfile（${DIR}）"
(cd "$DIR" && bash "$HERE/../with-lock.sh" pnpm install --frozen-lockfile --prefer-offline) >&2

say "go mod download"
(cd "$DIR" && bash "$HERE/../with-lock.sh" go mod download) >&2

bash "$HERE/env-init.sh" "$DIR" >&2

hooks=$(git -C "$DIR" rev-parse --path-format=absolute --git-path hooks)
if [ ! -x "$hooks/post-merge" ]; then
  say "git のフックが ${hooks}/post-merge に無い（husky の prepare が走っていない）。中で \`pnpm install\` をやり直す"
  exit 1
fi

say "できた: ${DIR}（中で \`go run . migrate\` のあと \`pnpm dev\`）"
