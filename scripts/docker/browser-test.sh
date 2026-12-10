#!/usr/bin/env bash
# 隔離した Compose プロジェクトで製品イメージと空の DB を使う。
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
project=$(mktemp -d "${TMPDIR:-/tmp}/hayaoshi-browser-XXXXXXXX")
export BROWSER_BUILD_CONTEXT="$root"
unset COMPOSE_PROJECT_NAME COMPOSE_FILE
cp "$root/compose.yaml" "$project/compose.yaml"
cat >"$project/compose.override.yaml" <<'YAML'
x-build: &build
    build:
        context: ${BROWSER_BUILD_CONTEXT}
    image: ${BROWSER_IMAGE}
services:
    migrate: *build
    app:
        <<: *build
        healthcheck:
            start_interval: 1s
        ports: !override
            - "127.0.0.1:${SERVER_PORT}:8000"
    queue: *build
    reverb:
        <<: *build
        ports: !override
            - "127.0.0.1:${REVERB_SERVER_PORT}:8080"
YAML
export BROWSER_IMAGE="hayaoshi-browser:$(basename "$project" | tr '[:upper:]' '[:lower:]')"
cd "$project"
cleanup() {
    cd "$project"
    docker compose down -v --rmi all >/dev/null
    rm -f "$project/compose.yaml" "$project/compose.override.yaml"
    rmdir "$project"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
ports=$(python3 - <<'PY'
from socket import socket
with socket() as app, socket() as ws:
    for s in (app, ws):
        s.bind(('127.0.0.1', 0))
    print(app.getsockname()[1], ws.getsockname()[1])
PY
)
read -r SERVER_PORT REVERB_SERVER_PORT <<<"$ports"
export SERVER_PORT REVERB_SERVER_PORT
export APP_URL="http://127.0.0.1:$SERVER_PORT"
export REVERB_APP_KEY=browser-test
docker compose build migrate
docker compose up -d --no-build --wait --wait-timeout 90

cd "$root"
BROWSER_TEST_URL="$APP_URL" pnpm exec vp test run --project browser
