// e2e: bun test/e2e/vram.e2e.ts (after build). Checks calculator math and URL state in a real browser.
import { join } from "node:path";
import { chromium } from "playwright";
const server = Bun.serve({ port: 0, async fetch(req) {
  const p = decodeURIComponent(new URL(req.url).pathname);
  for (const f of [join("public", p), join("public", p, "index.html")]) { const file = Bun.file(f); if (!f.endsWith("/") && (await file.exists())) return new Response(file); }
  return new Response("nf", { status: 404 });
} });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.port}/tools/llm-vram-calculator/`);
const total = async () => parseFloat(await page.locator("#vc-total").textContent());
const fail = (m: string) => { console.error("FAIL", m); process.exitCode = 1; };
const t8 = await total();
if (!(t8 > 17 && t8 < 21)) fail(`8B bf16 8K expected ~19GB got ${t8}`);
await page.selectOption("select[name=model]", { label: "Llama 3.3 70B" });
await page.selectOption("select[name=quant]", "0.6");
const t70 = await total();
if (!(t70 > 45 && t70 < 55)) fail(`70B q4 expected ~50GB got ${t70}`);
if (!page.url().includes("q=0.6")) fail("url state not updated");
await page.reload();
if ((await total()) !== t70) fail("state not restored from URL");
const fits = await page.locator(".vc-gpu.ok strong").allTextContents();
if (fits.includes("RTX 5090") || !fits.includes("H100 80GB SXM")) fail(`unexpected fits ${fits}`);
const h100 = await page.locator(".vc-gpu", { hasText: "H100 80GB SXM" }).locator(".vc-tps").textContent();
const tps = parseFloat((h100 ?? "").replace(/[^0-9.]/g, ""));
if (!(tps > 35 && tps < 70)) fail(`70B q4 on H100 expected ~50 tok/s got ${h100}`);
if (errors.length) fail(errors.join(";"));
await browser.close(); server.stop();
console.log(process.exitCode ? "e2e failed" : `e2e ok (8B=${t8}GB, 70B q4=${t70}GB)`);
