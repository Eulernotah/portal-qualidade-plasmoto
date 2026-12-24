/* ============================================================================
   PLASMOTO — FICHA TÉCNICA DIGITAL (APP CONTROLLER)
   Persistência localStorage + Painéis dinâmicos KEBA / Chen Hsong + Variações
   ============================================================================ */

const STORAGE_KEYS = {
  sheets: 'plasmoto_ftd_sheets_v1',
  runs: 'plasmoto_ftd_runs_v1',
  theme: 'plasmoto_ftd_theme_v1',
  cloudQueue: 'plasmoto_ftd_cloud_queue_v1'
};

const CLOUD_CONFIG = {
  sheetId: '10DThjOm7E27Wts6kgSdUhC9qyJdHrfy1c2OQGWU8SsA',
  webappUrl: 'https://script.google.com/macros/s/AKfycbw0xAgbujcMCy-WwpvQdyfV0CojBiGMfjJIhbwjpc3XdaiqVlFDL-_4lZSJXz53fw2J/exec',
  connected: false,
  syncing: false
};

let sheets = [];
let runs = [];
let activeView = 'machines';
let activeFamilyFilter = 'all';
let currentSheet = null;
let activeHmiTab = 'injecao';
let splitPreviewEnabled = true;
let mobileEditorPane = 'edit'; // 'edit' | 'preview' on screens < xl
let portalContext = {
  connected: false,
  selectedMachineId: null,
  session: null,
  machines: []
};

let injectionChartInstance = null;
let trendChartInstance = null;
let paretoChartInstance = null;

// ============================================================================
// INIT & STORAGE
// ============================================================================

function initApp() {
  loadTheme();
  loadData();
  populateStaticSelects();
  currentSheet = structuredClone(sheets[0] || createEmptySheetTemplate('M01'));

  renderKpis();
  renderMachinesGrid();
  syncEditorFromCurrentSheet();
  renderRunsViewSetup();
  renderAnalysisSelect();
  renderLibraryTable();

  setupPortalBridge();
  syncFromCloud(true);

  if (window.lucide) lucide.createIcons();
}

// ============================================================================
// GOOGLE SHEETS / APPS SCRIPT CLOUD SYNC (OFFLINE-FIRST + NÃO INVASIVO)
// ============================================================================

function updateCloudStatusPill(stateKey, text) {
  const dot = document.getElementById('cloudSyncDot');
  const lbl = document.getElementById('cloudSyncLabel');
  if (!dot || !lbl) return;
  const dotColors = {
    online: 'w-2 h-2 rounded-full bg-emerald-400',
    syncing: 'w-2 h-2 rounded-full bg-sky-400 animate-pulse',
    local: 'w-2 h-2 rounded-full bg-amber-400',
    offline: 'w-2 h-2 rounded-full bg-rose-400'
  };
  dot.className = dotColors[stateKey] || dotColors.local;
  lbl.textContent = text;
}

function getCloudQueue() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.cloudQueue) || '[]');
  } catch {
    return [];
  }
}

function saveCloudQueue(q) {
  try {
    localStorage.setItem(STORAGE_KEYS.cloudQueue, JSON.stringify(q.slice(-100)));
  } catch {}
}

async function sendFichaCloudPost(payload, fromQueue = false) {
  if (!CLOUD_CONFIG.webappUrl) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!fromQueue) {
      const q = getCloudQueue();
      q.push(payload);
      saveCloudQueue(q);
    }
    updateCloudStatusPill('offline', 'Offline (cache)');
    return false;
  }
  try {
    await fetch(CLOUD_CONFIG.webappUrl, {
      method: 'POST',
      mode: 'no-cors',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (CLOUD_CONFIG.connected) updateCloudStatusPill('online', 'Sheets OK');
    return true;
  } catch {
    if (!fromQueue) {
      const q = getCloudQueue();
      q.push(payload);
      saveCloudQueue(q);
    }
    updateCloudStatusPill('offline', 'Cache local');
    return false;
  }
}

async function flushFichaCloudQueue() {
  const q = getCloudQueue();
  if (!q.length) return;
  const remaining = [];
  for (let i = 0; i < q.length; i++) {
    const ok = await sendFichaCloudPost(q[i], true);
    if (!ok) {
      remaining.push(...q.slice(i));
      break;
    }
  }
  saveCloudQueue(remaining);
}

function mergeCloudRecordsById(localArr, cloudArr) {
  const map = new Map();
  localArr.forEach((item) => {
    if (item && item.id) map.set(item.id, item);
  });
  cloudArr.forEach((item) => {
    if (item && item.id) map.set(item.id, item);
  });
  return Array.from(map.values());
}

async function syncFromCloud(silent = false) {
  if (CLOUD_CONFIG.syncing || !CLOUD_CONFIG.webappUrl) return;
  CLOUD_CONFIG.syncing = true;
  updateCloudStatusPill('syncing', 'Sincronizando...');
  try {
    await flushFichaCloudQueue();
    const sep = CLOUD_CONFIG.webappUrl.includes('?') ? '&' : '?';
    const resp = await fetch(`${CLOUD_CONFIG.webappUrl}${sep}action=fichasList&_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store'
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    if (data && data.ok === true && Array.isArray(data.sheets)) {
      CLOUD_CONFIG.connected = true;
      if (data.sheets.length > 0) {
        sheets = mergeCloudRecordsById(sheets, data.sheets);
      }
      if (Array.isArray(data.runs) && data.runs.length > 0) {
        runs = mergeCloudRecordsById(runs, data.runs);
      }
      persistData();
      renderKpis();
      renderMachinesGrid();
      renderLibraryTable();
      if (activeView === 'runs') renderRunsTable();
      if (activeView === 'analysis') renderAnalysisView();
      updateCloudStatusPill('online', 'Sheets OK');
      if (!silent) showToast(`Sincronizado com Google Sheets (${sheets.length} ficha(s), ${runs.length} OP(s))!`, 'success');
    } else {
      CLOUD_CONFIG.connected = false;
      updateCloudStatusPill('local', 'Local (ativar .gs)');
      if (!silent) {
        showToast('Salvo localmente. Para sincronizar receitas entre celulares, cole apps-script-fichas-tecnicas.gs no Apps Script.', 'info');
      }
    }
  } catch {
    CLOUD_CONFIG.connected = false;
    updateCloudStatusPill('local', 'Modo Local');
    if (!silent) showToast('Operando em cache local (aguardando ativação de fichasList no Apps Script).', 'warn');
  } finally {
    CLOUD_CONFIG.syncing = false;
  }
}

// ============================================================================
// PORTAL PLASMOTO LIVE INTEGRATION BRIDGE (PIN 5555 REGULAGEM & PIN 9999 QUALIDADE)
// ============================================================================

function setupPortalBridge() {
  if (window.__PLASMOTO_FICHA_SEED__) {
    applyPortalSyncPayload(window.__PLASMOTO_FICHA_SEED__);
  }

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'plasmoto-ficha-sync') {
      applyPortalSyncPayload(data);
    } else if (data.type === 'plasmoto-theme') {
      document.documentElement.classList.toggle('dark-theme', Boolean(data.dark));
      updateThemeIcon();
      renderInjectionChart();
      if (activeView === 'analysis') renderAnalysisView();
    }
  });

  if (window.parent && window.parent !== window) {
    // Embedded inside Portal Plasmoto: hide duplicate brand block so interface stays ultra-clean
    const brandBlock = document.getElementById('appBrandBlock');
    if (brandBlock) brandBlock.classList.add('hidden');
    try {
      window.parent.postMessage({ type: 'plasmoto-ficha-ready' }, '*');
    } catch {}
  }
}

function applyPortalSyncPayload(payload) {
  portalContext.connected = true;
  if (payload.fichaWebappUrl && String(payload.fichaWebappUrl).startsWith('https://')) {
    CLOUD_CONFIG.webappUrl = payload.fichaWebappUrl;
  }
  if (payload.selectedMachineId) portalContext.selectedMachineId = payload.selectedMachineId;
  if (payload.session) portalContext.session = payload.session;
  if (Array.isArray(payload.machines) && payload.machines.length > 0) {
    portalContext.machines = payload.machines;
    // Update live current OP / piece / MP on PLASMOTO_MACHINES array
    payload.machines.forEach((pm) => {
      const target = PLASMOTO_MACHINES.find((m) => m.id === pm.id);
      if (target) {
        if (pm.op) target.currentOp = pm.op;
        if (pm.peca) target.currentPiece = pm.peca;
        if (pm.mp) target.currentMp = pm.mp;
        target.currentWeightG = pm.pesoG || 0;
        target.currentProd = pm.prod || 0;
        target.currentRefugo = pm.refugo || 0;
        target.currentMeta = pm.meta || 0;
        target.currentStatus = pm.status || '';
        target.currentParadasMin = pm.paradasMin || 0;
      }
    });
  }

  if (typeof payload.darkTheme === 'boolean') {
    document.documentElement.classList.toggle('dark-theme', payload.darkTheme);
    updateThemeIcon();
  }

  renderPortalBridgeBanner();
  renderMachinesGrid();

  // If first sync or machine changed from Portal, switch Editor to that machine automatically
  if (payload.selectedMachineId && payload.autoFocusMachine) {
    openSheetForPortalActiveOp(true);
  }
}

function getPortalActiveMachine() {
  const mid = portalContext.selectedMachineId || currentSheet?.machineId || 'M01';
  const live = portalContext.machines.find((m) => m.id === mid);
  const base = getMachine(mid);
  return {
    id: mid,
    model: base.model,
    op: live?.op || base.currentOp || '',
    peca: live?.peca || base.currentPiece || '',
    mp: live?.mp || base.currentMp || '',
    pesoG: live?.pesoG || base.currentWeightG || 0,
    prod: live?.prod || 0,
    refugo: live?.refugo || 0,
    meta: live?.meta || 0,
    status: live?.status || '',
    paradasMin: live?.paradasMin || base.currentParadasMin || 0
  };
}

function renderPortalBridgeBanner() {
  const banner = document.getElementById('portalBridgeBanner');
  if (!banner || !portalContext.connected) return;
  banner.classList.remove('hidden');

  const sess = portalContext.session || { role: 'REGULADOR', operatorName: 'Regulador', pin: '5555' };
  const rolePill = document.getElementById('portalRolePill');
  if (rolePill) {
    const isQual = sess.role === 'QUALIDADE';
    rolePill.textContent = isQual
      ? `${sess.operatorName || 'Qualidade'} • Qualidade (9999)`
      : `${sess.operatorName || 'Regulador'} • Regulagem (5555)`;
    rolePill.className = isQual
      ? 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/30 text-emerald-100 border border-emerald-400/40'
      : 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/30 text-indigo-100 border border-indigo-400/40';
  }

  const active = getPortalActiveMachine();
  const infoEl = document.getElementById('portalActiveOpInfo');
  if (infoEl) {
    infoEl.innerHTML = `Máquina ativa: <strong>${escapeHtml(active.id)} (${escapeHtml(active.model)})</strong> • OP <strong>#${escapeHtml(active.op || '—')}</strong> • Peça <strong>${escapeHtml(active.peca || '—')}</strong> • ${escapeHtml(active.mp || 'Sem MP')}`;
  }

  // Enforce role permission hint on Padrão Ouro status dropdown & clean UI for non-Quality roles
  const isQual = sess.role === 'QUALIDADE';
  const statusSel = document.getElementById('edStatus');
  if (statusSel) {
    const goldOpt = Array.from(statusSel.options).find((o) => o.value === 'Padrão Ouro');
    if (goldOpt) {
      goldOpt.textContent = isQual ? 'Padrão Ouro' : 'Padrão Ouro (Aprovação Qualidade 9999)';
    }
  }
  // Hide raw JSON/CSV backup buttons for Regulador inside Portal (exclusive to Qualidade 9999)
  document.querySelectorAll('[onclick="exportJsonBackup()"], [onclick="exportRunsCsv()"]').forEach((btn) => {
    btn.classList.toggle('hidden', !isQual);
  });
  document.querySelectorAll('input[onchange="importJsonBackup(event)"]').forEach((inp) => {
    if (inp.parentElement) inp.parentElement.classList.toggle('hidden', !isQual);
  });
  if (window.lucide) lucide.createIcons();
}

function openSheetForPortalActiveOp(silent = false) {
  const active = getPortalActiveMachine();
  // Try finding an existing sheet for this exact machine + piece, or just machine
  const exact = sheets.find(
    (s) =>
      s.machineId === active.id &&
      active.peca &&
      String(s.pieceCode).trim().toUpperCase() === String(active.peca).trim().toUpperCase()
  );
  if (exact) {
    currentSheet = structuredClone(exact);
    activeHmiTab = 'injecao';
    switchView('editor');
    if (!silent) showToast(`Ficha ${exact.code} carregada para OP #${active.op} (${active.peca})!`, 'success');
  } else {
    currentSheet = createEmptySheetTemplate(active.id);
    currentSheet.pieceCode = active.peca || '';
    currentSheet.materialCode = active.mp || '';
    currentSheet.partWeightG = active.pesoG || 0;
    currentSheet.author = portalContext.session?.operatorName || 'Regulador';
    currentSheet.status = portalContext.session?.role === 'QUALIDADE' ? 'Padrão Ouro' : 'Em Teste';
    activeHmiTab = 'injecao';
    switchView('editor');
    if (!silent) showToast(`Nova ficha pré-preenchida com a OP #${active.op} (${active.peca}) do Portal!`, 'info');
  }
}

function fillRunFromPortalActiveOp() {
  const active = getPortalActiveMachine();
  // Ensure there is a sheet for this machine/piece
  let targetSheet = sheets.find(
    (s) =>
      s.machineId === active.id &&
      active.peca &&
      String(s.pieceCode).trim().toUpperCase() === String(active.peca).trim().toUpperCase()
  );
  if (!targetSheet) {
    targetSheet = sheets.find((s) => s.machineId === active.id) || sheets[0];
  }
  switchView('runs');
  if (targetSheet) {
    document.getElementById('runSheetSelect').value = targetSheet.id;
    onRunSheetSelectChange();
  }
  document.getElementById('runOpNumber').value = active.op || '';
  if (portalContext.session?.operatorName) {
    document.getElementById('runOperator').value = portalContext.session.operatorName;
  }
  if (active.pesoG > 0) {
    document.getElementById('runWeightG').value = active.pesoG;
  }
  if (active.prod > 0 && active.refugo >= 0) {
    const pct = ((active.refugo / (active.prod + active.refugo)) * 100).toFixed(1);
    document.getElementById('runScrapPct').value = pct;
  }
  showToast(`Dados da OP #${active.op} (${active.id} • ${active.peca}) puxados do Portal!`, 'success');
}

function notifyPortalParent(type, payload) {
  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type, payload }, '*');
    } catch {}
  }
}

function loadData() {
  try {
    const savedSheets = localStorage.getItem(STORAGE_KEYS.sheets);
    const savedRuns = localStorage.getItem(STORAGE_KEYS.runs);
    sheets = savedSheets ? JSON.parse(savedSheets) : structuredClone(INITIAL_SHEETS);
    runs = savedRuns ? JSON.parse(savedRuns) : structuredClone(INITIAL_RUNS);
    if (!Array.isArray(sheets) || sheets.length === 0) sheets = structuredClone(INITIAL_SHEETS);
    if (!Array.isArray(runs)) runs = structuredClone(INITIAL_RUNS);
  } catch (e) {
    sheets = structuredClone(INITIAL_SHEETS);
    runs = structuredClone(INITIAL_RUNS);
  }
}

function persistData() {
  localStorage.setItem(STORAGE_KEYS.sheets, JSON.stringify(sheets));
  localStorage.setItem(STORAGE_KEYS.runs, JSON.stringify(runs));
}

function loadTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme);
  if (saved === 'dark') {
    document.documentElement.classList.add('dark-theme');
  }
  updateThemeIcon();
}

function toggleTheme() {
  document.documentElement.classList.toggle('dark-theme');
  const isDark = document.documentElement.classList.contains('dark-theme');
  localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
  updateThemeIcon();
  renderInjectionChart();
  if (activeView === 'analysis') renderAnalysisView();
}

function updateThemeIcon() {
  const icon = document.getElementById('themeIcon');
  if (!icon) return;
  const isDark = document.documentElement.classList.contains('dark-theme');
  icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
  if (window.lucide) lucide.createIcons();
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  const styles = {
    success: 'bg-emerald-600 text-white border-emerald-400',
    info: 'bg-blue-600 text-white border-blue-400',
    warn: 'bg-amber-600 text-white border-amber-400',
    error: 'bg-rose-600 text-white border-rose-400'
  };
  el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 transition-all ${styles[type] || styles.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

function getMachine(machineId) {
  return PLASMOTO_MACHINES.find((m) => m.id === machineId) || PLASMOTO_MACHINES[0];
}

function getProfile(family) {
  return CONTROLLER_PROFILES[family] || CONTROLLER_PROFILES.haitian;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// NAVIGATION
// ============================================================================

function switchView(viewName) {
  activeView = viewName;
  ['machines', 'editor', 'runs', 'analysis', 'library'].forEach((v) => {
    const sec = document.getElementById(`view-${v}`);
    if (sec) sec.classList.toggle('hidden', v !== viewName);
  });

  document.querySelectorAll('[data-view-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-view-tab') === viewName);
  });
  document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-mobile-tab') === viewName);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });

  if (viewName === 'machines') {
    renderKpis();
    renderMachinesGrid();
  } else if (viewName === 'editor') {
    syncEditorFromCurrentSheet();
  } else if (viewName === 'runs') {
    renderRunsViewSetup();
    renderRunsTable();
  } else if (viewName === 'analysis') {
    renderAnalysisSelect();
    renderAnalysisView();
  } else if (viewName === 'library') {
    renderLibraryTable();
  }

  if (window.lucide) lucide.createIcons();
}

