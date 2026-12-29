"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { ProgressProvider } from "./ProgressProvider";
import { SpeechProvider } from "./narrator/SpeechProvider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SpeechProvider>
        <ProgressProvider>{children}</ProgressProvider>
      </SpeechProvider>
    </MotionConfig>
  );
}
