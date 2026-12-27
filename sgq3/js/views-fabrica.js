/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-fabrica.js
   Fábrica completa (Tablets M01–M11 + Fluxo real 4 etapas):
   1) Aguardando Molde (Trocador PIN 5555)
   2) Aguardando Regulagem (Regulador PIN 5555 + Try-Out + Ficha Técnica)
   3) Aguardando Qualidade (Liberação 1ª Peça PIN 9999)
   4) Em Produção (Operador PIN 1001–1011: apontamento, refugo, paradas, POP)
   5) Aguardando Laudo (Finalização OP -> Laudo A4 Qualidade)
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;
  let filter = 'todas';
  let search = '';
  let swInterval = null;
  let waitInterval = null;
  let popInlineTimer = null;
  let popInlineIdx = 0;
  let popInlineAuto = true;
  let popInlineKey = '';
  let quickLockUntil = 0;

  const STOP_REASONS = ['Setup / troca de molde', 'Regulagem de processo', 'Limpeza de máquina', 'Falta de matéria-prima / estufa', 'Manutenção corretiva', 'Troca de cor / purga', 'Ajuste de moinho', 'Refeição / intervalo', 'Outros'];
  const MOINHO_OPTS = ['Desligado (aguarda tomada)', 'Ligado', 'Ligado (moendo refugo)', 'Em pé de máquina (ABS)', 'Centro de moagem', 'Limpeza / troca de facas', 'Manutenção'];
  const REFUGO_TIPOS = Object.keys(D.refugoHints || {});

  const V = { id: 'fabrica', label: 'Fábrica', crumb: 'Operação', title: 'Fábrica', icon: 'factory' };
  function clearSw() { if (swInterval) { clearInterval(swInterval); swInterval = null; } }
  function clearWaitTimer() { if (waitInterval) { clearInterval(waitInterval); waitInterval = null; } }
  function clearPopTimer() { if (popInlineTimer) { clearInterval(popInlineTimer); popInlineTimer = null; } }
  function nowLabel() { return U.isoBR(U.todayISO()) + ' ' + U.nowHM(); }
  function swMs(t) { return (Number(t.elapsedMs) || 0) + (t.running ? Date.now() - (Number(t.startedAt) || Date.now()) : 0); }
  function popKey(m) { return D.popCatalog[m.beneficiamento] ? m.beneficiamento : 'Produto Final'; }

  function renderGuestPrompt() {
    clearSw();
    clearWaitTimer();
    clearPopTimer();
    return '' +
      '<div class="page-head"><div><h1>Fábrica &amp; Acessos por PIN</h1><p class="lead">Escolha sua função ou posto de máquina para autenticar com seu PIN.</p></div></div>' +
      '<div class="grid cols-3 mb-16">' +
        '<div class="card card-pad"><div class="icon-frame t-blue mb-12">' + U.icon('factory') + '</div><h3>Operador (M01–M11)</h3><p class="small muted mt-4">Acesso focado exclusivamente na sua máquina (apontamento de boas, refugo, paradas e POP), sem distrações.</p><button class="btn btn-primary btn-sm mt-12 w-100" type="button" data-login-target="M01">Entrar como Operador</button></div>' +
        '<div class="card card-pad"><div class="icon-frame t-amber mb-12">' + U.icon('wrench') + '</div><h3>Trocador &amp; Regulador</h3><p class="small muted mt-4">Setup / Troca de Molde (com abertura de OS para Ferramentaria) e Regulagem CLP + Fichas Técnicas.</p><div class="row gap-6 mt-12"><button class="btn btn-sm grow" type="button" data-login-target="TROCADOR">Trocador</button><button class="btn btn-sm btn-primary grow" type="button" data-login-target="REGULADOR">Regulador</button></div></div>' +
        '<div class="card card-pad"><div class="icon-frame t-sky mb-12">' + U.icon('box') + '</div><h3>Ferramentaria</h3><p class="small muted mt-4">Catálogo dos 302 moldes, etiquetas imprimíveis, mapa de prateleiras, Ordens de Serviço e movimentações.</p><button class="btn btn-sm btn-primary mt-12 w-100" type="button" data-login-target="FERRAMENTARIA" data-login-next="#/moldes">Entrar na Ferramentaria</button></div>' +
        '<div class="card card-pad"><div class="icon-frame t-violet mb-12">' + U.icon('drop') + '</div><h3>Controle de Borras</h3><p class="small muted mt-4">Pesagem de borra/pó, etiqueta SGQ, resumo WhatsApp e acompanhamento do Novo Ciclo.</p><button class="btn btn-sm btn-primary mt-12 w-100" type="button" data-login-target="BORRAS" data-login-next="#/utilitarios/borras">Entrar em Borras</button></div>' +
        '<div class="card card-pad"><div class="icon-frame t-amber mb-12">' + U.icon('calendar') + '</div><h3>Passagem de Turno</h3><p class="small muted mt-4">Conferência do turno das 11 injetoras e preenchimento oficial da Passagem de Turno.</p><button class="btn btn-sm btn-primary mt-12 w-100" type="button" data-login-target="PASSAGEM_TURNO" data-login-next="#/utilitarios/passagem">Entrar em Passagem</button></div>' +
        '<div class="card card-pad"><div class="icon-frame t-green mb-12">' + U.icon('shield') + '</div><h3>Qualidade &amp; Liderança</h3><p class="small muted mt-4">Acesso irrestrito a todas as abas, aprovações, RNCs, Laudos A4, Central da Qualidade e tabela de PINs.</p><button class="btn btn-sm btn-ok mt-12 w-100" type="button" data-login-target="QUALIDADE" data-login-next="#/geral">Entrar como Qualidade / Liderança</button></div>' +
      '</div>';
  }

  function filterDefs() {
    return [
      { key: 'todas', label: 'Todas', tone: '', test: function () { return true; } },
      { key: 'producao', label: 'Em produção', tone: 'ok', test: function (m) { return U.machineStatus(m).label === 'Em Produção'; } },
      { key: 'setup', label: 'Setup / Regulagem', tone: 'warn', test: function (m) { const w = m.workflowStage; return w === 'AGUARDANDO_SETUP' || w === 'AGUARDANDO_REGULAGEM' || w === 'AGUARDANDO_QUALIDADE'; } },
      { key: 'aguardando', label: 'Aguardando laudo', tone: 'info', test: function (m) { return Store.awaitingLaudo(m); } },
      { key: 'parada', label: 'Com parada', tone: 'warn', test: function (m) { return Store.downtime(m) > 0; } },
      { key: 'alerta', label: 'Alerta refugo', tone: 'danger', test: function (m) { return Store.isScrapAlert(m); } }
    ];
  }

  function machineCard(m) {
    const st = U.machineStatus(m), prog = Store.progress(m), sp = Store.scrapPct(m), down = Store.downtime(m);
    const rncs = Store.openRncs(m.id).length;
    const isWaitReg = Store.isWaitingReg(m);
    const waitMin = isWaitReg ? Store.waitRegMinutes(m) : 0;
    const waitCls = waitMin >= 10 ? 'b-danger' : waitMin >= 5 ? 'b-warn' : 'b-violet';
    const tone = prog >= 100 ? 't-green' : prog >= 60 ? 't-blue' : 't-amber';
    const isEmpty = m.workflowStage === 'AGUARDANDO_SETUP';
    return '<div class="mcard t-' + (st.tone === 'red' ? 'red' : st.tone === 'sky' ? 'sky' : st.tone === 'violet' ? 'violet' : st.tone === 'amber' ? 'amber' : st.tone === 'green' ? 'green' : 'slate') + '" data-open="' + m.id + '" tabindex="0" role="link">' +
      '<div class="mcard-top">' +
        '<div class="mcard-id"><span class="mcard-code">' + m.id + '</span><div class="mcard-name"><strong>' + U.esc(m.shortName) + '</strong><span>' + (isEmpty ? 'Aguardando troca de molde' : 'OP ' + U.esc(m.op || '—') + ' • Molde ' + U.esc(m.molde || '—') + ' • ' + U.esc(m.tonnage || '') + 'T') + '</span></div></div>' +
        '<span class="badge ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span>' +
      '</div>' +
      '<div class="mcard-op">' + U.icon('package', 'sm') + '<b class="mono">' + (isEmpty ? '—' : U.esc(m.peca || '—')) + '</b><span class="clip grow">' + (isEmpty ? 'Sem OP ativa' : U.esc(m.descricao || '')) + '</span></div>' +
      '<div class="mcard-prod">' +
        '<div class="prog-line"><div class="prog ' + tone + '"><i style="width:' + U.clamp(prog, 0, 100).toFixed(1) + '%"></i></div><b>' + U.fmt(prog, 1) + '%</b></div>' +
        '<div class="mcard-nums"><span>Produzido <b>' + U.fmt(m.prod, 0) + '</b> / ' + U.fmt(m.meta, 0) + ' pçs</span><span>Refugo <b style="color:' + (Store.isScrapAlert(m) ? 'var(--danger)' : sp > 0 ? 'var(--warn)' : 'var(--text)') + '">' + U.fmt(m.refugo, 0) + '</b> (' + U.fmt(sp, 2) + '%)</span></div>' +
      '</div>' +
      '<div class="mcard-foot">' +
        '<div class="mcard-tags">' +
          (isWaitReg ? '<span class="badge ' + waitCls + '">' + U.icon('clock') + 'Espera Reg.: ' + waitMin + ' min</span>' : '') +
          (down > 0 ? '<span class="badge b-warn">' + U.icon('pause') + U.fmtMin(down) + '</span>' : '') +
          (rncs > 0 ? '<span class="badge b-danger">' + U.icon('alert') + rncs + ' RNC</span>' : '') +
          (m.lastOperator ? '<span class="badge b-slate">' + U.icon('user') + U.esc(m.lastOperator) + '</span>' : '') +
          (m.beneficiamento && m.beneficiamento !== 'Produto Final' ? '<span class="badge b-violet">' + U.icon('image') + U.esc(m.beneficiamento) + '</span>' : '') +
        '</div>' +
        '<span class="tiny muted nowrap">' + U.icon('drop', 'sm') + ' ' + U.esc((m.moinho || '').split(' (')[0]) + '</span>' +
      '</div></div>';
  }

  function renderList() {
    clearSw();
    const sess = Store.session;
    if (!sess) return renderGuestPrompt();
    if (sess.role === 'OPERADOR' && sess.machineId) return renderDetail(sess.machineId);

    const s = Store.state, defs = filterDefs(), all = s.machines;
    const counts = {}; defs.forEach(function (d) { counts[d.key] = all.filter(d.test).length; });
    const active = defs.find(function (d) { return d.key === filter; }) || defs[0];
    const q = search.trim().toLowerCase();
    const list = all.filter(active.test).filter(function (m) {
      if (!q) return true;
      return [m.id, m.shortName, m.op, m.peca, m.descricao, m.mp, m.molde, m.lastOperator].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    const chips = defs.map(function (d) {
      return '<button type="button" class="chip' + (d.key === filter ? ' active' : '') + (d.tone ? ' tone-' + d.tone : '') + '" data-filter="' + d.key + '">' + (d.tone ? '<span class="dot"></span>' : '') + U.esc(d.label) + '<span class="n">' + counts[d.key] + '</span></button>';
    }).join('');

    return '' +
      '<div class="page-head">' +
        '<div><h1>Fábrica — Injetoras M01–M11 <span class="badge b-brand">' + U.esc(sess.label) + '</span></h1><p class="lead">Fluxo integrado: Trocador (Setup) → Regulador (CLP/Try-Out) → Qualidade (Liberação) → Operador (Produção/Paradas) → Laudo A4.</p></div>' +
        '<div class="page-actions">' +
          (Store.isFullAccess() ? '<button class="btn" type="button" data-act="export-csv">' + U.icon('download') + 'CSV</button><button class="btn btn-primary" type="button" data-act="nova-rnc">' + U.icon('alert') + 'Abrir RNC</button>' : '') +
          '<button class="btn" type="button" data-act="switch-pin">' + U.icon('user') + 'Trocar PIN</button>' +
        '</div>' +
      '</div>' +
      '<div class="card card-pad mb-16"><div class="toolbar">' +
        '<div class="search-box">' + U.icon('search') + '<input class="input" id="fabSearch" type="search" placeholder="Buscar máquina, OP, peça, molde, operador ou MP…" value="' + U.esc(search) + '" /></div>' +
        '<div class="chips">' + chips + '</div>' +
      '</div></div>' +
      (list.length
        ? '<div class="mach-grid">' + list.map(machineCard).join('') + '</div>'
        : '<div class="card card-pad">' + U.empty('search', 'Nenhuma injetora encontrada', 'Limpe os filtros para ver todas as máquinas.', '<button class="btn btn-sm mt-8" type="button" data-act="clear-filters">Limpar filtros</button>') + '</div>');
  }

  /* ---------- STEPPER DE 5 ETAPAS REAIS ---------- */
  function stepperHTML(m) {
    const wg = String(m.workflowStage || 'LIBERADA').toUpperCase();
    const steps = [
      { key: 'AGUARDANDO_SETUP', title: '1. Trocador', desc: 'Troca de molde' },
      { key: 'AGUARDANDO_REGULAGEM', title: '2. Regulador', desc: 'CLP / Try-Out' },
      { key: 'AGUARDANDO_QUALIDADE', title: '3. Qualidade', desc: 'Libera 1ª peça' },
      { key: 'EM_PRODUCAO', title: '4. Operador', desc: 'Em produção' },
      { key: 'AGUARDANDO_LAUDO', title: '5. Laudo A4', desc: 'Encerramento' }
    ];
    let curIdx = 3;
    if (wg === 'AGUARDANDO_SETUP') curIdx = 0;
    else if (wg === 'AGUARDANDO_REGULAGEM') curIdx = 1;
    else if (wg === 'AGUARDANDO_QUALIDADE') curIdx = 2;
    else if (wg === 'AGUARDANDO_LAUDO') curIdx = 4;
    else curIdx = 3;
    return '<div class="stepper">' + steps.map(function (st, i) {
      const cls = i < curIdx ? 'done' : i === curIdx ? 'current' : '';
      return '<div class="step ' + cls + '"><div class="step-top"><span class="step-num">' + (i < curIdx ? U.icon('check', 'sm') : (i + 1)) + '</span>' + (i < steps.length - 1 ? '<span class="step-line"></span>' : '') + '</div>' +
        '<div class="step-title">' + st.title + '</div><div class="step-desc">' + st.desc + '</div></div>';
    }).join('') + '</div>';
  }

  function renderDetail(id) {
    const sess = Store.session;
    if (!sess) return renderGuestPrompt();
    if (sess.role === 'OPERADOR' && sess.machineId && sess.machineId !== id) id = sess.machineId;

    const s = Store.state, m = Store.machine(id);
    if (!m) return '<div class="card card-pad">' + U.empty('factory', 'Máquina não encontrada', '', '<a class="btn btn-primary mt-8" href="#/fabrica">Voltar</a>') + '</div>';

    const role = sess.role;
    const isFull = Store.isFullAccess();
    const isTroc = role === 'TROCADOR' || isFull;
    const isReg = role === 'REGULADOR' || isFull;
    const isOp = role === 'OPERADOR' || isFull;
    const st = U.machineStatus(m), sheet = Store.sheetByMachine(m.id), openRncs = Store.openRncs(m.id);
    const prog = Store.progress(m), sp = Store.scrapPct(m), alerta = Store.isScrapAlert(m), down = Store.downtime(m), avail = Store.availability(m);
    const wg = String(m.workflowStage || 'LIBERADA').toUpperCase();
    const canProduce = !m.bloqueadaSgq && (wg === 'LIBERADA' || wg === 'EM_PRODUCAO') && m.status !== 'Produção Finalizada';
    const pop = D.popCatalog[popKey(m)];
    const refTone = prog >= 100 ? 't-green' : prog >= 60 ? 't-blue' : 't-amber';
    const swText = U.duration(Math.floor(swMs(m.timer || {}) / 1000));
    const saldo = (Number(m.prod) || 0) - (Number(m.meta) || 0);

    let alerts = '';
    if (m.bloqueadaSgq) {
      alerts += '<div class="alert danger mb-12">' + U.icon('shield') + '<div class="grow"><strong>Máquina bloqueada pelo SGQ.</strong><div class="small" style="opacity:.9">Aguardando liberação da Qualidade/Liderança.</div></div>' +
        (isFull ? '<div class="alert-actions"><button class="btn btn-sm btn-ok" type="button" data-act="liberar-qualidade">' + U.icon('unlock') + 'Liberar Produção</button></div>' : '') + '</div>';
    }
    if (wg === 'AGUARDANDO_SETUP') {
      alerts += '<div class="alert warn mb-12">' + U.icon('wrench') + '<div class="grow"><strong>Etapa 1/3 — Aguardando Trocador de Molde.</strong><div class="small">Monte o molde na injetora, informe os dados da nova OP e conclua o setup para liberar ao Regulador.</div></div></div>';
    } else if (wg === 'AGUARDANDO_REGULAGEM') {
      const waitSec = Store.waitRegSeconds(m);
      const waitMin = Store.waitRegMinutes(m);
      const waitingLive = Store.isWaitingReg(m);
      const waitAlertTone = waitingLive ? (waitMin >= 10 ? 'danger' : waitMin >= 5 ? 'warn' : 'violet') : 'violet';
      const waitText = waitingLive
        ? ' • Tempo ocioso aguardando Regulador: <strong class="mono" id="waitRegDisplay">' + U.duration(waitSec) + '</strong>'
        : (Number(m.esperaRegMin) > 0 ? ' • Espera registrada: <strong class="mono">' + U.fmtMin(m.esperaRegMin) + '</strong> (Regulagem iniciada)' : '');
      alerts += '<div class="alert ' + waitAlertTone + ' mb-12">' + U.icon(waitingLive ? 'clock' : 'sliders') + '<div class="grow"><strong>Etapa 2/3 — ' + (waitingLive ? 'Aguardando Regulador de Processo.' : 'Regulagem em andamento.') + '</strong><div class="small">Ajuste o painel CLP (ou consulte a Ficha Técnica) e conclua a regulagem para chamar a Qualidade.' + waitText + '</div></div>' +
        (isReg ? '<div class="alert-actions">' + (waitingLive ? '<button class="btn btn-sm btn-ok" type="button" data-act="start-regulagem">' + U.icon('play') + 'Iniciar Regulagem</button>' : '') + '<button class="btn btn-sm btn-violet" type="button" data-act="tryout">Modo Try-Out</button><button class="btn btn-sm btn-primary" type="button" data-act="finish-regulagem">Concluir Regulagem → Qualidade</button></div>' : '') + '</div>';
    } else if (wg === 'AGUARDANDO_QUALIDADE') {
      alerts += '<div class="alert info mb-12">' + U.icon('shield') + '<div class="grow"><strong>Etapa 3/3 — Aguardando Liberação da Qualidade (1ª Peça).</strong><div class="small">Regulagem concluída. A Qualidade deve validar a primeira peça para liberar apontamentos do Operador.</div></div>' +
        (isFull ? '<div class="alert-actions"><button class="btn btn-sm btn-ok" type="button" data-act="liberar-qualidade">' + U.icon('check') + 'Aprovar 1ª Peça e Liberar</button></div>' : '') + '</div>';
    } else if (Store.awaitingLaudo(m)) {
      alerts += '<div class="alert info mb-12">' + U.icon('file') + '<div class="grow"><strong>Produção Finalizada — Aguardando Laudo de Encerramento.</strong><div class="small">Emita o laudo A4 para arquivar a OP e liberar a máquina para nova troca de molde.</div></div>' +
        (isFull ? '<div class="alert-actions"><button class="btn btn-sm btn-primary" type="button" data-act="laudo">' + U.icon('file') + 'Emitir Laudo A4</button></div>' : '') + '</div>';
    }
    if (alerta && isFull) {
      alerts += '<div class="alert danger mb-12">' + U.icon('alert') + '<div class="grow"><strong>Refugo acima do limite: ' + U.fmt(sp, 2) + '%</strong> (' + U.fmt(m.refugo, 0) + ' pçs • limite ' + U.fmt(s.config.refugoLimitPct, 1) + '%)</div><div class="alert-actions"><button class="btn btn-sm btn-danger" type="button" data-act="rnc">Abrir RNC</button></div></div>';
    }

    /* ----- Bloco de Trocador de Molde (Etapa 1/3) ----- */
    const trocadorCard = isTroc
      ? '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('wrench') + 'Troca de Molde / Setup (Etapa 1/3)</h3><p class="card-sub">Informe molde, OP, peça e meta para iniciar o ciclo e passar para o Regulador.</p></div><span class="badge b-warn">Trocador</span></div>' +
        '<div class="card-b"><form id="setupForm" class="form-grid cols-2f">' +
          '<div class="field"><label for="stMolde">Nº do Molde *</label><input class="input mono" id="stMolde" value="' + U.esc(m.molde || '') + '" placeholder="Ex.: 277" /></div>' +
          '<div class="field"><label for="stOp">Nº da OP *</label><input class="input mono" id="stOp" value="' + U.esc(m.op || '') + '" placeholder="Ex.: 44715" /></div>' +
          '<div class="field"><label for="stPeca">Código da Peça *</label><input class="input mono" id="stPeca" value="' + U.esc(m.peca || '') + '" placeholder="Ex.: C1237A" /></div>' +
          '<div class="field"><label for="stMeta">Meta da OP (pçs) *</label><input class="input mono" id="stMeta" type="number" min="1" value="' + U.esc(m.meta || 1000) + '" /></div>' +
          '<div class="field full"><label for="stDesc">Descrição (auto-preenchida pelo catálogo BOM)</label><input class="input" id="stDesc" value="' + U.esc(m.descricao || '') + '" /></div>' +
          '<div class="field"><label for="stMp">Matéria-Prima</label><input class="input" id="stMp" value="' + U.esc(m.mp || '') + '" /></div>' +
          '<div class="field"><label for="stSetupMin">Tempo de troca (min)</label><input class="input mono" id="stSetupMin" type="number" min="0" value="' + Math.max(0, Math.round(swMs(m.timer || {}) / 60000)) + '" /></div>' +
          '<div class="field full"><button class="btn btn-primary w-100" type="submit">' + U.icon('check') + 'Concluir Troca de Molde → Enviar para Regulador</button></div>' +
        '</form></div></div>'
      : '';

    /* ----- Bloco de Regulagem (Etapa 2/3) ----- */
    const waitLiveCard = Store.isWaitingReg(m);
    const waitCardMin = Store.waitRegMinutes(m);
    const waitCardHtml = (waitLiveCard || Number(m.esperaRegMin) > 0)
      ? '<div class="alert ' + (waitLiveCard ? (waitCardMin >= 10 ? 'danger' : waitCardMin >= 5 ? 'warn' : 'info') : 'ok') + ' mb-12">' +
          U.icon('clock') +
          '<div class="grow"><strong>' + (waitLiveCard ? 'Tempo ocioso (Troca → Regulador) rodando:' : 'Espera Troca → Regulador registrada:') + '</strong> ' +
          '<span class="mono strong" ' + (waitLiveCard ? 'id="waitRegCardDisplay"' : '') + '>' + U.duration(Store.waitRegSeconds(m)) + '</span>' +
          (waitLiveCard ? '<div class="small">Clique em <b>Iniciar Regulagem</b> ao chegar na máquina para encerrar o tempo ocioso automaticamente.</div>' : '<div class="small">Total gravado nas paradas do turno e no laudo da OP: <b>' + U.fmtMin(m.esperaRegMin) + '</b>.</div>') +
          '</div>' +
          (waitLiveCard ? '<div class="alert-actions"><button class="btn btn-sm btn-ok" type="button" data-act="start-regulagem">' + U.icon('play') + 'Iniciar Regulagem</button></div>' : '') +
        '</div>'
      : '';
    const reguladorCard = isReg
      ? '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('sliders') + 'Regulagem de Processo (Etapa 2/3)</h3><p class="card-sub">Registre tempo de regulagem, peças de partida/try-out, consulte a Ficha Técnica e acione a Qualidade.</p></div><span class="badge b-violet">Regulador</span></div>' +
        '<div class="card-b">' + waitCardHtml + '<div class="form-grid cols-2f">' +
          '<div class="field"><label for="regMin">Tempo de regulagem (min)</label><input class="input mono" id="regMin" type="number" min="0" value="' + Math.max(0, Math.round(swMs(m.timer || {}) / 60000)) + '" /></div>' +
          '<div class="field"><label for="regRef">Refugo de regulagem / purga (pçs)</label><input class="input mono" id="regRef" type="number" min="0" value="0" /></div>' +
          '<div class="field full"><label for="regObs">Ações técnicas aplicadas no CLP</label><input class="input" id="regObs" placeholder="Ex.: carregada receita Padrão Ouro, estabilizado colchão 5,5 mm…" /></div>' +
        '</div><div class="row wrap gap-8 mt-12">' +
          '<button class="btn btn-primary grow" type="button" data-act="finish-regulagem">' + U.icon('check') + 'Concluir Regulagem → Chamar Qualidade</button>' +
          '<button class="btn btn-violet" type="button" data-act="tryout">Registrar Try-Out</button>' +
          '<button class="btn" type="button" data-act="sheet">' + U.icon('book') + 'Abrir Ficha Técnica</button>' +
        '</div></div></div>'
      : '';

    /* ----- Bloco de Produção (Operador / Qualidade) ----- */
    const moldRef = s.molds.find(function (x) {
      if (m.molde && String(x.molde).trim() === String(m.molde).trim()) return true;
      if (m.peca && String(x.codigo || '').trim().toUpperCase() === String(m.peca).trim().toUpperCase()) return true;
      return false;
    });
    const pcaCxa = moldRef && Number(moldRef.pcaCxa) > 0 ? Math.round(Number(moldRef.pcaCxa)) : 0;
    const quickChips =
      '<div class="row wrap gap-6 mt-12">' +
        '<span class="tiny muted strong upper" style="margin-right:2px">Soma rápida:</span>' +
        (pcaCxa > 0 ? '<button type="button" class="btn btn-xs btn-ok" data-qadd="' + pcaCxa + '">' + U.icon('package', 'sm') + '+1 Caixa (' + pcaCxa + ' pçs)</button>' : '') +
        '<button type="button" class="btn btn-xs" data-qadd="10">+10</button>' +
        '<button type="button" class="btn btn-xs" data-qadd="50">+50</button>' +
        '<button type="button" class="btn btn-xs" data-qadd="100">+100</button>' +
        '<button type="button" class="btn btn-xs btn-ghost" data-qadd="0">Zerar</button>' +
      '</div>';

    const prodCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('target') + 'Produção da OP ' + U.esc(m.op || '—') + '</h3><p class="card-sub">' + U.esc(m.peca || '—') + ' — ' + U.esc(m.descricao || 'Sem descrição') + '</p></div>' +
        '<span class="badge lg ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span></div>' +
        '<div class="card-b">' +
          '<div class="prog-line mb-12"><div class="prog xl ' + refTone + '"><i style="width:' + U.clamp(prog, 0, 100).toFixed(1) + '%"></i></div><b style="font-size:16px;min-width:58px">' + U.fmt(prog, 1) + '%</b></div>' +
          '<div class="stat-grid">' +
            '<div class="stat"><div class="stat-label">Meta da OP</div><div class="stat-value">' + U.fmt(m.meta, 0) + '<small>pçs</small></div></div>' +
            '<div class="stat"><div class="stat-label">Produzido</div><div class="stat-value" style="color:var(--ok)">' + U.fmt(m.prod, 0) + '<small>pçs</small></div></div>' +
            '<div class="stat"><div class="stat-label">Refugo</div><div class="stat-value" style="color:' + (alerta ? 'var(--danger)' : sp > 0 ? 'var(--warn)' : 'var(--text)') + '">' + U.fmt(m.refugo, 0) + '<small>pçs</small></div><div class="stat-sub">' + U.fmt(sp, 2) + '% da base</div></div>' +
            '<div class="stat"><div class="stat-label">Saldo p/ meta</div><div class="stat-value" style="color:' + (saldo >= 0 ? 'var(--ok)' : 'var(--text)') + '">' + (saldo > 0 ? '+' : '') + U.fmt(saldo, 0) + '<small>pçs</small></div></div>' +
          '</div>' +
          (!isOp ? '' : (!canProduce
            ? '<div class="alert info mt-16">' + U.icon('lock') + '<div><strong>Apontamentos de produção bloqueados nesta etapa (' + U.esc(st.label) + ').</strong> Conclua o fluxo de liberação para apontar peças.</div></div>'
            : quickChips +
              '<form id="quickForm" class="quick-form mt-12" autocomplete="off">' +
                '<div class="field narrow"><label for="qBoas">+ Peças boas</label><input class="input mono" id="qBoas" type="number" min="0" step="1" inputmode="numeric" placeholder="0" /></div>' +
                '<div class="field narrow"><label for="qRef">+ Refugo</label><input class="input mono" id="qRef" type="number" min="0" step="1" inputmode="numeric" placeholder="0" /></div>' +
                '<div class="field"><label for="qTipo">Motivo do refugo</label><select class="select" id="qTipo">' + REFUGO_TIPOS.map(function (t) { return '<option value="' + U.esc(t) + '"' + (/Rebarba/.test(t) ? ' selected' : '') + '>' + U.esc(t) + '</option>'; }).join('') + '</select></div>' +
                '<button class="btn btn-primary" type="submit" id="btnQuickSubmit">' + U.icon('plus') + 'Lançar apontamento</button>' +
              '</form>' +
              '<div class="row between wrap mt-12"><span class="hint">Operador atual: <strong>' + U.esc(m.lastOperator || sess.operatorName) + '</strong></span><button class="btn btn-sm btn-warn" type="button" data-act="finalizar">' + U.icon('flag') + 'Finalizar OP (Enviar p/ Laudo)</button></div>')) +
        '</div></div>';

    /* ----- Paradas do Turno ----- */
    const paradas = (m.paradasTurno || []).slice().reverse();
    const paradasCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('clock') + 'Paradas do turno</h3><p class="card-sub">' + U.fmtMin(down) + ' acumuladas • disponibilidade ' + U.fmt(avail, 1) + '%</p></div>' +
        (isOp ? '<button class="btn btn-sm btn-primary" type="button" data-act="add-stop">' + U.icon('plus') + 'Registrar parada</button>' : '') + '</div>' +
        '<div class="card-b">' + (paradas.length
          ? '<div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Hora</th><th>Motivo</th><th class="num">Min</th><th>Responsável</th><th>Obs.</th>' + (isFull ? '<th></th>' : '') + '</tr></thead><tbody>' +
              paradas.map(function (p, i) {
                return '<tr><td class="mono">' + U.esc(p.hora || '—') + '</td><td>' + U.esc(p.motivo) + '</td><td class="num mono">' + U.fmt(p.minutos, 0) + '</td><td>' + U.esc(p.responsavel || '—') + '</td><td class="small muted">' + U.esc(p.obs || '—') + '</td>' +
                  (isFull ? '<td class="right"><button class="icon-btn sm danger" type="button" data-del-stop="' + U.esc(p.id || i) + '" title="Excluir parada" aria-label="Excluir parada">' + U.icon('trash') + '</button></td>' : '') + '</tr>';
              }).join('') + '</tbody></table></div>'
          : U.empty('clock', 'Sem paradas neste turno', 'Registre qualquer parada para atualizar a disponibilidade e o OEE.')) +
      '</div></div>';

    /* ----- Histórico da OP ----- */
    const opHist = (m.opHistory || []).slice(0, 12);
    const histCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('history') + 'Histórico da OP &amp; Ações</h3><p class="card-sub">Logins, setup, regulagem, liberações, apontamentos e ocorrências desta injetora.</p></div></div>' +
        '<div class="card-b">' + (opHist.length
          ? '<div class="timeline">' + opHist.map(function (h) {
              return '<div class="tl-item t-blue"><span class="tl-dot"></span><div class="tl-main"><div class="tl-head"><span class="tl-title">' + U.esc(h.tipo || 'AÇÃO') + (h.op ? ' • OP ' + U.esc(h.op) : '') + '</span><span class="tl-time">' + U.esc(h.dataHora || '') + '</span></div><div class="tl-desc">' + U.esc(h.acao || '') + ' <span class="faint">— ' + U.esc(h.responsavel || '') + '</span></div></div></div>';
            }).join('') + '</div>'
          : U.empty('history', 'Sem histórico registrado', 'As ações do turno aparecerão aqui.')) + '</div></div>';

    /* ----- Coluna Direita: Fluxo + Cronômetro + Gestão SGQ + POP ----- */
    const flowCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('flag') + 'Fluxo da OP (5 Etapas)</h3></div></div>' +
        '<div class="card-b">' + stepperHTML(m) +
        (isFull ? '<hr class="divider" /><div class="row wrap gap-6">' +
          '<button class="btn btn-sm btn-ok grow" type="button" data-act="liberar-qualidade">' + U.icon('unlock') + 'Liberar Produção</button>' +
          '<button class="btn btn-sm btn-danger" type="button" data-act="toggle-block">' + U.icon('shield') + (m.bloqueadaSgq ? 'Desbloquear' : 'Bloquear SGQ') + '</button>' +
          '<button class="btn btn-sm" type="button" data-act="laudo">' + U.icon('file') + 'Emitir Laudo</button>' +
          '<button class="btn btn-sm" type="button" data-act="new-op">' + U.icon('refresh') + 'Editar / Nova OP</button>' +
        '</div>' : '') + '</div></div>';

    const timer = m.timer || { running: false, elapsedMs: 0 };
    const swCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('timer') + 'Cronômetro (Setup / Regulagem)</h3></div>' +
        (timer.running ? '<span class="badge b-ok"><span class="pulse-dot"></span>Rodando</span>' : '<span class="badge b-slate">Pausado</span>') + '</div>' +
        '<div class="card-b"><div class="stopwatch' + (timer.running ? ' running' : '') + '" id="swDisplay">' + swText + '</div>' +
          '<div class="row gap-8" style="justify-content:center"><button class="btn ' + (timer.running ? 'btn-warn' : 'btn-primary') + '" type="button" data-act="sw-toggle">' + U.icon(timer.running ? 'pause' : 'play') + (timer.running ? 'Pausar' : 'Iniciar') + '</button><button class="btn" type="button" data-act="sw-reset">' + U.icon('rotate') + 'Zerar</button></div>' +
        '</div></div>';

    const benef = popKey(m);
    const adminCtxCard = isFull
      ? '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('sliders') + 'Configuração SGQ da Máquina</h3><p class="card-sub">Beneficiamento/POP, Moinho e Produção Estimada/Dia (exclusivo Qualidade/Liderança).</p></div></div>' +
        '<div class="card-b"><div class="form-grid">' +
          '<div class="field"><label for="cfgBenef">Beneficiamento / POP</label><select class="select" id="cfgBenef">' + Object.keys(D.popCatalog).map(function (k) { return '<option value="' + U.esc(k) + '"' + (k === benef ? ' selected' : '') + '>' + U.esc(k) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="cfgMoinho">Status do Moinho</label><select class="select" id="cfgMoinho">' + MOINHO_OPTS.concat(MOINHO_OPTS.indexOf(m.moinho) < 0 && m.moinho ? [m.moinho] : []).map(function (o) { return '<option' + (o === m.moinho ? ' selected' : '') + '>' + U.esc(o) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="cfgEstDia">Prod. Estimada / Dia</label><input class="input mono" id="cfgEstDia" type="number" min="0" value="' + U.esc(m.prodEstimadaDia || 0) + '" /></div>' +
          '<div class="field full"><label for="cfgObs">Observações</label><textarea class="textarea" id="cfgObs" rows="2">' + U.esc(m.obs || '') + '</textarea></div>' +
        '</div><button class="btn btn-sm btn-primary mt-12 w-100" type="button" data-act="save-cfg">' + U.icon('save') + 'Salvar configuração</button></div></div>'
      : '';

    const slidesN = pop && pop.slides ? pop.slides.length : 0;
    if (popInlineKey !== benef) { popInlineKey = benef; popInlineIdx = 0; popInlineAuto = true; }
    if (slidesN > 0 && popInlineIdx >= slidesN) popInlineIdx = 0;
    const curSlide = slidesN ? pop.slides[popInlineIdx] : null;
    const popCard =
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('image') + 'POP &amp; Beneficiamento</h3><p class="card-sub">' + U.esc(pop ? pop.code : '—') + '</p></div>' +
        '<span class="badge ' + (pop && !pop.pending ? 'b-brand' : 'b-warn') + '">' + (slidesN ? (popInlineAuto ? 'Auto • ' : '') + slidesN + ' slides' : 'Ativo') + '</span></div>' +
      '<div class="card-b">' +
        '<div class="pop-flow mb-12"><span class="pop-step done">' + U.icon('check') + 'Injeção</span>' + U.icon('chev-right', 'sm') + '<span class="pop-step active">' + U.esc(m.beneficiamento || 'Produto Final') + '</span>' + U.icon('chev-right', 'sm') + '<span class="pop-step">Estoque</span></div>' +
        (slidesN
          ? '<div class="slides mb-12">' +
              '<div class="slide-stage" style="min-height:180px;background:#05080f">' +
                '<img id="inlinePopImg" src="' + U.esc(curSlide.img) + '" alt="' + U.esc(curSlide.title || ('Slide ' + (popInlineIdx + 1))) + '" style="max-height:260px;object-fit:contain;width:100%" />' +
                (slidesN > 1 ? '<button class="slide-nav prev" type="button" id="inlinePopPrev" title="Slide anterior" aria-label="Slide anterior">' + U.icon('chev-left') + '</button>' +
                '<button class="slide-nav next" type="button" id="inlinePopNext" title="Próximo slide" aria-label="Próximo slide">' + U.icon('chev-right') + '</button>' : '') +
              '</div>' +
              '<div class="slide-cap"><span id="inlinePopTitle" class="strong clip">' + U.esc(curSlide.title || '') + '</span><span class="mono nowrap" id="inlinePopCount">' + (popInlineIdx + 1) + ' / ' + slidesN + '</span></div>' +
            '</div>'
          : '') +
        '<div class="stack gap-6">' +
          '<div class="row gap-6">' +
            (slidesN > 1 ? '<button class="btn btn-sm ' + (popInlineAuto ? 'btn-ok' : '') + '" type="button" id="inlinePopAuto" title="Alternar troca automática de slides" aria-label="' + (popInlineAuto ? 'Pausar slides automáticos' : 'Retomar slides automáticos') + '">' + U.icon(popInlineAuto ? 'pause' : 'play') + (popInlineAuto ? 'Auto ON' : 'Pausado') + '</button>' : '') +
            '<button class="btn btn-sm btn-primary grow" type="button" data-act="pop">' + U.icon('eye') + (slidesN ? 'Tela Cheia POP' : 'Abrir POP') + '</button>' +
          '</div>' +
          '<div class="row gap-6"><button class="btn btn-sm grow" type="button" data-play-vid="metalizacao">' + U.icon('video') + 'Vídeo Metal.</button>' +
          '<button class="btn btn-sm grow" type="button" data-play-vid="pintura">' + U.icon('video') + 'Vídeo Pintura</button></div>' +
        '</div>' +
      '</div></div>';

    const isOperatorOnly = role === 'OPERADOR';
    const leftStack = isOperatorOnly
      ? (prodCard + paradasCard)
      : ((role === 'TROCADOR' ? trocadorCard + prodCard : role === 'REGULADOR' ? reguladorCard + prodCard : prodCard + (isFull ? trocadorCard + reguladorCard : '')) + paradasCard + histCard);
    const rightStack = isOperatorOnly
      ? popCard
      : (flowCard + swCard + popCard + adminCtxCard);

    return '' +
      (isOperatorOnly
        ? '<div class="op-kiosk-bar mb-12">' +
            '<div class="row gap-8 wrap">' +
              '<button class="btn btn-sm" type="button" data-act="op-back">' + U.icon('arrow-left', 'sm') + 'Voltar (Resumo)</button>' +
              '<span class="badge lg b-brand">' + U.icon('user', 'sm') + 'Posto ativo: ' + U.esc(sess.label) + '</span>' +
            '</div>' +
            '<div class="row gap-8 wrap">' +
              '<button class="btn btn-sm' + (App.isFullscreen && App.isFullscreen() ? ' btn-primary' : '') + '" type="button" data-act="op-fullscreen">' + U.icon(App.isFullscreen && App.isFullscreen() ? 'minimize' : 'maximize', 'sm') + '<span>' + (App.isFullscreen && App.isFullscreen() ? 'Sair Tela Cheia' : 'Tela Cheia') + '</span></button>' +
              '<button class="btn btn-sm btn-danger" type="button" data-act="op-logout">' + U.icon('logout', 'sm') + 'Deslogar</button>' +
            '</div>' +
          '</div>'
        : '<a class="back-link" href="#/fabrica">' + U.icon('arrow-left', 'sm') + 'Voltar para lista de máquinas</a>') +
      '<div class="mach-hero">' +
        '<div class="mach-hero-main"><div class="mach-hero-code">' + m.id + '</div><div><h1>' + U.esc(m.shortName) + ' <span class="badge lg ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span></h1>' +
          '<div class="lead">OP <strong class="mono">' + U.esc(m.op || '—') + '</strong> • Peça <strong class="mono">' + U.esc(m.peca || '—') + '</strong> — ' + U.esc(m.descricao || '') + '</div>' +
          '<div class="row wrap gap-6 mt-8"><span class="pill-note">' + U.icon('box', 'sm') + 'Molde ' + U.esc(m.molde || '—') + '</span><span class="pill-note">' + U.icon('layers', 'sm') + U.esc(m.mp || '—') + '</span><span class="pill-note">' + U.icon('user', 'sm') + U.esc(sess.label) + '</span></div></div></div>' +
        '<div class="page-actions">' +
          (Store.canOpenMoldOs() ? '<button class="btn btn-warn" type="button" data-act="open-os-mold">' + U.icon('wrench') + 'Abrir OS Ferramentaria</button>' : '') +
          (Store.canAccess('ficha') ? '<button class="btn" type="button" data-act="sheet">' + U.icon('book') + 'Ficha Técnica</button>' : '') +
          '<button class="btn" type="button" data-act="pop">' + U.icon('image') + 'POP</button>' +
          (isFull ? '<button class="btn btn-danger" type="button" data-act="rnc">' + U.icon('alert') + 'Abrir RNC</button>' : '') +
        '</div>' +
      '</div>' +
      alerts +
      '<div class="grid g-3-2"><div class="stack gap-16">' + leftStack + '</div><div class="stack gap-16">' + rightStack + '</div></div>';
  }

  function openStopModal(m) {
    const body =
      '<div class="form-grid cols-2f">' +
        '<div class="field"><label for="stopMotivo">Motivo da parada *</label><select class="select" id="stopMotivo">' + STOP_REASONS.map(function (r) { return '<option>' + U.esc(r) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="stopMin">Duração (minutos) *</label><div class="input-group"><input class="input mono" id="stopMin" type="number" min="1" step="1" value="15" /><span class="addon">min</span></div></div>' +
        '<div class="field"><label for="stopHora">Hora</label><input class="input mono" id="stopHora" type="time" value="' + U.nowHM() + '" /></div>' +
        '<div class="field"><label for="stopResp">Responsável</label><input class="input" id="stopResp" value="' + U.esc(Store.session ? Store.session.operatorName : ('Operador ' + m.id)) + '" /></div>' +
        '<div class="field full"><label for="stopObs">Observação</label><input class="input" id="stopObs" placeholder="Detalhes da parada…" /></div>' +
      '</div>';
    U.modal({
      title: 'Registrar parada — ' + m.id, sub: m.shortName, icon: 'pause', size: 'md', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Registrar</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const motivo = el.querySelector('#stopMotivo').value;
          const min = Math.round(U.num(el.querySelector('#stopMin').value));
          if (!(min > 0)) { U.toast('Informe os minutos.', 'warn'); return; }
          const hora = el.querySelector('#stopHora').value || U.nowHM();
          const resp = el.querySelector('#stopResp').value.trim() || ('Operador ' + m.id);
          const obs = el.querySelector('#stopObs').value.trim();
          U.closeModal(true);
          m.paradasTurno = m.paradasTurno || [];
          m.paradasTurno.push({ id: U.uid('P'), hora: hora, minutos: min, motivo: motivo, responsavel: resp, obs: obs });
          m.lastUpdate = nowLabel();
          Store.addOpHistory(m, 'PARADA', '+' + min + ' min • ' + motivo, resp);
          Store.addEvent({ tipo: 'PARADA', maquina: m.id, op: m.op, peca: m.peca, detalhes: '+' + min + ' min • ' + motivo, responsavel: resp });
          Cloud.pushMachine(m);
          Store.commit();
          U.toast('Parada registrada em ' + m.id + '.', 'ok');
        });
      }
    });
  }

  function openNewOpModal(m) {
    const body =
      '<div class="form-grid cols-2f">' +
        '<div class="field"><label for="opNum">Número da OP *</label><input class="input mono" id="opNum" value="' + U.esc(m.op || '') + '" placeholder="Ex.: 44710" /></div>' +
        '<div class="field"><label for="opMeta">Meta da OP (pçs) *</label><input class="input mono" id="opMeta" type="number" min="1" value="' + (Number(m.meta) || 1000) + '" /></div>' +
        '<div class="field"><label for="opPeca">Código da peça *</label><input class="input mono" id="opPeca" value="' + U.esc(m.peca || '') + '" /></div>' +
        '<div class="field"><label for="opPeso">Peso (g)</label><input class="input mono" id="opPeso" type="number" step="0.1" value="' + (Number(m.pesoG) || 0) + '" /></div>' +
        '<div class="field full"><label for="opDesc">Descrição</label><input class="input" id="opDesc" value="' + U.esc(m.descricao || '') + '" /></div>' +
        '<div class="field"><label for="opMolde">Molde</label><input class="input mono" id="opMolde" value="' + U.esc(m.molde || '') + '" /></div>' +
        '<div class="field"><label for="opMp">Matéria-prima</label><input class="input" id="opMp" value="' + U.esc(m.mp || '') + '" /></div>' +
        '<div class="field full"><label class="check"><input type="checkbox" id="opZero" /> Zerar contadores (produzido, refugo e paradas) para iniciar nova OP</label></div>' +
      '</div>';
    U.modal({
      title: 'Editar / Nova OP — ' + m.id, sub: m.shortName, icon: 'refresh', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Salvar OP</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        $('#opPeca').addEventListener('change', function () {
          const info = Store.partInfo($('#opPeca').value);
          if (info) { if (info.desc) $('#opDesc').value = info.desc; if (info.mp) $('#opMp').value = info.mp; if (info.pesoG) $('#opPeso').value = info.pesoG; }
        });
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const op = $('#opNum').value.trim(), code = $('#opPeca').value.trim(), meta = Math.round(U.num($('#opMeta').value));
          if (!op || !code || !(meta > 0)) { U.toast('Preencha OP, código da peça e meta.', 'warn'); return; }
          const zero = $('#opZero').checked;
          U.closeModal(true);
          m.op = op; m.peca = code; m.descricao = $('#opDesc').value.trim(); m.meta = meta;
          m.molde = $('#opMolde').value.trim().replace(/^M-/, ''); m.mp = $('#opMp').value.trim(); m.pesoG = U.num($('#opPeso').value);
          if (zero) { m.prod = 0; m.refugo = 0; m.refugoLog = []; m.paradasTurno = []; m.status = 'Conforme'; m.workflowStage = 'LIBERADA'; m.bloqueadaSgq = false; }
          m.lastUpdate = nowLabel();
          Store.syncMoldMountsFromMachines();
          Store.addOpHistory(m, 'OP', (zero ? 'Nova OP ' : 'OP atualizada: ') + op + ' (' + code + ')', Store.session ? Store.session.label : 'Qualidade');
          Store.addEvent({ tipo: 'OP', maquina: m.id, op: op, peca: code, detalhes: (zero ? 'Nova OP iniciada' : 'OP atualizada') + ' • meta ' + U.fmt(meta, 0) + ' pçs' });
          Cloud.pushMachine(m);
          Store.commit();
          U.toast('OP ' + op + ' salva em ' + m.id + '.', 'ok');
        });
      }
    });
  }

  V.render = function (sub) { return sub ? renderDetail(String(sub).toUpperCase()) : renderList(); };

  V.mount = function (root, sub) {
    if (!Store.session) {
      root.addEventListener('click', function (e) {
        const b = e.target.closest('[data-login-target]');
        if (b) App.openLoginModal(b.getAttribute('data-login-target'));
      });
      return;
    }
    const targetId = sub ? String(sub).toUpperCase() : (Store.session.role === 'OPERADOR' ? Store.session.machineId : '');
    if (!targetId) {
      clearSw();
      root.addEventListener('click', function (e) {
        const f = e.target.closest('[data-filter]'); if (f) { filter = f.getAttribute('data-filter'); App.refresh(); return; }
        const c = e.target.closest('[data-open]'); if (c) { App.go('#/fabrica/' + c.getAttribute('data-open')); return; }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.getAttribute('data-act');
        if (act === 'clear-filters') { filter = 'todas'; search = ''; App.refresh(); }
        else if (act === 'nova-rnc') App.openRncModal({});
        else if (act === 'switch-pin') App.openLoginModal();
        else if (act === 'export-csv') {
          U.csv('plasmoto-fabrica-' + U.todayISO() + '.csv', ['Máquina', 'OP', 'Peça', 'Molde', 'Meta', 'Produzido', 'Refugo', 'Status', 'Operador'],
            Store.state.machines.map(function (m) { return [m.id, m.op, m.peca, m.molde, m.meta, m.prod, m.refugo, U.machineStatus(m).label, m.lastOperator || '']; }));
        }
      });
      const inp = root.querySelector('#fabSearch');
      if (inp) inp.addEventListener('input', U.debounce(function () { search = inp.value; App.refresh(); }, 250));
      return;
    }

    const m = Store.machine(targetId);
    if (!m) return;
    clearSw();
    clearWaitTimer();
    clearPopTimer();
    const curPop = D.popCatalog[popKey(m)];
    const curSlides = (curPop && curPop.slides) ? curPop.slides : [];
    if (curSlides.length > 0) {
      function showInlineSlide(n) {
        const imgEl = root.querySelector('#inlinePopImg');
        if (!imgEl) { clearPopTimer(); return; }
        popInlineIdx = (n + curSlides.length) % curSlides.length;
        const sl = curSlides[popInlineIdx];
        imgEl.src = sl.img;
        imgEl.alt = sl.title || ('Slide ' + (popInlineIdx + 1));
        const tEl = root.querySelector('#inlinePopTitle');
        if (tEl) tEl.textContent = sl.title || '';
        const cEl = root.querySelector('#inlinePopCount');
        if (cEl) cEl.textContent = (popInlineIdx + 1) + ' / ' + curSlides.length;
      }
      function startInlineAuto() {
        clearPopTimer();
        if (!popInlineAuto || curSlides.length <= 1) return;
        popInlineTimer = setInterval(function () {
          if (!document.body.contains(root) || !root.querySelector('#inlinePopImg')) { clearPopTimer(); return; }
          showInlineSlide(popInlineIdx + 1);
        }, 6000);
      }
      const prevBtn = root.querySelector('#inlinePopPrev');
      const nextBtn = root.querySelector('#inlinePopNext');
      const autoBtn = root.querySelector('#inlinePopAuto');
      if (prevBtn) prevBtn.addEventListener('click', function () { showInlineSlide(popInlineIdx - 1); startInlineAuto(); });
      if (nextBtn) nextBtn.addEventListener('click', function () { showInlineSlide(popInlineIdx + 1); startInlineAuto(); });
      if (autoBtn) autoBtn.addEventListener('click', function () {
        popInlineAuto = !popInlineAuto;
        autoBtn.classList.toggle('btn-ok', popInlineAuto);
        autoBtn.setAttribute('aria-label', popInlineAuto ? 'Pausar slides automáticos' : 'Retomar slides automáticos');
        autoBtn.innerHTML = U.icon(popInlineAuto ? 'pause' : 'play') + (popInlineAuto ? 'Auto ON' : 'Pausado');
        startInlineAuto();
      });
      startInlineAuto();
    }
    const cfgBenefEl = root.querySelector('#cfgBenef');
    if (cfgBenefEl) cfgBenefEl.addEventListener('change', function () {
      const nextBenef = cfgBenefEl.value;
      if (nextBenef === m.beneficiamento) return;
      m.beneficiamento = nextBenef;
      m.lastUpdate = nowLabel();
      popInlineKey = nextBenef;
      popInlineIdx = 0;
      popInlineAuto = true;
      Cloud.pushMachine(m);
      Store.commit();
      if (D.popCatalog[nextBenef] && (D.popCatalog[nextBenef].slides || []).length) {
        U.toast('POP "' + nextBenef + '" exibindo slides automaticamente.', 'ok');
      } else {
        U.toast('Beneficiamento atualizado para "' + nextBenef + '".', 'info');
      }
    });
    if (m.timer && m.timer.running) {
      swInterval = setInterval(function () {
        const el = document.querySelector('#swDisplay');
        if (!el) { clearSw(); return; }
        el.textContent = U.duration(Math.floor(swMs(m.timer) / 1000));
      }, 250);
    }
    if (Store.isWaitingReg(m)) {
      waitInterval = setInterval(function () {
        const el1 = document.querySelector('#waitRegDisplay');
        const el2 = document.querySelector('#waitRegCardDisplay');
        if (!el1 && !el2) { clearWaitTimer(); return; }
        const txt = U.duration(Store.waitRegSeconds(m));
        if (el1) el1.textContent = txt;
        if (el2) el2.textContent = txt;
      }, 1000);
    }

    const stPeca = root.querySelector('#stPeca');
    if (stPeca) stPeca.addEventListener('change', function () {
      const info = Store.partInfo(stPeca.value);
      if (info) {
        if (info.desc && root.querySelector('#stDesc')) root.querySelector('#stDesc').value = info.desc;
        if (info.mp && root.querySelector('#stMp')) root.querySelector('#stMp').value = info.mp;
      }
    });

    const setupForm = root.querySelector('#setupForm');
    if (setupForm) setupForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const molde = root.querySelector('#stMolde').value.trim().replace(/^M-/, '');
      const op = root.querySelector('#stOp').value.trim();
      const peca = root.querySelector('#stPeca').value.trim().toUpperCase();
      const meta = Math.round(U.num(root.querySelector('#stMeta').value));
      const min = Math.round(U.num(root.querySelector('#stSetupMin').value));
      if (!molde || !op || !peca || !(meta > 0)) { U.toast('Informe Molde, OP, Código da Peça e Meta.', 'warn'); return; }
      const info = Store.partInfo(peca) || {};
      m.molde = molde; m.op = op; m.peca = peca;
      m.descricao = root.querySelector('#stDesc').value.trim() || info.desc || '';
      m.mp = root.querySelector('#stMp').value.trim() || info.mp || '';
      m.pesoG = info.pesoG || m.pesoG || 0;
      m.meta = meta; m.prod = 0; m.refugo = 0; m.refugoLog = [];
      m.status = 'Aguardando Regulagem'; m.workflowStage = 'AGUARDANDO_REGULAGEM'; m.bloqueadaSgq = false;
      m.setupFimAt = new Date().toISOString();
      m.regulagemInicioAt = '';
      m.esperaRegMin = 0;
      m.timer = { running: false, elapsedMs: 0, startedAt: null }; m.lastUpdate = nowLabel();
      if (min > 0) {
        m.paradasTurno = m.paradasTurno || [];
        m.paradasTurno.push({ id: U.uid('P'), hora: U.nowHM(), minutos: min, motivo: 'Setup / troca de molde', responsavel: Store.session.label, obs: 'Molde ' + molde + ' • OP ' + op });
      }
      Store.syncMoldMountsFromMachines();
      Store.state.moldMovements.unshift({ id: Store.nextId('MOV-', Store.state.moldMovements, 3), molde: molde, tipo: 'Montagem', origem: 'Prateleira', destino: m.id, machineId: m.id, op: op, responsavel: Store.session.label, data: U.todayISO() + ' ' + U.nowHM(), obs: 'Setup concluído (' + min + ' min) para OP ' + op });
      Store.addOpHistory(m, 'SETUP', 'Troca de molde #' + molde + ' concluída (' + min + ' min) → enviado para Regulador', Store.session.label);
      Store.addEvent({ tipo: 'MOLDES', maquina: m.id, op: op, peca: peca, detalhes: 'Molde ' + molde + ' montado (' + min + ' min) • aguardando Regulador' });
      Cloud.pushMachine(m);
      Cloud.pushMoldesMovs();
      Store.commit();
      U.toast('Etapa 1/3 concluída! Máquina enviada para o Regulador.', 'ok');
    });

    const quick = root.querySelector('#quickForm');
    if (quick) quick.addEventListener('submit', function (e) {
      e.preventDefault();
      if (Date.now() < quickLockUntil) { U.toast('Aguarde um instante antes de lançar novamente.', 'info'); return; }
      const boas = Math.round(U.num(root.querySelector('#qBoas').value));
      const ref = Math.round(U.num(root.querySelector('#qRef').value));
      const tipo = root.querySelector('#qTipo').value;
      if (boas <= 0 && ref <= 0) { U.toast('Informe peças boas e/ou refugo.', 'warn'); return; }
      quickLockUntil = Date.now() + 1500;
      const btnSub = root.querySelector('#btnQuickSubmit');
      if (btnSub) { btnSub.disabled = true; btnSub.textContent = 'Registrado ✓'; }
      m.prod = (Number(m.prod) || 0) + boas;
      m.refugo = (Number(m.refugo) || 0) + ref;
      m.lastOperator = Store.session.operatorName || m.lastOperator;
      if (ref > 0) { m.refugoLog = m.refugoLog || []; m.refugoLog.push({ id: U.uid('rl'), hora: U.nowHM(), tipo: tipo, qtd: ref, responsavel: Store.session.label }); }
      m.lastUpdate = nowLabel();
      Store.addOpHistory(m, 'PRODUCAO', '+' + boas + ' boas, +' + ref + ' refugo' + (ref > 0 ? ' (' + tipo + ')' : ''), Store.session.label);
      Store.addEvent({ tipo: 'PRODUCAO', maquina: m.id, op: m.op, peca: m.peca, detalhes: 'Acumulado ' + U.fmt(m.prod, 0) + ' / ' + U.fmt(m.meta, 0) + ' pçs (' + U.fmt(m.refugo, 0) + ' refugo)' });
      Cloud.pushMachine(m);
      Store.commit();
      U.toast('+' + boas + ' boas e +' + ref + ' refugo apontados em ' + m.id + '.', Store.isScrapAlert(m) ? 'warn' : 'ok');
    });

    root.addEventListener('click', function (e) {
      const qa = e.target.closest('[data-qadd]');
      if (qa) {
        const inp = root.querySelector('#qBoas');
        if (inp) {
          const add = Number(qa.getAttribute('data-qadd')) || 0;
          inp.value = add === 0 ? '' : String((Math.round(U.num(inp.value)) || 0) + add);
          inp.focus();
        }
        return;
      }
      const pv = e.target.closest('[data-play-vid]'); if (pv) { App.openVideoModal(pv.getAttribute('data-play-vid')); return; }
      const ds = e.target.closest('[data-del-stop]');
      if (ds) {
        const key = ds.getAttribute('data-del-stop');
        const idx = (m.paradasTurno || []).findIndex(function (p, i) { return String(p.id || i) === String(key); });
        if (idx >= 0) { m.paradasTurno.splice(idx, 1); Cloud.pushMachine(m); Store.commit(); U.toast('Parada removida.', 'ok'); }
        return;
      }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.getAttribute('data-act');
      if (act === 'op-back') App.go('#/geral');
      else if (act === 'op-fullscreen') App.toggleFullscreen();
      else if (act === 'op-logout') { if (App.isFullscreen && App.isFullscreen()) App.toggleFullscreen(); Store.logout(); U.toast('Você foi deslogado. Retornando à Visão Geral.', 'info'); App.go('#/geral'); }
      else if (act === 'open-os-mold') { if (typeof App.openMoldOsModal === 'function') App.openMoldOsModal(m.molde || ''); else App.go('#/moldes/os'); }
      else if (act === 'rnc') App.openRncModal({ machineId: m.id });
      else if (act === 'sheet') { const sh = Store.sheetByMachine(m.id); App.go(sh ? '#/ficha/' + sh.id : '#/ficha'); }
      else if (act === 'pop') App.openPopModal(popKey(m));
      else if (act === 'laudo') App.openLaudoModal(m.id);
      else if (act === 'add-stop') openStopModal(m);
      else if (act === 'new-op') openNewOpModal(m);
      else if (act === 'start-regulagem') {
        const wMin = Store.closeSetupWait(m, Store.session.label);
        m.timer = { running: true, elapsedMs: 0, startedAt: Date.now() };
        m.lastUpdate = nowLabel();
        Store.addOpHistory(m, 'ESPERA REG.', 'Regulador iniciou atendimento (espera ociosa: ' + wMin + ' min)', Store.session.label);
        Store.addEvent({ tipo: 'PARADA', maquina: m.id, op: m.op, peca: m.peca, detalhes: 'Espera Troca → Regulador encerrada: ' + wMin + ' min' });
        Cloud.pushMachine(m); Store.commit();
        U.toast('Regulagem iniciada! Espera registrada: ' + wMin + ' min.', 'ok');
      } else if (act === 'tryout') {
        m.status = 'Em Try-Out'; m.lastUpdate = nowLabel();
        Store.addOpHistory(m, 'TRY-OUT', 'Máquina colocada em Try-Out / Teste de Molde', Store.session.label);
        Cloud.pushMachine(m); Store.commit();
        U.toast(m.id + ' em modo Try-Out.', 'info');
      } else if (act === 'finish-regulagem') {
        const autoWaitMin = Store.closeSetupWait(m, Store.session.label);
        const min = Math.round(U.num((root.querySelector('#regMin') || {}).value));
        const ref = Math.round(U.num((root.querySelector('#regRef') || {}).value));
        const obs = ((root.querySelector('#regObs') || {}).value || '').trim();
        if (autoWaitMin > 0) {
          Store.addOpHistory(m, 'ESPERA REG.', 'Tempo ocioso automático Troca → Regulador: ' + autoWaitMin + ' min', Store.session.label);
        }
        if (min > 0) { m.paradasTurno = m.paradasTurno || []; m.paradasTurno.push({ id: U.uid('P'), hora: U.nowHM(), minutos: min, motivo: 'Regulagem de processo', responsavel: Store.session.label, obs: obs }); }
        if (ref > 0) { m.refugo = (Number(m.refugo) || 0) + ref; m.refugoLog = m.refugoLog || []; m.refugoLog.push({ id: U.uid('rl'), hora: U.nowHM(), tipo: 'Regulagem de início de turno / processo', qtd: ref, responsavel: Store.session.label }); }
        m.status = 'Aguardando Liberação'; m.workflowStage = 'AGUARDANDO_QUALIDADE';
        m.timer = { running: false, elapsedMs: 0, startedAt: null }; m.lastUpdate = nowLabel();
        Store.addOpHistory(m, 'REGULAGEM', 'Regulagem concluída (' + min + ' min' + (obs ? ' • ' + obs : '') + ') → aguardando Qualidade', Store.session.label);
        Store.addEvent({ tipo: 'OP', maquina: m.id, op: m.op, peca: m.peca, detalhes: 'Regulagem concluída • aguardando liberação de 1ª peça da Qualidade' });
        Cloud.pushMachine(m); Store.commit();
        U.toast('Etapa 2/3 concluída! Qualidade acionada para liberar 1ª peça.', 'ok');
      } else if (act === 'liberar-qualidade') {
        m.bloqueadaSgq = false; m.status = 'Conforme'; m.workflowStage = 'LIBERADA'; m.lastUpdate = nowLabel();
        Store.addOpHistory(m, 'QUALIDADE', '1ª Peça aprovada e produção liberada pela Qualidade', Store.session.label);
        Store.addEvent({ tipo: 'OP', maquina: m.id, op: m.op, peca: m.peca, detalhes: 'Produção liberada pela Qualidade (' + Store.session.label + ')' });
        Cloud.pushMachine(m); Store.commit();
        U.toast(m.id + ' liberada para produção!', 'ok');
      } else if (act === 'toggle-block') {
        m.bloqueadaSgq = !m.bloqueadaSgq; m.lastUpdate = nowLabel();
        Store.addOpHistory(m, 'SGQ', m.bloqueadaSgq ? 'Máquina bloqueada pelo SGQ' : 'Máquina desbloqueada pelo SGQ', Store.session.label);
        Cloud.pushMachine(m); Store.commit();
        U.toast(m.bloqueadaSgq ? m.id + ' bloqueada.' : m.id + ' desbloqueada.', m.bloqueadaSgq ? 'warn' : 'ok');
      } else if (act === 'finalizar') {
        U.confirm({ title: 'Finalizar OP ' + (m.op || '') + '?', text: 'A produção será encerrada e a máquina ficará aguardando o Laudo A4 da Qualidade.', ok: 'Finalizar OP' }).then(function (ok) {
          if (!ok) return;
          m.status = 'Produção Finalizada'; m.workflowStage = 'AGUARDANDO_LAUDO'; m.lastUpdate = nowLabel();
          Store.addOpHistory(m, 'OP', 'OP finalizada com ' + U.fmt(m.prod, 0) + ' boas / ' + U.fmt(m.refugo, 0) + ' refugo → aguardando Laudo', Store.session.label);
          Store.addEvent({ tipo: 'OP', maquina: m.id, op: m.op, peca: m.peca, detalhes: 'OP finalizada • aguardando laudo da Qualidade' });
          Cloud.pushMachine(m); Store.commit();
          U.toast('OP finalizada! Aguardando Laudo da Qualidade.', 'info');
        });
      } else if (act === 'sw-toggle') {
        const t = m.timer || (m.timer = { running: false, elapsedMs: 0, startedAt: null });
        if (t.running) { t.elapsedMs = swMs(t); t.running = false; t.startedAt = null; }
        else { t.running = true; t.startedAt = Date.now(); }
        Store.commit();
      } else if (act === 'sw-reset') {
        m.timer = { running: false, elapsedMs: 0, startedAt: null }; Store.commit();
      } else if (act === 'save-cfg') {
        m.beneficiamento = root.querySelector('#cfgBenef').value;
        m.moinho = root.querySelector('#cfgMoinho').value;
        m.prodEstimadaDia = Math.round(U.num(root.querySelector('#cfgEstDia').value));
        m.obs = root.querySelector('#cfgObs').value.trim();
        m.lastUpdate = nowLabel();
        Cloud.pushMachine(m); Store.commit();
        U.toast('Configuração da ' + m.id + ' salva.', 'ok');
      }
    });
  };

  App.register(V);
})();
