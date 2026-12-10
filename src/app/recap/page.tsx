import type { Metadata } from "next";
import { Suspense } from "react";
import { RecapView } from "@/components/RecapView";
import { latestRecap } from "@/lib/recaps";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Daily recap",
  description: "Yesterday's Solana launches in one card: how many launched, how many already died, the breakouts and the crashes.",
  openGraph: { images: [{ url: `${SITE_URL}/api/og/recap`, width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: [`${SITE_URL}/api/og/recap`] },
};

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Counting yesterday&rsquo;s launches… (about 10 seconds)</p>}>
      <Latest />
    </Suspense>
  );
}

async function Latest() {
  const { recap, live } = await latestRecap();
  if (!recap) return <p className="text-muted">No recap yet. Run <code>npm run recap</code>.</p>;
  return <RecapView recap={recap} live={live} />;
}
