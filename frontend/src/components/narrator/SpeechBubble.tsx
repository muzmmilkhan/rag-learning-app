"use client";

import { AnimatePresence, motion } from "motion/react";
import { MOOD_COLOR, type Mood } from "./mood";

interface SpeechBubbleProps {
  text: string;
  /** 0..1 of the text revealed (typewriter). */
  progress?: number;
  mood?: Mood;
  speaking?: boolean;
  tail?: "left" | "bottom" | "none";
  className?: string;
  speaker?: string;
}

export function SpeechBubble({
  text, progress = 1, mood = "neutral", speaking = false, tail = "left", className = "", speaker = "RAG",
}: SpeechBubbleProps) {
  const shown = progress >= 1 ? text : text.slice(0, Math.ceil(text.length * progress));
  const accent = MOOD_COLOR[mood];
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={text}
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.98 }}
        transition={{ duration: 0.22 }}
        className={`relative rounded-2xl border bg-zinc-900/90 px-5 py-4 shadow-2xl shadow-black/40 backdrop-blur ${className}`}
        style={{ borderColor: `${accent}55` }}
        aria-live="polite"
      >
        {tail === "left" && (
          <span aria-hidden className="absolute -left-2 top-8 h-4 w-4 rotate-45 border-b border-l bg-zinc-900"
            style={{ borderColor: `${accent}55` }} />
        )}
        {tail === "bottom" && (
          <span aria-hidden className="absolute -bottom-2 left-10 h-4 w-4 rotate-45 border-b border-r bg-zinc-900"
            style={{ borderColor: `${accent}55` }} />
        )}
        <p className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: accent }}>
          {speaker}
          {speaking && (
            <span className="flex items-end gap-[2px]" aria-hidden>
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="w-[3px] rounded-full" style={{ background: accent }}
                  animate={{ height: [3, 10, 3] }} transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </span>
          )}
        </p>
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-zinc-100 md:text-base">
          {shown}
          {progress < 1 && <span className="caret ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-current" />}
        </p>
      </motion.div>
    </AnimatePresence>
  );
}