function populateStaticSelects() {
  const edMachineSelect = document.getElementById('edMachineSelect');
  const runsFilterMachine = document.getElementById('runsFilterMachine');
  const libMachineFilter = document.getElementById('libMachineFilter');

  const optionsHtml = PLASMOTO_MACHINES.map(
    (m) => `<option value="${m.id}">${m.id} — ${m.model} (${m.tonnage}T)</option>`
  ).join('');

  edMachineSelect.innerHTML = optionsHtml;
  runsFilterMachine.innerHTML = `<option value="all">Todas as máquinas (M01–M11)</option>${optionsHtml}`;
  libMachineFilter.innerHTML = `<option value="all">Todas as máquinas (M01–M11)</option>${optionsHtml}`;

  const causeSel = document.getElementById('runCause');
  causeSel.innerHTML = VARIATION_CAUSES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');

  const defectSel = document.getElementById('runDefect');
  defectSel.innerHTML = DEFECT_TYPES.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

  document.getElementById('runDate').value = new Date().toISOString().slice(0, 10);
}

// ============================================================================
// VIEW 1: PARQUE DE INJETORAS (M01–M11)
// ============================================================================

function renderKpis() {
  const goldCount = sheets.filter((s) => s.status === 'Padrão Ouro').length;
  document.getElementById('kpiTotalSheets').textContent = `${goldCount} / ${sheets.length}`;
  document.getElementById('kpiTotalRuns').textContent = runs.length;

  if (runs.length > 0) {
    const avgSetup = runs.reduce((acc, r) => acc + Number(r.setupMinutes || 0), 0) / runs.length;
    document.getElementById('kpiAvgSetup').textContent = `${avgSetup.toFixed(0)} min`;
    const highSetup = runs.filter((r) => {
      const sh = sheets.find((s) => s.id === r.sheetId);
      return sh && Number(r.setupMinutes) > Number(sh.targetSetupMin || 35) * 1.25;
    }).length;
    document.getElementById('kpiAvgSetupHint').textContent =
      highSetup > 0
        ? `${highSetup} OP(s) acima de +25% da meta de setup`
        : 'Setups dentro da janela esperada';
  } else {
    document.getElementById('kpiAvgSetup').textContent = '-- min';
  }
}

function filterMachines(fam) {
  activeFamilyFilter = fam;
  document.querySelectorAll('.fam-btn').forEach((btn) => {
    const isActive = btn.getAttribute('data-fam-filter') === fam;
    btn.className = isActive
      ? 'fam-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white'
      : 'fam-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
  });
  renderMachinesGrid();
}

