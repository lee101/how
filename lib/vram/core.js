// Shared by the browser calculator (bundled into /tools/llm-vram-calculator/vram.js)
// and the Hexo generator for per-model pages. Plain ES5, no imports.
var VRAM = (function () {
  var MODELS = [
    // name, params(B), layers, kv heads, head dim, active params(B) for MoE or 0, max context, slug
    ['Llama 3.2 3B', 3.2, 28, 8, 128, 0, 131072, 'llama-3-2-3b'],
    ['Phi-3.5 mini 3.8B', 3.8, 32, 32, 96, 0, 131072, 'phi-3-5-mini'],
    ['Qwen2.5 7B', 7.6, 28, 4, 128, 0, 131072, 'qwen2-5-7b'],
    ['Mistral 7B', 7.2, 32, 8, 128, 0, 32768, 'mistral-7b'],
    ['Llama 3.1 8B', 8, 32, 8, 128, 0, 131072, 'llama-3-1-8b'],
    ['Gemma 2 9B', 9.2, 42, 8, 256, 0, 8192, 'gemma-2-9b'],
    ['Mistral Nemo 12B', 12.2, 40, 8, 128, 0, 131072, 'mistral-nemo-12b'],
    ['Qwen2.5 14B', 14.8, 48, 8, 128, 0, 131072, 'qwen2-5-14b'],
    ['Mistral Small 24B', 23.6, 40, 8, 128, 0, 32768, 'mistral-small-24b'],
    ['Gemma 2 27B', 27.2, 46, 16, 128, 0, 8192, 'gemma-2-27b'],
    ['Qwen2.5 32B', 32.8, 64, 8, 128, 0, 131072, 'qwen2-5-32b'],
    ['Llama 3.3 70B', 70.6, 80, 8, 128, 0, 131072, 'llama-3-3-70b'],
    ['Qwen2.5 72B', 72.7, 80, 8, 128, 0, 131072, 'qwen2-5-72b'],
    ['Mixtral 8x7B (47B MoE)', 46.7, 32, 8, 128, 12.9, 32768, 'mixtral-8x7b'],
    ['Llama 3.1 405B', 405, 126, 8, 128, 0, 131072, 'llama-3-1-405b']
  ];
  var GPUS = [
    // name, memory GB (usable), memory bandwidth GB/s
    ['RTX 3060', 12, 360], ['RTX 4060 Ti 16GB', 16, 288], ['RTX 4080', 16, 717], ['RTX 5080', 16, 960], ['RTX 3090', 24, 936], ['RTX 4090', 24, 1008], ['RTX 5090', 32, 1792],
    ['RTX A6000', 48, 768], ['RTX 6000 Ada', 48, 960], ['A100 40GB', 40, 1555], ['A100 80GB', 80, 2039], ['H100 80GB SXM', 80, 3350], ['H200', 141, 4800], ['B200', 192, 8000],
    ['Mac 36GB (M3/M4 Max)', 27, 400], ['Mac 64GB (M4 Max)', 48, 546], ['Mac 128GB (M4 Max)', 96, 546], ['Mac 192GB (M2 Ultra)', 144, 800]
  ];
  var QUANTS = [['FP16 / BF16', 2], ['FP8 / INT8', 1], ['Q6_K', 0.82], ['Q5_K_M', 0.69], ['Q4_K_M / AWQ 4-bit', 0.6], ['3-bit', 0.45]];
  var CTX = [512, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 1048576];

  // o: {params(B), q bytes/param, mode infer|lora|full, ctx, batch, kv bytes, layers, kvh, hd, activeFrac}
  function estimate(o) {
    var P = o.params * 1e9, parts;
    var weights = P * o.q;
    var kv = 2 * o.layers * o.kvh * o.hd * o.ctx * o.batch * o.kv;
    if (o.mode === 'full') {
      weights = P * 2;
      parts = [['Weights (BF16)', weights], ['Grads + optimizer', P * 14], ['Activations', P * 2 * 0.15 * Math.max(1, o.ctx / 2048) * o.batch]];
    } else if (o.mode === 'lora') {
      parts = [['Weights', weights], ['LoRA adapters + optimizer', P * 0.015 * 16], ['Activations', P * o.q * 0.1 * Math.max(1, o.ctx / 2048) * o.batch]];
    } else {
      parts = [['Weights', weights], ['KV cache', kv]];
    }
    var sub = parts.reduce(function (s, p) { return s + p[1]; }, 0);
    parts.push(['Overhead', 0.8e9 + sub * 0.08]);
    // Decode is memory-bandwidth bound: each token streams the active weights plus the KV cache once.
    var perTok = o.mode === 'infer' ? weights * (o.activeFrac || 1) + kv / o.batch : 0;
    return { parts: parts, total: (sub + 0.8e9 + sub * 0.08) / 1e9, perTok: perTok };
  }
  // -> {fit, n, tps}
  function onGpu(g, est) {
    var n = Math.ceil(est.total / (g[1] * 0.95)), fit = n === 1;
    return { fit: fit, n: n, mac: /Mac/.test(g[0]), tps: fit && est.perTok ? g[2] * 1e9 * 0.7 / est.perTok : 0 };
  }
  function modelOpts(m, q, ctx, mode) {
    return { params: m[1], q: q, mode: mode || 'infer', ctx: ctx, batch: 1, kv: 2, layers: m[2], kvh: m[3], hd: m[4], activeFrac: m[5] ? m[5] / m[1] : 1 };
  }
  return { MODELS: MODELS, GPUS: GPUS, QUANTS: QUANTS, CTX: CTX, estimate: estimate, onGpu: onGpu, modelOpts: modelOpts };
})();
if (typeof module !== 'undefined') module.exports = VRAM;
