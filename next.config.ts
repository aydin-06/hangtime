import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // node-ical is a Node-only parser; load it from node_modules instead of bundling it.
  serverExternalPackages: ["node-ical"],
  // Calendar uploads go through a server action. Vercel itself caps request bodies at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
