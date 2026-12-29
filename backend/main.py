"""FastAPI backend for the RAG Learning Series.

Serves the course API under ``{BASE_PATH}/api`` and, in production, the
statically exported Next.js frontend from the same process.
"""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, Query, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.content import load_course
from backend.quiz import build_quiz
from backend.search import SearchEngine

# Optional URL prefix (e.g. "/learn"). Cloud Run serves at the root, so it is normally
# empty. It must match the BASE_PATH the frontend was built with.
BASE_PATH = os.environ.get("BASE_PATH", "").rstrip("/")
HERE = Path(__file__).resolve().parent
CONTENT_PATH = Path(os.environ.get("RAG_CONTENT_PATH", HERE / "content" / "rag_learning_series.html"))

course = load_course(CONTENT_PATH)
engine = SearchEngine(course)

app = FastAPI(
    title="RAG Learning Series API",
    version="1.0.0",
    docs_url=f"{BASE_PATH}/api/docs",
    openapi_url=f"{BASE_PATH}/api/openapi.json",
    redoc_url=None,
)

app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith(f"{BASE_PATH}/_next/static/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # content-hashed
    elif response.headers.get("content-type", "").startswith("text/html"):
        response.headers["Cache-Control"] = "no-cache"
    return response


# Local development only: lets `next dev` on :3000 call this API directly if you
# prefer that over the dev proxy. Never set in production.
if os.environ.get("DEV_CORS_ORIGINS"):
    from fastapi.middleware.cors import CORSMiddleware

    app.add_middleware(CORSMiddleware, allow_origins=os.environ["DEV_CORS_ORIGINS"].split(","),
                       allow_methods=["*"], allow_headers=["*"])

api = APIRouter(prefix="/api")


@app.get(f"{BASE_PATH}/health", include_in_schema=False)
@api.get("/health")
def health() -> dict:
    return {"status": "ok", "topics": len(course.topics)}


@api.get("/course")
def get_course() -> dict:
    """Phases and topic summaries, in series order."""
    return course.outline()


@api.get("/topics/{topic_id}")
def get_topic(topic_id: str) -> dict:
    """One lesson: sections (with narration beats and diagrams), Q&A, neighbours."""
    topic = course.topic_detail(topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail=f"No topic called {topic_id!r}")
    return topic


@api.get("/quiz")
def get_quiz(
    topic: str | None = Query(None, description="Limit to one topic id; omit for a mixed quiz"),
    count: int = Query(6, ge=1, le=30),
    seed: int | None = Query(None, description="Same seed, same quiz"),
) -> dict:
    if topic and topic not in course.by_id:
        raise HTTPException(status_code=404, detail=f"No topic called {topic!r}")
    return {"questions": build_quiz(course, topic, count, seed)}


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    top_k: int = Field(3, ge=1, le=6)


@api.post("/ask")
def ask(req: AskRequest) -> dict:
    """Run the course's own retrieval pipeline and return every stage."""
    return engine.ask(req.question.strip(), top_k=req.top_k)


@api.get("/search")
def search(q: str = Query(..., min_length=1, max_length=200), limit: int = Query(8, ge=1, le=25)) -> dict:
    return {"query": q, "results": engine.search(q, limit)}


app.include_router(api, prefix=BASE_PATH)


# --------------------------------------------------------------------------- #
# Frontend (Next.js static export)
# --------------------------------------------------------------------------- #
def _find_static_dir() -> Path | None:
    candidates = [os.environ.get("STATIC_DIR"), "/app/static", HERE.parent / "frontend" / "out"]
    for c in candidates:
        if c and (Path(c) / "index.html").is_file():
            return Path(c).resolve()
    return None


STATIC_DIR = _find_static_dir()

if STATIC_DIR is not None:
    if (STATIC_DIR / "_next").is_dir():
        app.mount(f"{BASE_PATH}/_next", StaticFiles(directory=STATIC_DIR / "_next"), name="next-assets")

    if BASE_PATH:
        @app.api_route(BASE_PATH, methods=["GET", "HEAD"], include_in_schema=False)
        def slashless_root():
            return RedirectResponse(f"{BASE_PATH}/")

    # HEAD as well as GET, so uptime checks and link previews that probe with HEAD get a 200.
    @app.head(f"{BASE_PATH}/{{full_path:path}}", include_in_schema=False)
    @app.get(f"{BASE_PATH}/{{full_path:path}}", include_in_schema=False)
    def serve_frontend(full_path: str):
        rel = full_path.lstrip("/")
        target = (STATIC_DIR / rel).resolve()
        # Only ever serve files inside the exported frontend.
        if target.is_relative_to(STATIC_DIR):
            if target.is_file():
                return FileResponse(target)
            if (target / "index.html").is_file():  # /learn/ -> learn/index.html
                return FileResponse(target / "index.html")
            if target.with_suffix(".html").is_file():  # /learn -> learn.html
                return FileResponse(target.with_suffix(".html"))
        if rel.split("/")[0] == "api" or Path(rel).suffix:
            raise HTTPException(status_code=404)
        not_found = STATIC_DIR / "404.html"
        if not_found.is_file():
            return FileResponse(not_found, status_code=404)
        return FileResponse(STATIC_DIR / "index.html")
else:
    @app.head(f"{BASE_PATH}/", include_in_schema=False)
    @app.get(f"{BASE_PATH}/", include_in_schema=False)
    def no_frontend():
        return JSONResponse({
            "message": "The API is running. Start the frontend with `npm run dev` in ./frontend "
                       "(http://localhost:3000), or build it with `npm run build`.",
            "docs": f"{BASE_PATH}/api/docs",
        })
