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
    ['Mixtral 8x7B (47B MoE)', 46.7, 32, 8, 128],
    ['Llama 3.1 405B', 405, 126, 8, 128]
  ];
  var GPUS = [
    ['RTX 3060', 12], ['RTX 4060 Ti 16GB', 16], ['RTX 4080 / 5080', 16], ['RTX 3090 / 4090', 24], ['RTX 5090', 32],
    ['RTX 6000 Ada / A6000', 48], ['A100 40GB', 40], ['A100 / H100 80GB', 80], ['H200', 141], ['B200', 192],
    ['Mac 36GB unified', 27], ['Mac 64GB unified', 48], ['Mac 128GB unified', 96], ['Mac 192GB unified', 144]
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
    render(parts, total);
    var qs = new URLSearchParams({ m: el('model').value, p: el('params').value, q: el('quant').value, w: mode, c: el('ctx').value, b: batch, k: el('kv').value, l: el('layers').value, h: el('kvh').value, d: el('hd').value });
    history.replaceState(null, '', '?' + qs.toString());
  }

  var COLORS = ['#0a66b7', '#2f9e6e', '#d9822b', '#8a94a0'];
  function render(parts, total) {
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
      d.innerHTML = '<strong>' + x[0] + '</strong><span>' + x[1] + ' GB' + (/Mac/.test(x[0]) ? ' usable' : '') + '</span><em>' +
        (fit ? 'Fits (' + Math.round(total / x[1] * 100) + '% used)' : /Mac/.test(x[0]) || n > 8 ? 'Does not fit' : 'Needs ' + n + ' GPUs') + '</em>';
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
