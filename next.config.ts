import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    // pdf.js is only needed in the browser; keep it out of the Worker bundle.
    resolveAlias: {
      unpdf: { browser: "unpdf", default: "./lib/unpdf-server-stub.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
