export type BeatType = "text" | "list" | "heading" | "code";

export interface Beat {
  type: BeatType;
  text: string;
  say: string;
  html: string;
  items?: string[];
  ordered?: boolean;
}

export type SectionKind =
  | "story" | "problem" | "concept" | "code" | "diagram" | "hook"
  | "why" | "usecases" | "interview" | "final" | "next";

export type Cloud = "gcp" | "aws" | "azure";

export interface DiagramNode { id: string; label: string }
export interface DiagramStep { from: string; to: string }

export interface Diagram {
  source: string;
  caption: string;
  cloud: Cloud | null;
  nodes: DiagramNode[];
  steps: DiagramStep[];
}

export interface Section {
  id: string;
  title: string;
  heading: string;
  emoji: string;
  kind: SectionKind;
  html: string;
  beats: Beat[];
  diagram: Diagram | null;
}

export interface QA { q: string; a: string; sectionId: string }

export interface TopicStats { sections: number; diagrams: number; questions: number; readMinutes: number }

export interface TopicSummary {
  id: string;
  order: number;
  phaseId: string;
  kind: "day" | "design" | "capstone" | "episode" | "topic";
  badge: string;
  title: string;
  subtitle: string;
  kicker: string;
  hook: string | null;
  stats: TopicStats;
}

export interface PhaseInfo { id: string; number: number; title: string; tagline: string }

export interface Topic extends TopicSummary {
  nextText: string | null;
  sections: Section[];
  qa: QA[];
  phase: PhaseInfo;
  prev: TopicSummary | null;
  next: TopicSummary | null;
}

export interface Phase extends PhaseInfo { topics: TopicSummary[] }

export interface Course {
  title: string;
  tagline: string;
  phases: Phase[];
  totals: { phases: number; topics: number; diagrams: number; questions: number };
}

export interface QuizQuestion {
  id: string;
  kind: "qa" | "hook" | "hook-topic" | "flow";
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  topicId: string;
  topicTitle: string;
}

export interface AskHit {
  chunkId: string;
  topicId: string;
  topicBadge: string;
  topicTitle: string;
  sectionId: string;
  sectionTitle: string;
  kind: SectionKind;
  text: string;
  score: number;
  matched: string[];
  rerankScore?: number;
  coverage?: number;
}

export interface AskResponse {
  question: string;
  tokens: string[];
  expanded: string[];
  retrieved: AskHit[];
  reranked: AskHit[];
  answer: { found: boolean; sentences: { text: string; topicId: string; sectionId: string }[] };
  timingsMs: { rewrite: number; retrieve: number; rerank: number; answer: number; total: number };
  stats: { chunks: number; vocabulary: number };
}
