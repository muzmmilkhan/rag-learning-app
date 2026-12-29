"use client";

import { motion } from "motion/react";
import { ArrowRight, BookOpen, CheckCircle2, Clock, MessageCircleQuestion, Network, Play, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useApi } from "@/lib/api";
import type { Course, Phase, TopicSummary } from "@/lib/types";
import { levelFor, useProgress } from "@/components/ProgressProvider";
import { Narrator } from "@/components/narrator/Narrator";
import { SpeechBubble } from "@/components/narrator/SpeechBubble";
import { useSpeech } from "@/components/narrator/SpeechProvider";
import type { Gesture, Mood } from "@/components/narrator/mood";

const GREETINGS: { text: string; mood: Mood; gesture: Gesture }[] = [
  { text: "Hi! I'm RAG, the librarian who never forgets. I don't memorise everything. I look it up first.", mood: "happy", gesture: "wave" },
  { text: "Across 28 lessons you'll watch me grow from a simple retriever into a whole team of agents.", mood: "excited", gesture: "raise" },
  { text: "Press Play on any lesson and I'll tell you my story, with live architecture diagrams.", mood: "explaining", gesture: "point" },
  { text: "Stuck? Ask me anything about the course and I'll show you exactly how I retrieve the answer.", mood: "thinking", gesture: "chin" },
];

export default function HomePage() {
  const { data: course, error } = useApi<Course>("/course");
  const { progress, ready } = useProgress();
  const { speak, speaking } = useSpeech();
  const [g, setG] = useState(0);
  const [talking, setTalking] = useState(false);
  const [started, setStarted] = useState(false);

  const allTopics = useMemo(() => course?.phases.flatMap((p) => p.topics) ?? [], [course]);
  const nextTopic = useMemo(
    () => allTopics.find((t) => !progress.completed[t.id]) ?? allTopics[0],
    [allTopics, progress.completed],
  );
  const resume = progress.lastTopic ? allTopics.find((t) => t.id === progress.lastTopic) : undefined;
  const doneCount = allTopics.filter((t) => progress.completed[t.id]).length;
  const lvl = levelFor(progress.xp);

  const greet = () => {
    const idx = started ? (g + 1) % GREETINGS.length : g;
    setG(idx);
    setStarted(true);
    setTalking(true);
    speak(GREETINGS[idx].text, { onEnd: () => setTalking(false) });
  };
  const greeting = GREETINGS[g];
  const cta = resume && !progress.completed[resume.id] ? resume : nextTopic;

  return (
    <div className="space-y-16">
      {/* hero */}
      <section className="grid items-center gap-10 pt-6 lg:grid-cols-[1.15fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
            <Sparkles size={13} /> Retrieval-Augmented Generation
          </p>
          <h1 className="font-display text-4xl font-bold leading-[1.05] text-white md:text-6xl">
            Learn RAG the way it should be taught:{" "}
            <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-violet-300 bg-clip-text text-transparent">as a story.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-zinc-400">
            Follow RAG the librarian from her first lookup to production-grade multi-agent systems.
            Every lesson is narrated, every architecture is a live diagram, and every idea ends in practice.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {cta && (
              <Link href={`/learn?id=${cta.id}`} className="btn-primary !px-6 !py-3 !text-base">
                <Play size={18} /> {doneCount || resume ? `Continue: ${cta.badge}` : "Start with Day 1"}
              </Link>
            )}
            <Link href="/ask" className="btn-ghost !px-6 !py-3 !text-base">
              <MessageCircleQuestion size={18} /> Ask RAG a question
            </Link>
          </div>
          {course && (
            <div className="mt-8 flex flex-wrap gap-2 text-sm text-zinc-400">
              <span className="chip"><BookOpen size={14} /> {course.totals.topics} lessons</span>
              <span className="chip"><Network size={14} /> {course.totals.diagrams} live diagrams</span>
              <span className="chip"><Trophy size={14} /> {course.totals.questions} interview questions</span>
            </div>
          )}
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }}
          className="relative flex flex-col items-center gap-4 sm:flex-row sm:items-end lg:flex-col lg:items-center xl:flex-row xl:items-end">
          <div className="absolute inset-0 -z-10 rounded-full bg-emerald-500/10 blur-3xl" aria-hidden />
          <Narrator size={260} mood={talking ? greeting.mood : "happy"} gesture={talking ? greeting.gesture : "wave"}
            speaking={talking && speaking} onClick={greet} label="RAG the librarian. Click to hear her." />
          <div className="max-w-sm">
            <SpeechBubble text={greeting.text} mood={greeting.mood} speaking={talking && speaking} tail="none" />
            <button type="button" onClick={greet} className="mt-2 text-xs text-emerald-300 hover:underline">
              {started ? "Tell me more →" : "🔊 Click RAG to hear her"}
            </button>
          </div>
        </motion.div>
      </section>

      {/* progress */}
      {ready && course && (
        <section className="grid gap-4 md:grid-cols-3">
          <StatCard label="Lessons complete" value={`${doneCount}/${allTopics.length}`} bar={doneCount / Math.max(1, allTopics.length)} />
          <StatCard label={`Level ${lvl.level} · ${lvl.title}`} value={`${progress.xp} XP`} bar={lvl.progress}
            hint={lvl.nextTitle ? `${lvl.toNext} XP to ${lvl.nextTitle}` : "Top level reached"} />
          <StatCard label="Stories heard" value={`${Object.keys(progress.storySeen).length}`} bar={Object.keys(progress.storySeen).length / Math.max(1, allTopics.length)} />
        </section>
      )}

      {/* how it works */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["🎬", "Listen to the story", "RAG narrates each lesson, line by line, with expressions and gestures."],
          ["🧠", "Learn the concept", "Problem, upgrade and core idea, in plain language with code."],
          ["🏗️", "Walk the architecture", "Step through live GCP, AWS and Azure diagrams node by node."],
          ["🎯", "Practise & ask", "Flashcards, quizzes, and an Ask-RAG playground that shows retrieval."],
        ].map(([icon, title, body], i) => (
          <motion.div key={title} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: i * 0.08 }} className="glass rounded-2xl p-5">
            <p className="text-2xl">{icon}</p>
            <p className="mt-3 font-display font-semibold text-white">{title}</p>
            <p className="mt-1 text-sm text-zinc-400">{body}</p>
          </motion.div>
        ))}
      </section>

      {/* journey */}
      <section id="journey" className="space-y-12">
        <div>
          <h2 className="font-display text-3xl font-bold text-white">The journey</h2>
          <p className="mt-1 text-zinc-400">Seven phases, in series order. Pick up anywhere.</p>
        </div>
        {error && (
          <div className="glass rounded-2xl p-6 text-rose-200">
            Couldn&apos;t reach the course API ({error.message}). Is the FastAPI backend running on port 8000?
          </div>
        )}
        {!course && !error && <div className="glass h-64 animate-pulse rounded-3xl" />}
        {course?.phases.map((phase) => (
          <PhaseBlock key={phase.id} phase={phase} completed={progress.completed} nextId={nextTopic?.id} />
        ))}
      </section>
    </div>
  );
}

