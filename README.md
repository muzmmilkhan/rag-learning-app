# RAG Learning Series: interactive edition

A story-driven web app for learning Retrieval-Augmented Generation, built from
`rag_learning_series.html`. **RAG the librarian**, an animated narrator, tells each
lesson's story out loud while live architecture diagrams play step by step.

- **Frontend:** Next.js 16 (App Router, static export), Tailwind CSS 4, Motion (animation), Mermaid 13 (diagrams)
- **Backend:** FastAPI. Parses the course HTML and serves lessons, quizzes and an "Ask RAG" retrieval API
- **Packages:** public registries only (`registry.npmjs.org`, `pypi.org`, Docker Hub images)

## Run it

```bash
./dev.sh      # hot reload: http://localhost:3000 (API on :8010)
./start.sh    # production-style, one server: http://localhost:8080
```

Needs `uv` and Node 20+. Both scripts unset any registry mirror environment
variables, so installs always come from the public registries.

Tests: `uv run pytest`

## What's inside

| Page | What you do there |
|---|---|
| **Journey** (`/`) | All 7 phases and 28 lessons, your XP, level and streak. Click RAG to hear her. |
| **Lesson** (`/learn?id=…`) | 🎬 *Story*: RAG narrates it, with expressions, gestures and lip-sync, and walks the architecture diagram hop by hop · 🧠 *Learn*: concept cards, each with "Listen" · 🏗️ *Architecture*: Lightweight / GCP / AWS / Azure diagrams with "Play flow" · 🎯 *Practice*: flip flashcards and a quiz · ⚡ *Recap*: mental hook, then mark the lesson complete |
| **Ask RAG** (`/ask`) | Ask anything about the course and watch the real pipeline: query rewrite → BM25 retrieval → re-rank → grounded answer, with sources. No LLM. |
| **Quiz Arena** (`/quiz`) | Ten mixed questions from every lesson, new each round. |

Progress (XP, completed lessons, learned cards) is kept in the browser's `localStorage`.

## The narrator

`frontend/src/components/narrator/` contains everything about RAG:

- `Narrator.tsx`: the SVG character. Props: `mood` (neutral, happy, excited, thinking,
  worried, surprised, explaining, proud, searching), `gesture` (rest, wave, point, chin,
  raise, book) and `speaking`. She floats, blinks, follows the cursor, lip-syncs, and opens her book.
- `mood.ts`: picks a mood and gesture for each line of the story (`cueFor`). Tune the rules here.
- `SpeechProvider.tsx`: the voice. It uses the browser's built-in Web Speech API, with voice, speed
  and mute settings. Without a voice, the text still plays as a timed typewriter.
- `SpeechBubble.tsx`: the typewriter speech bubble.

The story scenes for a lesson are built in `components/StoryPlayer.tsx` (`buildFrames`).

## Content

`backend/content/rag_learning_series.html` is the single source of truth. Replace it
with an updated export and restart. `backend/content.py` turns it into phases, topics,
sections, narration beats, diagram flows and interview Q&A. Only the standard library is used.

## API

`/api/course`, `/api/topics/{id}`, `/api/quiz?topic=&count=&seed=`, `POST /api/ask`,
`/api/search?q=`, `/health`. Interactive docs are at `/api/docs`.

## Deploying to Google Cloud Run

The `Dockerfile` builds a single container. Next.js is exported to static files and served by
FastAPI on `$PORT`, which Cloud Run sets to 8080. No database or secrets are needed.

### 1. Test the container locally (optional, Docker Desktop)

```bash
docker info --format '{{.RegistryConfig.Mirrors}}'   # should print [] (no registry mirror)
docker build -t rag-learning .
docker run --rm -d -p 8081:8080 --name rag-learning-test rag-learning
```

Open http://localhost:8081. A quick check from the terminal:

```bash
curl -s http://localhost:8081/health          # {"status":"ok","topics":28}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8081/
docker stop rag-learning-test                  # removes the test container
```

