"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface Progress {
  completed: Record<string, string>; // topicId -> ISO date
  storySeen: Record<string, boolean>;
  known: Record<string, number[]>; // topicId -> flashcard indexes marked "got it"
  quizBest: Record<string, number>; // quiz key -> best percentage
  xp: number;
  lastTopic: string | null;
  activeDays: string[]; // YYYY-MM-DD
}

const EMPTY: Progress = { completed: {}, storySeen: {}, known: {}, quizBest: {}, xp: 0, lastTopic: null, activeDays: [] };
const KEY = "rag-learning-progress-v1";

export const LEVELS = [
  { min: 0, title: "Curious Reader" },
  { min: 120, title: "Apprentice Librarian" },
  { min: 350, title: "Retriever" },
  { min: 700, title: "Re-Ranker" },
  { min: 1200, title: "Agent Architect" },
  { min: 2000, title: "RAG Master" },
];

export function levelFor(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    title: cur.title,
    nextTitle: next?.title ?? null,
    progress: next ? (xp - cur.min) / (next.min - cur.min) : 1,
    toNext: next ? next.min - xp : 0,
  };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function streakOf(days: string[]): number {
  const set = new Set(days);
  let streak = 0;
  const d = new Date();
  for (;;) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!set.has(key)) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

interface Toast { id: number; text: string }

interface ProgressContextValue {
  progress: Progress;
  ready: boolean;
  addXp: (amount: number, reason?: string) => void;
  completeTopic: (topicId: string) => boolean; // true the first time
  markStory: (topicId: string) => boolean;
  setKnown: (topicId: string, index: number, known: boolean) => void;
  recordQuiz: (key: string, percent: number) => void;
  visit: (topicId: string) => void;
  reset: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(EMPTY);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const latest = useRef(progress);
  useEffect(() => {
    latest.current = progress;
  }, [progress]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setProgress({ ...EMPTY, ...JSON.parse(saved) });
    } catch {
      /* ignore corrupt storage */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(progress));
    } catch {
      /* storage full or blocked */
    }
  }, [progress, ready]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
  }, []);

  const touch = (p: Progress): Progress => {
    const d = today();
    return p.activeDays.includes(d) ? p : { ...p, activeDays: [...p.activeDays.slice(-60), d] };
  };

  const addXp = useCallback((amount: number, reason?: string) => {
    if (amount <= 0) return;
    setProgress((p) => touch({ ...p, xp: p.xp + amount }));
    toast(`+${amount} XP${reason ? ` · ${reason}` : ""}`);
  }, [toast]);

  const completeTopic = useCallback((topicId: string) => {
    if (latest.current.completed[topicId]) return false;
    latest.current = { ...latest.current, completed: { ...latest.current.completed, [topicId]: new Date().toISOString() } };
    setProgress((p) => (p.completed[topicId] ? p
      : touch({ ...p, completed: { ...p.completed, [topicId]: new Date().toISOString() } })));
    return true;
  }, []);

  const markStory = useCallback((topicId: string) => {
    if (latest.current.storySeen[topicId]) return false;
    latest.current = { ...latest.current, storySeen: { ...latest.current.storySeen, [topicId]: true } };
    setProgress((p) => (p.storySeen[topicId] ? p : touch({ ...p, storySeen: { ...p.storySeen, [topicId]: true } })));
    return true;
  }, []);

  const setKnown = useCallback((topicId: string, index: number, known: boolean) => {
    setProgress((p) => {
      const cur = new Set(p.known[topicId] ?? []);
      if (known) cur.add(index);
      else cur.delete(index);
      return touch({ ...p, known: { ...p.known, [topicId]: [...cur].sort((a, b) => a - b) } });
    });
  }, []);

  const recordQuiz = useCallback((key: string, percent: number) => {
    setProgress((p) => touch({ ...p, quizBest: { ...p.quizBest, [key]: Math.max(percent, p.quizBest[key] ?? 0) } }));
  }, []);

  const visit = useCallback((topicId: string) => {
    setProgress((p) => (p.lastTopic === topicId ? touch(p) : touch({ ...p, lastTopic: topicId })));
  }, []);

  const reset = useCallback(() => setProgress(EMPTY), []);

  const value = useMemo(
    () => ({ progress, ready, addXp, completeTopic, markStory, setKnown, recordQuiz, visit, reset }),
    [progress, ready, addXp, completeTopic, markStory, setKnown, recordQuiz, visit, reset],
  );

  return (
    <ProgressContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              className="rounded-full border border-amber-300/40 bg-zinc-900/95 px-4 py-1.5 text-sm font-semibold text-amber-200 shadow-lg shadow-black/40">
              ✨ {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ProgressContext.Provider>
  );
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside <ProgressProvider>");
  return ctx;
}
