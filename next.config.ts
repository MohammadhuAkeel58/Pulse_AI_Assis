import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The job queue talks to Postgres directly; load it as a normal Node package.
  serverExternalPackages: ["pg-boss"],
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
