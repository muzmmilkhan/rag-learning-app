"use client";

import { useEffect, useRef, useState } from "react";
import type { Diagram as DiagramData } from "@/lib/types";

type MermaidApi = (typeof import("mermaid"))["default"];

let mermaidReady: Promise<MermaidApi> | null = null;
let counter = 0;
const svgCache = new Map<string, Promise<string>>();

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidReady) {
    mermaidReady = import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "dark" });
      return mermaid;
    });
  }
  return mermaidReady;
}

function renderSvg(source: string): Promise<string> {
  let p = svgCache.get(source);
  if (!p) {
    p = loadMermaid().then((m) => m.render(`rag-diagram-${++counter}`, source)).then((r) => r.svg);
    p.catch(() => svgCache.delete(source));
    svgCache.set(source, p);
  }
  return p;
}

interface DiagramProps {
  diagram: DiagramData;
  /** Index into diagram.steps to spotlight; -1 shows the whole flow animating. */
  activeStep?: number;
  className?: string;
  maxHeight?: number;
}

export function Diagram({ diagram, activeStep = -1, className = "", maxHeight = 520 }: DiagramProps) {
  const host = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    renderSvg(diagram.source)
      .then((s) => alive && setSvg(s))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "This diagram could not be drawn."));
    return () => {
      alive = false;
    };
  }, [diagram.source]);

  // Stagger the idle glow so nodes pulse one after another.
  useEffect(() => {
    const root = host.current?.querySelector("svg");
    if (!root) return;
    root.removeAttribute("height");
    root.querySelectorAll<SVGGElement>("g.node").forEach((n, i) => {
      n.style.setProperty("--pulse-delay", `${i * 0.35}s`);
    });
    root.querySelectorAll<SVGGElement>("g.edge").forEach((e, i) => {
      e.style.setProperty("--flow-delay", `${i * 0.12}s`);
    });
  }, [svg]);

  // Spotlight the current step (and everything already walked through).
  useEffect(() => {
    const root = host.current?.querySelector("svg");
    if (!root) return;
    const steps = diagram.steps;
    const stepping = activeStep >= 0 && activeStep < steps.length;
    root.classList.toggle("stepping", stepping);
    const current = stepping ? steps[activeStep] : null;
    const visitedNodes = new Set<string>();
    const visitedEdges = new Set<string>();
    if (stepping) {
      steps.slice(0, activeStep + 1).forEach((s) => {
        visitedNodes.add(s.from);
        visitedNodes.add(s.to);
        visitedEdges.add(`${s.from}>${s.to}`);
      });
    }
    root.querySelectorAll<SVGGElement>("g.node").forEach((n) => {
      const id = n.dataset.id ?? "";
      n.classList.toggle("is-visited", visitedNodes.has(id));
      n.classList.toggle("is-source", current?.from === id);
      n.classList.toggle("is-target", current?.to === id);
    });
    root.querySelectorAll<SVGGElement>("g.edge").forEach((e) => {
      const key = (e.getAttribute("data-ast") ?? "").replace(/^e:/, "");
      e.classList.toggle("is-visited", visitedEdges.has(key));
      e.classList.toggle("is-active", !!current && key === `${current.from}>${current.to}`);
    });
  }, [svg, activeStep, diagram.steps]);

  return (
    <div className={`diagram-frame ${className}`}>
      <div className="diagram-grid" aria-hidden />
      {error ? (
        <pre className="relative z-10 whitespace-pre-wrap p-4 text-xs text-rose-300">{error}</pre>
      ) : svg ? (
        <div ref={host} className="diagram-svg relative z-10" style={{ ["--diagram-max-h" as string]: `${maxHeight}px` }}
          dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="relative z-10 flex h-48 items-center justify-center text-sm text-zinc-500">
          <span className="animate-pulse">Drawing the diagram…</span>
        </div>
      )}
    </div>
  );
}
