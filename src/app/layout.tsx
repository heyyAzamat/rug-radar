import type { Metadata } from "next";
import { Geist_Mono, Google_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Attribution } from "@/components/Attribution";
import { Logo } from "@/components/Logo";
import { HeaderSearch } from "@/components/HeaderSearch";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const gsans = Google_Sans({ variable: "--font-gsans", subsets: ["latin"], weight: ["400", "500", "600"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Rug Radar — how long do new Solana tokens last?", template: "%s · Rug Radar" },
  description:
    "Most new Solana tokens stop trading within hours. Rug Radar measures how many survive, by launchpad, and scores any new token with a model whose accuracy is published.",
  openGraph: { siteName: "Rug Radar", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gsans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-20 bg-bg/80 px-4 pt-4 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-line px-4 py-2">
            <Link href="/" className="flex items-center gap-2.5 font-medium tracking-tight">
              <Logo className="h-5 w-8" />
              Rug Radar
            </Link>
            <nav className="flex gap-5 text-sm text-text/80 md:mx-auto">
              <Link href="/" className="hover:text-text">Survival study</Link>
              <Link href="/recap" className="hover:text-text">Daily recap</Link>
              <Link href="/methodology" className="hover:text-text">Methodology</Link>
            </nav>
            <Suspense fallback={null}>
              <HeaderSearch />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
        <footer className="px-4 pb-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Logo className="h-4 w-7 text-text" />
              <Attribution />
            </div>
            <p>Research tool, not financial advice. Built for the Long Tail hackathon.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
