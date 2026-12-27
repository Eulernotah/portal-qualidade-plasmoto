/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — cloud.js
   Sincronização unificada com os 4 backends oficiais já em produção:
   1) Apps Script Portal + Moldes (Estado_Maquinas, Laudos, RNC, OS, Movs)
   2) Apps Script Ficha Técnica (Fichas_Tecnicas, Fichas_OPs)
   3) Supabase Central da Qualidade (central_qualidade_cloud)
   4) Supabase + Google Forms Controle de Borras (borras_apontamentos)

   MODO TESTE SEGURO (padrão):
   - LÊ os dados ao vivo da nuvem (para visualizar a fábrica real no novo visual).
   - NÃO sobrescreve a nuvem enquanto config.cloudWriteEnabled === false!
   ========================================================================== */
window.Cloud = (function () {
  'use strict';
  const CFG = (window.PLASMOTO_DATA && window.PLASMOTO_DATA.cloud) || {};
  const QUEUE_KEY = 'plasmoto_sgq_v3_cloud_queue';

  const status = {
    portal: 'idle',    // idle | syncing | ok | offline
    fichas: 'idle',
    central: 'idle',
    borras: 'idle',
    portalMachinesCount: null, // null = ainda não lido | 0 = aba Estado_Maquinas vazia
    lastSyncAt: null,
    syncing: false
  };

  function canWrite() {
    return Boolean(Store.state && Store.state.config && Store.state.config.cloudWriteEnabled === true);
  }

  function updateUI() {
    const writeOn = canWrite();
    const anyOk = status.portal === 'ok' || status.fichas === 'ok' || status.central === 'ok' || status.borras === 'ok';
    const hora = status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';

    const topBtn = document.getElementById('btnTopCloud');
    const sideBtn = document.getElementById('btnSideCloud');
    const topDot = document.getElementById('topCloudDot');
    const topTxt = document.getElementById('topCloudText');
    const offBtn = document.getElementById('btnOfflineQueue');
    const offTxt = document.getElementById('offlineQueueText');
    const sideDot = document.getElementById('sideCloudDot');
    const sideTitle = document.getElementById('sideCloudTitle');
    const sideSub = document.getElementById('sideSavedAt');
    const footNote = document.getElementById('footerCloudNote');
    const qLen = getQueue().length;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (offBtn) {
      offBtn.classList.toggle('hidden', qLen === 0 && !isOffline);
      if (offTxt) offTxt.textContent = qLen > 0 ? (qLen + ' em cache') : 'Sem Wi-Fi';
    }
    if (topBtn) {
      topBtn.classList.toggle('mode-test', !writeOn);
      topBtn.classList.toggle('mode-live', writeOn);
      topBtn.setAttribute('aria-busy', status.syncing ? 'true' : 'false');
      topBtn.disabled = Boolean(status.syncing);
      topBtn.title = isOffline
        ? 'Sem conexão com a internet — alterações ficam salvas localmente até reconectar'
        : (writeOn
            ? (status.portal === 'ok' && status.portalMachinesCount === 0
                ? 'Nuvem Ativa, mas Estado_Maquinas está vazia na planilha — abra Sistema e clique em "Subir estado deste PC para a nuvem"'
                : (anyOk ? ('Nuvem Ativa — gravando na nuvem • última leitura às ' + hora + ' (clique para sincronizar)') : 'Nuvem Ativa — clique para sincronizar'))
            : 'Gravação SOMENTE LOCAL (envio para a nuvem desativado) — ative em Sistema para sincronizar com outros aparelhos');
    }
    if (sideBtn) {
      sideBtn.setAttribute('aria-busy', status.syncing ? 'true' : 'false');
      sideBtn.disabled = Boolean(status.syncing);
    }
    const dotCls = status.syncing
      ? 'pulse-dot info'
      : (writeOn ? (status.portal === 'ok' && status.portalMachinesCount === 0 ? 'pulse-dot warn' : 'pulse-dot') : 'pulse-dot warn');
    if (topDot) topDot.className = dotCls;
    if (sideDot) sideDot.className = dotCls;

    if (topTxt) {
      if (status.syncing) topTxt.textContent = 'Sincronizando…';
      else if (isOffline) topTxt.textContent = 'Offline (Local)';
      else if (writeOn && status.portal === 'ok' && status.portalMachinesCount === 0) topTxt.textContent = 'Nuvem vazia • ' + hora;
      else if (writeOn) topTxt.textContent = anyOk ? ('Nuvem Ativa • ' + hora) : 'Nuvem Ativa';
      else topTxt.textContent = anyOk ? ('Só Local • Lida ' + hora) : 'Só Local (Sem Envio)';
    }
    if (sideTitle) {
      sideTitle.textContent = writeOn
        ? (status.portal === 'ok' && status.portalMachinesCount === 0 ? 'Nuvem Ativa (Aba vazia)' : 'Nuvem Ativa (Gravando)')
        : 'Gravação Só Local (Nuvem OFF)';
    }
    if (sideSub) {
      sideSub.textContent = status.syncing
        ? 'Atualizando dados ao vivo…'
        : (anyOk ? ('Nuvem lida às ' + hora + (writeOn ? (status.portalMachinesCount === 0 ? ' • planilha vazia' : ' • gravando') : ' • NÃO envia alterações')) : 'Salvo apenas neste navegador às ' + U.nowHM());
    }
    if (footNote) {
      footNote.textContent = writeOn
        ? (status.portal === 'ok' && status.portalMachinesCount === 0
            ? 'SGQ 3.0 · Nuvem ativa, mas Estado_Maquinas está vazia — suba o estado deste PC em Sistema'
            : 'SGQ 3.0 Integrado · sincronização bidirecional ativa (Google Sheets + Supabase)')
        : 'SGQ 3.0 Integrado · ATENÇÃO: gravação na nuvem DESLIGADA (salva somente neste navegador)';
    }
  }

  /* ---------- Fila offline ---------- */
  function getQueue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; } }
  function saveQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify((q || []).slice(-120))); } catch (e) {} }

  async function postAppsScript(url, payload, fromQueue) {
    if (!canWrite() || !url) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!fromQueue) { const q = getQueue(); q.push({ url: url, payload: payload }); saveQueue(q); updateUI(); }
      return false;
    }
    try {
      await fetch(url, {
        method: 'POST', mode: 'no-cors', cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (e) {
      if (!fromQueue) { const q = getQueue(); q.push({ url: url, payload: payload }); saveQueue(q); updateUI(); }
      return false;
    }
  }

  async function flushQueue() {
    if (!canWrite()) return 0;
    const q = getQueue();
    if (!q.length) { updateUI(); return 0; }
    let sent = 0;
    const rem = [];
    for (let i = 0; i < q.length; i++) {
      const ok = await postAppsScript(q[i].url, q[i].payload, true);
      if (!ok) { rem.push.apply(rem, q.slice(i)); break; }
      sent++;
    }
    saveQueue(rem);
    updateUI();
    return sent;
  }

  /* ---------- 1) PORTAL & MOLDES (Apps Script summary) ---------- */
  function mergeById(localArr, remoteArr) {
    const map = new Map();
    (remoteArr || []).forEach(function (x) { if (x && x.id) map.set(String(x.id), x); });
    (localArr || []).forEach(function (x) { if (x && x.id && !map.has(String(x.id))) map.set(String(x.id), x); });
    return Array.from(map.values());
  }

  async function pullPortal() {
    if (!CFG.portalWebappUrl) return false;
    status.portal = 'syncing';
    try {
      const resp = await fetch(CFG.portalWebappUrl + '?action=summary&_t=' + Date.now(), { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      if (!data || data.ok !== true) throw new Error('Invalid summary');
      const s = Store.state;
      status.portalMachinesCount = Array.isArray(data.estadoMaquinas) ? data.estadoMaquinas.length : 0;

      if (Array.isArray(data.estadoMaquinas) && data.estadoMaquinas.length) {
        data.estadoMaquinas.forEach(function (rec) {
          const mid = String(rec.id || '').trim().toUpperCase();
          const m = s.machines.find(function (x) { return x.id === mid; });
          if (!m) return;
          if (rec.workflowStage === 'AGUARDANDO_SETUP') {
            m.op = ''; m.peca = ''; m.descricao = ''; m.mp = ''; m.meta = 0; m.prodEstimadaDia = 0;
            m.pesoG = 0; m.molde = ''; m.prod = 0; m.refugo = 0;
          } else {
            if (rec.op !== undefined) m.op = String(rec.op || '');
            if (rec.peca !== undefined) m.peca = String(rec.peca || '');
            if (rec.descricao !== undefined) m.descricao = String(rec.descricao || '');
            if (rec.meta !== undefined && !isNaN(Number(rec.meta))) m.meta = Number(rec.meta);
            if (rec.prodEstimadaDia !== undefined && !isNaN(Number(rec.prodEstimadaDia))) m.prodEstimadaDia = Number(rec.prodEstimadaDia);
            if (rec.molde !== undefined) m.molde = String(rec.molde || '').replace(/^M-/, '');
          }
          if (rec.prod !== undefined && !isNaN(Number(rec.prod))) m.prod = Number(rec.prod);
          if (rec.refugo !== undefined && !isNaN(Number(rec.refugo))) m.refugo = Number(rec.refugo);
          if (rec.mp) m.mp = String(rec.mp);
          if (rec.pesoG && Number(rec.pesoG) > 0) m.pesoG = Number(rec.pesoG);
          if (rec.beneficiamento) m.beneficiamento = String(rec.beneficiamento);
          if (rec.status) m.status = String(rec.status);
          if (rec.workflowStage) m.workflowStage = String(rec.workflowStage);
          if (rec.lastOperator !== undefined) m.lastOperator = String(rec.lastOperator || '');
          if (rec.moinho) m.moinho = String(rec.moinho);
          if (Array.isArray(rec.paradasTurno)) m.paradasTurno = rec.paradasTurno;
          if (Array.isArray(rec.opHistory) && rec.opHistory.length) m.opHistory = rec.opHistory;
          if (rec.lastUpdate) m.lastUpdate = String(rec.lastUpdate);
          if (rec.popVideoChoice) m.popVideoChoice = String(rec.popVideoChoice);
          if (rec.popDisplayMode) m.popDisplayMode = String(rec.popDisplayMode);
          if (rec.setupFimAt !== undefined) m.setupFimAt = String(rec.setupFimAt || '');
          if (rec.regulagemInicioAt !== undefined) m.regulagemInicioAt = String(rec.regulagemInicioAt || '');
          if (rec.esperaRegMin !== undefined && !isNaN(Number(rec.esperaRegMin))) m.esperaRegMin = Number(rec.esperaRegMin);
        });
      }
      if (data.moinhos && typeof data.moinhos === 'object') {
        Object.keys(data.moinhos).forEach(function (mid) {
          const m = s.machines.find(function (x) { return x.id === mid; });
          if (m && data.moinhos[mid]) m.moinho = data.moinhos[mid];
        });
      }
      if (Array.isArray(data.laudos) && data.laudos.length) {
        const norm = data.laudos.map(function (l) {
          return Object.assign({}, l, {
            machineId: l.machineId || l.maquinaId || '',
            produzido: l.produzido !== undefined ? l.produzido : (l.prod || 0),
            taxaRefugo: l.taxaRefugo !== undefined ? l.taxaRefugo : (l.refugoPct || 0),
            inspetor: l.inspetor || l.responsavel || 'Qualidade / SGQ'
          });
        });
        s.laudos = mergeById(s.laudos, norm);
      }
      if (Array.isArray(data.rncs) && data.rncs.length) {
        s.rncs = mergeById(s.rncs, data.rncs);
      }
      if (Array.isArray(data.moldesOs) && data.moldesOs.length) {
        const normOs = data.moldesOs.map(function (o) {
          return Object.assign({
            id: o.id, molde: String(o.molde || ''), tipo: o.tipo || 'Corretiva',
            descricao: o.descricao || o.desc || '', oficina: o.oficina || o.terceiro || 'Ferramentaria interna',
            responsavel: o.responsavel || 'Ferramentaria', abertura: o.abertura || (o.dataHora ? String(o.dataHora).slice(0, 10) : U.todayISO()),
            prazo: o.prazo || '', status: o.status || 'Aberta', custo: Number(o.custo || 0), lockMold: Boolean(o.lockMold)
          }, o);
        });
        s.moldOs = mergeById(s.moldOs, normOs);
      }
      if (Array.isArray(data.moldesMovs) && data.moldesMovs.length) {
        const normMov = data.moldesMovs.map(function (mv, i) {
          return {
            id: mv.id || ('MOV-CLD-' + (i + 1)),
            molde: String(mv.molde || ''),
            tipo: mv.tipo || 'Movimentação',
            origem: mv.de || mv.origem || '—',
            destino: mv.para || mv.destino || '—',
            machineId: /^M\d{2}$/i.test(String(mv.para || '')) ? String(mv.para).toUpperCase() : (mv.machineId || ''),
            op: mv.op || '',
            responsavel: mv.responsavel || 'Ferramentaria',
            data: mv.dataHora || mv.data || '',
            obs: mv.obs || ''
          };
        });
        const existing = new Set(s.moldMovements.map(function (x) { return x.data + '|' + x.molde + '|' + x.destino; }));
        normMov.forEach(function (x) {
          const k = x.data + '|' + x.molde + '|' + x.destino;
          if (!existing.has(k)) { s.moldMovements.push(x); existing.add(k); }
        });
      }
      if (data.lastBackup) s.lastBackupInfo = data.lastBackup;
      if (data.aiConfig && typeof data.aiConfig === 'object' && s.config) {
        s.config.aiAnalyst = Object.assign({
          enabled: true, mode: 'quality_only', aiEnabled: true, telegramCritico: true, maxToasts: 3
        }, s.config.aiAnalyst || {}, {
          mode: data.aiConfig.mode === 'all_roles' ? 'all_roles' : 'quality_only',
          aiEnabled: data.aiConfig.aiEnabled !== false,
          telegramCritico: data.aiConfig.telegramCritico !== false
        });
      }
      if (Array.isArray(data.aiInsights) && data.aiInsights.length) {
        if (!Array.isArray(s.aiInsights)) s.aiInsights = [];
        const sigSet = new Set(s.aiInsights.map(function (x) { return (x.data || '') + '|' + (x.hora || '') + '|' + (x.maquina || '') + '|' + (x.titulo || ''); }));
        data.aiInsights.forEach(function (rem) {
          const sig = (rem.data || '') + '|' + (rem.hora || '') + '|' + (rem.maquina || '') + '|' + (rem.titulo || '');
          if (!sigSet.has(sig)) {
            s.aiInsights.push(Object.assign({ lido: true, feito: false }, rem));
            sigSet.add(sig);
          }
        });
        s.aiInsights.sort(function (a, b) { return (Number(b.ts) || 0) - (Number(a.ts) || 0); });
        if (s.aiInsights.length > 120) s.aiInsights.length = 120;
      }
      Store.syncMoldMountsFromMachines();
      status.portal = 'ok';
      return true;
    } catch (e) {
      // Fallback automático via Google Sheets gviz/tq (igual ao SGQ 2.0)
      if (CFG.sheetId) {
        try {
          const gUrl = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CFG.sheetId) + '/gviz/tq?tqx=out:json&sheet=Estado_Maquinas&_t=' + Date.now();
          const gResp = await fetch(gUrl, { cache: 'no-store' });
          if (gResp.ok) {
            const txt = await gResp.text();
            const start = txt.indexOf('{'), end = txt.lastIndexOf('}');
            if (start >= 0 && end > start) {
              const gJson = JSON.parse(txt.slice(start, end + 1));
              const cols = ((gJson.table && gJson.table.cols) || []).map(function (c) { return String(c.label || '').trim().toLowerCase(); });
              const rows = (gJson.table && gJson.table.rows) || [];
              let applied = 0;
              rows.forEach(function (r) {
                const vals = (r.c || []).map(function (cell) { return cell && cell.v !== null && cell.v !== undefined ? cell.v : ''; });
                const get = function (names) {
                  for (let i = 0; i < names.length; i++) {
                    const idx = cols.indexOf(names[i]);
                    if (idx >= 0 && vals[idx] !== '') return vals[idx];
                  }
                  return undefined;
                };
                const mid = String(get(['id', 'maquina', 'maquinaid', 'máquina']) || '').trim().toUpperCase();
                const m = Store.state.machines.find(function (x) { return x.id === mid; });
                if (!m) return;
                const op = get(['op', 'ordem']); if (op !== undefined) m.op = String(op);
                const peca = get(['peca', 'peça', 'codigo']); if (peca !== undefined) m.peca = String(peca);
                const meta = get(['meta']); if (meta !== undefined && isFinite(Number(meta))) m.meta = Number(meta);
                const prod = get(['prod', 'produzido']); if (prod !== undefined && isFinite(Number(prod))) m.prod = Number(prod);
                const ref = get(['refugo']); if (ref !== undefined && isFinite(Number(ref))) m.refugo = Number(ref);
                const st = get(['status']); if (st !== undefined) m.status = String(st);
                const wg = get(['workflowstage', 'etapa']); if (wg !== undefined) m.workflowStage = String(wg);
                const molde = get(['molde']); if (molde !== undefined) m.molde = String(molde).replace(/^M-/, '');
                applied++;
              });
              if (applied > 0) {
                Store.syncMoldMountsFromMachines();
                status.portal = 'ok';
                return true;
              }
            }
          }
        } catch (eGviz) {}
      }
      status.portal = 'offline';
      return false;
    }
  }

  /* ---------- 2) FICHAS TÉCNICAS (Apps Script fichasList) ---------- */
  async function pullFichas() {
    if (!CFG.fichaWebappUrl) return false;
    status.fichas = 'syncing';
    try {
      const resp = await fetch(CFG.fichaWebappUrl + '?action=fichasList&_t=' + Date.now(), { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      if (!data || data.ok !== true) throw new Error('Invalid fichasList');
      const s = Store.state;
      if (Array.isArray(data.sheets) && data.sheets.length) s.sheets = mergeById(s.sheets, data.sheets);
      if (Array.isArray(data.runs) && data.runs.length) s.runs = mergeById(s.runs, data.runs);
      status.fichas = 'ok';
      return true;
    } catch (e) {
      status.fichas = 'offline';
      return false;
    }
  }

  /* ---------- 3) CENTRAL DA QUALIDADE (Supabase) ---------- */
  async function pullCentral() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return false;
    status.central = 'syncing';
    try {
      const url = CFG.supabaseUrl + '/rest/v1/central_qualidade_cloud?workspace_key=eq.' + encodeURIComponent(CFG.centralWorkspaceKey || 'plasmoto_principal') + '&select=payload,updated_at';
      const resp = await fetch(url, {
        headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey },
        cache: 'no-store'
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const rows = await resp.json();
      const remote = rows && rows[0] && rows[0].payload;
      if (remote && typeof remote === 'object') {
        const q = Store.state.quality;
        if (Array.isArray(remote.oeeHistory) && remote.oeeHistory.length) q.oeeHistory = remote.oeeHistory;
        if (remote.ishikawa) q.ishikawa = remote.ishikawa;
        if (Array.isArray(remote.ishikawaSaved)) q.ishikawaSaved = remote.ishikawaSaved;
        if (remote.pareto) q.pareto = remote.pareto;
        if (remote.fiveWhys) q.fiveWhys = remote.fiveWhys;
        if (Array.isArray(remote.actions5w2h)) q.actions5w2h = remote.actions5w2h;
        if (Array.isArray(remote.passagensTurno)) q.passagensTurno = remote.passagensTurno;
        if (remote.cep) q.cep = remote.cep;
        if (Array.isArray(remote.tally)) q.tally = remote.tally;
        if (Array.isArray(remote.fmea)) q.fmea = remote.fmea;
        if (Array.isArray(remote.gut)) q.gut = remote.gut;
      }
      status.central = 'ok';
      return true;
    } catch (e) {
      status.central = 'offline';
      return false;
    }
  }

  /* ---------- 4) BORRAS — NOVO CICLO (Supabase) ---------- */
  async function pullBorras() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return false;
    status.borras = 'syncing';
    try {
      const url = CFG.supabaseUrl + '/rest/v1/borras_apontamentos?select=*&order=data_pesagem.desc,id.desc&limit=500';
      const resp = await fetch(url, {
        headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey },
        cache: 'no-store'
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const rows = await resp.json();
      if (Array.isArray(rows)) Store.state.borrasCloud = rows;
      status.borras = 'ok';
      return true;
    } catch (e) {
      status.borras = 'offline';
      return false;
    }
  }

  /* ---------- Sincronização Geral ---------- */
  async function syncAll(silent) {
    if (status.syncing) return;
    status.syncing = true;
    updateUI();
    await flushQueue();
    const res = await Promise.all([pullPortal(), pullFichas(), pullCentral(), pullBorras()]);
    status.syncing = false;
    const okCount = res.filter(Boolean).length;
    if (okCount > 0) status.lastSyncAt = Date.now();
    Store.commit();
    updateUI();
    if (!silent) {
      if (okCount > 0) U.toast('Nuvem sincronizada (' + okCount + '/4 fontes conectadas: Sheets + Supabase).', 'ok');
      else U.toast('Sem conexão com a nuvem no momento — operando com dados locais.', 'warn');
    }
  }

  /* ---------- Push Helpers (respeitam Modo Teste Seguro!) ---------- */
  function pushMachine(m) {
    if (!m || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.portalWebappUrl, {
      action: 'syncEstadoMaquina',
      id: m.id, op: m.op, peca: m.peca, descricao: m.descricao || '',
      meta: m.meta || 0, prod: m.prod || 0, refugo: m.refugo || 0,
      mp: m.mp || '', pesoG: m.pesoG || 0, beneficiamento: m.beneficiamento || 'Produto Final',
      popVideoChoice: m.popVideoChoice || 'auto', popDisplayMode: m.popDisplayMode || 'both',
      status: m.status || 'Conforme', workflowStage: m.workflowStage || 'LIBERADA',
      bloqueadaSgq: Boolean(m.bloqueadaSgq), motivoBloqueio: m.motivoBloqueio || '',
      lastOperator: m.lastOperator || '', moinho: m.moinho || '',
      paradasTurno: m.paradasTurno || [], opHistory: (m.opHistory || []).slice(0, 50),
      molde: m.molde || '', prodEstimadaDia: Number(m.prodEstimadaDia || 0),
      setupFimAt: m.setupFimAt || '',
      regulagemInicioAt: m.regulagemInicioAt || '',
      esperaRegMin: Number(m.esperaRegMin || 0)
    });
  }
  function pushLaudo(l) {
    if (!l || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.portalWebappUrl, {
      action: 'saveLaudo',
      laudo: Object.assign({}, l, { maquinaId: l.machineId, prod: l.produzido, refugoPct: l.taxaRefugo, responsavel: l.inspetor })
    });
  }
  function pushRnc(r) {
    if (!r || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.portalWebappUrl, { action: 'saveRnc', rnc: r });
  }
  function pushMoldesOs() {
    if (!canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.portalWebappUrl, { action: 'syncMoldesOs', osList: Store.state.moldOs || [] });
  }
  function pushAiConfig(aiCfg) {
    if (!aiCfg || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.portalWebappUrl, {
      action: 'saveAiConfig',
      config: {
        mode: aiCfg.mode === 'all_roles' ? 'all_roles' : 'quality_only',
        aiEnabled: Boolean(aiCfg.aiEnabled),
        telegramCritico: Boolean(aiCfg.telegramCritico)
      }
    });
  }
  function pushMoldesMovs() {
    if (!canWrite()) return Promise.resolve(false);
    const movs = (Store.state.moldMovements || []).slice(0, 50).map(function (mv) {
      return { dataHora: mv.data, molde: mv.molde, tipo: mv.tipo, de: mv.origem, para: mv.destino, responsavel: mv.responsavel, obs: mv.obs };
    });
    return postAppsScript(CFG.portalWebappUrl, { action: 'syncMoldesMovs', movs: movs });
  }
  function pushFicha(sheet) {
    if (!sheet || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.fichaWebappUrl, { action: 'saveFichaTecnica', sheet: sheet });
  }
  function deleteFicha(id) {
    if (!id || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.fichaWebappUrl, { action: 'deleteFichaTecnica', id: id });
  }
  function pushFichaRun(run) {
    if (!run || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.fichaWebappUrl, { action: 'saveFichaOp', run: run });
  }
  function deleteFichaRun(id) {
    if (!id || !canWrite()) return Promise.resolve(false);
    return postAppsScript(CFG.fichaWebappUrl, { action: 'deleteFichaOp', id: id });
  }

  let centralTimer = null;
  function pushCentral() {
    if (!canWrite() || !CFG.supabaseUrl || !CFG.supabaseKey) return;
    clearTimeout(centralTimer);
    centralTimer = setTimeout(function () {
      const url = CFG.supabaseUrl + '/rest/v1/central_qualidade_cloud?workspace_key=eq.' + encodeURIComponent(CFG.centralWorkspaceKey || 'plasmoto_principal');
      fetch(url, {
        method: 'PATCH',
        headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ payload: Store.state.quality, updated_at: new Date().toISOString(), updated_by: 'Plasmoto SGQ 3.0' })
      }).catch(function () {});
    }, 700);
  }

  async function pushBorra(entry) {
    if (!canWrite()) return { cloud: false, testOnly: true };
    let okSupa = false;
    try {
      const resp = await fetch(CFG.supabaseUrl + '/rest/v1/borras_apontamentos', {
        method: 'POST',
        headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          data_pesagem: entry.dateISO, polimero: entry.polimeroFull, cor: entry.cor,
          peso_kg: entry.kg, tipo: entry.tipo || 'Borra', ciclo_nome: 'Novo Ciclo', status: 'ABERTO'
        })
      });
      if (resp.ok) {
        const ins = await resp.json();
        if (ins && ins[0]) Store.state.borrasCloud.unshift(ins[0]);
        okSupa = true;
      }
    } catch (e) {}
    try {
      if (CFG.borrasFormAction) {
        const p = entry.dateISO.split('-');
        const params = new URLSearchParams();
        params.append('entry.1214537869_year', p[0]);
        params.append('entry.1214537869_month', String(parseInt(p[1], 10)));
        params.append('entry.1214537869_day', String(parseInt(p[2], 10)));
        params.append('entry.1843260866', entry.polimeroFull);
        params.append('entry.1363190399', entry.cor);
        params.append('entry.1951107385', String(entry.kg).replace('.', ','));
        params.append('entry.1776167157', entry.tipo || 'Borra');
        await fetch(CFG.borrasFormAction, { method: 'POST', mode: 'no-cors', body: params });
      }
    } catch (e) {}
    return { cloud: okSupa, testOnly: false };
  }

  async function closeBorrasCiclo() {
    const tag = 'Ciclo fechado ' + U.isoBR(U.todayISO());
    const nowIso = new Date().toISOString();
    Store.state.borrasCloud.forEach(function (r) {
      if (r.status === 'ABERTO') { r.status = 'FECHADO'; r.ciclo_nome = tag; r.fechado_em = nowIso; }
    });
    Store.state.borras.forEach(function (b) { b.retirado = true; });
    if (canWrite() && CFG.supabaseUrl) {
      try {
        await fetch(CFG.supabaseUrl + '/rest/v1/borras_apontamentos?status=eq.ABERTO', {
          method: 'PATCH',
          headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'FECHADO', ciclo_nome: tag, fechado_em: nowIso })
        });
      } catch (e) {}
    }
    Store.commit();
  }

  async function deleteBorraCloud(rowId) {
    Store.state.borrasCloud = Store.state.borrasCloud.filter(function (r) { return String(r.id) !== String(rowId); });
    if (canWrite() && CFG.supabaseUrl) {
      try {
        await fetch(CFG.supabaseUrl + '/rest/v1/borras_apontamentos?id=eq.' + encodeURIComponent(rowId), {
          method: 'DELETE',
          headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey }
        });
      } catch (e) {}
    }
    Store.commit();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', function () {
      updateUI();
      flushQueue().then(function (sent) {
        if (sent > 0) U.toast(sent + ' envio(s) pendente(s) sincronizado(s) com a nuvem!', 'ok');
      });
    });
    window.addEventListener('offline', function () {
      updateUI();
      U.toast('Sem conexão Wi-Fi — seus apontamentos serão salvos em cache e enviados ao reconectar.', 'warn');
    });
  }

  async function pushAllLocalState(onProgress) {
    if (!canWrite()) return { ok: false, reason: 'write_disabled', sent: 0, total: 0, cloudCount: status.portalMachinesCount };
    const s = Store.state;
    const machines = Array.isArray(s.machines) ? s.machines : [];
    const laudos = Array.isArray(s.laudos) ? s.laudos.slice(0, 80) : [];
    const rncs = Array.isArray(s.rncs) ? s.rncs.slice(0, 80) : [];
    const hasOs = Array.isArray(s.moldOs) && s.moldOs.length > 0;
    const hasMovs = Array.isArray(s.moldMovements) && s.moldMovements.length > 0;
    const total = machines.length + laudos.length + rncs.length + (hasOs ? 1 : 0) + (hasMovs ? 1 : 0);
    let sent = 0;
    let done = 0;
    const report = function (label) {
      if (typeof onProgress === 'function') onProgress({ done: done, total: total, sent: sent, label: label });
    };
    const pause = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };

    status.syncing = true;
    updateUI();
    try {
      for (let i = 0; i < machines.length; i++) {
        const m = machines[i];
        report('Enviando máquina ' + m.id + ' (' + (i + 1) + '/' + machines.length + ')…');
        if (await pushMachine(m)) sent++;
        done++;
        await pause(180);
      }
      for (let i = 0; i < laudos.length; i++) {
        report('Enviando laudo ' + (i + 1) + '/' + laudos.length + '…');
        if (await pushLaudo(laudos[i])) sent++;
        done++;
        await pause(120);
      }
      for (let i = 0; i < rncs.length; i++) {
        report('Enviando RNC ' + (i + 1) + '/' + rncs.length + '…');
        if (await pushRnc(rncs[i])) sent++;
        done++;
        await pause(120);
      }
      if (hasOs) {
        report('Enviando OS de moldes…');
        if (await pushMoldesOs()) sent++;
        done++;
        await pause(150);
      }
      if (hasMovs) {
        report('Enviando movimentações de moldes…');
        if (await pushMoldesMovs()) sent++;
        done++;
        await pause(150);
      }
      report('Confirmando leitura na nuvem…');
      await pause(800);
      await pullPortal();
      status.lastSyncAt = Date.now();
      return {
        ok: true,
        sent: sent,
        total: total,
        machines: machines.length,
        laudos: laudos.length,
        rncs: rncs.length,
        cloudCount: status.portalMachinesCount
      };
    } finally {
      status.syncing = false;
      Store.commit();
      updateUI();
    }
  }

  return {
    status: status, canWrite: canWrite, updateUI: updateUI, flushQueue: flushQueue,
    queueCount: function () { return getQueue().length; },
    syncAll: syncAll, pullPortal: pullPortal, pullFichas: pullFichas, pullCentral: pullCentral, pullBorras: pullBorras,
    pushAllLocalState: pushAllLocalState,
    pushMachine: pushMachine, pushLaudo: pushLaudo, pushRnc: pushRnc,
    pushMoldesOs: pushMoldesOs, pushMoldesMovs: pushMoldesMovs, pushAiConfig: pushAiConfig,
    pushFicha: pushFicha, deleteFicha: deleteFicha, pushFichaRun: pushFichaRun, deleteFichaRun: deleteFichaRun,
    pushCentral: pushCentral, pushBorra: pushBorra, closeBorrasCiclo: closeBorrasCiclo, deleteBorraCloud: deleteBorraCloud
  };
})();
