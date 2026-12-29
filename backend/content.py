"""Turn the RAG Learning Series HTML into structured, narratable lessons.

The HTML file in ``backend/content/`` is the single source of truth: drop in an
updated export and the API picks up the new phases, topics, diagrams and
interview questions on the next start. Only the Python standard library is used.
"""

from __future__ import annotations

import html as html_lib
import math
import re
from html.parser import HTMLParser
from pathlib import Path
from typing import Iterable, Iterator

VOID_TAGS = {"br", "img", "hr", "meta", "link", "input", "source", "wbr", "col", "area"}
# Tags kept when lesson prose is re-serialised for the browser. Everything else
# is unwrapped (its text is kept, the tag and all attributes are dropped).
ALLOWED_TAGS = {
    "p", "br", "ul", "ol", "li", "strong", "em", "b", "i", "code", "pre", "h4", "h5",
    "blockquote", "table", "thead", "tbody", "tr", "th", "td", "hr", "sup", "sub", "a",
}


# --------------------------------------------------------------------------- #
# A tiny DOM
# --------------------------------------------------------------------------- #
class Node:
    __slots__ = ("tag", "attrs", "children", "parent")

    def __init__(self, tag: str, attrs: Iterable[tuple[str, str | None]] = (), parent: "Node | None" = None):
        self.tag = tag
        self.attrs = {k: (v or "") for k, v in attrs}
        self.children: list[Node | str] = []
        self.parent = parent

    @property
    def classes(self) -> list[str]:
        return self.attrs.get("class", "").split()

    def elements(self) -> list["Node"]:
        return [c for c in self.children if isinstance(c, Node)]

    def iter(self) -> Iterator["Node"]:
        for child in self.children:
            if isinstance(child, Node):
                yield child
                yield from child.iter()

    def find_all(self, tag: str | None = None, cls: str | None = None) -> list["Node"]:
        return [n for n in self.iter() if (tag is None or n.tag == tag) and (cls is None or cls in n.classes)]

    def find(self, tag: str | None = None, cls: str | None = None) -> "Node | None":
        for n in self.iter():
            if (tag is None or n.tag == tag) and (cls is None or cls in n.classes):
                return n
        return None

    def child(self, tag: str, cls: str | None = None) -> "Node | None":
        for n in self.elements():
            if n.tag == tag and (cls is None or cls in n.classes):
                return n
        return None


class _TreeBuilder(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("#root")
        self.current = self.root

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.current)
        self.current.children.append(node)
        if tag not in VOID_TAGS:
            self.current = node

    def handle_startendtag(self, tag, attrs):
        self.current.children.append(Node(tag, attrs, self.current))

    def handle_endtag(self, tag):
        if tag in VOID_TAGS:
            return
        node = self.current
        while node is not self.root and node.tag != tag:
            node = node.parent  # tolerate unclosed children
        if node is not self.root:
            self.current = node.parent

    def handle_data(self, data):
        self.current.children.append(data)


def parse_html(markup: str) -> Node:
    builder = _TreeBuilder()
    builder.feed(markup)
    builder.close()
    return builder.root


# --------------------------------------------------------------------------- #
# Text helpers
# --------------------------------------------------------------------------- #
def node_text(node: Node) -> str:
    """Readable text: <br> becomes a newline, whitespace inside lines collapses."""
    parts: list[str] = []

    def walk(n: Node) -> None:
        for c in n.children:
            if isinstance(c, str):
                parts.append(c)
            elif c.tag == "br":
                parts.append("\n")
            elif c.tag in ("script", "style"):
                continue
            else:
                walk(c)
                if c.tag in ("p", "li", "h4", "h5", "div", "pre", "tr"):
                    parts.append("\n")

    walk(node)
    lines = (re.sub(r"\s+", " ", line).strip() for line in "".join(parts).split("\n"))
    return "\n".join(line for line in lines if line)


