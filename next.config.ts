import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Netlify Server runs the trimmed standalone build (netlify/server/index.mjs).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Fiber WASM node packages (per the official Fiber WASM tutorial)
  transpilePackages: ["@fiber-pay/sdk", "@nervosnetwork/fiber-js"],
  // database drivers load their own files (PGlite's WASM build) at runtime: keep them out of the bundle
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser Fiber node needs SharedArrayBuffer, so the pages that run it are cross-origin
  // isolated. Only those: isolation also blocks wallet popups (JoyID) on the research pages.
  async headers() {
    const isolated = [
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
    ];
    return ["/work", "/work/:path*", "/lab"].map((source) => ({ source, headers: isolated }));
  },
};

export default nextConfig;
