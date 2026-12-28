/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — store.js
   Estado unificado + Sessão & Permissões por Perfil (Qualidade/Liderança,
   Regulador, Trocador, Operador, Visitante) + Regras de Negócio
   ========================================================================== */
window.Store = (function () {
  'use strict';
  const KEY = 'plasmoto_sgq_v3_prod';
  const SESSION_KEY = 'plasmoto_sgq_v3_prod_session';
  const DATA = window.PLASMOTO_DATA;
  let state = null;
  let session = null;
  const listeners = [];

  const SEED_REFUGO_LOG = {
    M01: [['Rebarba (excesso nas bordas)', 10]],
    M02: [['Injeção incompleta (peça curta)', 24], ['Rebarba (excesso nas bordas)', 15]],
    M03: [['Mancha de queima / ponto preto', 12]],
    M06: [['Empenamento (peça torta)', 2]],
    M08: [['Fragilidade / trinca ou quebra', 87]],
    M09: [['Rebarba (excesso nas bordas)', 86]]
  };

  function buildSeed() {
    const D = DATA;
    const machines = U.clone(D.machines).map(function (m) {
      const finalizada = m.status === 'Produção Finalizada';
      const log = (SEED_REFUGO_LOG[m.id] || []).map(function (pair) {
        return { id: U.uid('rl'), hora: '15:40', tipo: pair[0], qtd: pair[1], responsavel: 'Qualidade / SGQ' };
      });
      return Object.assign({}, m, {
        workflowStage: m.workflowStage || (finalizada ? 'AGUARDANDO_LAUDO' : 'LIBERADA'),
        bloqueadaSgq: false,
        refugoLog: log,
        opHistory: Array.isArray(m.opHistory) ? m.opHistory : [],
        timer: { running: false, elapsedMs: 0, startedAt: null },
        setupFimAt: '',
        regulagemInicioAt: '',
        esperaRegMin: 0,
        obs: '',
        loadedAt: Date.now()
      });
    });

    const molds = U.clone(D.molds);
    molds.forEach(function (x) { x.mountedMachine = ''; x.mountedOp = ''; });
    const byNum = {};
    molds.forEach(function (x) { const k = String(x.molde || '').trim(); if (k && !byNum[k]) byNum[k] = x; });
    machines.forEach(function (m) {
      const k = String(m.molde || '').trim().replace(/^M-/, '');
      m.molde = k;
      if (k && byNum[k] && !byNum[k].mountedMachine) {
        byNum[k].mountedMachine = m.id;
        byNum[k].mountedOp = m.op;
      }
    });

    const now = Date.now();
    const os1Mold = byNum['115'];
    const os2Mold = byNum['436'];
    const movMold = byNum['277'];
    const moldOs = [
      {
        id: 'OS-2026-001', moldId: os1Mold ? os1Mold.id : '', molde: '115', tipo: 'Preventiva', lockMold: true,
        descricao: 'Revisão preventiva das saídas de gases, limpeza e lubrificação dos pinos extratores.',
        oficina: 'Ferramentaria interna', responsavel: 'Ferramentaria', abertura: U.addDaysISO(-6),
        prazo: U.addDaysISO(2), status: 'Em andamento', custo: 0
      },
      {
        id: 'OS-2026-002', moldId: os2Mold ? os2Mold.id : '', molde: '436', tipo: 'Corretiva', lockMold: true,
        descricao: 'Recuperação de linha de fechamento com solda e usinagem; polimento da cavidade.',
        oficina: 'Terceiro — Retífica parceira', responsavel: 'Ferramentaria', abertura: U.addDaysISO(-2),
        prazo: U.addDaysISO(5), status: 'Aberta', custo: 480
      }
    ];
    const moldMovements = [
      {
        id: 'MOV-001', moldId: movMold ? movMold.id : '', molde: '277', tipo: 'Montagem', origem: 'A-33', destino: 'M06',
        machineId: 'M06', op: '44603', responsavel: 'Trocador de Molde', data: U.addDaysISO(-3) + ' 07:40',
        obs: 'Montagem para início da OP 44603 (Protetor Escapamento N-MAX).'
      },
      {
        id: 'MOV-002', moldId: os1Mold ? os1Mold.id : '', molde: '115', tipo: 'Transferência', origem: 'CHÃO', destino: 'Ferramentaria',
        machineId: '', op: '', responsavel: 'Ferramentaria', data: U.addDaysISO(-6) + ' 09:15',
        obs: 'Enviado para manutenção preventiva (OS-2026-001).'
      }
    ];

    const quality = U.clone(D.qualitySeed);
    const laudos = U.clone(D.laudos).map(function (l) { return Object.assign({ createdAt: now }, l); });

    return {
      version: 3,
      savedAt: now,
      theme: 'dark',
      ctxMachineId: 'all',
      config: U.clone(D.config),
      machines: machines,
      molds: molds,
      moldOs: moldOs,
      moldMovements: moldMovements,
      sheets: U.clone(D.sheets),
      runs: U.clone(D.runs),
      rncs: U.clone(D.rncs),
      events: U.clone(D.events),
      laudos: laudos,
      quality: quality,
      borras: [],
      borrasCloud: [],
      borraDraft: { polimero: 'PP (Polipropileno Industrial)', cor: 'Preto', tipo: 'Borra', local: 'Moinho' },
      customCatalog: {},
      aiInsights: [],
      lastBackupInfo: null
    };
  }

  function migrate(s) {
    const seed = buildSeed();
    if (!s || typeof s !== 'object' || !Array.isArray(s.machines)) return seed;
    const merged = Object.assign(seed, s, {
      version: 3,
      config: Object.assign({}, seed.config, s.config || {}),
      quality: Object.assign({}, seed.quality, s.quality || {})
    });
    if (!merged.config.pinQuality) merged.config.pinQuality = '9999';
    if (!merged.config.pinLideranca || merged.config.pinLideranca === '8888') merged.config.pinLideranca = merged.config.pinQuality || '9999';
    if (!merged.config.pinRegulador) merged.config.pinRegulador = '5555';
    if (!merged.config.pinTrocador) merged.config.pinTrocador = merged.config.pinRegulador || '5555';
    if (!merged.config.pinFerramentaria) merged.config.pinFerramentaria = '1212';
    if (!merged.config.pinBorras) merged.config.pinBorras = '1313';
    if (!merged.config.pinPassagem) merged.config.pinPassagem = '1414';
    if (merged.config.holidayWeek === undefined) merged.config.holidayWeek = false;
    if (!merged.config.shiftMinutes || Number(merged.config.shiftMinutes) === 600) {
      merged.config.shiftMinutes = Store.autoShiftMinutes ? Store.autoShiftMinutes(Boolean(merged.config.holidayWeek)) : 570;
    }
    if (!Array.isArray(merged.quality.actions5w2h)) {
      merged.quality.actions5w2h = Array.isArray(merged.quality.actions) ? merged.quality.actions : seed.quality.actions5w2h;
    }
    if (!Array.isArray(merged.quality.tally)) merged.quality.tally = seed.quality.tally;
    if (!Array.isArray(merged.quality.passagensTurno)) merged.quality.passagensTurno = [];
    if (!Array.isArray(merged.borrasCloud)) merged.borrasCloud = [];
    if (!Array.isArray(merged.aiInsights)) merged.aiInsights = [];
    merged.machines.forEach(function (m) {
      if (!Array.isArray(m.paradasTurno)) m.paradasTurno = [];
      if (!Array.isArray(m.refugoLog)) m.refugoLog = [];
      if (!Array.isArray(m.opHistory)) m.opHistory = [];
      if (!m.timer || typeof m.timer !== 'object') m.timer = { running: false, elapsedMs: 0, startedAt: null };
      if (m.setupFimAt === undefined) m.setupFimAt = '';
      if (m.regulagemInicioAt === undefined) m.regulagemInicioAt = '';
      if (m.esperaRegMin === undefined || isNaN(Number(m.esperaRegMin))) m.esperaRegMin = 0;
      if (m.bloqueadaSgq === undefined) m.bloqueadaSgq = false;
      if (!m.workflowStage) m.workflowStage = m.status === 'Produção Finalizada' ? 'AGUARDANDO_LAUDO' : 'LIBERADA';
    });
    return merged;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return migrate(JSON.parse(raw));
    } catch (e) {}
    return buildSeed();
  }
  function loadSession() {
    try {
      // Remove sessão persistida antiga do localStorage para sempre iniciar sem PIN ao abrir o portal
      localStorage.removeItem(SESSION_KEY);
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function persist(silent) {
    state.savedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { if (!silent) U.toast('Armazenamento local cheio ou bloqueado.', 'err'); }
  }
  function persistSession() {
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  const Store = {
    KEY: KEY,
    init: function () {
      state = load();
      session = loadSession();
      persist(true);
      return state;
    },
    get state() { return state; },
    get session() { return session; },
    setSession: function (sess) {
      session = sess || null;
      persistSession();
      listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
    },
    logout: function () {
      session = null;
      persistSession();
      listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
    },

    /* ---------- Permissões por Perfil (controle estrito por função) ----------
       Visitante (sem PIN): inicia sempre na Visão Geral (resumo público limpo), sem exibir menus de PIN
       Operador (1001–1011): tela focada exclusivamente no seu posto de trabalho (sua máquina M01–M11)
       Trocador de Molde (5555): Fábrica (Setup / Troca de Molde) + Gestão de Ferramentaria e Moldes
       Regulador (5555): Fábrica (Regulagem / Troca de Molde) + Fichas Técnicas + Gestão de Ferramentaria e Moldes
       Ferramentaria (1212): Gestão de Ferramentaria e Moldes (cadastro, etiquetas, prateleiras, OS e movs)
       Borras (1313): Controle de Borras & Novo Ciclo
       Passagem de Turno (1414): Passagem de Turno
       Qualidade & Liderança (9999): Acesso IRRESTRITO a TODO o conteúdo, abas e códigos PIN!
    */
    role: function () { return session && session.role ? session.role : 'VISITANTE'; },
    isFullAccess: function () { const r = Store.role(); return r === 'QUALIDADE' || r === 'LIDERANCA'; },
    isOperatorKiosk: function () { return Store.role() === 'OPERADOR'; },
    defaultRoute: function () {
      const r = Store.role();
      if (r === 'OPERADOR' && session && session.machineId) return '#/fabrica/' + session.machineId;
      if (r === 'REGULADOR' || r === 'TROCADOR') return '#/fabrica';
      if (r === 'FERRAMENTARIA') return '#/moldes';
      if (r === 'BORRAS') return '#/utilitarios/borras';
      if (r === 'PASSAGEM_TURNO') return '#/utilitarios/passagem';
      return '#/geral';
    },
    canAccess: function (viewId, sub) {
      const r = Store.role();
      if (r === 'QUALIDADE' || r === 'LIDERANCA') return true;
      if (r === 'VISITANTE') return viewId === 'geral';
      if (r === 'OPERADOR') return viewId === 'fabrica';
      if (r === 'REGULADOR') return viewId === 'fabrica' || viewId === 'moldes' || viewId === 'ficha';
      if (r === 'TROCADOR') return viewId === 'fabrica' || viewId === 'moldes';
      if (r === 'FERRAMENTARIA') return viewId === 'moldes';
      if (r === 'BORRAS') return viewId === 'utilitarios' && (!sub || sub === 'borras');
      if (r === 'PASSAGEM_TURNO') return viewId === 'utilitarios' && sub === 'passagem';
      return false;
    },
    canEditMolds: function () {
      const r = Store.role();
      return r === 'QUALIDADE' || r === 'LIDERANCA' || r === 'FERRAMENTARIA' || r === 'REGULADOR';
    },
    canManageMoldOs: function () {
      const r = Store.role();
      return r === 'QUALIDADE' || r === 'LIDERANCA' || r === 'FERRAMENTARIA';
    },
    canOpenMoldOs: function () {
      const r = Store.role();
      return r === 'QUALIDADE' || r === 'LIDERANCA' || r === 'FERRAMENTARIA' || r === 'TROCADOR' || r === 'REGULADOR';
    },

    save: function () { persist(false); },
    commit: function () {
      persist(false);
      listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
    },
    subscribe: function (fn) { listeners.push(fn); },
    reset: function () {
      state = buildSeed();
      persist(false);
      listeners.forEach(function (fn) { fn(state); });
    },
    exportJSON: function () { return JSON.stringify(state, null, 2); },
    importJSON: function (text) {
      let obj;
      try { obj = JSON.parse(text); } catch (e) { throw new Error('Arquivo JSON inválido.'); }
      if (!obj || typeof obj !== 'object' || !Array.isArray(obj.machines) || !Array.isArray(obj.rncs)) {
        throw new Error('O arquivo não parece ser um backup do Plasmoto SGQ 3.0.');
      }
      state = migrate(obj);
      persist(false);
      listeners.forEach(function (fn) { fn(state); });
      return true;
    },

    /* ---------- Consultas & Regras ---------- */
    machine: function (id) { return state.machines.find(function (m) { return m.id === id; }); },
    mold: function (id) { return state.molds.find(function (m) { return m.id === id; }); },
    sheet: function (id) { return state.sheets.find(function (s) { return s.id === id; }); },
    sheetByMachine: function (machineId) {
      const m = Store.machine(machineId);
      if (m && m.peca) {
        const exact = state.sheets.find(function (s) { return s.machineId === machineId && String(s.pieceCode || '').toUpperCase() === String(m.peca || '').toUpperCase(); });
        if (exact) return exact;
      }
      return state.sheets.find(function (s) { return s.machineId === machineId; });
    },
    partInfo: function (code) {
      const raw = String(code || '').trim().toUpperCase();
      if (!raw) return null;
      const noZero = raw.replace(/^0+/, '') || raw;
      const pad5 = /^\d+$/.test(noZero) && noZero.length < 5 ? noZero.padStart(5, '0') : raw;
      const cands = [raw, noZero, pad5];
      for (let i = 0; i < cands.length; i++) {
        if (state.customCatalog && state.customCatalog[cands[i]]) return state.customCatalog[cands[i]];
        if (DATA.bom && DATA.bom[cands[i]]) return DATA.bom[cands[i]];
      }
      return null;
    },
    scopedMachines: function () {
      return state.ctxMachineId && state.ctxMachineId !== 'all'
        ? state.machines.filter(function (m) { return m.id === state.ctxMachineId; })
        : state.machines;
    },
    scrapBase: function (m) {
      const meta = Number(m.meta) || 0, prod = Number(m.prod) || 0, ref = Number(m.refugo) || 0;
      return meta > 0 ? Math.max(meta, prod + ref) : (prod + ref);
    },
    scrapPct: function (m) {
      const base = Store.scrapBase(m);
      return base > 0 ? ((Number(m.refugo) || 0) / base) * 100 : 0;
    },
    isScrapAlert: function (m) {
      return (Number(m.refugo) || 0) > 0 && Store.scrapPct(m) > (Number(state.config.refugoLimitPct) || 2.5);
    },
    downtime: function (m) {
      return (m.paradasTurno || []).reduce(function (s, p) { return s + (Number(p.minutos) || 0); }, 0);
    },
    availability: function (m) {
      const base = Number(state.config.shiftMinutes) || Store.autoShiftMinutes();
      return U.clamp(((base - Store.downtime(m)) / base) * 100, 0, 100);
    },
    autoShiftMinutes: function (holidayWeek, dateObj) {
      const d = dateObj || new Date();
      const dow = d.getDay(); // 0=Dom, 5=Sex, 6=Sáb
      const isHoliday = holidayWeek !== undefined ? Boolean(holidayWeek) : Boolean(state && state.config && state.config.holidayWeek);
      if (dow === 5 && !isHoliday) return 540; // Sexta normal: 07:30-16:30 / 12:00-21:00
      return 570; // Seg-Qui ou Sexta com feriado no meio da semana: 07:30-17:00 / 12:00-21:30
    },
    shiftSchedule: function (holidayWeek, dateObj) {
      const d = dateObj || new Date();
      const dow = d.getDay();
      const isHoliday = holidayWeek !== undefined ? Boolean(holidayWeek) : Boolean(state && state.config && state.config.holidayWeek);
      const isFriNormal = (dow === 5 && !isHoliday);
      return {
        minutes: isFriNormal ? 540 : 570,
        label: isFriNormal ? 'Sexta normal (sem feriado)' : (dow === 5 ? 'Sexta com feriado na semana' : 'Segunda a Quinta'),
        matutino: isFriNormal ? '07:30 às 16:30' : '07:30 às 17:00',
        vespertino: isFriNormal ? '12:00 às 21:00' : '12:00 às 21:30',
        holidayWeek: isHoliday
      };
    },
    progress: function (m) {
      const meta = Number(m.meta) || 0;
      return meta > 0 ? ((Number(m.prod) || 0) / meta) * 100 : 0;
    },
    openRncs: function (machineId) {
      return state.rncs.filter(function (r) { return r.maquinaId === machineId && r.status !== 'Encerrada'; });
    },
    awaitingLaudo: function (m) {
      return m.workflowStage === 'AGUARDANDO_LAUDO' || (m.status === 'Produção Finalizada' && m.workflowStage !== 'LIBERADA' && m.workflowStage !== 'AGUARDANDO_SETUP');
    },
    isWaitingReg: function (m) {
      return Boolean(m && m.workflowStage === 'AGUARDANDO_REGULAGEM' && m.setupFimAt && !m.regulagemInicioAt);
    },
    waitRegSeconds: function (m) {
      if (!m) return 0;
      if (m.setupFimAt && !m.regulagemInicioAt && m.workflowStage === 'AGUARDANDO_REGULAGEM') {
        const startMs = Date.parse(m.setupFimAt);
        if (!isNaN(startMs)) return Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      }
      if (m.setupFimAt && m.regulagemInicioAt) {
        const a = Date.parse(m.setupFimAt), b = Date.parse(m.regulagemInicioAt);
        if (!isNaN(a) && !isNaN(b)) return Math.max(0, Math.floor((b - a) / 1000));
      }
      return Math.max(0, Math.round((Number(m.esperaRegMin) || 0) * 60));
    },
    waitRegMinutes: function (m) {
      if (!m) return 0;
      if (m.setupFimAt && !m.regulagemInicioAt && m.workflowStage === 'AGUARDANDO_REGULAGEM') {
        return Math.floor(Store.waitRegSeconds(m) / 60);
      }
      if (Number(m.esperaRegMin) > 0) return Math.round(Number(m.esperaRegMin));
      return Math.round(Store.waitRegSeconds(m) / 60);
    },
    waitRegTone: function (min) {
      if (min >= 10) return 'danger';
      if (min >= 5) return 'warn';
      return 'ok';
    },
    closeSetupWait: function (m, resp) {
      if (!m || !m.setupFimAt || m.regulagemInicioAt) return 0;
      const startMs = Date.parse(m.setupFimAt);
      const nowIso = new Date().toISOString();
      m.regulagemInicioAt = nowIso;
      const waitMin = !isNaN(startMs) ? Math.max(0, Math.round((Date.now() - startMs) / 60000)) : 0;
      m.esperaRegMin = waitMin;
      if (waitMin > 0) {
        m.paradasTurno = m.paradasTurno || [];
        const already = m.paradasTurno.some(function (p) { return p && p.origem === 'setup_reg_wait' && p.setupFimAt === m.setupFimAt; });
        if (!already) {
          m.paradasTurno.push({
            id: U.uid('PW'),
            hora: U.nowHM(),
            minutos: waitMin,
            motivo: 'Espera por Regulagem (Troca → Regulador)',
            responsavel: resp || (session ? session.label : 'Sistema'),
            obs: 'Tempo ocioso automático entre fim da troca de molde e início da regulagem',
            auto: true,
            origem: 'setup_reg_wait',
            setupFimAt: m.setupFimAt
          });
        }
      }
      return waitMin;
    },
    addOpHistory: function (m, tipo, acao, resp) {
      if (!m) return;
      if (!Array.isArray(m.opHistory)) m.opHistory = [];
      m.opHistory.unshift({
        op: String(m.op || ''),
        dataHora: U.isoBR(U.todayISO()).slice(0, 5) + ' ' + U.nowHM(),
        tipo: tipo,
        acao: acao,
        responsavel: resp || (session ? session.label : 'SGQ')
      });
      if (m.opHistory.length > 50) m.opHistory.length = 50;
    },
    addEvent: function (evt) {
      const saved = Object.assign({ id: U.uid('ev'), hora: U.nowHM(), ts: Date.now(), responsavel: session ? session.label : 'Portal SGQ' }, evt);
      state.events.unshift(saved);
      if (state.events.length > 150) state.events.length = 150;
      if (window.AiAnalyst && typeof window.AiAnalyst.onEvent === 'function') {
        try { window.AiAnalyst.onEvent(saved); } catch (e) { console.error(e); }
      }
      return saved;
    },
    nextId: function (prefix, list, padLen) {
      let max = 0;
      (list || []).forEach(function (x) {
        const s = String(x && x.id || '');
        if (s.indexOf(prefix) === 0) {
          const n = parseInt(s.slice(prefix.length), 10);
          if (isFinite(n)) max = Math.max(max, n);
        }
      });
      return prefix + String(max + 1).padStart(padLen || 3, '0');
    },
    syncMoldMountsFromMachines: function () {
      const byNum = {};
      state.molds.forEach(function (x) {
        x.mountedMachine = ''; x.mountedOp = '';
        const k = String(x.molde || '').trim();
        if (k && !byNum[k]) byNum[k] = x;
      });
      state.machines.forEach(function (m) {
        if (m.workflowStage === 'AGUARDANDO_SETUP') return;
        const k = String(m.molde || '').trim().replace(/^M-/, '');
        if (k && byNum[k] && !byNum[k].mountedMachine) {
          byNum[k].mountedMachine = m.id;
          byNum[k].mountedOp = m.op || '';
        }
      });
    },
    moldStatus: function (mold) {
      const os = state.moldOs.find(function (o) { return (o.moldId === mold.id || String(o.molde) === String(mold.molde)) && o.status !== 'Concluída' && o.status !== 'Cancelada'; });
      if (os) return { key: 'manutencao', label: os.lockMold ? 'Bloqueado (OS)' : 'Em manutenção', tone: 'amber', badgeClass: 'b-warn', chipTone: 'warn', os: os };
      if (mold.mountedMachine) {
        return { key: 'maquina', label: 'Em máquina • ' + mold.mountedMachine, tone: 'blue', badgeClass: 'b-brand', chipTone: 'info' };
      }
      if (String(mold.local || '').toUpperCase() === 'INATIVO') return { key: 'inativo', label: 'Inativo', tone: 'slate', badgeClass: 'b-slate', chipTone: 'slate' };
      return { key: 'disponivel', label: 'Disponível', tone: 'green', badgeClass: 'b-ok', chipTone: 'ok' };
    },
    moldLocGroup: function (loc) {
      const s = String(loc || '').trim().toUpperCase();
      if (!s) return 'sem';
      if (/^[A-E]-/.test(s)) return s.charAt(0);
      if (s === 'CHÃO' || s === 'CHAO') return 'chao';
      if (s === 'EXTERNO') return 'externo';
      return 'outro';
    }
  };

  window.addEventListener('beforeunload', function () { if (state) { try { persist(true); } catch (e) {} } });
  return Store;
})();
