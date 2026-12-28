import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = { themeColor: "#0A3B30" };

export const metadata: Metadata = {
  appleWebApp: { capable: true, title: "Pundira", statusBarStyle: "default" },
  title: "Pundira — Keuangan Pribadi",
  description: "Pundira membantu mengelola transaksi, laporan, anggaran, dan insight keuangan pribadi.",
  applicationName: "Pundira",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
