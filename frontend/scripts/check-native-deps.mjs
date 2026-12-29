// Used by the Dockerfile (Linux only). The compilers used by the build are native
// binaries, installed as optional per-platform packages. npm skips an optional
// package without an error when, for example, its download fails, and the build then
// fails later with a confusing message. This stops the image build right after
// `npm ci` and names what is missing.
import { existsSync } from "node:fs";

const arch = process.arch; // x64 on Cloud Build / Cloud Run, arm64 on Apple Silicon Docker
const required = [
  `@typescript/typescript-linux-${arch}`, // TypeScript 7 compiler (Next.js runs it)
  `@next/swc-linux-${arch}-gnu`, // Next.js compiler
  `lightningcss-linux-${arch}-gnu`, // Tailwind CSS
  `@tailwindcss/oxide-linux-${arch}-gnu`, // Tailwind CSS
];
const missing = required.filter((name) => !existsSync(`node_modules/${name}/package.json`));
if (missing.length) {
  console.error(`npm did not install: ${missing.join(", ")}`);
  console.error("This is usually a network problem during `npm ci`. Re-run the build.");
  process.exit(1);
}
console.log(`Native packages present for linux-${arch}.`);
