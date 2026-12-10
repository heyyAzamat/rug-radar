import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Attribution } from "@/components/Attribution";
import { Logo } from "@/components/Logo";
import { SearchBox } from "@/components/SearchBox";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <Logo className="h-6 w-6" />
              Rug Radar
            </Link>
            <nav className="flex gap-4 text-sm text-muted">
              <Link href="/" className="hover:text-text">Survival study</Link>
              <Link href="/recap" className="hover:text-text">Daily recap</Link>
              <Link href="/methodology" className="hover:text-text">Methodology</Link>
            </nav>
            <div className="ml-auto w-full sm:w-80">
              <SearchBox compact />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
            <Attribution />
            <p>Research tool, not financial advice. Built for the Long Tail hackathon.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