function renderMachinesGrid() {
  const grid = document.getElementById('machinesGrid');
  const filtered =
    activeFamilyFilter === 'all'
      ? PLASMOTO_MACHINES
      : PLASMOTO_MACHINES.filter((m) => m.family === activeFamilyFilter);

  grid.innerHTML = filtered
    .map((m) => {
      const profile = getProfile(m.family);
      const mSheets = sheets.filter((s) => s.machineId === m.id);
      const mRuns = runs.filter((r) => r.machineId === m.id);
      const latestSheet = mSheets[0];

      const avgSetup =
        mRuns.length > 0
          ? `${Math.round(mRuns.reduce((a, r) => a + Number(r.setupMinutes || 0), 0) / mRuns.length)} min`
          : '—';

      const avgScrap =
        mRuns.length > 0
          ? `${(mRuns.reduce((a, r) => a + Number(r.scrapPct || 0), 0) / mRuns.length).toFixed(1)}%`
          : '—';

      return `
        <div class="machine-card bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div class="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2 bg-slate-50/70">
            <div>
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-md text-[11px] font-black font-mono-num ${profile.badgeClass}">${m.id}</span>
                <span class="text-xs font-extrabold text-slate-900">${escapeHtml(m.model)}</span>
              </div>
              <p class="text-[11px] text-slate-500 mt-1 font-medium">${escapeHtml(profile.controllerLabel)}</p>
            </div>
            <span class="px-2 py-0.5 rounded-lg text-[11px] font-mono-num font-bold bg-slate-200/70 text-slate-800">${m.tonnage}T</span>
          </div>

          <div class="p-4 flex-1 space-y-3">
            <div class="grid grid-cols-2 gap-2 text-[11px]">
              <div class="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span class="text-[10px] uppercase font-bold text-slate-400 block">Painel</span>
                <span class="font-bold text-slate-800">${profile.injectionStages} inj • ${profile.holdingStages} rec • ${m.barrelZones}Z</span>
              </div>
              <div class="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span class="text-[10px] uppercase font-bold text-slate-400 block">Fichas / OPs</span>
                <span class="font-bold font-mono-num text-slate-800">${mSheets.length} ficha(s) • ${mRuns.length} OP</span>
              </div>
            </div>

            <div class="text-[11px] space-y-1">
              <div class="flex items-center justify-between text-slate-600">
                <span>Ref. Portal (Peça):</span>
                <span class="font-mono-num font-bold text-slate-900">${escapeHtml(m.currentPiece)}</span>
              </div>
              <div class="flex items-center justify-between text-slate-600">
                <span>Setup Médio / Refugo:</span>
                <span class="font-mono-num font-bold text-slate-900">${avgSetup} • ${avgScrap}</span>
              </div>
            </div>

            ${
              latestSheet
                ? `<div class="p-2.5 rounded-xl border ${profile.softBadgeClass} text-[11px]">
                     <div class="flex items-center justify-between">
                       <span class="font-extrabold">${escapeHtml(latestSheet.pieceCode)} (${escapeHtml(latestSheet.moldCode || 'Sem molde')})</span>
                       <span class="font-mono-num font-bold">${latestSheet.targetCycleSec}s</span>
                     </div>
                     <p class="truncate opacity-80 mt-0.5">${escapeHtml(latestSheet.pieceName || latestSheet.materialCode)}</p>
                   </div>`
                : `<div class="p-2.5 rounded-xl border border-dashed border-slate-300 text-[11px] text-slate-500 text-center">
                     Nenhuma ficha cadastrada ainda nesta máquina.
                   </div>`
            }
          </div>

          <div class="px-4 py-3 bg-slate-50/70 border-t border-slate-100 grid grid-cols-2 gap-2">
            <button onclick="openNewSheetForMachine('${m.id}')" class="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              <span>Criar Ficha</span>
            </button>
            <button onclick="${latestSheet ? `openSheetInEditor('${latestSheet.id}')` : `openNewSheetForMachine('${m.id}')`}" class="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-bold flex items-center justify-center gap-1 transition">
              <i data-lucide="folder-open" class="w-3.5 h-3.5"></i>
              <span>${latestSheet ? 'Abrir Ficha' : 'Configurar'}</span>
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  if (window.lucide) lucide.createIcons();
}

// ============================================================================
// VIEW 2: EDITOR DINÂMICO DE FICHA TÉCNICA (ESPELHO DO PAINEL)
// ============================================================================

function openNewSheetForSelected() {
  const machineId = currentSheet?.machineId || 'M01';
  openNewSheetForMachine(machineId);
}

function openNewSheetForMachine(machineId) {
  currentSheet = createEmptySheetTemplate(machineId);
  activeHmiTab = 'injecao';
  switchView('editor');
  showToast(`Nova ficha iniciada no layout ${getProfile(currentSheet.family).controllerLabel}`, 'info');
}

function openSheetInEditor(sheetId) {
  const found = sheets.find((s) => s.id === sheetId);
  if (!found) return;
  currentSheet = structuredClone(found);
  activeHmiTab = 'injecao';
  switchView('editor');
}

function onEditorMachineChange(newMachineId) {
  const machine = getMachine(newMachineId);
  const oldFamily = currentSheet.family;
  currentSheet.machineId = machine.id;
  currentSheet.family = machine.family;
  currentSheet.controllerVariant = machine.controllerHint;

  // Adjust stage counts & barrel zones to match the selected machine's real HMI
  const profile = getProfile(machine.family);
  adaptSheetToMachineSchema(currentSheet, machine, profile);

  syncEditorFromCurrentSheet();
  if (oldFamily !== machine.family) {
    showToast(`Painel alterado automaticamente para ${profile.controllerLabel}`, 'info');
  }
}

function adaptSheetToMachineSchema(sheet, machine, profile) {
  const resizeStages = (arr, targetLen, templateFn) => {
    const out = arr.slice(0, targetLen);
    while (out.length < targetLen) out.push(templateFn(out.length + 1));
    return out;
  };

  sheet.params.injection.stages = resizeStages(
    sheet.params.injection.stages,
    profile.injectionStages,
    (idx) => ({ stage: idx, pressure: 80, speed: 20, position: Math.max(5, 15 - idx) })
  );
  sheet.params.injection.holdingStages = resizeStages(
    sheet.params.injection.holdingStages,
    profile.holdingStages,
    (idx) => ({ stage: idx, pressure: 40, speed: 12, time: 1.0 })
  );
  sheet.params.charging.stages = resizeStages(
    sheet.params.charging.stages,
    profile.chargingStages,
    (idx) => ({ stage: idx, pressure: 75, speed: 35, position: 95, backPressure: 6 })
  );

  const zones = sheet.params.temperatures.zones || [];
  while (zones.length < machine.barrelZones) {
    const last = zones[zones.length - 1] || 220;
    zones.push(Math.max(160, last - 8));
  }
  sheet.params.temperatures.zones = zones.slice(0, machine.barrelZones);
}

function onLoadExistingSheet(sheetId) {
  if (!sheetId) {
    openNewSheetForMachine(document.getElementById('edMachineSelect').value);
    return;
  }
  openSheetInEditor(sheetId);
}

function syncEditorFromCurrentSheet() {
  if (!currentSheet) currentSheet = createEmptySheetTemplate('M01');
  const machine = getMachine(currentSheet.machineId);
  const profile = getProfile(machine.family);

  document.getElementById('edMachineSelect').value = machine.id;

  // Populate load existing sheets dropdown (prioritizing selected machine)
  const loadSel = document.getElementById('edLoadSheetSelect');
  const machineSheets = sheets.filter((s) => s.machineId === machine.id);
  const otherSheets = sheets.filter((s) => s.machineId !== machine.id);
  loadSel.innerHTML =
    `<option value="">+ Nova ficha em branco (${machine.id})</option>` +
    (machineSheets.length
      ? `<optgroup label="Fichas desta máquina (${machine.id})">${machineSheets
          .map(
            (s) =>
              `<option value="${s.id}" ${s.id === currentSheet.id ? 'selected' : ''}>${escapeHtml(s.code)} • ${escapeHtml(s.pieceCode)} (${escapeHtml(s.revision)})</option>`
          )
          .join('')}</optgroup>`
      : '') +
    (otherSheets.length
      ? `<optgroup label="Outras injetoras">${otherSheets
          .map(
            (s) =>
              `<option value="${s.id}" ${s.id === currentSheet.id ? 'selected' : ''}>[${s.machineId}] ${escapeHtml(s.pieceCode)} • ${escapeHtml(s.code)}</option>`
          )
          .join('')}</optgroup>`
      : '');

  document.getElementById('edControllerBadge').innerHTML = `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${profile.softBadgeClass}">
      <span class="w-2 h-2 rounded-full" style="background:${profile.accentColor}"></span>
      ${escapeHtml(profile.controllerLabel)} • ${machine.barrelZones} Zonas
    </span>
  `;

  // Header fields
  document.getElementById('edCode').value = currentSheet.code || '';
  document.getElementById('edStatus').value = currentSheet.status || 'Padrão Ouro';
  document.getElementById('edPieceCode').value = currentSheet.pieceCode || '';
  document.getElementById('edPieceName').value = currentSheet.pieceName || '';
  document.getElementById('edMoldCode').value = currentSheet.moldCode || '';
  document.getElementById('edCavities').value = currentSheet.cavities ?? 1;
  document.getElementById('edRevision').value = currentSheet.revision || 'Rev. 01';
  document.getElementById('edAuthor').value = currentSheet.author || '';
  document.getElementById('edMaterialCode').value = currentSheet.materialCode || '';
  document.getElementById('edRegrindPct').value = currentSheet.regrindPct ?? 0;
  document.getElementById('edDryingTempC').value = currentSheet.dryingTempC ?? 80;
  document.getElementById('edDryingHours').value = currentSheet.dryingHours ?? 3;
  document.getElementById('edPartWeightG').value = currentSheet.partWeightG ?? 0;
  document.getElementById('edRunnerWeightG').value = currentSheet.runnerWeightG ?? 0;
  document.getElementById('edTargetCycleSec').value = currentSheet.targetCycleSec ?? 30;
  document.getElementById('edTargetSetupMin').value = currentSheet.targetSetupMin ?? 35;

  // HMI Shell styling & headers
  const shell = document.getElementById('hmiShell');
  shell.className = `hmi-shell ${profile.shellClass} p-4 sm:p-5 space-y-4`;
  document.getElementById('hmiTitle').textContent = `${machine.id} • ${machine.model} — ${profile.controllerLabel}`;
  document.getElementById('hmiUnitsTag').textContent = `${profile.pressureUnit} • ${profile.speedUnit} • ${profile.positionUnit} • ${profile.rpmUnit}`;
  document.getElementById('hmiSubtitle').textContent = profile.notes;

  renderHmiTabs(profile);
  renderHmiScreen(machine, profile);
  updateLiveCycleSummary();
  renderInjectionChart();
  applyEditorPaneVisibility();
  renderLiveSheetPreview();
}

function setMobileEditorPane(mode) {
  mobileEditorPane = mode;
  applyEditorPaneVisibility();
  if (mode === 'preview') {
    pullHeaderFieldsIntoCurrentSheet();
    renderLiveSheetPreview();
  } else {
    renderInjectionChart();
  }
}

function applyEditorPaneVisibility() {
  const left = document.getElementById('editorLeftPane');
  const right = document.getElementById('editorRightPane');
  const btnEdit = document.getElementById('btnMobileModeEdit');
  const btnPrev = document.getElementById('btnMobileModePreview');
  const label = document.getElementById('btnToggleSplitLabel');
  if (!left || !right) return;

  const isDesktopSplit = window.innerWidth >= 1280;

  if (isDesktopSplit) {
    if (splitPreviewEnabled) {
      left.className = 'xl:col-span-7 space-y-4 min-w-0';
      right.className = 'xl:col-span-5 xl:sticky xl:top-20 space-y-3 min-w-0';
      if (label) label.textContent = 'Tela Dividida: ON';
    } else {
      left.className = 'xl:col-span-12 space-y-4 min-w-0';
      right.className = 'hidden';
      if (label) label.textContent = 'Tela Dividida: OFF';
    }
  } else {
    if (mobileEditorPane === 'preview') {
      left.className = 'hidden';
      right.className = 'space-y-3 min-w-0';
    } else {
      left.className = 'space-y-4 min-w-0';
      right.className = 'hidden';
    }
  }

  if (btnEdit && btnPrev) {
    btnEdit.className =
      mobileEditorPane === 'edit'
        ? 'py-2.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition'
        : 'py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-extrabold flex items-center justify-center gap-1.5 transition';
    btnPrev.className =
      mobileEditorPane === 'preview'
        ? 'py-2.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition'
        : 'py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-extrabold flex items-center justify-center gap-1.5 transition';
  }
}

function toggleSplitPreview() {
  splitPreviewEnabled = !splitPreviewEnabled;
  applyEditorPaneVisibility();
  renderLiveSheetPreview();
  renderInjectionChart();
}

function onHeaderFieldLiveEdit() {
  pullHeaderFieldsIntoCurrentSheet();
  updateLiveCycleSummary();
  renderLiveSheetPreview();
}

function buildPrintableSheetHtml(sheet) {
  const m = getMachine(sheet.machineId);
  const prof = getProfile(m.family);
  const p = sheet.params;
  const sumTimers =
    Number(p.timers.injectionTimeS || 0) +
    Number(p.timers.holdingTimeS || 0) +
    Number(p.timers.coolingTimeS || 0) +
    Number(p.timers.openCloseTimeS || 0);
  const prodRate =
    sheet.targetCycleSec > 0 ? Math.round((3600 / sheet.targetCycleSec) * Math.max(1, sheet.cavities || 1)) : 0;

  return `
    <div class="border-b-2 border-slate-900 pb-2.5 flex items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-[9px] font-black uppercase tracking-widest text-blue-700">Plasmoto Indústria • SGQ Injeção</p>
        <h2 class="text-sm sm:text-base font-black text-slate-900 truncate">FICHA TÉCNICA — ${escapeHtml(sheet.pieceCode || 'SEM CÓDIGO')}</h2>
        <p class="text-[11px] text-slate-600 truncate">${escapeHtml(sheet.pieceName || 'Descrição da peça')} • Molde: <strong>${escapeHtml(sheet.moldCode || '—')}</strong></p>
      </div>
      <div class="text-right font-mono-num shrink-0">
        <p class="text-xs font-black text-slate-900">${escapeHtml(sheet.code)} (${escapeHtml(sheet.revision)})</p>
        <p class="text-[11px] font-bold text-blue-700">${m.id} — ${escapeHtml(m.model)} (${m.tonnage}T)</p>
        <p class="text-[9px] text-slate-500">${escapeHtml(prof.controllerLabel)}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2 rounded-lg border border-slate-200 text-[10px]">
      <div><span class="text-[9px] uppercase text-slate-500 block">Matéria-Prima</span><strong class="text-slate-900">${escapeHtml(sheet.materialCode || '—')}</strong></div>
      <div><span class="text-[9px] uppercase text-slate-500 block">Secagem / Moído</span><strong class="text-slate-900">${sheet.dryingTempC}°C / ${sheet.dryingHours}h • ${sheet.regrindPct}%</strong></div>
      <div><span class="text-[9px] uppercase text-slate-500 block">Peso / Cav.</span><strong class="text-slate-900">${sheet.partWeightG}g (+${sheet.runnerWeightG}g) • ${sheet.cavities} cav</strong></div>
      <div><span class="text-[9px] uppercase text-slate-500 block">Ciclo / Prod.</span><strong class="text-blue-700 font-mono-num">${sheet.targetCycleSec}s • ${prodRate} pç/h</strong></div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <h3 class="font-extrabold uppercase text-[9px] bg-slate-900 text-white px-2 py-1 rounded">Injeção (${prof.pressureUnit} / ${prof.speedUnit} / ${prof.positionUnit})</h3>
        <table class="w-full mt-1 border border-slate-300 text-center font-mono-num text-[10px]">
          <thead class="bg-slate-100 text-slate-700"><tr><th class="p-1 border">Est.</th><th class="p-1 border">Press.</th><th class="p-1 border">Veloc.</th><th class="p-1 border">Pos.</th></tr></thead>
          <tbody>
            ${p.injection.stages.map((s) => `<tr><td class="p-1 border font-bold">INJ ${s.stage}</td><td class="p-1 border">${s.pressure}</td><td class="p-1 border">${s.speed}</td><td class="p-1 border">${s.position}</td></tr>`).join('')}
          </tbody>
        </table>
        <p class="mt-1 text-[10px] text-slate-700"><strong>V/P:</strong> ${p.injection.vpSwitchValue} (${escapeHtml(p.injection.vpSwitchMode)}) • <strong>Almofada:</strong> ${p.injection.cushionTargetMm} mm</p>
      </div>

      <div>
        <h3 class="font-extrabold uppercase text-[9px] bg-slate-900 text-white px-2 py-1 rounded">Recalque &amp; Dosagem</h3>
        <table class="w-full mt-1 border border-slate-300 text-center font-mono-num text-[10px]">
          <thead class="bg-slate-100 text-slate-700"><tr><th class="p-1 border">Rec.</th><th class="p-1 border">Press.</th><th class="p-1 border">Veloc.</th><th class="p-1 border">Tempo</th></tr></thead>
          <tbody>
            ${p.injection.holdingStages.map((s) => `<tr><td class="p-1 border font-bold">REC ${s.stage}</td><td class="p-1 border">${s.pressure}</td><td class="p-1 border">${s.speed}</td><td class="p-1 border">${s.time}s</td></tr>`).join('')}
          </tbody>
        </table>
        <p class="mt-1 text-[10px] text-slate-700"><strong>Carga:</strong> ${p.charging.totalShotMm}mm • <strong>Descomp.:</strong> ${p.charging.suckBackBeforeMm}/${p.charging.suckBackAfterMm}mm</p>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <h3 class="font-extrabold uppercase text-[9px] bg-slate-900 text-white px-2 py-1 rounded">Fechamento, Proteção &amp; Extrator</h3>
        <div class="mt-1 border border-slate-200 p-2 rounded text-[10px] font-mono-num space-y-1 text-slate-800">
          <p><strong>Força:</strong> ${p.clamp.clampingForceT}T • <strong>Alt. Molde:</strong> ${p.clamp.moldHeightMm}mm</p>
          <p><strong>Prot. Baixa P.:</strong> ${p.clamp.lowPressurePosStart}→${p.clamp.lowPressurePosEnd}mm • ${p.clamp.lowPressureBar}${prof.pressureUnit} (${p.clamp.lowPressureTimeS}s)</p>
          <p><strong>Extrator:</strong> ${escapeHtml(p.ejector.mode)} (${p.ejector.pulses}x) • Pos ${p.ejector.fwdPosMm}mm • Vel ${p.ejector.fwdSpeed}${prof.speedUnit}</p>
        </div>
      </div>

      <div>
        <h3 class="font-extrabold uppercase text-[9px] bg-slate-900 text-white px-2 py-1 rounded">Temperaturas (°C) &amp; Tempos (s)</h3>
        <div class="mt-1 border border-slate-200 p-2 rounded text-[10px] font-mono-num space-y-1 text-slate-800">
          <p><strong>Bico:</strong> ${p.temperatures.nozzle}° • ${p.temperatures.zones.map((z, i) => `<strong>Z${i + 1}:</strong>${z}°`).join(' ')} • <strong>Garg:</strong>${p.temperatures.throat}°</p>
          <p><strong>Molde F/M:</strong> ${p.temperatures.moldFixedC}°/${p.temperatures.moldMovingC}° • <strong>Água:</strong> ${escapeHtml(p.environment.waterSource)}</p>
          <p><strong>Inj:</strong>${p.timers.injectionTimeS}s <strong>Rec:</strong>${p.timers.holdingTimeS}s <strong>Resf:</strong>${p.timers.coolingTimeS}s <strong>Soma:</strong>${sumTimers.toFixed(1)}s</p>
        </div>
      </div>
    </div>

    <div class="border border-amber-300 bg-amber-50 p-2 rounded-lg text-[10px]">
      <strong class="uppercase text-[9px] text-amber-900 block">Alertas Críticos &amp; Setup (Meta ${sheet.targetSetupMin} min):</strong>
      <p class="mt-0.5 text-slate-800">${escapeHtml(p.environment.notes || 'Sem observações registradas.')}</p>
    </div>
  `;
}

function renderLiveSheetPreview() {
  const el = document.getElementById('liveSheetPreview');
  if (!el || !currentSheet) return;
  el.innerHTML = buildPrintableSheetHtml(currentSheet);
}

function renderHmiTabs(profile) {
  const tabsBar = document.getElementById('hmiTabsBar');
  const keys = ['molde', 'injecao', 'dosagem', 'extrator', 'temperatura', 'setup'];
  tabsBar.innerHTML = keys
    .map(
      (k) => `
      <button onclick="switchHmiTab('${k}')" class="hmi-tab-btn ${activeHmiTab === k ? 'active' : ''} shrink-0 snap-start min-w-[155px] lg:min-w-0 px-3 py-2.5 lg:px-2.5 lg:py-2 rounded-xl text-[11px] font-bold text-left truncate">
        ${escapeHtml(profile.screenLabels[k])}
      </button>
    `
    )
    .join('');
}

function switchHmiTab(tabKey) {
  activeHmiTab = tabKey;
  const machine = getMachine(currentSheet.machineId);
  const profile = getProfile(machine.family);
  renderHmiTabs(profile);
  renderHmiScreen(machine, profile);
}

function updateParam(path, value, isString = false) {
  const parts = path.split('.');
  let ref = currentSheet;
  for (let i = 0; i < parts.length - 1; i++) {
    ref = ref[parts[i]];
  }
  ref[parts[parts.length - 1]] = isString ? value : Number(value || 0);

  if (path.startsWith('params.injection')) {
    renderInjectionChart();
  }
  if (path.startsWith('params.timers')) {
    updateLiveCycleSummary();
  }
  renderLiveSheetPreview();
}

function renderHmiScreen(machine, profile) {
  const body = document.getElementById('hmiScreenBody');
  const p = currentSheet.params;

  const isChenHsong = machine.family === 'chenhsong';
  if (activeHmiTab === 'molde') {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Fechamento -->
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">Fechamento de Molde</h4>
            <span class="text-[10px] text-slate-400 font-mono-num">Força Máx: ${machine.tonnage}T</span>
          </div>
          <div class="grid grid-cols-2 gap-2.5 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] text-slate-400 uppercase font-bold">Força de Fechamento (T)</label>
              <input type="number" inputmode="decimal" class="hmi-input mt-1" value="${p.clamp.clampingForceT}" oninput="updateParam('params.clamp.clampingForceT', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-400 uppercase font-bold">Altura do Molde (mm)</label>
              <input type="number" inputmode="decimal" class="hmi-input mt-1" value="${p.clamp.moldHeightMm}" oninput="updateParam('params.clamp.moldHeightMm', this.value)" />
            </div>
          </div>
          <div class="overflow-x-auto">
          <table class="w-full hmi-table">
            <thead>
              <tr>
                <th class="text-left">Estágio</th>
                ${isChenHsong
                  ? `<th>Vel. (${profile.speedUnit})</th><th>Press. (${profile.pressureUnit})</th><th>Pos. (${profile.positionUnit})</th>`
                  : `<th>Pos. (${profile.positionUnit})</th><th>Vel. (${profile.speedUnit})</th><th>Press. (${profile.pressureUnit})</th>`}
              </tr>
            </thead>
            <tbody>
              ${p.clamp.closeStages
                .map(
                  (st, i) => `
                <tr>
                  <td class="text-xs font-bold text-slate-200 whitespace-nowrap">${escapeHtml(st.label)}</td>
                  ${isChenHsong
                    ? `<td><input type="number" inputmode="decimal" class="hmi-input" value="${st.speed}" oninput="updateParam('params.clamp.closeStages.${i}.speed', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.clamp.closeStages.${i}.pressure', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.clamp.closeStages.${i}.position', this.value)" /></td>`
                    : `<td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.clamp.closeStages.${i}.position', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.speed}" oninput="updateParam('params.clamp.closeStages.${i}.speed', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.clamp.closeStages.${i}.pressure', this.value)" /></td>`}
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
          </div>
          <div class="p-3 rounded-xl bg-amber-950/40 border border-amber-700/40 space-y-2">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 block">Proteção de Molde (Baixa Pressão)</span>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label class="block text-[10px] text-amber-200/80">Início (mm)</label>
                <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-0.5" value="${p.clamp.lowPressurePosStart}" oninput="updateParam('params.clamp.lowPressurePosStart', this.value)" />
              </div>
              <div>
                <label class="block text-[10px] text-amber-200/80">Fim (mm)</label>
                <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-0.5" value="${p.clamp.lowPressurePosEnd}" oninput="updateParam('params.clamp.lowPressurePosEnd', this.value)" />
              </div>
              <div>
                <label class="block text-[10px] text-amber-200/80">Pressão (${profile.pressureUnit})</label>
                <input type="number" inputmode="decimal" class="hmi-input mt-0.5" value="${p.clamp.lowPressureBar}" oninput="updateParam('params.clamp.lowPressureBar', this.value)" />
              </div>
              <div>
                <label class="block text-[10px] text-amber-200/80">Tempo Lim. (s)</label>
                <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-0.5" value="${p.clamp.lowPressureTimeS}" oninput="updateParam('params.clamp.lowPressureTimeS', this.value)" />
              </div>
            </div>
          </div>
        </div>

        <!-- Abertura -->
        <div class="space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-emerald-400">Abertura de Molde</h4>
          <div class="overflow-x-auto">
          <table class="w-full hmi-table">
            <thead>
              <tr>
                <th class="text-left">Estágio</th>
                ${isChenHsong
                  ? `<th>Vel. (${profile.speedUnit})</th><th>Press. (${profile.pressureUnit})</th><th>Pos. (${profile.positionUnit})</th>`
                  : `<th>Pos. (${profile.positionUnit})</th><th>Vel. (${profile.speedUnit})</th><th>Press. (${profile.pressureUnit})</th>`}
              </tr>
            </thead>
            <tbody>
              ${p.clamp.openStages
                .map(
                  (st, i) => `
                <tr>
                  <td class="text-xs font-bold text-slate-200 whitespace-nowrap">${escapeHtml(st.label)}</td>
                  ${isChenHsong
                    ? `<td><input type="number" inputmode="decimal" class="hmi-input" value="${st.speed}" oninput="updateParam('params.clamp.openStages.${i}.speed', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.clamp.openStages.${i}.pressure', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.clamp.openStages.${i}.position', this.value)" /></td>`
                    : `<td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.clamp.openStages.${i}.position', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.speed}" oninput="updateParam('params.clamp.openStages.${i}.speed', this.value)" /></td>
                       <td><input type="number" inputmode="decimal" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.clamp.openStages.${i}.pressure', this.value)" /></td>`}
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
          </div>
          <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
            <strong class="text-white">Dica de Estabilidade:</strong> A proteção de baixa pressão mal calibrada é uma das maiores causas de parada em ciclo automático. Manter a posição de fim próxima de 1,0–2,0 mm evita falsos alarmes sem expor o molde.
          </div>
        </div>
      </div>
    `;
  } else if (activeHmiTab === 'injecao') {
    const showHoldingDelay = isChenHsong;
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Injection Stages -->
        <div class="lg:col-span-7 space-y-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">
              Perfil de Injeção (${p.injection.stages.length} Estágios — ${escapeHtml(profile.controllerLabel)})
            </h4>
            <span class="text-[10px] font-mono-num text-slate-400">Curso Máx: ${machine.maxStrokeMm} mm</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full hmi-table">
              <thead>
                <tr>
                  <th>Est.</th>
                  ${isChenHsong
                    ? `<th>Veloc. (${profile.speedUnit})</th><th>Pressão (${profile.pressureUnit})</th><th>Posição (${profile.positionUnit})</th>`
                    : `<th>Posição (${profile.positionUnit})</th><th>Veloc. (${profile.speedUnit})</th><th>Pressão (${profile.pressureUnit})</th>`}
                </tr>
              </thead>
              <tbody>
                ${p.injection.stages
                  .map(
                    (st, i) => `
                  <tr>
                    <td class="text-center font-mono-num font-extrabold text-sky-300 text-xs whitespace-nowrap">INJ ${st.stage}</td>
                    ${isChenHsong
                      ? `<td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.speed}" oninput="updateParam('params.injection.stages.${i}.speed', this.value)" /></td>
                         <td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.injection.stages.${i}.pressure', this.value)" /></td>
                         <td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.injection.stages.${i}.position', this.value)" /></td>`
                      : `<td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.injection.stages.${i}.position', this.value)" /></td>
                         <td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.speed}" oninput="updateParam('params.injection.stages.${i}.speed', this.value)" /></td>
                         <td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.injection.stages.${i}.pressure', this.value)" /></td>`}
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <!-- V/P Switchover & Cushion -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-blue-950/40 border border-blue-700/40">
            <div class="col-span-2 sm:col-span-1">
              <label class="block text-[10px] font-bold uppercase text-blue-200">Comutação V/P</label>
              <select class="hmi-input hmi-input-text mt-1 text-xs" onchange="updateParam('params.injection.vpSwitchMode', this.value, true)">
                ${profile.switchoverModes
                  .map((m) => `<option value="${escapeHtml(m)}" ${p.injection.vpSwitchMode === m ? 'selected' : ''}>${escapeHtml(m)}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-blue-200">Ponto V/P</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.injection.vpSwitchValue}" oninput="updateParam('params.injection.vpSwitchValue', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-emerald-300">Almofada Alvo (mm)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.injection.cushionTargetMm}" oninput="updateParam('params.injection.cushionTargetMm', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-blue-200">Tempo Máx Inj. (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.injection.maxInjectionTimeS}" oninput="updateParam('params.injection.maxInjectionTimeS', this.value)" />
            </div>
          </div>
        </div>

        <!-- Holding Stages -->
        <div class="lg:col-span-5 space-y-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Recalque (${p.injection.holdingStages.length} Estágios)
            </h4>
            ${
              showHoldingDelay
                ? `<div class="flex items-center gap-1.5">
                     <span class="text-[10px] text-amber-300 font-bold">Atraso Recalque (s):</span>
                     <input type="number" inputmode="decimal" step="0.1" class="hmi-input !w-16" value="${p.injection.holdingDelayS || 0}" oninput="updateParam('params.injection.holdingDelayS', this.value)" />
                   </div>`
                : ''
            }
          </div>
          <div class="overflow-x-auto">
          <table class="w-full hmi-table">
            <thead>
              <tr>
                <th>Est.</th>
                <th>Tempo (s)</th>
                <th>Pressão (${profile.pressureUnit})</th>
                <th>Veloc. (${profile.speedUnit})</th>
              </tr>
            </thead>
            <tbody>
              ${p.injection.holdingStages
                .map(
                  (st, i) => `
                <tr>
                  <td class="text-center font-mono-num font-extrabold text-emerald-300 text-xs whitespace-nowrap">REC ${st.stage}</td>
                  <td><input type="number" inputmode="decimal" step="0.1" class="hmi-input" value="${st.time}" oninput="updateParam('params.injection.holdingStages.${i}.time', this.value)" /></td>
                  <td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.injection.holdingStages.${i}.pressure', this.value)" /></td>
                  <td><input type="number" inputmode="decimal" step="1" class="hmi-input" value="${st.speed}" oninput="updateParam('params.injection.holdingStages.${i}.speed', this.value)" /></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
          </div>
          <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300">
            <strong class="text-emerald-400">Controle de Almofada:</strong> A almofada ideal fica entre <strong>3,5 e 7,0 mm</strong>. Se zerar na produção, o recalque perde efeito e surgem chupagens e variação de peso.
          </div>
        </div>
      </div>
    `;
  } else if (activeHmiTab === 'dosagem') {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-7 space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            Dosagem / Carga da Rosca (${p.charging.stages.length} Estágios)
          </h4>
          <table class="w-full hmi-table">
            <thead>
              <tr>
                <th>Estágio</th>
                <th>Pressão (${profile.pressureUnit})</th>
                <th>Rotação (${profile.rpmUnit})</th>
                <th>Contrapressão (${profile.pressureUnit})</th>
                <th>Posição (${profile.positionUnit})</th>
              </tr>
            </thead>
            <tbody>
              ${p.charging.stages
                .map(
                  (st, i) => `
                <tr>
                  <td class="text-center font-mono-num font-extrabold text-sky-300 text-xs">DOS ${st.stage}</td>
                  <td><input type="number" class="hmi-input" value="${st.pressure}" oninput="updateParam('params.charging.stages.${i}.pressure', this.value)" /></td>
                  <td><input type="number" class="hmi-input" value="${st.speed}" oninput="updateParam('params.charging.stages.${i}.speed', this.value)" /></td>
                  <td><input type="number" step="0.5" class="hmi-input" value="${st.backPressure}" oninput="updateParam('params.charging.stages.${i}.backPressure', this.value)" /></td>
                  <td><input type="number" step="0.1" class="hmi-input" value="${st.position}" oninput="updateParam('params.charging.stages.${i}.position', this.value)" /></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="lg:col-span-5 space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-amber-400">Descompressão &amp; Curso de Carga</h4>
          <div class="grid grid-cols-2 gap-3 bg-slate-900/70 p-3.5 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Descomp. Antes (mm)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.charging.suckBackBeforeMm}" oninput="updateParam('params.charging.suckBackBeforeMm', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Vel. Antes (${profile.speedUnit})</label>
              <input type="number" inputmode="decimal" class="hmi-input mt-1" value="${p.charging.suckBackBeforeSpeed}" oninput="updateParam('params.charging.suckBackBeforeSpeed', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Descomp. Depois (mm)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.charging.suckBackAfterMm}" oninput="updateParam('params.charging.suckBackAfterMm', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Vel. Depois (${profile.speedUnit})</label>
              <input type="number" inputmode="decimal" class="hmi-input mt-1" value="${p.charging.suckBackAfterSpeed}" oninput="updateParam('params.charging.suckBackAfterSpeed', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Atraso Dosagem (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.charging.chargeDelayS}" oninput="updateParam('params.charging.chargeDelayS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-emerald-300">Curso Total Carga (mm)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.charging.totalShotMm}" oninput="updateParam('params.charging.totalShotMm', this.value)" />
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (activeHmiTab === 'extrator') {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">Extrator (Pinos Extratores)</h4>
          <div class="grid grid-cols-3 gap-2.5 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Modo</label>
              <select class="hmi-input hmi-input-text mt-1 text-xs" onchange="updateParam('params.ejector.mode', this.value, true)">
                ${profile.ejectorModes
                  .map((m) => `<option value="${escapeHtml(m)}" ${p.ejector.mode === m ? 'selected' : ''}>${escapeHtml(m)}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Nº Pulsos</label>
              <input type="number" min="0" max="10" class="hmi-input mt-1" value="${p.ejector.pulses}" oninput="updateParam('params.ejector.pulses', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Atraso (s)</label>
              <input type="number" step="0.1" class="hmi-input mt-1" value="${p.ejector.delayS}" oninput="updateParam('params.ejector.delayS', this.value)" />
            </div>
          </div>

          <table class="w-full hmi-table">
            <thead>
              <tr>
                <th class="text-left">Movimento</th>
                <th>Pressão (${profile.pressureUnit})</th>
                <th>Veloc. (${profile.speedUnit})</th>
                <th>Posição (${profile.positionUnit})</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="text-xs font-bold text-slate-200">Avanço Extrator</td>
                <td><input type="number" class="hmi-input" value="${p.ejector.fwdPressure}" oninput="updateParam('params.ejector.fwdPressure', this.value)" /></td>
                <td><input type="number" class="hmi-input" value="${p.ejector.fwdSpeed}" oninput="updateParam('params.ejector.fwdSpeed', this.value)" /></td>
                <td><input type="number" step="0.1" class="hmi-input" value="${p.ejector.fwdPosMm}" oninput="updateParam('params.ejector.fwdPosMm', this.value)" /></td>
              </tr>
              <tr>
                <td class="text-xs font-bold text-slate-200">Recuo Extrator</td>
                <td><input type="number" class="hmi-input" value="${p.ejector.bwdPressure}" oninput="updateParam('params.ejector.bwdPressure', this.value)" /></td>
                <td><input type="number" class="hmi-input" value="${p.ejector.bwdSpeed}" oninput="updateParam('params.ejector.bwdSpeed', this.value)" /></td>
                <td><input type="number" step="0.1" class="hmi-input" value="${p.ejector.bwdPosMm}" oninput="updateParam('params.ejector.bwdPosMm', this.value)" /></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-emerald-400">Machos Hidráulicos &amp; Unidade de Bico</h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900/70 p-4 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Uso de Macho Hidráulico / Ar</label>
              <select class="hmi-input hmi-input-text mt-1 text-xs" onchange="updateParam('params.ejector.corePullActive', this.value, true)">
                ${['Não utiliza', 'Macho A (Antes de abrir)', 'Macho A (Após abrir)', 'Macho A + Macho B', 'Sopro de Ar']
                  .map((o) => `<option value="${o}" ${p.ejector.corePullActive === o ? 'selected' : ''}>${o}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Recuo da Unidade Injetora (Bico)</label>
              <select class="hmi-input hmi-input-text mt-1 text-xs" onchange="updateParam('params.ejector.nozzleRetractMode', this.value, true)">
                ${['Fixo encostado', 'Após dosagem', 'Após resfriamento', 'Antes de abrir molde']
                  .map((o) => `<option value="${o}" ${p.ejector.nozzleRetractMode === o ? 'selected' : ''}>${o}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (activeHmiTab === 'temperatura') {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-7 space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-rose-400">
              Perfil Térmico do Canhão (Bico + ${p.temperatures.zones.length} Zonas + Garganta)
            </h4>
            <span class="text-[10px] text-slate-400 font-mono-num">Unidade: °C</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 bg-slate-900/80 p-3.5 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold text-rose-300 text-center">BICO</label>
              <input type="number" class="hmi-input mt-1 !text-center" value="${p.temperatures.nozzle}" oninput="updateParam('params.temperatures.nozzle', this.value)" />
            </div>
            ${p.temperatures.zones
              .map(
                (z, i) => `
              <div>
                <label class="block text-[10px] font-bold text-amber-300 text-center">ZONA ${i + 1}</label>
                <input type="number" class="hmi-input mt-1 !text-center" value="${z}" oninput="updateParam('params.temperatures.zones.${i}', this.value)" />
              </div>`
              )
              .join('')}
            <div>
              <label class="block text-[10px] font-bold text-sky-300 text-center">GARGANTA</label>
              <input type="number" class="hmi-input mt-1 !text-center" value="${p.temperatures.throat}" oninput="updateParam('params.temperatures.throat', this.value)" />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Molde Fixo (°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.temperatures.moldFixedC}" oninput="updateParam('params.temperatures.moldFixedC', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Molde Móvel (°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.temperatures.moldMovingC}" oninput="updateParam('params.temperatures.moldMovingC', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Câm. Quente (°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.temperatures.hotRunnerC}" oninput="updateParam('params.temperatures.hotRunnerC', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Óleo Hidr. (°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.temperatures.oilTempC}" oninput="updateParam('params.temperatures.oilTempC', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Tolerância (±°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.temperatures.toleranceC}" oninput="updateParam('params.temperatures.toleranceC', this.value)" />
            </div>
          </div>
        </div>

        <div class="lg:col-span-5 space-y-3">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">Tempos de Ciclo (segundos)</h4>
          <div class="grid grid-cols-2 gap-2.5 bg-slate-900/70 p-3.5 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Tempo Injeção (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.timers.injectionTimeS}" oninput="updateParam('params.timers.injectionTimeS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Tempo Recalque (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.timers.holdingTimeS}" oninput="updateParam('params.timers.holdingTimeS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-emerald-300">Resfriamento (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.timers.coolingTimeS}" oninput="updateParam('params.timers.coolingTimeS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Dosagem (paralelo, s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.timers.chargingTimeS}" oninput="updateParam('params.timers.chargingTimeS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-400">Abertura/Extração (s)</label>
              <input type="number" inputmode="decimal" step="0.1" class="hmi-input mt-1" value="${p.timers.openCloseTimeS}" oninput="updateParam('params.timers.openCloseTimeS', this.value)" />
            </div>
            <div>
              <label class="block text-[10px] font-bold text-amber-300">Redução Espera (-°C)</label>
              <input type="number" inputmode="numeric" class="hmi-input mt-1" value="${p.temperatures.standbyDropC}" oninput="updateParam('params.temperatures.standbyDropC', this.value)" />
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (activeHmiTab === 'setup') {
    body.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="space-y-3 bg-slate-900/70 p-4 rounded-xl border border-slate-800">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-amber-400">Condições de Refrigeração &amp; Ambiente</h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Sistema de Água / Molde</label>
              <input type="text" class="hmi-input hmi-input-text mt-1" value="${escapeHtml(p.environment.waterSource)}" oninput="updateParam('params.environment.waterSource', this.value, true)" placeholder="Ex: Termorregulador 80°C / Chiller 14°C" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400">Temp. Ambiente de Referência (°C)</label>
              <input type="number" class="hmi-input mt-1" value="${p.environment.ambientTempC}" oninput="updateParam('params.environment.ambientTempC', this.value)" />
            </div>
          </div>
        </div>

        <div class="space-y-3 bg-slate-900/70 p-4 rounded-xl border border-slate-800">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">Pontos Críticos do Regulador (Evitar Gargalos na Reentrada)</h4>
          <textarea rows="3" class="hmi-input hmi-input-text w-full text-xs" placeholder="Anote cuidados de secagem, pontos de rebarba, limites de recalque ou sequência de partida..." oninput="updateParam('params.environment.notes', this.value, true)">${escapeHtml(p.environment.notes)}</textarea>
        </div>
      </div>
    `;
  }
}

function updateLiveCycleSummary() {
  if (!currentSheet) return;
  const t = currentSheet.params.timers;
  const sum = Number(t.injectionTimeS || 0) + Number(t.holdingTimeS || 0) + Number(t.coolingTimeS || 0) + Number(t.openCloseTimeS || 0);
  const targetCycle = Number(document.getElementById('edTargetCycleSec')?.value || currentSheet.targetCycleSec || sum || 30);
  const cav = Math.max(1, Number(document.getElementById('edCavities')?.value || currentSheet.cavities || 1));
  const rate = targetCycle > 0 ? Math.round((3600 / targetCycle) * cav) : 0;

  document.getElementById('hmiTimerSum').textContent = `${sum.toFixed(1)} s`;
  document.getElementById('hmiProdRate').textContent = `${rate} pç/h`;
}

function renderInjectionChart() {
  const canvas = document.getElementById('injectionProfileChart');
  if (!canvas || !currentSheet) return;
  const profile = getProfile(currentSheet.family);
  const inj = currentSheet.params.injection.stages;
  const hold = currentSheet.params.injection.holdingStages;

  const labels = [
    ...inj.map((s) => `INJ ${s.stage} (${s.position}mm)`),
    ...hold.map((s) => `REC ${s.stage} (${s.time}s)`)
  ];
  const pressures = [...inj.map((s) => s.pressure), ...hold.map((s) => s.pressure)];
  const speeds = [...inj.map((s) => s.speed), ...hold.map((s) => s.speed)];

  document.getElementById('chartStageHint').textContent =
    `V/P em ${currentSheet.params.injection.vpSwitchValue} (${currentSheet.params.injection.vpSwitchMode}) • Almofada ${currentSheet.params.injection.cushionTargetMm} mm`;

  const isDark = document.documentElement.classList.contains('dark-theme');
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
  const tickColor = isDark ? '#cbd5e1' : '#475569';

  if (injectionChartInstance) injectionChartInstance.destroy();
  injectionChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `Pressão (${profile.pressureUnit})`,
          data: pressures,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.14)',
          borderWidth: 2.5,
          tension: 0.15,
          fill: true,
          pointRadius: 4
        },
        {
          label: `Velocidade (${profile.speedUnit})`,
          data: speeds,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2.5,
          borderDash: [5, 3],
          tension: 0.15,
          fill: false,
          pointRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: tickColor, font: { size: 11, weight: 'bold' } } }
      },
      scales: {
        x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
        y: { beginAtZero: true, ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } }
      }
    }
  });
}

function pullHeaderFieldsIntoCurrentSheet() {
  currentSheet.code = document.getElementById('edCode').value.trim() || currentSheet.code;
  currentSheet.status = document.getElementById('edStatus').value;
  currentSheet.pieceCode = document.getElementById('edPieceCode').value.trim();
  currentSheet.pieceName = document.getElementById('edPieceName').value.trim();
  currentSheet.moldCode = document.getElementById('edMoldCode').value.trim();
  currentSheet.cavities = Math.max(1, Number(document.getElementById('edCavities').value || 1));
  currentSheet.revision = document.getElementById('edRevision').value.trim() || 'Rev. 01';
  currentSheet.author = document.getElementById('edAuthor').value.trim() || 'Regulador';
  currentSheet.materialCode = document.getElementById('edMaterialCode').value.trim();
  currentSheet.regrindPct = Number(document.getElementById('edRegrindPct').value || 0);
  currentSheet.dryingTempC = Number(document.getElementById('edDryingTempC').value || 0);
  currentSheet.dryingHours = Number(document.getElementById('edDryingHours').value || 0);
  currentSheet.partWeightG = Number(document.getElementById('edPartWeightG').value || 0);
  currentSheet.runnerWeightG = Number(document.getElementById('edRunnerWeightG').value || 0);
  currentSheet.targetCycleSec = Number(document.getElementById('edTargetCycleSec').value || 30);
  currentSheet.targetSetupMin = Number(document.getElementById('edTargetSetupMin').value || 35);
  currentSheet.updatedAt = new Date().toISOString().slice(0, 10);
}

function computeSheetDiffs(oldSheet, newSheet) {
  if (!oldSheet || !newSheet) return [];
  const diffs = [];
  const cmp = (label, a, b, unit = '') => {
    if (String(a ?? '') !== String(b ?? '')) {
      diffs.push(`${label}: ${a}${unit} → ${b}${unit}`);
    }
  };
  cmp('Ciclo Padrão', oldSheet.targetCycleSec, newSheet.targetCycleSec, 's');
  cmp('Força Fech.', oldSheet.params?.clamp?.clampingForceT, newSheet.params?.clamp?.clampingForceT, 'T');
  cmp('Prot. Baixa P.', oldSheet.params?.clamp?.lowPressureBar, newSheet.params?.clamp?.lowPressureBar, ' bar');
  cmp('Ponto V/P', oldSheet.params?.injection?.vpSwitchValue, newSheet.params?.injection?.vpSwitchValue, ' mm');
  cmp('Almofada', oldSheet.params?.injection?.cushionTargetMm, newSheet.params?.injection?.cushionTargetMm, ' mm');

  (newSheet.params?.injection?.stages || []).forEach((st, i) => {
    const prev = oldSheet.params?.injection?.stages?.[i];
    if (!prev) return;
    cmp(`INJ ${st.stage} Pos`, prev.position, st.position, 'mm');
    cmp(`INJ ${st.stage} Vel`, prev.speed, st.speed);
    cmp(`INJ ${st.stage} Press`, prev.pressure, st.pressure, ' bar');
  });
  (newSheet.params?.injection?.holdingStages || []).forEach((st, i) => {
    const prev = oldSheet.params?.injection?.holdingStages?.[i];
    if (!prev) return;
    cmp(`REC ${st.stage} Press`, prev.pressure, st.pressure, ' bar');
    cmp(`REC ${st.stage} Tempo`, prev.time, st.time, 's');
  });
  cmp('Carga Total', oldSheet.params?.charging?.totalShotMm, newSheet.params?.charging?.totalShotMm, ' mm');
  cmp('Descomp. Depois', oldSheet.params?.charging?.suckBackAfterMm, newSheet.params?.charging?.suckBackAfterMm, ' mm');
  cmp('Bico', oldSheet.params?.temperatures?.nozzle, newSheet.params?.temperatures?.nozzle, '°C');
  (newSheet.params?.temperatures?.zones || []).forEach((z, i) => {
    const prev = oldSheet.params?.temperatures?.zones?.[i];
    if (prev !== undefined) cmp(`Zona ${i + 1}`, prev, z, '°C');
  });
  cmp('Molde Fixo', oldSheet.params?.temperatures?.moldFixedC, newSheet.params?.temperatures?.moldFixedC, '°C');
  cmp('Resfriamento', oldSheet.params?.timers?.coolingTimeS, newSheet.params?.timers?.coolingTimeS, 's');
  return diffs;
}

function saveCurrentSheet() {
  pullHeaderFieldsIntoCurrentSheet();
  if (!currentSheet.pieceCode) {
    showToast('Informe pelo menos o Código da Peça antes de salvar.', 'warn');
    document.getElementById('edPieceCode').focus();
    return;
  }

  // Permission rule when inside Portal: Regulador (5555) saves as 'Em Teste' unless already Qualidade (9999)
  const existing = sheets.find((s) => s.id === currentSheet.id);
  if (
    portalContext.connected &&
    portalContext.session?.role === 'REGULADOR' &&
    currentSheet.status === 'Padrão Ouro' &&
    existing?.status !== 'Padrão Ouro'
  ) {
    currentSheet.status = 'Em Teste';
    showToast('Salva como "Em Teste". Aprovação para Padrão Ouro é feita pela Qualidade (PIN 9999).', 'info');
  }

  // Automatic De -> Para parameter edit log linked with active Portal OP, scrap & downtime
  const diffs = existing ? computeSheetDiffs(existing, currentSheet) : ['Receita inicial cadastrada da memória da injetora'];
  if (!Array.isArray(currentSheet.changeLog)) currentSheet.changeLog = existing?.changeLog ? structuredClone(existing.changeLog) : [];
  if (diffs.length > 0) {
    const active = getPortalActiveMachine();
    const isSameMachine = active.id === currentSheet.machineId;
    const scrapPct =
      isSameMachine && active.prod > 0
        ? Number(((active.refugo / (active.prod + active.refugo)) * 100).toFixed(1))
        : null;
    currentSheet.changeLog.unshift({
      at: new Date().toLocaleString('pt-BR'),
      author: portalContext.session?.operatorName || currentSheet.author || 'Regulador',
      role: portalContext.session?.role || 'REGULADOR',
      opNumber: isSameMachine ? active.op || '—' : '—',
      scrapPct,
      paradasMin: isSameMachine ? active.paradasMin || 0 : null,
      changes: diffs
    });
    if (currentSheet.changeLog.length > 50) currentSheet.changeLog = currentSheet.changeLog.slice(0, 50);
  }

  const idx = sheets.findIndex((s) => s.id === currentSheet.id);
  if (idx >= 0) {
    sheets[idx] = structuredClone(currentSheet);
  } else {
    sheets.unshift(structuredClone(currentSheet));
  }
  persistData();
  sendFichaCloudPost({ action: 'saveFichaTecnica', sheet: currentSheet });
  renderKpis();
  syncEditorFromCurrentSheet();
  const diffSummary = diffs.length ? diffs.slice(0, 4).join('; ') + (diffs.length > 4 ? ` (+${diffs.length - 4})` : '') : '';
  notifyPortalParent('plasmoto-ficha-saved', {
    machineId: currentSheet.machineId,
    sheetCode: currentSheet.code,
    pieceCode: currentSheet.pieceCode,
    status: currentSheet.status,
    targetCycleSec: currentSheet.targetCycleSec,
    diffSummary
  });
  showToast(
    diffs.length && existing
      ? `Ficha salva! ${diffs.length} alteração(ões) gravadas no histórico de variações.`
      : `Ficha ${currentSheet.code} (${currentSheet.pieceCode}) salva com sucesso!`,
    'success'
  );
}

function duplicateCurrentSheet() {
  pullHeaderFieldsIntoCurrentSheet();
  const copy = structuredClone(currentSheet);
  copy.id = 'FT-' + Date.now().toString(36).toUpperCase();
  copy.code = `${currentSheet.code}-COPIA`;
  copy.revision = 'Rev. 01';
  copy.status = 'Em Teste';
  currentSheet = copy;
  syncEditorFromCurrentSheet();
  showToast('Cópia criada! Altere máquina ou parâmetros e clique em Salvar.', 'info');
}

function quickLogRunFromEditor() {
  saveCurrentSheet();
  if (!currentSheet.pieceCode) return;
  switchView('runs');
  document.getElementById('runSheetSelect').value = currentSheet.id;
  onRunSheetSelectChange();
}

// ============================================================================
// PRINT A4 TECHNICAL SHEET
// ============================================================================

function openPrintPreview() {
  pullHeaderFieldsIntoCurrentSheet();
  document.getElementById('printSheetContent').innerHTML = buildPrintableSheetHtml(currentSheet);
  document.getElementById('printSheetModal').classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closePrintPreview() {
  document.getElementById('printSheetModal').classList.add('hidden');
}

// ============================================================================
// VIEW 3: DIÁRIO DE PRODUÇÕES (OPs)
// ============================================================================

function getSheetSummaryMetrics(sheet) {
  const injPeakPress = Math.max(...sheet.params.injection.stages.map((s) => Number(s.pressure || 0)));
  const injPeakSpeed = Math.max(...sheet.params.injection.stages.map((s) => Number(s.speed || 0)));
  const hold1 = Number(sheet.params.injection.holdingStages[0]?.pressure || 0);
  return {
    cycle: Number(sheet.targetCycleSec || 0),
    setup: Number(sheet.targetSetupMin || 35),
    cushion: Number(sheet.params.injection.cushionTargetMm || 0),
    peakPress: injPeakPress,
    peakSpeed: injPeakSpeed,
    holding1: hold1,
    cooling: Number(sheet.params.timers.coolingTimeS || 0),
    nozzleTemp: Number(sheet.params.temperatures.nozzle || 0),
    moldTemp: Number(sheet.params.temperatures.moldFixedC || 0),
    weight: Number(sheet.partWeightG || 0)
  };
}

function renderRunsViewSetup() {
  const sel = document.getElementById('runSheetSelect');
  const prevVal = sel.value;
  sel.innerHTML = sheets
    .map(
      (s) =>
        `<option value="${s.id}">[${s.machineId}] ${escapeHtml(s.pieceCode)} — ${escapeHtml(s.pieceName || s.code)} (${escapeHtml(s.revision)})</option>`
    )
    .join('');
  if (prevVal && sheets.some((s) => s.id === prevVal)) {
    sel.value = prevVal;
  }
  onRunSheetSelectChange();
}

function onRunSheetSelectChange() {
  const sheetId = document.getElementById('runSheetSelect').value;
  const sheet = sheets.find((s) => s.id === sheetId);
  if (!sheet) return;
  const m = getMachine(sheet.machineId);
  const std = getSheetSummaryMetrics(sheet);

  document.getElementById('runStandardBanner').innerHTML = `
    <strong>Padrão Ouro (${m.id} • ${escapeHtml(m.model)}):</strong>
    Ciclo <strong>${std.cycle}s</strong> • Meta Setup <strong>${std.setup} min</strong> •
    Almofada <strong>${std.cushion} mm</strong> • Pressão Pico <strong>${std.peakPress} bar</strong> •
    Recalque 1 <strong>${std.holding1} bar</strong> • Bico <strong>${std.nozzleTemp}°C</strong> • Molde <strong>${std.moldTemp}°C</strong>
  `;

  document.getElementById('runSetupMin').value = std.setup;
  document.getElementById('runCycleSec').value = std.cycle;
  document.getElementById('runCushionMm').value = std.cushion;
  document.getElementById('runPeakPress').value = std.peakPress;
  document.getElementById('runInjSpeed').value = std.peakSpeed;
  document.getElementById('runHolding1').value = std.holding1;
  document.getElementById('runCoolingSec').value = std.cooling;
  document.getElementById('runNozzleTemp').value = std.nozzleTemp;
  document.getElementById('runMoldTemp').value = std.moldTemp;
  document.getElementById('runWeightG').value = std.weight;
}

function saveProductionRun() {
  const sheetId = document.getElementById('runSheetSelect').value;
  const sheet = sheets.find((s) => s.id === sheetId);
  const opNumber = document.getElementById('runOpNumber').value.trim();

  if (!sheet || !opNumber) {
    showToast('Selecione uma Ficha Técnica e informe o número da OP.', 'warn');
    return;
  }

  const run = {
    id: 'RUN-' + Date.now().toString(36).toUpperCase(),
    sheetId: sheet.id,
    machineId: sheet.machineId,
    opNumber,
    date: document.getElementById('runDate').value || new Date().toISOString().slice(0, 10),
    shift: document.getElementById('runShift').value,
    operator: document.getElementById('runOperator').value.trim() || 'Regulador',
    mpLot: document.getElementById('runMpLot').value.trim() || 'Não informado',
    setupMinutes: Number(document.getElementById('runSetupMin').value || 0),
    actualCycleSec: Number(document.getElementById('runCycleSec').value || 0),
    actualCushionMm: Number(document.getElementById('runCushionMm').value || 0),
    actualPeakPressureBar: Number(document.getElementById('runPeakPress').value || 0),
    actualInjSpeedPeak: Number(document.getElementById('runInjSpeed').value || 0),
    actualHolding1Bar: Number(document.getElementById('runHolding1').value || 0),
    actualCoolingSec: Number(document.getElementById('runCoolingSec').value || 0),
    actualNozzleTempC: Number(document.getElementById('runNozzleTemp').value || 0),
    actualMoldTempC: Number(document.getElementById('runMoldTemp').value || 0),
    actualWeightG: Number(document.getElementById('runWeightG').value || 0),
    scrapPct: Number(document.getElementById('runScrapPct').value || 0),
    cause: document.getElementById('runCause').value,
    defect: document.getElementById('runDefect').value,
    notes: document.getElementById('runNotes').value.trim()
  };

  runs.unshift(run);
  persistData();
  sendFichaCloudPost({ action: 'saveFichaOp', run });
  renderKpis();
  renderRunsTable();
  document.getElementById('runOpNumber').value = '';
  document.getElementById('runNotes').value = '';

  const std = getSheetSummaryMetrics(sheet);
  const diffParts = [];
  if (Math.abs(run.actualCycleSec - std.cycle) >= 0.5) diffParts.push(`Ciclo ${(run.actualCycleSec - std.cycle) > 0 ? '+' : ''}${(run.actualCycleSec - std.cycle).toFixed(1)}s`);
  if (Math.abs(run.actualPeakPressureBar - std.peakPress) >= 3) diffParts.push(`Pressão ${(run.actualPeakPressureBar - std.peakPress) > 0 ? '+' : ''}${run.actualPeakPressureBar - std.peakPress} bar`);
  if (Math.abs(run.actualHolding1Bar - std.holding1) >= 3) diffParts.push(`Recalque ${(run.actualHolding1Bar - std.holding1) > 0 ? '+' : ''}${run.actualHolding1Bar - std.holding1} bar`);
  if (Math.abs(run.actualNozzleTempC - std.nozzleTemp) >= 2) diffParts.push(`Bico ${(run.actualNozzleTempC - std.nozzleTemp) > 0 ? '+' : ''}${run.actualNozzleTempC - std.nozzleTemp}°C`);
  const summaryText = `[Ficha ${sheet.code} • OP ${run.opNumber}] ${diffParts.length ? 'Ajustes: ' + diffParts.join(', ') : 'Dentro do Padrão Ouro'} | Causa: ${run.cause}${run.notes ? ' | Obs: ' + run.notes : ''}`;

  notifyPortalParent('plasmoto-ficha-op-logged', {
    machineId: run.machineId,
    opNumber: run.opNumber,
    sheetCode: sheet.code,
    pieceCode: sheet.pieceCode,
    setupMinutes: run.setupMinutes,
    scrapPct: run.scrapPct,
    cause: run.cause,
    defect: run.defect,
    summaryText
  });

  showToast(`OP ${opNumber} registrada! Desvios comparados ao Padrão Ouro.`, 'success');
}

function formatDeltaPill(actual, target, unit, warnTol, alertTol) {
  const diff = actual - target;
  const abs = Math.abs(diff);
  const cls = abs >= alertTol ? 'delta-alert' : abs >= warnTol ? 'delta-warn' : 'delta-ok';
  const sign = diff > 0 ? '+' : '';
  const valStr = Number.isInteger(diff) ? `${sign}${diff}` : `${sign}${diff.toFixed(1)}`;
  return `<span class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono-num font-bold ${cls}">${valStr}${unit}</span>`;
}

function renderRunsTable() {
  const container = document.getElementById('runsListContainer');
  const filterM = document.getElementById('runsFilterMachine').value;
  const list = filterM === 'all' ? runs : runs.filter((r) => r.machineId === filterM);

  if (list.length === 0) {
    container.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl">Nenhuma OP registrada para este filtro.</div>`;
    return;
  }

  container.innerHTML = list
    .map((r) => {
      const sh = sheets.find((s) => s.id === r.sheetId);
      const m = getMachine(r.machineId);
      const std = sh ? getSheetSummaryMetrics(sh) : null;
      const scrapCls =
        r.scrapPct >= 3 ? 'bg-rose-100 text-rose-800' : r.scrapPct >= 1.5 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800';

      return `
        <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-mono-num font-bold">${m.id}</span>
              <span class="text-xs font-extrabold text-slate-900">OP #${escapeHtml(r.opNumber)}</span>
              <span class="text-xs font-bold text-blue-700">${escapeHtml(sh?.pieceCode || '—')}</span>
              <span class="text-[11px] text-slate-500">${escapeHtml(r.date)} • ${escapeHtml(r.shift)} • ${escapeHtml(r.operator)}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono-num ${scrapCls}">Refugo ${r.scrapPct}%</span>
              <button onclick="deleteRun('${r.id}')" title="Remover registro" class="p-1 text-slate-400 hover:text-rose-600 transition">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          ${
            std
              ? `<div class="flex flex-wrap gap-1.5 text-[11px]">
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Setup: <strong class="font-mono-num">${r.setupMinutes}m</strong> ${formatDeltaPill(r.setupMinutes, std.setup, 'm', 10, 20)}</span>
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Ciclo: <strong class="font-mono-num">${r.actualCycleSec}s</strong> ${formatDeltaPill(r.actualCycleSec, std.cycle, 's', 1.2, 2.5)}</span>
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Pressão: <strong class="font-mono-num">${r.actualPeakPressureBar}b</strong> ${formatDeltaPill(r.actualPeakPressureBar, std.peakPress, 'b', 6, 12)}</span>
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Recalque 1: <strong class="font-mono-num">${r.actualHolding1Bar}b</strong> ${formatDeltaPill(r.actualHolding1Bar, std.holding1, 'b', 5, 10)}</span>
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Bico: <strong class="font-mono-num">${r.actualNozzleTempC}°C</strong> ${formatDeltaPill(r.actualNozzleTempC, std.nozzleTemp, '°', 5, 9)}</span>
                   <span class="px-2 py-1 rounded-lg bg-white border border-slate-200">Almofada: <strong class="font-mono-num">${r.actualCushionMm}mm</strong> ${formatDeltaPill(r.actualCushionMm, std.cushion, 'mm', 0.8, 1.5)}</span>
                 </div>`
              : ''
          }

          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-200/70">
            <div>
              <span class="font-bold text-slate-700">Causa:</span> <span class="text-slate-600">${escapeHtml(r.cause)}</span>
              <span class="mx-1.5 text-slate-300">|</span>
              <span class="font-bold text-slate-700">Defeito:</span> <span class="text-slate-600">${escapeHtml(r.defect)}</span>
              <span class="mx-1.5 text-slate-300">|</span>
              <span class="font-bold text-slate-700">Lote MP:</span> <span class="font-mono-num text-slate-600">${escapeHtml(r.mpLot)}</span>
            </div>
          </div>
          ${r.notes ? `<p class="text-[11px] text-slate-600 italic bg-white p-2 rounded-lg border border-slate-200/70">"${escapeHtml(r.notes)}"</p>` : ''}
        </div>
      `;
    })
    .join('');

  if (window.lucide) lucide.createIcons();
}

function deleteRun(runId) {
  runs = runs.filter((r) => r.id !== runId);
  persistData();
  sendFichaCloudPost({ action: 'deleteFichaOp', id: runId });
  renderKpis();
  renderRunsTable();
  showToast('Registro de OP removido.', 'info');
}

// ============================================================================
// VIEW 4: ANÁLISE DE VARIAÇÕES & GARGALOS ENTRE PRODUÇÕES
// ============================================================================

function renderAnalysisSelect() {
  const sel = document.getElementById('analysisSheetSelect');
  const prev = sel.value;
  sel.innerHTML = sheets
    .map((s) => {
      const count = runs.filter((r) => r.sheetId === s.id).length;
      return `<option value="${s.id}">[${s.machineId}] ${escapeHtml(s.pieceCode)} — ${escapeHtml(s.pieceName || s.code)} (${count} OP)</option>`;
    })
    .join('');
  if (prev && sheets.some((s) => s.id === prev)) {
    sel.value = prev;
  }
}

function renderAnalysisView() {
  const sheetId = document.getElementById('analysisSheetSelect').value;
  const sheet = sheets.find((s) => s.id === sheetId) || sheets[0];
  if (!sheet) return;

  const std = getSheetSummaryMetrics(sheet);
  const sheetRuns = runs
    .filter((r) => r.sheetId === sheet.id)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  renderAnalysisInsights(sheet, std, sheetRuns);
  renderTrendChart(sheet, std, sheetRuns);
  renderParetoCauseChart();
  renderComparisonMatrix(sheet, std, sheetRuns);
  renderSheetChangeLog(sheet);
}

function renderSheetChangeLog(sheet) {
  const container = document.getElementById('sheetChangeLogContainer');
  if (!container) return;
  const log = Array.isArray(sheet.changeLog) ? sheet.changeLog : [];
  if (log.length === 0) {
    container.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">Nenhuma edição posterior registrada ainda nesta receita. Assim que um regulador ajustar qualquer parâmetro no Editor e salvar, o histórico <strong>De → Para</strong> aparecerá aqui cruzado com OP, refugo e paradas.</div>`;
    return;
  }
  container.innerHTML = log
    .map(
      (entry) => `
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-extrabold text-slate-900">${escapeHtml(entry.author)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">${escapeHtml(entry.role || 'REGULADOR')}</span>
            <span class="text-[11px] text-slate-500 font-mono-num">${escapeHtml(entry.at)}</span>
          </div>
          <div class="flex items-center gap-1.5 font-mono-num text-[10px]">
            ${entry.opNumber && entry.opNumber !== '—' ? `<span class="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold">OP #${escapeHtml(entry.opNumber)}</span>` : ''}
            ${entry.scrapPct !== null && entry.scrapPct !== undefined ? `<span class="px-2 py-0.5 rounded-md ${entry.scrapPct > 2.5 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'} font-bold">Refugo ${entry.scrapPct}%</span>` : ''}
            ${entry.paradasMin !== null && entry.paradasMin !== undefined ? `<span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold">Paradas ${entry.paradasMin} min</span>` : ''}
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${entry.changes.map((c) => `<span class="px-2 py-1 rounded-lg bg-white border border-slate-200 font-mono-num text-[11px] font-semibold text-slate-800">${escapeHtml(c)}</span>`).join('')}
        </div>
      </div>
    `
    )
    .join('');
}

function renderAnalysisInsights(sheet, std, sheetRuns) {
  const container = document.getElementById('analysisInsights');
  if (sheetRuns.length === 0) {
    container.innerHTML = `
      <div class="md:col-span-3 p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        <strong>Sem histórico de OPs para ${escapeHtml(sheet.pieceCode)} ainda.</strong> Vá em <em>Diário de OP</em> e registre 2 ou mais entradas para visualizar tendências de variação e gargalos.
      </div>`;
    return;
  }

  const avgSetup = sheetRuns.reduce((a, r) => a + r.setupMinutes, 0) / sheetRuns.length;
  const setupLoss = avgSetup - std.setup;
  const avgCycle = sheetRuns.reduce((a, r) => a + r.actualCycleSec, 0) / sheetRuns.length;
  const cycleLoss = avgCycle - std.cycle;
  const lostPcsPerHour =
    std.cycle > 0 && avgCycle > 0
      ? Math.round((3600 / std.cycle - 3600 / avgCycle) * (sheet.cavities || 1))
      : 0;

  // Identify most drifting parameter
  const drifts = [
    { name: 'Pressão Pico', avgAbs: avgAbsDiff(sheetRuns, 'actualPeakPressureBar', std.peakPress), unit: 'bar' },
    { name: 'Recalque 1', avgAbs: avgAbsDiff(sheetRuns, 'actualHolding1Bar', std.holding1), unit: 'bar' },
    { name: 'Temp. Bico', avgAbs: avgAbsDiff(sheetRuns, 'actualNozzleTempC', std.nozzleTemp), unit: '°C' },
    { name: 'Temp. Molde', avgAbs: avgAbsDiff(sheetRuns, 'actualMoldTempC', std.moldTemp), unit: '°C' },
    { name: 'Resfriamento', avgAbs: avgAbsDiff(sheetRuns, 'actualCoolingSec', std.cooling), unit: 's' },
    { name: 'Almofada', avgAbs: avgAbsDiff(sheetRuns, 'actualCushionMm', std.cushion), unit: 'mm' }
  ].sort((a, b) => b.avgAbs - a.avgAbs);

  const topCauseMap = {};
  sheetRuns.forEach((r) => {
    topCauseMap[r.cause] = (topCauseMap[r.cause] || 0) + 1;
  });
  const topCause = Object.entries(topCauseMap).sort((a, b) => b[1] - a[1])[0];

  container.innerHTML = `
    <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
      <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">Gargalo de Setup entre Entradas</span>
      <p class="text-xl font-black text-slate-900 mt-1 font-mono-num">${avgSetup.toFixed(0)} min <span class="text-xs font-bold ${setupLoss > 5 ? 'text-rose-600' : 'text-emerald-600'}">(${setupLoss >= 0 ? '+' : ''}${setupLoss.toFixed(0)} min vs meta)</span></p>
      <p class="text-[11px] text-slate-500 mt-1">
        ${setupLoss > 10 ? 'Alto tempo gasto tentando reencontrar a regulagem na reentrada. Usar esta Ficha + checar secagem antes do setup.' : 'Setup próximo da meta padrão da ficha.'}
      </p>
    </div>

    <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
      <span class="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">Deriva de Ciclo &amp; Produtividade</span>
      <p class="text-xl font-black text-slate-900 mt-1 font-mono-num">${avgCycle.toFixed(1)}s <span class="text-xs font-bold ${cycleLoss > 1 ? 'text-rose-600' : 'text-emerald-600'}">(${cycleLoss >= 0 ? '+' : ''}${cycleLoss.toFixed(1)}s)</span></p>
      <p class="text-[11px] text-slate-500 mt-1">
        ${lostPcsPerHour > 0 ? `Perda estimada de <strong>${lostPcsPerHour} pç/h</strong> em relação ao ciclo Padrão Ouro (${std.cycle}s).` : 'Ciclo operando igual ou melhor que o Padrão Ouro.'}
      </p>
    </div>

    <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
      <span class="text-[10px] font-extrabold uppercase tracking-wider text-rose-600">Principal Variável Instável &amp; Causa</span>
      <p class="text-base font-black text-slate-900 mt-1">${escapeHtml(drifts[0].name)} <span class="font-mono-num text-rose-600">(±${drifts[0].avgAbs.toFixed(1)} ${drifts[0].unit})</span></p>
      <p class="text-[11px] text-slate-500 mt-1">Causa mais frequente nesta peça: <strong>${escapeHtml(topCause[0])}</strong> (${topCause[1]}x).</p>
    </div>
  `;
}

function avgAbsDiff(list, key, target) {
  if (!list.length) return 0;
  return list.reduce((a, r) => a + Math.abs(Number(r[key] || 0) - target), 0) / list.length;
}

function renderTrendChart(sheet, std, sheetRuns) {
  const canvas = document.getElementById('trendChart');
  if (!canvas) return;
  const isDark = document.documentElement.classList.contains('dark-theme');
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
  const tickColor = isDark ? '#cbd5e1' : '#475569';

  const labels = ['Padrão Ouro', ...sheetRuns.map((r) => `OP ${r.opNumber} (${r.date.slice(5)})`)];
  const cycles = [std.cycle, ...sheetRuns.map((r) => r.actualCycleSec)];
  const setups = [std.setup, ...sheetRuns.map((r) => r.setupMinutes)];

  if (trendChartInstance) trendChartInstance.destroy();
  trendChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          type: 'bar',
          label: 'Tempo Setup (min)',
          data: setups,
          backgroundColor: 'rgba(245, 158, 11, 0.55)',
          borderColor: '#d97706',
          borderWidth: 1.5,
          borderRadius: 6,
          yAxisID: 'y1'
        },
        {
          type: 'line',
          label: 'Ciclo Real (s)',
          data: cycles,
          borderColor: '#2563eb',
          backgroundColor: '#2563eb',
          borderWidth: 3,
          tension: 0.2,
          pointRadius: 5,
          yAxisID: 'y'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: tickColor, font: { size: 11, weight: 'bold' } } } },
      scales: {
        x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
        y: {
          position: 'left',
          title: { display: true, text: 'Ciclo (s)', color: '#2563eb', font: { size: 10, weight: 'bold' } },
          ticks: { color: tickColor },
          grid: { color: gridColor }
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: 'Setup (min)', color: '#d97706', font: { size: 10, weight: 'bold' } },
          ticks: { color: tickColor },
          grid: { drawOnChartArea: false }
        }
      }
    }
  });
}

function renderParetoCauseChart() {
  const canvas = document.getElementById('paretoCauseChart');
  if (!canvas) return;
  const isDark = document.documentElement.classList.contains('dark-theme');
  const gridColor = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
  const tickColor = isDark ? '#cbd5e1' : '#475569';

  const counts = {};
  runs.forEach((r) => {
    if (r.cause) counts[r.cause] = (counts[r.cause] || 0) + 1;
  });
  const sorted = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  if (paretoChartInstance) paretoChartInstance.destroy();
  paretoChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: sorted.map(([k]) => (k.length > 28 ? k.slice(0, 27) + '…' : k)),
      datasets: [
        {
          label: 'Ocorrências (OPs)',
          data: sorted.map(([, v]) => v),
          backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#6366f1', '#10b981', '#64748b'],
          borderRadius: 6
        }
      ]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { stepSize: 1, color: tickColor }, grid: { color: gridColor } },
        y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { display: false } }
      }
    }
  });
}

function renderComparisonMatrix(sheet, std, sheetRuns) {
  const container = document.getElementById('comparisonMatrixContainer');
  if (sheetRuns.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400">Registre OPs desta ficha para comparar coluna a coluna com o Padrão Ouro.</p>`;
    return;
  }

  const rows = [
    { label: 'Tempo de Setup', unit: 'min', stdVal: std.setup, key: 'setupMinutes', warn: 10, alert: 20 },
    { label: 'Ciclo Total', unit: 's', stdVal: std.cycle, key: 'actualCycleSec', warn: 1.2, alert: 2.5 },
    { label: 'Resfriamento', unit: 's', stdVal: std.cooling, key: 'actualCoolingSec', warn: 1.0, alert: 2.0 },
    { label: 'Pressão Pico Injeção', unit: 'bar', stdVal: std.peakPress, key: 'actualPeakPressureBar', warn: 6, alert: 12 },
    { label: 'Velocidade Pico Inj.', unit: getProfile(sheet.family).speedUnit, stdVal: std.peakSpeed, key: 'actualInjSpeedPeak', warn: 5, alert: 10 },
    { label: 'Recalque 1º Estágio', unit: 'bar', stdVal: std.holding1, key: 'actualHolding1Bar', warn: 5, alert: 10 },
    { label: 'Almofada', unit: 'mm', stdVal: std.cushion, key: 'actualCushionMm', warn: 0.8, alert: 1.5 },
    { label: 'Temp. Bico', unit: '°C', stdVal: std.nozzleTemp, key: 'actualNozzleTempC', warn: 5, alert: 9 },
    { label: 'Temp. Molde', unit: '°C', stdVal: std.moldTemp, key: 'actualMoldTempC', warn: 4, alert: 7 },
    { label: 'Peso da Peça', unit: 'g', stdVal: std.weight, key: 'actualWeightG', warn: 1.2, alert: 2.5 }
  ];

  container.innerHTML = `
    <table class="w-full text-xs border-collapse">
      <thead class="bg-slate-50 border-b border-slate-200">
        <tr>
          <th class="px-3 py-2.5 text-left font-extrabold text-slate-600 uppercase text-[10px]">Parâmetro Crítico</th>
          <th class="px-3 py-2.5 text-center font-extrabold text-blue-700 bg-blue-50/70 uppercase text-[10px]">Padrão Ouro</th>
          ${sheetRuns
            .map(
              (r) => `
            <th class="px-3 py-2.5 text-center font-extrabold text-slate-700">
              OP #${escapeHtml(r.opNumber)}
              <span class="block text-[10px] font-normal text-slate-400">${escapeHtml(r.date)} • ${escapeHtml(r.mpLot)}</span>
            </th>`
            )
            .join('')}
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100 font-mono-num">
        ${rows
          .map(
            (row) => `
          <tr>
            <td class="px-3 py-2 font-sans font-bold text-slate-800">${row.label} <span class="text-slate-400 font-normal">(${row.unit})</span></td>
            <td class="px-3 py-2 text-center font-extrabold text-blue-700 bg-blue-50/40">${row.stdVal}</td>
            ${sheetRuns
              .map((r) => {
                const v = Number(r[row.key] || 0);
                return `<td class="px-3 py-2 text-center">${v} ${formatDeltaPill(v, row.stdVal, '', row.warn, row.alert)}</td>`;
              })
              .join('')}
          </tr>`
          )
          .join('')}
        <tr class="bg-slate-50/70 font-sans">
          <td class="px-3 py-2 font-bold text-slate-700">Refugo / Causa</td>
          <td class="px-3 py-2 text-center text-[11px] font-bold text-emerald-700">Meta ≤ 2,5%</td>
          ${sheetRuns
            .map(
              (r) => `
            <td class="px-3 py-2 text-center text-[11px]">
              <strong class="${r.scrapPct > 2.5 ? 'text-rose-600' : 'text-emerald-700'}">${r.scrapPct}%</strong>
              <span class="block text-[10px] text-slate-500">${escapeHtml(r.cause)}</span>
            </td>`
            )
            .join('')}
        </tr>
      </tbody>
    </table>
  `;
}

// ============================================================================
// VIEW 5: BANCO DE FICHAS & EXPORT / IMPORT
// ============================================================================

function renderLibraryTable() {
  const tbody = document.getElementById('libraryTableBody');
  const mobileCards = document.getElementById('libraryCardsMobile');
  const q = (document.getElementById('libSearch')?.value || '').trim().toLowerCase();
  const mFilter = document.getElementById('libMachineFilter')?.value || 'all';

  const list = sheets.filter((s) => {
    if (mFilter !== 'all' && s.machineId !== mFilter) return false;
    if (!q) return true;
    const hay = `${s.code} ${s.pieceCode} ${s.pieceName} ${s.moldCode} ${s.materialCode} ${s.machineId}`.toLowerCase();
    return hay.includes(q);
  });

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-slate-400">Nenhuma ficha encontrada.</td></tr>`;
    if (mobileCards) {
      mobileCards.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-300">Nenhuma ficha encontrada.</div>`;
    }
    return;
  }

  if (mobileCards) {
    mobileCards.innerHTML = list
      .map((s) => {
        const m = getMachine(s.machineId);
        const prof = getProfile(m.family);
        const opCount = runs.filter((r) => r.sheetId === s.id).length;
        const statusCls =
          s.status === 'Padrão Ouro'
            ? 'bg-emerald-100 text-emerald-800'
            : s.status === 'Em Teste'
            ? 'bg-amber-100 text-amber-800'
            : 'bg-slate-200 text-slate-700';

        return `
          <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded text-[10px] font-black font-mono-num ${prof.badgeClass}">${m.id}</span>
                  <strong class="text-sm font-mono-num text-blue-700">${escapeHtml(s.pieceCode)}</strong>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${statusCls}">${escapeHtml(s.status)}</span>
                </div>
                <p class="text-xs font-semibold text-slate-800 mt-1">${escapeHtml(s.pieceName || 'Sem descrição')}</p>
                <p class="text-[11px] text-slate-500">${escapeHtml(m.model)} • Molde ${escapeHtml(s.moldCode || '—')} • ${escapeHtml(s.materialCode)}</p>
              </div>
              <div class="text-right font-mono-num shrink-0">
                <span class="text-xs font-extrabold text-slate-900 block">${s.targetCycleSec}s</span>
                <span class="text-[10px] text-slate-500">${opCount} OP(s)</span>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
              <button onclick="openSheetInEditor('${s.id}')" class="py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">Editar</button>
              <button onclick="openAnalysisForSheet('${s.id}')" class="py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">Variações</button>
              <button onclick="deleteSheet('${s.id}')" class="py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">Excluir</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  tbody.innerHTML = list
    .map((s) => {
      const m = getMachine(s.machineId);
      const prof = getProfile(m.family);
      const opCount = runs.filter((r) => r.sheetId === s.id).length;
      const statusCls =
        s.status === 'Padrão Ouro'
          ? 'bg-emerald-100 text-emerald-800'
          : s.status === 'Em Teste'
          ? 'bg-amber-100 text-amber-800'
          : 'bg-slate-200 text-slate-700';

      return `
        <tr class="hover:bg-slate-50/70">
          <td class="px-4 py-3 font-mono-num">
            <strong class="text-slate-900">${escapeHtml(s.code)}</strong>
            <span class="block text-[10px] text-slate-400">${escapeHtml(s.revision)} • ${escapeHtml(s.updatedAt)}</span>
          </td>
          <td class="px-4 py-3">
            <span class="px-1.5 py-0.5 rounded text-[10px] font-black font-mono-num ${prof.badgeClass}">${m.id}</span>
            <strong class="ml-1 text-slate-900">${escapeHtml(m.model)}</strong>
            <span class="block text-[10px] text-slate-500 mt-0.5">${escapeHtml(prof.controllerLabel)}</span>
          </td>
          <td class="px-4 py-3">
            <strong class="text-blue-700 font-mono-num">${escapeHtml(s.pieceCode)}</strong>
            <span class="text-slate-600 ml-1">${escapeHtml(s.pieceName)}</span>
            <span class="block text-[10px] text-slate-400">Molde: ${escapeHtml(s.moldCode || '—')} • ${s.cavities} cav.</span>
          </td>
          <td class="px-4 py-3 text-slate-700">${escapeHtml(s.materialCode)}</td>
          <td class="px-4 py-3 text-center font-mono-num font-bold">${s.targetCycleSec}s / ${s.targetSetupMin}m</td>
          <td class="px-4 py-3 text-center font-mono-num font-bold text-indigo-700">${opCount}</td>
          <td class="px-4 py-3 text-center">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${statusCls}">${escapeHtml(s.status)}</span>
          </td>
          <td class="px-4 py-3 text-right whitespace-nowrap">
            <button onclick="openSheetInEditor('${s.id}')" class="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px]">Editar</button>
            <button onclick="openAnalysisForSheet('${s.id}')" class="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] ml-1">Variações</button>
            <button onclick="deleteSheet('${s.id}')" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] ml-1">Excluir</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function openAnalysisForSheet(sheetId) {
  switchView('analysis');
  document.getElementById('analysisSheetSelect').value = sheetId;
  renderAnalysisView();
}

function deleteSheet(sheetId) {
  const target = sheets.find((s) => s.id === sheetId);
  if (portalContext.connected && portalContext.session?.role !== 'QUALIDADE' && target?.status === 'Padrão Ouro') {
    showToast('Apenas a Qualidade (PIN 9999) pode excluir uma Ficha Padrão Ouro.', 'warn');
    return;
  }
  if (sheets.length <= 1) {
    showToast('Mantenha pelo menos 1 ficha no sistema.', 'warn');
    return;
  }
  sheets = sheets.filter((s) => s.id !== sheetId);
  persistData();
  sendFichaCloudPost({ action: 'deleteFichaTecnica', id: sheetId });
  renderKpis();
  renderLibraryTable();
  showToast('Ficha removida do banco.', 'info');
}

function exportJsonBackup() {
  const payload = {
    app: 'Plasmoto Ficha Técnica Digital',
    exportedAt: new Date().toISOString(),
    machines: PLASMOTO_MACHINES,
    sheets,
    runs
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `plasmoto-fichas-tecnicas-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast('Backup JSON exportado (pronto para integração futura ao Portal)!', 'success');
}

function importJsonBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (Array.isArray(data.sheets)) sheets = data.sheets;
      if (Array.isArray(data.runs)) runs = data.runs;
      persistData();
      renderKpis();
      renderMachinesGrid();
      renderLibraryTable();
      showToast('Backup JSON importado com sucesso!', 'success');
    } catch (err) {
      showToast('Arquivo JSON inválido.', 'error');
    }
  };
  reader.readAsText(file);
}

function exportRunsCsv() {
  const header = [
    'OP',
    'Data',
    'Turno',
    'Maquina',
    'Peca',
    'LoteMP',
    'SetupMin',
    'CicloRealS',
    'PressaoPicoBar',
    'Recalque1Bar',
    'AlmofadaMm',
    'TempBicoC',
    'TempMoldeC',
    'PesoG',
    'RefugoPct',
    'Causa',
    'Defeito',
    'Observacoes'
  ];
  const lines = [
    header.join(';'),
    ...runs.map((r) => {
      const sh = sheets.find((s) => s.id === r.sheetId);
      return [
        r.opNumber,
        r.date,
        r.shift,
        r.machineId,
        sh?.pieceCode || '',
        r.mpLot,
        r.setupMinutes,
        r.actualCycleSec,
        r.actualPeakPressureBar,
        r.actualHolding1Bar,
        r.actualCushionMm,
        r.actualNozzleTempC,
        r.actualMoldTempC,
        r.actualWeightG,
        r.scrapPct,
        `"${(r.cause || '').replace(/"/g, '""')}"`,
        `"${(r.defect || '').replace(/"/g, '""')}"`,
        `"${(r.notes || '').replace(/"/g, '""')}"`
      ].join(';');
    })
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `plasmoto-historico-ops-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  showToast('CSV do histórico de OPs exportado para Excel!', 'success');
}

// ============================================================================
// IMPORTAÇÃO DE FICHA TÉCNICA POR VÍDEO / FOTOS DO PAINEL CLP (IA MULTIMODAL)
// Processamento efêmero em memória — vídeo apagado imediatamente após extração
// ============================================================================

const VI_GEMINI_KEY_STORAGE = 'plasmoto_ftd_gemini_key_v1';

const viState = {
  frames: [], // { dataUrl, base64, mimeType, label }
  ephemeralVideoFile: null,
  ephemeralVideoUrl: null,
  extracted: null,
  busy: false
};

function openVideoImportModal(presetMachineId) {
  const modal = document.getElementById('videoImportModal');
  if (!modal) return;
  const sel = document.getElementById('viMachineSelect');
  if (sel) {
    sel.innerHTML = PLASMOTO_MACHINES.map(
      (m) => `<option value="${m.id}">${m.id} — ${escapeHtml(m.shortName)} (${escapeHtml(getProfile(m.family).controllerLabel)})</option>`
    ).join('');
    const targetMid = presetMachineId || currentSheet?.machineId || portalContext?.selectedMachineId || 'M01';
    sel.value = PLASMOTO_MACHINES.some((m) => m.id === targetMid) ? targetMid : 'M01';
  }

  const pieceInp = document.getElementById('viPieceCode');
  const nameInp = document.getElementById('viPieceName');
  const moldInp = document.getElementById('viMoldCode');
  if (pieceInp && !pieceInp.value.trim() && currentSheet?.pieceCode) pieceInp.value = currentSheet.pieceCode;
  if (nameInp && !nameInp.value.trim() && currentSheet?.pieceName) nameInp.value = currentSheet.pieceName;
  if (moldInp && !moldInp.value.trim() && currentSheet?.moldCode) moldInp.value = currentSheet.moldCode;

  const savedKey = getViGeminiKey();
  const keyInp = document.getElementById('viGeminiKeyInput');
  if (keyInp) keyInp.value = savedKey;

  onVideoImportMachineChange();
  modal.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closeVideoImportModal() {
  const modal = document.getElementById('videoImportModal');
  if (modal) modal.classList.add('hidden');
  purgeVideoImportMemory(false);
}

function getViGeminiKey() {
  try {
    return (localStorage.getItem(VI_GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

function toggleViApiConfig() {
  const box = document.getElementById('viApiConfigBox');
  if (box) box.classList.toggle('hidden');
}

function toggleViManualBridge() {
  const box = document.getElementById('viManualBridgeBox');
  if (box) box.classList.toggle('hidden');
}

function saveViGeminiKey() {
  const inp = document.getElementById('viGeminiKeyInput');
  const val = (inp?.value || '').trim();
  if (!val) {
    showToast('Cole uma chave válida da Gemini API.', 'warn');
    return;
  }
  try {
    localStorage.setItem(VI_GEMINI_KEY_STORAGE, val);
  } catch {}
  const box = document.getElementById('viApiConfigBox');
  if (box) box.classList.add('hidden');
  showToast('Chave Gemini API salva apenas neste aparelho!', 'success');
}

function clearViGeminiKey() {
  try {
    localStorage.removeItem(VI_GEMINI_KEY_STORAGE);
  } catch {}
  const inp = document.getElementById('viGeminiKeyInput');
  if (inp) inp.value = '';
  showToast('Chave Gemini API removida deste aparelho.', 'info');
}

function onVideoImportMachineChange() {
  const sel = document.getElementById('viMachineSelect');
  const m = getMachine(sel?.value || 'M01');
  const prof = getProfile(m.family);
  const badge = document.getElementById('viControllerHint');
  if (badge) {
    badge.textContent = `${prof.controllerLabel} • ${m.barrelZones} zonas`;
  }
}

function updateViMemoryBadge(text, cls) {
  const el = document.getElementById('viMemoryBadge');
  if (!el) return;
  el.textContent = text;
  el.className = `px-2 py-0.5 rounded-full text-[10px] font-extrabold ${cls || 'bg-slate-200 text-slate-700'}`;
}

function purgeVideoImportMemory(notify = false) {
  if (viState.ephemeralVideoUrl) {
    try {
      URL.revokeObjectURL(viState.ephemeralVideoUrl);
    } catch {}
    viState.ephemeralVideoUrl = null;
  }
  viState.ephemeralVideoFile = null;
  viState.frames = [];

  const vInp = document.getElementById('viVideoInput');
  const pInp = document.getElementById('viPhotosInput');
  if (vInp) vInp.value = '';
  if (pInp) pInp.value = '';

  const wrap = document.getElementById('viFramesWrap');
  const grid = document.getElementById('viFramesGrid');
  if (wrap) wrap.classList.add('hidden');
  if (grid) grid.innerHTML = '';

  updateViMemoryBadge('Memória limpa (0 KB)', 'bg-emerald-100 text-emerald-800');
  if (notify) showToast('Vídeo e quadros apagados da memória!', 'info');
}

function renderViFramesGrid() {
  const wrap = document.getElementById('viFramesWrap');
  const grid = document.getElementById('viFramesGrid');
  const cnt = document.getElementById('viFramesCount');
  if (!wrap || !grid) return;

  if (!viState.frames.length) {
    wrap.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }
  wrap.classList.remove('hidden');
  if (cnt) {
    const vidTag = viState.ephemeralVideoFile
      ? ` + vídeo c/ áudio (${(viState.ephemeralVideoFile.size / (1024 * 1024)).toFixed(1)} MB em memória temporária)`
      : '';
    cnt.textContent = `${viState.frames.length} quadro(s) pronto(s)${vidTag} — toque no ✕ para descartar quadros borrados`;
  }
  grid.innerHTML = viState.frames
    .map(
      (f, idx) => `
      <div class="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-900 aspect-video group">
        <img src="${f.dataUrl}" alt="${escapeHtml(f.label)}" class="w-full h-full object-cover" />
        <span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[9px] font-bold">${escapeHtml(f.label)}</span>
        <button type="button" onclick="removeViFrame(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center cursor-pointer" title="Remover quadro">✕</button>
      </div>
    `
    )
    .join('');
}

function removeViFrame(idx) {
  viState.frames.splice(idx, 1);
  renderViFramesGrid();
  if (!viState.frames.length && !viState.ephemeralVideoFile) {
    updateViMemoryBadge('Nenhum arquivo carregado', 'bg-slate-200 text-slate-700');
  }
}

async function handleVideoImportFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const prog = document.getElementById('viExtractProgress');
  const progTxt = document.getElementById('viExtractProgressText');
  if (prog) prog.classList.remove('hidden');
  if (progTxt) progTxt.textContent = `Capturando quadros nítidos de "${file.name}"...`;

  try {
    purgeVideoImportMemory(false);
    const sizeMb = file.size / (1024 * 1024);
    const objUrl = URL.createObjectURL(file);
    viState.ephemeralVideoUrl = objUrl;
    // Se o vídeo for compacto (<= 14 MB), guarda referência efêmera para a IA ouvir também o áudio falado
    if (sizeMb <= 14) {
      viState.ephemeralVideoFile = file;
    }

    const frames = await extractKeyframesFromVideoUrl(objUrl, 12);
    viState.frames = frames;

    // Libera imediatamente o objectURL do elemento de vídeo
    URL.revokeObjectURL(objUrl);
    viState.ephemeralVideoUrl = null;

    renderViFramesGrid();
    updateViMemoryBadge(
      `${frames.length} quadros em memória temporária (${sizeMb.toFixed(1)} MB) — será apagado após leitura`,
      'bg-violet-100 text-violet-900'
    );
    showToast(`${frames.length} quadros extraídos do vídeo! Pronto para analisar.`, 'success');
  } catch (err) {
    showToast('Não foi possível ler os quadros deste vídeo no navegador. Tente MP4 ou envie fotos das telas.', 'error');
  } finally {
    if (prog) prog.classList.add('hidden');
  }
}

function extractKeyframesFromVideoUrl(videoUrl, maxFrames = 12) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;

    const cleanup = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Falha ao carregar vídeo'));
    };

    video.onloadedmetadata = async () => {
      try {
        const dur = Number(video.duration) || 0;
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const scale = Math.min(1, 1280 / Math.max(w, h));
        const cw = Math.max(320, Math.round(w * scale));
        const ch = Math.max(180, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');

        const count = dur > 0 ? Math.min(maxFrames, Math.max(3, Math.round(dur / 1.8))) : 1;
        const startT = dur > 1.2 ? 0.5 : 0;
        const endT = dur > 1.2 ? Math.max(startT, dur - 0.35) : 0;
        const step = count > 1 ? (endT - startT) / (count - 1) : 0;

        const out = [];
        for (let i = 0; i < count; i++) {
          const t = Math.min(dur || 0, startT + step * i);
          await new Promise((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            video.addEventListener('seeked', onSeeked);
            try {
              video.currentTime = t;
            } catch {
              resSeek();
            }
          });
          ctx.drawImage(video, 0, 0, cw, ch);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          out.push({
            dataUrl,
            base64: dataUrl.split(',')[1],
            mimeType: 'image/jpeg',
            label: `${t.toFixed(1)}s`
          });
        }
        cleanup();
        resolve(out);
      } catch (e) {
        cleanup();
        reject(e);
      }
    };
  });
}

async function handlePhotosImportFiles(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  const prog = document.getElementById('viExtractProgress');
  const progTxt = document.getElementById('viExtractProgressText');
  if (prog) prog.classList.remove('hidden');
  if (progTxt) progTxt.textContent = `Otimizando ${files.length} foto(s) em memória temporária...`;

  try {
    for (let i = 0; i < files.length && viState.frames.length < 15; i++) {
      const f = files[i];
      const resized = await resizeImageFileToJpeg(f, 1280);
      viState.frames.push({
        dataUrl: resized.dataUrl,
        base64: resized.base64,
        mimeType: 'image/jpeg',
        label: `Foto ${viState.frames.length + 1}`
      });
    }
    renderViFramesGrid();
    updateViMemoryBadge(
      `${viState.frames.length} foto(s) em memória temporária — será apagado após leitura`,
      'bg-blue-100 text-blue-900'
    );
    showToast(`${files.length} foto(s) carregada(s)!`, 'success');
  } catch {
    showToast('Erro ao carregar uma das fotos.', 'error');
  } finally {
    if (prog) prog.classList.add('hidden');
  }
}

function resizeImageFileToJpeg(file, maxSide = 1280) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cw = Math.round(img.width * scale);
        const ch = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ dataUrl, base64: dataUrl.split(',')[1] });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

function buildViExtractionPrompt() {
  const mid = document.getElementById('viMachineSelect')?.value || 'M01';
  const m = getMachine(mid);
  const prof = getProfile(m.family);
  const pieceCode = (document.getElementById('viPieceCode')?.value || '').trim().toUpperCase();
  const pieceName = (document.getElementById('viPieceName')?.value || '').trim();
  const moldCode = (document.getElementById('viMoldCode')?.value || '').trim().toUpperCase();

  return `Você é um engenheiro especialista em injeção termoplástica e painéis CLP ${prof.controllerLabel} (Plasmoto).
