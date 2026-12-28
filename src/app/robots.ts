import type { MetadataRoute } from "next";
import { publicSeoOrigin } from "@/lib/public-seo";

export default function robots(): MetadataRoute.Robots {
  const origin = publicSeoOrigin();
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/", "/auth/", "/login", "/reset-password", "/welcome"] },
    sitemap: origin + "/sitemap.xml",
  };
}
