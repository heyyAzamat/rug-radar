// Records the scripted demo video of the live site: `npm i -D playwright-core && node scripts/record-demo.mjs <base-url> <out-dir>`
// Scripted demo walkthrough of the live Rug Radar site, recorded with Playwright.
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "https://rug-radar-five.vercel.app";
const OUT = process.argv[3] ?? "./out";
const W = 1440, H = 900;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Overlay: fake cursor + caption bar (headless recordings have no cursor).
const overlay = () => {
  const boot = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.style.cssText = "position:fixed;z-index:99999;left:-50px;top:-50px;width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.9);box-shadow:0 0 0 6px rgba(255,255,255,.18);pointer-events:none;transform:translate(-50%,-50%);transition:width .15s,height .15s";
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => { c.style.width = c.style.height = "14px"; }, true);
    addEventListener("mouseup", () => { c.style.width = c.style.height = "22px"; }, true);
    const cap = document.createElement("div");
    cap.id = "__demo_caption";
    cap.style.cssText = "position:fixed;z-index:99998;left:50%;bottom:28px;transform:translateX(-50%);max-width:1000px;padding:14px 22px;border-radius:18px;background:rgba(255,255,255,.96);color:#0a0a0a;font:500 20px/1.35 'Google Sans',system-ui,sans-serif;letter-spacing:-.01em;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.5);opacity:0;transition:opacity .35s";
    document.body.appendChild(cap);
    window.__caption = (t) => { cap.style.opacity = t ? "1" : "0"; if (t) cap.textContent = t; };
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", boot); else boot();
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } }, colorScheme: "dark" });
await ctx.addInitScript(overlay);
const page = await ctx.newPage();
let mx = W / 2, my = H / 2;

const cap = (t) => page.evaluate((t) => window.__caption?.(t), t);
async function move(x, y, ms = 900) {
  const steps = Math.max(8, Math.round(ms / 16));
  await page.mouse.move(x, y, { steps });
  mx = x; my = y;
}
async function moveTo(sel, ms = 900, dx = 0, dy = 0) {
  const b = await page.locator(sel).first().boundingBox();
  if (b) await move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, ms);
}
async function scrollTo(sel, offset = 90, ms = 1400) {
  await page.locator(sel).first().evaluate((el, offset) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: "smooth" });
  }, offset).catch(() => {});
  await sleep(ms);
}
async function scrollBy(px, ms = 1200) {
  await page.evaluate((px) => window.scrollBy({ top: px, behavior: "smooth" }), px);
  await sleep(ms);
}
async function go(url) {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready);
  await page.mouse.move(mx, my);
}
const text = (sel) => page.locator(sel).first().innerText().catch(() => "");

// ---------- 1. Home ----------
await go(BASE + "/");
await sleep(800);
await cap("Every hour, thousands of new tokens launch on Solana. How many are still trading a day later?");
await move(560, 260, 1500);
await sleep(3500);
await cap("Rug Radar followed a random sample of new launches, hour by hour. Almost all of them stop trading within a day.");
await sleep(4500);
await cap("Each block is a measured number: launches per hour, survivors after 3 days, deaths in the first hour.");
await move(700, 470, 900); await sleep(1200);
await move(980, 470, 900); await sleep(1200);
await move(1070, 620, 900); await sleep(1500);
await cap("Hover the sphere — it's live.");
await moveTo("canvas", 900);
await sleep(600);
for (let i = 0; i < 3; i++) { await move(mx + 25, my - 15, 500); await move(mx - 35, my + 25, 600); }
await sleep(1800);