def raw_text(node: Node) -> str:
    """Text with whitespace preserved (for code blocks)."""
    out: list[str] = []

    def walk(n: Node) -> None:
        for c in n.children:
            if isinstance(c, str):
                out.append(c)
            elif c.tag == "br":
                out.append("\n")
            else:
                walk(c)

    walk(node)
    return "".join(out).strip("\n")


def render_html(nodes: Iterable[Node | str]) -> str:
    """Re-serialise nodes using only ALLOWED_TAGS and no attributes (safe to inject)."""
    out: list[str] = []

    def walk(items: Iterable[Node | str]) -> None:
        for c in items:
            if isinstance(c, str):
                out.append(html_lib.escape(c, quote=False))
                continue
            if c.tag in ("script", "style"):
                continue
            if c.tag not in ALLOWED_TAGS:
                walk(c.children)
                continue
            attrs = ""
            if c.tag == "pre" and "code" in c.classes:
                attrs = ' class="code"'
            elif c.tag == "a":
                href = c.attrs.get("href", "")
                if href.startswith(("https://", "http://")):
                    attrs = f' href="{html_lib.escape(href)}" target="_blank" rel="noopener noreferrer"'
            if c.tag in VOID_TAGS:
                out.append(f"<{c.tag}{attrs}>")
                continue
            out.append(f"<{c.tag}{attrs}>")
            walk(c.children)
            out.append(f"</{c.tag}>")

    walk(nodes)
    return "".join(out).strip()


_ARROWS = [("→", " leads to "), ("⇒", " leads to "), ("⟶", " leads to "), ("←", " from "),
           ("↔", " and "), ("≠", " is not "), ("≈", " is about "), ("&", " and "), ("+", " plus "),
           ("vs.", "versus"), (" vs ", " versus "), ("e.g.", "for example"), ("i.e.", "that is")]
_EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF\U00002600-\U000027BF\U00002B00-\U00002BFF\U0001F900-\U0001F9FF"
    "\u2190-\u21FF\u2300-\u23FF\uFE0F\u200D\u20E3]"
)
_TRAILING_PUNCT = tuple(".!?:;,…")


def speakable(text: str) -> str:
    """Plain sentence(s) for text-to-speech: no emoji, arrows read out loud."""
    lines = []
    for line in text.split("\n"):
        for src, dst in _ARROWS:
            line = line.replace(src, dst)
        line = _EMOJI_RE.sub("", line)
        line = re.sub(r"[*_`#|]+", " ", line)
        line = re.sub(r"\s+", " ", line).strip(" -–—")
        if not line:
            continue
        if not line.endswith(_TRAILING_PUNCT) and not line.endswith(("”", '"', "’", "'")):
            line += "."
        lines.append(line)
    return " ".join(lines)


_LEADING_EMOJI_RE = re.compile(r"^([^\w\s\"“'(\[]+)\s*")


def split_emoji(title: str) -> tuple[str, str]:
    m = _LEADING_EMOJI_RE.match(title)
    if not m:
        return "", title.strip()
    return m.group(1).strip(), title[m.end():].strip()


# --------------------------------------------------------------------------- #
# Diagrams
# --------------------------------------------------------------------------- #
_NODE_TOKEN_RE = re.compile(r'^([A-Za-z0-9_]+)\s*(?:\[\s*(.*?)\s*\])?$')


def parse_flowchart(source: str) -> dict:
    """Read a Mermaid flowchart into ordered nodes and edges (the "flow steps")."""
    labels: dict[str, str] = {}
    order: list[str] = []
    steps: list[dict] = []

    def register(token: str) -> str | None:
        m = _NODE_TOKEN_RE.match(token.strip())
        if not m:
            return None
        node_id, label = m.group(1), m.group(2)
        if label is not None:
            label = label.strip().strip('"').strip()
            labels[node_id] = label
        if node_id not in order:
            order.append(node_id)
        return node_id

    for line in source.splitlines()[1:]:
        line = line.strip()
        if not line or line.startswith("%%"):
            continue
        parts = [p for p in re.split(r"\s*-->\s*", line)]
        ids = [register(p) for p in parts]
        if len(ids) == 1:
            continue
        for a, b in zip(ids, ids[1:]):
            if a and b:
                steps.append({"from": a, "to": b})

    nodes = [{"id": nid, "label": labels.get(nid, nid)} for nid in order]
    return {"nodes": nodes, "steps": steps}


