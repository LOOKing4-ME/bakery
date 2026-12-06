import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-only Next.js badge: every corner now holds a control (search and bell on top, the floating navigation
  // below), and it caught taps meant for them. Build errors still show in the overlay.
  devIndicators: false,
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
