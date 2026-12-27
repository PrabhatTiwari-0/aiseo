import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Optional separate build folder (e.g. NEXT_DIST_DIR=.next-preview) so a preview build
  // never replaces the build a running `next start` is serving. Defaults to ".next".
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  // Send public scorecard metadata in the initial head for browsers and link previews.
  // The page and metadata await the same public report.
  htmlLimitedBots: /.*/,
  outputFileTracingRoot: path.resolve(__dirname),
  transpilePackages: ["three"],
  async headers() {
    return ["/workspace/:path*", "/login", "/signup", "/forgot-password"].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
  async rewrites() {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";
    // "fallback" runs after Next's own routes, including dynamic ones such as
    // /api/scorecard/[id] (the share image). A plain rewrite list would send that to FastAPI.
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [
        {
          source: "/api/:path*",
          destination: `${apiBase}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