On an Apple Silicon Mac this builds an arm64 image, which is fine for testing. Cloud Run needs
amd64, and step 3 builds that on Google's machines. To build the exact amd64 image locally
(slower, emulated): `docker buildx build --platform linux/amd64 -t rag-learning:amd64 .`

### 2. One-time Google Cloud setup

1. Install the gcloud CLI: https://cloud.google.com/sdk/docs/install
2. Use a Google Cloud project with billing enabled. Then, in your terminal:

```bash
gcloud auth login
gcloud config set project <your-project-id>
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

### 3. Deploy

```bash
./deploy.sh                                   # region us-central1, service "rag-learning"
REGION=europe-west1 SERVICE=rag ./deploy.sh   # or pick your own region and name
```

`deploy.sh` runs `gcloud run deploy --source .`. The source is uploaded (`.gcloudignore`
leaves out `node_modules`, `.venv` and build output), and Cloud Build builds the image from the
`Dockerfile` on linux/amd64. Settings: 1 CPU, 512 MiB, 0–3 instances. It scales to zero when idle.
The first deploy asks to create an Artifact Registry repository (`cloud-run-source-deploy`).
Answer **Y**. When it finishes, it prints the service URL (`https://rag-learning-….run.app`).

The service is public (`--allow-unauthenticated`). To keep it private, run:
`EXTRA_FLAGS=--no-allow-unauthenticated ./deploy.sh`

### 4. After deploying

```bash
URL=$(gcloud run services describe rag-learning --region us-central1 --format='value(status.url)')
curl -s "$URL/health"                                          # {"status":"ok","topics":28}
gcloud run services logs read rag-learning --region us-central1   # recent logs
```

- **Update the app:** change the code and run `./deploy.sh` again. Each deploy creates a new revision.
- **Remove it:** `gcloud run services delete rag-learning --region us-central1`

### Troubleshooting

| Problem | Fix |
|---|---|
| Build stops with `npm did not install: @typescript/typescript-linux-…` | npm dropped a download on a slow network (it skips failed optional packages silently). Re-run the build. `frontend/scripts/check-native-deps.mjs` makes the build fail early with this message instead of a confusing error later. |
| `exec format error` on Cloud Run | The image was built for arm64. Deploy with `./deploy.sh` (it builds amd64), or build locally with `--platform linux/amd64`. |
| Port 8081 already in use | Pick another one: `docker run … -p 8090:8080 …` |
| Packages come from a mirror | `docker info --format '{{.RegistryConfig.Mirrors}}'` should print `[]`. Remove any mirror in Docker Desktop → Settings → Docker Engine. |

### Open registries only

| What | Where it comes from | Pinned by |
|---|---|---|
| Base images | Docker Hub: `docker.io/library/node:26-slim`, `docker.io/library/python:3.12-slim` | `Dockerfile` |
| npm packages | `registry.npmjs.org` | `frontend/package-lock.json` (`npm ci`) plus `frontend/.npmrc` |
| Python packages | `pypi.org` / `files.pythonhosted.org` | `uv.lock` (`uv sync --frozen`) plus `[[tool.uv.index]]` in `pyproject.toml` |
| uv itself | `pypi.org` | `pip install --index-url https://pypi.org/simple uv==0.14.0` |

Inside the build, each install step also passes the public registry explicitly. A mirror
configured on the build machine can't take over. If you build locally, check that Docker Desktop
has no registry mirror configured: `docker info --format '{{.RegistryConfig.Mirrors}}'` should print `[]`.

### Serving under a sub-path (optional)

By default the app is served at `/`. To serve it under a prefix, for example behind a load balancer
at `/learn/`, build with `docker build --build-arg BASE_PATH=/learn …`. The same value then reaches
both the Next.js build and FastAPI. Locally: `BASE_PATH=/learn ./start.sh`.
