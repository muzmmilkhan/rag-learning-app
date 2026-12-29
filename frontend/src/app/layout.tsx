import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./globals.css";
import type { ReactNode } from "react";
import { NavBar } from "@/components/NavBar";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "RAG Learning Series: learn RAG through a story",
  description:
    "An interactive, story-driven course on Retrieval-Augmented Generation, narrated by RAG the librarian.",
};

export const viewport: Viewport = { themeColor: "#07080b", colorScheme: "dark" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <NavBar />
          <main className="mx-auto max-w-7xl px-4 pb-24 pt-6 md:px-6">{children}</main>
          <footer className="border-t border-white/5 py-8 text-center text-xs text-zinc-600">
            RAG Learning Series · narrated by RAG the librarian · built with Next.js, FastAPI, Motion &amp; Mermaid
          </footer>
        </Providers>
      </body>
    </html>
  );
}