// ---------- 2. Survival curves ----------
await cap("The survival curve: share of tokens still trading after 1 hour, 1 day, 3 days — per launchpad, with 95% intervals.");
await scrollTo(".recharts-wrapper", 260, 1600);
const chart = await page.locator(".recharts-wrapper").first().boundingBox();
if (chart) {
  for (let k = 0; k <= 7; k++) { await move(chart.x + 60 + ((chart.width - 80) * k) / 7, chart.y + chart.height * 0.45, 700); await sleep(650); }
}
await sleep(800);
await cap("“Dead” is strict: under $100 traded in the next 24 h, or price down 90% from its peak. Liquidity doesn't count — pump.fun curves fake it.");
await sleep(5000);
await cap("After about a week GeckoTerminal drops inactive pools. The launch flood never stops.");
await scrollBy(560, 1600);
await sleep(3500);

// ---------- 3. Live recap ----------
await go(BASE + "/recap");
await sleep(600);
await cap("The daily recap is written automatically from live CoinGecko data — and it's live.");
await sleep(3500);
await cap("New Solana tokens appear here seconds after they launch. Most will be gone within the hour.");
await moveTo("li.live-row", 1000, 120);
await sleep(2500);
for (let i = 1; i < 5; i++) { await move(mx, my + 48, 450); await sleep(350); }
await sleep(3000);
await cap("Yesterday's cohort, two days on: breakouts, crashes, trending — with a share card for X.");
await scrollBy(640, 1600);
await sleep(4500);
await scrollBy(520, 1500);
await sleep(2500);

// Pick a breakout token for the token check.
const href = await page.locator("section:has(h2:has-text('Breakouts')) a[href^='/token/']").first().getAttribute("href").catch(() => null);

// ---------- 4. Token check ----------
await go(BASE + (href ?? "/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
await sleep(1500);
const hasScore = (await text("section:has(h2:has-text('Measured risk score'))")).includes("/ 100");
await cap(hasScore
  ? "Paste any token. The risk score uses only its first hour of trading — the information you'd actually have."
  : "Paste any token: price and volume, live on-chain checks, community flags. Established coins get checks, not a launch score.");
await moveTo("section:has(h2:has-text('Measured risk score'))", 1000);
await sleep(5000);
if (hasScore) { await cap("Its odds versus a typical launch, and why — in plain words."); await sleep(4000); }
await cap("Live on-chain checks from Solana: mint and freeze authority, holder concentration.");
await scrollTo("section:has(h2:has-text('On-chain checks'))", 120, 1500);
await moveTo("section:has(h2:has-text('On-chain checks')) li", 900);
await sleep(3500);
await cap("Every token page is a Solana Blink: connect a wallet and flag a rug or vouch — one memo transaction, network fee only.");
await scrollTo("#blink", 110, 1600);
await moveTo("#blink button:has-text('Flag as rug')", 1100);
await sleep(3500);
await moveTo("#blink button:has-text('Vouch')", 700);
await sleep(2500);
await cap("Flags are read back from the chain as a community signal — never mixed into the measured score.");
await sleep(4000);

// ---------- 5. Methodology ----------
await go(BASE + "/methodology");
await sleep(600);
await cap("Is the score any good? Trained on earlier launches, tested on later ones it never saw.");
await sleep(3500);
await scrollTo("h2:has-text('How accurate')", 100, 1800);
await sleep(1500);
await cap("ROC-AUC with confidence intervals, a first-hour-volume baseline, calibration and ROC — every number published, weak ones included.");
await scrollBy(450, 1500);
await sleep(3000);
await scrollBy(500, 1500);
const cal = await page.locator(".recharts-wrapper").first().boundingBox().catch(() => null);
if (cal) { await move(cal.x + cal.width * 0.7, cal.y + cal.height * 0.3, 1000); await sleep(1500); }
await sleep(2000);

// ---------- 6. Outro ----------
await go(BASE + "/");
await sleep(600);
await cap("Rug Radar — how long do new Solana tokens last? Data by CoinGecko, built on Solana.");
await move(W / 2, 300, 1500);
await sleep(5000);
await cap("");
await sleep(800);

const video = page.video();
await ctx.close();
console.log("VIDEO", await video.path());
await browser.close();
