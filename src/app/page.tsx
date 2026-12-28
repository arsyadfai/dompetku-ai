import type { Metadata } from "next";
import { getFinancialDataMode } from "@/lib/financial-data-mode";
import PremiumLanding from "./welcome/premium-landing";

export const metadata: Metadata = {
  title: "Pundira — Kenali uangmu, tentukan arahmu",
  description: "Teman finansial pribadi untuk mencatat pemasukan dan pengeluaran, mengatur anggaran, serta mengikuti target tabungan.",
};
export default function Home() {
  return <PremiumLanding mode={getFinancialDataMode()} />;
}
