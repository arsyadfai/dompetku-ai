import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  distDir: /^\.next-auth-qa-[a-z0-9-]+$/.test(process.env.PUNDIRA_AUTH_QA_DIST_DIR ?? "")
    ? process.env.PUNDIRA_AUTH_QA_DIST_DIR!
    : ".next",
  allowedDevOrigins: ["192.168.18.23", "127.0.0.1"],
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    localPatterns: [
      {
        pathname: "/brand/**",
        search: "?v=3",
      },
    ],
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
