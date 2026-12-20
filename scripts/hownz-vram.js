'use strict';
// Bundles the VRAM calculator JS and generates one static, indexable requirements page per model
// from the same data and math (lib/vram/core.js), so pages and calculator never disagree.
const fs = require('fs');
const path = require('path');
const moment = require('moment');
const V = require('../lib/vram/core.js');

const ROOT = path.join(__dirname, '..');
const BASE = 'tools/llm-vram-calculator/';
const UPDATED = moment.utc('2026-12-21T00:00:00Z');
const fmt = (gb) => (gb < 10 ? gb.toFixed(1) : String(Math.round(gb))) + ' GB';
const tps = (t) => (t < 10 ? t.toFixed(1) : String(Math.round(t)));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const kFmt = (n) => (n >= 1024 ? n / 1024 + 'K' : String(n));
const est = (m, q, ctx, mode) => V.estimate(V.modelOpts(m, q, ctx, mode));
const fits = (e) => V.GPUS.filter((g) => V.onGpu(g, e).fit);
const smallestFit = (e) => fits(e).filter((g) => !/Mac/.test(g[0])).sort((a, b) => a[1] - b[1])[0];

function modelPage(m, i) {
  const [name, params, layers, kvh, hd, active, maxCtx] = m;
  const kvPerTok = 2 * layers * kvh * hd * 2; // bytes, FP16
  const ctxs = [4096, 32768, 131072].filter((c) => c <= maxCtx);
  if (!ctxs.includes(maxCtx) && maxCtx < 131072) ctxs.push(maxCtx);
  const c8 = Math.min(8192, maxCtx);
  const fp16 = est(m, 2, c8), q4 = est(m, 0.6, c8), fp8 = est(m, 1, c8);
  const minQ4 = smallestFit(q4), minFp16 = smallestFit(fp16);
  const cIdx = V.CTX.indexOf(c8);
  const calcUrl = `/${BASE}?m=${i}&p=${params}&q=0.6&w=infer&c=${cIdx}&b=1&k=2&l=${layers}&h=${kvh}&d=${hd}`;

  let h = `<p class="vc-lede">${esc(name)} has ${params} billion parameters${active ? ` (${active}B active per token)` : ''}, ${layers} layers and ${kvh} KV heads of dimension ${hd}. `
    + `At ${kFmt(c8)} context it needs about <strong>${fmt(fp16.total)}</strong> of VRAM at BF16, <strong>${fmt(fp8.total)}</strong> at FP8 and <strong>${fmt(q4.total)}</strong> at 4-bit. `
    + (minQ4 ? `The smallest single GPU that runs it at 4-bit is the <strong>${esc(minQ4[0])}</strong> (${minQ4[1]} GB).` : `No single GPU here holds it even at 4-bit, so plan on multiple GPUs.`) + `</p>`;
  h += `<p><a class="vc-cta" href="${calcUrl}">Open in the VRAM calculator</a> to change context length, batch size or fine-tuning mode.</p>`;

  h += `<h2 id="VRAM-by-precision-and-context">VRAM by precision and context length</h2>`;
  h += `<p>Inference with one sequence, FP16 KV cache. Every token of context costs ${(kvPerTok / 1024).toFixed(0)} KB of KV cache${maxCtx < 131072 ? `; the model supports up to ${kFmt(maxCtx)} tokens` : ''}.</p>`;
  h += `<div class="cc-tablewrap"><table class="cc-table"><thead><tr><th>Precision</th><th>Weights</th>${ctxs.map((c) => `<th>${kFmt(c)} ctx</th>`).join('')}</tr></thead><tbody>`;
  for (const [qn, q] of V.QUANTS) {
    h += `<tr><td>${esc(qn)}</td><td>${fmt((params * 1e9 * q) / 1e9)}</td>${ctxs.map((c) => `<td>${fmt(est(m, q, c).total)}</td>`).join('')}</tr>`;
  }
  h += `</tbody></table></div>`;

  h += `<h2 id="Which-GPUs-can-run-it">Which GPUs can run ${esc(name)}?</h2>`;
  h += `<p>At ${kFmt(c8)} context. Speed is the single-stream decode estimate from memory bandwidth (about 70% of peak divided by bytes read per token).</p>`;
  h += `<div class="cc-tablewrap"><table class="cc-table"><thead><tr><th>GPU</th><th>4-bit</th><th>FP8</th><th>BF16</th><th>Memory</th></tr></thead><tbody>`;
  for (const g of V.GPUS) {
    const cell = (e) => { const r = V.onGpu(g, e); return r.fit ? `<span class="cc-y">~${tps(r.tps)} tok/s</span>` : r.mac || r.n > 8 ? '<span class="cc-n">No</span>' : `${r.n} GPUs`; };
    h += `<tr><td>${esc(g[0])}</td><td>${cell(q4)}</td><td>${cell(fp8)}</td><td>${cell(fp16)}</td><td>${g[1]} GB</td></tr>`;
  }
  h += `</tbody></table></div>`;

  const lora = est(m, 2, 2048, 'lora'), qlora = est(m, 0.6, 2048, 'lora'), full = est(m, 2, 2048, 'full');
  h += `<h2 id="Fine-tuning-memory">Fine-tuning memory</h2><ul>`
    + `<li><strong>QLoRA</strong> (4-bit base, 2K sequence): about ${fmt(qlora.total)}${smallestFit(qlora) ? `, fits a ${esc(smallestFit(qlora)[0])}` : ''}.</li>`
    + `<li><strong>LoRA</strong> (BF16 base): about ${fmt(lora.total)}${smallestFit(lora) ? `, fits a ${esc(smallestFit(lora)[0])}` : ', needs multiple GPUs'}.</li>`
    + `<li><strong>Full fine-tune</strong> (AdamW, mixed precision): about ${fmt(full.total)}, spread across ${Math.ceil(full.total / 76)}+ 80 GB GPUs with ZeRO or FSDP.</li></ul>`;

  const others = V.MODELS.filter((x) => x !== m).sort((a, b) => Math.abs(Math.log(a[1] / params)) - Math.abs(Math.log(b[1] / params))).slice(0, 6);
  h += `<h2 id="Compare-other-models">Compare other models</h2><ul class="vc-models">${others.map((o) => `<li><a href="/${BASE}${o[7]}/">${esc(o[0])} VRAM requirements</a></li>`).join('')}</ul>`;
  h += `<p>Related: <a href="/tools/cuda-compute-capability/">CUDA compute capability lookup</a> (check your GPU is supported by PyTorch) and <a href="/2026/03/24/rtx-5090-for-machine-learning/">RTX 5090 for machine learning</a>.</p>`;

  const faq = [
    [`How much VRAM does ${name} need?`, `About ${fmt(fp16.total)} at BF16, ${fmt(fp8.total)} at FP8 and ${fmt(q4.total)} at 4-bit with ${kFmt(c8)} tokens of context, including KV cache and runtime overhead.`],
    [`Can ${name} run on an RTX 4090?`, (() => { const g = V.GPUS.find((x) => x[0] === 'RTX 4090'); const a = V.onGpu(g, fp16), b = V.onGpu(g, q4); return a.fit ? `Yes, even at BF16, at roughly ${tps(a.tps)} tokens per second.` : b.fit ? `Yes at 4-bit quantization (about ${fmt(q4.total)}), at roughly ${tps(b.tps)} tokens per second. BF16 does not fit in 24 GB.` : `Not on one card. At 4-bit it needs about ${fmt(q4.total)}, so use ${b.n} RTX 4090s or a GPU with more memory.`; })()],
  ];
  h += `<h2 id="FAQ">Frequently asked questions</h2>` + faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('');
  h += `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}</script>`;

  return {
    path: `${BASE}${m[7]}/index.html`,
    layout: ['page'],
    data: {
      __page: true, title: `${name} VRAM Requirements - Which GPU Can Run It?`, layout: 'page', comments: false,
      description: `${name} needs about ${fmt(fp16.total)} VRAM at BF16 and ${fmt(q4.total)} at 4-bit (${kFmt(c8)} context). GPU-by-GPU fit and tokens/sec for RTX 4090, 5090, A100, H100 and Mac.`,
      date: UPDATED, updated: UPDATED, content: h, path: `${BASE}${m[7]}/`, source: `${BASE}${m[7]}.html`,
    },
  };
}

hexo.extend.generator.register('hownz_vram', function () {
  const bundle = fs.readFileSync(path.join(ROOT, 'lib/vram/core.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'lib/vram/ui.js'), 'utf8');
  return [{ path: `${BASE}vram.js`, data: bundle }, ...V.MODELS.map(modelPage)];
});

module.exports = { modelPaths: () => V.MODELS.map((m) => `${BASE}${m[7]}/`) };
