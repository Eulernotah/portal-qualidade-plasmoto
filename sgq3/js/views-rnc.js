/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-rnc.js
   Registro de Não Conformidades (RNC): abertura, tratamento, dicas, A4 e nuvem
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;
  let fStatus = 'todas', q = '';
  const TIP_LABELS = { umidade: 'Umidade / estrias prateadas', falha: 'Falha de preenchimento', rebarba: 'Rebarba excessiva', contaminacao: 'Contaminação / ponto preto', trinca: 'Trinca na desmoldagem', metalizacao: 'Falha após metalização' };
  const GRAV_TONE = { 'Baixa': 'b-slate', 'Média': 'b-info', 'Alta': 'b-warn', 'Crítica': 'b-danger' };
  const STATUS_TONE = { 'Aberta': 'b-danger', 'Em Análise': 'b-info', 'Encerrada': 'b-ok' };
  const V = { id: 'rnc', label: 'RNCs', crumb: 'Qualidade', title: 'Não Conformidades', icon: 'alert' };

  function openDetail(id) {
    const r = Store.state.rncs.find(function (x) { return x.id === id; }); if (!r) return;
    const closed = r.status === 'Encerrada';
    U.modal({
      title: r.id + ' — ' + (r.tipo || 'Não conformidade'), sub: (r.data || '') + ' • ' + (r.maquinaId || '') + ' • ' + r.status,
      icon: 'alert', size: 'lg',
      body: '<div class="kv mb-12"><span class="k">Máquina / OP</span><span class="v mono">' + U.esc(r.maquinaId) + ' • OP ' + U.esc(r.op || '—') + ' • ' + U.esc(r.peca || '—') + '</span><span class="k">Qtd / Gravidade</span><span class="v">' + U.fmt(r.qtd, 0) + ' pçs • ' + U.esc(r.gravidade) + '</span></div>' +
        '<div class="stack gap-8"><div class="card card-soft"><div class="small muted strong">DESCRIÇÃO</div><div>' + U.esc(r.descricao || '—') + '</div></div>' +
        '<div class="card card-soft"><div class="small muted strong">CONTENÇÃO</div><div>' + U.esc(r.contencao || '—') + '</div></div>' +
        '<div class="card card-soft"><div class="small muted strong">CAUSA PROVÁVEL</div><div>' + U.esc(r.causa || '—') + '</div></div>' +
        (!closed ? '<div class="field"><label>Ação Corretiva</label><textarea class="textarea" id="rncAcao" rows="2">' + U.esc(r.acao || '') + '</textarea></div>' : '') + '</div>',
      footer: '<button class="btn" type="button" data-cancel>Fechar</button>' +
        (!closed ? '<button class="btn btn-primary" type="button" data-ana>Em Análise</button><button class="btn btn-ok" type="button" data-close-rnc>Encerrar RNC</button>' : ''),
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        const ba = el.querySelector('[data-ana]');
        if (ba) ba.addEventListener('click', function () { r.status = 'Em Análise'; r.acao = el.querySelector('#rncAcao').value.trim(); U.closeModal(true); Cloud.pushRnc(r); Store.commit(); U.toast(r.id + ' em análise.', 'ok'); });
        const bc = el.querySelector('[data-close-rnc]');
        if (bc) bc.addEventListener('click', function () { r.status = 'Encerrada'; r.acao = el.querySelector('#rncAcao').value.trim(); U.closeModal(true); Cloud.pushRnc(r); Store.commit(); U.toast(r.id + ' encerrada.', 'ok'); });
      }
    });
  }

  V.render = function () {
    const all = Store.state.rncs, qq = q.trim().toLowerCase();
    const rows = all.filter(function (r) {
      if (fStatus !== 'todas' && r.status !== fStatus) return false;
      if (!qq) return true;
      return [r.id, r.maquinaId, r.op, r.peca, r.tipo, r.descricao].join(' ').toLowerCase().indexOf(qq) >= 0;
    });
    const chips = ['todas', 'Aberta', 'Em Análise', 'Encerrada'].map(function (st) {
      const n = st === 'todas' ? all.length : all.filter(function (r) { return r.status === st; }).length;
      return '<button type="button" class="chip' + (fStatus === st ? ' active' : '') + '" data-fstatus="' + st + '">' + (st === 'todas' ? 'Todas' : st) + '<span class="n">' + n + '</span></button>';
    }).join('');
    return '' +
      '<div class="page-head"><div><h1>Não Conformidades — RNC</h1><p class="lead">Registro, segregação, dicas rápidas de contenção/causa e sincronização com a Planilha Oficial.</p></div>' +
      '<div class="page-actions"><button class="btn" type="button" data-act="export-csv">' + U.icon('download') + 'CSV</button><button class="btn btn-primary" type="button" data-act="nova-rnc">' + U.icon('plus') + 'Nova RNC</button></div></div>' +
      '<div class="card card-pad mb-16"><div class="toolbar"><div class="search-box">' + U.icon('search') + '<input class="input" id="rncSearch" type="search" placeholder="Buscar RNC, máquina, OP ou defeito…" value="' + U.esc(q) + '" /></div><div class="chips">' + chips + '</div></div></div>' +
      '<div class="card mb-16"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl tbl-click"><thead><tr><th>RNC</th><th>Máquina / OP</th><th>Tipo / Descrição</th><th class="num">Qtd</th><th>Gravidade</th><th>Status</th></tr></thead><tbody>' +
        (rows.length ? rows.map(function (r) {
          return '<tr data-rnc="' + U.esc(r.id) + '"><td class="mono">' + U.esc(r.id) + '<div class="cell-sub">' + U.esc(r.data) + '</div></td><td class="mono">' + U.esc(r.maquinaId) + '<div class="cell-sub">OP ' + U.esc(r.op) + '</div></td>' +
            '<td><div class="cell-main">' + U.esc(r.tipo || 'RNC') + '</div><div class="cell-sub">' + U.esc((r.descricao || '').slice(0, 80)) + '</div></td><td class="num mono">' + U.fmt(r.qtd, 0) + '</td>' +
            '<td><span class="badge ' + (GRAV_TONE[r.gravidade] || 'b-slate') + '">' + U.esc(r.gravidade) + '</span></td><td><span class="badge ' + (STATUS_TONE[r.status] || 'b-slate') + '">' + U.esc(r.status) + '</span></td></tr>';
        }).join('') : '<tr><td colspan="6">' + U.empty('check-circle', 'Nenhuma RNC encontrada', '') + '</td></tr>') +
      '</tbody></table></div></div></div>' +
      '<div class="section-title">' + U.icon('lightbulb') + 'Banco de dicas de qualidade (abrir RNC em 1 clique)</div>' +
      '<div class="grid cols-3">' + Object.keys(D.rncTips || {}).map(function (k) {
        const t = D.rncTips[k];
        return '<div class="card card-pad"><span class="badge b-warn mb-8">' + U.esc(TIP_LABELS[k] || k) + '</span><p class="small muted">' + U.esc(t.desc) + '</p><button class="btn btn-sm btn-primary w-100 mt-12" type="button" data-use-tip="' + k + '">Abrir RNC com esta dica</button></div>';
      }).join('') + '</div>';
  };

  V.mount = function (root) {
    root.addEventListener('click', function (e) {
      const fs = e.target.closest('[data-fstatus]'); if (fs) { fStatus = fs.getAttribute('data-fstatus'); App.refresh(); return; }
      const tip = e.target.closest('[data-use-tip]'); if (tip) { App.openRncModal({ tipo: tip.getAttribute('data-use-tip') }); return; }
      const tr = e.target.closest('tr[data-rnc]'); if (tr) { openDetail(tr.getAttribute('data-rnc')); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.getAttribute('data-act') === 'nova-rnc') App.openRncModal({});
      else if (b.getAttribute('data-act') === 'export-csv') U.csv('plasmoto-rncs-' + U.todayISO() + '.csv', ['RNC', 'Data', 'Máquina', 'OP', 'Peça', 'Qtd', 'Gravidade', 'Status', 'Descrição'], Store.state.rncs.map(function (r) { return [r.id, r.data, r.maquinaId, r.op, r.peca, r.qtd, r.gravidade, r.status, r.descricao]; }));
    });
    const inp = root.querySelector('#rncSearch');
    if (inp) inp.addEventListener('input', U.debounce(function () { q = inp.value; App.refresh(); }, 240));
  };

  App.register(V);
})();
