/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-ficha.js
   Fichas Técnicas Padrão Ouro:
   - Espelho HMI KEBA (Haitian / Yizumi A5) e Chen Hsong Ai-01
   - Gráfico de Perfil de Injeção (Pressão × Velocidade)
   - Criar / Editar todos os parâmetros + Histórico De → Para
   - Importação de Setup por Vídeo/Fotos do Painel CLP com IA
     (suporte Vertex AI Express AQ. + Google AI Studio AIza + Modo Sem Chave JSON
      + descarte automático de vídeo/frames da memória)
   - Diário de OP / Rodadas + Análise de Variação + Impressão A4 + Cloud Sync
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;
  const GEMINI_KEY_STORAGE = 'plasmoto_ftd_gemini_key_v1';
  const V = { id: 'ficha', label: 'Fichas Técnicas', crumb: 'Processo', title: 'Fichas Técnicas', icon: 'book' };

  function sheetById(id) { return Store.state.sheets.find(function (s) { return s.id === id; }); }
  function sheetRuns(id) { return Store.state.runs.filter(function (r) { return r.sheetId === id; }); }
  function f(v, d) { const n = Number(v); return isFinite(n) ? U.fmt(n, d === undefined ? 1 : d) : '—'; }
  function esc(v) { return U.esc(v === undefined || v === null || v === '' ? '—' : v); }
  function getMachineMeta(mid) {
    return (D.fichaMachines || []).find(function (x) { return x.id === mid; }) || Store.machine(mid) || { id: mid, family: 'haitian', barrelZones: 4, model: mid, tonnage: 160, controllerHint: 'KEBA KePlast' };
  }
  function getProfile(family) { return (D.controllers || {})[family] || (D.controllers || {}).haitian || {}; }

  function createEmptySheet(mid) {
    const fm = getMachineMeta(mid);
    const live = Store.machine(mid) || {};
    const prof = getProfile(fm.family);
    const zCount = fm.barrelZones || 4;
    const zones = []; for (let i = 0; i < zCount; i++) zones.push(230 - i * 5);
    const injStages = []; for (let i = 1; i <= (prof.injectionStages || 5); i++) injStages.push({ stage: i, pressure: 100, speed: 45, position: Math.max(10, 90 - i * 15) });
    const holdStages = []; for (let i = 1; i <= (prof.holdingStages || 3); i++) holdStages.push({ stage: i, pressure: 75 - (i - 1) * 15, speed: 20, time: 3.0 });
    const chgStages = []; for (let i = 1; i <= (prof.chargingStages || 3); i++) chgStages.push({ stage: i, pressure: 85, speed: 50, position: i * 30, backPressure: 8 });
    const codePeca = (live.peca || 'NOVA').toUpperCase();
    return {
      id: 'FT-' + fm.id + '-' + codePeca + '-' + Date.now().toString(36).slice(-3).toUpperCase(),
      code: 'FT-' + fm.id + '-' + String(Store.state.sheets.length + 1).padStart(3, '0'),
      machineId: fm.id, family: fm.family || 'haitian', controllerVariant: fm.controllerHint || prof.controllerLabel || 'KEBA KePlast',
      status: 'Em Teste', revision: 'Rev. 01', updatedAt: U.todayISO(),
      author: Store.session ? Store.session.label : 'Regulagem / Qualidade',
      pieceCode: live.peca || '', pieceName: live.descricao || '', moldCode: live.molde || '',
      cavities: 1, partWeightG: Number(live.pesoG || 100), runnerWeightG: 12,
      materialCode: live.mp || '', regrindPct: 0, dryingTempC: 85, dryingHours: 3,
      targetCycleSec: 32.0, targetSetupMin: 30, changeHistory: [],
      params: {
        clamp: {
          clampingForceT: Math.round((fm.tonnage || 160) * 0.85), moldHeightMm: 310,
          lowPressurePosStart: 40, lowPressurePosEnd: 1.5, lowPressureBar: 20, lowPressureTimeS: 3.5,
          closeStages: [{ label: 'Fech. Rápido', pressure: 75, speed: 65, position: 170 }, { label: 'Desaceleração', pressure: 50, speed: 30, position: 40 }, { label: 'Baixa Pressão', pressure: 20, speed: 15, position: 1.5 }, { label: 'Trava Alta P.', pressure: 130, speed: 28, position: 0 }],
          openStages: [{ label: 'Descolamento', pressure: 65, speed: 18, position: 12 }, { label: 'Abert. Rápida', pressure: 75, speed: 70, position: 210 }, { label: 'Frenagem', pressure: 45, speed: 24, position: 265 }, { label: 'Parada Final', pressure: 30, speed: 12, position: 285 }]
        },
        injection: { stages: injStages, vpSwitchMode: 'Posição (mm)', vpSwitchValue: 12, cushionTargetMm: 5.0, maxInjectionTimeS: 4.0, holdingDelayS: 0, holdingStages: holdStages },
        charging: { stages: chgStages, suckBackBeforeMm: 2.0, suckBackBeforeSpeed: 20, suckBackAfterMm: 5.0, suckBackAfterSpeed: 24, chargeDelayS: 0.4, totalShotMm: 95 },
        ejector: { mode: 'Pulso / Repetição', pulses: 2, delayS: 0.2, fwdPressure: 50, fwdSpeed: 35, fwdPosMm: 40, bwdPressure: 48, bwdSpeed: 40, bwdPosMm: 0, corePullActive: 'Não utiliza', nozzleRetractMode: 'Após dosagem' },
        temperatures: { nozzle: 235, zones: zones, throat: 45, toleranceC: 5, moldFixedC: 60, moldMovingC: 60, hotRunnerC: 0, oilTempC: 42, standbyDropC: 45 },
        timers: { injectionTimeS: 2.4, holdingTimeS: 7.5, coolingTimeS: 17.0, chargingTimeS: 7.0, openCloseTimeS: 4.5 },
        environment: { waterSource: 'Termorregulador / Chiller', ambientTempC: 25, notes: '' }
      }
    };
  }

  /* ---------- Blocos HMI ---------- */
  function hf(label, value, unit, cls) {
    return '<div class="hmi-field ' + (cls || '') + '"><span>' + U.esc(label) + '</span><strong>' + value + (unit ? '<em>' + U.esc(unit) + '</em>' : '') + '</strong></div>';
  }
  function screen(title, chip, body, spanAll) {
    return '<div class="hmi-screen' + (spanAll ? ' span-all' : '') + '"><div class="hmi-screen-title"><span>' + U.esc(title) + '</span><span class="chip-x">' + U.esc(chip) + '</span></div>' + body + '</div>';
  }
  function buildHMI(sheet) {
    const p = sheet.params || {}, ctrl = getProfile(sheet.family);
    const L = ctrl.screenLabels || {};
    const U1 = ctrl.pressureUnit || 'bar', US = ctrl.speedUnit || 'mm/s', UP = ctrl.positionUnit || 'mm';
    const cl = p.clamp || {}, inj = p.injection || {}, ch = p.charging || {}, ej = p.ejector || {}, tp = p.temperatures || {}, tm = p.timers || {}, en = p.environment || {};
    const shellClass = ctrl.shellClass || ('hmi-' + (sheet.family || 'haitian'));

    const scrClamp = screen(L.molde || 'Molde • Fechamento e Abertura', 'Tela 01', '<div class="hmi-fields">' +
      hf('Força fechamento', f(cl.clampingForceT, 0), 'T') + hf('Altura molde', f(cl.moldHeightMm, 0), UP) +
      hf('Baixa P. início', f(cl.lowPressurePosStart, 1), UP) + hf('Baixa P. fim', f(cl.lowPressurePosEnd, 1), UP) +
      hf('Baixa pressão', f(cl.lowPressureBar, 0), U1) + hf('Tempo baixa P.', f(cl.lowPressureTimeS, 1), 's') +
      '</div><div class="hmi-table-wrap" style="padding-top:0"><table><thead><tr><th>Fechamento</th><th>P (' + U1 + ')</th><th>V (' + US + ')</th><th>Pos (' + UP + ')</th></tr></thead><tbody>' +
      (cl.closeStages || []).map(function (s) { return '<tr><td>' + U.esc(s.label) + '</td><td>' + f(s.pressure, 0) + '</td><td>' + f(s.speed, 0) + '</td><td>' + f(s.position, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="hmi-table-wrap" style="padding-top:0"><table><thead><tr><th>Abertura</th><th>P (' + U1 + ')</th><th>V (' + US + ')</th><th>Pos (' + UP + ')</th></tr></thead><tbody>' +
      (cl.openStages || []).map(function (s) { return '<tr><td>' + U.esc(s.label) + '</td><td>' + f(s.pressure, 0) + '</td><td>' + f(s.speed, 0) + '</td><td>' + f(s.position, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>');

    const scrInj = screen(L.injecao || 'Injeção • Perfil e Recalque', 'Tela 02', '<div class="hmi-fields">' +
      hf('Comutação', esc(inj.vpSwitchMode), '') + hf('V/P', f(inj.vpSwitchValue, 1), UP) +
      hf('Colchão alvo', f(inj.cushionTargetMm, 1), UP, 'cool') + hf('Tempo máx. inj.', f(inj.maxInjectionTimeS, 1), 's') + hf('Atraso recalque', f(inj.holdingDelayS, 1), 's') +
      '</div><div class="hmi-table-wrap" style="padding-top:0"><table><thead><tr><th>Injeção</th><th>P (' + U1 + ')</th><th>V (' + US + ')</th><th>Pos (' + UP + ')</th></tr></thead><tbody>' +
      (inj.stages || []).map(function (s) { return '<tr><td>Estágio ' + U.esc(s.stage) + '</td><td>' + f(s.pressure, 0) + '</td><td>' + f(s.speed, 0) + '</td><td>' + f(s.position, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="hmi-table-wrap" style="padding-top:0"><table><thead><tr><th>Recalque</th><th>P (' + U1 + ')</th><th>V (' + US + ')</th><th>Tempo (s)</th></tr></thead><tbody>' +
      (inj.holdingStages || []).map(function (s) { return '<tr><td>Estágio ' + U.esc(s.stage) + '</td><td>' + f(s.pressure, 0) + '</td><td>' + f(s.speed, 0) + '</td><td>' + f(s.time, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>');

    const scrCh = screen(L.dosagem || 'Dosagem • Carga e Descompressão', 'Tela 03', '<div class="hmi-fields">' +
      hf('Descomp. antes', f(ch.suckBackBeforeMm, 1), UP) + hf('Vel. antes', f(ch.suckBackBeforeSpeed, 0), US) +
      hf('Descomp. após', f(ch.suckBackAfterMm, 1), UP, 'cool') + hf('Vel. após', f(ch.suckBackAfterSpeed, 0), US) +
      hf('Atraso dosagem', f(ch.chargeDelayS, 1), 's') + hf('Curso total', f(ch.totalShotMm, 1), UP) +
      '</div><div class="hmi-table-wrap" style="padding-top:0"><table><thead><tr><th>Dosagem</th><th>P (' + U1 + ')</th><th>V (' + US + ')</th><th>Pos (' + UP + ')</th><th>Contra-P</th></tr></thead><tbody>' +
      (ch.stages || []).map(function (s) { return '<tr><td>Estágio ' + U.esc(s.stage) + '</td><td>' + f(s.pressure, 0) + '</td><td>' + f(s.speed, 0) + '</td><td>' + f(s.position, 1) + '</td><td>' + f(s.backPressure, 0) + '</td></tr>'; }).join('') + '</tbody></table></div>');

    const scrEj = screen(L.extrator || 'Extrator • Pinos, Machos e Bico', 'Tela 04', '<div class="hmi-fields">' +
      hf('Modo extrator', esc(ej.mode), '') + hf('Pulsos', f(ej.pulses, 0), 'x') + hf('Atraso', f(ej.delayS, 1), 's') +
      hf('Avanço P / V / Pos', f(ej.fwdPressure, 0) + ' / ' + f(ej.fwdSpeed, 0) + ' / ' + f(ej.fwdPosMm, 0), '') +
      hf('Retorno P / V / Pos', f(ej.bwdPressure, 0) + ' / ' + f(ej.bwdSpeed, 0) + ' / ' + f(ej.bwdPosMm, 0), '') +
      hf('Machos', esc(ej.corePullActive), '') + hf('Bico', esc(ej.nozzleRetractMode), '') + '</div>');

    const scrTp = screen(L.temperatura || 'Temperaturas • Zonas e Ciclo', 'Tela 05', '<div class="hmi-fields">' +
      hf('Bico', f(tp.nozzle, 0), '°C', 'hot') + hf('Garganta', f(tp.throat, 0), '°C', 'cool') + hf('Tolerância', '±' + f(tp.toleranceC, 0), '°C') +
      hf('Molde fixo', f(tp.moldFixedC, 0), '°C') + hf('Molde móvel', f(tp.moldMovingC, 0), '°C') +
      hf('Câmara quente', Number(tp.hotRunnerC) > 0 ? f(tp.hotRunnerC, 0) : '—', Number(tp.hotRunnerC) > 0 ? '°C' : '') +
      hf('Óleo', f(tp.oilTempC, 0), '°C', 'cool') + hf('Standby', f(tp.standbyDropC, 0), '°C') +
      '</div><div class="zone-list">' + (tp.zones || []).map(function (z, i) { return '<div class="zone"><span>Zona ' + (i + 1) + '</span><b>' + f(z, 0) + ' °C</b></div>'; }).join('') + '</div>');

    const scrTm = screen('Tempos & Perfil de Injeção', 'Tela 05b', '<div class="hmi-fields">' +
      hf('Injeção', f(tm.injectionTimeS, 1), 's') + hf('Recalque', f(tm.holdingTimeS, 1), 's') +
      hf('Resfriamento', f(tm.coolingTimeS, 1), 's', 'cool') + hf('Dosagem', f(tm.chargingTimeS, 1), 's') +
      hf('Abre / fecha', f(tm.openCloseTimeS, 1), 's') + hf('Ciclo alvo', f(sheet.targetCycleSec, 1), 's', 'good') +
      '</div><div style="padding:4px 12px 10px">' + Charts.injectionProfile(inj.stages) + '<div class="legend-hint" style="justify-content:center"><span><i style="background:#38bdf8"></i>Pressão (' + U1 + ')</span><span><i style="background:#fbbf24"></i>Velocidade (' + US + ')</span></div></div>');

    const scrEn = screen(L.setup || 'Preparação • Água, Ambiente e Notas', 'Tela 06', '<div class="hmi-fields">' +
      hf('Água / controle', esc(en.waterSource), '') + hf('Temp. ambiente', f(en.ambientTempC, 0), '°C', 'cool') +
      hf('Material', U.esc(sheet.materialCode || '—'), '') + hf('Moído', f(sheet.regrindPct, 0), '%') +
      hf('Secagem', f(sheet.dryingTempC, 0) + ' °C / ' + f(sheet.dryingHours, 1) + ' h', '') + hf('Setup alvo', f(sheet.targetSetupMin, 0), 'min', 'good') +
      '</div><div class="hmi-note">' + (en.notes ? U.esc(en.notes) : 'Sem observações de preparação.') + '</div>');

    return '<div class="hmi ' + U.esc(shellClass) + '">' +
      '<div class="hmi-head"><div class="hmi-brand"><span class="hmi-led"></span><div>' + U.esc(ctrl.controllerLabel || sheet.controllerVariant || 'Controlador') + '<small>' + U.esc(sheet.machineId) + ' • ' + U.esc(sheet.pieceCode) + ' • ' + U.esc(sheet.revision || '') + '</small></div></div>' +
      '<div class="row gap-6"><span class="badge b-brand">' + U.esc(sheet.status || 'Padrão Ouro') + '</span><span class="badge b-slate mono">Ciclo ' + f(sheet.targetCycleSec, 1) + ' s</span></div></div>' +
      '<div class="hmi-body">' + scrClamp + scrInj + scrCh + scrEj + scrTp + scrTm + '<div class="span-all">' + scrEn + '</div></div></div>';
  }

  /* ======================================================================
     EDITOR COMPLETO DE FICHA TÉCNICA + HISTÓRICO DE → PARA
     ====================================================================== */
  function openSheetEditorModal(existingSheet, presetMachineId) {
    const isNew = !existingSheet;
    const sh = existingSheet ? U.clone(existingSheet) : createEmptySheet(presetMachineId || 'M01');
    const prevSnap = existingSheet ? U.clone(existingSheet) : null;
    const p = sh.params;
    const machOpts = Store.state.machines.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === sh.machineId ? ' selected' : '') + '>' + m.id + ' — ' + U.esc(m.shortName) + '</option>';
    }).join('');

    const body =
      '<div class="tabs mb-12" id="edTabs">' +
        '<button type="button" class="tab active" data-edtab="ident">1. Identificação</button>' +
        '<button type="button" class="tab" data-edtab="temp">2. Temperaturas &amp; Tempos</button>' +
        '<button type="button" class="tab" data-edtab="inj">3. Injeção &amp; Recalque</button>' +
        '<button type="button" class="tab" data-edtab="dos">4. Dosagem &amp; Molde</button>' +
        '<button type="button" class="tab" data-edtab="ext">5. Extrator &amp; Notas</button>' +
      '</div>' +
      '<div data-edpane="ident" class="form-grid cols-3f">' +
        '<div class="field"><label>Injetora *</label><select class="select" id="edMach">' + machOpts + '</select></div>' +
        '<div class="field"><label>Código da Peça *</label><input class="input mono" id="edPieceCode" value="' + U.esc(sh.pieceCode || '') + '" /></div>' +
        '<div class="field"><label>Molde</label><input class="input mono" id="edMold" value="' + U.esc(sh.moldCode || '') + '" /></div>' +
        '<div class="field full"><label>Nome da Peça *</label><input class="input" id="edPieceName" value="' + U.esc(sh.pieceName || '') + '" /></div>' +
        '<div class="field"><label>Status</label><select class="select" id="edStatus">' + ['Padrão Ouro', 'Em Teste', 'Em Revisão', 'Obsoleta'].map(function (st) { return '<option' + (sh.status === st ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Revisão</label><input class="input mono" id="edRev" value="' + U.esc(sh.revision || 'Rev. 01') + '" /></div>' +
        '<div class="field"><label>Material / MP</label><input class="input" id="edMat" value="' + U.esc(sh.materialCode || '') + '" /></div>' +
        '<div class="field"><label>Cavidades</label><input class="input mono" id="edCav" type="number" min="1" value="' + U.esc(sh.cavities || 1) + '" /></div>' +
        '<div class="field"><label>Peso peça (g)</label><input class="input mono" id="edWeight" type="number" step="0.1" value="' + U.esc(sh.partWeightG || 0) + '" /></div>' +
        '<div class="field"><label>Peso canal (g)</label><input class="input mono" id="edRunner" type="number" step="0.1" value="' + U.esc(sh.runnerWeightG || 0) + '" /></div>' +
        '<div class="field"><label>Ciclo alvo (s)</label><input class="input mono" id="edCycle" type="number" step="0.1" value="' + U.esc(sh.targetCycleSec || 30) + '" /></div>' +
        '<div class="field"><label>Setup alvo (min)</label><input class="input mono" id="edSetup" type="number" value="' + U.esc(sh.targetSetupMin || 30) + '" /></div>' +
        '<div class="field"><label>Moído (%)</label><input class="input mono" id="edRegrind" type="number" min="0" max="100" value="' + U.esc(sh.regrindPct || 0) + '" /></div>' +
        '<div class="field"><label>Secagem (°C)</label><input class="input mono" id="edDryT" type="number" value="' + U.esc(sh.dryingTempC || 85) + '" /></div>' +
        '<div class="field"><label>Secagem (h)</label><input class="input mono" id="edDryH" type="number" step="0.5" value="' + U.esc(sh.dryingHours || 3) + '" /></div>' +
      '</div>' +
      '<div data-edpane="temp" class="hidden">' +
        '<div class="form-grid cols-3f mb-12">' +
          '<div class="field"><label>Bico (°C)</label><input class="input mono" id="edNozzle" type="number" value="' + U.esc(p.temperatures.nozzle) + '" /></div>' +
          '<div class="field"><label>Zonas cilindro (ex: 290, 285, 278, 265)</label><input class="input mono" id="edZones" value="' + U.esc((p.temperatures.zones || []).join(', ')) + '" /></div>' +
          '<div class="field"><label>Garganta (°C)</label><input class="input mono" id="edThroat" type="number" value="' + U.esc(p.temperatures.throat) + '" /></div>' +
          '<div class="field"><label>Molde Fixo (°C)</label><input class="input mono" id="edMoldFix" type="number" value="' + U.esc(p.temperatures.moldFixedC) + '" /></div>' +
          '<div class="field"><label>Molde Móvel (°C)</label><input class="input mono" id="edMoldMov" type="number" value="' + U.esc(p.temperatures.moldMovingC) + '" /></div>' +
          '<div class="field"><label>Câmara Quente (°C)</label><input class="input mono" id="edHotR" type="number" value="' + U.esc(p.temperatures.hotRunnerC || 0) + '" /></div>' +
          '<div class="field"><label>Óleo (°C)</label><input class="input mono" id="edOil" type="number" value="' + U.esc(p.temperatures.oilTempC || 42) + '" /></div>' +
          '<div class="field"><label>Tempo Injeção (s)</label><input class="input mono" id="edTInj" type="number" step="0.1" value="' + U.esc(p.timers.injectionTimeS) + '" /></div>' +
          '<div class="field"><label>Tempo Recalque (s)</label><input class="input mono" id="edTHold" type="number" step="0.1" value="' + U.esc(p.timers.holdingTimeS) + '" /></div>' +
          '<div class="field"><label>Resfriamento (s)</label><input class="input mono" id="edTCool" type="number" step="0.1" value="' + U.esc(p.timers.coolingTimeS) + '" /></div>' +
          '<div class="field"><label>Dosagem (s)</label><input class="input mono" id="edTChg" type="number" step="0.1" value="' + U.esc(p.timers.chargingTimeS) + '" /></div>' +
          '<div class="field"><label>Abre/Fecha (s)</label><input class="input mono" id="edTOpen" type="number" step="0.1" value="' + U.esc(p.timers.openCloseTimeS) + '" /></div>' +
        '</div>' +
      '</div>' +
      '<div data-edpane="inj" class="hidden">' +
        '<div class="form-grid cols-3f mb-12">' +
          '<div class="field"><label>Comutação V/P</label><input class="input" id="edVpMode" value="' + U.esc(p.injection.vpSwitchMode) + '" /></div>' +
          '<div class="field"><label>Valor V/P (mm)</label><input class="input mono" id="edVpVal" type="number" step="0.1" value="' + U.esc(p.injection.vpSwitchValue) + '" /></div>' +
          '<div class="field"><label>Colchão alvo (mm)</label><input class="input mono" id="edCush" type="number" step="0.1" value="' + U.esc(p.injection.cushionTargetMm) + '" /></div>' +
        '</div>' +
        '<div class="lbl mb-8">Estágios de Injeção (Pressão / Velocidade / Posição)</div>' +
        '<div class="tbl-wrap mb-12"><table class="tbl compact"><thead><tr><th>Estágio</th><th>Pressão</th><th>Velocidade</th><th>Posição</th></tr></thead><tbody>' +
        (p.injection.stages || []).map(function (st, i) {
          return '<tr><td class="mono">Est. ' + st.stage + '</td><td><input class="input sm mono" data-inj-p="' + i + '" type="number" step="any" value="' + st.pressure + '" /></td><td><input class="input sm mono" data-inj-v="' + i + '" type="number" step="any" value="' + st.speed + '" /></td><td><input class="input sm mono" data-inj-pos="' + i + '" type="number" step="any" value="' + st.position + '" /></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="lbl mb-8">Estágios de Recalque (Pressão / Velocidade / Tempo s)</div>' +
        '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Estágio</th><th>Pressão</th><th>Velocidade</th><th>Tempo (s)</th></tr></thead><tbody>' +
        (p.injection.holdingStages || []).map(function (st, i) {
          return '<tr><td class="mono">Rec. ' + st.stage + '</td><td><input class="input sm mono" data-hold-p="' + i + '" type="number" step="any" value="' + st.pressure + '" /></td><td><input class="input sm mono" data-hold-v="' + i + '" type="number" step="any" value="' + st.speed + '" /></td><td><input class="input sm mono" data-hold-t="' + i + '" type="number" step="any" value="' + st.time + '" /></td></tr>';
        }).join('') + '</tbody></table></div>' +
      '</div>' +
      '<div data-edpane="dos" class="hidden">' +
        '<div class="form-grid cols-3f mb-12">' +
          '<div class="field"><label>Força Fechamento (T)</label><input class="input mono" id="edClampT" type="number" value="' + U.esc(p.clamp.clampingForceT) + '" /></div>' +
          '<div class="field"><label>Altura Molde (mm)</label><input class="input mono" id="edMoldH" type="number" value="' + U.esc(p.clamp.moldHeightMm) + '" /></div>' +
          '<div class="field"><label>Baixa Pressão (bar)</label><input class="input mono" id="edLowP" type="number" value="' + U.esc(p.clamp.lowPressureBar) + '" /></div>' +
          '<div class="field"><label>Curso Total Dosagem (mm)</label><input class="input mono" id="edShot" type="number" step="0.1" value="' + U.esc(p.charging.totalShotMm) + '" /></div>' +
          '<div class="field"><label>Descomp. Antes (mm)</label><input class="input mono" id="edSbB" type="number" step="0.1" value="' + U.esc(p.charging.suckBackBeforeMm) + '" /></div>' +
          '<div class="field"><label>Descomp. Após (mm)</label><input class="input mono" id="edSbA" type="number" step="0.1" value="' + U.esc(p.charging.suckBackAfterMm) + '" /></div>' +
        '</div>' +
        '<div class="lbl mb-8">Estágios de Dosagem (Pressão / Velocidade / Posição / Contra-Pressão)</div>' +
        '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Estágio</th><th>Pressão</th><th>Velocidade</th><th>Posição</th><th>Contra-P</th></tr></thead><tbody>' +
        (p.charging.stages || []).map(function (st, i) {
          return '<tr><td class="mono">Dos. ' + st.stage + '</td><td><input class="input sm mono" data-chg-p="' + i + '" type="number" step="any" value="' + st.pressure + '" /></td><td><input class="input sm mono" data-chg-v="' + i + '" type="number" step="any" value="' + st.speed + '" /></td><td><input class="input sm mono" data-chg-pos="' + i + '" type="number" step="any" value="' + st.position + '" /></td><td><input class="input sm mono" data-chg-bp="' + i + '" type="number" step="any" value="' + st.backPressure + '" /></td></tr>';
        }).join('') + '</tbody></table></div>' +
      '</div>' +
      '<div data-edpane="ext" class="hidden form-grid cols-3f">' +
        '<div class="field"><label>Modo Extrator</label><input class="input" id="edEjMode" value="' + U.esc(p.ejector.mode) + '" /></div>' +
        '<div class="field"><label>Pulsos</label><input class="input mono" id="edEjPulses" type="number" value="' + U.esc(p.ejector.pulses) + '" /></div>' +
        '<div class="field"><label>Avanço Pos (mm)</label><input class="input mono" id="edEjPos" type="number" step="0.1" value="' + U.esc(p.ejector.fwdPosMm) + '" /></div>' +
        '<div class="field"><label>Avanço Pressão</label><input class="input mono" id="edEjP" type="number" value="' + U.esc(p.ejector.fwdPressure) + '" /></div>' +
        '<div class="field"><label>Avanço Velocidade</label><input class="input mono" id="edEjV" type="number" value="' + U.esc(p.ejector.fwdSpeed) + '" /></div>' +
        '<div class="field"><label>Fonte de Água</label><input class="input" id="edWater" value="' + U.esc(p.environment.waterSource || '') + '" /></div>' +
        '<div class="field full"><label>Notas de Processo &amp; Preparação</label><textarea class="textarea" id="edNotes" rows="4">' + U.esc(p.environment.notes || '') + '</textarea></div>' +
        '<div class="field full"><label>Motivo da alteração (registrado no Histórico De → Para)</label><input class="input" id="edReason" placeholder="Ex.: ajuste fino de recalque para eliminar rebarba…" /></div>' +
      '</div>';

    U.modal({
      title: isNew ? 'Nova Ficha Técnica Digital' : 'Editar Ficha — ' + sh.id,
      sub: 'Todos os parâmetros do controlador + histórico automático De → Para.',
      icon: 'sliders', size: 'xl', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Salvar Ficha Técnica</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        el.querySelector('#edTabs').addEventListener('click', function (e) {
          const b = e.target.closest('[data-edtab]'); if (!b) return;
          const k = b.getAttribute('data-edtab');
          U.$$('#edTabs [data-edtab]', el).forEach(function (t) { t.classList.toggle('active', t === b); });
          U.$$('[data-edpane]', el).forEach(function (pn) { pn.classList.toggle('hidden', pn.getAttribute('data-edpane') !== k); });
        });
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const code = $('#edPieceCode').value.trim().toUpperCase();
          const name = $('#edPieceName').value.trim();
          if (!code || !name) { U.toast('Informe o código e o nome da peça.', 'warn'); return; }
          const mid = $('#edMach').value;
          const fm = getMachineMeta(mid);
          sh.machineId = mid; sh.family = fm.family || 'haitian'; sh.controllerVariant = fm.controllerHint || sh.controllerVariant;
          sh.pieceCode = code; sh.pieceName = name; sh.moldCode = $('#edMold').value.trim();
          sh.status = $('#edStatus').value; sh.revision = $('#edRev').value.trim() || 'Rev. 01';
          sh.materialCode = $('#edMat').value.trim(); sh.cavities = Math.max(1, Math.round(U.num($('#edCav').value)));
          sh.partWeightG = U.num($('#edWeight').value); sh.runnerWeightG = U.num($('#edRunner').value);
          sh.targetCycleSec = U.num($('#edCycle').value); sh.targetSetupMin = Math.round(U.num($('#edSetup').value));
          sh.regrindPct = U.num($('#edRegrind').value); sh.dryingTempC = U.num($('#edDryT').value); sh.dryingHours = U.num($('#edDryH').value);
          sh.updatedAt = U.todayISO(); sh.author = Store.session ? Store.session.label : 'Regulagem / Qualidade';

          p.temperatures.nozzle = U.num($('#edNozzle').value);
          const zVals = $('#edZones').value.split(/[,;\s]+/).map(U.num).filter(function (v) { return v > 0; });
          if (zVals.length) p.temperatures.zones = zVals;
          p.temperatures.throat = U.num($('#edThroat').value); p.temperatures.moldFixedC = U.num($('#edMoldFix').value);
          p.temperatures.moldMovingC = U.num($('#edMoldMov').value); p.temperatures.hotRunnerC = U.num($('#edHotR').value);
          p.temperatures.oilTempC = U.num($('#edOil').value);
          p.timers.injectionTimeS = U.num($('#edTInj').value); p.timers.holdingTimeS = U.num($('#edTHold').value);
          p.timers.coolingTimeS = U.num($('#edTCool').value); p.timers.chargingTimeS = U.num($('#edTChg').value);
          p.timers.openCloseTimeS = U.num($('#edTOpen').value);

          p.injection.vpSwitchMode = $('#edVpMode').value; p.injection.vpSwitchValue = U.num($('#edVpVal').value); p.injection.cushionTargetMm = U.num($('#edCush').value);
          (p.injection.stages || []).forEach(function (st, i) {
            st.pressure = U.num($('[data-inj-p="' + i + '"]').value);
            st.speed = U.num($('[data-inj-v="' + i + '"]').value);
            st.position = U.num($('[data-inj-pos="' + i + '"]').value);
          });
          (p.injection.holdingStages || []).forEach(function (st, i) {
            st.pressure = U.num($('[data-hold-p="' + i + '"]').value);
            st.speed = U.num($('[data-hold-v="' + i + '"]').value);
            st.time = U.num($('[data-hold-t="' + i + '"]').value);
          });

          p.clamp.clampingForceT = U.num($('#edClampT').value); p.clamp.moldHeightMm = U.num($('#edMoldH').value); p.clamp.lowPressureBar = U.num($('#edLowP').value);
          p.charging.totalShotMm = U.num($('#edShot').value); p.charging.suckBackBeforeMm = U.num($('#edSbB').value); p.charging.suckBackAfterMm = U.num($('#edSbA').value);
          (p.charging.stages || []).forEach(function (st, i) {
            st.pressure = U.num($('[data-chg-p="' + i + '"]').value);
            st.speed = U.num($('[data-chg-v="' + i + '"]').value);
            st.position = U.num($('[data-chg-pos="' + i + '"]').value);
            st.backPressure = U.num($('[data-chg-bp="' + i + '"]').value);
          });

          p.ejector.mode = $('#edEjMode').value; p.ejector.pulses = Math.round(U.num($('#edEjPulses').value));
          p.ejector.fwdPosMm = U.num($('#edEjPos').value); p.ejector.fwdPressure = U.num($('#edEjP').value); p.ejector.fwdSpeed = U.num($('#edEjV').value);
          p.environment.waterSource = $('#edWater').value.trim(); p.environment.notes = $('#edNotes').value.trim();

          // Gera histórico De -> Para
          if (prevSnap) {
            const diffs = [];
            const chk = function (lbl, a, b) { if (String(a) !== String(b)) diffs.push(lbl + ': ' + a + ' → ' + b); };
            chk('Ciclo(s)', prevSnap.targetCycleSec, sh.targetCycleSec);
            chk('Bico(°C)', prevSnap.params.temperatures.nozzle, p.temperatures.nozzle);
            chk('Zonas', (prevSnap.params.temperatures.zones || []).join('/'), (p.temperatures.zones || []).join('/'));
            chk('V/P(mm)', prevSnap.params.injection.vpSwitchValue, p.injection.vpSwitchValue);
            chk('Colchão(mm)', prevSnap.params.injection.cushionTargetMm, p.injection.cushionTargetMm);
            chk('Recalque 1(bar)', (prevSnap.params.injection.holdingStages[0] || {}).pressure, (p.injection.holdingStages[0] || {}).pressure);
            chk('Resfriamento(s)', prevSnap.params.timers.coolingTimeS, p.timers.coolingTimeS);
            chk('Força(T)', prevSnap.params.clamp.clampingForceT, p.clamp.clampingForceT);
            chk('Status', prevSnap.status, sh.status);
            sh.changeHistory = Array.isArray(sh.changeHistory) ? sh.changeHistory : [];
            sh.changeHistory.unshift({
              at: U.isoBR(U.todayISO()) + ' ' + U.nowHM(),
              author: sh.author,
              rev: sh.revision,
              reason: $('#edReason').value.trim() || 'Atualização de parâmetros',
              changes: diffs.length ? diffs : ['Revisão de cadastro / estágios']
            });
          }

          U.closeModal(true);
          if (isNew) {
            Store.state.sheets.unshift(sh);
          } else {
            const idx = Store.state.sheets.findIndex(function (x) { return x.id === sh.id; });
            if (idx >= 0) Store.state.sheets[idx] = sh;
          }
          Store.addEvent({ tipo: 'SISTEMA', maquina: sh.machineId, peca: sh.pieceCode, detalhes: (isNew ? 'Nova ficha técnica ' : 'Ficha técnica atualizada ') + sh.id + ' (' + sh.revision + ')' });
          Cloud.pushFicha(sh);
          Store.commit();
          U.toast('Ficha ' + sh.id + ' salva com sucesso!', 'ok');
          App.go('#/ficha/' + sh.id);
        });
      }
    });
  }

  /* ======================================================================
     IMPORTAÇÃO POR VÍDEO / FOTOS DO PAINEL CLP COM IA (VERTEX AQ. + AI STUDIO AIza)
     ====================================================================== */
  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onerror = reject;
      r.onload = function () { resolve(String(r.result || '').split(',')[1] || ''); };
      r.readAsDataURL(file);
    });
  }
  function resizePhotoFile(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onerror = reject;
      r.onload = function () {
        const img = new Image();
        img.onerror = reject;
        img.onload = function () {
          const maxW = 1280;
          const sc = img.width > maxW ? maxW / img.width : 1;
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/jpeg', 0.85);
          resolve({ dataUrl: url, base64: url.split(',')[1], mimeType: 'image/jpeg', label: file.name.slice(0, 14) });
        };
        img.src = String(r.result || '');
      };
      r.readAsDataURL(file);
    });
  }
  function extractKeyframes(videoFile, maxFrames) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(videoFile);
      const vid = document.createElement('video');
      vid.muted = true; vid.playsInline = true; vid.preload = 'auto'; vid.src = url;
      vid.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Vídeo não suportado')); };
      vid.onloadedmetadata = async function () {
        const dur = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
        const count = Math.min(maxFrames || 10, Math.max(3, Math.ceil(dur / 3)));
        const frames = [];
        const c = document.createElement('canvas');
        const maxW = 1024;
        const sc = vid.videoWidth > maxW ? maxW / vid.videoWidth : 1;
        c.width = Math.max(320, Math.round(vid.videoWidth * sc));
        c.height = Math.max(180, Math.round(vid.videoHeight * sc));
        const ctx = c.getContext('2d');
        for (let i = 0; i < count; i++) {
          const t = Math.min(dur - 0.1, (dur / count) * i + 0.2);
          await new Promise(function (res) {
            const onSeek = function () { vid.removeEventListener('seeked', onSeek); res(); };
            vid.addEventListener('seeked', onSeek);
            vid.currentTime = Math.max(0, t);
          });
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          const dUrl = c.toDataURL('image/jpeg', 0.82);
          frames.push({ dataUrl: dUrl, base64: dUrl.split(',')[1], mimeType: 'image/jpeg', label: t.toFixed(1) + 's' });
        }
        URL.revokeObjectURL(url);
        resolve(frames);
      };
    });
  }

  function buildViPrompt(mid, pieceCode, pieceName, moldCode) {
    const fm = getMachineMeta(mid), prof = getProfile(fm.family);
    return 'Você é um engenheiro especialista em injeção termoplástica e painéis CLP ' + (prof.controllerLabel || 'KEBA') + ' (Plasmoto).\n' +
      'Analise cuidadosamente as imagens/vídeo do painel da injetora ' + fm.id + ' (' + fm.model + ', ' + fm.tonnage + 'T, ' + (fm.barrelZones || 4) + ' zonas).\n' +
      'Contexto: Máquina=' + fm.id + ', Peça=' + (pieceCode || 'identificar') + ', Produto=' + (pieceName || 'identificar') + ', Molde=' + (moldCode || 'identificar') + '.\n' +
      'REGRAS: Retorne SOMENTE um objeto JSON válido (sem markdown). Use null se um parâmetro não aparecer. Liste dúvidas em "uncertainFields" e extras em "extraPanelParams".\n' +
      'SCHEMA: {"identification":{"machineId":"' + fm.id + '","pieceCode":null,"pieceName":null,"moldCode":null,"cavities":null,"materialCode":null,"targetCycleSec":null},"temperatures":{"nozzle":null,"zones":[],"throat":null,"moldFixedC":null,"moldMovingC":null,"hotRunnerC":null,"oilTempC":null},"injection":{"stages":[{"stage":1,"pressure":0,"speed":0,"position":0}],"vpSwitchMode":null,"vpSwitchValue":null,"cushionTargetMm":null,"maxInjectionTimeS":null,"holdingDelayS":null,"holdingStages":[{"stage":1,"pressure":0,"speed":0,"time":0}]},"charging":{"stages":[{"stage":1,"pressure":0,"speed":0,"position":0,"backPressure":0}],"suckBackBeforeMm":null,"suckBackBeforeSpeed":null,"suckBackAfterMm":null,"suckBackAfterSpeed":null,"chargeDelayS":null,"totalShotMm":null},"clamp":{"clampingForceT":null,"moldHeightMm":null,"lowPressureBar":null,"lowPressureTimeS":null},"ejector":{"mode":null,"pulses":null,"delayS":null,"fwdPressure":null,"fwdSpeed":null,"fwdPosMm":null,"bwdPressure":null,"bwdSpeed":null,"bwdPosMm":null},"timers":{"injectionTimeS":null,"holdingTimeS":null,"coolingTimeS":null,"chargingTimeS":null,"openCloseTimeS":null},"detectedScreens":[],"uncertainFields":[],"extraPanelParams":[]}';
  }

  function openVideoAiModal(presetMid) {
    let frames = [], videoFile = null, extracted = null;
    const savedKey = (function () { try { return localStorage.getItem(GEMINI_KEY_STORAGE) || ''; } catch (e) { return ''; } })();
    const machOpts = Store.state.machines.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === (presetMid || 'M01') ? ' selected' : '') + '>' + m.id + ' — ' + U.esc(m.shortName) + '</option>';
    }).join('');

    const body =
      '<div class="alert info mb-12">' + U.icon('sparkles') + '<div><strong>Privacidade e Leveza:</strong> o vídeo e as fotos do painel CLP são processados apenas na memória para extrair os números e <strong>descartados automaticamente</strong> logo após a leitura.</div></div>' +
      '<div class="form-grid cols-2f mb-12">' +
        '<div class="field"><label for="viMach">Injetora</label><select class="select" id="viMach">' + machOpts + '</select></div>' +
        '<div class="field"><label for="viPiece">Código da Peça</label><input class="input mono" id="viPiece" placeholder="Ex.: C1237A" /></div>' +
        '<div class="field"><label for="viName">Nome da Peça</label><input class="input" id="viName" placeholder="Ex.: Carenagem Lateral" /></div>' +
        '<div class="field"><label for="viMold">Molde</label><input class="input mono" id="viMold" placeholder="Ex.: 124" /></div>' +
      '</div>' +
      '<div class="card card-soft mb-12">' +
        '<div class="row between wrap gap-8 mb-8"><strong class="small">1. Enviar Vídeo ou Fotos das Telas do CLP</strong>' +
          '<div class="row gap-6">' +
            '<input type="file" id="viVideoInp" accept="video/*" hidden />' +
            '<input type="file" id="viPhotosInp" accept="image/*" multiple hidden />' +
            '<button type="button" class="btn btn-sm btn-primary" id="btnPickVideo">' + U.icon('video') + 'Selecionar Vídeo</button>' +
            '<button type="button" class="btn btn-sm" id="btnPickPhotos">' + U.icon('image') + 'Selecionar Fotos</button>' +
          '</div></div>' +
        '<div id="viFramesWrap" class="small muted">Nenhum vídeo ou foto carregado ainda.</div>' +
      '</div>' +
      '<div class="card card-soft mb-12">' +
        '<div class="row between wrap gap-8 mb-8"><strong class="small">2. Chave Gemini API (suporta Vertex AI Express <code class="mono">AQ.</code> e AI Studio <code class="mono">AIza</code>)</strong>' +
          '<button type="button" class="btn btn-xs" id="btnCopyPrompt">' + U.icon('copy') + 'Modo Sem Chave: Copiar Prompt</button></div>' +
        '<div class="row gap-8 wrap">' +
          '<input class="input mono grow" id="viApiKey" type="password" placeholder="Cole sua chave AIza... ou AQ...." value="' + U.esc(savedKey) + '" />' +
          '<button type="button" class="btn btn-sm" id="btnSaveKey">' + U.icon('save') + 'Salvar chave</button>' +
          '<button type="button" class="btn btn-sm btn-violet" id="btnRunAi">' + U.icon('sparkles') + 'Extrair com IA</button>' +
        '</div>' +
        '<div id="viProgress" class="small mt-8 hidden" style="color:var(--info);font-weight:650">Analisando telas do painel CLP com Gemini 2.5 Flash…</div>' +
        '<details class="mt-8"><summary class="small muted" style="cursor:pointer">Ou cole aqui o JSON retornado por outra IA (Modo Sem Chave)</summary>' +
          '<textarea class="textarea mono mt-8" id="viManualJson" rows="3" placeholder="{ &quot;temperatures&quot;: { ... } }"></textarea>' +
          '<button type="button" class="btn btn-sm mt-8" id="btnParseManual">Ler JSON colado</button>' +
        '</details>' +
      '</div>' +
      '<div id="viReview" class="hidden card card-soft" style="border-color:var(--ok)"></div>';

    U.modal({
      title: 'Importar Setup por Vídeo / Fotos do Painel CLP (IA)',
      sub: 'Lê telas KEBA / Chen Hsong e pré-preenche a Ficha Técnica Digital automaticamente.',
      icon: 'video', size: 'xl', body: body,
      footer: '<button class="btn" type="button" data-cancel>Fechar</button><button class="btn btn-ok hidden" type="button" id="btnApplyVi">' + U.icon('check') + 'Aplicar e Abrir Editor da Ficha</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        function renderFrames() {
          const wrap = $('#viFramesWrap');
          if (!frames.length) { wrap.innerHTML = 'Nenhum vídeo ou foto carregado ainda.'; return; }
          wrap.innerHTML = '<div class="vi-frames">' + frames.map(function (fr, i) {
            return '<div class="vi-frame"><img src="' + fr.dataUrl + '" alt="" /><span>' + U.esc(fr.label) + '</span><button type="button" data-rm-fr="' + i + '">×</button></div>';
          }).join('') + '</div>';
        }
        function showReview(data) {
          extracted = data;
          frames = []; videoFile = null; renderFrames(); // Descarte imediato da memória!
          const t = data.temperatures || {}, inj = data.injection || {}, cl = data.clamp || {}, tm = data.timers || {};
          const unc = (data.uncertainFields || []).filter(Boolean);
          const ext = (data.extraPanelParams || []).filter(Boolean);
          const rev = $('#viReview');
          rev.classList.remove('hidden');
          $('#btnApplyVi').classList.remove('hidden');
          rev.innerHTML = '<strong style="color:var(--ok)">✓ Parâmetros extraídos! Vídeo/fotos já descartados da memória.</strong>' +
            '<div class="stat-grid mt-8">' +
              '<div class="stat"><div class="stat-label">Bico / Zonas</div><div class="stat-value sm mono">' + (t.nozzle || '—') + '°C</div><div class="stat-sub">' + ((t.zones || []).join('/') || '—') + '</div></div>' +
              '<div class="stat"><div class="stat-label">Injeção / V-P</div><div class="stat-value sm mono">' + ((inj.stages || []).length) + ' est.</div><div class="stat-sub">V/P: ' + (inj.vpSwitchValue || '—') + ' mm</div></div>' +
              '<div class="stat"><div class="stat-label">Fechamento</div><div class="stat-value sm mono">' + (cl.clampingForceT || '—') + ' T</div></div>' +
              '<div class="stat"><div class="stat-label">Resfriamento</div><div class="stat-value sm mono">' + (tm.coolingTimeS || '—') + ' s</div></div>' +
            '</div>' +
            (unc.length ? '<div class="alert warn mt-8 small"><div><strong>Conferir manualmente:</strong> ' + U.esc(unc.join(' • ')) + '</div></div>' : '') +
            (ext.length ? '<div class="alert info mt-8 small"><div><strong>Parâmetros extras do painel:</strong> ' + U.esc(ext.join(' • ')) + '</div></div>' : '');
        }

        $('#btnPickVideo').addEventListener('click', function () { $('#viVideoInp').click(); });
        $('#btnPickPhotos').addEventListener('click', function () { $('#viPhotosInp').click(); });
        $('#viVideoInp').addEventListener('change', async function (e) {
          const f0 = e.target.files && e.target.files[0]; if (!f0) return;
          videoFile = f0;
          $('#viFramesWrap').textContent = 'Extraindo quadros nítidos do vídeo…';
          try { frames = await extractKeyframes(f0, 10); renderFrames(); U.toast(frames.length + ' quadros extraídos do vídeo.', 'ok'); }
          catch (err) { U.toast('Erro ao ler vídeo: ' + err.message, 'err'); }
          e.target.value = '';
        });
        $('#viPhotosInp').addEventListener('change', async function (e) {
          const fl = Array.from(e.target.files || []).slice(0, 12); if (!fl.length) return;
          videoFile = null;
          for (let i = 0; i < fl.length; i++) {
            try { frames.push(await resizePhotoFile(fl[i])); } catch (err) {}
          }
          renderFrames(); e.target.value = '';
        });
        el.addEventListener('click', function (e) {
          const rm = e.target.closest('[data-rm-fr]');
          if (rm) { frames.splice(Number(rm.getAttribute('data-rm-fr')), 1); renderFrames(); }
        });
        $('#btnSaveKey').addEventListener('click', function () {
          const k = $('#viApiKey').value.trim();
          try { if (k) localStorage.setItem(GEMINI_KEY_STORAGE, k); else localStorage.removeItem(GEMINI_KEY_STORAGE); } catch (e) {}
          U.toast(k ? 'Chave API salva localmente.' : 'Chave removida.', 'ok');
        });
        $('#btnCopyPrompt').addEventListener('click', function () {
          const txt = buildViPrompt($('#viMach').value, $('#viPiece').value.trim(), $('#viName').value.trim(), $('#viMold').value.trim());
          U.copy(txt).then(function (ok) { U.toast(ok ? 'Prompt estruturado copiado!' : 'Copie manualmente.', ok ? 'ok' : 'warn'); });
        });
        $('#btnParseManual').addEventListener('click', function () {
          try {
            const raw = $('#viManualJson').value.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
            showReview(JSON.parse(raw));
          } catch (e) { U.toast('JSON inválido.', 'err'); }
        });
        $('#btnRunAi').addEventListener('click', async function () {
          const apiKey = $('#viApiKey').value.trim();
          if (!frames.length && !videoFile) { U.toast('Selecione um vídeo ou fotos do painel CLP primeiro.', 'warn'); return; }
          if (!apiKey) { U.toast('Informe uma chave Gemini API (AIza... ou AQ....) ou use o Modo Sem Chave.', 'warn'); return; }
          try { localStorage.setItem(GEMINI_KEY_STORAGE, apiKey); } catch (e) {}
          $('#viProgress').classList.remove('hidden'); $('#btnRunAi').disabled = true;
          try {
            const parts = [{ text: buildViPrompt($('#viMach').value, $('#viPiece').value.trim(), $('#viName').value.trim(), $('#viMold').value.trim()) }];
            if (videoFile && videoFile.size <= 14 * 1024 * 1024) {
              parts.push({ inlineData: { mimeType: videoFile.type || 'video/mp4', data: await fileToBase64(videoFile) } });
            } else {
              frames.forEach(function (fr) { parts.push({ inlineData: { mimeType: fr.mimeType || 'image/jpeg', data: fr.base64 } }); });
            }
            const isVertex = apiKey.indexOf('AQ.') === 0;
            const endpoint = isVertex
              ? 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey)
              : 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey);
            const resp = await fetch(endpoint, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.1, responseMimeType: 'application/json' } })
            });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const j = await resp.json();
            const raw = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0] && j.candidates[0].content.parts[0].text) || '';
            showReview(JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()));
            U.toast('Parâmetros extraídos com sucesso!', 'ok');
          } catch (err) {
            U.toast('Falha na extração via IA (' + (err.message || 'verifique chave/CORS') + ').', 'err');
          } finally {
            $('#viProgress').classList.add('hidden'); $('#btnRunAi').disabled = false;
          }
        });
        $('#btnApplyVi').addEventListener('click', function () {
          if (!extracted) return;
          const mid = $('#viMach').value;
          const sh = createEmptySheet(mid);
          const nk = function (v, fb) { const n = Number(v); return v !== null && v !== undefined && v !== '' && isFinite(n) ? n : fb; };
          const id = extracted.identification || {}, t = extracted.temperatures || {}, inj = extracted.injection || {}, ch = extracted.charging || {}, cl = extracted.clamp || {}, ej = extracted.ejector || {}, tm = extracted.timers || {};
          sh.pieceCode = ($('#viPiece').value.trim() || id.pieceCode || sh.pieceCode || 'NOVA').toUpperCase();
          sh.pieceName = $('#viName').value.trim() || id.pieceName || sh.pieceName || 'Peça Importada via IA';
          sh.moldCode = $('#viMold').value.trim() || id.moldCode || sh.moldCode;
          sh.cavities = nk(id.cavities, sh.cavities);
          if (id.materialCode) sh.materialCode = String(id.materialCode);
          sh.targetCycleSec = nk(id.targetCycleSec, sh.targetCycleSec);
          sh.params.temperatures.nozzle = nk(t.nozzle, sh.params.temperatures.nozzle);
          if (Array.isArray(t.zones) && t.zones.length) sh.params.temperatures.zones = t.zones.map(function (z, i) { return nk(z, sh.params.temperatures.zones[i] || 220); });
          sh.params.temperatures.throat = nk(t.throat, sh.params.temperatures.throat);
          sh.params.temperatures.moldFixedC = nk(t.moldFixedC, sh.params.temperatures.moldFixedC);
          sh.params.temperatures.moldMovingC = nk(t.moldMovingC, sh.params.temperatures.moldMovingC);
          if (Array.isArray(inj.stages) && inj.stages.length) {
            sh.params.injection.stages = inj.stages.map(function (st, i) { return { stage: i + 1, pressure: nk(st.pressure, 100), speed: nk(st.speed, 45), position: nk(st.position, 20) }; });
          }
          if (Array.isArray(inj.holdingStages) && inj.holdingStages.length) {
            sh.params.injection.holdingStages = inj.holdingStages.map(function (st, i) { return { stage: i + 1, pressure: nk(st.pressure, 70), speed: nk(st.speed, 20), time: nk(st.time, 3) }; });
          }
          sh.params.injection.vpSwitchValue = nk(inj.vpSwitchValue, sh.params.injection.vpSwitchValue);
          sh.params.injection.cushionTargetMm = nk(inj.cushionTargetMm, sh.params.injection.cushionTargetMm);
          sh.params.clamp.clampingForceT = nk(cl.clampingForceT, sh.params.clamp.clampingForceT);
          sh.params.clamp.moldHeightMm = nk(cl.moldHeightMm, sh.params.clamp.moldHeightMm);
          sh.params.timers.coolingTimeS = nk(tm.coolingTimeS, sh.params.timers.coolingTimeS);
          sh.params.timers.injectionTimeS = nk(tm.injectionTimeS, sh.params.timers.injectionTimeS);
          sh.params.timers.holdingTimeS = nk(tm.holdingTimeS, sh.params.timers.holdingTimeS);
          sh.params.ejector.fwdPosMm = nk(ej.fwdPosMm, sh.params.ejector.fwdPosMm);
          const notes = ['[Importado via Vídeo CLP IA em ' + U.isoBR(U.todayISO()) + ']'];
          if (Array.isArray(extracted.uncertainFields) && extracted.uncertainFields.length) notes.push('Conferir: ' + extracted.uncertainFields.join(' | '));
          if (Array.isArray(extracted.extraPanelParams) && extracted.extraPanelParams.length) notes.push('Extras painel: ' + extracted.extraPanelParams.join(' | '));
          sh.params.environment.notes = notes.join('\n');
          Store.state.sheets.unshift(sh);
          Cloud.pushFicha(sh);
          Store.commit();
          close(true);
          openSheetEditorModal(sh, mid);
        });
        el.querySelector('[data-cancel]').addEventListener('click', function () { frames = []; videoFile = null; close(false); });
      }
    });
  }

  /* ---------- Lista de Fichas ---------- */
  function listHTML() {
    const s = Store.state;
    const cards = s.sheets.map(function (sh) {
      const runs = sheetRuns(sh.id), m = Store.machine(sh.machineId) || {};
      return '<div class="card"><div class="card-h"><div><div class="row gap-8 wrap"><span class="badge b-brand mono">' + U.esc(sh.id) + '</span><span class="badge ' + (sh.status === 'Padrão Ouro' ? 'b-ok' : 'b-warn') + '">' + U.esc(sh.status || 'Padrão Ouro') + '</span></div>' +
        '<h3 class="card-title mt-8">' + U.esc(sh.pieceName) + '</h3><p class="card-sub">' + U.esc(sh.pieceCode) + ' • ' + U.esc(m.shortName || sh.machineId) + ' • ' + U.esc(sh.controllerVariant || '') + '</p></div>' +
        '<span class="badge b-slate">' + U.esc(sh.revision || '—') + '</span></div>' +
        '<div class="card-b"><div class="stat-grid">' +
          '<div class="stat"><div class="stat-label">Ciclo alvo</div><div class="stat-value sm mono">' + f(sh.targetCycleSec, 1) + '<small>s</small></div></div>' +
          '<div class="stat"><div class="stat-label">Setup alvo</div><div class="stat-value sm mono">' + f(sh.targetSetupMin, 0) + '<small>min</small></div></div>' +
          '<div class="stat"><div class="stat-label">Molde</div><div class="stat-value sm mono">' + U.esc(sh.moldCode || '—') + '</div></div>' +
          '<div class="stat"><div class="stat-label">Rodadas</div><div class="stat-value sm mono">' + runs.length + '</div></div>' +
        '</div>' +
        '<div class="row gap-6 wrap mt-12"><a class="btn btn-primary btn-sm grow" href="#/ficha/' + U.esc(sh.id) + '">' + U.icon('sliders') + 'Abrir HMI</a>' +
        '<button class="btn btn-sm" type="button" data-edit-sheet="' + U.esc(sh.id) + '">' + U.icon('edit') + 'Editar</button>' +
        '<button class="btn btn-sm" type="button" data-print-sheet="' + U.esc(sh.id) + '">' + U.icon('printer') + 'A4</button></div></div></div>';
    }).join('');

    const coverage = s.machines.map(function (m) {
      const sh = s.sheets.find(function (x) { return x.machineId === m.id; });
      const fm = getMachineMeta(m.id);
      return '<tr' + (sh ? ' data-goto-sheet="' + U.esc(sh.id) + '" style="cursor:pointer"' : '') + '><td><div class="cell-main mono">' + m.id + '</div><div class="cell-sub">' + U.esc(fm.fullName || m.shortName) + '</div></td>' +
        '<td class="mono">' + U.esc(m.model || fm.model || '—') + '</td><td class="num mono">' + U.esc(m.tonnage || fm.tonnage || '—') + ' T</td>' +
        '<td>' + U.esc(m.controllerHint || fm.controllerHint || '—') + '</td>' +
        '<td>' + (sh ? '<span class="badge b-ok"><span class="dot"></span>' + U.esc(sh.id) + '</span>' : '<button class="btn btn-xs" type="button" data-new-sheet-m="' + m.id + '">+ Criar ficha</button>') + '</td></tr>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1>Fichas Técnicas Digitais — M01 a M11</h1><p class="lead">Receitas KEBA e Chen Hsong, espelho do HMI, importação por Vídeo/Fotos do CLP com IA, Diário de OP, Histórico De → Para e prévia A4.</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-violet" type="button" data-open-vi>' + U.icon('video') + 'Importar Vídeo CLP (IA)</button>' +
          '<button class="btn btn-primary" type="button" data-new-sheet>' + U.icon('plus') + 'Nova Ficha</button>' +
          '<button class="btn" type="button" data-export-sheets>' + U.icon('download') + 'CSV</button>' +
        '</div></div>' +
      '<div class="grid cols-2 mb-16">' + cards + '</div>' +
      '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('cpu') + 'Cobertura por injetora (M01–M11)</h3><p class="card-sub">Clique em uma ficha para abrir ou crie uma nova direto para a máquina.</p></div></div>' +
        '<div class="card-b"><div class="tbl-wrap flush"><table class="tbl tbl-click compact"><thead><tr><th>Injetora</th><th>Modelo</th><th class="num">Força</th><th>Controlador</th><th>Ficha técnica</th></tr></thead><tbody>' + coverage + '</tbody></table></div></div></div>';
  }

  function variationSummary(sheet, runs) {
    if (!runs.length) return null;
    const avg = function (arr) { return arr.length ? arr.reduce(function (a, b) { return a + (Number(b) || 0); }, 0) / arr.length : 0; };
    const cycle = avg(runs.map(function (r) { return r.actualCycleSec; }));
    const weight = avg(runs.map(function (r) { return r.actualWeightG; }));
    const scrap = avg(runs.map(function (r) { return r.scrapPct; }));
    const setup = avg(runs.map(function (r) { return r.setupMinutes; }));
    return { n: runs.length, cycle: cycle, weight: weight, scrap: scrap, setup: setup, dCycle: cycle - Number(sheet.targetCycleSec), dWeight: weight - Number(sheet.partWeightG), dSetup: setup - Number(sheet.targetSetupMin) };
  }

  function detailHTML(sh) {
    const runs = sheetRuns(sh.id), m = Store.machine(sh.machineId) || {}, vs = variationSummary(sh, runs);
    const tol = Math.max(0.6, Number(sh.targetCycleSec) * 0.03);
    const hist = Array.isArray(sh.changeHistory) ? sh.changeHistory : [];

    return '' +
      '<a class="back-link" href="#/ficha">' + U.icon('arrow-left', 'sm') + 'Todas as fichas técnicas</a>' +
      '<div class="sheet-hero">' +
        '<div><div class="row gap-8 wrap"><span class="badge b-brand mono">' + U.esc(sh.id) + '</span><span class="badge b-ok">' + U.esc(sh.status) + '</span><span class="badge b-slate">' + U.esc(sh.revision) + '</span></div>' +
          '<h1>' + U.esc(sh.pieceName) + '</h1>' +
          '<p class="lead">' + U.esc(sh.pieceCode) + ' • ' + U.esc(sh.machineId) + ' — ' + U.esc(m.shortName || '') + ' • ' + U.esc(sh.controllerVariant || '') + '</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-violet" type="button" data-open-vi="' + sh.machineId + '">' + U.icon('video') + 'Vídeo IA</button>' +
          '<button class="btn" type="button" data-edit-cur>' + U.icon('edit') + 'Editar Parâmetros</button>' +
          '<button class="btn" type="button" data-print-ficha>' + U.icon('printer') + 'Imprimir A4</button>' +
          '<button class="btn btn-primary" type="button" data-add-run>' + U.icon('plus') + 'Registrar Rodada (OP)</button>' +
        '</div>' +
      '</div>' +
      '<div class="mb-16">' + buildHMI(sh) + '</div>' +
      '<div class="grid g-3-2 mb-16">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('history') + 'Diário de OPs / Rodadas</h3><p class="card-sub">' + runs.length + ' registro(s) comparados ao Padrão Ouro.</p></div></div>' +
          '<div class="card-b">' + (runs.length
            ? '<div class="tbl-wrap flush"><table class="tbl compact"><thead><tr><th>OP / Data</th><th>Operador</th><th class="num">Setup</th><th class="num">Ciclo</th><th class="num">Peso</th><th class="num">Refugo</th><th>Causa / Defeito</th><th></th></tr></thead><tbody>' +
              runs.map(function (r) {
                const dC = Number(r.actualCycleSec) - Number(sh.targetCycleSec);
                return '<tr><td><div class="cell-main mono">' + U.esc(r.opNumber || r.id) + '</div><div class="cell-sub">' + U.esc(U.isoBR(r.date)) + '</div></td>' +
                  '<td>' + U.esc(r.operator || '—') + '</td><td class="num mono">' + f(r.setupMinutes, 0) + 'm</td>' +
                  '<td class="num mono">' + f(r.actualCycleSec, 1) + 's <span class="delta-pill ' + (Math.abs(dC) <= tol ? 'good' : 'bad') + '">' + U.signed(dC, 1) + '</span></td>' +
                  '<td class="num mono">' + f(r.actualWeightG, 1) + 'g</td><td class="num mono">' + f(r.scrapPct, 2) + '%</td>' +
                  '<td class="small muted">' + U.esc(r.cause || '—') + ' • ' + U.esc(r.defect || '—') + '</td>' +
                  '<td class="right"><button class="icon-btn sm danger" type="button" data-del-run="' + U.esc(r.id) + '" title="Excluir registro de OP" aria-label="Excluir registro de OP">' + U.icon('trash') + '</button></td></tr>';
              }).join('') + '</tbody></table></div>'
            : U.empty('history', 'Sem rodadas registradas', 'Registre uma rodada de OP para acompanhar gargalos e desvios.')) + '</div></div>' +
        '<div class="stack gap-16">' +
          (vs ? '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('activity') + 'Variação &amp; Gargalos</h3></div></div><div class="card-b"><div class="stat-grid">' +
            '<div class="stat"><div class="stat-label">Ciclo médio</div><div class="stat-value sm mono">' + f(vs.cycle, 1) + 's</div><div class="stat-sub">' + U.signed(vs.dCycle, 1) + 's vs alvo</div></div>' +
            '<div class="stat"><div class="stat-label">Setup médio</div><div class="stat-value sm mono">' + f(vs.setup, 0) + 'm</div><div class="stat-sub">' + U.signed(vs.dSetup, 0) + 'm vs alvo</div></div>' +
            '<div class="stat"><div class="stat-label">Peso médio</div><div class="stat-value sm mono">' + f(vs.weight, 1) + 'g</div></div>' +
            '<div class="stat"><div class="stat-label">Refugo médio</div><div class="stat-value sm mono">' + f(vs.scrap, 2) + '%</div></div>' +
          '</div></div></div>' : '') +
          '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('refresh') + 'Histórico De → Para</h3><p class="card-sub">Auditoria de revisões dos parâmetros desta ficha.</p></div></div>' +
            '<div class="card-b">' + (hist.length
              ? '<div class="timeline">' + hist.slice(0, 8).map(function (h) {
                  return '<div class="tl-item t-violet"><span class="tl-dot"></span><div class="tl-main"><div class="tl-head"><span class="tl-title">' + U.esc(h.rev || '') + ' • ' + U.esc(h.reason || '') + '</span><span class="tl-time">' + U.esc(h.at || '') + '</span></div><div class="tl-desc">' + U.esc((h.changes || []).join(' • ')) + ' — ' + U.esc(h.author || '') + '</div></div></div>';
                }).join('') + '</div>'
              : '<p class="small muted">Edite os parâmetros da ficha para registrar automaticamente o histórico De → Para.</p>') + '</div></div>' +
        '</div>' +
      '</div>';
  }

  function openRunModal(sheet) {
    const s = Store.state, m = Store.machine(sheet.machineId) || {};
    const causes = D.variationCauses || [], defects = D.defectTypes || [];
    const body =
      '<div class="form-grid cols-2f">' +
        '<div class="field"><label>Data *</label><input class="input" id="runDate" type="date" value="' + U.todayISO() + '" /></div>' +
        '<div class="field"><label>Turno</label><select class="select" id="runShift"><option>1º Turno</option><option>2º Turno</option><option>3º Turno</option></select></div>' +
        '<div class="field"><label>OP</label><input class="input mono" id="runOp" value="' + U.esc(m.op || '') + '" /></div>' +
        '<div class="field"><label>Operador / Regulador</label><input class="input" id="runOperator" value="' + U.esc(Store.session ? Store.session.operatorName : '') + '" /></div>' +
        '<div class="field"><label>Setup (min)</label><input class="input mono" id="runSetup" type="number" value="' + U.esc(sheet.targetSetupMin) + '" /></div>' +
        '<div class="field"><label>Ciclo real (s) *</label><input class="input mono" id="runCycle" type="number" step="0.1" value="' + U.esc(sheet.targetCycleSec) + '" /></div>' +
        '<div class="field"><label>Peso real (g) *</label><input class="input mono" id="runWeight" type="number" step="0.1" value="' + U.esc(sheet.partWeightG) + '" /></div>' +
        '<div class="field"><label>Refugo (%)</label><input class="input mono" id="runScrap" type="number" step="0.01" value="0" /></div>' +
        '<div class="field"><label>Causa da variação</label><select class="select" id="runCause">' + causes.map(function (c) { return '<option>' + U.esc(c) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Defeito observado</label><select class="select" id="runDefect">' + defects.map(function (d) { return '<option>' + U.esc(d) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field full"><label>Observações</label><textarea class="textarea" id="runNotes" rows="2"></textarea></div>' +
      '</div>';
    U.modal({
      title: 'Registrar Rodada — ' + sheet.id, sub: sheet.pieceName + ' • ' + sheet.machineId, icon: 'history', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Salvar Rodada</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const g = function (q) { return el.querySelector(q).value; };
          const run = {
            id: Store.nextId('RUN-', s.runs, 3), sheetId: sheet.id, machineId: sheet.machineId,
            opNumber: g('#runOp').trim(), date: g('#runDate') || U.todayISO(), shift: g('#runShift'),
            operator: g('#runOperator').trim() || 'Regulador', setupMinutes: U.num(g('#runSetup')),
            actualCycleSec: U.num(g('#runCycle')), actualWeightG: U.num(g('#runWeight')),
            scrapPct: U.num(g('#runScrap')), cause: g('#runCause'), defect: g('#runDefect'), notes: g('#runNotes').trim()
          };
          U.closeModal(true);
          s.runs.unshift(run);
          Cloud.pushFichaRun(run);
          Store.commit();
          U.toast('Rodada ' + run.id + ' salva!', 'ok');
        });
      }
    });
  }

  App.buildFichaHTML = function (sheet) {
    const m = Store.machine(sheet.machineId) || {};
    return '<div class="a4"><div class="a4-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div class="a4-company"><strong>PLASMOTO INDÚSTRIA E COMÉRCIO</strong>Injeção de Termoplásticos • SGQ 3.0</div></div>' +
      '<h1>FICHA TÉCNICA DE PROCESSO — ' + U.esc(String(sheet.status || 'PADRÃO OURO').toUpperCase()) + '</h1>' +
      '<div class="a4-sub">' + U.esc(sheet.id) + ' • ' + U.esc(sheet.revision) + ' • ' + U.esc(sheet.machineId) + ' (' + U.esc(m.shortName || '') + ')</div>' +
      buildHMI(sheet) +
      '<div class="a4-sign"><div>Operador</div><div>Regulador / Processos</div><div>Qualidade / SGQ</div></div></div>';
  };

  V.render = function (sub) {
    if (!sub) return listHTML();
    const sh = sheetById(String(sub));
    return sh ? detailHTML(sh) : '<div class="card card-pad">' + U.empty('book', 'Ficha não encontrada', '', '<a class="btn btn-primary mt-8" href="#/ficha">Voltar</a>') + '</div>';
  };

  V.mount = function (root, sub) {
    root.addEventListener('click', function (e) {
      const vi = e.target.closest('[data-open-vi]'); if (vi) { openVideoAiModal(vi.getAttribute('data-open-vi') || 'M01'); return; }
      if (e.target.closest('[data-new-sheet]')) { openSheetEditorModal(null, Store.state.ctxMachineId !== 'all' ? Store.state.ctxMachineId : 'M01'); return; }
      const nsm = e.target.closest('[data-new-sheet-m]'); if (nsm) { e.stopPropagation(); openSheetEditorModal(null, nsm.getAttribute('data-new-sheet-m')); return; }
      const es = e.target.closest('[data-edit-sheet]'); if (es) { const sh = sheetById(es.getAttribute('data-edit-sheet')); if (sh) openSheetEditorModal(sh); return; }
      const ps = e.target.closest('[data-print-sheet]'); if (ps) { const sh = sheetById(ps.getAttribute('data-print-sheet')); if (sh) U.printHTML('Ficha ' + sh.id, App.buildFichaHTML(sh)); return; }
      const row = e.target.closest('[data-goto-sheet]'); if (row) { App.go('#/ficha/' + row.getAttribute('data-goto-sheet')); return; }
      if (e.target.closest('[data-export-sheets]')) {
        U.csv('plasmoto-fichas-' + U.todayISO() + '.csv', ['ID', 'Máquina', 'Peça', 'Nome', 'Molde', 'Ciclo(s)', 'Setup(min)', 'Status'],
          Store.state.sheets.map(function (sh) { return [sh.id, sh.machineId, sh.pieceCode, sh.pieceName, sh.moldCode, sh.targetCycleSec, sh.targetSetupMin, sh.status]; }));
        return;
      }
      if (sub) {
        const sh = sheetById(String(sub)); if (!sh) return;
        if (e.target.closest('[data-edit-cur]')) { openSheetEditorModal(sh); return; }
        if (e.target.closest('[data-add-run]')) { openRunModal(sh); return; }
        if (e.target.closest('[data-print-ficha]')) { U.printHTML('Ficha ' + sh.id, App.buildFichaHTML(sh)); return; }
        const dr = e.target.closest('[data-del-run]');
        if (dr) {
          const rid = dr.getAttribute('data-del-run');
          Store.state.runs = Store.state.runs.filter(function (x) { return x.id !== rid; });
          Cloud.deleteFichaRun(rid); Store.commit(); U.toast('Rodada excluída.', 'ok');
        }
      }
    });
  };

  App.openVideoAiModal = openVideoAiModal;
  App.register(V);
})();
