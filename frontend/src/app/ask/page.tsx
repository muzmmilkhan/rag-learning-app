"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Search, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { postJSON } from "@/lib/api";
import type { AskHit, AskResponse } from "@/lib/types";
import { useProgress } from "@/components/ProgressProvider";
import { Narrator } from "@/components/narrator/Narrator";
import { SpeechBubble } from "@/components/narrator/SpeechBubble";
import { useSpeech } from "@/components/narrator/SpeechProvider";
import type { Gesture, Mood } from "@/components/narrator/mood";

const EXAMPLES = [
  "What is RAG?",
  "Why do we need chunking?",
  "How does re-ranking reduce hallucination?",
  "What is HyDE?",
  "How do I reduce cost in production?",
  "What is reciprocal rank fusion?",
  "When should I use multi-agent RAG?",
];

const STAGES = [
  { title: "Rewrite the query", lesson: "Day 6 · Query rewriting", icon: "✍️" },
  { title: "Retrieve with BM25", lesson: "Day 2 & Vector-less RAG", icon: "🔎" },
  { title: "Re-rank the evidence", lesson: "Day 5 · Re-ranking", icon: "⚖️" },
  { title: "Ground the answer", lesson: "Day 1 · Retrieve → Generate", icon: "📖" },
];

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const parts = text.split(/(\s+|[.,;:!?()"“”])/);
  return (
    <>
      {parts.map((p, i) => {
        const w = p.toLowerCase();
        const hit = w.length > 2 && terms.some((t) => w.startsWith(t));
        return hit ? <mark key={i} className="rounded bg-amber-300/20 px-0.5 text-amber-100">{p}</mark> : <span key={i}>{p}</span>;
      })}
    </>
  );
}

export default function AskPage() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState(-1);
  const { speak, stop, speaking } = useSpeech();
  const { addXp } = useProgress();
  const timers = useRef<number[]>([]);
  const asked = useRef(0);

  useEffect(() => () => { timers.current.forEach(clearTimeout); stop(); }, [stop]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text) return;
    setQ(text);
    stop();
    timers.current.forEach(clearTimeout);
    setLoading(true);
    setError(null);
    setRes(null);
    setStage(-1);
    try {
      const data = await postJSON<AskResponse>("/ask", { question: text, top_k: 3 });
      setRes(data);
      [0, 1, 2, 3].forEach((s, i) => timers.current.push(window.setTimeout(() => setStage(s), 250 + i * 750)));
      timers.current.push(window.setTimeout(() => {
        const answer = data.answer.found ? data.answer.sentences.map((s) => s.text).join(" ") : "I couldn't find that in the course yet. Try rephrasing with words from a lesson.";
        speak(answer);
      }, 250 + 3 * 750 + 200));
      asked.current += 1;
      if (asked.current <= 5) addXp(3, "curiosity");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(q);
  };

  let mood: Mood = "happy";
  let gesture: Gesture = "wave";
  let line = "Ask me anything from the course. I'll show you every step of how I find the answer.";
  if (loading || (res && stage < 3)) {
    mood = "searching"; gesture = "book"; line = stage < 1 ? "Let me rewrite that and check my index…" : stage < 2 ? "Found some candidates. Now let me judge them…" : "Re-ranking the best evidence…";
  } else if (error) {
    mood = "worried"; gesture = "rest"; line = `Hmm, something went wrong: ${error}`;
  } else if (res && stage >= 3) {
    if (res.answer.found) {
      mood = "explaining"; gesture = "point"; line = res.answer.sentences.map((s) => s.text).join(" ");
    } else {
      mood = "thinking"; gesture = "chin"; line = "I couldn't find that in the course yet. Try rephrasing with words from a lesson.";
    }
  }

  const terms = res ? [...res.tokens, ...res.expanded] : [];

  return (
    <div className="space-y-8 pt-4">
      <section className="grid items-center gap-6 lg:grid-cols-[220px_1fr]">
        <div className="flex justify-center">
          <Narrator size={200} mood={mood} gesture={gesture} speaking={speaking && stage >= 3} />
        </div>
        <div className="space-y-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white md:text-4xl">Ask RAG</h1>
            <p className="mt-1 text-zinc-400">
              A real retrieval pipeline over all {res?.stats.chunks ?? "the"} chunks of this course. No LLM: you see the evidence a generator would get.
            </p>
          </div>
          <SpeechBubble text={line} mood={mood} speaking={speaking && stage >= 3} tail="none" />
          <form onSubmit={onSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input name="question" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} aria-label="Your question"
                placeholder="e.g. How does re-ranking reduce hallucination?"
                className="w-full rounded-full border border-white/10 bg-zinc-900/80 py-3 pl-11 pr-4 text-zinc-100 outline-none ring-emerald-400/40 placeholder:text-zinc-600 focus:ring-2" />
            </div>
            <button type="submit" disabled={loading || !q.trim()} className="btn-primary !px-5">
              <Send size={16} /> Ask
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => void ask(ex)} className="chip !text-xs">{ex}</button>
            ))}
          </div>
        </div>
      </section>

      {/* pipeline */}
      <section className="grid gap-4 lg:grid-cols-4">
        {STAGES.map((s, i) => (
          <motion.div key={s.title} animate={{ opacity: stage >= i ? 1 : 0.4, y: stage === i ? -4 : 0 }}
            className={`glass relative rounded-2xl p-4 ${stage === i ? "ring-2 ring-amber-300/50" : stage > i ? "ring-1 ring-emerald-400/30" : ""}`}>
            <p className="text-xl">{s.icon}</p>
            <p className="mt-2 font-display font-semibold text-white">{i + 1}. {s.title}</p>
            <p className="text-xs text-emerald-300/80">{s.lesson}</p>
            {res && stage >= i && (
              <p className="mt-2 text-xs tabular-nums text-zinc-500">
                {[res.timingsMs.rewrite, res.timingsMs.retrieve, res.timingsMs.rerank, res.timingsMs.answer][i]} ms
              </p>
            )}
            {i < 3 && <span className="absolute -right-3 top-1/2 hidden h-px w-6 bg-gradient-to-r from-emerald-400/60 to-transparent lg:block" aria-hidden />}
          </motion.div>
        ))}
      </section>

      <AnimatePresence>
        {res && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
            <div className="space-y-6">
              <Stage show={stage >= 0} title="Query terms" subtitle="Stop-words removed, words stemmed, then expanded with domain synonyms">
                <div className="flex flex-wrap gap-2">
                  {res.tokens.map((t) => <span key={t} className="rounded-full bg-emerald-400/15 px-3 py-1 text-sm text-emerald-200">{t}</span>)}
                  {res.expanded.map((t) => <span key={t} className="rounded-full border border-dashed border-violet-400/40 px-3 py-1 text-sm text-violet-200">+ {t}</span>)}
                  {!res.tokens.length && <span className="text-sm text-zinc-500">No searchable words. Try a longer question.</span>}
                </div>
              </Stage>
              <Stage show={stage >= 1} title={`Top ${res.retrieved.length} candidates (BM25)`} subtitle={`Scored against ${res.stats.chunks} chunks, ${res.stats.vocabulary} terms`}>
                <ol className="space-y-2">
                  {res.retrieved.map((h, i) => {
                    const max = res.retrieved[0]?.score || 1;
                    const kept = res.reranked.some((r) => r.chunkId === h.chunkId);
                    return (
                      <motion.li key={h.chunkId} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                        className={`rounded-xl border px-3 py-2 text-sm ${kept && stage >= 2 ? "border-emerald-400/40 bg-emerald-400/5" : "border-white/5"}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-zinc-300"><span className="text-zinc-500">{h.topicBadge} ·</span> {h.sectionTitle}</span>
                          <span className="shrink-0 tabular-nums text-xs text-zinc-500">{h.score.toFixed(2)}</span>
                        </div>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/5">
                          <motion.div className="h-full bg-emerald-400/70" initial={{ width: 0 }} animate={{ width: `${(h.score / max) * 100}%` }} transition={{ delay: 0.2 + i * 0.06 }} />
                        </div>
                      </motion.li>
                    );
                  })}
                </ol>
              </Stage>
            </div>

            <div className="space-y-6">
              <Stage show={stage >= 2} title="Re-ranked context" subtitle="BM25 score + query coverage + phrase match + question match">
                <div className="space-y-3">
                  {res.reranked.map((h, i) => <EvidenceCard key={h.chunkId} hit={h} rank={i} terms={terms} />)}
                </div>
              </Stage>
              <Stage show={stage >= 3} title="Grounded answer" subtitle="The best evidence sentences, each with its source">
                {res.answer.found ? (
                  <ul className="space-y-3">
                    {res.answer.sentences.map((s, i) => (
                      <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.25 }}
                        className="flex gap-3 text-zinc-100">
                        <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-300 text-[10px] font-bold text-amber-950">{i + 1}</span>
                        <span>
                          <Highlight text={s.text} terms={terms} />{" "}
                          <Link href={`/learn?id=${s.topicId}`} className="text-xs text-emerald-300 hover:underline">source →</Link>
                        </span>
                      </motion.li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-zinc-400">No grounded answer. RAG would rather say so than hallucinate.</p>
                )}
              </Stage>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Stage({ show, title, subtitle, children }: { show: boolean; title: string; subtitle: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-5">
          <h2 className="font-display text-lg font-semibold text-white">{title}</h2>
          <p className="mb-4 text-xs text-zinc-500">{subtitle}</p>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function EvidenceCard({ hit, rank, terms }: { hit: AskHit; rank: number; terms: string[] }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: rank * 0.15 }}
      className="rounded-2xl border border-white/10 bg-black/30 p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-emerald-300">#{rank + 1} · {hit.topicBadge} · {hit.sectionTitle}</span>
        <span className="tabular-nums text-zinc-500">re-rank {hit.rerankScore?.toFixed(2)} · coverage {Math.round((hit.coverage ?? 0) * 100)}%</span>
      </div>
      <p className="line-clamp-5 whitespace-pre-line text-sm text-zinc-300"><Highlight text={hit.text} terms={terms} /></p>
      <Link href={`/learn?id=${hit.topicId}`} className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">
        Open {hit.topicBadge}: {hit.topicTitle} <ArrowRight size={12} />
      </Link>
    </motion.div>
  );
}
