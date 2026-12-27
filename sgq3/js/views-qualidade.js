/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-qualidade.js
   Central da Qualidade 100% Completa:
   - OEE (Modo Injeção Plástica com puxar ao vivo da máquina + diagnóstico de perdas)
   - Ishikawa 6Ms (enviar causa ★ direto para 5 Porquês + modelos + banco + imprimir)
   - Pareto 80/20 (puxar de RNCs ou da Folha de Verificação + presets + imprimir)
   - 5 Porquês + Plano de Ação 5W2H completo com status, filtros e CSV
   - CEP (Cp/Cpk) + NBR 5426 + Folha de Verificação de Refugo (integrada ao Pareto)
   - FMEA (NPR) + Matriz GUT + 6 Calculadoras de Processo + Sync Supabase
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;
  const C = Charts.colors;
  const M_COLORS = { maquina: C.blue, metodo: C.green, material: C.amber, maoDeObra: C.violet, medicao: C.sky, meioAmbiente: C.pink };
  const M_ICONS = { maquina: 'cpu', metodo: 'clipboard', material: 'flask', maoDeObra: 'user', medicao: 'scale', meioAmbiente: 'thermo' };
  const TOOLS = [
    { key: 'analista', label: 'Analista IA', icon: 'sparkles', desc: 'Monitora cada apontamento e sugere alerta, ação prática e dica técnica.' },
    { key: 'oee', label: 'OEE', icon: 'gauge', desc: 'Cálculo ao vivo por injetora (setup, ciclo, cavidades, refugo) + diagnóstico de perdas.' },
    { key: 'ishikawa', label: 'Ishikawa 6Ms', icon: 'layers', desc: 'Espinha de peixe SVG ao vivo com 5 modelos prontos, causa raiz ★ e envio para 5 Porquês.' },
    { key: 'pareto', label: 'Pareto 80/20', icon: 'bar-chart', desc: 'Priorização 80/20 integrada à Folha de Refugo e RNCs abertas.' },
    { key: 'whys', label: '5 Porquês & 5W2H', icon: 'search', desc: 'Análise de causa raiz em 5 níveis + tabela completa de Plano de Ação 5W2H.' },
    { key: 'cep', label: 'CEP + Folha Refugo', icon: 'activity', desc: 'Carta de controle Cp/Cpk, tabela NBR 5426 e contador rápido de refugo no turno.' },
    { key: 'fmea', label: 'FMEA', icon: 'shield', desc: 'Modos de falha, efeitos, controles e priorização por NPR (S × O × D).' },
    { key: 'gut', label: 'Matriz GUT', icon: 'target', desc: 'Priorização por Gravidade × Urgência × Tendência (1 a 5).' },
    { key: 'calc', label: 'Calculadoras', icon: 'sliders', desc: 'Refugo, OEE, custo de refugo, capacidade, disponibilidade e consumo de resina.' }
  ];

  let actionFilter = 'all';
  const nbr = { lot: 1200, aql: '2.5' };
  const V = { id: 'qualidade', label: 'Qualidade', crumb: 'Qualidade', title: 'Central da Qualidade', icon: 'activity' };
  const q = function () { return Store.state.quality; };
  const saveQ = function (commit) {
    Cloud.pushCentral();
    if (commit) Store.commit(); else Store.save();
  };

  function tabs(active) {
    return '<div class="tabs mb-16">' + [{ key: '', label: 'Central', icon: 'sparkles' }].concat(TOOLS).map(function (t) {
      return '<a class="tab' + (active === t.key ? ' active' : '') + '" href="#/qualidade' + (t.key ? '/' + t.key : '') + '">' + U.icon(t.icon) + U.esc(t.label) + '</a>';
    }).join('') + '</div>';
  }
  function parseVals(str) {
    return String(str || '').split(/[;,\s]+/).map(function (x) { return parseFloat(String(x).replace(',', '.')); }).filter(function (x) { return isFinite(x); });
  }
  function stat(label, value, sub) {
    return '<div class="stat"><div class="stat-label">' + U.esc(label) + '</div><div class="stat-value sm mono">' + value + '</div>' + (sub ? '<div class="stat-sub">' + sub + '</div>' : '') + '</div>';
  }

  /* ---------- HUB CENTRAL ---------- */
  function centralHTML() {
    const Q = q();
    const acts = Q.actions5w2h || [];
    const openActs = acts.filter(function (a) { return a.status !== 'Concluído'; }).length;
    const highFmea = (Q.fmea || []).filter(function (f) { return (f.s * f.o * f.d) >= 200; }).length;
    const topGut = (Q.gut || []).slice().sort(function (a, b) { return (b.g * b.u * b.t) - (a.g * a.u * a.t); })[0];
    const stats = {
      analista: window.AiAnalyst ? (window.AiAnalyst.unreadCount() + ' nova(s)') : 'Ativo',
      oee: (Q.oeeHistory || []).length + ' turno(s)',
      ishikawa: (Q.ishikawaSaved || []).length + ' salva(s)',
      pareto: ((Q.pareto || {}).items || []).length + ' itens',
      whys: openActs + ' ações 5W2H',
      cep: parseVals((Q.cep || {}).values).length + ' amostras',
      fmea: highFmea + ' risco(s) alto(s)',
      gut: topGut ? 'Top ' + (topGut.g * topGut.u * topGut.t) : 'sem itens',
      calc: '6 cálculos'
    };
    return tabs('') +
      '<div class="page-head"><div><h1>Central da Qualidade</h1><p class="lead">Todas as ferramentas SGQ integradas às 11 injetoras ao vivo e sincronizadas com o Supabase.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-sync-q>' + U.icon('refresh') + 'Sincronizar Nuvem</button><button class="btn" type="button" data-act="export-all-q">' + U.icon('download') + 'Exportar JSON</button></div></div>' +
      '<div class="grid cols-4">' + TOOLS.map(function (t) {
        return '<a class="tool-card" href="#/qualidade/' + t.key + '" style="text-decoration:none;color:inherit">' +
          '<div class="icon-frame t-blue">' + U.icon(t.icon) + '</div>' +
          '<div><h3>' + U.esc(t.label) + '</h3><p class="mt-4">' + U.esc(t.desc) + '</p></div>' +
          '<div class="tool-foot"><span class="badge b-slate">' + U.esc(stats[t.key] || '') + '</span><span class="icon-btn sm" style="pointer-events:none">' + U.icon('arrow-right') + '</span></div></a>';
      }).join('') + '</div>';
  }

  /* ---------- OEE (COM PUXAR AO VIVO DA INJETORA + CÁLCULO DE INJEÇÃO) ---------- */
  function oeeHTML() {
    const Q = q(), hist = Q.oeeHistory || [], last = hist[0] || null;
    const selMid = Store.state.ctxMachineId !== 'all' ? Store.state.ctxMachineId : 'M04';
    const selM = Store.machine(selMid) || Store.state.machines[0];
    const sh = Store.sheetByMachine(selM.id);
    const mold = Store.state.molds.find(function (x) { return String(x.molde) === String(selM.molde); });
    const shiftMin = Number(Store.state.config.shiftMinutes) || 570;
    const stopMin = Store.downtime(selM);
    const cycleStd = (sh && sh.targetCycleSec) || (mold && mold.ciclo) || 35;
    const cav = (sh && sh.cavities) || (mold && mold.cavidades) || 1;

    const ring = last ? (function () {
      const v = U.clamp(Number(last.oee) || 0, 0, 100);
      const col = v >= 85 ? C.green : v >= 70 ? C.amber : C.red;
      return Charts.donut([{ label: 'OEE', value: v, color: col }, { label: 'Perdas', value: 100 - v, color: '#243044' }], { size: 170, thickness: 20, center: U.fmt(v, 1) + '%', sub: 'OEE • ' + String(last.date || '').split('•')[0].trim().slice(0, 11), centerSize: 26 });
    })() : U.empty('gauge', 'Nenhum turno registrado', 'Calcule e salve o primeiro turno ao lado.');

    const factor = function (label, val, color, key) {
      const v = U.clamp(Number(val) || 0, 0, 100);
      return '<div class="mini-factor" style="--tone:' + color + '"><div class="mf-ico">' + U.icon(key) + '</div><div class="mf-main"><div class="mf-top"><span>' + label + '</span><b>' + U.fmt(v, 1) + '%</b></div><div class="prog sm"><i style="width:' + v.toFixed(1) + '%;background:' + color + '"></i></div></div></div>';
    };
    const rows = hist.map(function (h, i) {
      const v = Number(h.oee) || 0;
      return '<tr><td><div class="cell-main">' + U.esc(h.date || '—') + '</div><div class="cell-sub">' + U.esc(h.machine || '') + '</div></td>' +
        '<td class="num mono">' + U.fmt(h.disp, 1) + '%</td><td class="num mono">' + U.fmt(h.perf, 1) + '%</td><td class="num mono">' + U.fmt(h.qual, 1) + '%</td>' +
        '<td class="num"><span class="badge ' + (v >= 85 ? 'b-ok' : v >= 70 ? 'b-warn' : 'b-danger') + '">' + U.fmt(v, 1) + '%</span></td>' +
        '<td class="right"><button class="icon-btn sm danger" type="button" data-del-oee="' + i + '" title="Excluir registro OEE" aria-label="Excluir registro OEE">' + U.icon('trash') + '</button></td></tr>';
    }).join('');
    const machineOpts = Store.state.machines.map(function (m) { return '<option value="' + m.id + '"' + (m.id === selM.id ? ' selected' : '') + '>' + m.id + ' — ' + U.esc(m.shortName) + '</option>'; }).join('');

    return tabs('oee') +
      '<div class="page-head"><div><h1>OEE — Injeção Plástica (Integrado ao Vivo)</h1><p class="lead">Puxe produção, refugo e paradas direto de qualquer injetora, calcule D × P × Q considerando ciclo padrão e cavidades e veja o diagnóstico automático de perdas.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-qexport="oee">' + U.icon('download') + 'CSV</button></div></div>' +
      '<div class="grid g-3-2">' +
        '<div class="stack gap-16">' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('gauge') + 'Último turno salvo</h3><p class="card-sub">' + (last ? U.esc(last.date || '') + ' • ' + U.esc(last.machine || '') : 'Sem registros') + '</p></div></div>' +
            '<div class="card-b">' + (last ? '<div class="oee-big"><div class="oee-ring">' + ring + '</div><div class="oee-side">' + factor('Disponibilidade (D)', last.disp, C.green, 'clock') + factor('Performance (P)', last.perf, C.blue, 'zap') + factor('Qualidade (Q)', last.qual, C.amber, 'shield') + '</div></div>' : ring) + '</div></div>' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('history') + 'Histórico de OEE</h3></div></div><div class="card-b">' + (hist.length
            ? '<div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Turno / Máquina</th><th class="num">D</th><th class="num">P</th><th class="num">Q</th><th class="num">OEE</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
            : U.empty('gauge', 'Sem histórico', '')) + '</div></div>' +
        '</div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('plus') + 'Calculadora de OEE da Injetora</h3><p class="card-sub">Cálculo automático a partir dos dados reais do turno.</p></div><button class="btn btn-xs btn-primary" type="button" data-oee-pull>' + U.icon('refresh') + 'Puxar ao vivo</button></div><div class="card-b">' +
          '<div class="form-grid cols-2f">' +
            '<div class="field full"><label>Injetora</label><select class="select" id="oeeMachine">' + machineOpts + '</select></div>' +
            '<div class="field"><label>Turno planejado (min)</label><input class="input mono" id="oeeShift" type="number" value="' + shiftMin + '" /></div>' +
            '<div class="field"><label>Paradas + Setup (min)</label><input class="input mono" id="oeeStop" type="number" value="' + stopMin + '" /></div>' +
            '<div class="field"><label>Ciclo padrão (s)</label><input class="input mono" id="oeeCycle" type="number" step="0.1" value="' + cycleStd + '" /></div>' +
            '<div class="field"><label>Cavidades</label><input class="input mono" id="oeeCav" type="number" min="1" value="' + cav + '" /></div>' +
            '<div class="field"><label>Peças boas produzidas</label><input class="input mono" id="oeeGood" type="number" value="' + (Number(selM.prod) || 0) + '" /></div>' +
            '<div class="field"><label>Peças refugadas</label><input class="input mono" id="oeeScrap" type="number" value="' + (Number(selM.refugo) || 0) + '" /></div>' +
            '<div class="field full"><label>Identificação do turno</label><input class="input" id="oeeDate" placeholder="Ex.: Turno A • ' + U.isoBR(U.todayISO()) + '" /></div>' +
          '</div>' +
          '<div id="oeeLiveBox" class="mt-12"></div>' +
          '<button class="btn btn-primary w-100 mt-12" type="button" data-add-oee>' + U.icon('save') + 'Salvar OEE no Histórico</button>' +
        '</div></div>' +
      '</div>';
  }
  function calcOeeValues(root) {
    const g = function (s) { return U.num((root.querySelector(s) || {}).value); };
    const shift = Math.max(1, g('#oeeShift')), stop = Math.min(shift, Math.max(0, g('#oeeStop')));
    const runMin = Math.max(0, shift - stop);
    const cycle = Math.max(0.1, g('#oeeCycle')), cav = Math.max(1, g('#oeeCav'));
    const good = Math.max(0, g('#oeeGood')), scrap = Math.max(0, g('#oeeScrap')), total = good + scrap;
    const disp = (runMin / shift) * 100;
    const theoretical = runMin > 0 ? (runMin * 60 / cycle) * cav : 0;
    const perf = theoretical > 0 ? U.clamp((total / theoretical) * 100, 0, 100) : 0;
    const qual = total > 0 ? (good / total) * 100 : 100;
    const oee = (disp * perf * qual) / 10000;
    return { disp: disp, perf: perf, qual: qual, oee: oee, good: good, scrap: scrap, theoretical: theoretical, stop: stop };
  }
  function oeeMount(root) {
    function renderPreview() {
      const r = calcOeeValues(root);
      const worst = [
        { k: 'Disponibilidade', v: r.disp, tip: 'Paradas/setup (' + r.stop + ' min) estão reduzindo o tempo produtivo.' },
        { k: 'Performance', v: r.perf, tip: 'Ciclo real acima do padrão ou microparadas reduzindo peças/hora.' },
        { k: 'Qualidade', v: r.qual, tip: 'Refugo (' + r.scrap + ' pçs) impactando o rendimento líquido.' }
      ].sort(function (a, b) { return a.v - b.v; })[0];
      const box = root.querySelector('#oeeLiveBox');
      if (box) box.innerHTML =
        '<div class="stat-grid">' +
          stat('Disp. (D)', U.fmt(r.disp, 1) + '%') + stat('Perf. (P)', U.fmt(r.perf, 1) + '%') +
          stat('Qual. (Q)', U.fmt(r.qual, 1) + '%') + stat('OEE Final', '<span style="color:' + (r.oee >= 85 ? 'var(--ok)' : r.oee >= 70 ? 'var(--warn)' : 'var(--danger)') + '">' + U.fmt(r.oee, 1) + '%</span>') +
        '</div>' +
        '<div class="alert info mt-8 small">' + U.icon('lightbulb') + '<div><strong>Diagnóstico automático:</strong> maior perda em <strong>' + worst.k + ' (' + U.fmt(worst.v, 1) + '%)</strong> — ' + worst.tip + '</div></div>';
    }
    function pullFromMachine() {
      const m = Store.machine(root.querySelector('#oeeMachine').value); if (!m) return;
      const sh = Store.sheetByMachine(m.id);
      const mold = Store.state.molds.find(function (x) { return String(x.molde) === String(m.molde); });
      root.querySelector('#oeeStop').value = Store.downtime(m);
      root.querySelector('#oeeGood').value = Number(m.prod) || 0;
      root.querySelector('#oeeScrap').value = Number(m.refugo) || 0;
      root.querySelector('#oeeCycle').value = (sh && sh.targetCycleSec) || (mold && mold.ciclo) || 35;
      root.querySelector('#oeeCav').value = (sh && sh.cavities) || (mold && mold.cavidades) || 1;
      renderPreview();
      U.toast('Dados ao vivo de ' + m.id + ' carregados no OEE!', 'ok');
    }
    root.addEventListener('input', function (e) { if (e.target.id && e.target.id.indexOf('oee') === 0) renderPreview(); });
    root.querySelector('#oeeMachine').addEventListener('change', pullFromMachine);
    renderPreview();
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-oee-pull]')) { pullFromMachine(); return; }
      if (e.target.closest('[data-add-oee]')) {
        const m = Store.machine(root.querySelector('#oeeMachine').value) || Store.state.machines[0];
        const r = calcOeeValues(root);
        const label = (root.querySelector('#oeeDate').value || '').trim() || ('Turno • ' + U.isoBR(U.todayISO()));
        q().oeeHistory.unshift({ id: U.uid('oee'), date: label, machine: m.id + ' • ' + m.shortName, part: m.peca || '', disp: r.disp, perf: r.perf, qual: r.qual, oee: r.oee, good: r.good, scrap: r.scrap });
        saveQ(true); U.toast('Turno salvo • OEE ' + U.fmt(r.oee, 1) + '%.', 'ok'); return;
      }
      const del = e.target.closest('[data-del-oee]');
      if (del) { q().oeeHistory.splice(Number(del.getAttribute('data-del-oee')), 1); saveQ(true); U.toast('Turno removido.', 'ok'); }
    });
  }

  /* ---------- ISHIKAWA 6Ms (COM ENVIO PARA 5 PORQUÊS) ---------- */
  function ishHTML() {
    const Q = q(), ish = Q.ishikawa, saved = Q.ishikawaSaved || [];
    D.sixMs.forEach(function (m) { if (!Array.isArray(ish.causes[m.key])) ish.causes[m.key] = []; });
    const cols = D.sixMs.map(function (m) {
      const color = M_COLORS[m.key] || C.blue, list = ish.causes[m.key] || [];
      return '<div class="iso-col" style="--tone:' + color + '"><div class="iso-col-head">' + U.icon(M_ICONS[m.key] || 'info') + '<b>' + U.esc(m.label) + '</b><span>' + list.length + '</span></div>' +
        (list.length ? list.map(function (c, i) {
          return '<div class="iso-cause' + (c.priority ? ' prio' : '') + '"><button class="star-btn" type="button" data-prio-cause="' + m.key + '|' + i + '">' + (c.priority ? '★' : '☆') + '</button><span class="cause-txt" contenteditable="true" data-cause-text="' + m.key + '|' + i + '">' + U.esc(c.text) + '</span><button class="x-btn" type="button" data-del-cause="' + m.key + '|' + i + '">' + U.icon('x', 'sm') + '</button></div>';
        }).join('') : '<div class="small faint">Nenhuma causa neste M.</div>') +
        '<div class="iso-add"><input class="input grow" type="text" placeholder="Adicionar causa…" data-add-input="' + m.key + '" /><button class="icon-btn sm" type="button" data-add-cause="' + m.key + '" title="Adicionar causa" aria-label="Adicionar causa em ' + U.esc(m.label || m.key) + '">' + U.icon('plus') + '</button></div></div>';
    }).join('');
    const tplOpts = Object.keys(D.ishikawaTemplates || {}).map(function (k) { return '<option value="' + k + '">' + U.esc(k === 'vazio' ? 'Modelo vazio' : 'Modelo: ' + k.replace(/_/g, ' ')) + '</option>'; }).join('');
    return tabs('ishikawa') +
      '<div class="page-head"><div><h1>Ishikawa — Causa e Efeito (6Ms)</h1><p class="lead">Marque causas raiz com ★ e envie direto para os 5 Porquês &amp; 5W2H.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-send-whys>' + U.icon('arrow-right') + 'Enviar p/ 5 Porquês</button><button class="btn" type="button" data-print-ish>' + U.icon('printer') + 'Imprimir</button><button class="btn btn-primary" type="button" data-save-ish>' + U.icon('save') + 'Salvar análise</button></div></div>' +
      '<div class="card card-pad mb-16"><div class="form-grid cols-3"><div class="field" style="grid-column:span 2"><label>Efeito / Problema</label><input class="input" id="ishEffect" value="' + U.esc(ish.effect || '') + '" /></div>' +
      '<div class="field"><label>Modelo pronto</label><div class="row gap-6"><select class="select grow" id="ishTemplate">' + tplOpts + '</select><button class="btn btn-sm" type="button" data-tpl-load>Aplicar</button></div></div></div></div>' +
      '<div class="fishbone-box mb-16" id="fishBox">' + Charts.fishbone(ish.effect, ish.causes, D.sixMs) + '</div>' +
      '<div class="ishikawa-cols mb-16">' + cols + '</div>' +
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('book') + 'Análises salvas (' + saved.length + ')</h3></div></div><div class="card-b"><div class="list">' +
      (saved.length ? saved.map(function (s) {
        return '<div class="list-row"><div class="list-main"><div class="list-title">' + U.esc(s.effect) + '</div><div class="list-sub">' + U.esc(s.date) + '</div></div><button class="btn btn-sm" type="button" data-load-ish="' + U.esc(s.id) + '">Carregar</button><button class="icon-btn sm danger" type="button" data-del-ish="' + U.esc(s.id) + '" title="Excluir análise Ishikawa" aria-label="Excluir análise Ishikawa">' + U.icon('trash') + '</button></div>';
      }).join('') : U.empty('book', 'Sem análises salvas', '')) + '</div></div></div>';
  }
  function ishMount(root) {
    const redraw = function () { const b = root.querySelector('#fishBox'); if (b) b.innerHTML = Charts.fishbone(q().ishikawa.effect, q().ishikawa.causes, D.sixMs); };
    root.addEventListener('change', function (e) { if (e.target.id === 'ishEffect') { q().ishikawa.effect = e.target.value.trim(); saveQ(false); redraw(); } });
    root.addEventListener('focusout', function (e) {
      const t = e.target.closest('[data-cause-text]'); if (!t) return;
      const p = t.getAttribute('data-cause-text').split('|'), arr = q().ishikawa.causes[p[0]] || [];
      if (arr[Number(p[1])]) { arr[Number(p[1])].text = t.textContent.trim(); saveQ(false); redraw(); }
    });
    root.addEventListener('click', function (e) {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-add-cause')) {
        const key = b.getAttribute('data-add-cause'), inp = b.parentNode.querySelector('[data-add-input]');
        const txt = inp ? inp.value.trim() : ''; if (!txt) return;
        (q().ishikawa.causes[key] = q().ishikawa.causes[key] || []).push({ text: txt, priority: false }); saveQ(true); return;
      }
      if (b.hasAttribute('data-prio-cause')) { const p = b.getAttribute('data-prio-cause').split('|'); const c = (q().ishikawa.causes[p[0]] || [])[Number(p[1])]; if (c) { c.priority = !c.priority; saveQ(true); } return; }
      if (b.hasAttribute('data-del-cause')) { const p = b.getAttribute('data-del-cause').split('|'); (q().ishikawa.causes[p[0]] || []).splice(Number(p[1]), 1); saveQ(true); return; }
      if (b.hasAttribute('data-tpl-load')) { const tpl = (D.ishikawaTemplates || {})[root.querySelector('#ishTemplate').value]; if (tpl) { q().ishikawa = U.clone(tpl); saveQ(true); U.toast('Modelo aplicado.', 'ok'); } return; }
      if (b.hasAttribute('data-save-ish')) {
        const Q = q(); Q.ishikawaSaved = Q.ishikawaSaved || [];
        Q.ishikawaSaved.unshift({ id: U.uid('ish'), date: U.isoBR(U.todayISO()) + ' ' + U.nowHM(), effect: Q.ishikawa.effect, causes: U.clone(Q.ishikawa.causes) });
        saveQ(true); U.toast('Ishikawa salvo!', 'ok'); return;
      }
      if (b.hasAttribute('data-send-whys')) {
        const ish = q().ishikawa;
        const prios = [];
        Object.keys(ish.causes || {}).forEach(function (k) { (ish.causes[k] || []).forEach(function (c) { if (c.priority) prios.push(c.text); }); });
        q().fiveWhys.problem = ish.effect || '';
        if (prios.length) q().fiveWhys.whys[0] = prios[0];
        saveQ(true); U.toast('Problema e causa ★ enviados para os 5 Porquês!', 'ok'); App.go('#/qualidade/whys'); return;
      }
      if (b.hasAttribute('data-load-ish')) { const s = (q().ishikawaSaved || []).find(function (x) { return x.id === b.getAttribute('data-load-ish'); }); if (s) { q().ishikawa = { effect: s.effect, causes: U.clone(s.causes) }; saveQ(true); } return; }
      if (b.hasAttribute('data-del-ish')) { q().ishikawaSaved = (q().ishikawaSaved || []).filter(function (x) { return x.id !== b.getAttribute('data-del-ish'); }); saveQ(true); return; }
      if (b.hasAttribute('data-print-ish')) {
        let svg = Charts.fishbone(q().ishikawa.effect, q().ishikawa.causes, D.sixMs).replace(/var\(--text\)/g, '#0f172a').replace(/var\(--muted\)/g, '#475569').replace(/var\(--line-2\)/g, '#94a3b8');
        U.printHTML('Ishikawa 6Ms', '<div style="padding:20px;font-family:Inter,Arial,sans-serif"><h2>Diagrama de Ishikawa — ' + U.esc(q().ishikawa.effect) + '</h2>' + svg + '</div>');
      }
    });
  }

  /* ---------- PARETO 80/20 (COM PUXAR DE RNCS) ---------- */
  function paretoSorted() {
    return ((q().pareto || {}).items || []).map(function (it, i) { return { i: i, name: it.name || 'Item', qty: Math.max(0, U.num(it.qty)) }; }).sort(function (a, b) { return b.qty - a.qty; });
  }
  function paretoInsight(items) {
    const total = items.reduce(function (a, x) { return a + x.qty; }, 0);
    if (!total) return '<div class="pareto-insight">' + U.icon('info') + '<span>Informe quantidades para calcular 80/20.</span></div>';
    let acc = 0, count = 0;
    for (let i = 0; i < items.length; i++) { acc += items[i].qty; count++; if (acc / total >= 0.8) break; }
    return '<div class="pareto-insight">' + U.icon('target') + '<div><strong>' + count + ' de ' + items.length + ' itens respondem por ' + U.fmt(acc / total * 100, 1) + '% do total (' + U.fmt(total, 0) + ').</strong><div class="small muted">Poucos vitais: ' + U.esc(items.slice(0, count).map(function (x) { return x.name; }).join(', ')) + '</div></div></div>';
  }
  function paretoHTML() {
    const p = q().pareto || { title: '', items: [] }, sorted = paretoSorted();
    const rows = (p.items || []).map(function (it, i) {
      return '<tr><td><input class="input" data-par-name="' + i + '" value="' + U.esc(it.name) + '" /></td><td style="width:120px"><input class="input mono" type="number" min="0" data-par-qty="' + i + '" value="' + U.esc(it.qty) + '" /></td><td class="right"><button class="icon-btn sm danger" type="button" data-del-pareto="' + i + '" title="Remover item do Pareto" aria-label="Remover item do Pareto">' + U.icon('trash') + '</button></td></tr>';
    }).join('');
    return tabs('pareto') +
      '<div class="page-head"><div><h1>Pareto — Priorização 80/20</h1><p class="lead">Concentre os esforços nos defeitos vitais. Puxe dados de RNCs ou da Folha de Refugo.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-pull-rncs-pareto>' + U.icon('alert') + 'Puxar de RNCs</button><button class="btn" type="button" data-qexport="pareto">' + U.icon('download') + 'CSV</button></div></div>' +
      '<div class="grid g-3-2">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('bar-chart') + 'Gráfico de Pareto</h3></div></div><div class="card-b"><div id="paretoChart">' + Charts.pareto(sorted.map(function (x) { return { label: x.name, value: x.qty }; })) + '</div><div class="mt-12" id="paretoInsight">' + paretoInsight(sorted) + '</div></div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('edit') + 'Itens</h3></div><div class="row gap-6"><button class="btn btn-xs" type="button" data-preset="defeitos">Defeitos</button><button class="btn btn-xs" type="button" data-preset="paradas">Paradas</button></div></div><div class="card-b">' +
          '<div class="field mb-12"><label>Título</label><input class="input" id="parTitle" value="' + U.esc(p.title || '') + '" /></div>' +
          '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Item</th><th>Qtd</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '<button class="btn w-100 mt-12" type="button" data-add-pareto>' + U.icon('plus') + 'Adicionar item</button></div></div>' +
      '</div>';
  }
  function paretoMount(root) {
    const redraw = function () {
      const sorted = paretoSorted();
      const c = root.querySelector('#paretoChart'); if (c) c.innerHTML = Charts.pareto(sorted.map(function (x) { return { label: x.name, value: x.qty }; }));
      const i = root.querySelector('#paretoInsight'); if (i) i.innerHTML = paretoInsight(sorted);
    };
    root.addEventListener('change', function (e) {
      const t = e.target, Q = q();
      if (t.id === 'parTitle') { Q.pareto.title = t.value; saveQ(false); return; }
      const n = t.getAttribute('data-par-name'), qt = t.getAttribute('data-par-qty');
      if (n !== null) { Q.pareto.items[Number(n)].name = t.value; saveQ(false); redraw(); }
      if (qt !== null) { Q.pareto.items[Number(qt)].qty = Math.max(0, U.num(t.value)); saveQ(false); redraw(); }
    });
    root.addEventListener('click', function (e) {
      const b = e.target.closest('button'); if (!b) return;
      const Q = q();
      if (b.hasAttribute('data-pull-rncs-pareto')) {
        const agg = {};
        Store.state.rncs.forEach(function (r) { const k = r.tipo || 'Não conformidade'; agg[k] = (agg[k] || 0) + (Number(r.qtd) || 1); });
        const items = Object.keys(agg).map(function (k) { return { name: k, qty: agg[k] }; });
        if (!items.length) { U.toast('Sem RNCs registradas.', 'warn'); return; }
        Q.pareto = { title: 'Pareto de RNCs Plasmoto', items: items }; saveQ(true); U.toast('Pareto alimentado com as RNCs!', 'ok'); return;
      }
      if (b.hasAttribute('data-preset')) { const pre = (D.paretoPresets || {})[b.getAttribute('data-preset')]; if (pre) { Q.pareto = U.clone(pre); saveQ(true); } return; }
      if (b.hasAttribute('data-add-pareto')) { Q.pareto.items.push({ name: 'Novo defeito', qty: 0 }); saveQ(true); return; }
      if (b.hasAttribute('data-del-pareto')) { Q.pareto.items.splice(Number(b.getAttribute('data-del-pareto')), 1); saveQ(true); }
    });
  }

  /* ---------- 5 PORQUÊS & PLANO DE AÇÃO 5W2H ---------- */
  function whysHTML() {
    const Q = q(), w = Q.fiveWhys || { problem: '', whys: ['', '', '', '', ''], rootCause: '' };
    while ((w.whys || []).length < 5) w.whys.push('');
    const acts = Q.actions5w2h || [];
    const filtered = acts.filter(function (a) { return actionFilter === 'all' || a.status === actionFilter; });
    const rncOpts = '<option value="">Puxar problema de RNC aberta…</option>' + Store.state.rncs.filter(function (r) { return r.status !== 'Encerrada'; }).map(function (r) {
      return '<option value="' + U.esc(r.id) + '">' + U.esc(r.id + ' • ' + r.maquinaId + ' — ' + (r.tipo || r.descricao || '').slice(0, 48)) + '</option>';
    }).join('');
    const stTone = { 'Pendente': 'b-danger', 'Em andamento': 'b-warn', 'Concluído': 'b-ok' };

    return tabs('whys') +
      '<div class="page-head"><div><h1>5 Porquês &amp; Plano de Ação 5W2H</h1><p class="lead">Investigue a causa raiz e transforme imediatamente em plano de ação 5W2H rastreável.</p></div>' +
      '<div class="page-actions"><select class="select" id="whyPullRnc" style="width:auto">' + rncOpts + '</select><button class="btn" type="button" data-qexport="5w2h">' + U.icon('download') + 'Exportar 5W2H CSV</button></div></div>' +
      '<div class="grid g-3-2 mb-16">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('search') + 'Análise 5 Porquês</h3></div></div><div class="card-b">' +
          '<div class="field mb-12"><label>Problema observado</label><textarea class="textarea" id="whProblem" rows="2">' + U.esc(w.problem || '') + '</textarea></div>' +
          '<div class="why-list">' + w.whys.slice(0, 5).map(function (txt, i) {
            return '<div class="why-item' + (i === 4 ? ' root' : '') + '"><div class="why-n">' + (i + 1) + '</div><div class="field"><textarea class="textarea" data-why="' + i + '" rows="1" placeholder="Por quê?">' + U.esc(txt || '') + '</textarea></div></div>';
          }).join('') + '</div>' +
          '<div class="field mt-12"><label>Causa Raiz Identificada</label><textarea class="textarea" id="whRoot" rows="2">' + U.esc(w.rootCause || '') + '</textarea></div>' +
        '</div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('plus') + 'Nova Ação 5W2H</h3><p class="card-sub">Vincule à causa raiz identificada ao lado.</p></div></div><div class="card-b">' +
          '<form id="form5w2h" class="form-grid cols-2f">' +
            '<div class="field full"><label>O quê? (What) *</label><input class="input" id="aWhat" placeholder="Ação corretiva ou preventiva" /></div>' +
            '<div class="field full"><label>Por quê? (Why)</label><input class="input" id="aWhy" placeholder="Motivo / objetivo da ação" /></div>' +
            '<div class="field"><label>Onde? (Where)</label><input class="input" id="aWhere" placeholder="Ex.: M04 / Ferramentaria" /></div>' +
            '<div class="field"><label>Quem? (Who)</label><input class="input" id="aWho" placeholder="Responsável" /></div>' +
            '<div class="field"><label>Quando? (When)</label><input class="input" id="aWhen" type="date" value="' + U.addDaysISO(7) + '" /></div>' +
            '<div class="field"><label>Quanto? (How Much)</label><input class="input" id="aHowMuch" placeholder="Sem custo / R$ ..." /></div>' +
            '<div class="field full"><label>Como? (How)</label><input class="input" id="aHow" placeholder="Como será executada" /></div>' +
            '<div class="field full"><button class="btn btn-primary w-100" type="submit">' + U.icon('plus') + 'Adicionar ao Plano 5W2H</button></div>' +
          '</form>' +
        '</div></div>' +
      '</div>' +
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('clipboard') + 'Plano de Ação 5W2H (' + filtered.length + ')</h3></div>' +
        '<div class="chips">' + ['all', 'Pendente', 'Em andamento', 'Concluído'].map(function (st) {
          return '<button type="button" class="chip' + (actionFilter === st ? ' active' : '') + '" data-act-flt="' + st + '">' + (st === 'all' ? 'Todos' : st) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="card-b">' + (filtered.length
          ? '<div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>O quê / Como</th><th>Onde / Quem</th><th>Prazo</th><th>Custo</th><th>Status</th><th></th></tr></thead><tbody>' +
            filtered.map(function (a) {
              return '<tr><td><div class="cell-main">' + U.esc(a.what) + '</div><div class="cell-sub">' + U.esc(a.how || a.why || '') + '</div></td>' +
                '<td><div class="cell-main">' + U.esc(a.who || '—') + '</div><div class="cell-sub">' + U.esc(a.where || '—') + '</div></td>' +
                '<td class="mono">' + U.esc(U.isoBR(a.when)) + '</td><td class="small muted">' + U.esc(a.howMuch || '—') + '</td>' +
                '<td><select class="select sm" data-act-st="' + U.esc(a.id) + '">' + ['Pendente', 'Em andamento', 'Concluído'].map(function (s) { return '<option' + (a.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
                '<td class="right"><button class="icon-btn sm danger" type="button" data-del-act="' + U.esc(a.id) + '" title="Excluir ação 5W2H" aria-label="Excluir ação 5W2H">' + U.icon('trash') + '</button></td></tr>';
            }).join('') + '</tbody></table></div>'
          : U.empty('clipboard', 'Sem ações para este filtro', 'Adicione ações corretivas no formulário acima.')) + '</div></div>';
  }
  function whysMount(root) {
    root.addEventListener('change', function (e) {
      const t = e.target, w = q().fiveWhys;
      if (t.id === 'whProblem') { w.problem = t.value; saveQ(false); return; }
      if (t.id === 'whRoot') { w.rootCause = t.value; saveQ(false); return; }
      if (t.id === 'whyPullRnc' && t.value) {
        const r = Store.state.rncs.find(function (x) { return x.id === t.value; });
        if (r) { w.problem = r.id + ' (' + r.maquinaId + '): ' + (r.descricao || r.tipo || ''); saveQ(true); U.toast('Problema importado da ' + r.id, 'ok'); }
        return;
      }
      const i = t.getAttribute('data-why'); if (i !== null) { w.whys[Number(i)] = t.value; saveQ(false); return; }
      const aid = t.getAttribute('data-act-st');
      if (aid) { const a = (q().actions5w2h || []).find(function (x) { return x.id === aid; }); if (a) { a.status = t.value; saveQ(true); } }
    });
    const form = root.querySelector('#form5w2h');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      const what = root.querySelector('#aWhat').value.trim(); if (!what) { U.toast('Descreva o campo "O quê?".', 'warn'); return; }
      q().actions5w2h = q().actions5w2h || [];
      q().actions5w2h.unshift({
        id: U.uid('act'), what: what, why: root.querySelector('#aWhy').value.trim(), where: root.querySelector('#aWhere').value.trim(),
        who: root.querySelector('#aWho').value.trim(), when: root.querySelector('#aWhen').value,
        how: root.querySelector('#aHow').value.trim(), howMuch: root.querySelector('#aHowMuch').value.trim() || 'Sem custo', status: 'Pendente'
      });
      saveQ(true); U.toast('Ação 5W2H adicionada!', 'ok');
    });
    root.addEventListener('click', function (e) {
      const flt = e.target.closest('[data-act-flt]'); if (flt) { actionFilter = flt.getAttribute('data-act-flt'); App.refresh(); return; }
      const del = e.target.closest('[data-del-act]'); if (del) { q().actions5w2h = (q().actions5w2h || []).filter(function (x) { return x.id !== del.getAttribute('data-del-act'); }); saveQ(true); }
    });
  }

  /* ---------- CEP + NBR 5426 + FOLHA DE VERIFICAÇÃO DE REFUGO ---------- */
  function nbrCalc(lot, aql) {
    const table = D.nbr5426 || [], row = table.find(function (r) { return lot <= Number(r.max); }) || table[table.length - 1];
    if (!row) return null;
    const ac = Number((row.aql || {})[aql] || 0);
    return { row: row, ac: ac, re: ac + 1 };
  }
  function cepMetrics(cep) {
    const vals = parseVals(cep.values), n = vals.length;
    if (!n) return { vals: vals, n: 0 };
    const mean = vals.reduce(function (a, b) { return a + b; }, 0) / n;
    const sigma = n > 1 ? Math.sqrt(vals.reduce(function (a, b) { return a + Math.pow(b - mean, 2); }, 0) / (n - 1)) : 0;
    const lsl = cep.lsl === null || cep.lsl === '' ? null : Number(cep.lsl);
    const usl = cep.usl === null || cep.usl === '' ? null : Number(cep.usl);
    const hasSpec = lsl !== null && isFinite(lsl) && usl !== null && isFinite(usl);
    const cp = hasSpec && sigma > 0 ? (usl - lsl) / (6 * sigma) : null;
    const cpk = hasSpec && sigma > 0 ? Math.min(usl - mean, mean - lsl) / (3 * sigma) : null;
    return { vals: vals, n: n, mean: mean, sigma: sigma, lsl: lsl, usl: usl, hasSpec: hasSpec, cp: cp, cpk: cpk };
  }
  function cepHTML() {
    const Q = q(), cep = Q.cep || { name: '', lsl: null, usl: null, values: '' }, m = cepMetrics(cep), tally = Q.tally || [];
    const rNbr = nbrCalc(nbr.lot, nbr.aql);
    const totalTally = tally.reduce(function (a, x) { return a + (Number(x.count) || 0); }, 0);
    return tabs('cep') +
      '<div class="page-head"><div><h1>CEP (Cp/Cpk), NBR 5426 &amp; Folha de Verificação</h1><p class="lead">Estabilidade dimensional/peso, plano de amostragem NBR 5426 e contador tátil de refugo integrado ao Pareto.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-qexport="cep">' + U.icon('download') + 'Exportar CEP CSV</button></div></div>' +
      '<div class="grid g-3-2 mb-16">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('activity') + 'Carta de Controle</h3></div></div><div class="card-b"><div class="cep-chart mb-12" id="cepChartBox">' + Charts.control(m.vals, { lsl: m.lsl, usl: m.usl }) + '</div>' +
          '<div class="stat-grid">' + stat('n', m.n) + stat('Média', m.n ? U.fmt(m.mean, 2) : '—') + stat('σ', m.n ? U.fmt(m.sigma, 3) : '—') + stat('Cp', m.cp ? U.fmt(m.cp, 2) : '—') + stat('Cpk', m.cpk ? U.fmt(m.cpk, 2) : '—') + '</div></div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('edit') + 'Amostras &amp; Limites</h3></div></div><div class="card-b">' +
          '<div class="field mb-8"><label>Característica</label><input class="input" id="cepName" value="' + U.esc(cep.name || '') + '" /></div>' +
          '<div class="form-grid cols-2f mb-8"><div class="field"><label>LIE</label><input class="input mono" id="cepLsl" type="number" step="any" value="' + U.esc(cep.lsl === null ? '' : cep.lsl) + '" /></div><div class="field"><label>LSE</label><input class="input mono" id="cepUsl" type="number" step="any" value="' + U.esc(cep.usl === null ? '' : cep.usl) + '" /></div></div>' +
          '<div class="field"><label>Valores medidos</label><textarea class="textarea mono" id="cepValues" rows="4">' + U.esc(cep.values || '') + '</textarea></div>' +
        '</div></div>' +
      '</div>' +
      '<div class="card mb-16"><div class="card-h"><div><h3 class="card-title">' + U.icon('check-circle') + 'Folha de Verificação — Contador Rápido de Refugo no Turno</h3><p class="card-sub">Total contado: <strong>' + totalTally + '</strong> peças. Clique +1 durante a inspeção e envie direto para o Pareto.</p></div>' +
        '<div class="row gap-6"><button class="btn btn-sm" type="button" data-tally-reset>Zerar</button><button class="btn btn-sm btn-primary" type="button" data-tally-to-pareto>' + U.icon('bar-chart') + 'Enviar para o Pareto</button></div></div>' +
        '<div class="card-b"><div class="tally-grid">' + tally.map(function (t, i) {
          return '<div class="tally-card"><strong class="small">' + U.esc(t.name) + '</strong><div class="row between"><span class="tally-count">' + (Number(t.count) || 0) + '</span><div class="row gap-6"><button class="btn btn-sm" type="button" data-tally-dec="' + i + '">-1</button><button class="btn btn-sm btn-primary" type="button" data-tally-inc="' + i + '">+1</button></div></div></div>';
        }).join('') + '</div></div></div>' +
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('clipboard') + 'Plano de Amostragem NBR 5426 (Nível II)</h3></div></div><div class="card-b">' +
        '<div class="form-grid cols-2f mb-12"><div class="field"><label>Tamanho do lote</label><input class="input mono" id="nbrLot" type="number" value="' + nbr.lot + '" /></div><div class="field"><label>NQA / AQL</label><select class="select" id="nbrAql">' + ['1.0', '1.5', '2.5', '4.0'].map(function (a) { return '<option value="' + a + '"' + (nbr.aql === a ? ' selected' : '') + '>AQL ' + a + '%</option>'; }).join('') + '</select></div></div>' +
        (rNbr ? '<div class="stat-grid">' + stat('Código', rNbr.row.code) + stat('Amostra (n)', rNbr.row.n + ' pçs') + stat('Aceitar até (Ac)', rNbr.ac) + stat('Rejeitar a partir (Re)', rNbr.re) + '</div>' : '') +
      '</div></div>';
  }
  function cepMount(root) {
    root.addEventListener('change', function (e) {
      const t = e.target, cep = q().cep;
      if (t.id === 'cepName') { cep.name = t.value; saveQ(false); }
      else if (t.id === 'cepLsl') { cep.lsl = t.value === '' ? null : U.num(t.value); saveQ(true); }
      else if (t.id === 'cepUsl') { cep.usl = t.value === '' ? null : U.num(t.value); saveQ(true); }
      else if (t.id === 'cepValues') { cep.values = t.value; saveQ(true); }
      else if (t.id === 'nbrLot') { nbr.lot = Math.max(1, U.num(t.value)); App.refresh(); }
      else if (t.id === 'nbrAql') { nbr.aql = t.value; App.refresh(); }
    });
    root.addEventListener('click', function (e) {
      const inc = e.target.closest('[data-tally-inc]'); if (inc) { q().tally[Number(inc.getAttribute('data-tally-inc'))].count++; saveQ(true); return; }
      const dec = e.target.closest('[data-tally-dec]'); if (dec) { const it = q().tally[Number(dec.getAttribute('data-tally-dec'))]; it.count = Math.max(0, (it.count || 0) - 1); saveQ(true); return; }
      if (e.target.closest('[data-tally-reset]')) { q().tally.forEach(function (t) { t.count = 0; }); saveQ(true); U.toast('Folha zerada.', 'ok'); return; }
      if (e.target.closest('[data-tally-to-pareto]')) {
        const items = q().tally.filter(function (t) { return t.count > 0; }).map(function (t) { return { name: t.name, qty: t.count }; });
        if (!items.length) { U.toast('Conte ao menos 1 peça antes de enviar ao Pareto.', 'warn'); return; }
        q().pareto = { title: 'Folha de Verificação — ' + U.isoBR(U.todayISO()), items: items };
        saveQ(true); U.toast('Contagem enviada para o Pareto!', 'ok'); App.go('#/qualidade/pareto');
      }
    });
  }

  /* ---------- FMEA & GUT & CALCULADORAS ---------- */
  function fmNpr(f) { return (U.clamp(U.num(f.s), 1, 10) || 1) * (U.clamp(U.num(f.o), 1, 10) || 1) * (U.clamp(U.num(f.d), 1, 10) || 1); }
  function fmeaHTML() {
    const rows = q().fmea || [];
    return tabs('fmea') +
      '<div class="page-head"><div><h1>FMEA — Modos de Falha e Efeitos</h1></div><div class="page-actions"><button class="btn" type="button" data-qexport="fmea">' + U.icon('download') + 'CSV</button><button class="btn" type="button" data-sort-fmea>Ordenar NPR</button><button class="btn btn-primary" type="button" data-add-fmea>' + U.icon('plus') + 'Nova linha</button></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Etapa</th><th>Modo</th><th>Efeito</th><th>Causa</th><th>Controle</th><th>Ação</th><th>S</th><th>O</th><th>D</th><th>NPR</th><th></th></tr></thead><tbody>' +
      rows.map(function (f, i) {
        const npr = fmNpr(f);
        const inp = function (k) { return '<input class="input sm" data-fm="' + i + '" data-fm-field="' + k + '" value="' + U.esc(f[k] || '') + '" />'; };
        const num = function (k) { return '<input class="input sm mono" style="width:46px;text-align:center" type="number" min="1" max="10" data-fm="' + i + '" data-fm-field="' + k + '" value="' + (f[k] || 5) + '" />'; };
        return '<tr><td>' + inp('step') + '</td><td>' + inp('mode') + '</td><td>' + inp('effect') + '</td><td>' + inp('cause') + '</td><td>' + inp('control') + '</td><td>' + inp('action') + '</td><td>' + num('s') + '</td><td>' + num('o') + '</td><td>' + num('d') + '</td><td><span class="badge ' + (npr >= 200 ? 'b-danger' : npr >= 100 ? 'b-warn' : 'b-ok') + '">' + npr + '</span></td><td><button class="icon-btn sm danger" type="button" data-del-fmea="' + i + '" title="Excluir linha FMEA" aria-label="Excluir linha FMEA">' + U.icon('trash') + '</button></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';
  }
  function fmeaMount(root) {
    root.addEventListener('change', function (e) {
      const i = e.target.getAttribute('data-fm'); if (i === null) return;
      const f = q().fmea[Number(i)], k = e.target.getAttribute('data-fm-field');
      f[k] = (k === 's' || k === 'o' || k === 'd') ? U.clamp(Math.round(U.num(e.target.value)) || 1, 1, 10) : e.target.value;
      saveQ(true);
    });
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-add-fmea]')) { q().fmea.push({ id: U.uid('fmea'), step: '', mode: '', effect: '', cause: '', control: '', action: '', s: 5, o: 5, d: 5 }); saveQ(true); return; }
      if (e.target.closest('[data-sort-fmea]')) { q().fmea.sort(function (a, b) { return fmNpr(b) - fmNpr(a); }); saveQ(true); return; }
      const d = e.target.closest('[data-del-fmea]'); if (d) { q().fmea.splice(Number(d.getAttribute('data-del-fmea')), 1); saveQ(true); }
    });
  }

  function gutScore(x) { return (U.clamp(U.num(x.g), 1, 5) || 1) * (U.clamp(U.num(x.u), 1, 5) || 1) * (U.clamp(U.num(x.t), 1, 5) || 1); }
  function gutHTML() {
    const rows = (q().gut || []).slice().sort(function (a, b) { return gutScore(b) - gutScore(a); });
    return tabs('gut') +
      '<div class="page-head"><div><h1>Matriz GUT — Priorização</h1></div><div class="page-actions"><button class="btn" type="button" data-qexport="gut">' + U.icon('download') + 'CSV</button><button class="btn btn-primary" type="button" data-add-gut>' + U.icon('plus') + 'Adicionar problema</button></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>#</th><th>Problema</th><th>G</th><th>U</th><th>T</th><th>GUT</th><th></th></tr></thead><tbody>' +
      rows.map(function (x, i) {
        const sc = gutScore(x);
        const num = function (k) { return '<input class="input sm mono" style="width:52px;text-align:center" type="number" min="1" max="5" data-gut="' + U.esc(x.id) + '" data-gut-field="' + k + '" value="' + x[k] + '" />'; };
        return '<tr><td class="mono">' + (i + 1) + 'º</td><td><input class="input sm" data-gut="' + U.esc(x.id) + '" data-gut-field="problem" value="' + U.esc(x.problem) + '" /></td><td>' + num('g') + '</td><td>' + num('u') + '</td><td>' + num('t') + '</td><td><span class="badge ' + (sc >= 80 ? 'b-danger' : sc >= 40 ? 'b-warn' : 'b-ok') + '">' + sc + '</span></td><td><button class="icon-btn sm danger" type="button" data-del-gut="' + U.esc(x.id) + '" title="Excluir item GUT" aria-label="Excluir item GUT">' + U.icon('trash') + '</button></td></tr>';
      }).join('') + '</tbody></table></div></div></div>';
  }
  function gutMount(root) {
    root.addEventListener('change', function (e) {
      const id = e.target.getAttribute('data-gut'); if (!id) return;
      const x = (q().gut || []).find(function (g) { return g.id === id; }); if (!x) return;
      const k = e.target.getAttribute('data-gut-field');
      x[k] = (k === 'g' || k === 'u' || k === 't') ? U.clamp(Math.round(U.num(e.target.value)) || 1, 1, 5) : e.target.value;
      saveQ(true);
    });
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-add-gut]')) { q().gut.push({ id: U.uid('gut'), problem: 'Novo problema', g: 3, u: 3, t: 3 }); saveQ(true); return; }
      const d = e.target.closest('[data-del-gut]'); if (d) { q().gut = q().gut.filter(function (x) { return x.id !== d.getAttribute('data-del-gut'); }); saveQ(true); }
    });
  }

  function calcHTML() {
    return tabs('calc') +
      '<div class="page-head"><div><h1>Calculadoras de Processo</h1><p class="lead">Custo de refugo, capacidade produtiva, consumo de resina/moído e taxa de refugo.</p></div></div>' +
      '<div class="calc-grid">' +
        '<div class="card card-pad calc-card"><h3>Custo do Refugo (Matéria-Prima)</h3><div class="form-grid cols-3"><div class="field"><label>Peso (g)</label><input class="input mono" id="cPeso" type="number" value="110" /></div><div class="field"><label>Refugo (pçs)</label><input class="input mono" id="cQtd" type="number" value="87" /></div><div class="field"><label>Preço MP (R$/kg)</label><input class="input mono" id="cPrice" type="number" step="0.1" value="18.5" /></div></div><div class="calc-out" id="cCostOut"></div></div>' +
        '<div class="card card-pad calc-card"><h3>Capacidade &amp; Tempo para Meta</h3><div class="form-grid cols-3"><div class="field"><label>Ciclo (s)</label><input class="input mono" id="cCyc" type="number" step="0.1" value="32.5" /></div><div class="field"><label>Cavidades</label><input class="input mono" id="cCav" type="number" value="2" /></div><div class="field"><label>Meta (pçs)</label><input class="input mono" id="cMeta" type="number" value="5000" /></div></div><div class="calc-out" id="cCapOut"></div></div>' +
        '<div class="card card-pad calc-card"><h3>Consumo Teórico de Material</h3><div class="form-grid cols-3"><div class="field"><label>Peça + Canal (g)</label><input class="input mono" id="cMatG" type="number" value="124" /></div><div class="field"><label>Qtd (pçs)</label><input class="input mono" id="cMatQ" type="number" value="10000" /></div><div class="field"><label>Moído (%)</label><input class="input mono" id="cMatM" type="number" value="10" /></div></div><div class="calc-out" id="cMatOut"></div></div>' +
      '</div>';
  }
  function calcMount(root) {
    function run() {
      const g = function (s) { return U.num((root.querySelector(s) || {}).value); };
      const kg = g('#cPeso') * g('#cQtd') / 1000;
      root.querySelector('#cCostOut').innerHTML = stat('Massa', U.fmt(kg, 2) + ' kg') + stat('Custo', 'R$ ' + U.fmt(kg * g('#cPrice'), 2));
      const pph = g('#cCyc') > 0 ? (3600 / g('#cCyc')) * Math.max(1, g('#cCav')) * 0.85 : 0;
      root.querySelector('#cCapOut').innerHTML = stat('Pçs/h (85%)', U.fmt(pph, 0)) + stat('Horas p/ meta', pph > 0 ? U.fmt(g('#cMeta') / pph, 1) + ' h' : '—');
      const totKg = g('#cMatG') * g('#cMatQ') / 1000, mPct = U.clamp(g('#cMatM'), 0, 100);
      root.querySelector('#cMatOut').innerHTML = stat('Total', U.fmt(totKg, 1) + ' kg') + stat('Virgem', U.fmt(totKg * (1 - mPct / 100), 1) + ' kg') + stat('Moído', U.fmt(totKg * mPct / 100, 1) + ' kg');
    }
    root.addEventListener('input', run); run();
  }

  function exportQ(kind) {
    const Q = q(), date = U.todayISO();
    if (kind === 'oee') U.csv('plasmoto-oee-' + date + '.csv', ['Turno', 'Máquina', 'D%', 'P%', 'Q%', 'OEE%'], (Q.oeeHistory || []).map(function (h) { return [h.date, h.machine, h.disp, h.perf, h.qual, h.oee]; }));
    else if (kind === 'pareto') U.csv('plasmoto-pareto-' + date + '.csv', ['Item', 'Qtd'], paretoSorted().map(function (x) { return [x.name, x.qty]; }));
    else if (kind === '5w2h') U.csv('plasmoto-5w2h-' + date + '.csv', ['O quê', 'Por quê', 'Onde', 'Quem', 'Quando', 'Como', 'Quanto', 'Status'], (Q.actions5w2h || []).map(function (a) { return [a.what, a.why, a.where, a.who, a.when, a.how, a.howMuch, a.status]; }));
    else if (kind === 'cep') U.csv('plasmoto-cep-' + date + '.csv', ['Amostra', 'Valor'], parseVals((Q.cep || {}).values).map(function (v, i) { return [i + 1, v]; }));
    else if (kind === 'fmea') U.csv('plasmoto-fmea-' + date + '.csv', ['Etapa', 'Modo', 'Efeito', 'Causa', 'S', 'O', 'D', 'NPR'], (Q.fmea || []).map(function (f) { return [f.step, f.mode, f.effect, f.cause, f.s, f.o, f.d, fmNpr(f)]; }));
    else if (kind === 'gut') U.csv('plasmoto-gut-' + date + '.csv', ['Problema', 'G', 'U', 'T', 'GUT'], (Q.gut || []).map(function (x) { return [x.problem, x.g, x.u, x.t, gutScore(x)]; }));
    else if (kind === 'all') U.download('plasmoto-qualidade-' + date + '.json', JSON.stringify(Q, null, 2), 'application/json');
  }

  V.render = function (sub) {
    const key = sub || '';
    if (!key) return centralHTML();
    if (key === 'analista' && window.AiAnalyst) return window.AiAnalyst.renderView(tabs('analista'));
    if (key === 'oee') return oeeHTML();
    if (key === 'ishikawa') return ishHTML();
    if (key === 'pareto') return paretoHTML();
    if (key === 'whys') return whysHTML();
    if (key === 'cep') return cepHTML();
    if (key === 'fmea') return fmeaHTML();
    if (key === 'gut') return gutHTML();
    if (key === 'calc') return calcHTML();
    return centralHTML();
  };
  V.mount = function (root, sub) {
    root.addEventListener('click', function (e) {
      const ex = e.target.closest('[data-qexport]'); if (ex) { exportQ(ex.getAttribute('data-qexport')); return; }
      if (e.target.closest('[data-act="export-all-q"]')) { exportQ('all'); return; }
      if (e.target.closest('[data-sync-q]')) { Cloud.syncAll(false); }
    });
    const key = sub || '';
    if (key === 'analista' && window.AiAnalyst) window.AiAnalyst.mountView(root);
    else if (key === 'oee') oeeMount(root);
    else if (key === 'ishikawa') ishMount(root);
    else if (key === 'pareto') paretoMount(root);
    else if (key === 'whys') whysMount(root);
    else if (key === 'cep') cepMount(root);
    else if (key === 'fmea') fmeaMount(root);
    else if (key === 'gut') gutMount(root);
    else if (key === 'calc') calcMount(root);
  };

  App.register(V);
})();
