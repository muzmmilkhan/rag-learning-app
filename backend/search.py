"""A small, transparent RAG retriever over the course itself.

"Ask RAG" runs the same pipeline the lessons teach, and returns every
intermediate step so the frontend can animate it:

  query rewriting (Day 6)  ->  BM25 keyword retrieval (Day 2 / Vector-less RAG)
  ->  re-ranking (Day 5)   ->  extractive answer from the top context.

There is no LLM in the loop: the "answer" is the best evidence sentences, which
is exactly the context a generator would be handed.
"""

from __future__ import annotations

import math
import re
import time
from collections import Counter

from backend.content import Course

STOPWORDS = set("""
a about above after again against all am an and any are as at be because been before being below between both but by
can could did do does doing down during each few for from further had has have having he her here hers herself him
himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other
our ours ourselves out over own same she should so some such than that the their theirs them themselves then there
these they this those through to too under until up very was we were what when where which while who whom why will
with would you your yours yourself yourselves re s t ll ve d m let lets us also one get got like use used using way
does tell explain show give please need needed needs work works working important matter matters make makes
happen happens mean means thing things""".split())

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def stem(word: str) -> str:
    """Deliberately tiny suffix stripper: good enough to match ranks/ranking/ranked."""
    for suffix, min_len, repl in (("ies", 5, "y"), ("ing", 6, ""), ("ed", 5, ""), ("es", 5, ""), ("s", 4, "")):
        if word.endswith(suffix) and len(word) >= min_len and not word.endswith("ss"):
            return word[: -len(suffix)] + repl
    return word


def tokenize(text: str) -> list[str]:
    return [stem(t) for t in _TOKEN_RE.findall(text.lower()) if t not in STOPWORDS and len(t) > 1]


# Query rewriting: a hand-made domain thesaurus, applied to stemmed terms.
_RAW_SYNONYMS = {
    "llm": ["model", "generation"], "model": ["llm"], "vector": ["embedding", "dense"],
    "embedding": ["vector", "semantic"], "semantic": ["embedding", "meaning"], "keyword": ["bm25", "sparse"],
    "bm25": ["keyword", "sparse"], "hallucination": ["hallucinate", "grounded"], "hallucinate": ["hallucination"],
    "rerank": ["ranking", "cross", "encoder"], "ranking": ["rerank"], "chunk": ["chunking", "split"],
    "memory": ["history", "context", "conversation"], "cost": ["cheap", "caching", "optimization"],
    "cheap": ["cost"], "fast": ["latency", "async", "parallel"], "slow": ["latency"], "latency": ["fast", "speed"],
    "security": ["guardrail", "safety"], "safe": ["guardrail", "security"], "agent": ["multi", "planner"],
    "graph": ["knowledge", "entity", "relationship"], "search": ["retrieval", "retrieve"],
    "retrieval": ["search", "retriever"], "evaluate": ["evaluation", "monitoring", "metric"],
    "evaluation": ["monitoring", "metric"], "aws": ["bedrock", "lambda"], "gcp": ["vertex"],
    "google": ["vertex", "gcp"], "azure": ["openai"], "stream": ["streaming", "real", "time"],
    "query": ["question", "rewrite"], "compress": ["compression", "summarization", "token"],
    "personalization": ["memory", "preference"], "crag": ["corrective", "self", "verification"],
}
SYNONYMS = {stem(k): sorted({stem(v) for v in vs}) for k, vs in _RAW_SYNONYMS.items()}

BOOST = {"hook": 0.06, "concept": 0.05, "problem": 0.02, "why": 0.03, "interview": 0.04}
_LEAD_RE = re.compile(r"^[^\w“\"(]+")


def _sentences(text: str) -> list[str]:
    out = []
    for line in text.split("\n"):
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z“\"])", line.strip()):
            s = s.strip(" •-")
            if len(s) > 2:
                out.append(s)
    return out


