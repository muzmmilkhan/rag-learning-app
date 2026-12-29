"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface VoiceSettings {
  enabled: boolean; // false = silent mode: text still "plays" on a timer
  rate: number; // 0.7 – 1.5
  voiceURI: string | null;
}

export interface SpeakOptions {
  /** Called with how much of the text has been spoken so far (0..1). */
  onProgress?: (fraction: number) => void;
  onEnd?: () => void;
}

interface SpeechContextValue {
  settings: VoiceSettings;
  updateSettings: (patch: Partial<VoiceSettings>) => void;
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  speaking: boolean;
  speak: (text: string, options?: SpeakOptions) => void;
  stop: () => void;
}

const STORAGE_KEY = "rag-learning-voice-v1";
const DEFAULTS: VoiceSettings = { enabled: true, rate: 1, voiceURI: null };
// Pleasant, clear voices that ship with common browsers / operating systems.
const PREFERRED = [
  "Samantha", "Ava", "Allison", "Karen", "Moira", "Tessa", "Serena",
  "Google UK English Female", "Google US English",
  "Microsoft Aria", "Microsoft Jenny", "Microsoft Sonia", "Microsoft Libby",
];
const CHARS_PER_SECOND = 15;

const SpeechContext = createContext<SpeechContextValue | null>(null);

function pickVoice(voices: SpeechSynthesisVoice[], uri: string | null) {
  if (uri) {
    const chosen = voices.find((v) => v.voiceURI === uri);
    if (chosen) return chosen;
  }
  for (const name of PREFERRED) {
    const v = voices.find((x) => x.name.startsWith(name) && x.lang.toLowerCase().startsWith("en"));
    if (v) return v;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith("en")) ?? voices[0];
}

export function SpeechProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULTS);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const token = useRef(0);
  const timers = useRef<number[]>([]);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const settingsRef = useRef(settings);
  const voicesRef = useRef(voices);
  useEffect(() => {
    settingsRef.current = settings;
    voicesRef.current = voices;
  }, [settings, voices]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setSettings({ ...DEFAULTS, ...JSON.parse(saved) });
    } catch {
      /* ignore */
    }
    const ok = typeof window !== "undefined" && "speechSynthesis" in window;
    setSupported(ok);
    if (!ok) return;
    const load = () => {
      const all = window.speechSynthesis.getVoices();
      const english = all.filter((v) => v.lang.toLowerCase().startsWith("en"));
      setVoices(english.length ? english : all);
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.forEach((t) => window.clearInterval(t));
    timers.current = [];
  };

  const stop = useCallback(() => {
    token.current += 1;
    clearTimers();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    utterance.current = null;
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string, options: SpeakOptions = {}) => {
    stop();
    const my = ++token.current;
    const { rate, enabled, voiceURI } = settingsRef.current;
    const clean = text.trim();
    const estimateMs = Math.max(900, (clean.length / (CHARS_PER_SECOND * rate)) * 1000);
    let ended = false;
    let spokenFraction = 0;
    const started = performance.now();

    const finish = () => {
      if (ended || my !== token.current) return;
      ended = true;
      clearTimers();
      options.onProgress?.(1);
      setSpeaking(false);
      options.onEnd?.();
    };
    // Typewriter progress: time estimate, corrected by real word boundaries when the voice reports them.
    const tick = window.setInterval(() => {
      if (my !== token.current) return;
      const byTime = Math.min(0.97, (performance.now() - started) / estimateMs);
      options.onProgress?.(Math.max(byTime, spokenFraction));
    }, 60);
    timers.current.push(tick);

    const simulate = (extraMs = 0) => {
      timers.current.push(window.setTimeout(finish, estimateMs + extraMs));
    };

    setSpeaking(true);
    if (!clean) {
      finish();
      return;
    }
    if (!enabled || !("speechSynthesis" in window)) {
      simulate(700); // a beat of reading time in silent mode
      return;
    }
    const u = new SpeechSynthesisUtterance(clean);
    const voice = pickVoice(voicesRef.current, voiceURI);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-US";
    u.rate = rate;
    u.pitch = 1.08;
    u.onboundary = (e) => {
      if (my === token.current && clean.length) spokenFraction = Math.min(1, (e.charIndex + (e.charLength || 0)) / clean.length);
    };
    u.onend = finish;
    u.onerror = (e) => {
      if (my !== token.current) return;
      if (e.error === "interrupted" || e.error === "canceled") return;
      simulate(); // e.g. not-allowed before a user gesture: fall back to silent timing
    };
    utterance.current = u; // keep a reference: some browsers drop events of collected utterances
    // Safety net: some engines never fire onend.
    timers.current.push(window.setTimeout(finish, estimateMs * 2.5 + 4000));
    // Chrome occasionally swallows a speak() issued in the same tick as cancel().
    timers.current.push(window.setTimeout(() => my === token.current && window.speechSynthesis.speak(u), 40));
  }, [stop]);

  useEffect(() => stop, [stop]);

  const value = useMemo(
    () => ({ settings, updateSettings, supported, voices, speaking, speak, stop }),
    [settings, updateSettings, supported, voices, speaking, speak, stop],
  );
  return <SpeechContext.Provider value={value}>{children}</SpeechContext.Provider>;
}

export function useSpeech(): SpeechContextValue {
  const ctx = useContext(SpeechContext);
  if (!ctx) throw new Error("useSpeech must be used inside <SpeechProvider>");
  return ctx;
}
