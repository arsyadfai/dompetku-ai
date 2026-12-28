import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const demo = process.env.VERCEL === "1" || process.env.PUNDIRA_DEMO_ONLY === "true";
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    if (demo && process.env.NODE_ENV === "production") {
      // Next static hydration requires inline scripts and motion uses inline styles.
      // Never connect to a data provider or third-party script from the public demo.
      headers.push({
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'", "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
          "font-src 'self' data:", "connect-src 'self'",
          "manifest-src 'self'", "object-src 'none'", "base-uri 'self'",
          "frame-ancestors 'none'", "form-action 'self'",
        ].join("; "),
      });
    } else {
      headers.push({ key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" });
    }
    return [{ source: "/:path*", headers }];
  },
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
