import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecapView } from "@/components/RecapView";
import { recapByDate, storedRecaps } from "@/lib/recaps";
import { SITE_URL } from "@/lib/site";

export function generateStaticParams() {
  return storedRecaps.map((r) => ({ date: r.date }));
}

export async function generateMetadata({ params }: PageProps<"/recap/[date]">): Promise<Metadata> {
  const { date } = await params;
  const img = `${SITE_URL}/api/og/recap?date=${date}`;
  return {
    title: `Recap ${date}`,
    openGraph: { images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", images: [img] },
  };
}

export default async function Page({ params }: PageProps<"/recap/[date]">) {
  const { date } = await params;
  const recap = recapByDate(date);
  if (!recap) notFound();
  return <RecapView recap={recap} live={false} />;
}
