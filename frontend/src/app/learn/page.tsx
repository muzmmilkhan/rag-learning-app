import { Suspense } from "react";
import { LessonView } from "./LessonView";

export default function LearnPage() {
  return (
    <Suspense fallback={<div className="glass mt-6 h-[480px] animate-pulse rounded-3xl" />}>
      <LessonView />
    </Suspense>
  );
}
