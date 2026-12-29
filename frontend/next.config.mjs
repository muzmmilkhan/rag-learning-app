// @ts-check
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/**
 * Dev (`npm run dev`): served at http://localhost:3000, /api proxied to FastAPI.
 * Build (`npm run build`): a static export in ./out that FastAPI serves (locally and on Cloud Run).
 *
 * BASE_PATH is optional: set it (e.g. "/learn") only if the app is served under a URL
 * sub-path. Cloud Run serves the app at the root, so leave it empty. It must match the
 * BASE_PATH the backend runs with, because Next.js bakes it into the bundle at build time.
 *
 * @param {string} phase
 * @returns {import('next').NextConfig}
 */
export default function nextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const basePath = (process.env.BASE_PATH || "").replace(/\/+$/, "");
  if (basePath && !/^\/[A-Za-z0-9/_-]+$/.test(basePath)) {
    throw new Error(`BASE_PATH "${basePath}" must look like "/something" (or be empty).`);
  }
  const backend = process.env.BACKEND_URL || "http://127.0.0.1:8010";

  /** @type {import('next').NextConfig} */
  const config = {
    basePath,
    reactStrictMode: true,
    poweredByHeader: false,
    images: { unoptimized: true },
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
  };
  if (isDev) {
    config.rewrites = async () => [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  } else {
    config.output = "export";
    config.trailingSlash = true; // /learn/ -> learn/index.html
  }
  return config;
}