# --------------------------------------------------------------------------- #
# Lesson structure
# --------------------------------------------------------------------------- #
def classify_section(heading: str, emoji: str, has_diagram: bool, body_html: str) -> str:
    h = heading.lower()
    if has_diagram:
        return "diagram"
    if emoji in ("📖", "🎬") or h.startswith("story"):
        return "story"
    if "mental hook" in h:
        return "hook"
    if "why this matters" in h:
        return "why"
    if "use case" in h:
        return "usecases"
    if "interview question" in h or "follow-up question" in h or emoji == "❓":
        return "interview"
    if h.startswith("next topic"):
        return "next"
    if emoji in ("🏁", "🚀"):
        return "final"
    if emoji == "😬" or "problem" in h:
        return "problem"
    if emoji == "🧱" or "<pre" in body_html:
        return "code"
    return "concept"


def cloud_of(heading: str) -> str | None:
    h = heading.lower()
    for key, name in (("gcp", "gcp"), ("aws", "aws"), ("azure", "azure")):
        if key in h:
            return name
    return None


def prose_beats(prose: Node) -> list[dict]:
    """Split a prose block into narration beats (one paragraph / list / heading each)."""
    beats: list[dict] = []
    for el in prose.elements():
        if el.tag in ("p", "blockquote", "div"):
            text = node_text(el)
            if text:
                beats.append({"type": "text", "text": text, "say": speakable(text), "html": render_html([el])})
        elif el.tag in ("ul", "ol"):
            items = [node_text(li) for li in el.elements() if li.tag == "li"]
            items = [i for i in items if i]
            if items:
                beats.append({
                    "type": "list", "ordered": el.tag == "ol", "items": items, "text": "\n".join(items),
                    "say": speakable("\n".join(items)), "html": render_html([el]),
                })
        elif el.tag in ("h4", "h5"):
            text = node_text(el)
            if text:
                beats.append({"type": "heading", "text": text, "say": speakable(split_emoji(text)[1]),
                              "html": render_html([el])})
        elif el.tag == "pre":
            beats.append({"type": "code", "text": raw_text(el), "say": "Here is how that looks in code.",
                          "html": render_html([el])})
        elif el.tag == "table":
            text = node_text(el)
            beats.append({"type": "text", "text": text, "say": "Here is a quick comparison table.",
                          "html": render_html([el])})
    return beats


_QA_PARA_RE = re.compile(r"^Q\s*[:.]\s*(.+?)\n\s*A\s*[:.]\s*(.+)$", re.S)
_Q_NUM_RE = re.compile(r"^(?:❓\s*)?Q\d+\s*[.:)]\s*(.+)$", re.S)


