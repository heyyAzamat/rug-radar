// Records the demo walkthrough timed to a voiceover: one recording, one segment per VO section.
// Usage: node scripts/record-demo-vo.mjs <base-url> <out-dir> <marks.json>
// Writes <out-dir>/segments.json (start/duration of each section inside the recorded video).
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "https://rug-radar-five.vercel.app";
const OUT = process.argv[3] ?? "./out";
const MARKS = JSON.parse(readFileSync(process.argv[4] ?? "media/vo/marks.json", "utf8"));
const TOKEN = "CQAQvPVQVYJ5sP2bQSCRemkMMi9JzFvuw19MiexEpump"; // $AU79: high-risk score, has stopped trading
const W = 1440, H = 900;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const overlay = () => {
  const boot = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.style.cssText = "position:fixed;z-index:99999;left:-50px;top:-50px;width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.9);box-shadow:0 0 0 6px rgba(255,255,255,.18);pointer-events:none;transform:translate(-50%,-50%)";
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    const cap = document.createElement("div");
    cap.style.cssText = "position:fixed;z-index:99998;left:50%;bottom:28px;transform:translateX(-50%);max-width:980px;padding:12px 20px;border-radius:16px;background:rgba(255,255,255,.96);color:#0a0a0a;font:500 19px/1.35 'Google Sans',system-ui,sans-serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.5);opacity:0;transition:opacity .3s";
    document.body.appendChild(cap);
    window.__caption = (t) => { cap.style.opacity = t ? "1" : "0"; if (t) cap.textContent = t; };
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", boot); else boot();
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } }, colorScheme: "dark" });
await ctx.addInitScript(overlay);
const page = await ctx.newPage();
const videoT0 = performance.now();
let mx = W / 2, my = H / 2;

const cap = (t) => page.evaluate((t) => window.__caption?.(t), t).catch(() => {});
const move = async (x, y, ms = 900) => { await page.mouse.move(x, y, { steps: Math.max(8, Math.round(ms / 16)) }); mx = x; my = y; };
async function moveTo(sel, ms = 900, dx = 0, dy = 0) {
  const b = await page.locator(sel).first().boundingBox().catch(() => null);
  if (b) await move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, ms);
}
async function scrollTo(sel, offset = 90, ms = 1300) {
  await page.locator(sel).first().evaluate((el, o) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - o, behavior: "smooth" }), offset).catch(() => {});
  await sleep(ms);
}
const scrollBy = async (px, ms = 1200) => { await page.evaluate((px) => window.scrollBy({ top: px, behavior: "smooth" }), px); await sleep(ms); };
async function go(url, wait = 1500) {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready);
  await page.mouse.move(mx, my);
  await sleep(wait); // let count-ups / live feed settle before the segment starts
}

const order = ["hook", "blocks", "curve", "retention", "recap", "cohort", "token", "checks", "blink", "method", "close"];
const dur = (k) => MARKS[order[order.indexOf(k) + 1] ?? "end"] - MARKS[k];
const segments = [];
async function section(key, prepare, act) {
  if (prepare) await prepare();
  const start = (performance.now() - videoT0) / 1000;
  await act();
  const need = dur(key) + 0.25;
  const spent = (performance.now() - videoT0) / 1000 - start;
  if (spent < need) await sleep((need - spent) * 1000);
  else console.warn(`section ${key} overran by ${(spent - need).toFixed(1)}s`);
  segments.push({ key, start: +start.toFixed(3), duration: +dur(key).toFixed(3) });
}

await section("hook", () => go(BASE + "/", 1200), async () => {
  await cap("Every hour ~2,000 new tokens launch on Solana. We followed 11,000+ of them, at random, hour by hour.");
  await move(560, 260, 1600);
  await sleep(6000);
  await move(430, 330, 1500);
  await sleep(3000);
});

await section("blocks", null, async () => {
  await cap("Every block is a measured number.");
  await move(700, 470, 800); await sleep(900);
  await move(980, 470, 800); await sleep(900);
  await move(1070, 620, 700); await sleep(600);
  await moveTo("canvas", 700);
  for (let i = 0; i < 3; i++) { await move(mx + 25, my - 15, 400); await move(mx - 30, my + 20, 450); }
});

await section("curve", null, async () => {
  await cap("Survival by launchpad, with 95% intervals. “Dead” = under $100 traded in the next day, or −90% from the peak.");
  await scrollTo(".recharts-wrapper", 260, 1500);
  const b = await page.locator(".recharts-wrapper").first().boundingBox();
  if (b) for (let k = 0; k <= 9; k++) { await move(b.x + 60 + ((b.width - 80) * k) / 9, b.y + b.height * 0.45, 650); await sleep(650); }
});

await section("retention", null, async () => {
  await cap("After about a week GeckoTerminal drops inactive pools. The flood never stops.");
  await scrollBy(560, 1500);
  await moveTo(".recharts-wrapper >> nth=2", 900);
});

await section("recap", () => go(BASE + "/recap", 2500), async () => {
  await cap("The daily recap writes itself from live CoinGecko data — new tokens appear seconds after launch.");
  await moveTo("li.live-row", 900, 120);
  for (let i = 1; i < 6; i++) { await move(mx, my + 48, 450); await sleep(450); }
});

await section("cohort", null, async () => {
  await cap("Yesterday's cohort, two days on: breakouts, crashes, trending — with a share card for X.");
  await scrollBy(1180, 1800);
  await moveTo("section:has(h2:has-text('Breakouts')) li", 800);
});

await section("token", () => go(`${BASE}/token/${TOKEN}`, 1500), async () => {
  await cap("Paste any token. The risk score uses only its first hour of trading.");
  await moveTo("section:has(h2:has-text('Measured risk score'))", 1000, 0, -60);
  await sleep(3500);
  await moveTo("text=Not really trading anymore", 1100);
});

await section("checks", null, async () => {
  await cap("Live on-chain checks from Solana — kept apart from the measured score.");
  await scrollTo("section:has(h2:has-text('On-chain checks'))", 120, 1400);
  await moveTo("section:has(h2:has-text('On-chain checks')) li", 900);
});

await section("blink", null, async () => {
  await cap("Every token page is a Solana Blink: flag a rug or vouch with one memo transaction.");
  await scrollTo("#blink", 110, 1500);
  await moveTo("#blink button:has-text('Flag as rug')", 1000);
  await sleep(3500);
  await moveTo("#blink button:has-text('Vouch')", 700);
  await sleep(2500);
  await moveTo("section:has(h2:has-text('Community signal'))", 1); // no-op if off-screen
});

await section("method", () => go(BASE + "/methodology", 800), async () => {
  await cap("Trained on earlier launches, tested on later ones it never saw. 1-day model: ROC-AUC 0.93 vs 0.85 for volume alone.");
  await sleep(2500);
  await scrollTo("h2:has-text('How accurate')", 100, 1800);
  await sleep(2500);
  await scrollBy(450, 1500);
  await sleep(2000);
  await scrollBy(500, 1500);
  const cal = await page.locator(".recharts-wrapper").first().boundingBox().catch(() => null);
  if (cal) await move(cal.x + cal.width * 0.7, cal.y + cal.height * 0.3, 1000);
});

await section("close", () => go(BASE + "/", 800), async () => {
  await cap("Rug Radar — data by CoinGecko, built on Solana.");
  await move(W / 2, 300, 1500);
});

const video = page.video();
await ctx.close();
const path = await video.path();
writeFileSync(`${OUT}/segments.json`, JSON.stringify({ video: path, segments }, null, 1));
console.log("VIDEO", path);
await browser.close();
