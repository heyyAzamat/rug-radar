import { connection } from "next/server";
import { newPools } from "@/lib/live";

export async function GET() {
  await connection();
  try {
    return Response.json(await newPools(), { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ pools: [], fetchedAt: null, error: "Live data unavailable" }, { status: 503 });
  }
}
