/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — app.js
   Roteador hash, controle estrito de visibilidade por perfil (Qualidade e
   Liderança veem todas as abas; demais veem resumo + seus módulos),
   Command Palette (Ctrl+K), Modo TV, Tema e Auto-Sync Nuvem
   ========================================================================== */
(function () {
  'use strict';

  const TONES = { brand: '#5b76ff', ok: '#34d399', warn: '#fbbf24', danger: '#fb7185', sky: '#38bdf8', violet: '#a78bfa' };
  const Q_TITLES = {
    analista: 'Analista de Qualidade IA',
    oee: 'OEE — Injeção Plástica', ishikawa: 'Ishikawa — Causa e Efeito (6Ms)', pareto: 'Pareto — Priorização 80/20',
    whys: '5 Porquês & Plano 5W2H', cep: 'CEP + NBR 5426 + Folha Refugo', fmea: 'FMEA — Modos de Falha', gut: 'Matriz GUT', calc: 'Calculadoras de Processo'
  };
  const SUB_CHROME = {
    'utilitarios/borras': { crumb: 'Rotina', title: 'Controle de Borras & Novo Ciclo' },
    'utilitarios/passagem': { crumb: 'Rotina', title: 'Passagem de Turno' },
    'utilitarios/pops': { crumb: 'Rotina', title: 'POPs Ilustrados & Vídeos' },
    'utilitarios/links': { crumb: 'Rotina', title: 'Links & Sistemas Integrados' },
    'moldes/mapa': { crumb: 'Engenharia', title: 'Mapa de Prateleiras (A–E)' },
    'moldes/os': { crumb: 'Engenharia', title: 'Ordens de Serviço — Ferramentaria' },
    'moldes/mov': { crumb: 'Engenharia', title: 'Movimentações de Moldes' }
  };

  // Menu inicial exibido quando sem PIN (visitante): traz todas as funções com acesso por PIN
  const GUEST_NAV = [
    { label: 'Início', items: [
      { id: 'geral', href: '#/geral', icon: 'grid', label: 'Visão Geral (Resumo)', active: function (v) { return v === 'geral'; } }
    ] },
    { label: 'Acessos por PIN', items: [
      { id: 'g-op', loginTarget: 'M01', icon: 'factory', label: 'Operadores (M01–M11)', lock: true },
      { id: 'g-reg', loginTarget: 'REGULADOR', nextRoute: '#/fabrica', icon: 'sliders', label: 'Regulagem & Troca Molde', lock: true },
      { id: 'g-ferr', loginTarget: 'FERRAMENTARIA', nextRoute: '#/moldes', icon: 'box', label: 'Ferramentaria & Moldes', lock: true },
      { id: 'g-bor', loginTarget: 'BORRAS', nextRoute: '#/utilitarios/borras', icon: 'drop', label: 'Controle de Borras', lock: true },
      { id: 'g-pass', loginTarget: 'PASSAGEM_TURNO', nextRoute: '#/utilitarios/passagem', icon: 'calendar', label: 'Passagem de Turno', lock: true },
      { id: 'g-qual', loginTarget: 'QUALIDADE', nextRoute: '#/geral', icon: 'shield', label: 'Qualidade & Liderança', lock: true }
    ] },
    { label: 'Consulta Aberta', items: [
      { id: 'pops', href: '#/utilitarios/pops', icon: 'image', label: 'POPs Ilustrados', active: function (v, sub) { return v === 'utilitarios' && sub === 'pops'; } }
    ] }
  ];

  // Menu completo filtrado dinamicamente por perfil logado
  const NAV = [
    { label: 'Operação', items: [
      { id: 'geral', view: 'geral', href: '#/geral', icon: 'grid', label: 'Visão Geral', active: function (v) { return v === 'geral'; } },
      { id: 'fabrica', view: 'fabrica', href: '#/fabrica', icon: 'factory', label: 'Fábrica', active: function (v) { return v === 'fabrica'; },
        badge: function () { if (!Store.isFullAccess()) return { n: 0 }; return { n: Store.state.machines.filter(function (m) { return Store.isScrapAlert(m) || m.bloqueadaSgq; }).length, alert: true }; } },
      { id: 'rnc', view: 'rnc', href: '#/rnc', icon: 'alert', label: 'RNCs', active: function (v) { return v === 'rnc'; },
        badge: function () { const n = Store.state.rncs.filter(function (r) { return r.status !== 'Encerrada'; }).length; return { n: n, alert: n > 0 }; } },
      { id: 'laudos', view: 'laudos', href: '#/laudos', icon: 'file', label: 'Laudos A4', active: function (v) { return v === 'laudos'; },
        badge: function () { return { n: Store.state.machines.filter(function (m) { return Store.awaitingLaudo(m); }).length }; } }
    ] },
    { label: 'Qualidade & Processo', items: [
      { id: 'qualidade', view: 'qualidade', href: '#/qualidade', icon: 'activity', label: 'Central da Qualidade', active: function (v) { return v === 'qualidade'; },
        badge: function () { if (!window.AiAnalyst) return { n: 0 }; const n = window.AiAnalyst.criticalUnreadCount(); return { n: n, alert: n > 0 }; } },
      { id: 'ficha', view: 'ficha', href: '#/ficha', icon: 'sliders', label: 'Fichas Técnicas + IA', active: function (v) { return v === 'ficha'; } }
    ] },
    { label: 'Engenharia', items: [
      { id: 'moldes', view: 'moldes', href: '#/moldes', icon: 'box', label: 'Moldes & Ferramentaria', active: function (v) { return v === 'moldes'; },
        badge: function () { return { n: Store.state.moldOs.filter(function (o) { return o.status !== 'Concluída' && o.status !== 'Cancelada'; }).length }; } }
    ] },
    { label: 'Rotina', items: [
      { id: 'borras', view: 'utilitarios', sub: 'borras', href: '#/utilitarios/borras', icon: 'drop', label: 'Controle de Borras', active: function (v, sub) { return v === 'utilitarios' && (!sub || sub === 'borras'); } },
      { id: 'passagem', view: 'utilitarios', sub: 'passagem', href: '#/utilitarios/passagem', icon: 'calendar', label: 'Passagem de Turno', active: function (v, sub) { return v === 'utilitarios' && sub === 'passagem'; } },
      { id: 'pops', view: 'utilitarios', sub: 'pops', href: '#/utilitarios/pops', icon: 'image', label: 'POPs Ilustrados', active: function (v, sub) { return v === 'utilitarios' && sub === 'pops'; } },
      { id: 'links', view: 'utilitarios', sub: 'links', href: '#/utilitarios/links', icon: 'link', label: 'Links & Sistemas', active: function (v, sub) { return v === 'utilitarios' && sub === 'links'; } }
    ] },
    { label: 'Administração', items: [
      { id: 'sistema', view: 'sistema', href: '#/sistema', icon: 'cloud', label: 'Nuvem, PINs & Backup', active: function (v) { return v === 'sistema'; } }
    ] }
  ];

  function badgeInfo(def) {
    if (typeof def.badge !== 'function') return { n: 0, alert: false };
    try { return def.badge() || { n: 0, alert: false }; } catch (e) { return { n: 0, alert: false }; }
  }

  function buildNav(viewId, sub) {
    const nav = document.getElementById('sideNav'); if (!nav) return;
    const role = Store.role();

    if (role === 'VISITANTE') {
      nav.innerHTML = GUEST_NAV.map(function (grp) {
        return '<div class="nav-group-label">' + U.esc(grp.label) + '</div>' + grp.items.map(function (it) {
          if (it.loginTarget) {
            return '<button type="button" class="nav-item nav-item-btn" data-nav-login="' + U.esc(it.loginTarget) + '" data-nav-next="' + U.esc(it.nextRoute || '') + '">' +
              U.icon(it.icon) + '<span class="nav-label">' + U.esc(it.label) + '</span>' +
              '<span class="nav-lock" title="Requer PIN">' + U.icon('lock', 'sm') + '</span></button>';
          }
          const act = it.active && it.active(viewId, sub);
          return '<a class="nav-item' + (act ? ' active' : '') + '"' + (act ? ' aria-current="page"' : '') + ' href="' + U.esc(it.href) + '">' +
            U.icon(it.icon) + '<span class="nav-label">' + U.esc(it.label) + '</span></a>';
        }).join('');
      }).join('');
    } else {
      const html = NAV.map(function (grp) {
        const visibleItems = grp.items.filter(function (it) { return Store.canAccess(it.view, it.sub); });
        if (!visibleItems.length) return '';
        return '<div class="nav-group-label">' + U.esc(grp.label) + '</div>' + visibleItems.map(function (it) {
          const bi = badgeInfo(it), n = Number(bi.n) || 0;
          const act = it.active(viewId, sub);
          return '<a class="nav-item' + (act ? ' active' : '') + '"' + (act ? ' aria-current="page"' : '') + ' href="' + U.esc(it.href) + '">' +
            U.icon(it.icon) + '<span class="nav-label">' + U.esc(it.label) + '</span>' +
            (n > 0 ? '<span class="nav-badge' + (bi.alert ? ' alert' : '') + '">' + (n > 99 ? '99+' : n) + '</span>' : '') + '</a>';
        }).join('');
      }).join('');
      const pinsExtra = Store.isFullAccess()
        ? '<button type="button" class="nav-item nav-item-btn" data-open-pins>' + U.icon('lock') + '<span class="nav-label">Ver Códigos PIN</span></button>'
        : '';
      nav.innerHTML = html + pinsExtra;
    }

    // Bottom nav mobile espelhando exatamente as permissões do perfil
    const bn = document.getElementById('bottomNav');
    if (bn) {
      const btns = [{ k: 'geral', href: '#/geral', icon: 'grid', label: 'Resumo' }];
      if (role === 'VISITANTE') {
        btns.push({ k: 'fabrica', loginTarget: 'M01', icon: 'factory', label: 'Operador' });
        btns.push({ k: 'moldes', loginTarget: 'FERRAMENTARIA', nextRoute: '#/moldes', icon: 'box', label: 'Moldes' });
        btns.push({ k: 'borras', loginTarget: 'BORRAS', nextRoute: '#/utilitarios/borras', icon: 'drop', label: 'Borras' });
        btns.push({ k: 'qual', loginTarget: 'QUALIDADE', nextRoute: '#/geral', icon: 'shield', label: 'Qualidade' });
      } else {
        if (Store.canAccess('fabrica')) btns.push({ k: 'fabrica', href: '#/fabrica', icon: 'factory', label: 'Fábrica' });
        if (Store.canAccess('qualidade')) btns.push({ k: 'qualidade', href: '#/qualidade', icon: 'activity', label: 'Qualidade' });
        if (Store.canAccess('moldes')) btns.push({ k: 'moldes', href: '#/moldes', icon: 'box', label: 'Moldes' });
        if (Store.canAccess('ficha') && !Store.canAccess('qualidade')) btns.push({ k: 'ficha', href: '#/ficha', icon: 'sliders', label: 'Fichas' });
        if (Store.canAccess('utilitarios', 'borras')) btns.push({ k: 'utilitarios', href: '#/utilitarios/borras', icon: 'drop', label: 'Borras' });
        if (Store.canAccess('utilitarios', 'passagem') && !Store.canAccess('qualidade')) btns.push({ k: 'utilitarios', href: '#/utilitarios/passagem', icon: 'calendar', label: 'Turno' });
        if (Store.canAccess('sistema')) btns.push({ k: 'sistema', href: '#/sistema', icon: 'cloud', label: 'Nuvem' });
      }
      bn.innerHTML = btns.slice(0, 5).map(function (b) {
        if (b.loginTarget) {
          return '<button type="button" data-nav-login="' + U.esc(b.loginTarget) + '" data-nav-next="' + U.esc(b.nextRoute || '') + '">' + U.icon(b.icon) + '<span>' + b.label + '</span></button>';
        }
        return '<button type="button" data-bnav-href="' + b.href + '" class="' + (viewId === b.k ? 'active' : '') + '"' + (viewId === b.k ? ' aria-current="page"' : '') + '>' + U.icon(b.icon) + '<span>' + b.label + '</span></button>';
      }).join('');
    }
  }

  function updateSessionAndChrome(viewId) {
    const sess = Store.session, isFull = Store.isFullAccess(), isOp = Store.isOperatorKiosk();
    const appEl = document.getElementById('app');
    if (appEl) appEl.classList.toggle('operator-kiosk', isOp);

    const opActs = document.getElementById('opTopActions');
    if (opActs) {
      opActs.classList.toggle('hidden', !isOp);
    }

    const backBtn = document.getElementById('btnTopBack');
    const backLbl = document.getElementById('btnTopBackLabel');
    if (backBtn) {
      const showBack = viewId !== 'geral' || (isOp && sess && sess.machineId);
      backBtn.classList.toggle('hidden', !showBack);
      if (backLbl) {
        backLbl.textContent = (isOp && viewId === 'geral' && sess && sess.machineId)
          ? ('Posto ' + sess.machineId)
          : 'Voltar';
      }
    }

    const btnS = document.getElementById('btnSession');
    const txtS = document.getElementById('topSessionText');
    const btnLogout = document.getElementById('btnTopLogout');
    const sideBtn = document.getElementById('btnSideSession');
    const sideLbl = document.getElementById('sideSessionLabel');
    if (btnS) {
      btnS.classList.toggle('active-role', Boolean(sess));
      btnS.classList.remove('hidden'); // Sempre mostra quem está ativo no momento
      const sIco = btnS.querySelector('use');
      if (sIco) sIco.setAttribute('href', sess ? '#i-user' : '#i-lock');
    }
    if (btnLogout) {
      btnLogout.classList.toggle('hidden', !sess); // Sempre visível quando logado
    }
    if (txtS) txtS.textContent = sess ? sess.label : 'Visitante • Entrar (PIN)';
    if (sideLbl) sideLbl.textContent = sess ? (sess.label + ' • Deslogar') : 'Entrar com PIN';
    if (sideBtn) {
      const ico = sideBtn.querySelector('use');
      if (ico) ico.setAttribute('href', sess ? '#i-logout' : '#i-lock');
    }
    const pinsBtn = document.getElementById('btnPinsDir');
    if (pinsBtn) pinsBtn.classList.toggle('hidden', !isFull);

    const cloudBtn = document.getElementById('btnTopCloud');
    if (cloudBtn) cloudBtn.classList.toggle('hidden', isOp);

    const tvBtn = document.getElementById('btnTvMode');
    if (tvBtn) tvBtn.classList.toggle('hidden', isOp);

    const mpWrap = document.getElementById('machinePickerWrap');
    if (mpWrap) mpWrap.classList.toggle('hidden', !isFull);
    const cmdBtn = document.getElementById('btnCommand');
    if (cmdBtn) cmdBtn.classList.toggle('hidden', !isFull);
    Cloud.updateUI();
  }

  function openSidebar() { document.getElementById('sidebar').classList.add('open'); document.getElementById('sideOverlay').classList.add('show'); }
  function closeSidebar() { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sideOverlay').classList.remove('show'); }

  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('btnTheme');
    if (btn) {
      btn.innerHTML = U.icon(t === 'light' ? 'moon' : 'sun', 'sm') + '<span id="btnThemeLabel">' + (t === 'light' ? 'Escuro' : 'Claro') + '</span>';
      btn.setAttribute('title', t === 'light' ? 'Mudar para tema escuro' : 'Mudar para tema claro');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#edf1f7' : '#070b14');
  }
  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    Store.state.theme = next; applyTheme(next); Store.save();
  }

  function updateMachineUi() {
    const sel = document.getElementById('globalMachineSelect'); if (!sel) return;
    const s = Store.state;
    const sig = s.machines.map(function (m) { return m.id + '|' + m.shortName; }).join(';');
    if (sel.getAttribute('data-sig') !== sig) {
      sel.innerHTML = '<option value="all">Todas as injetoras</option>' + s.machines.map(function (m) {
        return '<option value="' + U.esc(m.id) + '">' + U.esc(m.id + ' — ' + m.shortName) + '</option>';
      }).join('');
      sel.setAttribute('data-sig', sig);
    }
    sel.value = s.ctxMachineId || 'all';
  }

  function parseHash() {
    const h = String(location.hash || '').replace(/^#/, '').replace(/^\/+/, '');
    const segs = h.split('/').filter(Boolean);
    return { viewId: segs[0] || 'geral', sub: segs.slice(1).join('/') };
  }
  function chromeFor(viewId, sub) {
    const view = App.views[viewId];
    if (!view) return { crumb: 'Plasmoto', title: 'Página não encontrada' };
    if (viewId === 'qualidade' && sub) return { crumb: 'Qualidade • Ferramentas', title: Q_TITLES[sub] || view.title };
    if (viewId === 'ficha' && sub) return { crumb: 'Processo • Ficha Técnica', title: 'Ficha Técnica — ' + sub };
    return SUB_CHROME[viewId + (sub ? '/' + sub : '')] || { crumb: view.crumb || 'Plasmoto', title: view.title || viewId };
  }

  function renderView(opts) {
    opts = opts || {};
    let p = parseHash();
    // Bloqueia acesso a rotas restritas para perfis sem permissão
    if (!Store.canAccess(p.viewId, p.sub)) {
      U.toast('Acesso restrito a esta função. Informe o PIN correspondente para abrir.', 'warn');
      p = { viewId: 'geral', sub: '' };
      try { history.replaceState(null, '', '#/geral'); } catch (e) {}
    }
    const view = App.views[p.viewId];
    const root = document.getElementById('viewRoot'); if (!root) return;
    const scrollY = opts.keepScroll ? (window.scrollY || 0) : 0;
    const ch = chromeFor(p.viewId, p.sub);
    document.getElementById('topCrumb').textContent = ch.crumb;
    document.getElementById('topTitle').textContent = ch.title;
    document.title = ch.title + ' — Plasmoto SGQ 3.0';

    root.innerHTML = view ? view.render(p.sub) : '<div class="card card-pad">' + U.empty('search', 'Tela não encontrada', '', '<a class="btn btn-primary mt-8" href="#/geral">Voltar</a>') + '</div>';
    if (view && typeof view.mount === 'function') view.mount(root, p.sub);

    buildNav(p.viewId, p.sub);
    updateSessionAndChrome(p.viewId);
    updateMachineUi();
    updateInstallUi();
    updateFullscreenUi();
    syncWakeLock();
    closeSidebar();
    window.scrollTo(0, opts.keepScroll ? scrollY : 0);
    if (tv.open) renderTvData();
  }

  App.refresh = function () { renderView({ keepScroll: true }); };
  App.go = function (hash) {
    let h = String(hash || '').trim();
    if (!h) return;
    if (h.charAt(0) !== '#') h = '#' + (h.charAt(0) === '/' ? h : '/' + h);
    if (location.hash === h) renderView({ keepScroll: false });
    else location.hash = h;
  };

  /* ---------- COMMAND PALETTE (Ctrl+K — respeita permissões!) ---------- */
  let palette = null;
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function openPalette() {
    if (!Store.isFullAccess()) { App.openLoginModal(); return; }
    const items = [];
    const push = function (it) { items.push(it); };
    push({ group: 'Telas', icon: 'grid', label: 'Visão Geral', href: '#/geral' });
    push({ group: 'Telas', icon: 'factory', label: 'Fábrica — Injetoras M01–M11', href: '#/fabrica' });
    push({ group: 'Telas', icon: 'alert', label: 'RNCs — Não Conformidades', href: '#/rnc' });
    push({ group: 'Telas', icon: 'file', label: 'Laudos A4', href: '#/laudos' });
    push({ group: 'Telas', icon: 'activity', label: 'Central da Qualidade', href: '#/qualidade' });
    push({ group: 'Telas', icon: 'sliders', label: 'Fichas Técnicas + Vídeo IA', href: '#/ficha' });
    push({ group: 'Telas', icon: 'box', label: 'Moldes & Ferramentaria (302)', href: '#/moldes' });
    push({ group: 'Telas', icon: 'drop', label: 'Controle de Borras & Novo Ciclo', href: '#/utilitarios/borras' });
    push({ group: 'Telas', icon: 'image', label: 'POPs Ilustrados', href: '#/utilitarios/pops' });
    push({ group: 'Telas', icon: 'cloud', label: 'Nuvem, Modo Teste & PINs', href: '#/sistema' });
    Store.state.machines.forEach(function (m) { push({ group: 'Injetoras', icon: 'cpu', label: m.id + ' — ' + m.shortName + ' (OP ' + (m.op || '—') + ')', href: '#/fabrica/' + m.id }); });
    push({ group: 'Ações', icon: 'video', label: 'Importar Setup CLP por Vídeo (IA)', run: function () { App.go('#/ficha'); setTimeout(function () { App.openVideoAiModal('M01'); }, 80); } });
    push({ group: 'Ações', icon: 'tv', label: 'Ativar Modo TV', run: openTv });
    push({ group: 'Ações', icon: 'refresh', label: 'Sincronizar Nuvem Agora', run: function () { Cloud.syncAll(false); } });

    const root = document.getElementById('paletteRoot');
    root.innerHTML = '<div class="palette-backdrop" data-pb><div class="palette"><div class="palette-input-wrap">' + U.icon('search') + '<input class="palette-input" id="palInp" placeholder="Buscar telas, máquinas ou ações…" /><kbd>Esc</kbd></div><div class="palette-list" id="palList"></div></div></div>';
    palette = { root: root, inp: root.querySelector('#palInp'), list: root.querySelector('#palList'), items: items, filtered: items };
    function draw() {
      const q = norm(palette.inp.value);
      palette.filtered = items.filter(function (it) { return !q || norm(it.label + ' ' + it.group).indexOf(q) >= 0; });
      palette.list.innerHTML = palette.filtered.map(function (it, i) {
        return '<div class="palette-item" data-pi="' + i + '">' + U.icon(it.icon) + '<span>' + U.esc(it.label) + '</span><span class="k-hint">' + U.esc(it.group) + '</span></div>';
      }).join('') || '<div class="empty"><strong>Nada encontrado</strong></div>';
    }
    function closeP() { root.innerHTML = ''; palette = null; }
    draw(); palette.inp.focus();
    palette.inp.addEventListener('input', draw);
    palette.inp.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeP(); else if (e.key === 'Enter' && palette.filtered[0]) { const it = palette.filtered[0]; closeP(); if (it.href) App.go(it.href); else if (it.run) it.run(); } });
    root.querySelector('[data-pb]').addEventListener('mousedown', function (e) { if (e.target.hasAttribute('data-pb')) closeP(); });
    palette.list.addEventListener('click', function (e) { const el = e.target.closest('[data-pi]'); if (!el) return; const it = palette.filtered[Number(el.getAttribute('data-pi'))]; closeP(); if (it.href) App.go(it.href); else if (it.run) it.run(); });
  }

  /* ---------- MODO TV ---------- */
  const tv = { open: false, tClock: null, tData: null, keyH: null };
  function renderTvData() {
    const box = document.getElementById('tvData'); if (!box) return;
    const s = Store.state;
    const prod = s.machines.reduce(function (a, m) { return a + (Number(m.prod) || 0); }, 0);
    const meta = s.machines.reduce(function (a, m) { return a + (Number(m.meta) || 0); }, 0);
    const ref = s.machines.reduce(function (a, m) { return a + (Number(m.refugo) || 0); }, 0);
    const totalDown = s.machines.reduce(function (a, m) { return a + Store.downtime(m); }, 0);
    const avgAvail = s.machines.length ? s.machines.reduce(function (a, m) { return a + Store.availability(m); }, 0) / s.machines.length : 100;
    const activeCount = s.machines.filter(function (m) { return U.machineStatus(m).label === 'Em Produção'; }).length;
    const awaiting = s.machines.filter(function (m) { return Store.awaitingLaudo(m); }).length;
    const openR = s.rncs.filter(function (r) { return r.status !== 'Encerrada'; }).length;

    const cards = s.machines.map(function (m) {
      const st = U.machineStatus(m), pct = Store.progress(m), sp = Store.scrapPct(m), dn = Store.downtime(m), av = Store.availability(m);
      const rncs = Store.openRncs(m.id);
      const isAlert = Store.isScrapAlert(m), hasRnc = rncs.length > 0;
      const wg = String(m.workflowStage || '').toUpperCase();
      const toneCls = (m.bloqueadaSgq || hasRnc) ? ' is-danger' : isAlert ? ' is-alert' : st.chipTone === 'ok' ? ' is-ok' : st.chipTone === 'info' ? ' is-info' : '';
      const pillCls = st.chipTone === 'warn' ? ' warn' : st.chipTone === 'danger' ? ' danger' : st.chipTone === 'info' ? ' info' : st.chipTone === 'slate' ? ' slate' : '';

      const alertStrips = [];
      if (m.bloqueadaSgq) {
        alertStrips.push('<div class="tv-alert-strip danger">Bloqueada SGQ • Aguardando Qualidade</div>');
      }
      if (isAlert) {
        alertStrips.push('<div class="tv-alert-strip warn">Alerta Refugo: ' + U.fmt(m.refugo, 0) + ' (' + U.fmt(sp, 1) + '%) • Qualidade atuar</div>');
      }
      if (hasRnc) {
        alertStrips.push('<div class="tv-alert-strip danger">RNC Aberta: ' + U.esc(rncs.map(function (r) { return r.id; }).join(', ')) + '</div>');
      }
      if (wg === 'AGUARDANDO_SETUP') {
        alertStrips.push('<div class="tv-alert-strip warn">Aguardando Trocador de Molde</div>');
      } else if (wg === 'AGUARDANDO_REGULAGEM') {
        const wMin = Store.waitRegMinutes(m);
        alertStrips.push('<div class="tv-alert-strip ' + (wMin >= 10 ? 'danger' : wMin >= 5 ? 'warn' : 'violet') + '">Aguardando Regulador' + (m.setupFimAt && !m.regulagemInicioAt ? ' • Espera: ' + wMin + ' min' : '') + '</div>');
      } else if (wg === 'AGUARDANDO_QUALIDADE') {
        alertStrips.push('<div class="tv-alert-strip info">Aguardando 1ª Peça (Qualidade)</div>');
      } else if (Store.awaitingLaudo(m)) {
        alertStrips.push('<div class="tv-alert-strip info">OP Finalizada • Emitir Laudo A4</div>');
      }
      const alertsHtml = alertStrips.length ? '<div class="tv-alerts">' + alertStrips.slice(0, 2).join('') + '</div>' : '';

      return '<div class="tv-mach' + toneCls + '">' +
        '<div class="tv-mach-top"><div class="tv-mach-id"><b>' + m.id + '</b><span>' + U.esc(m.shortName) + '</span></div><span class="tv-pill' + pillCls + '">' + U.esc(st.label) + '</span></div>' +
        '<div><div class="tv-op">OP ' + U.esc(m.op || '—') + ' • ' + U.esc(m.peca || '—') + (m.molde ? ' • Molde ' + U.esc(m.molde) : '') + '</div>' +
        '<div class="tv-desc">' + U.esc(m.descricao || 'Sem produto ativo') + '</div></div>' +
        alertsHtml +
        '<div class="tv-mini-row">' +
          '<div class="tv-mini' + (dn > 0 ? ' warn' : '') + '"><span>Paradas</span><b>' + U.fmtMin(dn) + '</b></div>' +
          '<div class="tv-mini"><span>Disp.</span><b>' + U.fmt(av, 0) + '%</b></div>' +
          '<div class="tv-mini' + (isAlert ? ' bad' : '') + '"><span>Refugo</span><b>' + U.fmt(m.refugo, 0) + ' (' + U.fmt(sp, 1) + '%)</b></div>' +
        '</div>' +
        '<div class="tv-op-line">' +
          (m.lastOperator
            ? '<span class="dot-on"></span><span>Logado na máquina: <b>' + U.esc(m.lastOperator) + '</b></span>'
            : '<span class="dot-off"></span><span>Nenhum operador logado</span>') +
        '</div>' +
        '<div><div class="tv-nums"><span><b>' + U.fmt(m.prod, 0) + '</b> / ' + U.fmt(m.meta, 0) + ' pçs</span><b>' + U.fmt(pct, 0) + '%</b></div>' +
        '<div class="tv-bar' + (pct >= 100 ? ' ok' : isAlert ? ' warn' : '') + '" style="margin-top:4px"><i style="width:' + U.clamp(pct, 0, 100).toFixed(1) + '%"></i></div></div>' +
      '</div>';
    }).join('');

    const summaryCard = '<div class="tv-mach tv-summary">' +
      '<div class="tv-mach-top"><div class="tv-mach-id"><b>SGQ</b><span>Resumo Geral do Turno</span></div><span class="tv-pill">' + activeCount + '/' + s.machines.length + ' Ativas</span></div>' +
      '<div class="tv-sum-grid">' +
        '<div class="tv-sum-box"><span>Produção Total</span><b>' + U.fmt(prod, 0) + '</b><small>' + U.fmt(meta ? prod / meta * 100 : 0, 1) + '% da meta (' + U.fmt(meta, 0) + ')</small></div>' +
        '<div class="tv-sum-box"><span>Disponibilidade</span><b>' + U.fmt(avgAvail, 1) + '%</b><small>' + U.fmtMin(totalDown) + ' paradas</small></div>' +
        '<div class="tv-sum-box"><span>Refugo Total</span><b style="color:' + (ref > 0 ? '#fbbf24' : '#34d399') + '">' + U.fmt(ref, 0) + '</b><small>pçs acumuladas</small></div>' +
        '<div class="tv-sum-box"><span>Atenção SGQ</span><b style="color:' + (openR > 0 ? '#fb7185' : '#38bdf8') + '">' + openR + ' RNC</b><small>' + awaiting + ' aguard. laudo</small></div>' +
      '</div>' +
    '</div>';

    box.innerHTML = '<div class="tv-grid">' + cards + summaryCard + '</div>';
  }
  /* ---------- TELA CHEIA (MODO POSTO DE TRABALHO EM TABLET) ---------- */
  let opPseudoFs = false;
  let opHadNativeFs = false;
  function isFullscreenNow() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement) || opPseudoFs;
  }
  function updateFullscreenUi() {
    const fs = isFullscreenNow();
    const label = fs ? 'Sair Tela Cheia' : 'Tela Cheia';
    const ico = fs ? 'minimize' : 'maximize';
    document.body.classList.toggle('op-fs-active', fs && Store.isOperatorKiosk());
    const btnTop = document.getElementById('btnOpFullscreen');
    if (btnTop) {
      btnTop.innerHTML = U.icon(ico, 'sm') + '<span>' + label + '</span>';
      btnTop.classList.toggle('btn-primary', fs);
    }
    U.$$('[data-act="op-fullscreen"]').forEach(function (b) {
      b.innerHTML = U.icon(ico, 'sm') + '<span>' + label + '</span>';
      b.classList.toggle('btn-primary', fs);
    });
  }
  App.isFullscreen = isFullscreenNow;
  App.toggleFullscreen = function () {
    const doc = document, rootEl = document.documentElement;
    const nativeFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
    if (nativeFs || opPseudoFs) {
      opPseudoFs = false;
      opHadNativeFs = false;
      const ex = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (nativeFs && ex) { try { Promise.resolve(ex.call(doc)).catch(function () {}); } catch (e) {} }
      updateFullscreenUi();
      return;
    }
    // Ativa imediatamente o modo expandido (oculta topbar/rodapé) e solicita Fullscreen nativo em paralelo
    opPseudoFs = true;
    updateFullscreenUi();
    const req = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
    if (req) {
      try {
        Promise.resolve(req.call(rootEl))
          .then(function () { if (document.fullscreenElement || document.webkitFullscreenElement) opHadNativeFs = true; updateFullscreenUi(); })
          .catch(function () { updateFullscreenUi(); });
      } catch (e) {}
    }
  };
  const onFsChange = function () {
    const nativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (nativeFs) opHadNativeFs = true;
    else if (opHadNativeFs) { opHadNativeFs = false; opPseudoFs = false; }
    updateFullscreenUi();
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  /* ---------- SCREEN WAKE LOCK (TELA ACESA NO TABLET OPERADOR E MODO TV) ---------- */
  let wakeLockSentinel = null;
  async function syncWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    const shouldHold = tv.open || Store.isOperatorKiosk();
    if (shouldHold && document.visibilityState === 'visible') {
      if (!wakeLockSentinel) {
        try {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
          wakeLockSentinel.addEventListener('release', function () { wakeLockSentinel = null; });
        } catch (e) {}
      }
    } else if (!shouldHold && wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch (e) {}
      wakeLockSentinel = null;
    }
  }
  document.addEventListener('visibilitychange', function () { syncWakeLock(); });

  /* ---------- AUTO-SYNC SILENCIOSO (45s SEM INTERROMPER DIGITAÇÃO/MODAIS) ---------- */
  let autoSyncTimer = null;
  function startAutoSync() {
    if (autoSyncTimer) clearInterval(autoSyncTimer);
    const sec = Math.max(20, Number(Store.state && Store.state.config && Store.state.config.autoSyncSec) || 45);
    autoSyncTimer = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (tv.open) return; // Modo TV tem seu próprio ciclo de 30s
      if (document.querySelector('#modalRoot .modal')) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      Cloud.syncAll(true);
    }, sec * 1000);
  }

  function openTv() {
    const root = document.getElementById('tvRoot'); if (!root) return;
    root.innerHTML = '<div class="tv"><div class="tv-head"><div class="tv-brand"><img src="assets/logo.jpg" alt="Plasmoto" /><div><h2>Gestão à Vista • Plasmoto SGQ 3.0</h2><p>Acompanhamento em tempo real das 11 injetoras • Atualiza a cada 30s</p></div></div><div class="tv-head-right"><div class="tv-clock"><strong id="tvClock">--:--:--</strong><span id="tvDate"></span></div><button class="btn btn-sm tv-exit" type="button" data-tv-close style="background:#101a2f;border-color:rgba(148,163,184,.35);color:#eaf1ff">' + U.icon('x', 'sm') + 'Sair da TV</button></div></div><div id="tvData" class="tv-data"></div></div>';
    tv.open = true; document.body.style.overflow = 'hidden';
    syncWakeLock();
    const tick = function () { const n = new Date(), c = document.getElementById('tvClock'); if (c) c.textContent = U.pad(n.getHours()) + ':' + U.pad(n.getMinutes()) + ':' + U.pad(n.getSeconds()); };
    tick(); renderTvData();
    tv.tClock = setInterval(tick, 1000); tv.tData = setInterval(function () { Cloud.syncAll(true); }, 30000);
    root.querySelector('[data-tv-close]').addEventListener('click', closeTv);
    tv.keyH = function (e) { if (e.key === 'Escape') closeTv(); }; document.addEventListener('keydown', tv.keyH);
    const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (req && !document.fullscreenElement) { try { Promise.resolve(req.call(document.documentElement)).catch(function () {}); } catch (e) {} }
  }
  function closeTv() {
    tv.open = false; clearInterval(tv.tClock); clearInterval(tv.tData);
    if (tv.keyH) document.removeEventListener('keydown', tv.keyH);
    document.getElementById('tvRoot').innerHTML = ''; document.body.style.overflow = '';
    const ex = document.exitFullscreen || document.webkitExitFullscreen;
    if (document.fullscreenElement && ex) { try { Promise.resolve(ex.call(document)).catch(function () {}); } catch (e) {} }
    syncWakeLock();
  }
  App.openTv = openTv;

  /* ---------- PWA — INSTALAR COMO APP (ANDROID TABLET / CELULAR / iOS) ---------- */
  let deferredInstallPrompt = null;
  function isStandaloneApp() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function updateInstallUi() {
    const installed = isStandaloneApp();
    ['btnInstallApp'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', installed);
    });
    U.$$('[data-act="install-app"]').forEach(function (el) { el.classList.toggle('hidden', installed); });
  }
  App.triggerInstallApp = async function () {
    if (isStandaloneApp()) {
      U.toast('O Portal SGQ já está instalado como aplicativo neste aparelho!', 'ok');
      return;
    }
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          U.toast('Aplicativo instalado! Agora você pode abrir direto pela tela inicial.', 'ok');
          deferredInstallPrompt = null;
          updateInstallUi();
          return;
        }
      } catch (e) {}
    }
    const ua = String(navigator.userAgent || '');
    const isIOS = /iPad|iPhone|iPod/i.test(ua);
    const body =
      '<div class="alert info mb-12">' + U.icon('download') + '<div><strong>Salvar na Tela Inicial (App em Tela Cheia):</strong> funciona perfeitamente em tablets Android no pé de máquina, celulares Android e iPhone/iPad.</div></div>' +
      '<div class="stack gap-10">' +
        '<div class="card card-soft" style="' + (!isIOS ? 'border-color:var(--brand)' : '') + '">' +
          '<strong class="small" style="display:block;margin-bottom:6px">Android (Tablet e Celular — Google Chrome / Edge)</strong>' +
          '<ol style="padding-left:18px;list-style:decimal;display:flex;flex-direction:column;gap:4px" class="small muted">' +
            '<li>Toque no menu <strong>⋮</strong> (três pontinhos) no canto superior direito do navegador.</li>' +
            '<li>Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>' +
            '<li>Confirme em <strong>Instalar</strong> — o ícone da Plasmoto aparecerá na tela inicial e abrirá em tela cheia como um app nativo.</li>' +
          '</ol>' +
        '</div>' +
        '<div class="card card-soft" style="' + (isIOS ? 'border-color:var(--brand)' : '') + '">' +
          '<strong class="small" style="display:block;margin-bottom:6px">iPhone / iPad (Safari)</strong>' +
          '<ol style="padding-left:18px;list-style:decimal;display:flex;flex-direction:column;gap:4px" class="small muted">' +
            '<li>Toque no ícone de <strong>Compartilhar</strong> (quadrado com seta para cima) na barra do Safari.</li>' +
            '<li>Role e toque em <strong>Adicionar à Tela de Início</strong>.</li>' +
            '<li>Toque em <strong>Adicionar</strong> no canto superior direito.</li>' +
          '</ol>' +
        '</div>' +
      '</div>';
    U.modal({
      title: 'Instalar Plasmoto SGQ como App',
      sub: 'Acesso em 1 toque e tela cheia no tablet ou celular.',
      icon: 'download', size: 'md', body: body,
      footer: '<button class="btn btn-primary" type="button" data-ok>Entendi</button>',
      onMount: function (el, close) { el.querySelector('[data-ok]').addEventListener('click', function () { close(true); }); }
    });
  };
  function initPwa() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallUi();
    });
    window.addEventListener('appinstalled', function () {
      deferredInstallPrompt = null;
      updateInstallUi();
      U.toast('Plasmoto SGQ instalado na tela inicial!', 'ok');
    });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
    updateInstallUi();
  }

  function boot() {
    Store.init();
    applyTheme(Store.state.theme || 'dark');
    document.getElementById('btnTheme').addEventListener('click', toggleTheme);
    document.getElementById('btnMenu').addEventListener('click', openSidebar);
    document.getElementById('btnCloseSidebar').addEventListener('click', closeSidebar);
    document.getElementById('sideOverlay').addEventListener('click', closeSidebar);
    document.getElementById('btnCommand').addEventListener('click', openPalette);
    document.getElementById('btnTvMode').addEventListener('click', openTv);
    document.getElementById('btnSession').addEventListener('click', function () { App.openLoginModal(); });
    document.getElementById('btnSideSession').addEventListener('click', function () {
      closeSidebar();
      if (Store.session) {
        if (isFullscreenNow()) App.toggleFullscreen();
        Store.logout();
        U.toast('Você foi deslogado. Retornando à Visão Geral.', 'info');
        App.go('#/geral');
      } else {
        App.openLoginModal();
      }
    });
    document.getElementById('btnSideCloud').addEventListener('click', function () { Cloud.syncAll(false); });
    document.getElementById('btnTopCloud').addEventListener('click', function () {
      Cloud.syncAll(false);
    });
    const btnOff = document.getElementById('btnOfflineQueue');
    if (btnOff) btnOff.addEventListener('click', function () {
      Cloud.flushQueue().then(function (sent) {
        if (sent > 0) U.toast(sent + ' envio(s) pendente(s) reenviado(s)!', 'ok');
        else Cloud.syncAll(false);
      });
    });
    const btnPins = document.getElementById('btnPinsDir');
    if (btnPins) btnPins.addEventListener('click', function () { App.openPinsDirectoryModal(); });
    const btnInstall = document.getElementById('btnInstallApp');
    if (btnInstall) btnInstall.addEventListener('click', function () { closeSidebar(); App.triggerInstallApp(); });
    initPwa();
    startAutoSync();
    const btnTopBack = document.getElementById('btnTopBack');
    if (btnTopBack) btnTopBack.addEventListener('click', function () {
      const p = parseHash(), sess = Store.session;
      if (Store.isOperatorKiosk() && p.viewId === 'geral' && sess && sess.machineId) {
        App.go('#/fabrica/' + sess.machineId);
      } else if (window.history.length > 1) {
        window.history.back();
      } else {
        App.go('#/geral');
      }
    });
    const btnOpFs = document.getElementById('btnOpFullscreen');
    if (btnOpFs) btnOpFs.addEventListener('click', function () { App.toggleFullscreen(); });
    const btnTopLogout = document.getElementById('btnTopLogout');
    if (btnTopLogout) btnTopLogout.addEventListener('click', function () {
      if (isFullscreenNow()) App.toggleFullscreen();
      Store.logout();
      U.toast('Você foi deslogado. Retornando à Visão Geral.', 'info');
      App.go('#/geral');
    });
    document.getElementById('sideNav').addEventListener('click', function (e) {
      const lg = e.target.closest('[data-nav-login]');
      if (lg) {
        closeSidebar();
        App.openLoginModal(lg.getAttribute('data-nav-login'), lg.getAttribute('data-nav-next') || '');
        return;
      }
      if (e.target.closest('[data-open-pins]')) {
        closeSidebar();
        App.openPinsDirectoryModal();
      }
    });
    document.getElementById('globalMachineSelect').addEventListener('change', function (e) {
      Store.state.ctxMachineId = e.target.value || 'all'; Store.commit();
    });
    document.getElementById('bottomNav').addEventListener('click', function (e) {
      const lg = e.target.closest('[data-nav-login]');
      if (lg) { App.openLoginModal(lg.getAttribute('data-nav-login'), lg.getAttribute('data-nav-next') || ''); return; }
      const b = e.target.closest('[data-bnav-href]'); if (b) App.go(b.getAttribute('data-bnav-href'));
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    });
    Store.subscribe(function () { App.refresh(); });
    window.addEventListener('hashchange', function () { renderView({ keepScroll: false }); });
    // Sempre iniciar na Visão Geral sem PIN quando não houver sessão ativa
    if (!Store.session || !location.hash || location.hash === '#') {
      try { history.replaceState(null, '', '#/geral'); } catch (e) {}
    }
    renderView({ keepScroll: false });
    Cloud.syncAll(true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
