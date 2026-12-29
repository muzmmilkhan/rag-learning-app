import type { BeatType, SectionKind } from "@/lib/types";

export type Mood =
  | "neutral" | "happy" | "excited" | "thinking" | "worried"
  | "surprised" | "explaining" | "proud" | "searching";

export type Gesture = "rest" | "wave" | "point" | "chin" | "raise" | "book";

export interface Cue { mood: Mood; gesture: Gesture }

const WORRY = /\b(wrong|problem|fail|fails|failed|sigh|sighed|freez|disaster|confus|annoy|slow|broken|dangerous|hallucinat|missing|noisy|irrelevant|lost|stuck|overload|forgot|forget|can[’']t|leak|attack|risk|expensive|silent|wait(ed|ing)?\b)/i;
const EXCITE = /(!|🔥|🚀|✅|\bsmarter\b|\bupgrade|\bnow she\b|\bfaster\b|lightning|\balive\b|\bbest\b|\bmaster|\bpowerful|\bperfect|\bbrilliant)/i;
const SURPRISE = /(\bsuddenly\b|\buntil one day\b|\bbut then\b|\bthen it happened\b|\bwhat\?|…$|\.\.\.$)/i;

/** Pick an expression and gesture for a line of the story. Pure heuristics; easy to tune. */
export function cueFor(text: string, kind: SectionKind, type: BeatType, position: number): Cue {
  const t = text.trim();
  if (type === "heading") return { mood: "explaining", gesture: "point" };
  if (type === "code") return { mood: "explaining", gesture: "book" };
  if (kind === "hook" || kind === "final") return { mood: "proud", gesture: "raise" };
  if (kind === "next") return { mood: "happy", gesture: "wave" };
  if (/^meet\b/i.test(t) || (position === 0 && kind === "story")) return { mood: "happy", gesture: "wave" };
  if (/\b(named RAG|librarian AI|meet RAG)\b/i.test(t)) return { mood: "proud", gesture: "raise" };
  if (/\?\s*["”’]?$/.test(t)) return { mood: "thinking", gesture: "chin" };
  if (WORRY.test(t) || kind === "problem") return { mood: "worried", gesture: position % 2 ? "chin" : "rest" };
  if (SURPRISE.test(t)) return { mood: "surprised", gesture: "rest" };
  if (EXCITE.test(t)) return { mood: "excited", gesture: "raise" };
  if (type === "list") return { mood: "explaining", gesture: "point" };
  if (kind === "concept" || kind === "why" || /👉/.test(t)) {
    return { mood: "explaining", gesture: position % 2 ? "point" : "book" };
  }
  return { mood: position % 3 === 0 ? "happy" : "neutral", gesture: "rest" };
}

export const MOOD_COLOR: Record<Mood, string> = {
  neutral: "#5eead4",
  happy: "#6ee7b7",
  excited: "#a7f3d0",
  thinking: "#93c5fd",
  worried: "#fcd34d",
  surprised: "#f0abfc",
  explaining: "#5eead4",
  proud: "#fde68a",
  searching: "#7dd3fc",
};
