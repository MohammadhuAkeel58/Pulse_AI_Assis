import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Allow uploads of PDFs and spreadsheets (default limit is 1 MB).
    serverActions: { bodySizeLimit: "25mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
