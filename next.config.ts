import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a verification build run next to a dev server without sharing (and breaking) its .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    // Enables forbidden() so guards can answer with a real 403 (src/app/forbidden.tsx).
    authInterrupts: true,
    // Image uploads go through server actions; the spec allows files up to 5 MB (default limit is 1 MB).
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
