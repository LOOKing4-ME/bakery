import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-only Next.js badge sits bottom-left by default, on top of the app's bottom navigation.
  devIndicators: { position: "top-right" },
  // Lets a verification build run next to a dev server without sharing (and breaking) its .next folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    // Enables forbidden() so guards can answer with a real 403 (src/app/forbidden.tsx).
    authInterrupts: true,
    // Image uploads go through server actions: files up to 5 MB, and an order request carries up to 5 of them.
    serverActions: { bodySizeLimit: "26mb" },
  },
};

export default nextConfig;
