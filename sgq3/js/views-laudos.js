/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-laudos.js
   Laudos de encerramento de OP: pendências, emissão A4, CSV e nuvem
   ========================================================================== */
(function () {
  'use strict';
  let fStatus = 'todos', q = '';
  const V = { id: 'laudos', label: 'Laudos', crumb: 'Qualidade', title: 'Laudos de Encerramento', icon: 'file' };
  const STATUS_TONE = { 'Aprovado': 'b-ok', 'Aprovado com Ressalva': 'b-warn', 'Reprovado': 'b-danger' };

  function filtered() {
    const qq = q.trim().toLowerCase();
    return Store.state.laudos.filter(function (l) {
      if (fStatus !== 'todos' && l.status !== fStatus) return false;
      if (!qq) return true;
      return [l.id, l.machineId, l.op, l.peca, l.descricao, l.inspetor, l.molde].join(' ').toLowerCase().indexOf(qq) >= 0;
    });
  }

  function openLaudo(id) {
    const l = Store.state.laudos.find(function (x) { return x.id === id; }); if (!l) return;
    U.modal({
      title: 'Laudo ' + l.id, sub: l.machineId + ' • ' + (l.status || '') + ' • ' + U.fmt(l.taxaRefugo, 2) + '% refugo',
      icon: 'file', size: 'xl',
      body: '<div style="background:#dbe2ee;padding:14px;border-radius:14px">' + App.buildLaudoHTML(l) + '</div>',
      footer: '<button class="btn" type="button" data-cancel>Fechar</button><button class="btn btn-primary" type="button" data-print>' + U.icon('printer') + 'Imprimir / PDF</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-print]').addEventListener('click', function () { App.printLaudo(l); });
      }
    });
  }

  V.render = function () {
    const s = Store.state, all = s.laudos, rows = filtered();
    const pend = s.machines.filter(function (m) { return Store.awaitingLaudo(m); });
    const chips = ['todos', 'Aprovado', 'Aprovado com Ressalva', 'Reprovado'].map(function (st) {
      const n = st === 'todos' ? all.length : all.filter(function (l) { return l.status === st; }).length;
      return '<button type="button" class="chip' + (fStatus === st ? ' active' : '') + '" data-lstatus="' + U.esc(st) + '">' + U.esc(st === 'todos' ? 'Todos' : st) + '<span class="n">' + n + '</span></button>';
    }).join('');
    return '' +
      '<div class="page-head"><div><h1>Laudos de Encerramento de OP</h1><p class="lead">Emissão oficial pela Qualidade com impressão A4, arquivo na nuvem e liberação da máquina para o próximo ciclo.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-act="export-csv">' + U.icon('download') + 'CSV</button><button class="btn btn-primary" type="button" data-act="novo-laudo">' + U.icon('plus') + 'Emitir Laudo</button></div></div>' +
      '<div class="card mb-16"><div class="card-h"><div><h3 class="card-title">' + U.icon('clock') + 'OPs aguardando laudo (' + pend.length + ')</h3></div></div><div class="card-b">' +
        (pend.length ? '<div class="grid cols-3">' + pend.map(function (m) {
          return '<div class="card card-pad" style="border-color:rgba(56,189,248,.4)"><div class="row between mb-8"><span class="mcard-code">' + m.id + '</span><span class="badge b-info">Aguardando laudo</span></div><div class="small muted mb-8">OP ' + U.esc(m.op) + ' • ' + U.esc(m.peca) + ' — ' + U.fmt(m.prod, 0) + ' pçs / ' + U.fmt(m.refugo, 0) + ' ref.</div><button class="btn btn-primary btn-sm w-100" type="button" data-emit="' + m.id + '">' + U.icon('file') + 'Emitir Laudo A4</button></div>';
        }).join('') + '</div>' : '<div class="alert ok">' + U.icon('check-circle') + '<div>Nenhuma OP pendente de laudo no momento.</div></div>') +
      '</div></div>' +
      '<div class="card card-pad mb-16"><div class="toolbar"><div class="search-box">' + U.icon('search') + '<input class="input" id="ldSearch" type="search" placeholder="Buscar laudo, máquina, OP ou peça…" value="' + U.esc(q) + '" /></div><div class="chips">' + chips + '</div></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl tbl-click"><thead><tr><th>Laudo</th><th>Máquina</th><th>OP / Peça</th><th class="num">Produzido</th><th class="num">Refugo</th><th>Parecer</th><th></th></tr></thead><tbody>' +
        (rows.length ? rows.map(function (l) {
          return '<tr data-laudo="' + U.esc(l.id) + '"><td class="mono">' + U.esc(l.id) + '<div class="cell-sub">' + U.esc(l.data) + ' ' + U.esc(l.hora || '') + '</div></td><td class="mono">' + U.esc(l.machineId) + '</td>' +
            '<td><b class="mono">' + U.esc(l.op) + '</b><div class="cell-sub">' + U.esc(l.peca) + '</div></td><td class="num mono">' + U.fmt(l.produzido, 0) + '</td><td class="num mono">' + U.fmt(l.refugo, 0) + ' (' + U.fmt(l.taxaRefugo, 1) + '%)</td>' +
            '<td><span class="badge ' + (STATUS_TONE[l.status] || 'b-slate') + '">' + U.esc(l.status) + '</span></td>' +
            '<td class="right"><button class="icon-btn sm" type="button" data-print-laudo="' + U.esc(l.id) + '" title="Imprimir laudo" aria-label="Imprimir laudo ' + U.esc(l.id) + '">' + U.icon('printer') + '</button></td></tr>';
        }).join('') : '<tr><td colspan="7">' + U.empty('file', 'Nenhum laudo encontrado', '') + '</td></tr>') +
      '</tbody></table></div></div></div>';
  };

  V.mount = function (root) {
    root.addEventListener('click', function (e) {
      const ls = e.target.closest('[data-lstatus]'); if (ls) { fStatus = ls.getAttribute('data-lstatus'); App.refresh(); return; }
      const em = e.target.closest('[data-emit]'); if (em) { App.openLaudoModal(em.getAttribute('data-emit')); return; }
      const pl = e.target.closest('[data-print-laudo]'); if (pl) { e.stopPropagation(); const l = Store.state.laudos.find(function (x) { return x.id === pl.getAttribute('data-print-laudo'); }); if (l) App.printLaudo(l); return; }
      const tr = e.target.closest('tr[data-laudo]'); if (tr) { openLaudo(tr.getAttribute('data-laudo')); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.getAttribute('data-act') === 'novo-laudo') App.openLaudoModal();
      else if (b.getAttribute('data-act') === 'export-csv') U.csv('plasmoto-laudos-' + U.todayISO() + '.csv', ['Laudo', 'Data', 'Máquina', 'OP', 'Peça', 'Produzido', 'Refugo', 'Taxa%', 'Paradas(min)', 'EsperaReg(min)', 'Parecer'], Store.state.laudos.map(function (l) { return [l.id, l.data, l.machineId, l.op, l.peca, l.produzido, l.refugo, l.taxaRefugo, Number(l.paradasMin) || 0, Number(l.esperaRegMin) || 0, l.status]; }));
    });
    const inp = root.querySelector('#ldSearch');
    if (inp) inp.addEventListener('input', U.debounce(function () { q = inp.value; App.refresh(); }, 240));
  };

  App.register(V);
})();
