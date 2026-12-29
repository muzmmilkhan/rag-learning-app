#!/usr/bin/env bash
# Local development with hot reload: FastAPI on $API_PORT + Next.js dev server on $WEB_PORT.
set -euo pipefail
cd "$(dirname "$0")"
API_PORT="${API_PORT:-8010}"
WEB_PORT="${WEB_PORT:-3000}"

# This project installs only from the public registries (pypi.org, registry.npmjs.org).
unset UV_INDEX_URL UV_DEFAULT_INDEX UV_EXTRA_INDEX_URL NPM_CONFIG_REGISTRY
uv sync
(cd frontend && npm install --registry=https://registry.npmjs.org/)

trap 'kill 0' EXIT INT TERM
uv run uvicorn backend.main:app --reload --host 127.0.0.1 --port "$API_PORT" &
(cd frontend && BACKEND_URL="http://127.0.0.1:$API_PORT" npx next dev --port "$WEB_PORT") &
echo ""
echo "  RAG Learning Series → http://localhost:$WEB_PORT   (API docs: http://localhost:$API_PORT/api/docs)"
echo ""
wait
