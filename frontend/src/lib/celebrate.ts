"use client";

type Size = "small" | "big";

/** Confetti via canvas-confetti (ISC). Loaded on demand and skipped for reduced motion. */
export async function celebrate(size: Size = "small") {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const { default: confetti } = await import("canvas-confetti");
  const colors = ["#34d399", "#6ee7b7", "#fde68a", "#a78bfa", "#f0abfc"];
  if (size === "small") {
    confetti({ particleCount: 40, spread: 60, startVelocity: 32, origin: { y: 0.7 }, colors, scalar: 0.8 });
    return;
  }
  const end = Date.now() + 900;
  const frame = () => {
    confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors });
    confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
}
