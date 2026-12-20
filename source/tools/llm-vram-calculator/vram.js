(function () {
  var MODELS = [
    // name, params(B), layers, kv heads, head dim
    ['Llama 3.2 3B', 3.2, 28, 8, 128],
    ['Phi-3.5 mini 3.8B', 3.8, 32, 32, 96],
    ['Qwen2.5 7B', 7.6, 28, 4, 128],
    ['Mistral 7B', 7.2, 32, 8, 128],
    ['Llama 3.1 8B', 8, 32, 8, 128],
    ['Gemma 2 9B', 9.2, 42, 8, 256],
    ['Mistral Nemo 12B', 12.2, 40, 8, 128],
    ['Qwen2.5 14B', 14.8, 48, 8, 128],
    ['Mistral Small 24B', 23.6, 40, 8, 128],
    ['Gemma 2 27B', 27.2, 46, 16, 128],
    ['Qwen2.5 32B', 32.8, 64, 8, 128],
    ['Llama 3.3 70B', 70.6, 80, 8, 128],
    ['Qwen2.5 72B', 72.7, 80, 8, 128],
    ['Mixtral 8x7B (47B MoE)', 46.7, 32, 8, 128, 12.9],
    ['Llama 3.1 405B', 405, 126, 8, 128]
  ];
  var GPUS = [
    // name, memory GB (usable), memory bandwidth GB/s
    ['RTX 3060', 12, 360], ['RTX 4060 Ti 16GB', 16, 288], ['RTX 4080', 16, 717], ['RTX 5080', 16, 960], ['RTX 3090', 24, 936], ['RTX 4090', 24, 1008], ['RTX 5090', 32, 1792],
    ['RTX A6000', 48, 768], ['RTX 6000 Ada', 48, 960], ['A100 40GB', 40, 1555], ['A100 80GB', 80, 2039], ['H100 80GB SXM', 80, 3350], ['H200', 141, 4800], ['B200', 192, 8000],
    ['Mac 36GB (M3/M4 Max)', 27, 400], ['Mac 64GB (M4 Max)', 48, 546], ['Mac 128GB (M4 Max)', 96, 546], ['Mac 192GB (M2 Ultra)', 144, 800]
  ];
  var CTX = [512, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 1048576];
  var f = document.getElementById('vc');
  if (!f) return;
  var el = function (n) { return f.elements[n]; };
  MODELS.forEach(function (m, i) {
    var o = document.createElement('option'); o.value = i; o.textContent = m[0]; el('model').appendChild(o);
  });
  el('model').value = 4;

  function applyModel() {
    var m = MODELS[el('model').value];
    if (!m) return;
    el('params').value = m[1]; el('layers').value = m[2]; el('kvh').value = m[3]; el('hd').value = m[4];
  }
  var fmtTok = function (n) { return n >= 1048576 ? (n / 1048576) + 'M' : n >= 1024 ? (n / 1024) + 'K' : String(n); };
  var gb = function (b) { return b / 1e9; };
  var num = function (n, d) { var v = parseFloat(el(n).value); return isFinite(v) && v > 0 ? v : d; };

  function calc() {
    var P = num('params', 8) * 1e9, q = parseFloat(el('quant').value), mode = el('mode').value;
    var ctx = CTX[+el('ctx').value], batch = Math.round(num('batch', 1));
    var kvBytes = parseFloat(el('kv').value);
    el('ctxOut').value = fmtTok(ctx);
    var weights = P * q;
    var kv = 2 * num('layers', 32) * num('kvh', 8) * num('hd', 128) * ctx * batch * kvBytes;
    var train = 0, parts;
    if (mode === 'full') {
      weights = P * 2;
      train = P * 14; // fp32 master weights (4) + grads (2) + AdamW m,v (8)
      var act = P * 2 * 0.15 * Math.max(1, ctx / 2048) * batch;
      parts = [['Weights (BF16)', weights], ['Grads + optimizer', train], ['Activations', act]];
    } else if (mode === 'lora') {
      train = P * 0.015 * 16;
      var actL = P * q * 0.1 * Math.max(1, ctx / 2048) * batch;
      parts = [['Weights', weights], ['LoRA adapters + optimizer', train], ['Activations', actL]];
    } else {
      parts = [['Weights', weights], ['KV cache', kv]];
    }
    var sub = parts.reduce(function (s, p) { return s + p[1]; }, 0);
    parts.push(['Overhead', 0.8e9 + sub * 0.08]);
    var total = gb(sub + 0.8e9 + sub * 0.08);
    // Decode is memory-bandwidth bound: each token streams the active weights plus the KV cache once.
    var m = MODELS[el('model').value];
    var active = m && m[5] ? m[5] / m[1] : 1;
    var perTok = mode === 'infer' ? weights * active + kv / batch : 0;
    render(parts, total, perTok, batch);
    var qs = new URLSearchParams({ m: el('model').value, p: el('params').value, q: el('quant').value, w: mode, c: el('ctx').value, b: batch, k: el('kv').value, l: el('layers').value, h: el('kvh').value, d: el('hd').value });
    history.replaceState(null, '', '?' + qs.toString());
  }

  var COLORS = ['#0a66b7', '#2f9e6e', '#d9822b', '#8a94a0'];
  function render(parts, total, perTok, batch) {
    document.getElementById('vc-total').textContent = total < 10 ? total.toFixed(1) : Math.round(total);
    var bar = document.getElementById('vc-bar'), leg = document.getElementById('vc-legend');
    var sum = parts.reduce(function (s, p) { return s + p[1]; }, 0) || 1;
    bar.innerHTML = ''; leg.innerHTML = '';
    parts.forEach(function (p, i) {
      if (p[1] <= 0) return;
      var s = document.createElement('span'); s.style.width = (p[1] / sum * 100) + '%'; s.style.background = COLORS[i % COLORS.length]; bar.appendChild(s);
      var li = document.createElement('li'); li.innerHTML = '<i style="background:' + COLORS[i % COLORS.length] + '"></i>' + p[0] + ' <b>' + gb(p[1]).toFixed(1) + ' GB</b>'; leg.appendChild(li);
    });
    var g = document.getElementById('vc-gpus'); g.innerHTML = '';
    GPUS.forEach(function (x) {
      var n = Math.ceil(total / (x[1] * 0.95));
      var d = document.createElement('div');
      var fit = n === 1;
      d.className = 'vc-gpu ' + (fit ? 'ok' : n <= 8 && !/Mac/.test(x[0]) ? 'multi' : 'no');
      var tps = fit && perTok ? x[2] * 1e9 * 0.7 / perTok : 0;
      d.innerHTML = '<strong>' + x[0] + '</strong><span>' + x[1] + ' GB' + (/Mac/.test(x[0]) ? ' usable' : '') + ' &middot; ' + x[2] + ' GB/s</span><em>' +
        (fit ? 'Fits (' + Math.round(total / x[1] * 100) + '% used)' : /Mac/.test(x[0]) || n > 8 ? 'Does not fit' : 'Needs ' + n + ' GPUs') + '</em>' +
        (tps ? '<span class="vc-tps">~' + (tps < 10 ? tps.toFixed(1) : Math.round(tps)) + ' tok/s' + (batch > 1 ? ' per sequence' : '') + '</span>' : '');
      g.appendChild(d);
    });
  }

  var qs = new URLSearchParams(location.search);
  if (qs.has('m')) {
    [['m', 'model'], ['p', 'params'], ['q', 'quant'], ['w', 'mode'], ['c', 'ctx'], ['b', 'batch'], ['k', 'kv'], ['l', 'layers'], ['h', 'kvh'], ['d', 'hd']].forEach(function (k) {
      if (qs.has(k[0])) el(k[1]).value = qs.get(k[0]);
    });
  } else applyModel();
  f.addEventListener('input', function (e) {
    if (e.target.name === 'model') applyModel();
    else if (['params', 'layers', 'kvh', 'hd'].indexOf(e.target.name) >= 0) el('model').value = 'custom';
    calc();
  });
  calc();
})();
