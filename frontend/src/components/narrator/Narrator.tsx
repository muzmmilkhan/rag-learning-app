"use client";

import { AnimatePresence, motion, useReducedMotion, useSpring, type Transition } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MOOD_COLOR, type Gesture, type Mood } from "./mood";

/**
 * RAG — the librarian who never forgets. An original, fully code-drawn SVG
 * character animated with Motion (motion.dev, MIT licensed).
 *
 *   mood     → eyes, brows, mouth, cheeks, screen glow, head tilt, extras
 *   gesture  → right arm (wave / point / chin / raise) and left arm (book)
 *   speaking → lip-sync loop + pulsing ear lights
 */
export interface NarratorProps {
  mood?: Mood;
  gesture?: Gesture;
  speaking?: boolean;
  size?: number;
  className?: string;
  label?: string;
  onClick?: () => void;
}

const VIEW_W = 220;
const VIEW_H = 260;

type Angle = number | number[];
const RIGHT_ARM: Record<Gesture, Angle> = {
  rest: -8, wave: [-150, -112, -150], point: -100, chin: 128, raise: [-170, -150, -170], book: -14,
};
const LEFT_ARM: Record<Gesture, number> = { rest: -28, wave: -28, point: -28, chin: -28, raise: 158, book: -62 };
const HEAD_TILT: Record<Mood, number> = {
  neutral: 0, happy: 3, excited: 0, thinking: -9, worried: -5, surprised: 2, explaining: 2, proud: 4, searching: -3,
};
// [left brow dy, left rotate, right dy, right rotate]
const BROWS: Record<Mood, [number, number, number, number]> = {
  neutral: [0, 0, 0, 0], happy: [-2, 0, -2, 0], excited: [-4, -4, -4, 4], thinking: [0, 6, -5, -12],
  worried: [-2, -16, -2, 16], surprised: [-7, 0, -7, 0], explaining: [-1, 0, -3, -6], proud: [-3, 6, -3, -6],
  searching: [1, 4, 1, -4],
};

const spring: Transition = { type: "spring", stiffness: 140, damping: 14 };

/** An invisible square centred on a joint. Motion rotates SVG groups around the
 *  centre of their bounding box, so this makes the joint the pivot. */
function Pivot({ x, y, r }: { x: number; y: number; r: number }) {
  return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill="none" stroke="none" pointerEvents="none" />;
}

function useBlink(disabled: boolean) {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (disabled) return;
    let t: number;
    const loop = () => {
      t = window.setTimeout(() => {
        setClosed(true);
        window.setTimeout(() => setClosed(false), 130);
        loop();
      }, 2200 + Math.random() * 3200);
    };
    loop();
    return () => window.clearTimeout(t);
  }, [disabled]);
  return closed;
}

function armTransition(angle: Angle, duration: number): Transition {
  return Array.isArray(angle) ? { duration, repeat: Infinity, ease: "easeInOut" } : spring;
}

function Eye({ cx, cy, mood, color, closed }: { cx: number; cy: number; mood: Mood; color: string; closed: boolean }) {
  const arc = mood === "happy" || mood === "proud" || mood === "excited";
  let shape: ReactNode;
  if (arc) {
    shape = (
      <path d={`M ${cx - 8} ${cy + 3} Q ${cx} ${cy - 8} ${cx + 8} ${cy + 3}`} fill="none" stroke={color}
        strokeWidth={4} strokeLinecap="round" />
    );
  } else if (mood === "surprised") {
    shape = <circle cx={cx} cy={cy} r={7.5} fill={color} />;
  } else {
    const h = mood === "worried" ? 13 : mood === "thinking" ? 12 : 16;
    shape = <rect x={cx - 5} y={cy - h / 2} width={10} height={h} rx={5} fill={color} />;
  }
  return (
    <motion.g animate={{ scaleY: closed && !arc ? 0.12 : 1 }} transition={{ duration: 0.08 }}>
      <AnimatePresence initial={false}>
        <motion.g key={arc ? "arc" : mood === "surprised" ? "round" : "pill"}
          initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.18 }}>
          {shape}
          {!arc && <circle cx={cx + 2.5} cy={cy - 4} r={1.8} fill="#ffffff" opacity={0.85} />}
        </motion.g>
      </AnimatePresence>
    </motion.g>
  );
}

