// Visual bench: screenshots key pages at 4 viewports from ./public and flags overflow,
// broken images and small tap targets. Run: bun run build && bun visualbench/run.ts
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const OUT = "visualbench/shots";
const PAGES = (process.env.PAGES || "/,/2026/03/24/rtx-5090-for-machine-learning/,/2026/10/20/streaming-llm-responses-fast-ux/,/2015/06/23/retaining-wall-dynamic-programming-problem/,/tags/,/archives/").split(",");
const VIEWPORTS = [
  { name: "phone-se", width: 320, height: 568, mobile: true },
  { name: "phone", width: 390, height: 844, mobile: true },
  { name: "tablet", width: 820, height: 1180, mobile: true },
  { name: "desktop", width: 1366, height: 800, mobile: false },
];
const only = process.env.VP?.split(",");

const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const p = decodeURIComponent(new URL(req.url).pathname);
    for (const f of [join("public", p), join("public", p, "index.html")]) {
      const file = Bun.file(f);
      if (!f.endsWith("/") && (await file.exists())) return new Response(file);
    }
    return new Response("nf", { status: 404 });
  },
});
const base = `http://127.0.0.1:${server.port}`;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const problems: string[] = [];

for (const vp of VIEWPORTS.filter((v) => !only || only.includes(v.name))) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 1 });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  for (const path of PAGES) {
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: "load" });
    const r = await page.evaluate((mobile) => {
      const de = document.documentElement;
      const small: string[] = [];
      if (mobile) {
        for (const el of document.querySelectorAll<HTMLElement>("a, button, input:not([type=checkbox]):not([type=radio]), select, summary")) {
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(el).visibility === "hidden") continue;
          if (el.closest("p, li, td") && el.tagName === "A") continue;
          if (b.height < 32 || b.width < 32) small.push(`${el.tagName.toLowerCase()}:${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24)} ${Math.round(b.width)}x${Math.round(b.height)}`);
        }
      }
      const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src.startsWith(location.origin)).map((i) => i.src);
      return { overflow: de.scrollWidth - de.clientWidth, small, broken };
    }, vp.mobile);
    const tag = `${vp.name} ${path}`;
    if (r.overflow > 0) problems.push(`${tag}: horizontal overflow ${r.overflow}px`);
    if (r.broken.length) problems.push(`${tag}: broken images ${r.broken.join(",")}`);
    if (r.small.length) problems.push(`${tag}: small tap targets ${r.small.slice(0, 4).join("; ")}`);
    await page.screenshot({ path: join(OUT, `${vp.name}${path.replace(/\//g, "_")}.png`), fullPage: process.env.FULL === "1" });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
server.stop();
console.log(problems.length ? problems.join("\n") : "no problems");
