"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  Gauge, ListRestart, Pause, Play, Repeat, SkipBack, SkipForward, Volume2, VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Beat, Diagram as DiagramData, SectionKind, Topic } from "@/lib/types";
import { Diagram } from "./Diagram";
import { Prose } from "./Prose";
import { Narrator } from "./narrator/Narrator";
import { SpeechBubble } from "./narrator/SpeechBubble";
import { cueFor, type Cue } from "./narrator/mood";
import { useSpeech } from "./narrator/SpeechProvider";

type SceneKind = SectionKind | "intro" | "outro" | "flow";

export interface Frame {
  key: string;
  sceneId: string;
  sceneTitle: string;
  sceneKind: SceneKind;
  say: string;
  bubble: string;
  beat?: Beat;
  flow?: { diagram: DiagramData; step: number; sectionId: string };
  cue: Cue;
}

const STORY_KINDS = new Set<SectionKind>(["story", "problem", "concept", "hook", "why", "final", "next"]);
const VERBS = ["flows to", "hands off to", "passes it to", "feeds", "sends it on to"];
const SPEEDS = [0.85, 1, 1.15, 1.3];

const clean = (s: string) =>
  s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/→/g, " leads to ").replace(/\s+/g, " ").trim();

function bubbleFor(beat: Beat): string {
  if (beat.type === "list" && beat.items) return beat.items.map((i) => `• ${i}`).join("\n");
  if (beat.type === "code") return "Here is how that looks in code.";
  return beat.text;
}

export function buildFrames(topic: Topic): Frame[] {
  const frames: Frame[] = [];
  const title = `${topic.badge} — ${topic.subtitle}`;
  const hello = `Welcome to ${topic.badge}: ${topic.subtitle}. Let me tell you the story.`;
  frames.push({
    key: "intro", sceneId: "intro", sceneTitle: title, sceneKind: "intro",
    say: clean(hello), bubble: hello, cue: { mood: "happy", gesture: "wave" },
  });

  const diagrams = topic.sections.filter((s) => s.diagram);
  const walkthrough = diagrams.find((s) => !s.diagram!.cloud) ?? diagrams[0];

  for (const s of topic.sections) {
    if (s.diagram) {
      if (s !== walkthrough) continue;
      const d = s.diagram;
      const label = (id: string) => d.nodes.find((n) => n.id === id)?.label ?? id;
      const intro = `Here's how it all flows. Watch the diagram.`;
      frames.push({
        key: `${s.id}-intro`, sceneId: s.id, sceneTitle: s.title, sceneKind: "flow", say: intro, bubble: intro,
        flow: { diagram: d, step: -1, sectionId: s.id }, cue: { mood: "explaining", gesture: "point" },
      });
      const seen = new Set<string>();
      d.steps.forEach((step, i) => {
        const from = label(step.from);
        const to = label(step.to);
        let line: string;
        if (i === 0) line = `It starts with ${from}, which ${VERBS[0]} ${to}.`;
        else if (seen.has(step.to)) line = `Then ${from} goes back to ${to}, closing the loop.`;
        else line = `${from} ${VERBS[i % VERBS.length]} ${to}.`;
        seen.add(step.from);
        seen.add(step.to);
        frames.push({
          key: `${s.id}-step-${i}`, sceneId: s.id, sceneTitle: s.title, sceneKind: "flow",
          say: clean(line), bubble: `${from} → ${to}`, flow: { diagram: d, step: i, sectionId: s.id },
          cue: { mood: i === d.steps.length - 1 ? "happy" : "explaining", gesture: i % 2 ? "point" : "book" },
        });
      });
      continue;
    }
    if (!STORY_KINDS.has(s.kind)) continue;
    s.beats.forEach((beat, i) => {
      if (beat.type === "code") return;
      frames.push({
        key: `${s.id}-${i}`, sceneId: s.id, sceneTitle: s.title, sceneKind: s.kind,
        say: beat.say, bubble: bubbleFor(beat), beat, cue: cueFor(beat.text, s.kind, beat.type, i),
      });
    });
  }

  const hook = topic.hook ? topic.hook.split("\n").join(" ") : null;
  const bye = hook
    ? `That's ${topic.badge}! Remember: ${hook}. Ready to practise?`
    : `That's ${topic.badge}! Ready to practise?`;
  frames.push({
    key: "outro", sceneId: "outro", sceneTitle: "The end", sceneKind: "outro",
    say: clean(bye), bubble: bye, cue: { mood: "proud", gesture: "raise" },
  });
  return frames;
}

function isTypingTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(el.tagName));
}

interface StoryPlayerProps {
  topic: Topic;
  onFinished?: () => void;
  onNextTab?: () => void;
}

