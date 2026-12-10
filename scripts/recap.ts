/** npm run recap — builds today's recap from live CoinGecko data and appends it to data/recaps.json. */
import { config } from "dotenv";
import { readFileSync, writeFileSync } from "node:fs";
import { buildRecap } from "../src/lib/recap";

config({ path: ".env.local" });
config();

async function main() {
  const r = await buildRecap();
  const file = "data/recaps.json";
  const all = JSON.parse(readFileSync(file, "utf8")) as { recaps: typeof r[] };
  all.recaps = [r, ...all.recaps.filter((x) => x.date !== r.date)].sort((a, b) => b.date.localeCompare(a.date));
  writeFileSync(file, JSON.stringify(all, null, 2));
  console.log(r.headline);
  for (const p of r.paragraphs) console.log(" ", p);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
