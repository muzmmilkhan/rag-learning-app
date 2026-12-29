import importlib
import os

import pytest
from fastapi.testclient import TestClient


def make_client(base_path: str = "") -> TestClient:
    os.environ["BASE_PATH"] = base_path
    import backend.main as main

    importlib.reload(main)
    return TestClient(main.app)


@pytest.fixture(scope="module")
def client():
    return make_client("")


def test_course_outline(client):
    data = client.get("/api/course").json()
    assert data["totals"] == {"phases": 7, "topics": 28, "diagrams": 96, "questions": data["totals"]["questions"]}
    assert data["totals"]["questions"] >= 150
    assert data["phases"][0]["topics"][0]["id"] == "journey-day-01"


def test_every_topic_is_complete(client):
    outline = client.get("/api/course").json()
    for phase in outline["phases"]:
        for summary in phase["topics"]:
            topic = client.get(f"/api/topics/{summary['id']}").json()
            kinds = {s["kind"] for s in topic["sections"]}
            assert "diagram" in kinds, summary["id"]
            assert topic["qa"], summary["id"]
            for s in topic["sections"]:
                if s["diagram"]:
                    assert s["diagram"]["steps"], s["id"]
                    ids = {n["id"] for n in s["diagram"]["nodes"]}
                    assert all(st["from"] in ids and st["to"] in ids for st in s["diagram"]["steps"])
                else:
                    assert s["beats"], s["id"]
                    assert "<script" not in s["html"]


def test_story_beats_are_speakable(client):
    topic = client.get("/api/topics/journey-day-01").json()
    story = next(s for s in topic["sections"] if s["kind"] == "story")
    assert story["beats"][0]["text"].startswith("Meet Arjun")
    assert all("👉" not in b["say"] and "→" not in b["say"] for s in topic["sections"] for b in s["beats"])
    assert topic["prev"] is None and topic["next"]["id"] == "journey-day-02"


def test_unknown_topic_404(client):
    assert client.get("/api/topics/nope").status_code == 404


def test_quiz_is_well_formed(client):
    for params in ({"topic": "advanced-ep-01", "count": 6, "seed": 1}, {"count": 12, "seed": 7}):
        questions = client.get("/api/quiz", params=params).json()["questions"]
        assert len(questions) == params["count"]
        for q in questions:
            assert len(q["options"]) == 4 and len(set(q["options"])) == 4
            assert 0 <= q["answer"] < 4
    same = client.get("/api/quiz", params={"count": 5, "seed": 3}).json()
    assert same == client.get("/api/quiz", params={"count": 5, "seed": 3}).json()


def test_ask_runs_pipeline(client):
    res = client.post("/api/ask", json={"question": "How does re-ranking reduce hallucination?"}).json()
    assert res["tokens"] and res["retrieved"] and len(res["reranked"]) == 3
    assert res["answer"]["found"]
    assert res["reranked"][0]["rerankScore"] >= res["reranked"][-1]["rerankScore"]


def test_search(client):
    results = client.get("/api/search", params={"q": "embeddings vector"}).json()["results"]
    assert results and any("embedding" in r["text"].lower() for r in results)


def test_base_path_routes_and_head():
    c = make_client("/rag")
    assert c.get("/rag/health").json()["status"] == "ok"
    assert c.get("/rag/api/course").status_code == 200
    assert c.head("/rag/").status_code == 200
    assert c.get("/api/course").status_code == 404
    make_client("")