Analise cuidadosamente as imagens/vídeo (e o áudio, se houver) do painel da injetora ${m.id} (${m.model}, ${m.tonnage}T, ${m.barrelZones} zonas de cilindro, unidades: pressão=${prof.pressureUnit}, velocidade=${prof.speedUnit}, posição=${prof.positionUnit}, rotação=${prof.rpmUnit}).
Contexto informado pelo operador: Máquina=${m.id}, Peça=${pieceCode || 'identificar no vídeo/áudio'}, Produto=${pieceName || 'identificar'}, Molde=${moldCode || 'identificar'}.

REGRAS ESTRITAS:
1. Retorne SOMENTE um objeto JSON válido (sem markdown).
2. Preencha apenas valores realmente visíveis ou falados; use null quando um parâmetro não aparecer nas telas.
3. Liste em "uncertainFields" qualquer campo com reflexo, borrão ou dúvida de leitura.
4. Liste em "extraPanelParams" quaisquer parâmetros importantes visíveis no painel real desta máquina que não se encaixam nos campos padrão abaixo (isso ajuda a adaptar o modelo da ficha à realidade de cada máquina).

SCHEMA JSON ESPERADO:
{
  "identification": {
    "machineId": "${m.id}",
    "pieceCode": "string ou null",
    "pieceName": "string ou null",
    "moldCode": "string ou null",
    "cavities": "number ou null",
    "materialCode": "string ou null",
    "targetCycleSec": "number ou null"
  },
  "temperatures": {
    "nozzle": "number ou null",
    "zones": ["array de ${m.barrelZones} números em °C (Zona 1..${m.barrelZones})"],
    "throat": "number ou null",
    "moldFixedC": "number ou null",
    "moldMovingC": "number ou null",
    "hotRunnerC": "number ou null",
    "oilTempC": "number ou null"
  },
  "injection": {
    "stages": [{"stage": 1, "pressure": 0, "speed": 0, "position": 0}],
    "vpSwitchMode": "string ou null",
    "vpSwitchValue": "number ou null",
    "cushionTargetMm": "number ou null",
    "maxInjectionTimeS": "number ou null",
    "holdingDelayS": "number ou null",
    "holdingStages": [{"stage": 1, "pressure": 0, "speed": 0, "time": 0}]
  },
  "charging": {
    "stages": [{"stage": 1, "pressure": 0, "speed": 0, "position": 0, "backPressure": 0}],
    "suckBackBeforeMm": "number ou null",
    "suckBackBeforeSpeed": "number ou null",
    "suckBackAfterMm": "number ou null",
    "suckBackAfterSpeed": "number ou null",
    "chargeDelayS": "number ou null",
    "totalShotMm": "number ou null"
  },
  "clamp": {
    "clampingForceT": "number ou null",
    "moldHeightMm": "number ou null",
    "lowPressureBar": "number ou null",
    "lowPressureTimeS": "number ou null",
    "closeStages": [{"label": "string", "pressure": 0, "speed": 0, "position": 0}],
    "openStages": [{"label": "string", "pressure": 0, "speed": 0, "position": 0}]
  },
  "ejector": {
    "mode": "string ou null",
    "pulses": "number ou null",
    "delayS": "number ou null",
    "fwdPressure": "number ou null",
    "fwdSpeed": "number ou null",
    "fwdPosMm": "number ou null",
    "bwdPressure": "number ou null",
    "bwdSpeed": "number ou null",
    "bwdPosMm": "number ou null"
  },
  "timers": {
    "injectionTimeS": "number ou null",
    "holdingTimeS": "number ou null",
    "coolingTimeS": "number ou null",
    "chargingTimeS": "number ou null",
    "openCloseTimeS": "number ou null"
  },
  "detectedScreens": ["ex: Temperaturas, Injeção, Dosagem"],
  "uncertainFields": ["ex: Zona 3 com reflexo (parece 235 ou 238)"],
  "extraPanelParams": ["ex: Modo economia aquecimento = 180°C"]
}`;
}

async function copyViExtractionPrompt() {
  const txt = buildViExtractionPrompt();
  try {
    await navigator.clipboard.writeText(txt);
    showToast('Prompt estruturado desta máquina copiado! Envie junto com o vídeo para a IA.', 'success');
  } catch {
    const ta = document.getElementById('viManualJsonInput');
    if (ta) ta.value = txt;
    showToast('Prompt inserido na caixa abaixo para copiar.', 'info');
  }
}

function parseManualViJson() {
  const raw = (document.getElementById('viManualJsonInput')?.value || '').trim();
  if (!raw) {
    showToast('Cole o JSON retornado pela IA primeiro.', 'warn');
    return;
  }
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    viState.extracted = parsed;
    purgeVideoImportMemory(false);
    renderViReviewPanel(parsed);
    showToast('Parâmetros lidos com sucesso! Confira abaixo e clique em Aplicar.', 'success');
  } catch {
    showToast('JSON inválido. Verifique se copiou o bloco completo de { até }.', 'error');
  }
}

async function runVideoAiExtraction() {
  if (viState.busy) return;
  if (!viState.frames.length && !viState.ephemeralVideoFile) {
    showToast('Selecione primeiro um vídeo ou fotos do painel CLP.', 'warn');
    return;
  }
  const apiKey = getViGeminiKey();
  if (!apiKey) {
    const cfg = document.getElementById('viApiConfigBox');
    if (cfg) cfg.classList.remove('hidden');
    showToast('Configure sua chave gratuita da Gemini API acima (ou use o Modo Sem Chave JSON).', 'warn');
    return;
  }

  const btn = document.getElementById('btnRunAiExtract');
  const prog = document.getElementById('viExtractProgress');
  const progTxt = document.getElementById('viExtractProgressText');
  viState.busy = true;
  if (btn) btn.disabled = true;
  if (prog) prog.classList.remove('hidden');
  if (progTxt) progTxt.textContent = 'IA analisando as telas do painel CLP e extraindo parâmetros...';

  try {
    const parts = [{ text: buildViExtractionPrompt() }];
    // Se tiver vídeo compacto (<= 14MB), envia o vídeo completo (inclui áudio falado!), senão envia os quadros nítidos
    if (viState.ephemeralVideoFile && viState.ephemeralVideoFile.size <= 14 * 1024 * 1024) {
      const b64Video = await fileToBase64(viState.ephemeralVideoFile);
      parts.push({
        inlineData: {
          mimeType: viState.ephemeralVideoFile.type || 'video/mp4',
          data: b64Video
        }
      });
    } else {
      viState.frames.forEach((f) => {
        parts.push({
          inlineData: {
            mimeType: f.mimeType || 'image/jpeg',
            data: f.base64
          }
        });
      });
    }

    // Detecta automaticamente chave Vertex AI Express (AQ....) vs Google AI Studio (AIza...)
    const isVertexExpress = apiKey.startsWith('AQ.');
    const endpointUrl = isVertexExpress
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
      : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const resp = await fetch(endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
    }

    const json = await resp.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const extracted = JSON.parse(cleaned);

    viState.extracted = extracted;
    // APAGA O VÍDEO E OS QUADROS IMEDIATAMENTE APÓS EXTRAÇÃO!
    purgeVideoImportMemory(false);
    renderViReviewPanel(extracted);
    showToast('Parâmetros extraídos e vídeo deletado da memória com sucesso!', 'success');
  } catch (err) {
    const msg = String(err?.message || '');
    if (apiKey.startsWith('AQ.') && /Failed to fetch|NetworkError|CORS/i.test(msg)) {
      showToast('A chave Vertex Express (AQ.) pode ser bloqueada por CORS direto no navegador. Use uma chave AIza... do Google AI Studio ou me peça para configurar um proxy seguro.', 'error');
    } else {
      showToast(`Falha na extração via API (${msg || 'verifique chave/conexão'}).`, 'error');
    }
  } finally {
    viState.busy = false;
    if (btn) btn.disabled = false;
    if (prog) prog.classList.add('hidden');
  }
}

function renderViReviewPanel(data) {
  const panel = document.getElementById('viReviewPanel');
  const sumEl = document.getElementById('viReviewSummary');
  const uncEl = document.getElementById('viUncertainBox');
  const extEl = document.getElementById('viExtraParamsBox');
  const applyBtn = document.getElementById('btnApplyViExtracted');
  if (!panel || !sumEl) return;

  panel.classList.remove('hidden');
  if (applyBtn) applyBtn.classList.remove('hidden');

  const idInfo = data.identification || {};
  const t = data.temperatures || {};
  const inj = data.injection || {};
  const chg = data.charging || {};
  const cl = data.clamp || {};
  const tm = data.timers || {};

  const zonesTxt = Array.isArray(t.zones) && t.zones.length ? t.zones.filter((v) => v != null).join(' / ') + ' °C' : '—';
  const injCount = Array.isArray(inj.stages) ? inj.stages.filter((s) => s && (s.pressure || s.speed || s.position)).length : 0;
  const holdCount = Array.isArray(inj.holdingStages) ? inj.holdingStages.filter((s) => s && (s.pressure || s.time)).length : 0;
  const chgCount = Array.isArray(chg.stages) ? chg.stages.filter((s) => s && (s.speed || s.position)).length : 0;

  sumEl.innerHTML = `
    <div class="p-2.5 rounded-xl bg-white border border-emerald-200">
      <p class="font-black text-slate-800">Identificação</p>
      <p class="text-slate-600 mt-0.5">Máq.: <strong>${escapeHtml(idInfo.machineId || document.getElementById('viMachineSelect')?.value || '—')}</strong> • Peça: <strong>${escapeHtml(idInfo.pieceCode || document.getElementById('viPieceCode')?.value || '—')}</strong>${idInfo.moldCode ? ' • Molde #' + escapeHtml(idInfo.moldCode) : ''}</p>
    </div>
    <div class="p-2.5 rounded-xl bg-white border border-emerald-200">
      <p class="font-black text-slate-800">Temperaturas</p>
      <p class="text-slate-600 mt-0.5">Bico: <strong>${t.nozzle != null ? t.nozzle + '°C' : '—'}</strong> • Zonas: <strong>${escapeHtml(zonesTxt)}</strong></p>
    </div>
    <div class="p-2.5 rounded-xl bg-white border border-emerald-200">
      <p class="font-black text-slate-800">Injeção &amp; Recalque</p>
      <p class="text-slate-600 mt-0.5">${injCount} estágio(s) injeção • ${holdCount} estágio(s) recalque • V/P: <strong>${inj.vpSwitchValue != null ? inj.vpSwitchValue : '—'}</strong></p>
    </div>
    <div class="p-2.5 rounded-xl bg-white border border-emerald-200">
      <p class="font-black text-slate-800">Dosagem, Molde &amp; Ciclo</p>
      <p class="text-slate-600 mt-0.5">${chgCount} estágio(s) carga • Força: <strong>${cl.clampingForceT != null ? cl.clampingForceT + 'T' : '—'}</strong> • Resfr.: <strong>${tm.coolingTimeS != null ? tm.coolingTimeS + 's' : '—'}</strong></p>
    </div>
  `;

  const unc = Array.isArray(data.uncertainFields) ? data.uncertainFields.filter(Boolean) : [];
  if (unc.length && uncEl) {
    uncEl.classList.remove('hidden');
    uncEl.innerHTML = `⚠️ <strong>Conferir manualmente (reflexo/dúvida na leitura):</strong><br>• ${unc.map(escapeHtml).join('<br>• ')}`;
  } else if (uncEl) {
    uncEl.classList.add('hidden');
  }

  const extras = Array.isArray(data.extraPanelParams) ? data.extraPanelParams.filter(Boolean) : [];
  if (extras.length && extEl) {
    extEl.classList.remove('hidden');
    extEl.innerHTML = `🧩 <strong>Parâmetros extras detectados no painel real desta máquina (salvos nas notas):</strong><br>• ${extras.map(escapeHtml).join('<br>• ')}`;
  } else if (extEl) {
    extEl.classList.add('hidden');
  }
  if (window.lucide) lucide.createIcons();
}

function applyExtractedVideoSheet() {
  const data = viState.extracted;
  if (!data) return;

  const numOrKeep = (val, fallback) => {
    const n = Number(val);
    return val !== null && val !== undefined && val !== '' && !isNaN(n) ? n : fallback;
  };

  const idInfo = data.identification || {};
  const chosenMid = (document.getElementById('viMachineSelect')?.value || idInfo.machineId || 'M01').toUpperCase();
  const base = createEmptySheetTemplate(chosenMid);

  base.pieceCode = (document.getElementById('viPieceCode')?.value || idInfo.pieceCode || base.pieceCode || '').trim().toUpperCase();
  base.pieceName = (document.getElementById('viPieceName')?.value || idInfo.pieceName || '').trim();
  base.moldCode = (document.getElementById('viMoldCode')?.value || idInfo.moldCode || '').trim().toUpperCase();
  base.cavities = numOrKeep(idInfo.cavities, base.cavities);
  if (idInfo.materialCode) base.materialCode = String(idInfo.materialCode).trim();
  base.targetCycleSec = numOrKeep(idInfo.targetCycleSec, base.targetCycleSec);
  base.status = 'Em Teste';
  base.author = portalContext?.session?.operatorName || 'Importação Vídeo IA';

  // Temperatures
  const t = data.temperatures || {};
  base.params.temperatures.nozzle = numOrKeep(t.nozzle, base.params.temperatures.nozzle);
  if (Array.isArray(t.zones)) {
    base.params.temperatures.zones = base.params.temperatures.zones.map((def, i) => numOrKeep(t.zones[i], def));
  }
  base.params.temperatures.throat = numOrKeep(t.throat, base.params.temperatures.throat);
  base.params.temperatures.moldFixedC = numOrKeep(t.moldFixedC, base.params.temperatures.moldFixedC);
  base.params.temperatures.moldMovingC = numOrKeep(t.moldMovingC, base.params.temperatures.moldMovingC);
  base.params.temperatures.hotRunnerC = numOrKeep(t.hotRunnerC, base.params.temperatures.hotRunnerC);
  base.params.temperatures.oilTempC = numOrKeep(t.oilTempC, base.params.temperatures.oilTempC);

  // Injection & Holding
  const inj = data.injection || {};
  if (Array.isArray(inj.stages) && inj.stages.length) {
    base.params.injection.stages.forEach((st, i) => {
      const src = inj.stages[i];
      if (!src) return;
      st.pressure = numOrKeep(src.pressure, st.pressure);
      st.speed = numOrKeep(src.speed, st.speed);
      st.position = numOrKeep(src.position, st.position);
    });
  }
  if (inj.vpSwitchMode) base.params.injection.vpSwitchMode = String(inj.vpSwitchMode);
  base.params.injection.vpSwitchValue = numOrKeep(inj.vpSwitchValue, base.params.injection.vpSwitchValue);
  base.params.injection.cushionTargetMm = numOrKeep(inj.cushionTargetMm, base.params.injection.cushionTargetMm);
  base.params.injection.maxInjectionTimeS = numOrKeep(inj.maxInjectionTimeS, base.params.injection.maxInjectionTimeS);
  base.params.injection.holdingDelayS = numOrKeep(inj.holdingDelayS, base.params.injection.holdingDelayS);
  if (Array.isArray(inj.holdingStages) && inj.holdingStages.length) {
    base.params.injection.holdingStages.forEach((st, i) => {
      const src = inj.holdingStages[i];
      if (!src) return;
      st.pressure = numOrKeep(src.pressure, st.pressure);
      st.speed = numOrKeep(src.speed, st.speed);
      st.time = numOrKeep(src.time, st.time);
    });
  }

  // Charging / Dosing
  const chg = data.charging || {};
  if (Array.isArray(chg.stages) && chg.stages.length) {
    base.params.charging.stages.forEach((st, i) => {
      const src = chg.stages[i];
      if (!src) return;
      st.pressure = numOrKeep(src.pressure, st.pressure);
      st.speed = numOrKeep(src.speed, st.speed);
      st.position = numOrKeep(src.position, st.position);
      st.backPressure = numOrKeep(src.backPressure, st.backPressure);
    });
  }
  base.params.charging.suckBackBeforeMm = numOrKeep(chg.suckBackBeforeMm, base.params.charging.suckBackBeforeMm);
  base.params.charging.suckBackBeforeSpeed = numOrKeep(chg.suckBackBeforeSpeed, base.params.charging.suckBackBeforeSpeed);
  base.params.charging.suckBackAfterMm = numOrKeep(chg.suckBackAfterMm, base.params.charging.suckBackAfterMm);
  base.params.charging.suckBackAfterSpeed = numOrKeep(chg.suckBackAfterSpeed, base.params.charging.suckBackAfterSpeed);
  base.params.charging.chargeDelayS = numOrKeep(chg.chargeDelayS, base.params.charging.chargeDelayS);
  base.params.charging.totalShotMm = numOrKeep(chg.totalShotMm, base.params.charging.totalShotMm);

  // Clamp
  const cl = data.clamp || {};
  base.params.clamp.clampingForceT = numOrKeep(cl.clampingForceT, base.params.clamp.clampingForceT);
  base.params.clamp.moldHeightMm = numOrKeep(cl.moldHeightMm, base.params.clamp.moldHeightMm);
  base.params.clamp.lowPressureBar = numOrKeep(cl.lowPressureBar, base.params.clamp.lowPressureBar);
  base.params.clamp.lowPressureTimeS = numOrKeep(cl.lowPressureTimeS, base.params.clamp.lowPressureTimeS);
  if (Array.isArray(cl.closeStages)) {
    base.params.clamp.closeStages.forEach((st, i) => {
      const src = cl.closeStages[i];
      if (!src) return;
      st.pressure = numOrKeep(src.pressure, st.pressure);
      st.speed = numOrKeep(src.speed, st.speed);
      st.position = numOrKeep(src.position, st.position);
    });
  }
  if (Array.isArray(cl.openStages)) {
    base.params.clamp.openStages.forEach((st, i) => {
      const src = cl.openStages[i];
      if (!src) return;
      st.pressure = numOrKeep(src.pressure, st.pressure);
      st.speed = numOrKeep(src.speed, st.speed);
      st.position = numOrKeep(src.position, st.position);
    });
  }

  // Ejector
  const ej = data.ejector || {};
  if (ej.mode) base.params.ejector.mode = String(ej.mode);
  base.params.ejector.pulses = numOrKeep(ej.pulses, base.params.ejector.pulses);
  base.params.ejector.delayS = numOrKeep(ej.delayS, base.params.ejector.delayS);
  base.params.ejector.fwdPressure = numOrKeep(ej.fwdPressure, base.params.ejector.fwdPressure);
  base.params.ejector.fwdSpeed = numOrKeep(ej.fwdSpeed, base.params.ejector.fwdSpeed);
  base.params.ejector.fwdPosMm = numOrKeep(ej.fwdPosMm, base.params.ejector.fwdPosMm);
  base.params.ejector.bwdPressure = numOrKeep(ej.bwdPressure, base.params.ejector.bwdPressure);
  base.params.ejector.bwdSpeed = numOrKeep(ej.bwdSpeed, base.params.ejector.bwdSpeed);
  base.params.ejector.bwdPosMm = numOrKeep(ej.bwdPosMm, base.params.ejector.bwdPosMm);

  // Timers
  const tm = data.timers || {};
  base.params.timers.injectionTimeS = numOrKeep(tm.injectionTimeS, base.params.timers.injectionTimeS);
  base.params.timers.holdingTimeS = numOrKeep(tm.holdingTimeS, base.params.timers.holdingTimeS);
  base.params.timers.coolingTimeS = numOrKeep(tm.coolingTimeS, base.params.timers.coolingTimeS);
  base.params.timers.chargingTimeS = numOrKeep(tm.chargingTimeS, base.params.timers.chargingTimeS);
  base.params.timers.openCloseTimeS = numOrKeep(tm.openCloseTimeS, base.params.timers.openCloseTimeS);

  // Notes with detected screens, uncertain items & extra machine-specific params
  const noteLines = [`[Importado via Vídeo CLP IA em ${new Date().toLocaleDateString('pt-BR')}]`];
  if (Array.isArray(data.detectedScreens) && data.detectedScreens.length) {
    noteLines.push(`Telas lidas: ${data.detectedScreens.join(', ')}`);
  }
  if (Array.isArray(data.uncertainFields) && data.uncertainFields.length) {
    noteLines.push(`Conferir: ${data.uncertainFields.join(' | ')}`);
  }
  if (Array.isArray(data.extraPanelParams) && data.extraPanelParams.length) {
    noteLines.push(`Parâmetros extras do painel: ${data.extraPanelParams.join(' | ')}`);
  }
  base.params.environment.notes = noteLines.join('\n');

  currentSheet = base;
  activeHmiTab = 'injecao';
  viState.extracted = null;
  closeVideoImportModal();
  switchView('editor');
  syncEditorFromCurrentSheet();
  showToast(`Ficha de ${base.machineId} (${base.pieceCode || 'Nova Peça'}) autopreenchida! Revise e clique em Salvar Ficha.`, 'success');
}

document.addEventListener('DOMContentLoaded', initApp);
window.addEventListener('resize', () => {
  if (activeView === 'editor') applyEditorPaneVisibility();
});
