"use client";

import Link from "next/link";
import { Narrator } from "@/components/narrator/Narrator";

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-4 text-center">
      <Narrator size={160} mood="surprised" />
      <h1 className="font-display text-3xl font-bold text-white">That page isn&apos;t in my library</h1>
      <p className="text-zinc-400">Even a librarian who never forgets can&apos;t retrieve what was never written down.</p>
      <Link href="/" className="btn-primary">Back to the journey</Link>
    </div>
  );
}
