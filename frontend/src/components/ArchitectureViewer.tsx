"use client";

import { motion } from "motion/react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Section } from "@/lib/types";
import { Diagram } from "./Diagram";
import { Narrator } from "./narrator/Narrator";
import { useSpeech } from "./narrator/SpeechProvider";

const CLOUD_STYLE: Record<string, { label: string; dot: string }> = {
  gcp: { label: "Google Cloud", dot: "bg-sky-400" },
  aws: { label: "AWS", dot: "bg-orange-400" },
  azure: { label: "Azure", dot: "bg-blue-500" },
};

function tabLabel(s: Section) {
  const cloud = s.diagram?.cloud;
  if (cloud) return CLOUD_STYLE[cloud].label;
  return s.heading.replace(/\s*\(.*\)\s*$/, "") || "Architecture";
}

export function ArchitectureViewer({ sections }: { sections: Section[] }) {
  const diagrams = sections.filter((s) => s.diagram);
  const [tab, setTab] = useState(0);
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const { speak, stop, speaking } = useSpeech();
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });

  const current = diagrams[Math.min(tab, diagrams.length - 1)];
  const d = current?.diagram;
  const label = (id: string) => d?.nodes.find((n) => n.id === id)?.label ?? id;

  useEffect(() => {
    stop();
    setPlaying(false);
    setStep(-1);
  }, [tab, stop]);

  useEffect(() => stop, [stop]);

  useEffect(() => {
    if (!playing || !d) return;
    const s = d.steps[step];
    if (!s) return;
    let timer = 0;
    speak(`${label(s.from)} to ${label(s.to)}.`, {
      onEnd: () => {
        timer = window.setTimeout(() => {
          if (stepRef.current + 1 >= d.steps.length) setPlaying(false);
          else setStep(stepRef.current + 1);
        }, 350);
      },
    });
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, step, d, speak]);

  if (!d) return <p className="text-zinc-400">This lesson has no diagrams.</p>;

  const play = () => {
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    if (step < 0 || step >= d.steps.length - 1) setStep(0);
    setPlaying(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Architecture diagrams">
        {diagrams.map((s, i) => {
          const cloud = s.diagram?.cloud;
          return (
            <button key={s.id} type="button" role="tab" aria-selected={i === tab} onClick={() => setTab(i)}
              className={`relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${i === tab ? "text-emerald-950" : "text-zinc-300 hover:bg-white/5"}`}>
              {i === tab && (
                <motion.span layoutId="arch-tab" className="absolute inset-0 rounded-full bg-emerald-400" transition={{ type: "spring", stiffness: 380, damping: 32 }} />
              )}
              <span className={`relative h-2 w-2 rounded-full ${cloud ? CLOUD_STYLE[cloud].dot : "bg-emerald-300"}`} />
              <span className="relative">{tabLabel(s)}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="glass rounded-3xl p-4">
          <div className="mb-3 flex items-center justify-between gap-3 px-1">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{current.title}</h3>
              {d.caption && <p className="text-xs text-zinc-500">{d.caption}</p>}
            </div>
            <span className="flex items-center gap-1.5 text-xs text-emerald-300">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
              Live
            </span>
          </div>
          <Diagram diagram={d} activeStep={step} maxHeight={560} />
        </div>

        <div className="glass flex flex-col rounded-3xl p-4">
          <div className="mb-3 flex items-center gap-3">
            <Narrator size={74} mood={playing ? "explaining" : step >= 0 ? "happy" : "neutral"} gesture={playing ? "point" : "rest"} speaking={playing && speaking} />
            <div className="text-sm">
              <p className="font-semibold text-white">Walk the flow</p>
              <p className="text-zinc-400">Click a step, or let RAG guide you through it.</p>
            </div>
          </div>
          <div className="mb-3 flex gap-2">
            <button type="button" onClick={play} className="btn-primary flex-1 justify-center">
              {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : "Play flow"}
            </button>
            <button type="button" onClick={() => { stop(); setPlaying(false); setStep(-1); }} className="chip" aria-label="Reset">
              <RotateCcw size={15} />
            </button>
          </div>
          <ol className="flex max-h-[440px] flex-col gap-1.5 overflow-y-auto pr-1 text-sm">
            {d.steps.map((s, i) => (
              <li key={i}>
                <button type="button" onClick={() => { stop(); setPlaying(false); setStep(i); }}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition ${i === step ? "border-amber-300/60 bg-amber-300/10 text-amber-100" : i < step ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-200/80" : "border-white/5 text-zinc-400 hover:border-white/15 hover:text-zinc-200"}`}>
                  <span className="mr-1.5 text-[11px] font-bold opacity-60">{i + 1}</span>
                  {label(s.from)} <span className="opacity-50">→</span> {label(s.to)}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
