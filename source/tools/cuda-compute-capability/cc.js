(function () {
  var q = document.getElementById('cc-q'), table = document.getElementById('cc-table'), card = document.getElementById('cc-card'), count = document.getElementById('cc-count');
  if (!q || !table) return;
  var rows = [].slice.call(table.tBodies[0].rows);
  var yes = '<span class="cc-y">Yes</span>', no = '<span class="cc-n">No</span>';
  function info(cc) {
    var sm = Math.round(cc * 10), torch;
    if (cc >= 10) torch = 'PyTorch 2.7+ with a CUDA 12.8 or newer wheel: <code>pip install torch --index-url https://download.pytorch.org/whl/cu128</code>';
    else if (cc >= 7.5) torch = 'Any current PyTorch CUDA wheel (cu126, cu128 and newer all include sm_' + sm + ').';
    else if (cc >= 5) torch = 'Supported by cu126 and older wheels. CUDA 13 toolchains drop Maxwell, Pascal and Volta, so pin a cu126 build: <code>pip install torch --index-url https://download.pytorch.org/whl/cu126</code>';
    else torch = 'Not supported by current prebuilt PyTorch wheels. Build from source with an older CUDA toolkit or move to newer hardware.';
    return '<dl>' +
      '<dt>Compile target</dt><dd><code>-arch=sm_' + sm + '</code>, <code>TORCH_CUDA_ARCH_LIST="' + cc.toFixed(1) + '"</code></dd>' +
      '<dt>BF16 tensor cores</dt><dd>' + (cc >= 8 ? yes : no) + '</dd>' +
      '<dt>FP8 tensor cores</dt><dd>' + (cc >= 8.9 ? yes : no) + '</dd>' +
      '<dt>FP4 tensor cores</dt><dd>' + (cc >= 10 ? yes : no) + '</dd>' +
      '<dt>FlashAttention 2</dt><dd>' + (cc >= 8 ? yes : no + ' (needs 8.0+, use PyTorch SDPA)') + '</dd>' +
      '<dt>PyTorch</dt><dd>' + torch + '</dd></dl>';
  }
  function show(row) {
    var c = row.cells, cc = parseFloat(row.getAttribute('data-cc'));
    card.innerHTML = '<h3>' + c[0].textContent + ' <span>compute capability ' + cc.toFixed(1) + ' &middot; ' + c[3].textContent + '</span></h3>' + info(cc);
    card.hidden = false;
  }
  var norm = function (s) { return s.toLowerCase().replace(/geforce|nvidia|\s+/g, ''); };
  function filter() {
    var v = norm(q.value), first = null, n = 0;
    rows.forEach(function (r) {
      var hay = norm(r.textContent) + 'sm' + Math.round(parseFloat(r.getAttribute('data-cc')) * 10);
      var m = !v || hay.indexOf(v.replace(/^sm_/, 'sm')) >= 0;
      r.hidden = !m; if (m) { n++; if (!first) first = r; }
    });
    count.textContent = n + ' of ' + rows.length + ' GPUs';
    if (v && first) show(first); else card.hidden = true;
    history.replaceState(null, '', v ? '?gpu=' + encodeURIComponent(q.value) : location.pathname);
  }
  rows.forEach(function (r) {
    r.tabIndex = 0;
    r.addEventListener('click', function () { show(r); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    r.addEventListener('keydown', function (e) { if (e.key === 'Enter') show(r); });
  });
  q.addEventListener('input', filter);
  var p = new URLSearchParams(location.search).get('gpu');
  if (p) q.value = p;
  filter();
})();