def extract_qa(prose: Node, section_id: str) -> list[dict]:
    """Interview questions come in three shapes in the source; handle all of them."""
    qas: list[dict] = []
    current: dict | None = None
    for el in prose.elements():
        text = node_text(el)
        if el.tag in ("h4", "h5"):
            m = _Q_NUM_RE.match(text)
            current = {"q": m.group(1).strip(), "parts": [], "sectionId": section_id} if m else None
            if current:
                qas.append(current)
            continue
        if el.tag == "p":
            m = _QA_PARA_RE.match(text)
            if m:  # <p>Q: …<br>A: …</p>
                qas.append({"q": m.group(1).strip(), "parts": [m.group(2).strip()], "sectionId": section_id})
                current = None
                continue
            first = el.elements()[0] if el.elements() else None
            if first is not None and first.tag in ("strong", "b") and _Q_NUM_RE.match(node_text(first)):
                q_line, _, answer = text.partition("\n")  # <p><strong>Q1. …</strong><br>answer</p>
                qas.append({"q": _Q_NUM_RE.match(q_line).group(1).strip(), "parts": [answer.strip()],
                            "sectionId": section_id})
                current = None
                continue
        if current is not None:
            if el.tag in ("ul", "ol"):
                current["parts"].extend(f"• {node_text(li)}" for li in el.elements() if li.tag == "li")
            else:
                cleaned = re.sub(r"^Answer\s*:\s*", "", text).strip()
                if cleaned:
                    current["parts"].append(cleaned)
    out = []
    for qa in qas:
        answer = "\n".join(p for p in qa.pop("parts") if p).strip()
        if qa["q"] and answer:
            out.append({**qa, "a": answer})
    return out


_TOPIC_KINDS = (
    (re.compile(r"^journey-day-(\d+)$"), "day", "Day {n}"),
    (re.compile(r"^advanced-ep-(\d+)$"), "episode", "Episode {n}"),
    (re.compile(r"^journey-design-"), "design", "Deep Dive"),
    (re.compile(r"^journey-capstone-"), "capstone", "Capstone"),
)


def topic_kind(topic_id: str) -> tuple[str, str]:
    for pattern, kind, badge in _TOPIC_KINDS:
        m = pattern.match(topic_id)
        if m:
            n = int(m.group(1)) if m.groups() else 0
            return kind, badge.format(n=n)
    return "topic", "Lesson"


def _clean_hook(text: str) -> str:
    lines = (line.replace("👉", "").strip().strip("\"“”").strip() for line in text.split("\n"))
    return "\n".join(line for line in lines if line)


def parse_section(el: Node) -> dict:
    h4 = el.child("h4")
    title = node_text(h4) if h4 else ""
    emoji, heading = split_emoji(title)
    prose = el.child("div", "prose")
    figure = el.child("figure", "diagram")
    diagram = None
    beats: list[dict] = []
    body_html = ""
    if figure is not None:
        pre = figure.find("pre", "mermaid")
        caption_el = figure.find("p", "diagram-caption")
        source = raw_text(pre).strip() if pre else ""
        diagram = {
            "source": source,
            "caption": node_text(caption_el) if caption_el else "",
            "cloud": cloud_of(heading),
            **parse_flowchart(source),
        }
    elif prose is not None:
        body_html = render_html(prose.children)
        beats = prose_beats(prose)
    kind = classify_section(heading, emoji, diagram is not None, body_html)
    return {
        "id": el.attrs.get("id", ""),
        "title": title,
        "heading": heading,
        "emoji": emoji,
        "kind": kind,
        "html": body_html,
        "beats": beats,
        "diagram": diagram,
        "_prose": prose,
    }


def parse_topic(article: Node, phase_id: str, order: int) -> dict:
    topic_id = article.attrs.get("id", f"topic-{order}")
    kind, badge = topic_kind(topic_id)
    h3 = article.child("h3")
    title = node_text(h3) if h3 else topic_id
    kicker_el = article.child("p", "day-kicker")
    _, clean_title = split_emoji(title)
    left, sep, right = clean_title.partition(" — ")
    subtitle = right.strip() if sep and kind in ("day", "episode") else clean_title

    sections = [parse_section(s) for s in article.elements() if s.tag == "section"]
    qa: list[dict] = []
    for s in sections:
        prose = s.pop("_prose")
        if s["kind"] == "interview" and prose is not None:
            qa.extend(extract_qa(prose, s["id"]))

    hook = next((_clean_hook("\n".join(b["text"] for b in s["beats"]))
                 for s in sections if s["kind"] == "hook" and s["beats"]), None)
    next_text = next((s["beats"][0]["text"] for s in sections if s["kind"] == "next" and s["beats"]), None)
    words = sum(len(b["text"].split()) for s in sections for b in s["beats"])
    return {
        "id": topic_id,
        "order": order,
        "phaseId": phase_id,
        "kind": kind,
        "badge": badge,
        "title": clean_title,
        "subtitle": subtitle,
        "kicker": node_text(kicker_el) if kicker_el else "",
        "hook": hook,
        "nextText": next_text,
        "sections": sections,
        "qa": qa,
        "stats": {
            "sections": len(sections),
            "diagrams": sum(1 for s in sections if s["diagram"]),
            "questions": len(qa),
            "readMinutes": max(1, math.ceil(words / 180)),
        },
    }


