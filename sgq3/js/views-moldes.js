/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-moldes.js
   Gestão de Moldes & Ferramentaria 100% Completa:
   - Catálogo de 302 moldes + Cadastrar Novo Molde + Editar Molde
   - Etiqueta de Identificação Imprimível do Molde (.mold-etq)
   - Mapa de Prateleiras A–E / Chão / Externo
   - Ordens de Serviço com trava de molde (lockMold) e terceiros + Cloud Sync
   - Movimentações com vínculo automático OP ↔ Máquina + Cloud Sync
   ========================================================================== */
(function () {
  'use strict';
  const C = Charts.colors;
  const TABS = [
    { key: '', label: 'Catálogo', icon: 'list' },
    { key: 'mapa', label: 'Mapa de prateleiras', icon: 'map' },
    { key: 'os', label: 'Ordens de serviço', icon: 'wrench' },
    { key: 'mov', label: 'Movimentações', icon: 'move' }
  ];
  const GROUPS = [
    { key: 'A', label: 'Prateleira A', icon: 'layers' },
    { key: 'B', label: 'Prateleira B', icon: 'layers' },
    { key: 'C', label: 'Prateleira C', icon: 'layers' },
    { key: 'D', label: 'Prateleira D', icon: 'layers' },
    { key: 'E', label: 'Prateleira E', icon: 'layers' },
    { key: 'chao', label: 'Chão de fábrica', icon: 'factory' },
    { key: 'externo', label: 'Externo / Terceiros', icon: 'external' },
    { key: 'sem', label: 'Sem localização / Inativos', icon: 'box' },
    { key: 'outro', label: 'Outras áreas', icon: 'map' }
  ];
  const PAGE_SIZE = 24;
  const cat = { q: '', status: 'todos', grp: 'todos', page: 1 };
  let mapGroup = 'todos';

  const V = { id: 'moldes', label: 'Moldes', crumb: 'Engenharia', title: 'Moldes & Ferramentaria', icon: 'box' };

  function toneColor(tone) { return { green: C.green, blue: C.blue, amber: C.amber, slate: C.slate, red: C.red, violet: C.violet }[tone] || C.slate; }
  function moldById(id) { return Store.state.molds.find(function (m) { return m.id === id; }); }
  function moldByNum(num) { return Store.state.molds.find(function (m) { return String(m.molde).trim() === String(num).trim(); }); }
  function datalist() {
    return '<datalist id="moldeList">' + Store.state.molds.map(function (m) { return '<option value="' + U.esc(m.molde) + '">' + U.esc(m.codigo || '') + ' — ' + U.esc((m.descricao || '').slice(0, 50)) + '</option>'; }).join('') + '</datalist>';
  }
  function osStatusTone(st) { return st === 'Concluída' ? 'b-ok' : st === 'Em andamento' ? 'b-info' : st === 'Aberta' ? 'b-warn' : 'b-slate'; }
  function tabs(active) {
    return '<div class="tabs mb-16">' + TABS.map(function (t) {
      return '<a class="tab' + (active === t.key ? ' active' : '') + '" href="#/moldes' + (t.key ? '/' + t.key : '') + '">' + U.icon(t.icon) + U.esc(t.label) + '</a>';
    }).join('') + '</div>';
  }

  /* ---------- ETIQUETA IMPRIMÍVEL DO MOLDE ---------- */
  function buildMoldLabelHTML(x) {
    return '<div class="mold-etq">' +
      '<div class="mold-etq-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div style="text-align:right"><div style="font-size:10px;font-weight:900;letter-spacing:.06em">IDENTIFICAÇÃO DE MOLDE</div><div style="font-size:10px;font-weight:700;color:#475569">FERRAMENTARIA PLASMOTO</div></div></div>' +
      '<div class="mold-etq-boxes"><div class="mold-etq-box"><span>Nº DO MOLDE</span><strong>#' + U.esc(x.molde) + '</strong></div><div class="mold-etq-box" style="background:#f1f5f9"><span>LOCAÇÃO / RACK</span><strong style="font-size:22px;margin-top:8px">' + U.esc(x.locacao || 'SEM LOC.') + '</strong></div></div>' +
      '<div style="border:1px solid #94a3b8;border-radius:10px;padding:8px 10px"><div style="font-size:10px;font-weight:700;color:#475569">CÓDIGO: <strong style="color:#0f172a">' + U.esc(x.codigo || '—') + '</strong> • SETOR: <strong style="color:#0f172a">' + U.esc(x.local || '—') + '</strong></div><div style="font-size:13px;font-weight:900;margin-top:4px">' + U.esc(x.descricao || '—') + '</div></div>' +
      '<div class="mold-etq-meta"><div><span>MÁQUINAS</span>' + U.esc(x.maquina || '—') + '</div><div><span>CAVID.</span>' + U.esc(x.cavidades || '—') + '</div><div><span>CICLO</span>' + (x.ciclo ? x.ciclo + 's' : '—') + '</div><div><span>PROD/H</span>' + U.esc(x.prodHora || '—') + '</div></div>' +
    '</div>';
  }
  function openMoldLabelModal(id) {
    const x = moldById(id); if (!x) return;
    U.modal({
      title: 'Etiqueta de Identificação — Molde #' + x.molde, sub: x.descricao, icon: 'tag', size: 'md',
      body: '<div style="background:#e2e8f0;padding:16px;border-radius:14px">' + buildMoldLabelHTML(x) + '</div>',
      footer: '<button class="btn" type="button" data-cancel>Fechar</button><button class="btn btn-primary" type="button" data-print>' + U.icon('printer') + 'Imprimir / Salvar PDF</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-print]').addEventListener('click', function () { U.printHTML('Etiqueta Molde #' + x.molde, '<div style="padding:18px;background:#fff">' + buildMoldLabelHTML(x) + '</div>'); });
      }
    });
  }

  /* ---------- DETALHE & CADASTRO / EDIÇÃO DE MOLDE ---------- */
  function openMoldModal(id) {
    const x = moldById(id); if (!x) return;
    const st = Store.moldStatus(x);
    const osList = Store.state.moldOs.filter(function (o) { return o.moldId === x.id || String(o.molde) === String(x.molde); });
    const body =
      '<div class="row wrap gap-8 mb-12"><span class="badge lg ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span>' +
      '<span class="badge b-slate">Locação ' + U.esc(x.locacao || '—') + '</span><span class="badge b-slate">' + (x.cavidades || 1) + ' cav.</span></div>' +
      '<div class="kv mb-12">' +
        '<span class="k">Molde / Peça</span><span class="v mono">#' + U.esc(x.molde) + ' • ' + U.esc(x.codigo || '—') + '</span>' +
        '<span class="k">Descrição</span><span class="v">' + U.esc(x.descricao || '—') + '</span>' +
        '<span class="k">Máquinas compatíveis</span><span class="v">' + U.esc(x.maquina || '—') + '</span>' +
        '<span class="k">Ciclo / Produtividade</span><span class="v mono">' + U.fmt(U.num(x.ciclo), 1) + ' s • ' + U.fmt(U.num(x.prodHora), 0) + ' pçs/h • ' + (x.pcaCxa || '—') + ' pç/cxa</span>' +
        (x.mountedMachine ? '<span class="k">Montado agora em</span><span class="v mono">' + U.esc(x.mountedMachine) + (x.mountedOp ? ' • OP ' + U.esc(x.mountedOp) : '') + '</span>' : '') +
      '</div>' +
      '<div class="card card-soft"><div class="small muted strong mb-4">ORDENS DE SERVIÇO (' + osList.length + ')</div>' +
        (osList.length ? osList.map(function (o) { return '<div class="row between small mb-4"><span><b class="mono">' + U.esc(o.id) + '</b> · ' + U.esc(o.tipo) + ' · ' + U.esc(o.oficina || '') + '</span><span class="badge ' + osStatusTone(o.status) + '">' + U.esc(o.status) + '</span></div>'; }).join('') : '<span class="small muted">Nenhuma OS registrada.</span>') + '</div>';
    U.modal({
      title: 'Molde #' + x.molde, sub: x.descricao, icon: 'box', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Fechar</button>' +
        '<button class="btn" type="button" data-etq>' + U.icon('tag') + 'Etiqueta</button>' +
        (Store.canEditMolds() ? '<button class="btn" type="button" data-edit>' + U.icon('edit') + 'Editar</button>' : '') +
        '<button class="btn" type="button" data-os>' + U.icon('wrench') + 'Abrir OS</button>' +
        '<button class="btn btn-primary" type="button" data-mov>' + U.icon('move') + 'Movimentar / Montar</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-etq]').addEventListener('click', function () { U.closeModal(false); openMoldLabelModal(x.id); });
        const ed = el.querySelector('[data-edit]'); if (ed) ed.addEventListener('click', function () { U.closeModal(false); openMoldFormModal(x.id); });
        el.querySelector('[data-os]').addEventListener('click', function () { U.closeModal(false); openOsModal(null, x.molde); });
        el.querySelector('[data-mov]').addEventListener('click', function () { U.closeModal(false); openMoveModal(x.molde); });
      }
    });
  }

  function openMoldFormModal(id) {
    const existing = id ? moldById(id) : null;
    const x = existing || { molde: '', descricao: '', codigo: '', locacao: '', local: 'SV', maquina: '', cavidades: 1, ciclo: 35, prodHora: 103, pcaCxa: 0, obs: '' };
    const f = function (lbl, fid, val, type) { return '<div class="field"><label for="' + fid + '">' + lbl + '</label><input class="input' + (type === 'number' ? ' mono' : '') + '" id="' + fid + '"' + (type === 'number' ? ' type="number" step="any"' : '') + ' value="' + U.esc(val === undefined ? '' : val) + '" /></div>'; };
    U.modal({
      title: existing ? 'Editar Molde #' + x.molde : 'Cadastrar Novo Molde', sub: 'Catálogo da Ferramentaria Plasmoto', icon: 'box', size: 'lg',
      body: '<div class="form-grid cols-2f">' +
        f('Nº do Molde *', 'fmNum', x.molde) + f('Código da Peça', 'fmCod', x.codigo) +
        '<div class="field full"><label for="fmDesc">Descrição *</label><input class="input" id="fmDesc" value="' + U.esc(x.descricao || '') + '" /></div>' +
        f('Locação (ex: A-12, B-32, CHÃO, EXTERNO)', 'fmLoc', x.locacao) + f('Setor (SV, CV, SF, NL, INATIVO)', 'fmLocal', x.local) +
        f('Injetoras compatíveis (ex: 2-3-4)', 'fmMaq', x.maquina) + f('Cavidades', 'fmCav', x.cavidades, 'number') +
        f('Ciclo (s)', 'fmCic', x.ciclo, 'number') + f('Produtividade (pçs/h)', 'fmProd', x.prodHora, 'number') +
        f('Peças por caixa', 'fmCxa', x.pcaCxa, 'number') +
      '</div>',
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Salvar Molde</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const num = $('#fmNum').value.trim(), desc = $('#fmDesc').value.trim();
          if (!num || !desc) { U.toast('Informe o número e a descrição do molde.', 'warn'); return; }
          const rec = {
            molde: num, codigo: $('#fmCod').value.trim().toUpperCase(), descricao: desc.toUpperCase(),
            locacao: $('#fmLoc').value.trim().toUpperCase(), local: $('#fmLocal').value.trim().toUpperCase(),
            maquina: $('#fmMaq').value.trim(), cavidades: Math.max(1, Math.round(U.num($('#fmCav').value) || 1)),
            ciclo: U.num($('#fmCic').value), prodHora: Math.round(U.num($('#fmProd').value)), pcaCxa: Math.round(U.num($('#fmCxa').value))
          };
          U.closeModal(true);
          if (existing) Object.assign(existing, rec);
          else Store.state.molds.unshift(Object.assign({ id: U.uid('mold'), mountedMachine: '', mountedOp: '' }, rec));
          Store.addEvent({ tipo: 'MOLDES', detalhes: (existing ? 'Molde #' : 'Novo molde #') + num + ' salvo (' + rec.locacao + ')' });
          Store.commit(); U.toast('Molde #' + num + ' salvo!', 'ok');
        });
      }
    });
  }

  /* ---------- CATÁLOGO ---------- */
  function filteredMolds() {
    const qq = cat.q.trim().toLowerCase();
    return Store.state.molds.filter(function (x) {
      if (cat.status !== 'todos' && Store.moldStatus(x).key !== cat.status) return false;
      if (cat.grp !== 'todos' && Store.moldLocGroup(x.locacao) !== cat.grp) return false;
      if (!qq) return true;
      return [x.molde, x.descricao, x.codigo, x.locacao, x.local, x.maquina].join(' ').toLowerCase().indexOf(qq) >= 0;
    });
  }
  function catalogHTML() {
    const all = Store.state.molds, counts = { maquina: 0, disponivel: 0, manutencao: 0, inativo: 0 };
    all.forEach(function (x) { counts[Store.moldStatus(x).key] = (counts[Store.moldStatus(x).key] || 0) + 1; });
    const rows = filteredMolds(), pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (cat.page > pages) cat.page = pages;
    const slice = rows.slice((cat.page - 1) * PAGE_SIZE, cat.page * PAGE_SIZE);
    const body = slice.map(function (x) {
      const st = Store.moldStatus(x);
      return '<tr data-mold="' + U.esc(x.id) + '"><td><div class="cell-main mono">#' + U.esc(x.molde) + '</div><div class="cell-sub">' + U.esc(x.codigo || '—') + '</div></td>' +
        '<td><div class="cell-main">' + U.esc(x.descricao || '—') + '</div><div class="cell-sub">' + U.esc(x.local || '—') + ' • Máq: ' + U.esc(x.maquina || '—') + '</div></td>' +
        '<td><span class="badge b-slate mono">' + U.esc(x.locacao || '—') + '</span></td>' +
        '<td class="num mono">' + (x.cavidades || 1) + '</td><td class="num mono">' + U.fmt(x.ciclo, 1) + '</td><td class="num mono">' + U.fmt(x.prodHora, 0) + '</td>' +
        '<td><span class="badge ' + st.badgeClass + '"><span class="dot"></span>' + U.esc(st.label) + '</span></td>' +
        '<td class="right nowrap"><button class="icon-btn sm" type="button" data-etq-mold="' + U.esc(x.id) + '" title="Imprimir Etiqueta" aria-label="Imprimir etiqueta do molde ' + U.esc(x.id) + '">' + U.icon('tag') + '</button></td></tr>';
    }).join('');
    return tabs('') +
      '<div class="page-head"><div><h1>Catálogo de Moldes (' + all.length + ')</h1><p class="lead">Localização física, etiquetas imprimíveis, vínculo ao vivo com máquinas/OPs e manutenção.</p></div>' +
      '<div class="page-actions">' +
        (Store.canEditMolds() ? '<button class="btn" type="button" data-new-mold>' + U.icon('plus') + 'Novo Molde</button>' : '') +
        '<button class="btn" type="button" data-mexport="catalogo">' + U.icon('download') + 'CSV</button>' +
        '<button class="btn btn-primary" type="button" data-new-os>' + U.icon('wrench') + 'Nova OS</button></div></div>' +
      '<div class="mold-stats">' +
        [['todos', 'Total', all.length], ['disponivel', 'Disponíveis', counts.disponivel], ['maquina', 'Em máquina', counts.maquina], ['manutencao', 'Manutenção', counts.manutencao], ['inativo', 'Inativos', counts.inativo]].map(function (d) {
          return '<button type="button" class="mold-stat' + (cat.status === d[0] ? ' active' : '') + '" data-cstatus="' + d[0] + '"><span>' + d[1] + '</span><b>' + d[2] + '</b></button>';
        }).join('') + '</div>' +
      '<div class="card card-pad mb-16"><div class="toolbar"><div class="search-box">' + U.icon('search') + '<input class="input" id="catSearch" type="search" placeholder="Buscar molde, peça, descrição ou rack…" value="' + U.esc(cat.q) + '" /></div>' +
        '<select class="select" id="catGrp"><option value="todos">Todas as locações</option>' + GROUPS.map(function (g) { return '<option value="' + g.key + '"' + (cat.grp === g.key ? ' selected' : '') + '>' + U.esc(g.label) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl tbl-click compact"><thead><tr><th>Molde</th><th>Descrição</th><th>Locação</th><th class="num">Cav</th><th class="num">Ciclo</th><th class="num">Pç/h</th><th>Status</th><th></th></tr></thead><tbody>' +
        (body || '<tr><td colspan="8">' + U.empty('search', 'Nenhum molde encontrado', '') + '</td></tr>') + '</tbody></table></div>' +
        (pages > 1 ? '<div class="row between mt-12"><span class="small muted">Página ' + cat.page + ' de ' + pages + ' (' + rows.length + ' moldes)</span><div class="row gap-6"><button class="btn btn-sm" type="button" data-page="' + (cat.page - 1) + '"' + (cat.page <= 1 ? ' disabled' : '') + '>Anterior</button><button class="btn btn-sm" type="button" data-page="' + (cat.page + 1) + '"' + (cat.page >= pages ? ' disabled' : '') + '>Próxima</button></div></div>' : '') +
      '</div></div>';
  }

  /* ---------- MAPA ---------- */
  function mapHTML() {
    const all = Store.state.molds, groups = {};
    all.forEach(function (x) { const k = Store.moldLocGroup(x.locacao); (groups[k] = groups[k] || []).push(x); });
    const shown = mapGroup === 'todos' ? GROUPS.map(function (g) { return g.key; }) : [mapGroup];
    return tabs('mapa') +
      '<div class="page-head"><div><h1>Mapa de Prateleiras A–E &amp; Áreas</h1></div></div>' +
      '<div class="mold-stats"><button type="button" class="mold-stat' + (mapGroup === 'todos' ? ' active' : '') + '" data-mgroup="todos"><span>Todos</span><b>' + all.length + '</b></button>' +
      GROUPS.map(function (g) { return '<button type="button" class="mold-stat' + (mapGroup === g.key ? ' active' : '') + '" data-mgroup="' + g.key + '"><span>' + U.esc(g.label) + '</span><b>' + (groups[g.key] || []).length + '</b></button>'; }).join('') + '</div>' +
      shown.map(function (gk) {
        const g = GROUPS.find(function (x) { return x.key === gk; }), list = groups[gk] || [];
        if (!g || !list.length) return '';
        return '<div class="shelf-section"><div class="shelf-head"><h3>' + U.icon(g.icon) + U.esc(g.label) + ' <span class="badge b-slate">' + list.length + '</span></h3></div><div class="shelf-grid">' +
          list.map(function (x) {
            const st = Store.moldStatus(x);
            return '<button type="button" class="slot" style="--tone:' + toneColor(st.tone) + '" data-slot="' + U.esc(x.id) + '"><b>#' + U.esc(x.molde) + ' • ' + U.esc(x.locacao || '—') + '</b><span>' + U.esc(x.codigo || '—') + '</span><small>' + U.esc((x.descricao || '').slice(0, 26)) + '</small><span class="slot-tag">' + U.esc(st.label) + '</span></button>';
          }).join('') + '</div></div>';
      }).join('');
  }

  /* ---------- OS DE MOLDES (COM TRAVA DE MOLDE + TERCEIROS) ---------- */
  function openOsModal(osId, moldNum) {
    const s = Store.state, os = osId ? s.moldOs.find(function (o) { return o.id === osId; }) : null;
    const canManage = Store.canManageMoldOs();
    const statusOpts = canManage ? ['Aberta', 'Em andamento', 'Concluída', 'Cancelada'] : ['Aberta'];
    U.modal({
      title: os ? 'Editar OS ' + os.id : 'Nova OS — Ferramentaria', sub: 'Solicitação de manutenção preventiva, corretiva ou controle de terceiros.', icon: 'wrench', size: 'lg',
      body: '<div class="form-grid cols-2f">' +
        '<div class="field"><label>Nº do Molde *</label><input class="input mono" id="osMold" list="moldeList" value="' + U.esc(os ? os.molde : (moldNum || '')) + '" /></div>' +
        '<div class="field"><label>Tipo</label><select class="select" id="osTipo">' + ['Corretiva', 'Preventiva', 'Melhoria', 'Urgência', 'Terceiro / Retífica'].map(function (t) { return '<option' + (os && os.tipo === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
        '<div class="field full"><label>Descrição do problema / serviço *</label><textarea class="textarea" id="osDesc" rows="3">' + U.esc(os ? os.descricao : '') + '</textarea></div>' +
        '<div class="field"><label>Oficina / Terceiro</label><input class="input" id="osOficina" value="' + U.esc(os ? os.oficina : 'Ferramentaria interna') + '" /></div>' +
        '<div class="field"><label>Solicitante / Responsável</label><input class="input" id="osResp" value="' + U.esc(os ? os.responsavel : (Store.session ? Store.session.label : 'Ferramentaria')) + '" /></div>' +
        '<div class="field"><label>Prazo (opcional)</label><input class="input" id="osPrazo" type="date" value="' + U.esc(os ? (os.prazo || '') : '') + '" /></div>' +
        '<div class="field"><label>Status</label><select class="select" id="osStatus">' + statusOpts.map(function (st) { return '<option' + ((os ? os.status : 'Aberta') === st ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select></div>' +
        '<div class="field full"><label class="check"><input type="checkbox" id="osLock"' + (!os || os.lockMold ? ' checked' : '') + ' /> Travar molde para montagem enquanto OS estiver aberta</label></div>' +
      '</div>' + datalist(),
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Salvar OS</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const g = function (q) { return el.querySelector(q).value; };
          const num = g('#osMold').trim().replace(/^M-/, ''), desc = g('#osDesc').trim();
          if (!num || !desc) { U.toast('Informe molde e descrição.', 'warn'); return; }
          const mold = moldByNum(num);
          const rec = {
            molde: num, moldId: mold ? mold.id : '', tipo: g('#osTipo'), descricao: desc,
            oficina: g('#osOficina').trim(), responsavel: g('#osResp').trim(),
            abertura: os ? os.abertura : U.todayISO(), prazo: g('#osPrazo').trim(),
            status: g('#osStatus'), lockMold: Boolean(el.querySelector('#osLock').checked), dataHora: U.todayISO() + ' ' + U.nowHM()
          };
          U.closeModal(true);
          if (os) Object.assign(os, rec);
          else {
            const newId = Store.nextId('OS-' + new Date().getFullYear() + '-', s.moldOs, 3);
            s.moldOs.unshift(Object.assign({ id: newId }, rec));
            Store.addEvent({ tipo: 'MOLDES', detalhes: newId + ' aberta para Molde #' + num + ' (' + rec.tipo + '): ' + desc.slice(0, 80) });
          }
          Cloud.pushMoldesOs(); Store.commit(); U.toast('OS enviada para a Ferramentaria!', 'ok');
        });
      }
    });
  }
  App.openMoldOsModal = function (moldNum) { openOsModal(null, moldNum); };

  function osHTML() {
    const list = Store.state.moldOs, canManage = Store.canManageMoldOs();
    return tabs('os') +
      '<div class="page-head"><div><h1>Ordens de Serviço — Ferramentaria</h1></div><div class="page-actions"><button class="btn btn-primary" type="button" data-new-os>' + U.icon('plus') + 'Abrir Nova OS</button></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl' + (canManage ? ' tbl-click' : '') + ' compact"><thead><tr><th>OS / Prazo</th><th>Molde / Tipo</th><th>Descrição / Oficina</th><th>Solicitante</th><th>Status</th><th></th></tr></thead><tbody>' +
      list.map(function (o) {
        return '<tr' + (canManage ? ' data-os="' + U.esc(o.id) + '"' : '') + '><td class="mono">' + U.esc(o.id) + '<div class="cell-sub">' + (o.prazo ? 'Prazo: ' + U.esc(U.isoBR(o.prazo)) : 'Sem prazo') + '</div></td>' +
          '<td><b class="mono">#' + U.esc(o.molde) + '</b><div class="cell-sub">' + U.esc(o.tipo) + (o.lockMold ? ' • 🔒 Travado' : '') + '</div></td>' +
          '<td>' + U.esc(o.descricao) + '<div class="cell-sub">' + U.esc(o.oficina) + '</div></td>' +
          '<td class="small">' + U.esc(o.responsavel || '—') + '</td>' +
          '<td><span class="badge ' + osStatusTone(o.status) + '">' + U.esc(o.status) + '</span></td>' +
          '<td class="right">' + (canManage ? '<button class="icon-btn sm danger" type="button" data-os-del="' + U.esc(o.id) + '" title="Excluir OS" aria-label="Excluir OS ' + U.esc(o.id) + '">' + U.icon('trash') + '</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>';
  }

  /* ---------- MOVIMENTAÇÕES (COM VÍNCULO OP ↔ MÁQUINA) ---------- */
  function openMoveModal(moldNum) {
    const s = Store.state;
    const machOpts = '<option value="">— Nenhuma (transferência) —</option>' + s.machines.map(function (m) { return '<option value="' + m.id + '">' + m.id + ' — ' + U.esc(m.shortName) + '</option>'; }).join('');
    U.modal({
      title: 'Movimentar / Montar Molde', sub: 'Vincula automaticamente Molde ↔ Máquina ↔ OP na Fábrica e na Nuvem.', icon: 'move', size: 'lg',
      body: '<div class="form-grid cols-2f">' +
        '<div class="field"><label>Tipo *</label><select class="select" id="mvTipo"><option>Montagem</option><option>Desmontagem</option><option>Transferência</option><option>Envio para manutenção</option><option>Retorno de manutenção</option></select></div>' +
        '<div class="field"><label>Nº do Molde *</label><input class="input mono" id="mvMold" list="moldeList" value="' + U.esc(moldNum || '') + '" /></div>' +
        '<div class="field"><label>Origem</label><input class="input" id="mvOrig" placeholder="Ex.: A-33" /></div>' +
        '<div class="field"><label>Destino</label><input class="input" id="mvDest" placeholder="Ex.: M06 ou B-12" /></div>' +
        '<div class="field"><label>Injetora</label><select class="select" id="mvMach">' + machOpts + '</select></div>' +
        '<div class="field"><label>OP vinculada</label><input class="input mono" id="mvOp" placeholder="Ex.: 44720" /></div>' +
        '<div class="field full"><label>Observação</label><input class="input" id="mvObs" /></div>' +
      '</div>' + datalist(),
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Registrar</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const num = $('#mvMold').value.trim().replace(/^M-/, ''), tipo = $('#mvTipo').value, mid = $('#mvMach').value, op = $('#mvOp').value.trim();
          const mold = moldByNum(num); if (!mold) { U.toast('Molde #' + num + ' não encontrado.', 'warn'); return; }
          if (tipo === 'Montagem') {
            const st = Store.moldStatus(mold);
            if (st.os && st.os.lockMold) { U.toast('Molde #' + num + ' bloqueado pela ' + st.os.id + '!', 'err'); return; }
            if (!mid) { U.toast('Selecione a injetora para montagem.', 'warn'); return; }
          }
          U.closeModal(true);
          const mv = {
            id: Store.nextId('MOV-', s.moldMovements, 3), moldId: mold.id, molde: mold.molde, tipo: tipo,
            origem: $('#mvOrig').value.trim() || mold.mountedMachine || mold.locacao || '—',
            destino: tipo === 'Montagem' ? mid : ($('#mvDest').value.trim() || mold.locacao || 'CHÃO'),
            machineId: mid, op: op, responsavel: Store.session ? Store.session.label : 'Ferramentaria',
            data: U.todayISO() + ' ' + U.nowHM(), obs: $('#mvObs').value.trim()
          };
          s.moldMovements.unshift(mv);
          if (tipo === 'Montagem' && mid) {
            const mach = Store.machine(mid);
            if (mach) { mach.molde = mold.molde; if (op) mach.op = op; Cloud.pushMachine(mach); }
          } else if (tipo === 'Desmontagem') {
            const mach = Store.machine(mid || mold.mountedMachine);
            if (mach && String(mach.molde) === String(mold.molde)) { mach.molde = ''; Cloud.pushMachine(mach); }
            if ($('#mvDest').value.trim()) mold.locacao = $('#mvDest').value.trim().toUpperCase();
          } else if (tipo === 'Transferência' && $('#mvDest').value.trim()) {
            mold.locacao = $('#mvDest').value.trim().toUpperCase();
          }
          Store.syncMoldMountsFromMachines();
          Cloud.pushMoldesMovs(); Store.commit();
          U.toast('Movimentação ' + mv.id + ' registrada!', 'ok');
        });
      }
    });
  }

  function movHTML() {
    const list = Store.state.moldMovements;
    return tabs('mov') +
      '<div class="page-head"><div><h1>Movimentações de Moldes</h1></div><div class="page-actions"><button class="btn btn-primary" type="button" data-new-mov>' + U.icon('plus') + 'Registrar Movimentação</button></div></div>' +
      '<div class="card"><div class="card-b"><div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>Data</th><th>Molde</th><th>Tipo</th><th>Origem → Destino</th><th>Injetora / OP</th><th>Responsável</th></tr></thead><tbody>' +
      list.map(function (mv) {
        return '<tr><td class="mono small">' + U.esc(mv.data) + '</td><td class="mono"><b>#' + U.esc(mv.molde) + '</b></td><td><span class="badge b-brand">' + U.esc(mv.tipo) + '</span></td>' +
          '<td class="mono">' + U.esc(mv.origem) + ' → ' + U.esc(mv.destino) + '</td><td class="mono">' + U.esc(mv.machineId || '—') + (mv.op ? ' • OP ' + U.esc(mv.op) : '') + '</td><td>' + U.esc(mv.responsavel || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>';
  }

  V.render = function (sub) {
    if (sub === 'mapa') return mapHTML();
    if (sub === 'os') return osHTML();
    if (sub === 'mov') return movHTML();
    return catalogHTML();
  };
  V.mount = function (root, sub) {
    root.addEventListener('click', function (e) {
      const etq = e.target.closest('[data-etq-mold]'); if (etq) { e.stopPropagation(); openMoldLabelModal(etq.getAttribute('data-etq-mold')); return; }
      const cs = e.target.closest('[data-cstatus]'); if (cs) { cat.status = cs.getAttribute('data-cstatus'); cat.page = 1; App.refresh(); return; }
      const pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { cat.page = Number(pg.getAttribute('data-page')); App.refresh(); return; }
      const mg = e.target.closest('[data-mgroup]'); if (mg) { mapGroup = mg.getAttribute('data-mgroup'); App.refresh(); return; }
      const sl = e.target.closest('[data-slot]'); if (sl) { openMoldModal(sl.getAttribute('data-slot')); return; }
      const tr = e.target.closest('tr[data-mold]'); if (tr) { openMoldModal(tr.getAttribute('data-mold')); return; }
      if (e.target.closest('[data-new-mold]')) { openMoldFormModal(); return; }
      if (e.target.closest('[data-new-os]')) { openOsModal(); return; }
      if (e.target.closest('[data-new-mov]')) { openMoveModal(); return; }
      const od = e.target.closest('[data-os-del]');
      if (od) { e.stopPropagation(); Store.state.moldOs = Store.state.moldOs.filter(function (x) { return x.id !== od.getAttribute('data-os-del'); }); Cloud.pushMoldesOs(); Store.commit(); return; }
      const osr = e.target.closest('tr[data-os]'); if (osr) { openOsModal(osr.getAttribute('data-os')); return; }
      const ex = e.target.closest('[data-mexport]');
      if (ex) U.csv('plasmoto-moldes-' + U.todayISO() + '.csv', ['Molde', 'Código', 'Descrição', 'Locação', 'Máquinas', 'Cav', 'Ciclo', 'Prod/h'], Store.state.molds.map(function (x) { return [x.molde, x.codigo, x.descricao, x.locacao, x.maquina, x.cavidades, x.ciclo, x.prodHora]; }));
    });
    const inp = root.querySelector('#catSearch');
    if (inp) inp.addEventListener('input', U.debounce(function () { cat.q = inp.value; cat.page = 1; App.refresh(); }, 240));
    const grp = root.querySelector('#catGrp');
    if (grp) grp.addEventListener('change', function () { cat.grp = grp.value; cat.page = 1; App.refresh(); });
  };

  App.register(V);
})();
