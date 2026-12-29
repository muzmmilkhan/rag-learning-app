"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, RotateCcw, Shuffle, Volume2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { QA } from "@/lib/types";
import { useProgress } from "./ProgressProvider";
import { useSpeech } from "./narrator/SpeechProvider";

export function Flashcards({ topicId, qa }: { topicId: string; qa: QA[] }) {
  const { progress, setKnown, addXp } = useProgress();
  const { speak, stop } = useSpeech();
  const [order, setOrder] = useState<number[]>(() => qa.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dir, setDir] = useState(1);
  const known = useMemo(() => new Set(progress.known[topicId] ?? []), [progress.known, topicId]);

  useEffect(() => {
    setOrder(qa.map((_, i) => i));
    setPos(0);
    setFlipped(false);
  }, [qa]);
  useEffect(() => stop, [stop]);

  if (!qa.length) return null;
  const index = order[pos] ?? 0;
  const card = qa[index];

  const move = (delta: number) => {
    stop();
    setDir(delta);
    setFlipped(false);
    setPos((p) => (p + delta + order.length) % order.length);
  };
  const mark = (isKnown: boolean) => {
    if (isKnown && !known.has(index)) addXp(5, "card learned");
    setKnown(topicId, index, isKnown);
    move(1);
  };
  const shuffle = () => {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
    setPos(0);
    setFlipped(false);
  };
  const listen = () => speak(flipped ? card.a.replace(/•/g, "") : card.q);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-semibold text-white">Interview flashcards</h3>
          <p className="text-sm text-zinc-400">Tap the card to flip it. Mark the ones you know.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right text-xs text-zinc-400">
            <span className="font-semibold text-emerald-300">{known.size}</span> / {qa.length} learned
            <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full bg-emerald-400" animate={{ width: `${(known.size / qa.length) * 100}%` }} />
            </div>
          </div>
          <button type="button" onClick={shuffle} className="chip" title="Shuffle"><Shuffle size={15} /></button>
        </div>
      </div>

      <div className="relative h-[300px] [perspective:1400px] md:h-[280px]">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <motion.div key={`${index}-${pos}`} custom={dir}
            initial={{ opacity: 0, x: dir * 60, rotate: dir * 2 }} animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={{ opacity: 0, x: -dir * 60, rotate: -dir * 2 }} transition={{ duration: 0.3 }}
            className="absolute inset-0">
            <motion.button type="button" onClick={() => setFlipped((f) => !f)}
              animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: "spring", stiffness: 160, damping: 20 }}
              className="relative h-full w-full text-left [transform-style:preserve-3d]" aria-label={flipped ? "Show question" : "Show answer"}>
              <div className="absolute inset-0 flex flex-col rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/15 via-zinc-900 to-zinc-950 p-6 [backface-visibility:hidden]">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Question {pos + 1} of {qa.length}</span>
                <p className="mt-4 flex-1 font-display text-2xl font-semibold leading-snug text-white">{card.q}</p>
                <span className="text-xs text-zinc-500">Tap to reveal the answer ↻</span>
                {known.has(index) && <span className="absolute right-5 top-5 rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs text-emerald-300">✓ learned</span>}
              </div>
              <div className="absolute inset-0 flex flex-col overflow-y-auto rounded-3xl border border-amber-300/25 bg-gradient-to-br from-amber-400/10 via-zinc-900 to-zinc-950 p-6 [backface-visibility:hidden] [transform:rotateY(180deg)]">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Answer</span>
                <p className="mt-4 flex-1 whitespace-pre-line text-lg leading-relaxed text-zinc-100">{card.a}</p>
              </div>
            </motion.button>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button type="button" onClick={() => move(-1)} className="chip" aria-label="Previous card"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => move(1)} className="chip" aria-label="Next card"><ChevronRight size={16} /></button>
          <button type="button" onClick={listen} className="chip"><Volume2 size={15} /> Listen</button>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => mark(false)} className="chip"><RotateCcw size={15} /> Still learning</button>
          <button type="button" onClick={() => mark(true)} className="btn-primary"><Check size={16} /> Got it</button>
        </div>
      </div>
    </div>
  );
}
