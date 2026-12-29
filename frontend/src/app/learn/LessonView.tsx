"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Volume2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApi } from "@/lib/api";
import { celebrate } from "@/lib/celebrate";
import type { Section, Topic } from "@/lib/types";
import { ArchitectureViewer } from "@/components/ArchitectureViewer";
import { Flashcards } from "@/components/Flashcards";
import { Prose } from "@/components/Prose";
import { useProgress } from "@/components/ProgressProvider";
import { Quiz } from "@/components/Quiz";
import { StoryPlayer } from "@/components/StoryPlayer";
import { Narrator } from "@/components/narrator/Narrator";
import { SpeechBubble } from "@/components/narrator/SpeechBubble";
import { useSpeech } from "@/components/narrator/SpeechProvider";
import type { Gesture, Mood } from "@/components/narrator/mood";

type Tab = "story" | "learn" | "architecture" | "practice" | "recap";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "story", label: "Story", icon: "🎬" },
  { id: "learn", label: "Learn", icon: "🧠" },
  { id: "architecture", label: "Architecture", icon: "🏗️" },
  { id: "practice", label: "Practice", icon: "🎯" },
  { id: "recap", label: "Recap", icon: "⚡" },
];

// On the other tabs RAG already appears inside the panel (architecture, quiz, recap).
const TIPS = {
  learn: { text: "Tap 🔊 Listen on any card and I'll read it to you.", mood: "explaining" as Mood, gesture: "book" as Gesture },
};

const LEARN_KINDS = new Set(["problem", "concept", "code"]);
const RECAP_KINDS = new Set(["why", "usecases", "final", "next"]);

