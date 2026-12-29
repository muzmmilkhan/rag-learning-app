"use client";

import { AnimatePresence, motion } from "motion/react";
import { Flame, Map as MapIcon, MessageCircleQuestion, Settings2, Trophy, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { levelFor, streakOf, useProgress } from "./ProgressProvider";
import { useSpeech } from "./narrator/SpeechProvider";

const LINKS = [
  { href: "/", label: "Journey", icon: MapIcon, match: (p: string) => p === "/" || p.startsWith("/learn") },
  { href: "/ask", label: "Ask RAG", icon: MessageCircleQuestion, match: (p: string) => p.startsWith("/ask") },
  { href: "/quiz", label: "Quiz Arena", icon: Trophy, match: (p: string) => p.startsWith("/quiz") },
];

export function NavBar() {
  const pathname = usePathname() || "/";
  const { progress, ready } = useProgress();
  const lvl = levelFor(progress.xp);
  const streak = streakOf(progress.activeDays);

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-[#07080b]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-violet-500 text-lg shadow-lg shadow-emerald-500/20">
            📚
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-display text-sm font-bold text-white">RAG Learning Series</span>
            <span className="block text-[11px] text-zinc-500">Story-driven RAG mastery</span>
          </span>
        </Link>

        <nav className="ml-2 flex items-center gap-1" aria-label="Main">
          {LINKS.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname.replace(/\/$/, "") || "/");
            return (
              <Link key={href} href={href}
                className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${active ? "text-white" : "text-zinc-400 hover:text-zinc-200"}`}>
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                <Icon size={15} className="relative" />
                <span className="relative hidden md:inline">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {ready && streak > 0 && (
            <span className="hidden items-center gap-1 rounded-full bg-orange-400/10 px-2.5 py-1 text-xs font-semibold text-orange-300 sm:flex" title="Daily streak">
              <Flame size={13} /> {streak}
            </span>
          )}
          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 sm:flex" title={lvl.nextTitle ? `${lvl.toNext} XP to ${lvl.nextTitle}` : "Max level"}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-300 text-xs font-bold text-amber-950">{lvl.level}</span>
            <span className="text-xs leading-tight">
              <span className="block font-semibold text-zinc-100">{lvl.title}</span>
              <span className="mt-0.5 block h-1 w-24 overflow-hidden rounded-full bg-white/10">
                <motion.span className="block h-full bg-amber-300" animate={{ width: `${Math.round(lvl.progress * 100)}%` }} />
              </span>
            </span>
            <span className="text-xs tabular-nums text-amber-200">{progress.xp} XP</span>
          </div>
          <VoiceSettings />
        </div>
      </div>
    </header>
  );
}

function VoiceSettings() {
  const { settings, updateSettings, voices, supported, speak } = useSpeech();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Voice settings"
        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10">
        {settings.enabled && supported ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}
            className="absolute right-0 top-11 w-80 rounded-2xl border border-white/10 bg-zinc-900/95 p-4 shadow-2xl shadow-black/50 backdrop-blur">
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold text-white"><Settings2 size={16} /> RAG&apos;s voice</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-zinc-500 hover:text-zinc-200"><X size={16} /></button>
            </div>
            {!supported ? (
              <p className="text-sm text-zinc-400">This browser has no speech synthesis. The story still plays as animated text.</p>
            ) : (
              <div className="space-y-4 text-sm">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-zinc-300">Speak out loud</span>
                  <input name="voiceEnabled" type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.enabled}
                    onChange={(e) => updateSettings({ enabled: e.target.checked })} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-zinc-400">Voice</span>
                  <select name="voice" value={settings.voiceURI ?? ""} onChange={(e) => updateSettings({ voiceURI: e.target.value || null })}
                    className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-zinc-100">
                    <option value="">Automatic (best available)</option>
                    {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 flex justify-between text-zinc-400"><span>Speed</span><span className="tabular-nums">{settings.rate.toFixed(2)}×</span></span>
                  <input name="voiceRate" type="range" min={0.7} max={1.5} step={0.05} value={settings.rate} className="w-full accent-emerald-400"
                    onChange={(e) => updateSettings({ rate: Number(e.target.value) })} />
                </label>
                <button type="button" className="btn-primary w-full justify-center"
                  onClick={() => speak("Hi! I'm RAG, the librarian who never forgets. This is how I sound.")}>
                  <Volume2 size={15} /> Test voice
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
