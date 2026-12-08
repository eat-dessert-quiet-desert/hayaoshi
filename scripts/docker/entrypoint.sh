#!/bin/sh
# コンテナの入口。秘密の値を /data（ボリューム）から読み込んでから、アプリのバイナリに引数を渡す。
#
# 秘密（APP_KEY・REVERB_APP_SECRET）はイメージにもリポジトリにも置かず、最初の起動で作ってボリュームに残す。
# DB と同じボリュームなので、コンテナを作り直しても DB の中のセッションと鍵が食い違わない。
# 作るのは compose の migrate（ほかのサービスはその完了を待つ）なので、同時に2つが作ることはない。
set -eu

secrets=/data/secrets.env

if [ ! -s "$secrets" ]; then
  umask 077
  # 代入に分けるのは、作り損ねたら set -e でここで止めるため（空の鍵をボリュームに残さない）。
  # 配信の設定は秘密が揃っていないとアプリが起きないので、鍵を作る間だけ外す。
  reverb_secret=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  app_key=$(BROADCAST_CONNECTION=log /app/app key:generate --show)
  if [ -z "$app_key" ] || [ -z "$reverb_secret" ]; then
    echo 'entrypoint: 秘密の値を作れなかった' >&2
    exit 1
  fi
  printf 'APP_KEY=%s\nREVERB_APP_SECRET=%s\n' "$app_key" "$reverb_secret" >"$secrets.tmp"
  mv "$secrets.tmp" "$secrets"
fi

set -a
. "$secrets"
set +a

exec /app/app "$@"