export function StoryPlayer({ topic, onFinished, onNextTab }: StoryPlayerProps) {
  const frames = useMemo(() => buildFrames(topic), [topic]);
  const speech = useSpeech();
  const { speak, stop } = speech;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reveal, setReveal] = useState(1);
  const [finished, setFinished] = useState(false);
  const [auto, setAuto] = useState(true);

  const indexRef = useRef(index);
  const autoRef = useRef(auto);
  const finishedCb = useRef(onFinished);
  useEffect(() => {
    indexRef.current = index;
    autoRef.current = auto;
    finishedCb.current = onFinished;
  });

  const frame = frames[Math.min(index, frames.length - 1)];

  useEffect(() => {
    stop();
    setIndex(0);
    setPlaying(false);
    setFinished(false);
    setReveal(1);
  }, [topic.id, stop]);

  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!playing) return;
    let timer = 0;
    setReveal(0);
    speak(frame.say, {
      onProgress: setReveal,
      onEnd: () => {
        if (!autoRef.current) {
          setPlaying(false);
          return;
        }
        timer = window.setTimeout(() => {
          const next = indexRef.current + 1;
          if (next >= frames.length) {
            setPlaying(false);
            setFinished(true);
            finishedCb.current?.();
          } else {
            setIndex(next);
          }
        }, frame.flow ? 300 : 520);
      },
    });
    return () => window.clearTimeout(timer);
  }, [playing, frame, frames.length, speak]);

  const go = useCallback((i: number) => {
    const clamped = Math.max(0, Math.min(frames.length - 1, i));
    setIndex(clamped);
    setFinished(false);
    if (!playing) setReveal(1);
  }, [frames.length, playing]);

  const toggle = useCallback(() => {
    if (playing) {
      stop();
      setPlaying(false);
      setReveal(1);
      return;
    }
    if (finished || index >= frames.length - 1) {
      setIndex(0);
      setFinished(false);
    }
    setPlaying(true);
  }, [playing, finished, index, frames.length, stop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") go(indexRef.current + 1);
      if (e.key === "ArrowLeft") go(indexRef.current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, go]);

  const speakingNow = playing && speech.speaking;
  const sceneIndex = useMemo(() => {
    const ids: string[] = [];
    frames.forEach((f) => { if (!ids.includes(f.sceneId)) ids.push(f.sceneId); });
    return ids;
  }, [frames]);
  const voiceOn = speech.settings.enabled && speech.supported;
  const rate = speech.settings.rate;

  return (
    <div className="glass overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-3">
        <AnimatePresence mode="wait">
          <motion.p key={frame.sceneId} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }}
            className="truncate text-sm font-semibold text-emerald-200">
            <span className="mr-2 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] uppercase tracking-wider text-emerald-300">
              Scene {sceneIndex.indexOf(frame.sceneId) + 1}/{sceneIndex.length}
            </span>
            {frame.sceneTitle.replace(/^(\p{Extended_Pictographic}\uFE0F?)\s*/u, "$1\u2002")}
          </motion.p>
        </AnimatePresence>
        <span className="text-xs tabular-nums text-zinc-500">{index + 1} / {frames.length}</span>
      </div>

      <div className="grid gap-6 p-5 md:p-7 lg:grid-cols-[230px_1fr]">
        <div className="flex flex-col items-center gap-2">
          <Narrator mood={frame.cue.mood} gesture={frame.cue.gesture} speaking={speakingNow}
            size={210} className="max-w-[46vw] drop-shadow-[0_20px_40px_rgba(16,185,129,0.15)]"
            onClick={toggle} label="RAG the librarian. Click to play or pause the story." />
          <p className="text-xs text-zinc-500">{playing ? "Click RAG or press Space to pause" : "Click RAG or press Space to play"}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <SpeechBubble text={frame.bubble} progress={playing ? reveal : 1} mood={frame.cue.mood}
            speaking={speakingNow} className="hidden lg:block" />
          <SpeechBubble text={frame.bubble} progress={playing ? reveal : 1} mood={frame.cue.mood}
            speaking={speakingNow} tail="none" className="lg:hidden" />
          <Board frame={frame} topic={topic} />
        </div>
      </div>

      {/* timeline */}
      <div className="px-5">
        <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" role="group" aria-label="Story timeline">
          {frames.map((f, i) => (
            <button key={f.key} type="button" onClick={() => go(i)} aria-label={`Go to line ${i + 1}`}
              className={`h-full flex-1 transition-colors ${i < index ? "bg-emerald-400/70" : i === index ? "bg-amber-300" : "bg-white/10 hover:bg-white/25"}`} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2">
          <IconButton label="Previous line" onClick={() => go(index - 1)} disabled={index === 0}><SkipBack size={18} /></IconButton>
          <motion.button type="button" onClick={toggle} whileTap={{ scale: 0.94 }}
            className="relative flex h-12 items-center gap-2 rounded-full bg-emerald-400 px-6 font-semibold text-emerald-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-300">
            {!playing && index === 0 && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40" aria-hidden />}
            <span className="relative flex items-center gap-2">
              {playing ? <Pause size={18} /> : finished ? <Repeat size={18} /> : <Play size={18} />}
              {playing ? "Pause" : finished ? "Replay" : index === 0 ? "Play story" : "Resume"}
            </span>
          </motion.button>
          <IconButton label="Next line" onClick={() => go(index + 1)} disabled={index >= frames.length - 1}><SkipForward size={18} /></IconButton>
          <IconButton label="Restart" onClick={() => { stop(); setPlaying(false); go(0); }}><ListRestart size={18} /></IconButton>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => speech.updateSettings({ enabled: !speech.settings.enabled })}
            disabled={!speech.supported}
            className="chip" title={speech.supported ? "Toggle RAG's voice" : "This browser has no speech synthesis; text plays silently"}>
            {voiceOn ? <Volume2 size={15} /> : <VolumeX size={15} />} {voiceOn ? "Voice on" : "Silent"}
          </button>
          <button type="button" className="chip" title="Speaking speed"
            onClick={() => speech.updateSettings({ rate: SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length] ?? 1 })}>
            <Gauge size={15} /> {rate}×
          </button>
          <label className="chip cursor-pointer select-none">
            <input name="autoAdvance" type="checkbox" className="accent-emerald-400" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Auto-advance
          </label>
        </div>
      </div>

      <AnimatePresence>
        {finished && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            className="border-t border-emerald-400/20 bg-emerald-400/5 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-emerald-100">🎉 Story complete! Next, explore the concepts and architecture.</p>
              {onNextTab && (
                <button type="button" onClick={onNextTab} className="btn-primary">Continue to Learn →</button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function IconButton({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-200 transition hover:bg-white/10 disabled:opacity-30">
      {children}
    </button>
  );
}

function Board({ frame, topic }: { frame: Frame; topic: Topic }) {
  const boardKey = frame.flow ? `flow-${frame.flow.sectionId}` : frame.key;
  return (
    <div className="relative min-h-[260px] overflow-hidden rounded-2xl border border-white/5 bg-black/30 p-5">
      <AnimatePresence mode="wait">
        <motion.div key={boardKey} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28 }}>
          {frame.flow ? (
            <FlowBoard diagram={frame.flow.diagram} step={frame.flow.step} />
          ) : frame.sceneKind === "intro" ? (
            <div className="flex min-h-[220px] flex-col justify-center gap-3">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">{topic.badge}</p>
              <h3 className="font-display text-3xl font-bold text-white md:text-4xl">{topic.subtitle}</h3>
              <p className="text-zinc-400">{topic.phase.title}</p>
              <div className="flex flex-wrap gap-2 pt-2 text-xs text-zinc-400">
                <span className="chip">⏱ {topic.stats.readMinutes} min</span>
                <span className="chip">📊 {topic.stats.diagrams} diagrams</span>
                <span className="chip">🎯 {topic.stats.questions} questions</span>
              </div>
            </div>
          ) : frame.sceneKind === "outro" ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">⚡ Mental hook</p>
              <p className="whitespace-pre-line font-display text-2xl font-bold text-white md:text-3xl">{topic.hook ?? topic.subtitle}</p>
            </div>
          ) : frame.beat ? (
            <BeatView beat={frame.beat} kind={frame.sceneKind} />
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function BeatView({ beat, kind }: { beat: Beat; kind: SceneKind }) {
  if (beat.type === "heading") {
    return (
      <div className="flex min-h-[220px] items-center">
        <h3 className="font-display text-3xl font-bold text-white md:text-4xl">{beat.text}</h3>
      </div>
    );
  }
  if (beat.type === "list" && beat.items) {
    const Tag = beat.ordered ? "ol" : "ul";
    return (
      <Tag className="flex min-h-[220px] flex-col justify-center gap-3">
        {beat.items.map((item, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.22 }}
            className="flex items-start gap-3 text-lg text-zinc-100 md:text-xl">
            <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-xs font-bold text-emerald-300">
              {beat.ordered ? i + 1 : "•"}
            </span>
            <span>{item}</span>
          </motion.li>
        ))}
      </Tag>
    );
  }
  const accent = kind === "problem" ? "border-amber-400/50" : kind === "hook" ? "border-amber-300/60" : "border-emerald-400/40";
  return (
    <div className="flex min-h-[220px] items-center">
      <div className={`border-l-4 pl-5 ${accent}`}>
        <Prose html={beat.html} className="story-text" />
      </div>
    </div>
  );
}

function FlowBoard({ diagram, step }: { diagram: DiagramData; step: number }) {
  const label = (id: string) => diagram.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_220px]">
      <Diagram diagram={diagram} activeStep={step} maxHeight={420} />
      <ol className="flex max-h-[420px] flex-col gap-1.5 overflow-y-auto pr-1 text-sm">
        {diagram.steps.map((s, i) => (
          <li key={i}
            className={`rounded-lg border px-3 py-2 transition-all ${i === step ? "border-amber-300/60 bg-amber-300/10 text-amber-100" : i < step ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-200/80" : "border-white/5 text-zinc-500"}`}>
            <span className="mr-1.5 text-[11px] font-bold opacity-60">{i + 1}</span>
            {label(s.from)} <span className="opacity-60">→</span> {label(s.to)}
          </li>
        ))}
      </ol>
    </div>
  );
}
