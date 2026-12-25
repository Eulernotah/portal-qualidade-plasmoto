/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — charts.js
   Gráficos SVG leves sem bibliotecas: rosca, hbar, pareto, controle, ishikawa,
   perfil de injeção (Pressão × Velocidade)
   ========================================================================== */
window.Charts = (function () {
  'use strict';
  const C = {
    blue: '#5b76ff', green: '#22c55e', amber: '#f59e0b', red: '#f43f5e', sky: '#38bdf8',
    violet: '#a78bfa', pink: '#f472b6', slate: '#94a3b8', teal: '#2dd4bf'
  };

  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" fill="' + (o.fill || 'var(--muted)') + '" font-size="' + (o.size || 11) + '" font-weight="' + (o.weight || 600) + '" text-anchor="' + (o.anchor || 'start') + '"' + (o.transform ? ' transform="' + o.transform + '"' : '') + '>' + U.esc(s) + '</text>';
  }
  function fmtShort(v) {
    const n = Number(v) || 0, a = Math.abs(n);
    if (a >= 1000000) return U.fmt(n / 1000000, 1) + 'M';
    if (a >= 1000) return U.fmt(n / 1000, a % 1000 === 0 ? 0 : 1) + 'k';
    return U.fmt(n, a % 1 === 0 ? 0 : 1);
  }
  function niceCeil(v) {
    if (!(v > 0)) return 1;
    const exp = Math.floor(Math.log10(v)), f = v / Math.pow(10, exp);
    const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * Math.pow(10, exp);
  }
  function trunc(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function wrap(s, max) {
    const words = String(s || '').split(/\s+/); const lines = []; let cur = '';
    words.forEach(function (w) {
      if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else { cur = (cur + ' ' + w).trim(); }
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function donut(segments, opts) {
    opts = opts || {};
    const size = opts.size || 180, th = opts.thickness || 22, r = (size - th) / 2, c = 2 * Math.PI * r, cx = size / 2;
    const clean = (segments || []).filter(function (s) { return Number(s.value) > 0; });
    const total = clean.reduce(function (a, s) { return a + Number(s.value); }, 0);
    let off = 0, arcs = '';
    clean.forEach(function (s) {
      const len = total > 0 ? (Number(s.value) / total) * c : 0;
      arcs += '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="' + th + '" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cx + ')"><title>' + U.esc(s.label + ': ' + U.fmt(s.value, 0)) + '</title></circle>';
      off += len;
    });
    let center = '';
    if (opts.center !== undefined) {
      center += '<text x="' + cx + '" y="' + (cx - (opts.sub ? 5 : 0)) + '" text-anchor="middle" dominant-baseline="middle" fill="var(--text)" font-size="' + (opts.centerSize || 26) + '" font-weight="800" font-family="Inter, sans-serif">' + U.esc(opts.center) + '</text>';
      if (opts.sub) center += '<text x="' + cx + '" y="' + (cx + 19) + '" text-anchor="middle" fill="var(--muted)" font-size="11" font-weight="600">' + U.esc(opts.sub) + '</text>';
    }
    return '<svg class="chart-svg" viewBox="0 0 ' + size + ' ' + size + '" style="max-width:' + size + 'px;margin:0 auto" role="img" aria-label="' + U.esc(opts.aria || 'Gráfico de rosca') + '">' +
      '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="' + th + '"></circle>' + arcs + center + '</svg>';
  }

  function hbar(items, opts) {
    opts = opts || {};
    items = items || [];
    if (!items.length) return '<div class="empty" style="padding:14px"><span class="small">Sem dados para exibir.</span></div>';
    const max = opts.max || Math.max.apply(null, items.map(function (i) { return Number(i.value) || 0; }).concat([1]));
    const dec = opts.decimals === undefined ? 0 : opts.decimals;
    return '<div class="hbar-list">' + items.map(function (it) {
      const v = Number(it.value) || 0, w = U.clamp((v / max) * 100, v > 0 ? 1.5 : 0, 100);
      const color = it.color || opts.color || 'var(--brand)';
      return '<div class="hbar-row"><div class="hbar-top"><span class="hbar-label">' + U.esc(it.label) + '</span><b>' + U.esc(it.valueLabel !== undefined ? it.valueLabel : U.fmt(v, dec) + (opts.suffix || '')) + '</b></div>' +
        '<div class="prog sm"><i style="width:' + w.toFixed(1) + '%;background:' + color + '"></i></div>' +
        (it.sub ? '<div class="hbar-sub">' + U.esc(it.sub) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function pareto(items, opts) {
    opts = opts || {};
    const list = (items || []).filter(function (i) { return Number(i.value) >= 0; });
    const W = 720, H = 300, L = 46, R = 46, T = 18, B = 76, pw = W - L - R, ph = H - T - B;
    const total = list.reduce(function (a, i) { return a + (Number(i.value) || 0); }, 0);
    if (!list.length || total <= 0) return '<div class="empty" style="padding:26px"><span class="small">Informe quantidades para montar o Pareto.</span></div>';
    const niceMax = niceCeil(Math.max.apply(null, list.map(function (i) { return Number(i.value) || 0; })));
    const n = list.length, groupW = pw / n, barW = Math.min(48, groupW * 0.56);
    let grid = '';
    [0, 25, 50, 75, 100].forEach(function (p) {
      const y = T + ph - (p / 100) * ph;
      grid += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="var(--line)" stroke-width="1"' + (p === 0 ? '' : ' stroke-dasharray="3 4"') + '/>';
      grid += txt(L - 7, y + 3.5, fmtShort(niceMax * p / 100), { anchor: 'end', size: 10 });
      grid += txt(W - R + 7, y + 3.5, p + '%', { anchor: 'start', size: 10 });
    });
    let bars = '', linePts = [], dots = '', labels = '', cum = 0;
    list.forEach(function (it, i) {
      const v = Number(it.value) || 0, cx = L + i * groupW + groupW / 2, x = cx - barW / 2;
      const h = (v / niceMax) * ph, y = T + ph - h;
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, h).toFixed(1) + '" rx="5" fill="url(#pgrad)"><title>' + U.esc(it.label + ': ' + U.fmt(v, 0)) + '</title></rect>';
      if (v > 0 && h > 22) bars += txt(cx, y + 14, U.fmt(v, 0), { anchor: 'middle', size: 10, fill: '#fff', weight: 700 });
      cum += v;
      const cp = total > 0 ? (cum / total) * 100 : 0;
      const ly = T + ph - (cp / 100) * ph;
      linePts.push(cx.toFixed(1) + ',' + ly.toFixed(1));
      dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.6" fill="#f59e0b" stroke="var(--surface)" stroke-width="1.4"><title>' + U.esc('Acumulado: ' + U.fmt(cp, 1) + '%') + '</title></circle>';
      labels += txt(cx, T + ph + 16, trunc(it.label, 17), { anchor: 'end', size: 10.5, transform: 'rotate(-30 ' + cx.toFixed(1) + ' ' + (T + ph + 16) + ')' });
    });
    const y80 = T + ph - 0.8 * ph;
    const ref80 = '<line x1="' + L + '" y1="' + y80 + '" x2="' + (W - R) + '" y2="' + y80 + '" stroke="#22c55e" stroke-width="1" stroke-dasharray="5 4" opacity=".75"/>' + txt(W - R - 4, y80 - 5, '80%', { anchor: 'end', size: 10, fill: '#22c55e', weight: 700 });
    return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico de Pareto">' +
      '<defs><linearGradient id="pgrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6d86ff"/><stop offset="100%" stop-color="#3d57e8"/></linearGradient></defs>' +
      grid + ref80 + bars + '<polyline points="' + linePts.join(' ') + '" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots + labels + '</svg>';
  }

  function control(values, opts) {
    opts = opts || {};
    const vals = (values || []).map(Number).filter(function (v) { return isFinite(v); });
    if (vals.length < 2) return '<div class="empty" style="padding:26px"><span class="small">Informe ao menos 2 valores de medição.</span></div>';
    const n = vals.length, mean = vals.reduce(function (a, b) { return a + b; }, 0) / n;
    const variance = vals.reduce(function (a, b) { return a + Math.pow(b - mean, 2); }, 0) / (n - 1);
    const sigma = Math.sqrt(variance);
    const ucl = mean + 3 * sigma, lcl = mean - 3 * sigma;
    const hasSpec = isFinite(opts.lsl) && isFinite(opts.usl) && opts.lsl !== null && opts.usl !== null;
    const lines = [{ v: mean, color: '#22c55e', label: 'Média ' + U.fmt(mean, 2), dash: '' }, { v: ucl, color: '#38bdf8', label: 'UCL ' + U.fmt(ucl, 2), dash: '5 4' }, { v: lcl, color: '#38bdf8', label: 'LCL ' + U.fmt(lcl, 2), dash: '5 4' }];
    if (hasSpec) {
      lines.push({ v: Number(opts.usl), color: '#f43f5e', label: 'LSE ' + U.fmt(opts.usl, 2), dash: '2 3' });
      lines.push({ v: Number(opts.lsl), color: '#f43f5e', label: 'LIE ' + U.fmt(opts.lsl, 2), dash: '2 3' });
    }
    let lo = Math.min.apply(null, vals.concat(lines.map(function (l) { return l.v; })));
    let hi = Math.max.apply(null, vals.concat(lines.map(function (l) { return l.v; })));
    const span = (hi - lo) || 1; lo -= span * 0.08; hi += span * 0.08;
    const W = 720, H = 280, L = 54, R = 64, T = 18, B = 34, pw = W - L - R, ph = H - T - B;
    const yOf = function (v) { return T + ph - ((v - lo) / (hi - lo)) * ph; };
    const xOf = function (i) { return L + (n === 1 ? pw / 2 : (i / (n - 1)) * pw); };
    let grid = '';
    for (let k = 0; k <= 4; k++) {
      const y = T + (k / 4) * ph, v = hi - (k / 4) * (hi - lo);
      grid += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>' + txt(L - 7, y + 3.5, U.fmt(v, 1), { anchor: 'end', size: 10 });
    }
    let lineHtml = '', lastLabelY = -999;
    lines.sort(function (a, b) { return b.v - a.v; });
    lines.forEach(function (l) {
      const y = yOf(l.v);
      lineHtml += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="' + l.color + '" stroke-width="1.2"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : '') + '/>';
      if (y - lastLabelY > 13) { lineHtml += txt(W - R + 6, y + 3.5, l.label, { size: 9.5, fill: l.color, weight: 700 }); lastLabelY = y; }
    });
    let pts = '', dots = '', xlabels = '';
    const step = Math.max(1, Math.ceil(n / 12));
    vals.forEach(function (v, i) {
      const x = xOf(i), y = yOf(v);
      pts += x.toFixed(1) + ',' + y.toFixed(1) + ' ';
      const bad = hasSpec && (v > Number(opts.usl) || v < Number(opts.lsl));
      dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (bad ? 4.4 : 3.4) + '" fill="' + (bad ? '#f43f5e' : '#5b76ff') + '" stroke="var(--surface)" stroke-width="1.3"><title>' + U.esc('Amostra ' + (i + 1) + ': ' + U.fmt(v, 2)) + '</title></circle>';
      if (i % step === 0 || i === n - 1) xlabels += txt(x, T + ph + 17, String(i + 1), { anchor: 'middle', size: 10 });
    });
    return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Carta de controle">' + grid + lineHtml +
      '<polyline points="' + pts.trim() + '" fill="none" stroke="#5b76ff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' + dots + xlabels + '</svg>';
  }

  function fishbone(effect, causesByKey, sixMs) {
    const W = 1000, H = 410, colors = ['#5b76ff', '#22c55e', '#f59e0b', '#a78bfa', '#38bdf8', '#f472b6'];
    let out = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none"/>';
    out += '<line x1="34" y1="205" x2="772" y2="205" stroke="var(--line-2)" stroke-width="2.5"/>';
    out += '<path d="M762 197 L776 205 L762 213 Z" fill="var(--line-2)"/>';
    const upper = [270, 480, 690], lower = [270, 480, 690];
    sixMs.forEach(function (m, idx) {
      const isUp = idx < 3, sx = isUp ? upper[idx] : lower[idx - 3];
      const ey = isUp ? 62 : 348, ex = sx - 112, color = colors[idx % colors.length];
      out += '<line x1="' + sx + '" y1="205" x2="' + ex + '" y2="' + ey + '" stroke="' + color + '" stroke-width="2" stroke-linecap="round"/>';
      const ly = isUp ? ey - 26 : ey + 39;
      out += '<rect x="' + (ex - 76) + '" y="' + (ly - 17) + '" width="152" height="25" rx="8" fill="' + color + '" opacity=".14"/>';
      out += txt(ex, ly, trunc(m.label, 22), { anchor: 'middle', size: 12, weight: 700, fill: 'var(--text)' });
      const causes = (causesByKey && causesByKey[m.key]) || [];
      const ordered = causes.slice().sort(function (a, b) { return (b.priority ? 1 : 0) - (a.priority ? 1 : 0); }).slice(0, 2);
      ordered.forEach(function (c, k) {
        const t = k === 0 ? 0.27 : 0.58;
        const px = sx + (ex - sx) * t, py = 205 + (ey - 205) * t;
        out += '<line x1="' + (px - 14) + '" y1="' + py + '" x2="' + px + '" y2="' + py + '" stroke="' + (c.priority ? '#f59e0b' : 'var(--line-2)') + '" stroke-width="1.5"/>';
        out += txt(px + 4, py + 4, trunc(c.text, 24), { size: 10.2, fill: c.priority ? 'var(--text)' : 'var(--muted)', weight: c.priority ? 700 : 500 });
      });
    });
    out += '<line x1="34" y1="205" x2="14" y2="178" stroke="var(--line-2)" stroke-width="2" stroke-linecap="round"/><line x1="34" y1="205" x2="14" y2="232" stroke="var(--line-2)" stroke-width="2" stroke-linecap="round"/>';
    const lines = wrap(effect || 'Efeito / problema', 25).slice(0, 4);
    out += '<rect x="812" y="152" width="176" height="106" rx="14" fill="var(--brand-soft)" stroke="var(--brand)" stroke-width="1.5"/>';
    out += txt(900, 172, 'EFEITO / PROBLEMA', { anchor: 'middle', size: 9, weight: 700, fill: 'var(--brand)' });
    const startY = 190 + (4 - lines.length) * 6;
    lines.forEach(function (ln, i) { out += txt(900, startY + i * 14, ln, { anchor: 'middle', size: 11, weight: 700, fill: 'var(--text)' }); });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Diagrama de Ishikawa 6Ms">' + out + '</svg>';
  }

  /* ---------- Perfil de Injeção (Pressão × Velocidade por Estágio) ---------- */
  function injectionProfile(stages, opts) {
    opts = opts || {};
    const list = (stages || []).filter(Boolean);
    if (!list.length) return '';
    const W = 640, H = 200, L = 44, R = 44, T = 20, B = 32, pw = W - L - R, ph = H - T - B;
    const maxP = niceCeil(Math.max.apply(null, list.map(function (s) { return Number(s.pressure) || 0; }).concat([100])));
    const maxV = niceCeil(Math.max.apply(null, list.map(function (s) { return Number(s.speed) || 0; }).concat([60])));
    const n = list.length, stepW = pw / n;
    let grid = '', bars = '', pts = [], dots = '', labels = '';
    [0, 50, 100].forEach(function (p) {
      const y = T + ph - (p / 100) * ph;
      grid += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="var(--line)" stroke-dasharray="3 4"/>';
      grid += txt(L - 6, y + 3, U.fmt(maxP * p / 100, 0), { anchor: 'end', size: 9.5, fill: '#38bdf8' });
      grid += txt(W - R + 6, y + 3, U.fmt(maxV * p / 100, 0), { anchor: 'start', size: 9.5, fill: '#fbbf24' });
    });
    list.forEach(function (s, i) {
      const cx = L + i * stepW + stepW / 2;
      const bh = ((Number(s.pressure) || 0) / maxP) * ph, by = T + ph - bh;
      const bw = Math.min(42, stepW * 0.48);
      bars += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, bh).toFixed(1) + '" rx="5" fill="#38bdf8" opacity=".45"><title>Estágio ' + (s.stage || i + 1) + ' • Pressão: ' + s.pressure + '</title></rect>';
      const vy = T + ph - ((Number(s.speed) || 0) / maxV) * ph;
      pts.push(cx.toFixed(1) + ',' + vy.toFixed(1));
      dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="4" fill="#fbbf24" stroke="#0c1426" stroke-width="1.5"><title>Estágio ' + (s.stage || i + 1) + ' • Velocidade: ' + s.speed + '</title></circle>';
      labels += txt(cx, T + ph + 16, 'Est. ' + (s.stage || i + 1) + ' (' + U.fmt(s.position, 0) + 'mm)', { anchor: 'middle', size: 9.5, fill: '#9fb6dc' });
    });
    return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Perfil de Injeção">' +
      grid + bars + '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' + dots + labels + '</svg>';
  }

  return { colors: C, donut: donut, hbar: hbar, pareto: pareto, control: control, fishbone: fishbone, injectionProfile: injectionProfile, fmtShort: fmtShort, trunc: trunc };
})();