function StatCard({ label, value, bar, hint }: { label: string; value: string; bar: number; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold text-white">{value}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300"
          initial={{ width: 0 }} animate={{ width: `${Math.round(bar * 100)}%` }} transition={{ duration: 0.8 }} />
      </div>
      {hint && <p className="mt-2 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

function PhaseBlock({ phase, completed, nextId }: { phase: Phase; completed: Record<string, string>; nextId?: string }) {
  const done = phase.topics.filter((t) => completed[t.id]).length;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 font-display text-xl font-bold text-emerald-300">
            {phase.number}
          </span>
          <div>
            <h3 className="font-display text-xl font-semibold text-white">{phase.title}</h3>
            <p className="text-sm text-zinc-500">{phase.tagline}</p>
          </div>
        </div>
        <span className="text-sm text-zinc-500">{done}/{phase.topics.length} complete</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {phase.topics.map((t, i) => (
          <TopicCard key={t.id} topic={t} index={i} done={!!completed[t.id]} isNext={t.id === nextId} />
        ))}
      </div>
    </div>
  );
}

function TopicCard({ topic, index, done, isNext }: { topic: TopicSummary; index: number; done: boolean; isNext: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }}
      transition={{ delay: index * 0.05 }} whileHover={{ y: -4 }}>
      <Link href={`/learn?id=${topic.id}`}
        className={`group relative flex h-full flex-col rounded-2xl border p-5 transition-colors ${
          isNext ? "border-amber-300/40 bg-amber-300/[0.06] shadow-lg shadow-amber-500/10"
          : done ? "border-emerald-400/25 bg-emerald-400/[0.05]"
          : "border-white/[0.07] bg-zinc-900/50 hover:border-emerald-400/30"}`}>
        <div className="mb-3 flex items-center justify-between">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${isNext ? "bg-amber-300/15 text-amber-200" : "bg-white/5 text-zinc-300"}`}>
            {isNext ? `Up next · ${topic.badge}` : topic.badge}
          </span>
          {done && <CheckCircle2 size={18} className="text-emerald-400" />}
        </div>
        <p className="font-display text-lg font-semibold leading-snug text-white">{topic.subtitle}</p>
        {topic.hook && <p className="mt-2 line-clamp-2 text-sm italic text-zinc-400">“{topic.hook.split("\n").join(" ")}”</p>}
        <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1"><Clock size={12} /> {topic.stats.readMinutes}m</span>
          <span className="flex items-center gap-1"><Network size={12} /> {topic.stats.diagrams}</span>
          <span className="flex items-center gap-1"><Trophy size={12} /> {topic.stats.questions}</span>
          <ArrowRight size={14} className="ml-auto text-emerald-400 opacity-0 transition group-hover:translate-x-1 group-hover:opacity-100" />
        </div>
      </Link>
    </motion.div>
  );
}
