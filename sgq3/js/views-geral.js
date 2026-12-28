/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-geral.js
   Visão Geral com controle de perfil igual ao portal online:
   - Visitante / Operador / Trocador / Regulador: resumo limpo das 11 injetoras
     + Modo TV + acesso por PIN.
   - Qualidade & Liderança: dashboard completo (KPIs, alertas, gráficos,
     timeline de eventos e atalhos para todos os módulos).
   ========================================================================== */
(function () {
  'use strict';
  const V = { id: 'geral', label: 'Painel Geral', crumb: 'Operação', title: 'Visão Geral', icon: 'grid' };
  let pinsRevealed = false;

  function dashboardData() {
    const s = Store.state;
    const scoped = Store.isFullAccess() ? Store.scopedMachines() : s.machines;
    const sum = function (arr, f) { return arr.reduce(function (a, x) { return a + (Number(f(x)) || 0); }, 0); };
    const meta = sum(scoped, function (m) { return m.meta; });
    const prod = sum(scoped, function (m) { return m.prod; });
    const ref = sum(scoped, function (m) { return m.refugo; });
    const base = sum(scoped, function (m) { return Store.scrapBase(m); });
    const refPct = base > 0 ? (ref / base) * 100 : 0;
    const alerts = scoped.filter(function (m) { return Store.isScrapAlert(m); });
    const awaiting = scoped.filter(function (m) { return Store.awaitingLaudo(m); });
    const scopeIds = scoped.map(function (m) { return m.id; });
    const openRncs = s.rncs.filter(function (r) { return r.status !== 'Encerrada' && (scoped.length === s.machines.length || scopeIds.indexOf(r.maquinaId) >= 0); });
    const down = sum(scoped, function (m) { return Store.downtime(m); });
    const avail = scoped.length ? sum(scoped, function (m) { return Store.availability(m); }) / scoped.length : 0;
    const hist = (s.quality && s.quality.oeeHistory) || [];
    const lastOee = hist[0] || null;
    const emProd = scoped.filter(function (m) { return U.machineStatus(m).label === 'Em Produção'; }).length;
    const emSetup = scoped.filter(function (m) { const wg = String(m.workflowStage || ''); return wg === 'AGUARDANDO_SETUP' || wg === 'AGUARDANDO_REGULAGEM' || wg === 'AGUARDANDO_QUALIDADE'; }).length;
    return {
      s: s, scoped: scoped, meta: meta, prod: prod, ref: ref, base: base, refPct: refPct,
      alerts: alerts, awaiting: awaiting, openRncs: openRncs, down: down, avail: avail,
      lastOee: lastOee, progress: meta > 0 ? (prod / meta) * 100 : 0, emProd: emProd, emSetup: emSetup
    };
  }

  function alertItems(d) {
    const s = d.s, out = [];
    d.scoped.filter(function (m) { return m.workflowStage === 'AGUARDANDO_QUALIDADE'; }).forEach(function (m) {
      out.push({ tone: 'violet', icon: 'shield', title: m.id + ' aguardando liberação de 1ª peça (Qualidade)', sub: 'OP ' + (m.op || '—') + ' • ' + (m.peca || '—') + ' • Regulagem concluída', action: '<button class="btn btn-sm btn-primary" type="button" data-act="goto-machine" data-id="' + m.id + '">Liberar</button>' });
    });
    d.awaiting.slice(0, 3).forEach(function (m) {
      out.push({ tone: 'info', icon: 'file', title: m.id + ' aguardando laudo da Qualidade', sub: 'OP ' + (m.op || '—') + ' • ' + U.fmt(m.prod, 0) + ' pçs produzidas • ' + U.fmt(m.refugo, 0) + ' refugo', action: '<button class="btn btn-sm btn-primary" type="button" data-act="laudo" data-id="' + m.id + '">' + U.icon('file') + 'Emitir laudo</button>' });
    });
    d.alerts.slice(0, 4).forEach(function (m) {
      out.push({ tone: 'danger', icon: 'alert', title: m.id + ' com refugo de ' + U.pct(Store.scrapPct(m), 1), sub: U.fmt(m.refugo, 0) + ' peças refugadas • acima do limite de ' + U.pct(s.config.refugoLimitPct, 1) + ' • ' + m.shortName, action: '<button class="btn btn-sm" type="button" data-act="goto-machine" data-id="' + m.id + '">' + U.icon('arrow-right') + 'Analisar</button>' });
    });
    d.openRncs.slice(0, 3).forEach(function (r) {
      out.push({ tone: 'warn', icon: 'alert-circle', title: r.id + ' aberta • ' + (r.maquinaId || '—') + ' — ' + (r.gravidade || 'Média'), sub: (r.qtd ? U.fmt(r.qtd, 0) + ' pçs • ' : '') + (r.descricao || '').slice(0, 90), action: '<button class="btn btn-sm" type="button" data-act="goto-rnc">' + U.icon('arrow-right') + 'Ver RNC</button>' });
    });
    s.moldOs.filter(function (o) { return o.status !== 'Concluída' && o.status !== 'Cancelada'; }).slice(0, 2).forEach(function (o) {
      out.push({ tone: 'violet', icon: 'wrench', title: o.id + ' • molde ' + o.molde + ' em ' + (o.tipo || 'manutenção').toLowerCase(), sub: (o.descricao || '').slice(0, 95), action: '<button class="btn btn-sm" type="button" data-act="goto-os">' + U.icon('arrow-right') + 'Ver OS</button>' });
    });
    return out;
  }

  function machineRows(d, isFull, compact) {
    return d.scoped.map(function (m) {
      const st = U.machineStatus(m), prog = Store.progress(m), sp = Store.scrapPct(m), alerta = Store.isScrapAlert(m);
      const tone = prog >= 100 ? 't-green' : prog >= 60 ? 't-blue' : 't-amber';
      const emptySetup = m.workflowStage === 'AGUARDANDO_SETUP';
      if (compact) {
        const opTxt = emptySetup ? '—' : U.esc(m.op || '—');
        const pieceTxt = emptySetup ? 'Aguardando troca de molde' : U.esc((m.peca || '—') + (m.molde ? ' • M-' + m.molde : ''));
        return '<tr data-mid="' + m.id + '" tabindex="0" role="link" aria-label="Abrir ' + m.id + '">' +
          '<td><div class="fit-cell-inline"><strong class="mono">' + m.id + '</strong><span class="fit-sub clip">' + U.esc(m.shortName) + (m.lastOperator ? ' • ' + U.esc(m.lastOperator) : '') + '</span></div></td>' +
          '<td><div class="fit-cell-inline"><strong class="mono">' + opTxt + '</strong><span class="fit-sub clip">' + pieceTxt + '</span></div></td>' +
          '<td style="min-width:190px"><div class="prog-line"><div class="prog sm ' + tone + '"><i style="width:' + U.clamp(prog, 0, 100).toFixed(1) + '%"></i></div><b>' + U.fmt(prog, 0) + '%</b><span class="fit-pcs">' + U.fmt(m.prod, 0) + '/' + U.fmt(m.meta, 0) + '</span></div></td>' +
          '<td><span class="badge ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span></td>' +
          '</tr>';
      }
      return '<tr data-mid="' + m.id + '" tabindex="0" role="link" aria-label="Abrir ' + m.id + '">' +
        '<td><div class="cell-main mono">' + m.id + '</div><div class="cell-sub">' + U.esc(m.shortName) + (m.lastOperator ? ' • ' + U.esc(m.lastOperator) : '') + '</div></td>' +
        '<td><div class="cell-main mono">' + (emptySetup ? '—' : U.esc(m.op || '—')) + '</div><div class="cell-sub">' + (emptySetup ? 'Aguardando troca de molde' : U.esc((m.peca || '—') + (m.molde ? ' • Molde ' + m.molde : ''))) + '</div></td>' +
        '<td style="min-width:170px"><div class="prog-line"><div class="prog sm ' + tone + '"><i style="width:' + U.clamp(prog, 0, 100).toFixed(1) + '%"></i></div><b>' + U.fmt(prog, 0) + '%</b></div>' +
          '<div class="cell-sub">' + U.fmt(m.prod, 0) + ' / ' + U.fmt(m.meta, 0) + ' pçs' + (isFull && Store.downtime(m) > 0 ? ' • parada ' + U.fmtMin(Store.downtime(m)) : '') + '</div></td>' +
        (isFull ? '<td class="num"><span class="badge ' + (alerta ? 'b-danger' : sp > 0 ? 'b-warn' : 'b-slate') + '">' + U.fmt(sp, 2) + '%</span><div class="cell-sub">' + U.fmt(m.refugo, 0) + ' pçs</div></td>' : '') +
        '<td><span class="badge ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span></td>' +
        '</tr>';
    }).join('');
  }

  function statusDonut(d) {
    const groups = {};
    d.s.machines.forEach(function (m) {
      const st = U.machineStatus(m);
      if (!groups[st.label]) groups[st.label] = { label: st.label, value: 0, tone: st.tone };
      groups[st.label].value++;
    });
    const colorOf = { green: Charts.colors.green, sky: Charts.colors.sky, red: Charts.colors.red, amber: Charts.colors.amber, violet: Charts.colors.violet, slate: Charts.colors.slate };
    const segs = Object.keys(groups).map(function (k) { return { label: k, value: groups[k].value, color: colorOf[groups[k].tone] || Charts.colors.slate }; });
    return '<div class="row gap-18 wrap" style="align-items:center">' +
      '<div style="flex:0 0 150px;max-width:150px">' + Charts.donut(segs, { size: 150, thickness: 20, center: String(d.s.machines.length), sub: 'injetoras', centerSize: 30 }) + '</div>' +
      '<div class="donut-legend grow">' + segs.map(function (sg) {
        return '<div class="dl-row"><i style="background:' + sg.color + '"></i><span>' + U.esc(sg.label) + '</span><b>' + sg.value + '</b></div>';
      }).join('') + '</div></div>';
  }

  function eventTimeline(events) {
    if (!events.length) return U.empty('history', 'Nenhum evento registrado', 'Os apontamentos, paradas, RNCs e laudos aparecerão aqui.');
    const tone = { PRODUCAO: 'green', PARADA: 'amber', RNC: 'red', LAUDO: 'blue', MOLDES: 'violet', OP: 'sky', SISTEMA: 'slate' };
    const iconOf = { PRODUCAO: 'factory', PARADA: 'pause', RNC: 'alert', LAUDO: 'file', MOLDES: 'box', OP: 'refresh', SISTEMA: 'database' };
    return '<div class="timeline">' + events.map(function (e) {
      const t = String(e.tipo || 'SISTEMA').toUpperCase();
      return '<div class="tl-item t-' + (tone[t] || 'blue') + '"><span class="tl-dot"></span><div class="tl-main">' +
        '<div class="tl-head"><span class="tl-title">' + U.icon(iconOf[t] || 'info', 'sm') + ' ' + U.esc((e.maquina ? e.maquina + ' • ' : '') + t) + '</span><span class="tl-time">' + U.esc(e.hora || '') + '</span></div>' +
        '<div class="tl-desc">' + U.esc(e.detalhes || '') + (e.responsavel ? ' <span class="faint">— ' + U.esc(e.responsavel) + '</span>' : '') + '</div></div></div>';
    }).join('') + '</div>';
  }

  /* ---------- VISÃO RESUMO PÚBLICA (Visitante — limpa e sem rolagem) ---------- */
  function renderPublicSummary(d) {
    const s = d.s, cfg = s.config, sess = Store.session;
    const dateStr = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const alerts = alertItems(d);
    const publicAlertsHtml = alerts.length
      ? '<div class="stack gap-6 alerts-public-list">' + alerts.slice(0, 5).map(function (a) {
          return '<div class="alert alert-compact ' + a.tone + '">' + U.icon(a.icon) + '<div class="grow"><strong>' + U.esc(a.title) + '</strong><div class="small muted" style="color:inherit;opacity:.85">' + U.esc(a.sub) + '</div></div></div>';
        }).join('') + '</div>'
      : '<div class="alert alert-compact ok">' + U.icon('check-circle') + '<div><strong>Nenhuma pendência crítica.</strong><div class="small muted" style="color:inherit;opacity:.85">Sem alertas de refugo, laudos aguardando ou OS abertas.</div></div></div>';
    return '' +
      '<div class="page-head page-head-compact">' +
        '<div><h1>Resumo da Produção — M01 a M11</h1><p class="lead" style="text-transform:capitalize">' + U.esc(dateStr) + ' • ' + U.esc(cfg.shop) + '</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-sm" type="button" data-act="install-app">' + U.icon('download') + 'Instalar App</button>' +
          '<button class="btn btn-sm" type="button" data-act="tv">' + U.icon('tv') + 'Modo TV</button>' +
          (sess
            ? '<button class="btn btn-sm btn-primary" type="button" data-act="goto-fabrica">' + U.icon('factory') + 'Ir para minha função</button>'
            : '<button class="btn btn-sm btn-primary" type="button" data-act="login">' + U.icon('lock') + 'Entrar com PIN</button>') +
        '</div>' +
      '</div>' +
      '<div class="kpi-row kpi-compact mb-12" style="--n:4">' +
        '<div class="kpi t-green"><div class="kpi-head"><div class="kpi-ico">' + U.icon('factory') + '</div><div class="kpi-label">Em produção</div></div><div class="kpi-value">' + d.emProd + ' <small>de ' + s.machines.length + '</small></div><div class="kpi-sub">Injetoras rodando normalmente</div></div>' +
        '<div class="kpi t-blue"><div class="kpi-head"><div class="kpi-ico">' + U.icon('package') + '</div><div class="kpi-label">Avanço geral</div></div><div class="kpi-value">' + U.fmt(d.progress, 1) + '<small>%</small></div><div class="kpi-sub">' + U.fmt(d.prod, 0) + ' de ' + U.fmt(d.meta, 0) + ' peças</div></div>' +
        '<div class="kpi t-amber"><div class="kpi-head"><div class="kpi-ico">' + U.icon('wrench') + '</div><div class="kpi-label">Setup / Regulagem</div></div><div class="kpi-value">' + d.emSetup + '</div><div class="kpi-sub">Troca de molde, regulagem ou liberação</div></div>' +
        '<div class="kpi t-sky"><div class="kpi-head"><div class="kpi-ico">' + U.icon('file') + '</div><div class="kpi-label">OPs finalizadas</div></div><div class="kpi-value">' + d.awaiting.length + '</div><div class="kpi-sub">Aguardando laudo da Qualidade</div></div>' +
      '</div>' +
      '<div class="grid g-public-fit">' +
        '<div class="card">' +
          '<div class="card-h card-h-compact"><div><h3 class="card-title">' + U.icon('factory') + 'Status das 11 Injetoras</h3></div>' +
            '<span class="badge b-brand">' + s.machines.length + ' máquinas</span></div>' +
          '<div class="card-b card-b-compact"><div class="tbl-wrap flush"><table class="tbl tbl-click tbl-fit" id="dashMachines"><thead><tr><th>Máquina</th><th>OP / Peça</th><th>Avanço da OP</th><th>Status</th></tr></thead><tbody>' + machineRows(d, false, true) + '</tbody></table></div></div>' +
        '</div>' +
        '<div class="stack gap-12">' +
          '<div class="card"><div class="card-h card-h-compact"><div><h3 class="card-title">' + U.icon('zap') + 'Alertas &amp; pendências</h3><p class="card-sub">Somente visualização — entre com PIN para atuar.</p></div>' + (alerts.length ? '<span class="badge b-danger">' + alerts.length + '</span>' : '') + '</div>' +
            '<div class="card-b card-b-compact">' + publicAlertsHtml + '</div></div>' +
          '<div class="card park-fit-card"><div class="card-h card-h-compact"><div><h3 class="card-title">' + U.icon('pie-chart') + 'Situação do parque</h3></div></div><div class="card-b card-b-compact">' + statusDonut(d) + '</div></div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- VISÃO COMPLETA (Qualidade & Liderança) ---------- */
  V.render = function () {
    const d = dashboardData(), s = d.s, cfg = s.config;
    if (!Store.isFullAccess()) return renderPublicSummary(d);

    const ctx = s.ctxMachineId !== 'all' ? Store.machine(s.ctxMachineId) : null;
    const dateStr = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const alerts = alertItems(d);
    const refTone = d.alerts.length || d.refPct > cfg.refugoLimitPct ? 'red' : d.ref > 0 ? 'amber' : 'green';
    const oeeVal = d.lastOee ? Number(d.lastOee.oee) : null;
    const oeeTone = oeeVal === null ? 'slate' : oeeVal >= 85 ? 'green' : oeeVal >= 70 ? 'amber' : 'red';

    const kpis =
      '<div class="kpi-row" style="--n:5">' +
        '<div class="kpi t-blue"><div class="kpi-head"><div class="kpi-ico">' + U.icon('package') + '</div><div class="kpi-label">Produção apontada</div></div>' +
          '<div class="kpi-value">' + U.fmt(d.prod, 0) + ' <small>pçs</small></div>' +
          '<div class="kpi-sub">de ' + U.fmt(d.meta, 0) + ' pçs da meta • <strong>' + U.fmt(d.progress, 1) + '%</strong></div>' +
          '<div class="prog sm mt-8"><i style="width:' + U.clamp(d.progress, 0, 100).toFixed(1) + '%"></i></div></div>' +
        '<div class="kpi t-' + refTone + '"><div class="kpi-head"><div class="kpi-ico">' + U.icon('alert') + '</div><div class="kpi-label">Refugo do período</div></div>' +
          '<div class="kpi-value">' + U.fmt(d.ref, 0) + ' <small>pçs</small></div>' +
          '<div class="kpi-sub">Taxa <strong>' + U.fmt(d.refPct, 2) + '%</strong> • limite ' + U.fmt(cfg.refugoLimitPct, 1) + '% ' +
          (d.alerts.length ? '<span class="badge b-danger">' + d.alerts.length + ' em alerta</span>' : '<span class="badge b-ok">dentro do limite</span>') + '</div></div>' +
        '<div class="kpi t-' + oeeTone + '"><div class="kpi-head"><div class="kpi-ico">' + U.icon('gauge') + '</div><div class="kpi-label">OEE — último turno</div></div>' +
          '<div class="kpi-value">' + (d.lastOee ? U.fmt(d.lastOee.oee, 1) + '<small>%</small>' : '—') + '</div>' +
          '<div class="kpi-sub">' + (d.lastOee ? U.esc(d.lastOee.machine || '') + ' • D ' + U.fmt(d.lastOee.disp, 1) + '% • P ' + U.fmt(d.lastOee.perf, 1) + '% • Q ' + U.fmt(d.lastOee.qual, 1) + '%' : 'Nenhum turno salvo ainda') + '</div></div>' +
        '<div class="kpi t-' + (d.openRncs.length ? 'amber' : 'green') + '"><div class="kpi-head"><div class="kpi-ico">' + U.icon('alert-circle') + '</div><div class="kpi-label">RNCs abertas</div></div>' +
          '<div class="kpi-value">' + d.openRncs.length + ' <small>' + (d.openRncs.length === 1 ? 'registro' : 'registros') + '</small></div>' +
          '<div class="kpi-sub">' + s.rncs.filter(function (r) { return r.status === 'Em Análise'; }).length + ' em análise • ' + s.rncs.filter(function (r) { return r.status === 'Encerrada'; }).length + ' encerradas</div></div>' +
        '<div class="kpi t-sky"><div class="kpi-head"><div class="kpi-ico">' + U.icon('clock') + '</div><div class="kpi-label">Paradas no turno</div></div>' +
          '<div class="kpi-value">' + U.esc(U.fmtMin(d.down)) + '</div>' +
          '<div class="kpi-sub">Disponibilidade média <strong>' + U.fmt(d.avail, 1) + '%</strong> • turno de ' + U.fmtMin(cfg.shiftMinutes) + '</div></div>' +
      '</div>';

    const alertsHtml = alerts.length
      ? '<div class="stack gap-8">' + alerts.map(function (a) {
          return '<div class="alert ' + a.tone + '">' + U.icon(a.icon) + '<div class="grow"><strong>' + U.esc(a.title) + '</strong><div class="small muted" style="color:inherit;opacity:.85">' + U.esc(a.sub) + '</div></div><div class="alert-actions">' + a.action + '</div></div>';
        }).join('') + '</div>'
      : '<div class="alert ok">' + U.icon('check-circle') + '<div><strong>Nenhuma pendência crítica.</strong><div class="small muted" style="color:inherit;opacity:.85">Sem alertas de refugo, laudos aguardando ou OS abertas.</div></div></div>';

    const prodItems = d.scoped.map(function (m) {
      const p = Store.progress(m);
      return { label: m.id + ' • ' + m.shortName, value: p, valueLabel: U.fmt(p, 0) + '%', sub: U.fmt(m.prod, 0) + ' / ' + U.fmt(m.meta, 0) + ' pçs', color: p >= 100 ? Charts.colors.green : p >= 60 ? Charts.colors.blue : Charts.colors.amber };
    }).sort(function (a, b) { return b.value - a.value; });
    const refItems = d.scoped.filter(function (m) { return Number(m.refugo) > 0; }).map(function (m) {
      return { label: m.id + ' • ' + (m.peca || ''), value: Number(m.refugo) || 0, valueLabel: U.fmt(m.refugo, 0) + ' pçs', sub: U.fmt(Store.scrapPct(m), 2) + '% da base da OP', color: Store.isScrapAlert(m) ? Charts.colors.red : Charts.colors.amber };
    }).sort(function (a, b) { return b.value - a.value; });

    const shortcuts = [
      { href: '#/fabrica', icon: 'factory', tone: 'blue', title: 'Fábrica & Tablets', desc: 'Apontamento, fluxo Trocador → Regulador → Qualidade → Operador, paradas e POP.' },
      { href: '#/rnc', icon: 'alert', tone: 'amber', title: 'RNCs', desc: 'Abrir, conter e tratar não conformidades com dicas e impressão A4.' },
      { href: '#/laudos', icon: 'file', tone: 'green', title: 'Laudos', desc: 'Emitir laudos de encerramento de OP, arquivar na nuvem e imprimir A4.' },
      { href: '#/qualidade', icon: 'activity', tone: 'violet', title: 'Central da Qualidade', desc: 'OEE ao vivo, Ishikawa 6Ms, Pareto, 5 Porquês & 5W2H, CEP + Folha, FMEA, GUT.' },
      { href: '#/moldes', icon: 'box', tone: 'sky', title: 'Moldes & Ferramentaria', desc: '302 moldes, etiquetas imprimíveis, mapa A–E, OS com trava e movimentações.' },
      { href: '#/ficha', icon: 'sliders', tone: 'blue', title: 'Fichas Técnicas + Vídeo IA', desc: 'HMI KEBA/Chen Hsong, editor completo, extração por Vídeo/Fotos CLP com IA e A4.' },
      { href: '#/utilitarios/borras', icon: 'drop', tone: 'violet', title: 'Borras & Novo Ciclo', desc: 'Apontamento, etiqueta, WhatsApp e acompanhamento do Novo Ciclo no Supabase.' },
      { href: '#/sistema', icon: 'cloud', tone: 'green', title: 'Nuvem, PINs & Backup', desc: 'Alternar Modo Teste vs Produção, sincronizar Sheets/Supabase e backup JSON.' }
    ];

    return '' +
      '<div class="page-head">' +
        '<div><h1>Visão geral da operação <span class="badge b-ok">' + U.esc(Store.session ? Store.session.role : '') + '</span></h1><p class="lead" style="text-transform:capitalize">' + U.esc(dateStr) + ' • ' + U.esc(cfg.shop) + ' • ' + (ctx ? 'contexto filtrado em <strong>' + ctx.id + ' — ' + U.esc(ctx.shortName) + '</strong>' : 'acompanhando as ' + s.machines.length + ' injetoras M01–M11') + '</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn" type="button" data-act="open-pins">' + U.icon('lock') + 'Ver Todos os PINs</button>' +
          '<button class="btn" type="button" data-act="print-summary">' + U.icon('printer') + 'Resumo A4</button>' +
          '<button class="btn" type="button" data-act="sync">' + U.icon('refresh') + 'Sincronizar Nuvem</button>' +
          '<button class="btn" type="button" data-act="goto-fabrica">' + U.icon('factory') + 'Abrir Fábrica</button>' +
          '<button class="btn btn-primary" type="button" data-act="tv">' + U.icon('tv') + 'Modo TV</button>' +
        '</div>' +
      '</div>' +
      '<div class="card card-pad mb-16 pin-strip">' +
        '<div class="row between wrap gap-8">' +
          '<div class="row wrap gap-8">' +
            '<strong class="small" style="display:inline-flex;align-items:center;gap:6px">' + U.icon('lock', 'sm') + 'Códigos PIN ativos (Qualidade/Liderança):</strong>' +
            (pinsRevealed
              ? '<span class="badge b-ok mono">Qualidade/Lid.: ' + U.esc(cfg.pinQuality || '9999') + '</span>' +
                '<span class="badge b-warn mono">Reg./Troc.: ' + U.esc(cfg.pinRegulador || '5555') + '</span>' +
                '<span class="badge b-info mono">Ferram.: ' + U.esc(cfg.pinFerramentaria || '1212') + '</span>' +
                '<span class="badge b-violet mono">Borras: ' + U.esc(cfg.pinBorras || '1313') + '</span>' +
                '<span class="badge b-brand mono">Pass. Turno: ' + U.esc(cfg.pinPassagem || '1414') + '</span>' +
                '<span class="badge b-slate mono">M01–M11: ' + U.esc((s.machines[0] || {}).pin || '1001') + '–' + U.esc((s.machines[s.machines.length - 1] || {}).pin || '1011') + '</span>'
              : '<span class="badge b-slate mono">•••• ocultos para privacidade em tela compartilhada</span>') +
          '</div>' +
          '<div class="row gap-6">' +
            '<button class="btn btn-xs" type="button" data-act="toggle-pins" aria-pressed="' + (pinsRevealed ? 'true' : 'false') + '">' + U.icon(pinsRevealed ? 'lock' : 'eye') + (pinsRevealed ? 'Ocultar PINs' : 'Mostrar PINs') + '</button>' +
            '<button class="btn btn-xs" type="button" data-act="open-pins">' + U.icon('list') + 'Lista completa M01–M11</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      (ctx ? '<div class="alert info mb-16">' + U.icon('filter') + '<div class="grow"><strong>Contexto filtrado:</strong> os indicadores e alertas consideram apenas a ' + ctx.id + ' — ' + U.esc(ctx.shortName) + '.</div><button class="btn btn-sm" type="button" data-act="ctx-all">Ver todas as injetoras</button></div>' : '') +
      kpis +
      '<div class="grid g-3-2 mt-16">' +
        '<div class="card">' +
          '<div class="card-h"><div><h3 class="card-title">' + U.icon('factory') + 'Injetoras em tempo real</h3><p class="card-sub">Clique em uma linha para abrir o painel completo da máquina.</p></div>' +
            '<span class="badge b-brand">' + d.scoped.length + ' de ' + s.machines.length + ' máquinas</span></div>' +
          '<div class="card-b"><div class="tbl-wrap flush"><table class="tbl tbl-click" id="dashMachines"><thead><tr><th>Máquina</th><th>OP / Peça</th><th>Avanço da OP</th><th class="num">Refugo</th><th>Status</th></tr></thead><tbody>' + machineRows(d, true) + '</tbody></table></div></div>' +
        '</div>' +
        '<div class="stack gap-16">' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('zap') + 'Alertas &amp; pendências</h3><p class="card-sub">O que precisa de atenção agora.</p></div>' + (alerts.length ? '<span class="badge b-danger">' + alerts.length + '</span>' : '') + '</div>' +
            '<div class="card-b">' + alertsHtml + '</div></div>' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('pie-chart') + 'Status do parque</h3><p class="card-sub">Situação das ' + s.machines.length + ' injetoras.</p></div></div>' +
            '<div class="card-b">' + statusDonut(d) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="grid cols-3 mt-16">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('target') + 'Avanço por injetora</h3><p class="card-sub">% da meta da OP atual.</p></div></div><div class="card-b">' + Charts.hbar(prodItems, { max: 100 }) + '</div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('alert') + 'Refugo por injetora</h3><p class="card-sub">Peças refugadas e participação na base da OP.</p></div></div><div class="card-b">' + (refItems.length ? Charts.hbar(refItems) : U.empty('check-circle', 'Sem refugo registrado', 'Nenhuma injetora tem refugo acumulado no momento.')) + '</div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('history') + 'Últimos eventos</h3><p class="card-sub">Apontamentos, paradas, RNCs, laudos e OS.</p></div><button class="btn btn-ghost btn-sm" type="button" data-act="goto-fabrica">Ver fábrica ' + U.icon('arrow-right') + '</button></div><div class="card-b">' + eventTimeline(s.events.slice(0, 8)) + '</div></div>' +
      '</div>' +
      '<div class="section-title">' + U.icon('sparkles') + 'Acesso rápido às ferramentas</div>' +
      '<div class="grid cols-4">' + shortcuts.map(function (sc) {
        return '<a class="tool-card" href="' + sc.href + '" style="text-decoration:none;color:inherit">' +
          '<div class="icon-frame t-' + sc.tone + '">' + U.icon(sc.icon) + '</div>' +
          '<div><h3>' + U.esc(sc.title) + '</h3><p class="mt-4">' + U.esc(sc.desc) + '</p></div>' +
          '<div class="tool-foot"><span class="small muted">Abrir módulo</span><span class="icon-btn sm" style="pointer-events:none">' + U.icon('arrow-right') + '</span></div></a>';
      }).join('') + '</div>';
  };

  function printShiftSummaryA4() {
    const d = dashboardData(), s = d.s, cfg = s.config;
    const rows = s.machines.map(function (m) {
      const st = U.machineStatus(m), pct = Store.progress(m), sp = Store.scrapPct(m), dn = Store.downtime(m);
      return '<tr><td><b>' + m.id + '</b> — ' + U.esc(m.shortName) + '</td><td>' + U.esc(m.op || '—') + '</td><td>' + U.esc(m.peca || '—') + '</td>' +
        '<td>' + U.fmt(m.prod, 0) + ' / ' + U.fmt(m.meta, 0) + ' (' + U.fmt(pct, 0) + '%)</td>' +
        '<td>' + U.fmt(m.refugo, 0) + ' (' + U.fmt(sp, 2) + '%)</td><td>' + U.fmtMin(dn) + '</td><td>' + U.esc(st.label) + '</td></tr>';
    }).join('');
    const rncRows = d.openRncs.length
      ? d.openRncs.map(function (r) { return '<tr><td><b>' + U.esc(r.id) + '</b></td><td>' + U.esc(r.maquinaId || '—') + '</td><td>' + U.esc(r.gravidade || '—') + '</td><td>' + U.esc(r.descricao || '') + '</td><td>' + U.esc(r.status || 'Aberta') + '</td></tr>'; }).join('')
      : '<tr><td colspan="5">Nenhuma RNC em aberto no momento.</td></tr>';
    const html = '<div class="a4">' +
      '<div class="a4-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div class="a4-company"><strong>' + U.esc(cfg.shop) + '</strong>Relatório Executivo do Turno • SGQ 3.0<br/>Emitido em ' + U.isoBR(U.todayISO()) + ' às ' + U.nowHM() + '</div></div>' +
      '<h1>Resumo Executivo da Produção &amp; Qualidade</h1>' +
      '<div class="a4-sub">Responsável: ' + U.esc(Store.session ? Store.session.label : 'Qualidade / Liderança') + '</div>' +
      '<div class="a4-kv">' +
        '<div><span>Produção / Meta</span><b>' + U.fmt(d.prod, 0) + ' / ' + U.fmt(d.meta, 0) + ' pçs (' + U.fmt(d.progress, 1) + '%)</b></div>' +
        '<div><span>Refugo Acumulado</span><b>' + U.fmt(d.ref, 0) + ' pçs (' + U.fmt(d.refPct, 2) + '%)</b></div>' +
        '<div><span>Paradas / Disponib.</span><b>' + U.fmtMin(d.down) + ' (' + U.fmt(d.avail, 1) + '%)</b></div>' +
        '<div><span>Em Produção</span><b>' + d.emProd + ' de ' + s.machines.length + ' injetoras</b></div>' +
        '<div><span>Aguardando Laudo</span><b>' + d.awaiting.length + ' OP(s)</b></div>' +
        '<div><span>RNCs Abertas</span><b>' + d.openRncs.length + ' registro(s)</b></div>' +
      '</div>' +
      '<h2>1. Situação das 11 Injetoras (M01–M11)</h2>' +
      '<table><thead><tr><th>Máquina</th><th>OP</th><th>Peça</th><th>Produção / Meta</th><th>Refugo</th><th>Paradas</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h2>2. RNCs em Aberto (' + d.openRncs.length + ')</h2>' +
      '<table><thead><tr><th>ID</th><th>Máq.</th><th>Gravidade</th><th>Descrição</th><th>Status</th></tr></thead><tbody>' + rncRows + '</tbody></table>' +
      '<div class="a4-sign"><div>Qualidade / SGQ</div><div>Liderança de Produção</div><div>Diretoria / Gerência</div></div>' +
      '<div class="a4-foot"><span>Plasmoto SGQ 3.0 Integrado</span><span>' + U.isoBR(U.todayISO()) + ' ' + U.nowHM() + '</span></div>' +
    '</div>';
    U.printHTML('Resumo do Turno — Plasmoto SGQ', html);
  }

  V.mount = function (root) {
    const tbody = root.querySelector('#dashMachines');
    if (tbody) {
      function openMachineRow(tr) {
        const mid = tr.getAttribute('data-mid');
        if (!Store.session) App.openLoginModal(mid);
        else if (Store.session.role === 'OPERADOR') App.go('#/fabrica/' + Store.session.machineId);
        else if (Store.canAccess('fabrica')) App.go('#/fabrica/' + mid);
        else App.openLoginModal(mid);
      }
      tbody.addEventListener('click', function (e) {
        const tr = e.target.closest('tr[data-mid]');
        if (!tr) return;
        openMachineRow(tr);
      });
      tbody.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const tr = e.target.closest('tr[data-mid]');
        if (!tr) return;
        e.preventDefault();
        openMachineRow(tr);
      });
    }
    root.addEventListener('click', function (e) {
      const lg = e.target.closest('[data-login-target]');
      if (lg) {
        App.openLoginModal(lg.getAttribute('data-login-target'), lg.getAttribute('data-login-next') || '');
        return;
      }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.getAttribute('data-act'), id = b.getAttribute('data-id');
      if (act === 'laudo') App.openLaudoModal(id);
      else if (act === 'open-pins') App.openPinsDirectoryModal();
      else if (act === 'toggle-pins') { pinsRevealed = !pinsRevealed; App.refresh(); }
      else if (act === 'print-summary') printShiftSummaryA4();
      else if (act === 'goto-machine') App.go('#/fabrica/' + id);
      else if (act === 'goto-rnc') App.go('#/rnc');
      else if (act === 'goto-os') App.go('#/moldes/os');
      else if (act === 'goto-fabrica') {
        if (Store.session && Store.session.role === 'OPERADOR' && Store.session.machineId) App.go('#/fabrica/' + Store.session.machineId);
        else App.go('#/fabrica');
      }
      else if (act === 'tv') App.openTv();
      else if (act === 'install-app') App.triggerInstallApp();
      else if (act === 'login') App.openLoginModal();
      else if (act === 'sync') {
        b.setAttribute('aria-busy', 'true');
        b.disabled = true;
        Promise.resolve(Cloud.syncAll(false)).finally(function () {
          b.setAttribute('aria-busy', 'false');
          b.disabled = false;
        });
      }
      else if (act === 'ctx-all') { Store.state.ctxMachineId = 'all'; Store.commit(); }
    });
  };

  App.register(V);
})();
