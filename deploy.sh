#!/usr/bin/env bash
# Build on Google Cloud Build from this folder and deploy to Cloud Run.
#
#   ./deploy.sh                          # uses your gcloud default project
#   PROJECT_ID=my-proj REGION=europe-west1 ./deploy.sh
#
# Cloud Build reads the Dockerfile, so the image is built on Google's linux/amd64
# builders and pulls only from Docker Hub, registry.npmjs.org and pypi.org.
set -euo pipefail
cd "$(dirname "$0")"

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-rag-learning}"
if [[ -z "$PROJECT_ID" ]]; then
  echo "Set PROJECT_ID or run: gcloud config set project <your-project-id>" >&2
  exit 1
fi

echo "Deploying $SERVICE to Cloud Run (project $PROJECT_ID, region $REGION)…"
gcloud run deploy "$SERVICE" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --source . \
  --allow-unauthenticated \
  --port 8080 \
  --cpu 1 \
  --memory 512Mi \
  --concurrency 80 \
  --min-instances 0 \
  --max-instances 3 \
  --cpu-boost \
  ${EXTRA_FLAGS:-}