class SearchEngine:
    def __init__(self, course: Course, k1: float = 1.4, b: float = 0.72, max_words: int = 90):
        self.course = course
        self.k1, self.b = k1, b
        self.chunks = self._build_chunks(course, max_words)
        self.doc_terms = [Counter(tokenize(c["search_text"])) for c in self.chunks]
        self.doc_len = [sum(t.values()) for t in self.doc_terms]
        self.avg_len = sum(self.doc_len) / max(1, len(self.doc_len))
        df: Counter[str] = Counter()
        for terms in self.doc_terms:
            df.update(terms.keys())
        n = len(self.chunks)
        self.idf = {t: math.log((n - f + 0.5) / (f + 0.5) + 1.0) for t, f in df.items()}

    # ---------------------------------------------------------------- chunks
    @staticmethod
    def _build_chunks(course: Course, max_words: int) -> list[dict]:
        chunks: list[dict] = []

        def add(topic: dict, section: dict, text: str) -> None:
            text = text.strip()
            if not text:
                return
            chunks.append({
                "chunkId": f"{section['id']}#{len([c for c in chunks if c['sectionId'] == section['id']])}",
                "topicId": topic["id"], "topicBadge": topic["badge"], "topicTitle": topic["subtitle"],
                "sectionId": section["id"], "sectionTitle": section["title"], "kind": section["kind"],
                "text": text,
                # Titles are repeated into the indexed text so headings carry weight.
                "search_text": f"{topic['title']} {section['heading']} {text}",
            })

        for topic in course.topics:
            for section in topic["sections"]:
                if section["diagram"]:
                    d = section["diagram"]
                    # Nodes in order of first appearance: a readable path even when the flow branches.
                    flow = " → ".join(dict.fromkeys(n["label"] for n in d["nodes"]))
                    add(topic, section, f"{section['heading']}: {flow}")
                    continue
                if section["kind"] == "interview":
                    for qa in (q for q in topic["qa"] if q["sectionId"] == section["id"]):
                        add(topic, section, f"Q: {qa['q']}\nA: {qa['a']}")
                    continue
                buf: list[str] = []
                words = 0
                for beat in section["beats"]:
                    if beat["type"] == "code":
                        continue
                    n = len(beat["text"].split())
                    if buf and words + n > max_words:
                        add(topic, section, "\n".join(buf))
                        buf, words = [], 0
                    buf.append(beat["text"])
                    words += n
                if buf:
                    add(topic, section, "\n".join(buf))
        return chunks

    # ---------------------------------------------------------------- scoring
    def _bm25(self, weights: dict[str, float]) -> list[tuple[int, float, list[str]]]:
        results = []
        for i, terms in enumerate(self.doc_terms):
            score = 0.0
            matched = []
            norm = self.k1 * (1 - self.b + self.b * self.doc_len[i] / self.avg_len)
            for term, w in weights.items():
                tf = terms.get(term)
                if not tf:
                    continue
                matched.append(term)
                score += w * self.idf.get(term, 0.0) * tf * (self.k1 + 1) / (tf + norm)
            if score > 0:
                results.append((i, score, matched))
        results.sort(key=lambda r: r[1], reverse=True)
        return results

    def _public(self, i: int, **extra) -> dict:
        chunk = {k: v for k, v in self.chunks[i].items() if k != "search_text"}
        return {**chunk, **extra}

    def search(self, query: str, limit: int = 10) -> list[dict]:
        terms = tokenize(query)
        hits = self._bm25({t: 1.0 for t in terms})
        seen: set[str] = set()
        out = []
        for i, score, matched in hits:
            sid = self.chunks[i]["sectionId"]
            if sid in seen:
                continue
            seen.add(sid)
            out.append(self._public(i, score=round(score, 3), matched=matched))
            if len(out) >= limit:
                break
        return out

    def ask(self, question: str, top_k: int = 3, candidates: int = 8) -> dict:
        t0 = time.perf_counter()
        tokens = list(dict.fromkeys(tokenize(question)))
        expanded = sorted({s for t in tokens for s in SYNONYMS.get(t, []) if s not in tokens})
        weights = {t: 1.0 for t in tokens} | {t: 0.45 for t in expanded}
        t1 = time.perf_counter()

        all_hits = self._bm25(weights)
        hits = all_hits[:candidates]
        # Second retriever (ensemble): interview questions that closely match the
        # learner's question join the candidate pool even when BM25 ranks them low.
        token_set = set(tokens)
        in_pool = {h[0] for h in hits}
        for h in all_hits[candidates:]:
            text = self.chunks[h[0]]["text"]
            if text.startswith("Q: "):
                q_tokens = set(tokenize(text.split("\n", 1)[0]))
                if q_tokens and len(q_tokens & token_set) / len(q_tokens | token_set) >= 0.5 and h[0] not in in_pool:
                    hits.append(h)
                    in_pool.add(h[0])
        t2 = time.perf_counter()

        top_score = hits[0][1] if hits else 1.0
        bigrams = {" ".join(p) for p in zip(tokens, tokens[1:])}
        reranked = []
        for i, score, matched in hits:
            chunk = self.chunks[i]
            chunk_tokens = tokenize(chunk["search_text"])
            coverage = len(token_set & set(matched)) / max(1, len(tokens))
            joined = " ".join(chunk_tokens)
            phrase = 1.0 if any(bg in joined for bg in bigrams) else 0.0
            final = 0.55 * (score / top_score) + 0.35 * coverage + 0.10 * phrase + BOOST.get(chunk["kind"], 0.0)
            if chunk["text"].startswith("Q: "):
                # FAQ match: the learner asked (nearly) this interview question.
                q_tokens = set(tokenize(chunk["text"].split("\n", 1)[0]))
                jaccard = len(q_tokens & token_set) / max(1, len(q_tokens | token_set))
                final += 0.6 * jaccard
            reranked.append((i, score, matched, final, coverage))
        reranked.sort(key=lambda r: r[3], reverse=True)
        top = reranked[:top_k]
        t3 = time.perf_counter()

        sentences = []
        expanded_set = set(expanded)
        for rank, (i, *_rest) in enumerate(top):
            text = self.chunks[i]["text"]
            faq_bonus = 0.0
            if text.startswith("Q: "):  # the question is not the answer; a matching question vouches for it
                q_line, _, text = text.partition("\n")
                q_tokens = set(tokenize(q_line))
                faq_bonus = 1.5 * len(q_tokens & token_set) / max(1, len(q_tokens | token_set))
                text = text.removeprefix("A: ")
            for pos, sentence in enumerate(_sentences(text)):
                sentence = _LEAD_RE.sub("", sentence).strip()
                words = tokenize(sentence)
                st = set(words)
                score = len(st & token_set) + 0.4 * len(st & expanded_set) + faq_bonus
                if score <= 0:
                    continue
                # Prefer real sentences over headings, and earlier-ranked chunks.
                substance = min(len(words), 14) / 14
                score = (score + 0.5) * (0.45 + substance) - 0.25 * rank
                if len(words) < 3:
                    score *= 0.4
                sentences.append((score, rank, pos, sentence, i))
        best = sorted(sentences, key=lambda s: s[0], reverse=True)[:3]
        best = [s for s in best if s[0] >= 0.5 * best[0][0]] if best else []
        best.sort(key=lambda s: (s[1], s[2]))
        answer = [{"text": s[3], "topicId": self.chunks[s[4]]["topicId"], "sectionId": self.chunks[s[4]]["sectionId"]}
                  for s in best]
        t4 = time.perf_counter()

        ms = lambda a, b: round((b - a) * 1000, 2)  # noqa: E731
        return {
            "question": question,
            "tokens": tokens,
            "expanded": expanded,
            "retrieved": [self._public(i, score=round(s, 3), matched=m) for i, s, m in hits],
            "reranked": [self._public(i, score=round(s, 3), matched=m, rerankScore=round(f, 3),
                                      coverage=round(c, 2)) for i, s, m, f, c in top],
            "answer": {"found": bool(answer), "sentences": answer},
            "timingsMs": {"rewrite": ms(t0, t1), "retrieve": ms(t1, t2), "rerank": ms(t2, t3),
                          "answer": ms(t3, t4), "total": ms(t0, t4)},
            "stats": {"chunks": len(self.chunks), "vocabulary": len(self.idf)},
        }
