import type { MetadataRoute } from "next";
import { publicSeoOrigin } from "@/lib/public-seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicSeoOrigin();
  return origin ? [{ url: origin + "/" }] : [];
}
