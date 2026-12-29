# syntax=docker/dockerfile:1
#
# One container for Google Cloud Run: Next.js is exported to static files and served by
# FastAPI (uvicorn) on $PORT, which Cloud Run sets (8080 by default).
#
# Every dependency comes from a public registry:
#   base images  -> Docker Hub (docker.io/library/*)
#   npm packages -> registry.npmjs.org (the URLs pinned in frontend/package-lock.json)
#   Python       -> pypi.org / files.pythonhosted.org (the URLs pinned in uv.lock)
ARG NODE_IMAGE=docker.io/library/node:26-slim
ARG PYTHON_IMAGE=docker.io/library/python:3.12-slim

# ---- 1. Frontend: Next.js static export --------------------------------------
FROM ${NODE_IMAGE} AS frontend
# Optional URL prefix, e.g. --build-arg BASE_PATH=/learn. Leave empty on Cloud Run.
ARG BASE_PATH=""
ENV NPM_CONFIG_REGISTRY=https://registry.npmjs.org/ \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NEXT_TELEMETRY_DISABLED=1 \
    BASE_PATH=${BASE_PATH}
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
COPY frontend/scripts/check-native-deps.mjs ./scripts/
# The lockfile pins the native compilers (TypeScript 7, Next.js SWC, Tailwind) for every
# platform. Name the target platform explicitly, retry slow downloads, then check that
# the native packages really arrived (npm skips a failed optional download silently).
RUN npm ci --registry=https://registry.npmjs.org/ \
        --os=linux --cpu="$(node -p process.arch)" --libc=glibc \
        --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 \
        --no-audit \
 && node scripts/check-native-deps.mjs
COPY frontend/ ./
RUN npm run build

# ---- 2. Backend dependencies (public PyPI) -----------------------------------
FROM ${PYTHON_IMAGE} AS backend
ENV PIP_INDEX_URL=https://pypi.org/simple \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    UV_DEFAULT_INDEX=https://pypi.org/simple \
    UV_PYTHON_DOWNLOADS=never \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy
RUN pip install --no-cache-dir --index-url https://pypi.org/simple "uv==0.14.0"
WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
# --frozen installs exactly what uv.lock pins (all files.pythonhosted.org URLs).
RUN uv sync --frozen --no-dev

# ---- 3. Runtime ---------------------------------------------------------------
FROM ${PYTHON_IMAGE}
ARG BASE_PATH=""
RUN useradd --create-home --uid 10001 appuser
WORKDIR /app
COPY --from=backend /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    STATIC_DIR=/app/static \
    BASE_PATH=${BASE_PATH} \
    PORT=8080
COPY backend/ ./backend/
COPY --from=frontend /app/frontend/out ./static/
USER appuser
EXPOSE 8080
# exec: uvicorn becomes PID 1 and receives Cloud Run's SIGTERM for a clean shutdown.
# --proxy-headers: trust Cloud Run's X-Forwarded-Proto so redirects stay on https.
CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port \"${PORT}\" --workers \"${WEB_CONCURRENCY:-1}\" --proxy-headers --forwarded-allow-ips='*' --no-server-header"]