function Mouth({ mood, speaking, color }: { mood: Mood; speaking: boolean; color: string }) {
  const x = 110;
  const y = 121;
  if (speaking) {
    const wide = mood === "happy" || mood === "excited" || mood === "proud";
    return (
      <motion.ellipse key="talk" cx={x} cy={y} rx={wide ? 9.5 : 7.5} fill={color}
        initial={{ ry: 2 }} animate={{ ry: [2, 6.5, 2.5, 7, 1.6, 5.5, 2.2, 6, 2] }}
        transition={{ duration: 1.15, repeat: Infinity, ease: "easeInOut" }} />
    );
  }
  const paths: Partial<Record<Mood, ReactNode>> = {
    happy: <path d={`M ${x - 11} ${y - 3} Q ${x} ${y + 11} ${x + 11} ${y - 3} Z`} fill={color} />,
    proud: <path d={`M ${x - 11} ${y - 3} Q ${x} ${y + 11} ${x + 11} ${y - 3} Z`} fill={color} />,
    excited: <path d={`M ${x - 13} ${y - 4} Q ${x} ${y + 15} ${x + 13} ${y - 4} Z`} fill={color} />,
    surprised: <ellipse cx={x} cy={y + 1} rx={5.5} ry={7} fill={color} />,
    thinking: <path d={`M ${x - 7} ${y + 2} Q ${x + 2} ${y + 4} ${x + 8} ${y - 1}`} fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" />,
    worried: <path d={`M ${x - 10} ${y + 3} Q ${x - 5} ${y - 2} ${x} ${y + 3} Q ${x + 5} ${y + 8} ${x + 10} ${y + 3}`} fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" />,
    searching: <path d={`M ${x - 5} ${y + 1} L ${x + 5} ${y + 1}`} fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" />,
  };
  const shape = paths[mood] ?? (
    <path d={`M ${x - 9} ${y} Q ${x} ${y + 8} ${x + 9} ${y}`} fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" />
  );
  return (
    <AnimatePresence initial={false}>
      <motion.g key={mood} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.5 }} transition={{ duration: 0.18 }}>
        {shape}
      </motion.g>
    </AnimatePresence>
  );
}

function Sparkle({ x, y, s, delay, color }: { x: number; y: number; s: number; delay: number; color: string }) {
  const d = `M ${x} ${y - s} L ${x + s * 0.28} ${y - s * 0.28} L ${x + s} ${y} L ${x + s * 0.28} ${y + s * 0.28} L ${x} ${y + s} L ${x - s * 0.28} ${y + s * 0.28} L ${x - s} ${y} L ${x - s * 0.28} ${y - s * 0.28} Z`;
  return (
    <motion.path d={d} fill={color} initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: [0, 1, 0], opacity: [0, 1, 0], rotate: [0, 90] }} exit={{ scale: 0, opacity: 0 }}
      transition={{ duration: 1.4, repeat: Infinity, delay, ease: "easeInOut" }} />
  );
}

