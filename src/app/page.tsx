import type { Metadata } from "next";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import PremiumLanding from "./welcome/premium-landing";
import { publicSeoOrigin } from "@/lib/public-seo";

const origin = publicSeoOrigin();
export const metadata: Metadata = {
  title: "Pundira — Kenali uangmu, tentukan arahmu",
  description: "Teman finansial pribadi untuk mencatat pemasukan dan pengeluaran, mengatur anggaran, serta mengikuti target tabungan.",
  robots: { index: Boolean(origin), follow: Boolean(origin) },
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" }, openGraph: { type: "website", url: origin, siteName: "Pundira", locale: "id_ID", title: "Pundira - Kenali uangmu, tentukan arahmu", description: "Catat pemasukan, kendalikan pengeluaran, dan wujudkan tujuan keuanganmu.", images: [{ url: "/brand/pundira-pwa-512.png", width: 512, height: 512, alt: "Pundira" }] } } : {}),
};
export default function Home() {
  return <PremiumLanding mode={getFinancialDataMode()} />;
}
