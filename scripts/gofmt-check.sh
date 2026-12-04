#!/usr/bin/env bash
#
# Go のファイルが gofmt 済みかを確かめる（書き換えない）。`pnpm go:fmt`。直すのは `gofmt -w <ファイル>`。
#
# 対象は git が追う・追う予定の *.go だけ（.gitignore のものと worktree の写しは見ない）。
# `gofmt -l .` にしないのは、.claude/worktrees/ の中の別ブランチの写しまで降りるため。
set -uo pipefail
cd "$(dirname "$0")/.."

files=()
while IFS= read -r f; do
  [ -f "$f" ] && files+=("$f")
done < <(git ls-files -co --exclude-standard -- '*.go')

[ "${#files[@]}" -gt 0 ] || exit 0

out=$(gofmt -l "${files[@]}") || exit 1
if [ -n "$out" ]; then
  echo "gofmt で整形されていない（\`gofmt -w <ファイル>\` で直す）:"
  printf '%s\n' "$out"
  exit 1
fi
