#!/usr/bin/env bash
#
# 古いセキュリティパッチの Node で品質ゲートが通るのを防ぐ。呼ぶ側で source する。
check_node_version() {
  local want have
  want=$(cat "$1") || return 1
  have=$(node -v 2>/dev/null)
  if [ -z "$want" ] || [ "$have" != "v$want" ]; then
    echo "Node の版が違う（必要: ${want:-?} / 実行中: ${have:-なし}）。pnpm install で node_modules/.bin/node を入れ直す。" >&2
    return 1
  fi
}
