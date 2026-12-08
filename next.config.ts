import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "@google/genai"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
