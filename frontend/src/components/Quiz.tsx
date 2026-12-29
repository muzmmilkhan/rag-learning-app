"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, RotateCcw, Trophy } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getJSON } from "@/lib/api";
import type { QuizQuestion } from "@/lib/types";
import { celebrate } from "@/lib/celebrate";
import { useProgress } from "./ProgressProvider";
import { Narrator } from "./narrator/Narrator";
import { SpeechBubble } from "./narrator/SpeechBubble";
import type { Gesture, Mood } from "./narrator/mood";

interface QuizProps {
  topicId?: string;
  count?: number;
  title?: string;
}

const CHEERS = ["Exactly right!", "Spot on!", "You've got it!", "Brilliant retrieval!", "That's the one!"];
const NUDGES = ["Not quite. Let's look at why.", "Close! Here's the right one.", "Hmm, that's a distractor."];

export function Quiz({ topicId, count = 6, title = "Quick quiz" }: QuizProps) {
  const { addXp, recordQuiz, progress } = useProgress();
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const key = topicId ?? "arena";

  useEffect(() => {
    let alive = true;
    setQuestions(null);
    setError(null);
    const params = new URLSearchParams({ count: String(count), seed: String(seed) });
    if (topicId) params.set("topic", topicId);
    getJSON<{ questions: QuizQuestion[] }>(`/quiz?${params}`, { fresh: true })
      .then((r) => { if (alive) { setQuestions(r.questions); setI(0); setPicked(null); setScore(0); } })
      .catch((e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [topicId, count, seed]);

  const q = questions?.[i];
  const done = !!questions && i >= questions.length;
  const total = questions?.length ?? 0;
  const pct = total ? Math.round((score / total) * 100) : 0;

  useEffect(() => {
    if (!done || !total) return;
    recordQuiz(key, pct);
    if (pct === 100) celebrate("big");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const choose = useCallback((option: number) => {
    if (!q || picked !== null) return;
    setPicked(option);
    if (option === q.answer) {
      setScore((s) => s + 1);
      addXp(10, "correct answer");
      celebrate("small");
    }
  }, [q, picked, addXp]);

  const reaction = useMemo((): { mood: Mood; gesture: Gesture; line: string } => {
    if (done) {
      if (pct >= 80) return { mood: "proud", gesture: "raise", line: `You scored ${score}/${total}. You're thinking like a RAG architect!` };
      if (pct >= 50) return { mood: "happy", gesture: "wave", line: `${score}/${total}! Good retrieval. One more round makes it stick.` };
      return { mood: "explaining", gesture: "book", line: `${score}/${total}. Revisit the story and cards, then try again. You'll get there.` };
    }
    if (!q) return { mood: "searching", gesture: "book", line: "Pulling questions from the library…" };
    if (picked === null) return { mood: "thinking", gesture: "chin", line: kindHint(q.kind) };
    if (picked === q.answer) return { mood: "excited", gesture: "raise", line: CHEERS[i % CHEERS.length] };
    return { mood: "worried", gesture: "rest", line: NUDGES[i % NUDGES.length] };
  }, [done, pct, score, total, q, picked, i]);

  if (error) return <p className="text-rose-300">Couldn&apos;t load the quiz: {error}</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <Narrator size={96} mood={reaction.mood} gesture={reaction.gesture} />
        <div className="min-w-[220px] flex-1">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display text-xl font-semibold text-white">{title}</h3>
            {progress.quizBest[key] !== undefined && (
              <span className="flex items-center gap-1 text-xs text-amber-300"><Trophy size={13} /> Best {progress.quizBest[key]}%</span>
            )}
          </div>
          <SpeechBubble text={reaction.line} mood={reaction.mood} className="!py-3" />
        </div>
      </div>

      {questions && !done && (
        <div className="flex gap-1.5">
          {questions.map((_, n) => (
            <span key={n} className={`h-1.5 flex-1 rounded-full ${n < i ? "bg-emerald-400" : n === i ? "bg-amber-300" : "bg-white/10"}`} />
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {done ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
            className="glass flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
            <p className="font-display text-5xl font-bold text-white">{pct}%</p>
            <p className="text-zinc-400">{score} of {total} correct · +{score * 10} XP</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-primary" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}>
                <RotateCcw size={16} /> New round
              </button>
              {!topicId && <Link href="/" className="chip">Back to the journey <ArrowRight size={15} /></Link>}
            </div>
          </motion.div>
        ) : q ? (
          <motion.div key={q.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
            className="glass rounded-3xl p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
              Question {i + 1} of {total} · {kindLabel(q.kind)}
            </p>
            <p className="mt-3 font-display text-xl font-semibold leading-snug text-white md:text-2xl">{q.prompt}</p>
            <div className="mt-5 grid gap-2.5">
              {q.options.map((opt, n) => {
                const state = picked === null ? "idle" : n === q.answer ? "right" : n === picked ? "wrong" : "muted";
                return (
                  <motion.button key={n} type="button" onClick={() => choose(n)} disabled={picked !== null}
                    whileHover={picked === null ? { x: 4 } : undefined}
                    animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : state === "right" ? { scale: [1, 1.02, 1] } : {}}
                    className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                      state === "right" ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-50"
                      : state === "wrong" ? "border-rose-400/70 bg-rose-400/10 text-rose-100"
                      : state === "muted" ? "border-white/5 text-zinc-500"
                      : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-emerald-400/40 hover:bg-emerald-400/5"}`}>
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${state === "right" ? "bg-emerald-400 text-emerald-950" : state === "wrong" ? "bg-rose-400 text-rose-950" : "bg-white/10 text-zinc-300"}`}>
                      {state === "right" ? "✓" : state === "wrong" ? "✕" : String.fromCharCode(65 + n)}
                    </span>
                    <span className="whitespace-pre-line">{opt}</span>
                  </motion.button>
                );
              })}
            </div>
            <AnimatePresence>
              {picked !== null && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden">
                  <div className="mt-5 rounded-2xl border border-white/10 bg-black/30 p-4 text-sm text-zinc-300">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-zinc-500">From {q.topicTitle}</p>
                    <p className="whitespace-pre-line">{q.explanation}</p>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <button type="button" className="btn-primary" onClick={() => { setPicked(null); setI((n) => n + 1); }}>
                      {i + 1 >= total ? "See results" : "Next question"} <ArrowRight size={16} />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div key="loading" className="glass h-64 animate-pulse rounded-3xl" />
        )}
      </AnimatePresence>
    </div>
  );
}

function kindLabel(kind: QuizQuestion["kind"]) {
  return { qa: "Interview", hook: "Mental hook", "hook-topic": "Which lesson?", flow: "Architecture flow" }[kind];
}

function kindHint(kind: QuizQuestion["kind"]) {
  return {
    qa: "An interviewer asks you this. Which answer would you give?",
    hook: "Which one-liner sums up this lesson?",
    "hook-topic": "Where in our story did we learn this?",
    flow: "Picture the diagram. What happens next?",
  }[kind];
}
