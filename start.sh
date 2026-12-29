#!/usr/bin/env bash
# Production-style local run: build the frontend once, serve everything from FastAPI.
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8080}"

unset UV_INDEX_URL UV_DEFAULT_INDEX UV_EXTRA_INDEX_URL NPM_CONFIG_REGISTRY
uv sync
(cd frontend && npm install --registry=https://registry.npmjs.org/ && npm run build)
echo ""
echo "  RAG Learning Series → http://localhost:$PORT${BASE_PATH:-}/"
echo ""
exec uv run uvicorn backend.main:app --host 127.0.0.1 --port "$PORT"
