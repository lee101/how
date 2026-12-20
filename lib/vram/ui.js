// Browser UI for /tools/llm-vram-calculator/. Bundled after core.js by scripts/hownz-vram.js.
(function () {
  var MODELS = VRAM.MODELS, GPUS = VRAM.GPUS, CTX = VRAM.CTX;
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
  var num = function (n, d) { var v = parseFloat(el(n).value); return isFinite(v) && v > 0 ? v : d; };

  function calc() {
    var mode = el('mode').value, ctx = CTX[+el('ctx').value], batch = Math.round(num('batch', 1));
    var m = MODELS[el('model').value];
    el('ctxOut').value = fmtTok(ctx);
    var est = VRAM.estimate({
      params: num('params', 8), q: parseFloat(el('quant').value), mode: mode, ctx: ctx, batch: batch, kv: parseFloat(el('kv').value),
      layers: num('layers', 32), kvh: num('kvh', 8), hd: num('hd', 128), activeFrac: m && m[5] ? m[5] / m[1] : 1
    });
    render(est, batch);
    var qs = new URLSearchParams({ m: el('model').value, p: el('params').value, q: el('quant').value, w: mode, c: el('ctx').value, b: batch, k: el('kv').value, l: el('layers').value, h: el('kvh').value, d: el('hd').value });
    history.replaceState(null, '', '?' + qs.toString());
  }

  var COLORS = ['#0a66b7', '#2f9e6e', '#d9822b', '#8a94a0'];
  function render(est, batch) {
    var parts = est.parts, total = est.total;
    document.getElementById('vc-total').textContent = total < 10 ? total.toFixed(1) : Math.round(total);
    var bar = document.getElementById('vc-bar'), leg = document.getElementById('vc-legend');
    var sum = parts.reduce(function (s, p) { return s + p[1]; }, 0) || 1;
    bar.innerHTML = ''; leg.innerHTML = '';
    parts.forEach(function (p, i) {
      if (p[1] <= 0) return;
      var s = document.createElement('span'); s.style.width = (p[1] / sum * 100) + '%'; s.style.background = COLORS[i % COLORS.length]; bar.appendChild(s);
      var li = document.createElement('li'); li.innerHTML = '<i style="background:' + COLORS[i % COLORS.length] + '"></i>' + p[0] + ' <b>' + (p[1] / 1e9).toFixed(1) + ' GB</b>'; leg.appendChild(li);
    });
    var g = document.getElementById('vc-gpus'); g.innerHTML = '';
    GPUS.forEach(function (x) {
      var r = VRAM.onGpu(x, est);
      var d = document.createElement('div');
      d.className = 'vc-gpu ' + (r.fit ? 'ok' : r.n <= 8 && !r.mac ? 'multi' : 'no');
      d.innerHTML = '<strong>' + x[0] + '</strong><span>' + x[1] + ' GB' + (r.mac ? ' usable' : '') + ' &middot; ' + x[2] + ' GB/s</span><em>' +
        (r.fit ? 'Fits (' + Math.round(total / x[1] * 100) + '% used)' : r.mac || r.n > 8 ? 'Does not fit' : 'Needs ' + r.n + ' GPUs') + '</em>' +
        (r.tps ? '<span class="vc-tps">~' + (r.tps < 10 ? r.tps.toFixed(1) : Math.round(r.tps)) + ' tok/s' + (batch > 1 ? ' per sequence' : '') + '</span>' : '');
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