export function LessonView() {
  const params = useSearchParams();
  const id = params.get("id") || "journey-day-01";
  const { data: topic, error } = useApi<Topic>(`/topics/${encodeURIComponent(id)}`);
  const [tab, setTab] = useState<Tab>("story");
  const { visit, markStory, addXp, completeTopic, progress } = useProgress();
  const speech = useSpeech();
  const [guide, setGuide] = useState<{ text: string; mood: Mood; gesture: Gesture } | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);

  useEffect(() => {
    if (topic) visit(topic.id);
  }, [topic, visit]);

  useEffect(() => {
    setTab("story");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [id]);

  useEffect(() => {
    speech.stop();
    setGuide(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  if (error) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl rounded-3xl p-8 text-center">
        <Narrator size={140} mood="worried" />
        <p className="mt-4 text-lg text-white">I couldn&apos;t find that lesson.</p>
        <p className="mt-1 text-sm text-zinc-400">{error.message}</p>
        <Link href="/" className="btn-primary mt-5">Back to the journey</Link>
      </div>
    );
  }
  if (!topic) return <div className="glass mt-6 h-[480px] animate-pulse rounded-3xl" />;

  const done = !!progress.completed[topic.id];
  const readSection = (s: Section) => {
    setGuideOpen(true);
    setGuide({ text: `Reading “${s.heading}”…`, mood: "explaining", gesture: "book" });
    speech.speak(s.beats.map((b) => b.say).join(" "), { onEnd: () => setGuide(null) });
  };
  const finishStory = () => {
    if (markStory(topic.id)) addXp(20, "story finished");
  };
  const complete = () => {
    if (completeTopic(topic.id)) {
      addXp(50, "lesson complete");
      celebrate("big");
    }
  };

  const tip = tab === "learn" ? guide ?? TIPS.learn : null;
  const learnSections = topic.sections.filter((s) => LEARN_KINDS.has(s.kind));
  const storySections = topic.sections.filter((s) => s.kind === "story");
  const recapSections = topic.sections.filter((s) => RECAP_KINDS.has(s.kind));
  const hookSection = topic.sections.find((s) => s.kind === "hook");

  return (
    <div className="space-y-6">
      {/* header */}
      <motion.header key={topic.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pt-2">
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <Link href="/" className="hover:text-zinc-300">Journey</Link>
          <span>/</span>
          <span>Phase {topic.phase.number} · {topic.phase.title}</span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-emerald-300">{topic.badge}</p>
            <h1 className="mt-1 font-display text-3xl font-bold leading-tight text-white md:text-5xl">{topic.subtitle}</h1>
          </div>
          <div className="flex items-center gap-2">
            {done && <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 py-1.5 text-sm text-emerald-300"><CheckCircle2 size={15} /> Complete</span>}
            {topic.prev && (
              <Link href={`/learn?id=${topic.prev.id}`} className="chip" title={topic.prev.subtitle}><ArrowLeft size={15} /> {topic.prev.badge}</Link>
            )}
            {topic.next && (
              <Link href={`/learn?id=${topic.next.id}`} className="chip" title={topic.next.subtitle}>{topic.next.badge} <ArrowRight size={15} /></Link>
            )}
          </div>
        </div>
      </motion.header>

      {/* tabs */}
      <div className="sticky top-16 z-40 -mx-4 overflow-x-auto bg-[#07080b]/85 px-4 py-2 backdrop-blur md:mx-0 md:rounded-full md:px-1.5">
        <div className="flex w-max gap-1 md:w-auto" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={`relative rounded-full px-4 py-2 text-sm font-medium transition ${tab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"}`}>
              {tab === t.id && <motion.span layoutId="lesson-tab" className="absolute inset-0 rounded-full border border-emerald-400/30 bg-emerald-400/10" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
              <span className="relative inline-flex items-center gap-1.5"><span aria-hidden>{t.icon}</span>{t.label}</span>
              {t.id === "story" && progress.storySeen[topic.id] && <span className="relative ml-1 text-emerald-400">✓</span>}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
          {tab === "story" && <StoryPlayer topic={topic} onFinished={finishStory} onNextTab={() => setTab("learn")} />}

          {tab === "learn" && (
            <div className="space-y-4">
              {storySections.length > 0 && <ReadStory sections={storySections} />}
              {learnSections.map((s, i) => <SectionCard key={s.id} section={s} index={i} onListen={() => readSection(s)} />)}
              <NextTabButton label="See it as architecture" onClick={() => setTab("architecture")} />
            </div>
          )}

          {tab === "architecture" && (
            <div className="space-y-4">
              <ArchitectureViewer sections={topic.sections} />
              <NextTabButton label="Practise what you learned" onClick={() => setTab("practice")} />
            </div>
          )}

          {tab === "practice" && (
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="glass rounded-3xl p-6"><Flashcards topicId={topic.id} qa={topic.qa} /></div>
              <div className="glass rounded-3xl p-6"><Quiz topicId={topic.id} count={Math.min(6, Math.max(4, topic.qa.length + 2))} /></div>
            </div>
          )}

          {tab === "recap" && (
            <div className="space-y-4">
              {(topic.hook || hookSection) && (
                <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className="relative overflow-hidden rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-300/15 via-zinc-900 to-violet-500/10 p-8 text-center">
                  <p className="text-sm font-bold uppercase tracking-[0.2em] text-amber-300">⚡ Mental hook</p>
                  <p className="mt-3 whitespace-pre-line font-display text-3xl font-bold text-white md:text-4xl">{topic.hook}</p>
                </motion.div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                {recapSections.map((s, i) => <SectionCard key={s.id} section={s} index={i} onListen={() => readSection(s)} />)}
              </div>
              <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
                <div className="flex items-center gap-4">
                  <Narrator size={88} mood={done ? "proud" : "happy"} gesture={done ? "raise" : "wave"} />
                  <div>
                    <p className="font-display text-lg font-semibold text-white">{done ? "Lesson complete!" : "Ready to wrap up?"}</p>
                    <p className="text-sm text-zinc-400">{done ? "Nice work. On to the next chapter of RAG's story." : "Mark it complete to earn 50 XP and track your journey."}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!done && <button type="button" onClick={complete} className="btn-primary !px-5 !py-2.5"><CheckCircle2 size={17} /> Mark complete</button>}
                  {topic.next && (
                    <Link href={`/learn?id=${topic.next.id}`} className={done ? "btn-primary !px-5 !py-2.5" : "btn-ghost"}>
                      Next: {topic.next.badge} <ArrowRight size={16} />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* floating guide */}
      <AnimatePresence>
        {tip && (
          guideOpen ? (
            <motion.div key="guide" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
              className="fixed bottom-4 right-4 z-50 flex max-w-sm items-end gap-2">
              <div className="relative">
                <SpeechBubble text={tip.text} mood={tip.mood} speaking={speech.speaking && !!guide} tail="none" className="!py-3 text-sm" />
                <button type="button" onClick={() => { speech.stop(); setGuide(null); setGuideOpen(false); }} aria-label="Hide RAG"
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-zinc-800 text-zinc-400 hover:text-white">
                  <X size={12} />
                </button>
              </div>
              <Narrator size={92} mood={tip.mood} gesture={tip.gesture} speaking={speech.speaking && !!guide}
                onClick={() => speech.speak(tip.text)} label="RAG. Click to hear the tip." />
            </motion.div>
          ) : (
            <motion.button key="guide-min" type="button" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              onClick={() => setGuideOpen(true)} aria-label="Show RAG"
              className="fixed bottom-4 right-4 z-50 rounded-full border border-emerald-400/30 bg-zinc-900 p-1 shadow-xl">
              <Narrator size={52} mood="happy" />
            </motion.button>
          )
        )}
      </AnimatePresence>
    </div>
  );
}

function SectionCard({ section, index, onListen }: { section: Section; index: number; onListen: () => void }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }}
      className="glass rounded-3xl p-6">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-white">
          <span className="mr-2">{section.emoji || "📘"}</span>{section.heading}
        </h2>
        {section.beats.length > 0 && (
          <button type="button" onClick={onListen} className="chip shrink-0"><Volume2 size={14} /> Listen</button>
        )}
      </div>
      <Prose html={section.html} />
    </motion.section>
  );
}

function ReadStory({ sections }: { sections: Section[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="glass rounded-3xl">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between p-5 text-left">
        <span className="font-display text-lg font-semibold text-white">📖 Prefer reading? The full story text</span>
        <ChevronDown size={18} className={`text-zinc-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-6 px-6 pb-6">
              {sections.map((s) => (
                <div key={s.id}>
                  <h3 className="mb-2 font-display font-semibold text-emerald-200">{s.title}</h3>
                  <Prose html={s.html} />
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NextTabButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="flex justify-end pt-2">
      <button type="button" onClick={onClick} className="btn-primary !px-5 !py-2.5">{label} <ArrowRight size={16} /></button>
    </div>
  );
}
