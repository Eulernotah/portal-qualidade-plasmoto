/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-utilitarios.js
   Utilitários 100% Completos:
   1) Controle de Borras (SGQ-POP-INJ-002):
      - Sub-aba Apontar Borra (Borra/Pó, polímeros, cores, etiqueta, WhatsApp,
        Supabase + Google Forms)
      - Sub-aba Acompanhar Novo Ciclo (Nuvem Supabase): KPIs, resumo por polímero,
        filtros ABERTO/FECHADO, Registrar Retirada / Fechar Ciclo, excluir e CSV
   2) POPs Ilustrados (28 slides offline + Vídeos POP embutidos)
   3) Links & Sistemas Externos (Protetivo & Desmoldante + Passagem de Turno
      com visualização embutida em iframe OU nova aba)
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;
  let borrasSub = 'apontar';
  let passagemSub = 'espelho'; // espelho | historico | externo
  let cicloStatusFlt = 'ABERTO';
  let cicloPolFlt = 'ALL';
  let activeEmbedId = '';

  const TABS = [
    { key: 'borras', label: 'Controle de Borras', icon: 'drop' },
    { key: 'passagem', label: 'Passagem de Turno', icon: 'calendar' },
    { key: 'pops', label: 'POPs Ilustrados', icon: 'image' },
    { key: 'links', label: 'Links & Sistemas', icon: 'link' }
  ];
  const V = { id: 'utilitarios', label: 'Utilitários', crumb: 'Rotina', title: 'Utilitários', icon: 'tools' };

  function tabs(active) {
    const visible = TABS.filter(function (t) { return Store.canAccess('utilitarios', t.key); });
    if (visible.length <= 1) return '';
    return '<div class="tabs mb-16">' + visible.map(function (t) {
      return '<a class="tab' + (active === t.key ? ' active' : '') + '" href="#/utilitarios/' + t.key + '">' + U.icon(t.icon) + U.esc(t.label) + '</a>';
    }).join('') + '</div>';
  }
  function colorHex(name) { const c = (D.borrasCores || []).find(function (x) { return x.name === name; }); return c ? c.hex : '#94a3b8'; }
  function polyShort(full) { return String(full || '').split(' (')[0]; }

  function activeCycleRows() {
    const cloud = Store.state.borrasCloud || [];
    if (cloud.length) return cloud;
    return (Store.state.borras || []).map(function (b) {
      return { id: b.id, data_pesagem: b.dateISO, polimero: b.polimeroFull || b.polimero, cor: b.cor, peso_kg: b.kg, tipo: b.tipo || 'Borra', status: b.retirado ? 'FECHADO' : 'ABERTO', ciclo_nome: b.retirado ? 'Ciclo fechado' : 'Novo Ciclo' };
    });
  }

  function waText() {
    const rows = activeCycleRows().filter(function (r) { return r.status === 'ABERTO'; });
    const lines = ['*PLASMOTO — Controle de Borras (Novo Ciclo)*', 'Data: ' + U.isoBR(U.todayISO()), ''];
    if (!rows.length) lines.push('Nenhum registro em aberto no Novo Ciclo.');
    else {
      const byP = {};
      let total = 0;
      rows.forEach(function (r) {
        const kg = Number(r.peso_kg || 0);
        total += kg;
        const sh = polyShort(r.polimero);
        byP[sh] = (byP[sh] || 0) + kg;
      });
      Object.keys(byP).sort(function (a, b) { return byP[b] - byP[a]; }).forEach(function (k) {
        lines.push('• ' + k + ': ' + U.fmt(byP[k], 2) + ' kg');
      });
      lines.push('', '*Total acumulado no Novo Ciclo:* ' + U.fmt(total, 2) + ' kg (' + rows.length + ' pesagens)');
    }
    return lines.join('\n');
  }

  function labelHTML(b) {
    return '<div class="label-etq">' +
      '<div class="le-top"><b>PLASMOTO • ' + U.esc(String(b.tipo || 'BORRA').toUpperCase()) + '</b><span style="font-size:10px;color:#475569;font-weight:700">SGQ-POP-INJ-002</span></div>' +
      '<div class="le-pol">' + U.esc(polyShort(b.polimero)) + '</div>' +
      '<div style="font-size:12px;color:#475569">' + U.esc(b.polimero) + '</div>' +
      '<div class="le-grid">' +
        '<div><span>Cor</span><b>' + U.esc(b.cor) + '</b></div>' +
        '<div><span>Peso Líquido</span><b>' + U.fmt(b.kg, 2) + ' kg</b></div>' +
        '<div><span>Data</span><b>' + U.esc(U.isoBR(b.dateISO)) + '</b></div>' +
      '</div></div>';
  }

  function borrasHTML() {
    const draft = Store.state.borraDraft || { polimero: D.borrasPolimeros[0].full, cor: 'Preto', tipo: 'Borra' };
    const allRows = activeCycleRows();
    const openRows = allRows.filter(function (r) { return r.status === 'ABERTO'; });
    const totalOpenKg = openRows.reduce(function (a, r) { return a + Number(r.peso_kg || 0); }, 0);
    const byPol = {};
    openRows.forEach(function (r) { const sh = polyShort(r.polimero); byPol[sh] = (byPol[sh] || 0) + Number(r.peso_kg || 0); });
    const sortedPol = Object.keys(byPol).map(function (k) { return { label: k, value: byPol[k], valueLabel: U.fmt(byPol[k], 2) + ' kg', color: Charts.colors.violet }; }).sort(function (a, b) { return b.value - a.value; });

    const subTabs =
      '<div class="row between wrap gap-10 mb-16">' +
        '<div class="tabs">' +
          '<button type="button" class="tab' + (borrasSub === 'apontar' ? ' active' : '') + '" data-bsub="apontar">' + U.icon('plus') + 'Apontar Borra / Pó</button>' +
          '<button type="button" class="tab' + (borrasSub === 'ciclo' ? ' active' : '') + '" data-bsub="ciclo">' + U.icon('cloud') + 'Acompanhar Novo Ciclo <span class="tab-n">' + openRows.length + '</span></button>' +
        '</div>' +
        '<div class="row gap-6">' +
          '<button class="btn btn-sm" type="button" data-bsync>' + U.icon('refresh') + 'Atualizar Nuvem</button>' +
          '<button class="btn btn-sm btn-warn" type="button" data-bclose-ciclo>' + U.icon('check-circle') + 'Registrar Retirada (Zerar Ciclo)</button>' +
        '</div>' +
      '</div>';

    if (borrasSub === 'ciclo') {
      const filtered = allRows.filter(function (r) {
        if (cicloStatusFlt !== 'TODOS' && r.status !== cicloStatusFlt) return false;
        if (cicloPolFlt !== 'ALL' && r.polimero !== cicloPolFlt) return false;
        return true;
      });
      return tabs('borras') +
        '<div class="page-head"><div><h1>Controle de Borras — Acompanhar Novo Ciclo (Nuvem)</h1><p class="lead">Acumulado ao vivo no Supabase (<code class="mono">borras_apontamentos</code>). Registre a retirada quando a reciclagem coletar o lote.</p></div>' +
        '<div class="page-actions"><button class="btn" type="button" data-export-borras>' + U.icon('download') + 'CSV</button></div></div>' +
        subTabs +
        '<div class="kpi-row mb-16" style="--n:3">' +
          '<div class="kpi t-violet"><div class="kpi-head"><div class="kpi-ico">' + U.icon('drop') + '</div><div class="kpi-label">Total no Novo Ciclo</div></div><div class="kpi-value">' + U.fmt(totalOpenKg, 2) + '<small>kg</small></div><div class="kpi-sub">' + openRows.length + ' apontamento(s) em aberto</div></div>' +
          '<div class="kpi t-blue"><div class="kpi-head"><div class="kpi-ico">' + U.icon('layers') + '</div><div class="kpi-label">Maior Polímero</div></div><div class="kpi-value" style="font-size:20px">' + (sortedPol[0] ? U.esc(sortedPol[0].label) : '—') + '</div><div class="kpi-sub">' + (sortedPol[0] ? sortedPol[0].valueLabel : 'Ciclo zerado') + '</div></div>' +
          '<div class="kpi t-green"><div class="kpi-head"><div class="kpi-ico">' + U.icon('database') + '</div><div class="kpi-label">Histórico Total</div></div><div class="kpi-value">' + allRows.length + '</div><div class="kpi-sub">Registros (abertos + ciclos fechados)</div></div>' +
        '</div>' +
        '<div class="card card-pad mb-16"><div class="toolbar">' +
          '<select class="select" id="cicloStatusFlt"><option value="ABERTO"' + (cicloStatusFlt === 'ABERTO' ? ' selected' : '') + '>Novo Ciclo (Em Aberto)</option><option value="FECHADO"' + (cicloStatusFlt === 'FECHADO' ? ' selected' : '') + '>Ciclos Fechados</option><option value="TODOS"' + (cicloStatusFlt === 'TODOS' ? ' selected' : '') + '>Todos os Registros</option></select>' +
          '<select class="select" id="cicloPolFlt"><option value="ALL">Todos os Polímeros</option>' + (D.borrasPolimeros || []).map(function (p) { return '<option value="' + U.esc(p.full) + '"' + (cicloPolFlt === p.full ? ' selected' : '') + '>' + U.esc(p.short) + '</option>'; }).join('') + '</select>' +
        '</div></div>' +
        '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Data</th><th>Tipo</th><th>Polímero</th><th>Cor</th><th class="num">Peso</th><th>Ciclo</th><th></th></tr></thead><tbody>' +
          (filtered.length ? filtered.map(function (r) {
            return '<tr><td class="mono">' + U.esc(U.isoBR(r.data_pesagem)) + '</td><td><span class="badge b-brand">' + U.esc(r.tipo || 'Borra') + '</span></td><td>' + U.esc(r.polimero) + '</td><td>' + U.esc(r.cor) + '</td><td class="num mono"><b>' + U.fmt(r.peso_kg, 2) + ' kg</b></td><td><span class="badge ' + (r.status === 'ABERTO' ? 'b-ok' : 'b-slate') + '">' + U.esc(r.status === 'ABERTO' ? 'Novo Ciclo' : (r.ciclo_nome || 'Fechado')) + '</span></td>' +
              '<td class="right"><button class="icon-btn sm danger" type="button" data-del-bcloud="' + U.esc(r.id) + '" title="Excluir registro de borra" aria-label="Excluir registro de borra">' + U.icon('trash') + '</button></td></tr>';
          }).join('') : '<tr><td colspan="7">' + U.empty('drop', 'Nenhum registro para este filtro', '') + '</td></tr>') +
        '</tbody></table></div></div></div>';
    }

    const wa = waText();
    const swatches = (D.borrasCores || []).map(function (c) {
      return '<button type="button" class="swatch' + (draft.cor === c.name ? ' active' : '') + '" data-bcolor="' + U.esc(c.name) + '"><i style="background:' + c.hex + '"></i>' + U.esc(c.name) + '</button>';
    }).join('');
    return tabs('borras') +
      '<div class="page-head"><div><h1>Controle de Borras &amp; Pó (SGQ-POP-INJ-002)</h1><p class="lead">Registre pesagens, imprima etiqueta, envie resumo por WhatsApp e acompanhe o Novo Ciclo na nuvem.</p></div></div>' +
      subTabs +
      '<div class="grid g-3-2">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('plus') + 'Novo Apontamento</h3></div></div><div class="card-b">' +
          '<div class="form-grid cols-2f">' +
            '<div class="field"><label>Tipo</label><div class="row gap-6"><button type="button" class="btn btn-sm grow ' + (draft.tipo === 'Borra' ? 'btn-primary' : '') + '" data-btipo="Borra">Borra</button><button type="button" class="btn btn-sm grow ' + (draft.tipo === 'Pó' ? 'btn-primary' : '') + '" data-btipo="Pó">Pó / Moído</button></div></div>' +
            '<div class="field"><label for="borraDate">Data da Pesagem</label><input class="input" id="borraDate" type="date" value="' + U.todayISO() + '" /></div>' +
            '<div class="field full"><label for="borraPoly">Polímero *</label><select class="select" id="borraPoly">' + (D.borrasPolimeros || []).map(function (p) { return '<option value="' + U.esc(p.full) + '"' + (draft.polimero === p.full ? ' selected' : '') + '>' + U.esc(p.full) + '</option>'; }).join('') + '</select></div>' +
            '<div class="field full"><label>Cor</label><div class="borra-swatches">' + swatches + '</div></div>' +
            '<div class="field"><label for="borraKg">Peso Líquido (kg) *</label><input class="input mono" id="borraKg" type="number" step="0.01" min="0" placeholder="Ex.: 14,50" /></div>' +
            '<div class="field"><label for="borraObs">Observação</label><input class="input" id="borraObs" placeholder="Ex.: purga M04, saco #3…" /></div>' +
          '</div>' +
          '<div class="row wrap gap-8 mt-12"><button class="btn btn-primary grow" type="button" data-add-borra>' + U.icon('save') + 'Registrar Pesagem</button><button class="btn" type="button" data-print-draft>' + U.icon('printer') + 'Imprimir Etiqueta</button></div>' +
        '</div></div>' +
        '<div class="stack gap-16">' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('pie-chart') + 'Acumulado no Novo Ciclo (' + U.fmt(totalOpenKg, 2) + ' kg)</h3></div></div><div class="card-b">' + (sortedPol.length ? Charts.hbar(sortedPol) : '<p class="small muted">Ciclo zerado.</p>') + '</div></div>' +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('link') + 'Resumo WhatsApp</h3></div></div><div class="card-b"><pre class="wa-preview" style="margin:0">' + U.esc(wa) + '</pre><div class="row gap-8 mt-12"><button class="btn btn-sm" type="button" data-copy-wa>' + U.icon('copy') + 'Copiar</button><a class="btn btn-sm btn-ok" href="https://wa.me/?text=' + encodeURIComponent(wa) + '" target="_blank" rel="noopener">' + U.icon('external') + 'WhatsApp</a></div></div></div>' +
        '</div>' +
      '</div>';
  }

  function popsHTML() {
    const cat = D.popCatalog || {}, vids = D.popVideos || {};
    return tabs('pops') +
      '<div class="page-head"><div><h1>POPs Ilustrados &amp; Vídeos Oficiais</h1><p class="lead">28 slides locais (funcionam 100% offline) + vídeos POP com player embutido.</p></div></div>' +
      '<div class="grid cols-3 mb-16">' + Object.keys(cat).map(function (k) {
        const p = cat[k], has = p.slides && p.slides.length && !p.pending;
        return '<article class="card pop-card">' +
          (has ? '<div class="pop-cover"><img src="' + U.esc(p.slides[0].img) + '" alt="" loading="lazy" /><span class="pop-count">' + p.slides.length + ' slides</span></div>'
            : '<div class="pop-cover" style="display:grid;place-items:center;min-height:140px">' + U.icon('clock') + '</div>') +
          '<div class="pop-body"><div class="row between gap-6"><h3>' + U.esc(p.label) + '</h3><span class="badge ' + (has ? 'b-ok' : 'b-warn') + '">' + (has ? 'Ativo' : 'Em preparação') + '</span></div><p>' + U.esc(p.statusText) + '</p><button class="btn btn-sm btn-primary w-100 mt-auto" type="button" data-pop-open="' + U.esc(k) + '">' + U.icon('eye') + (has ? 'Abrir Slides' : 'Ver status') + '</button></div></article>';
      }).join('') + '</div>' +
      '<div class="section-title">' + U.icon('video') + 'Vídeos POP (Player Embutido)</div>' +
      '<div class="grid cols-2">' + Object.keys(vids).map(function (k) {
        const v = vids[k];
        return '<div class="card card-pad row between wrap gap-12"><div class="row gap-10"><span class="icon-frame t-red">' + U.icon('video') + '</span><div><strong style="font-size:14px">' + U.esc(v.title) + '</strong><div class="small muted">' + U.esc(v.subtitle) + '</div></div></div><div class="row gap-6"><button class="btn btn-sm btn-primary" type="button" data-play-vid="' + k + '">' + U.icon('play') + 'Assistir aqui</button><a class="btn btn-sm" href="' + U.esc(v.viewUrl) + '" target="_blank" rel="noopener">' + U.icon('external') + '</a></div></div>';
      }).join('') + '</div>';
  }

  function linksHTML() {
    const links = D.utilLinks || [];
    const activeLink = links.find(function (l) { return l.id === activeEmbedId; });
    return tabs('links') +
      '<div class="page-head"><div><h1>Links &amp; Sistemas Integrados</h1><p class="lead">Abra Protetivo &amp; Desmoldante ou Passagem de Turno embutidos aqui dentro do portal ou em nova aba.</p></div></div>' +
      '<div class="grid cols-2 mb-16">' + links.map(function (l) {
        return '<div class="card card-pad"><div class="row gap-12 mb-8"><span class="icon-frame t-' + (l.tone === 'emerald' ? 'green' : 'amber') + '">' + U.icon(l.icon || 'link') + '</span><div><h3>' + U.esc(l.title) + '</h3><span class="badge b-slate">' + U.esc(l.category) + '</span></div></div>' +
          '<p class="small muted mb-12">' + U.esc(l.desc) + '</p><div class="row gap-8 wrap"><button class="btn btn-primary btn-sm grow" type="button" data-embed-link="' + U.esc(l.id) + '">' + U.icon('eye') + 'Abrir embutido aqui</button><a class="btn btn-sm" href="' + U.esc(l.url) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Nova aba</a></div></div>';
      }).join('') + '</div>' +
      (activeLink
        ? '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon(activeLink.icon || 'link') + U.esc(activeLink.title) + '</h3></div><div class="row gap-6"><a class="btn btn-xs" href="' + U.esc(activeLink.url) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Abrir tela cheia</a><button class="btn btn-xs" type="button" data-close-embed>Fechar painel</button></div></div><div class="card-b"><iframe class="embed-frame" src="' + U.esc(activeLink.url) + '" title="' + U.esc(activeLink.title) + '"></iframe></div></div>'
        : '');
  }

  /* ======================================================================
     PASSAGEM DE TURNO — ESPELHO AUTOMÁTICO DAS 11 INJETORAS + EDIÇÃO LIVRE
     ====================================================================== */
  const PASSAGEM_STATUS_OPTS = [
    'Em Produção', 'Produção Finalizada', 'Aguardando Troca de Molde',
    'Aguardando Regulagem', 'Aguardando Liberação', 'Em Try-Out',
    'Parada / Manutenção', 'Bloqueada SGQ', 'Sem Programação'
  ];

  function buildPassagemRowFromMachine(m) {
    const st = U.machineStatus(m).label;
    const pct = Store.progress(m);
    const sp = Store.scrapPct(m);
    const down = Store.downtime(m);
    const rncs = Store.openRncs(m.id).length;
    const obsAuto = [];
    if (Store.isScrapAlert(m)) obsAuto.push('Refugo alto (' + U.fmt(sp, 1) + '%)');
    if (Store.awaitingLaudo(m)) obsAuto.push('Aguardando laudo');
    if (m.workflowStage === 'AGUARDANDO_SETUP') obsAuto.push('Aguardando troca de molde');
    if (m.workflowStage === 'AGUARDANDO_REGULAGEM') obsAuto.push('Aguardando regulagem');
    if (m.workflowStage === 'AGUARDANDO_QUALIDADE') obsAuto.push('Aguardando liberação 1ª peça');
    if (rncs > 0) obsAuto.push(rncs + ' RNC aberta');
    if (down > 0) obsAuto.push('Paradas: ' + U.fmtMin(down));
    if (m.obs) obsAuto.push(m.obs);
    return {
      id: m.id,
      shortName: m.shortName,
      status: st,
      op: m.workflowStage === 'AGUARDANDO_SETUP' ? '' : (m.op || ''),
      pecaMolde: m.workflowStage === 'AGUARDANDO_SETUP' ? '' : ((m.peca || '—') + (m.molde ? ' • M-' + m.molde : '')),
      descricao: m.workflowStage === 'AGUARDANDO_SETUP' ? '' : (m.descricao || ''),
      prodMeta: U.fmt(m.prod, 0) + ' / ' + U.fmt(m.meta, 0) + ' (' + U.fmt(pct, 0) + '%)',
      refugoParada: U.fmt(m.refugo, 0) + ' pçs' + (down > 0 ? ' • ' + U.fmtMin(down) : ''),
      operadorMoinho: (m.lastOperator || '—') + ' • ' + (m.moinho || '').split(' (')[0],
      obs: obsAuto.join(' | '),
      edited: false
    };
  }

  function ensurePassagemDraft(forceRefresh) {
    const s = Store.state;
    const hr = new Date().getHours();
    const defaultEntrega = hr < 14 ? '1º Turno' : (hr < 22 ? '2º Turno' : '3º Turno');
    const defaultRecebe = defaultEntrega === '1º Turno' ? '2º Turno' : (defaultEntrega === '2º Turno' ? '3º Turno' : '1º Turno');
    if (!s.passagemDraft || forceRefresh) {
      const prev = s.passagemDraft || {};
      s.passagemDraft = {
        dateISO: U.todayISO(),
        hora: U.nowHM(),
        turnoEntrega: prev.turnoEntrega || defaultEntrega,
        turnoRecebe: prev.turnoRecebe || defaultRecebe,
        quemEntrega: (Store.session && Store.session.operatorName) || prev.quemEntrega || '',
        quemRecebe: prev.quemRecebe || '',
        obsGerais: forceRefresh ? (prev.obsGerais || '') : '',
        syncedAt: U.nowHM(),
        rows: s.machines.map(buildPassagemRowFromMachine)
      };
      Store.save();
    }
    return s.passagemDraft;
  }

  function passagemWaText(rec) {
    const lines = [
      '*PLASMOTO — PASSAGEM DE TURNO*',
      'Data: ' + U.isoBR(rec.dateISO) + ' às ' + (rec.hora || U.nowHM()),
      'Turno: ' + (rec.turnoEntrega || '—') + ' → ' + (rec.turnoRecebe || '—'),
      'Entrega: ' + (rec.quemEntrega || '—') + ' | Recebe: ' + (rec.quemRecebe || '—'),
      ''
    ];
    (rec.rows || []).forEach(function (r) {
      const ico = /Produção Finalizada/i.test(r.status) ? '🔵' : /Em Produção/i.test(r.status) ? '🟢' : /Parada|Bloqueada/i.test(r.status) ? '🔴' : '🟡';
      lines.push(ico + ' *' + r.id + '* [' + r.status + '] — OP ' + (r.op || '—') + ' | ' + (r.pecaMolde || '—') + ' | ' + (r.prodMeta || '—') + (r.obs ? ' — _' + r.obs + '_' : ''));
    });
    if (rec.obsGerais) lines.push('', '*Obs. Gerais:* ' + rec.obsGerais);
    return lines.join('\n');
  }

  function printPassagemA4(rec) {
    const rows = (rec.rows || []).map(function (r) {
      return '<tr><td><b>' + U.esc(r.id) + '</b><br/><span style="font-size:9.5px;color:#64748b">' + U.esc(r.shortName || '') + '</span></td>' +
        '<td>' + U.esc(r.status) + '</td><td>' + U.esc(r.op || '—') + '</td>' +
        '<td>' + U.esc(r.pecaMolde || '—') + (r.descricao ? '<br/><span style="font-size:9.5px;color:#64748b">' + U.esc(r.descricao.slice(0, 42)) + '</span>' : '') + '</td>' +
        '<td>' + U.esc(r.prodMeta || '—') + '</td><td>' + U.esc(r.refugoParada || '—') + '</td>' +
        '<td>' + U.esc(r.operadorMoinho || '—') + '</td><td>' + U.esc(r.obs || '—') + '</td></tr>';
    }).join('');
    const html = '<div class="a4">' +
      '<div class="a4-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div class="a4-company"><strong>' + U.esc(Store.state.config.shop) + '</strong>Passagem de Turno — Injeção M01–M11<br/>Data: ' + U.isoBR(rec.dateISO) + ' • ' + U.esc(rec.hora || U.nowHM()) + '</div></div>' +
      '<h1>Relatório de Passagem de Turno</h1>' +
      '<div class="a4-sub">' + U.esc(rec.turnoEntrega || '') + ' → ' + U.esc(rec.turnoRecebe || '') + '</div>' +
      '<div class="a4-kv">' +
        '<div><span>Data / Hora</span><b>' + U.isoBR(rec.dateISO) + ' às ' + U.esc(rec.hora || '') + '</b></div>' +
        '<div><span>Quem Entrega</span><b>' + U.esc(rec.quemEntrega || '—') + '</b></div>' +
        '<div><span>Quem Recebe</span><b>' + U.esc(rec.quemRecebe || '—') + '</b></div>' +
      '</div>' +
      '<h2>Situação das 11 Injetoras (M01–M11)</h2>' +
      '<table><thead><tr><th>Máq.</th><th>Status</th><th>OP</th><th>Peça / Molde</th><th>Prod. / Meta</th><th>Refugo / Parada</th><th>Operador / Moinho</th><th>Obs. / Pendências</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (rec.obsGerais ? '<h2>Observações Gerais do Turno</h2><div class="a4-note">' + U.esc(rec.obsGerais) + '</div>' : '') +
      '<div class="a4-sign"><div>Entrega (' + U.esc(rec.quemEntrega || 'Turno Anterior') + ')</div><div>Recebimento (' + U.esc(rec.quemRecebe || 'Próximo Turno') + ')</div><div>Qualidade / Liderança</div></div>' +
      '<div class="a4-foot"><span>Plasmoto SGQ 3.0 Integrado</span><span>Passagem de Turno</span></div>' +
    '</div>';
    U.printHTML('Passagem de Turno — ' + U.isoBR(rec.dateISO), html);
  }

  function passagemHTML() {
    const links = D.utilLinks || [];
    const pt = links.find(function (l) { return /passagem|turno/i.test(l.id + ' ' + l.title); }) || links[links.length - 1];
    const s = Store.state;
    const hist = (s.quality && Array.isArray(s.quality.passagensTurno)) ? s.quality.passagensTurno : [];
    const dr = ensurePassagemDraft(false);
    const emProd = dr.rows.filter(function (r) { return r.status === 'Em Produção'; }).length;
    const emSetup = dr.rows.filter(function (r) { return /Troca|Regulagem|Liberação|Try-Out/i.test(r.status); }).length;
    const editCount = dr.rows.filter(function (r) { return r.edited; }).length;
    const paradasMin = s.machines.reduce(function (a, m) { return a + Store.downtime(m); }, 0);

    const subTabs =
      '<div class="row between wrap gap-10 mb-16">' +
        '<div class="tabs">' +
          '<button type="button" class="tab' + (passagemSub === 'espelho' ? ' active' : '') + '" data-psub="espelho">' + U.icon('factory') + 'Espelho das Injetoras (Editável)</button>' +
          '<button type="button" class="tab' + (passagemSub === 'historico' ? ' active' : '') + '" data-psub="historico">' + U.icon('history') + 'Histórico Salvo <span class="tab-n">' + hist.length + '</span></button>' +
          (pt ? '<button type="button" class="tab' + (passagemSub === 'externo' ? ' active' : '') + '" data-psub="externo">' + U.icon('external') + 'Formulário Externo</button>' : '') +
        '</div>' +
        (passagemSub === 'espelho'
          ? '<div class="row wrap gap-6">' +
              '<button class="btn btn-sm" type="button" data-pt="pull">' + U.icon('refresh') + 'Puxar das Injetoras Agora</button>' +
              '<button class="btn btn-sm" type="button" data-pt="copy-wa">' + U.icon('copy') + 'Copiar WhatsApp</button>' +
              '<button class="btn btn-sm" type="button" data-pt="print">' + U.icon('printer') + 'Imprimir A4</button>' +
              '<button class="btn btn-sm btn-primary" type="button" data-pt="save">' + U.icon('save') + 'Salvar Passagem</button>' +
            '</div>'
          : '') +
      '</div>';

    if (passagemSub === 'externo' && pt) {
      return tabs('passagem') +
        '<div class="page-head"><div><h1>Passagem de Turno — Formulário Externo</h1><p class="lead">Acesso direto ao formulário legado embutido ou em nova aba.</p></div>' +
          '<div class="page-actions"><a class="btn btn-primary" href="' + U.esc(pt.url) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Abrir em Tela Cheia</a></div></div>' +
        subTabs +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('calendar') + U.esc(pt.title) + '</h3><p class="card-sub">' + U.esc(pt.desc || '') + '</p></div><a class="btn btn-xs" href="' + U.esc(pt.url) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Nova aba</a></div><div class="card-b"><iframe class="embed-frame" src="' + U.esc(pt.url) + '" title="' + U.esc(pt.title) + '"></iframe></div></div>';
    }

    if (passagemSub === 'historico') {
      return tabs('passagem') +
        '<div class="page-head"><div><h1>Passagem de Turno — Histórico Registrado</h1><p class="lead">Passagens de turno salvas e sincronizadas na nuvem para consulta do turno seguinte e da liderança.</p></div></div>' +
        subTabs +
        (hist.length
          ? '<div class="stack gap-12">' + hist.map(function (h) {
              const pN = (h.rows || []).filter(function (r) { return r.status === 'Em Produção'; }).length;
              const sN = (h.rows || []).filter(function (r) { return /Troca|Regulagem|Liberação|Try-Out/i.test(r.status); }).length;
              return '<div class="card card-pad"><div class="row between wrap gap-10">' +
                '<div><div class="row gap-8 wrap"><span class="badge b-brand mono">' + U.esc(h.id) + '</span><span class="badge b-ok">' + pN + ' em produção</span>' + (sN ? '<span class="badge b-warn">' + sN + ' setup/reg.</span>' : '') + '</div>' +
                  '<h3 class="mt-6">' + U.esc(U.isoBR(h.dateISO)) + ' às ' + U.esc(h.hora || '') + ' • ' + U.esc(h.turnoEntrega) + ' → ' + U.esc(h.turnoRecebe) + '</h3>' +
                  '<div class="small muted mt-2">Entrega: <strong>' + U.esc(h.quemEntrega || '—') + '</strong> • Recebe: <strong>' + U.esc(h.quemRecebe || '—') + '</strong>' + (h.obsGerais ? ' • Obs.: ' + U.esc(h.obsGerais.slice(0, 90)) : '') + '</div></div>' +
                '<div class="row wrap gap-6">' +
                  '<button class="btn btn-sm" type="button" data-pt-load="' + U.esc(h.id) + '">' + U.icon('edit') + 'Carregar p/ Editar</button>' +
                  '<button class="btn btn-sm" type="button" data-pt-wa="' + U.esc(h.id) + '">' + U.icon('copy') + 'WhatsApp</button>' +
                  '<button class="btn btn-sm btn-primary" type="button" data-pt-print="' + U.esc(h.id) + '">' + U.icon('printer') + 'A4</button>' +
                  (Store.isFullAccess() ? '<button class="icon-btn sm danger" type="button" data-pt-del="' + U.esc(h.id) + '" title="Excluir passagem de turno" aria-label="Excluir passagem de turno">' + U.icon('trash') + '</button>' : '') +
                '</div></div></div>';
            }).join('') + '</div>'
          : '<div class="card card-pad">' + U.empty('history', 'Nenhuma passagem salva ainda', 'Preencha ou revise o espelho das 11 injetoras e clique em "Salvar Passagem".', '<button class="btn btn-primary btn-sm mt-8" type="button" data-psub="espelho">Ir para Espelho das Injetoras</button>') + '</div>');
    }

    const wa = passagemWaText(dr);
    const turnOpts = ['1º Turno', '2º Turno', '3º Turno', 'Turno Único'];
    return tabs('passagem') +
      '<div class="page-head"><div><h1>Passagem de Turno (Espelho M01–M11)</h1><p class="lead">Reflete automaticamente o estado atual das 11 injetoras — edite qualquer campo que precisar sem alterar a produção real, salve na nuvem, envie no WhatsApp ou imprima em A4.</p></div></div>' +
      subTabs +
      '<div class="kpi-row mb-16" style="--n:4">' +
        '<div class="kpi t-green"><div class="kpi-head"><div class="kpi-ico">' + U.icon('factory') + '</div><div class="kpi-label">Em Produção</div></div><div class="kpi-value">' + emProd + ' <small>/ 11</small></div><div class="kpi-sub">No espelho do turno</div></div>' +
        '<div class="kpi t-amber"><div class="kpi-head"><div class="kpi-ico">' + U.icon('wrench') + '</div><div class="kpi-label">Setup / Regulagem</div></div><div class="kpi-value">' + emSetup + '</div><div class="kpi-sub">Troca, regulagem ou liberação</div></div>' +
        '<div class="kpi t-blue"><div class="kpi-head"><div class="kpi-ico">' + U.icon('clock') + '</div><div class="kpi-label">Paradas no Turno</div></div><div class="kpi-value">' + U.fmtMin(paradasMin) + '</div><div class="kpi-sub">Acumulado das injetoras</div></div>' +
        '<div class="kpi t-violet"><div class="kpi-head"><div class="kpi-ico">' + U.icon('edit') + '</div><div class="kpi-label">Ajustes Manuais</div></div><div class="kpi-value">' + editCount + '</div><div class="kpi-sub">Espelhado às ' + U.esc(dr.syncedAt || U.nowHM()) + '</div></div>' +
      '</div>' +
      '<div class="card card-pad mb-16">' +
        '<div class="form-grid cols-3f">' +
          '<div class="field"><label for="ptDate">Data</label><input class="input" id="ptDate" type="date" value="' + U.esc(dr.dateISO) + '" /></div>' +
          '<div class="field"><label for="ptTurnoEnt">Turno que entrega</label><select class="select" id="ptTurnoEnt">' + turnOpts.map(function (t) { return '<option' + (dr.turnoEntrega === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="ptTurnoRec">Turno que recebe</label><select class="select" id="ptTurnoRec">' + turnOpts.map(function (t) { return '<option' + (dr.turnoRecebe === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="ptQuemEnt">Quem entrega</label><input class="input" id="ptQuemEnt" placeholder="Ex.: João / Líder 1º Turno" value="' + U.esc(dr.quemEntrega || '') + '" /></div>' +
          '<div class="field"><label for="ptQuemRec">Quem recebe</label><input class="input" id="ptQuemRec" placeholder="Ex.: Carlos / Líder 2º Turno" value="' + U.esc(dr.quemRecebe || '') + '" /></div>' +
          '<div class="field"><label for="ptHora">Hora da passagem</label><input class="input mono" id="ptHora" type="time" value="' + U.esc(dr.hora || U.nowHM()) + '" /></div>' +
          '<div class="field full"><label for="ptObsGerais">Observações gerais do galpão (estufas, moinhos, matéria-prima, limpeza, pendências)</label><textarea class="textarea" id="ptObsGerais" rows="2" placeholder="Ex.: Estufa 2 secando PC Preto para M01; moinho M07/M08 aguardando limpeza…">' + U.esc(dr.obsGerais || '') + '</textarea></div>' +
        '</div>' +
      '</div>' +
      '<div class="card mb-16">' +
        '<div class="card-h"><div><h3 class="card-title">' + U.icon('factory') + 'Situação Editável das 11 Injetoras (M01–M11)</h3><p class="card-sub">Edite qualquer campo diretamente na tabela. Clique em ↻ para restaurar a linha ao estado atual da injetora.</p></div>' +
          '<button class="btn btn-xs" type="button" data-pt="pull">' + U.icon('refresh') + 'Atualizar todas</button></div>' +
        '<div class="card-b"><div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Máq.</th><th>Status</th><th>OP</th><th>Peça / Molde</th><th>Prod. / Meta</th><th>Refugo / Parada</th><th>Operador / Moinho</th><th>Obs. p/ próximo turno</th><th></th></tr></thead><tbody>' +
          dr.rows.map(function (r, idx) {
            const opts = PASSAGEM_STATUS_OPTS.indexOf(r.status) >= 0 ? PASSAGEM_STATUS_OPTS : [r.status].concat(PASSAGEM_STATUS_OPTS);
            return '<tr>' +
              '<td class="mono"><b>' + U.esc(r.id) + '</b>' + (r.edited ? ' <span class="badge b-violet" style="padding:1px 5px;font-size:9.5px">Editado</span>' : '') + '<div class="cell-sub" style="max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + U.esc((r.shortName || '').split(' (')[0]) + '</div></td>' +
              '<td style="min-width:148px"><select class="select sm" data-pt-row="' + idx + '" data-pt-field="status">' + opts.map(function (o) { return '<option' + (o === r.status ? ' selected' : '') + '>' + U.esc(o) + '</option>'; }).join('') + '</select></td>' +
              '<td style="min-width:86px"><input class="input sm mono" data-pt-row="' + idx + '" data-pt-field="op" value="' + U.esc(r.op || '') + '" placeholder="—" /></td>' +
              '<td style="min-width:138px"><input class="input sm mono" data-pt-row="' + idx + '" data-pt-field="pecaMolde" value="' + U.esc(r.pecaMolde || '') + '" placeholder="Peça • Molde" /></td>' +
              '<td style="min-width:135px"><input class="input sm mono" data-pt-row="' + idx + '" data-pt-field="prodMeta" value="' + U.esc(r.prodMeta || '') + '" /></td>' +
              '<td style="min-width:118px"><input class="input sm mono" data-pt-row="' + idx + '" data-pt-field="refugoParada" value="' + U.esc(r.refugoParada || '') + '" /></td>' +
              '<td style="min-width:135px"><input class="input sm" data-pt-row="' + idx + '" data-pt-field="operadorMoinho" value="' + U.esc(r.operadorMoinho || '') + '" /></td>' +
              '<td style="min-width:185px"><input class="input sm" data-pt-row="' + idx + '" data-pt-field="obs" value="' + U.esc(r.obs || '') + '" placeholder="Pendência ou recado…" /></td>' +
              '<td class="right"><button class="icon-btn sm" type="button" data-pt-reset-row="' + idx + '" title="Restaurar dados ao vivo desta máquina" aria-label="Restaurar dados ao vivo desta máquina">' + U.icon('refresh') + '</button></td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div></div>' +
      '</div>' +
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('link') + 'Prévia WhatsApp da Passagem de Turno</h3></div>' +
        '<div class="row gap-6"><button class="btn btn-sm" type="button" data-pt="copy-wa">' + U.icon('copy') + 'Copiar</button><a class="btn btn-sm btn-ok" id="ptWaLink" href="https://wa.me/?text=' + encodeURIComponent(wa) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Enviar WhatsApp</a></div></div>' +
        '<div class="card-b"><pre class="wa-preview" id="ptWaPreview" style="margin:0">' + U.esc(wa) + '</pre></div></div>';
  }

  V.render = function (sub) {
    const key = sub || 'borras';
    if (key === 'passagem') return passagemHTML();
    if (key === 'pops') return popsHTML();
    if (key === 'links') return linksHTML();
    return borrasHTML();
  };

  V.mount = function (root, sub) {
    const key = sub || 'borras';
    const draft = Store.state.borraDraft;
    root.addEventListener('click', async function (e) {
      const psub = e.target.closest('[data-psub]'); if (psub) { passagemSub = psub.getAttribute('data-psub'); App.refresh(); return; }
      const ptAct = e.target.closest('[data-pt]');
      if (ptAct) {
        const act = ptAct.getAttribute('data-pt');
        const dr = ensurePassagemDraft(false);
        if (act === 'pull') {
          const hasEdits = dr.rows.some(function (r) { return r.edited; });
          if (hasEdits) {
            U.confirm({ title: 'Puxar dados atuais das 11 injetoras?', text: 'As linhas editadas manualmente neste rascunho serão atualizadas com os valores atuais das máquinas.', ok: 'Atualizar espelho' }).then(function (ok) {
              if (!ok) return;
              ensurePassagemDraft(true); App.refresh(); U.toast('Espelho atualizado com os dados reais das 11 injetoras!', 'ok');
            });
          } else {
            ensurePassagemDraft(true); App.refresh(); U.toast('Espelho atualizado com os dados reais das 11 injetoras!', 'ok');
          }
          return;
        }
        if (act === 'copy-wa') { U.copy(passagemWaText(dr)).then(function () { U.toast('Resumo da Passagem de Turno copiado!', 'ok'); }); return; }
        if (act === 'print') { printPassagemA4(dr); return; }
        if (act === 'save') {
          const hist = Store.state.quality.passagensTurno || (Store.state.quality.passagensTurno = []);
          const rec = Object.assign(U.clone(dr), { id: Store.nextId('PT-', hist, 3), savedAt: Date.now() });
          hist.unshift(rec);
          if (hist.length > 60) hist.length = 60;
          Store.addEvent({ tipo: 'OP', detalhes: 'Passagem de Turno ' + rec.id + ' (' + rec.turnoEntrega + ' → ' + rec.turnoRecebe + ') por ' + (rec.quemEntrega || 'Equipe') });
          Cloud.pushCentral();
          Store.commit();
          U.toast('Passagem de Turno ' + rec.id + ' salva e sincronizada!', 'ok');
          return;
        }
      }
      const ptReset = e.target.closest('[data-pt-reset-row]');
      if (ptReset) {
        const idx = Number(ptReset.getAttribute('data-pt-reset-row'));
        const dr = ensurePassagemDraft(false);
        const m = Store.machine(dr.rows[idx] && dr.rows[idx].id);
        if (m) { dr.rows[idx] = buildPassagemRowFromMachine(m); Store.commit(); U.toast(m.id + ' restaurada aos dados atuais da máquina.', 'info'); }
        return;
      }
      const ptLoad = e.target.closest('[data-pt-load]');
      if (ptLoad) {
        const rec = (Store.state.quality.passagensTurno || []).find(function (x) { return x.id === ptLoad.getAttribute('data-pt-load'); });
        if (rec) { Store.state.passagemDraft = U.clone(rec); passagemSub = 'espelho'; Store.commit(); U.toast(rec.id + ' carregada para edição.', 'info'); }
        return;
      }
      const ptWa = e.target.closest('[data-pt-wa]');
      if (ptWa) {
        const rec = (Store.state.quality.passagensTurno || []).find(function (x) { return x.id === ptWa.getAttribute('data-pt-wa'); });
        if (rec) U.copy(passagemWaText(rec)).then(function () { U.toast('Resumo copiado!', 'ok'); });
        return;
      }
      const ptPr = e.target.closest('[data-pt-print]');
      if (ptPr) {
        const rec = (Store.state.quality.passagensTurno || []).find(function (x) { return x.id === ptPr.getAttribute('data-pt-print'); });
        if (rec) printPassagemA4(rec);
        return;
      }
      const ptDel = e.target.closest('[data-pt-del]');
      if (ptDel) {
        const id = ptDel.getAttribute('data-pt-del');
        U.confirm({ title: 'Excluir ' + id + '?', text: 'Esta passagem de turno será removida do histórico.', ok: 'Excluir', danger: true }).then(function (ok) {
          if (!ok) return;
          Store.state.quality.passagensTurno = (Store.state.quality.passagensTurno || []).filter(function (x) { return x.id !== id; });
          Cloud.pushCentral(); Store.commit(); U.toast('Registro removido.', 'ok');
        });
        return;
      }

      const bsub = e.target.closest('[data-bsub]'); if (bsub) { borrasSub = bsub.getAttribute('data-bsub'); if (borrasSub === 'ciclo') Cloud.pullBorras().then(function () { App.refresh(); }); else App.refresh(); return; }
      const bt = e.target.closest('[data-btipo]'); if (bt) { draft.tipo = bt.getAttribute('data-btipo'); Store.save(); App.refresh(); return; }
      const bc = e.target.closest('[data-bcolor]'); if (bc) { draft.cor = bc.getAttribute('data-bcolor'); Store.save(); App.refresh(); return; }
      if (e.target.closest('[data-bsync]')) { await Cloud.pullBorras(); App.refresh(); U.toast('Novo Ciclo atualizado!', 'ok'); return; }
      if (e.target.closest('[data-bclose-ciclo]')) {
        const openN = activeCycleRows().filter(function (r) { return r.status === 'ABERTO'; }).length;
        if (!openN) { U.toast('O Novo Ciclo já está zerado.', 'info'); return; }
        U.confirm({ title: 'Registrar retirada e zerar Novo Ciclo?', text: 'Os ' + openN + ' apontamento(s) em aberto serão arquivados como Ciclo Fechado.', ok: 'Confirmar retirada', danger: true }).then(function (ok) {
          if (ok) Cloud.closeBorrasCiclo().then(function () { U.toast('Retirada registrada! Novo Ciclo zerado.', 'ok'); });
        });
        return;
      }
      const delC = e.target.closest('[data-del-bcloud]');
      if (delC) {
        const id = delC.getAttribute('data-del-bcloud');
        U.confirm({ title: 'Excluir apontamento de borra?', text: 'Este registro será removido.', ok: 'Excluir', danger: true }).then(function (ok) {
          if (ok) { Cloud.deleteBorraCloud(id); Store.state.borras = Store.state.borras.filter(function (b) { return String(b.id) !== String(id); }); Store.commit(); }
        });
        return;
      }
      if (e.target.closest('[data-print-draft]')) {
        const kg = U.num((root.querySelector('#borraKg') || {}).value);
        U.printHTML('Etiqueta Borra', '<div style="padding:18px;max-width:520px;margin:0 auto">' + labelHTML({ tipo: draft.tipo, polimero: draft.polimero, cor: draft.cor, kg: kg, dateISO: (root.querySelector('#borraDate') || {}).value || U.todayISO() }) + '</div>');
        return;
      }
      if (e.target.closest('[data-add-borra]')) {
        const kg = U.num(root.querySelector('#borraKg').value);
        const dt = root.querySelector('#borraDate').value || U.todayISO();
        const poly = root.querySelector('#borraPoly').value;
        const obs = root.querySelector('#borraObs').value.trim();
        if (!(kg > 0)) { U.toast('Informe o peso em kg.', 'warn'); return; }
        draft.polimero = poly;
        const entry = { id: U.uid('BRR'), dateISO: dt, polimero: polyShort(poly), polimeroFull: poly, cor: draft.cor, tipo: draft.tipo, kg: kg, obs: obs, retirado: false };
        Store.state.borras.unshift(entry);
        const res = await Cloud.pushBorra(entry);
        if (!res.cloud) {
          Store.state.borrasCloud.unshift({ id: entry.id, data_pesagem: dt, polimero: poly, cor: draft.cor, peso_kg: kg, tipo: draft.tipo, status: 'ABERTO', ciclo_nome: 'Novo Ciclo (Local)' });
        }
        Store.commit();
        U.toast('Pesagem de ' + U.fmt(kg, 2) + ' kg registrada!' + (res.testOnly ? ' (Modo Teste local)' : ' (Enviada à Nuvem)'), 'ok');
        return;
      }
      if (e.target.closest('[data-copy-wa]')) { U.copy(waText()).then(function () { U.toast('Resumo copiado!', 'ok'); }); return; }
      if (e.target.closest('[data-export-borras]')) {
        U.csv('plasmoto-borras-' + U.todayISO() + '.csv', ['Data', 'Tipo', 'Polímero', 'Cor', 'Peso kg', 'Status', 'Ciclo'],
          activeCycleRows().map(function (r) { return [r.data_pesagem, r.tipo, r.polimero, r.cor, r.peso_kg, r.status, r.ciclo_nome]; }));
        return;
      }
      const po = e.target.closest('[data-pop-open]'); if (po) { App.openPopModal(po.getAttribute('data-pop-open')); return; }
      const pv = e.target.closest('[data-play-vid]'); if (pv) { App.openVideoModal(pv.getAttribute('data-play-vid')); return; }
      const em = e.target.closest('[data-embed-link]'); if (em) { activeEmbedId = em.getAttribute('data-embed-link'); App.refresh(); return; }
      if (e.target.closest('[data-close-embed]')) { activeEmbedId = ''; App.refresh(); }
    });
    function updatePassagemLivePreview() {
      const dr = Store.state.passagemDraft; if (!dr) return;
      const wa = passagemWaText(dr);
      const pre = root.querySelector('#ptWaPreview'); if (pre) pre.textContent = wa;
      const lnk = root.querySelector('#ptWaLink'); if (lnk) lnk.href = 'https://wa.me/?text=' + encodeURIComponent(wa);
    }
    root.addEventListener('input', function (e) {
      if (key !== 'passagem' || passagemSub !== 'espelho') return;
      const dr = ensurePassagemDraft(false);
      const t = e.target;
      if (t.hasAttribute('data-pt-row')) {
        const idx = Number(t.getAttribute('data-pt-row')), fld = t.getAttribute('data-pt-field');
        if (dr.rows[idx]) { dr.rows[idx][fld] = t.value; dr.rows[idx].edited = true; Store.save(); updatePassagemLivePreview(); }
        return;
      }
      if (t.id === 'ptQuemEnt') { dr.quemEntrega = t.value; Store.save(); updatePassagemLivePreview(); }
      else if (t.id === 'ptQuemRec') { dr.quemRecebe = t.value; Store.save(); updatePassagemLivePreview(); }
      else if (t.id === 'ptObsGerais') { dr.obsGerais = t.value; Store.save(); updatePassagemLivePreview(); }
    });
    root.addEventListener('change', function (e) {
      if (key === 'passagem' && passagemSub === 'espelho') {
        const dr = ensurePassagemDraft(false), t = e.target;
        if (t.hasAttribute('data-pt-row')) {
          const idx = Number(t.getAttribute('data-pt-row')), fld = t.getAttribute('data-pt-field');
          if (dr.rows[idx]) { dr.rows[idx][fld] = t.value; dr.rows[idx].edited = true; Store.save(); updatePassagemLivePreview(); }
          return;
        }
        if (t.id === 'ptDate') { dr.dateISO = t.value; Store.save(); updatePassagemLivePreview(); return; }
        if (t.id === 'ptHora') { dr.hora = t.value; Store.save(); updatePassagemLivePreview(); return; }
        if (t.id === 'ptTurnoEnt') { dr.turnoEntrega = t.value; Store.save(); updatePassagemLivePreview(); return; }
        if (t.id === 'ptTurnoRec') { dr.turnoRecebe = t.value; Store.save(); updatePassagemLivePreview(); return; }
      }
      if (e.target.id === 'borraPoly') { draft.polimero = e.target.value; Store.save(); }
      else if (e.target.id === 'cicloStatusFlt') { cicloStatusFlt = e.target.value; App.refresh(); }
      else if (e.target.id === 'cicloPolFlt') { cicloPolFlt = e.target.value; App.refresh(); }
    });
  };

  App.register(V);
})();