export function Narrator({
  mood = "neutral", gesture = "rest", speaking = false, size = 220, className, label, onClick,
}: NarratorProps) {
  const reduce = useReducedMotion() ?? false;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const closed = useBlink(reduce);
  const svgRef = useRef<SVGSVGElement>(null);
  const lookX = useSpring(0, { stiffness: 120, damping: 16 });
  const lookY = useSpring(0, { stiffness: 120, damping: 16 });
  const color = MOOD_COLOR[mood];

  // Eyes follow the cursor (gently), except when the mood dictates the gaze.
  useEffect(() => {
    if (mood === "thinking") { lookX.set(3.5); lookY.set(-3.5); return; }
    if (mood === "worried") { lookX.set(0); lookY.set(2); return; }
    if (mood === "searching") return;
    const onMove = (e: PointerEvent) => {
      const el = svgRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.37);
      const len = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, len / 400);
      lookX.set((dx / len) * 3.5 * k);
      lookY.set((dy / len) * 3 * k);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [mood, lookX, lookY]);

  const rightAngle = RIGHT_ARM[gesture];
  const leftAngle = LEFT_ARM[gesture];
  const bookOpen = gesture === "book" || mood === "searching" || mood === "explaining";
  const loop = (t: Transition): Transition => (reduce ? { duration: 0 } : t);

  return (
    <motion.svg
      ref={svgRef}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      width={size}
      height={(size * VIEW_H) / VIEW_W}
      className={className}
      role="img"
      aria-label={label ?? `RAG the librarian, looking ${mood}`}
      onClick={onClick}
      style={{ cursor: onClick ? "pointer" : undefined, overflow: "visible" }}
      whileHover={onClick ? { scale: 1.03 } : undefined}
      whileTap={onClick ? { scale: 0.97 } : undefined}
    >
      <defs>
        <linearGradient id={`shell-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={`cardigan-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={`hair-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#4c1d95" />
        </linearGradient>
        <radialGradient id={`screen-${uid}`} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#12352d" />
          <stop offset="100%" stopColor="#06130f" />
        </radialGradient>
        <radialGradient id={`thrust-${uid}`}>
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </radialGradient>
        <filter id={`glow-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* ground shadow */}
      <motion.ellipse cx={110} cy={250} rx={48} ry={7} fill="#000" opacity={0.35}
        animate={reduce ? undefined : { rx: [48, 40, 48], opacity: [0.35, 0.22, 0.35] }}
        transition={loop({ duration: 3.2, repeat: Infinity, ease: "easeInOut" })} />

      {/* whole body hovers */}
      <motion.g animate={reduce ? undefined : { y: [0, -7, 0] }}
        transition={loop({ duration: 3.2, repeat: Infinity, ease: "easeInOut" })}>
        <motion.g
          animate={mood === "excited" && !reduce ? { y: [0, -12, 0, -6, 0] } : { y: 0 }}
          transition={mood === "excited" && !reduce ? { duration: 0.9, repeat: Infinity, repeatDelay: 0.5 } : spring}
        >
          {/* hover thruster */}
          <motion.ellipse cx={110} cy={233} rx={24} ry={9} fill={`url(#thrust-${uid})`}
            animate={reduce ? undefined : { opacity: [0.55, 1, 0.55], ry: [8, 11, 8] }}
            transition={loop({ duration: 0.9, repeat: Infinity })} />
          <rect x={93} y={216} width={34} height={12} rx={6} fill="#0f3d33" stroke="#10b981" strokeWidth={1.2} />

          {/* torso (breathes) */}
          <motion.g animate={reduce ? undefined : { scaleY: [1, 1.025, 1] }}
            transition={loop({ duration: 2.6, repeat: Infinity, ease: "easeInOut" })}>
            <path d="M70,172 Q70,150 92,148 L128,148 Q150,150 150,172 L150,204 Q150,222 128,222 L92,222 Q70,222 70,204 Z"
              fill={`url(#cardigan-${uid})`} />
            <path d="M97,148 L110,174 L123,148 Z" fill="#ecfdf5" />
            <path d="M97,148 L104,162 L94,166 Z" fill="#065f46" opacity={0.7} />
            <path d="M123,148 L116,162 L126,166 Z" fill="#065f46" opacity={0.7} />
            <circle cx={110} cy={186} r={2.3} fill="#064e3b" />
            <circle cx={110} cy={200} r={2.3} fill="#064e3b" />
            <rect x={118} y={180} width={22} height={15} rx={4} fill="#052e2b" stroke="#34d399" strokeWidth={1.4} />
            <path d="M122,184 Q125.5,182.5 129,184 L129,192 Q125.5,190.5 122,192 Z M129,184 Q132.5,182.5 136,184 L136,192 Q132.5,190.5 129,192 Z"
              fill="none" stroke={color} strokeWidth={1.1} />
          </motion.g>

          {/* left arm + book */}
          <motion.g animate={{ rotate: leftAngle }} transition={spring}>
            <Pivot x={74} y={160} r={74} />
            <rect x={67} y={156} width={14} height={46} rx={7} fill="#0f766e" stroke="#064e3b" strokeWidth={1.4} />
            <rect x={67.5} y={194} width={13} height={5} rx={2.5} fill="#ecfdf5" opacity={0.9} />
            {/* the book stays upright: counter-rotate around the hand */}
            <motion.g animate={{ rotate: -leftAngle }} transition={spring}>
              <Pivot x={74} y={206} r={32} />
              <AnimatePresence initial={false}>
                {bookOpen ? (
                  <motion.g key="open" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.2 }}>
                    <Pivot x={74} y={210} r={24} />
                    <path d="M74,198 L52,201 L52,224 L74,222 Z" fill="#f5f3ff" stroke="#6d28d9" strokeWidth={1.4} />
                    <path d="M74,198 L96,201 L96,224 L74,222 Z" fill="#ede9fe" stroke="#6d28d9" strokeWidth={1.4} />
                    {[205, 210, 215].map((ly) => (
                      <g key={ly} stroke="#a78bfa" strokeWidth={1.1} strokeLinecap="round">
                        <line x1={56} y1={ly} x2={70} y2={ly - 1} />
                        <line x1={78} y1={ly - 1} x2={92} y2={ly} />
                      </g>
                    ))}
                    {/* a page flipping */}
                    <motion.g animate={reduce ? undefined : { scaleX: [1, -1, 1] }}
                      transition={loop({ duration: mood === "searching" ? 0.9 : 2.4, repeat: Infinity, repeatDelay: 0.4 })}>
                      <Pivot x={74} y={210} r={22} />
                      <path d="M74,199 L93,202 L93,222 L74,221 Z" fill="#ffffff" opacity={0.9} />
                    </motion.g>
                  </motion.g>
                ) : (
                  <motion.g key="closed" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.2 }}>
                    <rect x={60} y={193} width={27} height={33} rx={3} fill="#6d28d9" />
                    <rect x={60} y={193} width={5} height={33} rx={2} fill="#4c1d95" />
                    <rect x={84} y={195} width={3} height={29} fill="#f5f3ff" />
                    <text x={75} y={213} fontSize={8} fontWeight={700} textAnchor="middle" fill="#fde68a">RAG</text>
                  </motion.g>
                )}
              </AnimatePresence>
            </motion.g>
            <circle cx={74} cy={204} r={8} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />
          </motion.g>

          {/* neck */}
          <rect x={102} y={136} width={16} height={16} rx={4} fill="#cbd5e1" />

          {/* head */}
          <motion.g animate={{ rotate: HEAD_TILT[mood] }} transition={spring}>
            <Pivot x={110} y={142} r={128} />
            {/* bun + pencil */}
            <circle cx={110} cy={36} r={17} fill={`url(#hair-${uid})`} />
            <path d="M97,30 Q110,22 123,30" fill="none" stroke="#a78bfa" strokeWidth={2} strokeLinecap="round" opacity={0.7} />
            <g transform="rotate(-32 122 30)">
              <rect x={104} y={27.5} width={34} height={5} rx={1.5} fill="#fbbf24" />
              <rect x={136} y={27.5} width={5} height={5} rx={1} fill="#fb7185" />
              <path d="M104,27.5 L98,30 L104,32.5 Z" fill="#fde68a" />
            </g>
            {/* ear lights */}
            {[50, 170].map((ex) => (
              <g key={ex}>
                <circle cx={ex} cy={94} r={10} fill="#0f766e" stroke="#134e4a" strokeWidth={1.5} />
                <motion.circle cx={ex} cy={94} r={4.2} fill={color}
                  animate={speaking && !reduce ? { opacity: [0.35, 1, 0.35] } : { opacity: 0.6 }}
                  transition={speaking && !reduce ? { duration: 0.6, repeat: Infinity } : { duration: 0.3 }} />
              </g>
            ))}
            {/* shell + fringe */}
            <rect x={52} y={44} width={116} height={100} rx={44} fill={`url(#shell-${uid})`} stroke="#94a3b8" strokeWidth={1} />
            <path d="M56,86 Q56,46 110,44 Q164,46 164,86 Q152,64 130,61 Q121,73 104,66 Q86,60 72,70 Q62,76 56,86 Z"
              fill={`url(#hair-${uid})`} />
            {/* face screen */}
            <rect x={64} y={68} width={92} height={64} rx={28} fill={`url(#screen-${uid})`} />
            <motion.rect x={64} y={68} width={92} height={64} rx={28} fill="none" strokeWidth={1.6}
              animate={{ stroke: color, opacity: speaking ? 0.9 : 0.45 }} transition={{ duration: 0.3 }} />

            {/* brows */}
            {[[91, 0], [129, 2]].map(([bx, i]) => (
              <motion.rect key={bx} x={bx - 9} y={74} width={18} height={4} rx={2} fill={color}
                animate={{ y: BROWS[mood][i], rotate: BROWS[mood][i + 1] }} transition={spring} />
            ))}

            {/* eyes (they look around inside the lenses) */}
            <motion.g style={{ x: lookX, y: lookY }}>
              <motion.g filter={`url(#glow-${uid})`}
                animate={mood === "searching" && !reduce ? { x: [-4, 4, -4] } : { x: 0 }}
                transition={mood === "searching" && !reduce ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" } : spring}>
                <Eye cx={91} cy={97} mood={mood} color={color} closed={closed} />
                <Eye cx={129} cy={97} mood={mood} color={color} closed={closed} />
              </motion.g>
            </motion.g>

            {/* glasses */}
            <g fill="rgba(255,255,255,0.05)" stroke="#fbbf24" strokeWidth={3}>
              <circle cx={91} cy={97} r={16} />
              <circle cx={129} cy={97} r={16} />
            </g>
            <path d="M107,96 Q110,92 113,96" fill="none" stroke="#fbbf24" strokeWidth={3} strokeLinecap="round" />
            <path d="M75,95 L64,92 M145,95 L156,92" stroke="#fbbf24" strokeWidth={2.4} strokeLinecap="round" />
            <path d="M83,88 L88,85" stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />
            <path d="M121,88 L126,85" stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />

            {/* cheeks + mouth */}
            <motion.g animate={{ opacity: ["happy", "excited", "proud"].includes(mood) ? 0.75 : 0.18 }}>
              <ellipse cx={74} cy={119} rx={6.5} ry={3.6} fill="#fb7185" />
              <ellipse cx={146} cy={119} rx={6.5} ry={3.6} fill="#fb7185" />
            </motion.g>
            <g filter={`url(#glow-${uid})`}>
              <Mouth mood={mood} speaking={speaking} color={color} />
            </g>
          </motion.g>

          {/* right arm (gestures) */}
          <motion.g animate={{ rotate: rightAngle }} transition={armTransition(rightAngle, gesture === "wave" ? 0.9 : 1.4)}>
            <Pivot x={146} y={160} r={66} />
            <rect x={139} y={156} width={14} height={46} rx={7} fill="#0f766e" stroke="#064e3b" strokeWidth={1.4} />
            <rect x={139.5} y={194} width={13} height={5} rx={2.5} fill="#ecfdf5" opacity={0.9} />
            <circle cx={146} cy={204} r={8} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />
            <AnimatePresence>
              {gesture === "point" && (
                <motion.rect key="finger" x={143} y={207} width={6} height={12} rx={3} fill="#e2e8f0"
                  stroke="#94a3b8" strokeWidth={1} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} exit={{ scaleY: 0 }} />
              )}
            </AnimatePresence>
          </motion.g>

          {/* mood extras */}
          <AnimatePresence>
            {(mood === "excited" || mood === "proud") && (
              <motion.g key="sparkles" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Sparkle x={34} y={52} s={8} delay={0} color="#fde68a" />
                <Sparkle x={188} y={60} s={10} delay={0.35} color="#6ee7b7" />
                <Sparkle x={196} y={136} s={6} delay={0.7} color="#fde68a" />
                <Sparkle x={26} y={140} s={7} delay={1} color="#a7f3d0" />
              </motion.g>
            )}
            {mood === "thinking" && (
              <motion.g key="thought" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {[[166, 42, 3.5], [178, 28, 5], [194, 12, 7]].map(([x, y, r], i) => (
                  <motion.circle key={i} cx={x} cy={y} r={r} fill="#93c5fd" opacity={0.8}
                    animate={reduce ? undefined : { y: [0, -3, 0] }}
                    transition={loop({ duration: 1.6, repeat: Infinity, delay: i * 0.2 })} />
                ))}
              </motion.g>
            )}
            {mood === "surprised" && (
              <motion.text key="bang" x={182} y={58} fontSize={26} fontWeight={800} fill="#f0abfc"
                initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0 }}>
                !
              </motion.text>
            )}
            {mood === "worried" && (
              <motion.path key="sweat" d="M163,62 Q169,72 163,76 Q157,72 163,62 Z" fill="#7dd3fc"
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 0.9, y: [0, 4, 0] }} exit={{ opacity: 0 }}
                transition={{ duration: 1.8, repeat: Infinity }} />
            )}
          </AnimatePresence>
        </motion.g>
      </motion.g>
    </motion.svg>
  );
}