SUMMARY_KEYS = ("id", "order", "phaseId", "kind", "badge", "title", "subtitle", "kicker", "hook", "stats")


class Course:
    def __init__(self, title: str, tagline: str, phases: list[dict], topics: list[dict]):
        self.title = title
        self.tagline = tagline
        self.phases = phases
        self.topics = topics
        self.by_id = {t["id"]: t for t in topics}

    def summary(self, topic: dict) -> dict:
        return {k: topic[k] for k in SUMMARY_KEYS}

    def outline(self) -> dict:
        return {
            "title": self.title,
            "tagline": self.tagline,
            "phases": [
                {**{k: v for k, v in p.items() if k != "topicIds"},
                 "topics": [self.summary(self.by_id[t]) for t in p["topicIds"]]}
                for p in self.phases
            ],
            "totals": {
                "phases": len(self.phases),
                "topics": len(self.topics),
                "diagrams": sum(t["stats"]["diagrams"] for t in self.topics),
                "questions": sum(t["stats"]["questions"] for t in self.topics),
            },
        }

    def topic_detail(self, topic_id: str) -> dict | None:
        topic = self.by_id.get(topic_id)
        if topic is None:
            return None
        i = topic["order"]
        prev_t = self.topics[i - 1] if i > 0 else None
        next_t = self.topics[i + 1] if i + 1 < len(self.topics) else None
        phase = next(p for p in self.phases if p["id"] == topic["phaseId"])
        return {
            **topic,
            "phase": {k: phase[k] for k in ("id", "number", "title", "tagline")},
            "prev": self.summary(prev_t) if prev_t else None,
            "next": self.summary(next_t) if next_t else None,
        }


def load_course(path: Path) -> Course:
    root = parse_html(path.read_text(encoding="utf-8"))
    main = root.find("main")
    if main is None:
        raise ValueError(f"{path} has no <main> element; is it the RAG Learning Series export?")
    nav = root.find("nav")
    title_el = nav.find("h1") if nav else None
    lede_el = nav.find("p", "lede") if nav else None

    phases: list[dict] = []
    topics: list[dict] = []
    for el in main.elements():
        if el.tag == "header" and "phase" in el.classes:
            eyebrow = el.find("p", "eyebrow")
            h2 = el.find("h2")
            tag = el.find("p", "phase-tag")
            full = node_text(h2) if h2 else ""
            _, sep, after = full.partition(" — ")
            number_match = re.search(r"\d+", node_text(eyebrow) if eyebrow else el.attrs.get("id", ""))
            phases.append({
                "id": el.attrs.get("id", f"phase-{len(phases) + 1}"),
                "number": int(number_match.group()) if number_match else len(phases) + 1,
                "title": after.strip() if sep else full,
                "tagline": node_text(tag) if tag else "",
                "topicIds": [],
            })
        elif el.tag == "article" and "day" in el.classes:
            if not phases:
                phases.append({"id": "phase-1", "number": 1, "title": "Lessons", "tagline": "", "topicIds": []})
            topic = parse_topic(el, phases[-1]["id"], len(topics))
            topics.append(topic)
            phases[-1]["topicIds"].append(topic["id"])

    return Course(
        title=node_text(title_el) if title_el else "RAG Learning Series",
        tagline=node_text(lede_el) if lede_el else "",
        phases=phases,
        topics=topics,
    )
