import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Enables forbidden() so guards can answer with a real 403 (src/app/forbidden.tsx).
    authInterrupts: true,
  },
};

export default nextConfig;
