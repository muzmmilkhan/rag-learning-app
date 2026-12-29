"""Generate multiple-choice practice questions from the course content."""

from __future__ import annotations

import random
import re

from backend.content import Course

MAX_OPTION_CHARS = 170


def _short(text: str) -> str:
    """Options read best as one line: first line (or bullets joined), trimmed."""
    lines = [line.lstrip("• ").strip() for line in text.split("\n") if line.strip()]
    if not lines:
        return text
    one = "; ".join(lines) if text.lstrip().startswith("•") else lines[0]
    if len(one) > MAX_OPTION_CHARS:
        cut = one[:MAX_OPTION_CHARS].rsplit(" ", 1)[0]
        one = cut.rstrip(",;:") + "…"
    return one


def _hook_line(hook: str) -> str:
    return " / ".join(line for line in hook.split("\n") if line)


def _pick_distractors(rng: random.Random, correct: str, pools: list[list[str]], n: int = 3) -> list[str]:
    """Take distractors from the first pool first (most plausible), then the rest."""
    chosen: list[str] = []
    seen = {correct.lower()}
    for pool in pools:
        candidates = pool[:]
        rng.shuffle(candidates)
        for c in candidates:
            if c.lower() not in seen:
                chosen.append(c)
                seen.add(c.lower())
            if len(chosen) == n:
                return chosen
    return chosen


def _question(rng, qid, kind, prompt, correct, distractors, explanation, topic) -> dict | None:
    if len(distractors) < 3:
        return None
    options = distractors[:3] + [correct]
    rng.shuffle(options)
    return {
        "id": qid, "kind": kind, "prompt": prompt, "options": options, "answer": options.index(correct),
        "explanation": explanation, "topicId": topic["id"], "topicTitle": f"{topic['badge']} — {topic['subtitle']}",
    }


def build_quiz(course: Course, topic_id: str | None = None, count: int = 6, seed: int | None = None) -> list[dict]:
    rng = random.Random(seed)
    topics = [course.by_id[topic_id]] if topic_id else course.topics
    all_answers = [_short(qa["a"]) for t in course.topics for qa in t["qa"]]
    all_hooks = [_hook_line(t["hook"]) for t in course.topics if t["hook"]]
    all_titles = [f"{t['badge']} — {t['subtitle']}" for t in course.topics]

    candidates: list[dict] = []
    for topic in topics:
        own_answers = [_short(qa["a"]) for qa in topic["qa"]]
        for n, qa in enumerate(topic["qa"]):
            correct = _short(qa["a"])
            others = [a for a in own_answers if a != correct]
            q = _question(rng, f"{topic['id']}:qa:{n}", "qa", qa["q"], correct,
                          _pick_distractors(rng, correct, [others, all_answers]), qa["a"], topic)
            if q:
                candidates.append(q)

        if topic["hook"]:
            hook = _hook_line(topic["hook"])
            q = _question(rng, f"{topic['id']}:hook", "hook",
                          f"Which mental hook belongs to “{topic['subtitle']}”?", hook,
                          _pick_distractors(rng, hook, [all_hooks]), f"The hook for {topic['badge']}: {hook}", topic)
            if q:
                candidates.append(q)
            if not topic_id:
                title = f"{topic['badge']} — {topic['subtitle']}"
                q = _question(rng, f"{topic['id']}:hook-topic", "hook-topic",
                              f"“{hook}” — which lesson is this mental hook from?", title,
                              _pick_distractors(rng, title, [all_titles]), f"It's the hook of {title}.", topic)
                if q:
                    candidates.append(q)

        for section in topic["sections"]:
            d = section["diagram"]
            if not d or len(d["nodes"]) < 5:
                continue
            labels = {node["id"]: node["label"] for node in d["nodes"]}
            outgoing: dict[str, list[str]] = {}
            for step in d["steps"]:
                outgoing.setdefault(step["from"], []).append(step["to"])
            singles = [(a, b[0]) for a, b in outgoing.items() if len(b) == 1]
            if not singles:
                continue
            a, b = rng.choice(singles)
            correct = labels[b]
            pool = [labels[n] for n in labels if n not in (a, b) and labels[n] != correct]
            where = re.sub(r"\s*\(.*?\)", "", section["heading"]).strip()
            q = _question(rng, f"{section['id']}:flow", "flow",
                          f"In the {where} flow, what comes right after “{labels[a]}”?", correct,
                          _pick_distractors(rng, correct, [pool]),
                          f"{labels[a]} → {correct}", topic)
            if q:
                candidates.append(q)

    rng.shuffle(candidates)
    # Keep a healthy mix of question kinds rather than ten answer-matching ones in a row.
    by_kind: dict[str, list[dict]] = {}
    for q in candidates:
        by_kind.setdefault(q["kind"], []).append(q)
    mixed: list[dict] = []
    while len(mixed) < count and any(by_kind.values()):
        for kind in ("qa", "flow", "hook", "qa", "hook-topic"):
            if by_kind.get(kind) and len(mixed) < count:
                mixed.append(by_kind[kind].pop())
    return mixed
