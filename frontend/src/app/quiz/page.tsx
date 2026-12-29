"use client";

import { Quiz } from "@/components/Quiz";

export default function QuizArenaPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 pt-4">
      <div>
        <h1 className="font-display text-3xl font-bold text-white md:text-4xl">Quiz Arena</h1>
        <p className="mt-1 text-zinc-400">
          Ten questions drawn from all 28 lessons: interview answers, mental hooks and architecture flows. A new mix every round.
        </p>
      </div>
      <div className="glass rounded-3xl p-6">
        <Quiz count={10} title="Mixed round" />
      </div>
    </div>
  );
}
