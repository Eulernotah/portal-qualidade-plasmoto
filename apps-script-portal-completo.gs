/**
 * ============================================================================
 * PLASMOTO — APPS SCRIPT COMPLETO SGQ 2.0 + FERRAMENTARIA + BACKUP TRIMESTRAL
 * ============================================================================
 * Planilha Oficial: 10DThjOm7E27Wts6kgSdUhC9qyJdHrfy1c2OQGWU8SsA
 *
 * O QUE ESTE SCRIPT RESOLVE:
 * 1) ?action=summary -> retorna JSON leve com Estado_Maquinas, Status_Moinhos,
 *    Laudos_Emitidos, Registros_RNC, Gestao_Moldes_OS e Gestao_Moldes_Mov
 *    (elimina o gargalo de baixar 4x a aba apontamentorespostas a cada 30s).
 * 2) Sincroniza em nuvem as OS e Movimentacoes da Ferramentaria (fim da
 *    dependencia exclusiva do localStorage do navegador).
 * 3) Backup & Arquivamento Trimestral Seguro (executarBackupTrimestralPlasmoto):
 *    - NUNCA apaga nada sem antes criar a copia completa e verificar a gravacao
 *      em uma nova planilha na pasta "Backups_Portal_Plasmoto" no Google Drive.
 *    - Arquiva APENAS registros de "apontamentorespostas" com mais de 90 dias,
 *      mantendo os ultimos 90 dias + Estado_Maquinas + Laudos + RNC + Moldes
 *      + Fichas Tecnicas 100% intactos na planilha viva!
 *
 * COMO IMPLANTAR:
 * 1. Abra a planilha -> Extensoes -> Apps Script.
 * 2. Substitua o codigo antigo por este arquivo e salve (Ctrl+S).
 * 3. Clique em "Implantar" -> "Gerenciar implantacoes" -> lapis (Editar)
 *    -> Versao: "Nova versao" -> "Implantar".
 *    (Executar como: Eu | Quem pode acessar: Qualquer pessoa)
 * 4. Para ativar o Backup Trimestral Automatico:
 *    - Selecione a funcao "instalarGatilhoBackupTrimestral" no topo e clique em
 *      "Executar" (conceda a permissao do Google Drive/Planilhas uma unica vez).
 *    - Para testar sem apagar nada, execute "simularBackupTrimestralPlasmoto".
 * ============================================================================
 */

var PLASMOTO_SHEET_ID = '10DThjOm7E27Wts6kgSdUhC9qyJdHrfy1c2OQGWU8SsA';
var TAB_APONTAMENTOS = 'apontamentorespostas';
var TAB_ESTADO = 'Estado_Maquinas';
var TAB_LAUDOS = 'Laudos_Emitidos';
var TAB_RNC = 'Registros_RNC';
var TAB_MOINHOS = 'Status_Moinhos';
var TAB_MOLDES_OS = 'Gestao_Moldes_OS';
var TAB_MOLDES_MOV = 'Gestao_Moldes_Mov';
var TAB_LOG_BACKUPS = 'Log_Backups';
var TAB_ANALISTA_IA = 'Analista_IA_Log';
var BACKUP_FOLDER_NAME = 'Backups_Portal_Plasmoto';
var RETENTION_DAYS = 90;

function getSS_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PLASMOTO_SHEET_ID);
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length) {
      sh.appendRow(headers);
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function ensureAllTabs_(ss) {
  var shEst = ensureSheet_(ss, TAB_ESTADO, [
    'MaquinaID','OP','Peca','Descricao','Meta','Prod','Refugo','MP','PesoG',
    'Beneficiamento','Status','WorkflowStage','BloqueadaSGQ','MotivoBloqueio',
    'UltimoOperador','Moinho','ParadasJSON','OpHistoryJSON','AtualizadoEm',
    'PopVideoChoice','PopDisplayMode','Molde','ProdEstimadaDia',
    'SetupFimAt','RegulagemInicioAt','EsperaRegMin'
  ]);
  // Garante compatibilidade com planilhas antigas de 23 colunas sem mover dados
  if (shEst && shEst.getLastColumn() < 26) {
    shEst.getRange(1, 24, 1, 3).setValues([['SetupFimAt','RegulagemInicioAt','EsperaRegMin']]);
  }
  ensureSheet_(ss, TAB_LAUDOS, [
    'LaudoID','Data','Hora','MaquinaID','MaquinaNome','OP','Peca','Descricao',
    'Meta','Prod','Refugo','RefugoPct','ParadasMin','MP','PesoG','Beneficiamento',
    'Responsavel','Status','JSON_Completo'
  ]);
  ensureSheet_(ss, TAB_RNC, [
    'RncID','Data','Hora','Setor','MaquinaID','MaquinaNome','OP','Peca','MP',
    'Qtd','Gravidade','Status','Descricao','Contencao','Causa','Responsavel'
  ]);
  ensureSheet_(ss, TAB_MOLDES_OS, ['OsID','Molde','Tipo','Status','LockMold','DataHora','JSON_Completo']);
  ensureSheet_(ss, TAB_MOLDES_MOV, ['DataHora','Molde','Tipo','De','Para','Responsavel','Obs']);
  ensureSheet_(ss, TAB_LOG_BACKUPS, ['DataExecucao','Modo','LinhasArquivadas','LinhasMantidas','NomeBackup','LinkDrive']);
  ensureSheet_(ss, TAB_ANALISTA_IA, ['DataHora','Tipo','Maquina','OP','Responsavel','Risco','Origem','Titulo','Notificacao','Acao','Dica','TelegramEnviado']);
}

// ==================== GET (?action=summary | ?action=backupStatus) ====================
function doGet(e) {
  try {
    var action = e && e.parameter ? String(e.parameter.action || '') : '';
    if (action === 'summary') {
      return jsonOut_(buildSummaryPayload_());
    }
    if (action === 'backupStatus') {
      return jsonOut_(simularBackupTrimestralPlasmoto());
    }
    return jsonOut_({
      ok: true,
      service: 'Portal Qualidade Plasmoto SGQ 2.0',
      version: '2.1-cloud-backup',
      hint: 'Use ?action=summary ou ?action=backupStatus'
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function buildSummaryPayload_() {
  var ss = getSS_();
  ensureAllTabs_(ss);

  // 1) Estado_Maquinas
  var estadoMaquinas = [];
  var shEst = ss.getSheetByName(TAB_ESTADO);
  var estVals = shEst.getDataRange().getValues();
  for (var i = 1; i < estVals.length; i++) {
    var r = estVals[i];
    if (!r[0]) continue;
    var paradas = [], hist = [];
    try { if (r[16]) paradas = JSON.parse(String(r[16])); } catch (e1) {}
    try { if (r[17]) hist = JSON.parse(String(r[17])); } catch (e2) {}
    estadoMaquinas.push({
      id: String(r[0]), op: String(r[1] || ''), peca: String(r[2] || ''),
      descricao: String(r[3] || ''), meta: Number(r[4] || 0), prod: Number(r[5] || 0),
      refugo: Number(r[6] || 0), mp: String(r[7] || ''), pesoG: Number(r[8] || 0),
      beneficiamento: String(r[9] || 'Produto Final'), status: String(r[10] || 'Conforme'),
      workflowStage: String(r[11] || 'LIBERADA'), lastOperator: String(r[14] || ''),
      moinho: String(r[15] || ''), paradasTurno: paradas, opHistory: hist,
      lastUpdate: String(r[18] || ''), popVideoChoice: String(r[19] || ''),
      popDisplayMode: String(r[20] || ''), molde: String(r[21] || ''),
      prodEstimadaDia: Number(r[22] || 0),
      setupFimAt: String(r[23] || ''),
      regulagemInicioAt: String(r[24] || ''),
      esperaRegMin: Number(r[25] || 0)
    });
  }

  // 2) Status_Moinhos
  var moinhos = {};
  var shM = ss.getSheetByName(TAB_MOINHOS);
  if (shM) {
    var mVals = shM.getDataRange().getValues();
    for (var mIdx = 1; mIdx < mVals.length; mIdx++) {
      var label = String(mVals[mIdx][1] || '');
      var mt = label.match(/(\d+)/);
      if (mt) {
        var mid = 'M' + ('0' + mt[1]).slice(-2);
        moinhos[mid] = String(mVals[mIdx][3] || mVals[mIdx][4] || '');
      }
    }
  }

  // 3) Laudos_Emitidos (ultimos 80)
  var laudos = [];
  var shL = ss.getSheetByName(TAB_LAUDOS);
  var lVals = shL.getDataRange().getValues();
  for (var li = Math.max(1, lVals.length - 80); li < lVals.length; li++) {
    if (lVals[li][18]) {
      try { laudos.push(JSON.parse(String(lVals[li][18]))); } catch (eL) {}
    }
  }
  laudos.reverse();

  // 4) Registros_RNC (ultimos 80)
  var rncs = [];
  var shR = ss.getSheetByName(TAB_RNC);
  var rVals = shR.getDataRange().getValues();
  for (var ri = Math.max(1, rVals.length - 80); ri < rVals.length; ri++) {
    var rr = rVals[ri];
    if (!rr[0]) continue;
    rncs.push({
      id: String(rr[0]), data: String(rr[1] || ''), hora: String(rr[2] || ''),
      setor: String(rr[3] || 'Injeção Termoplástica'), maquinaId: rr[4] ? String(rr[4]) : null,
      maquinaNome: String(rr[5] || ''), op: String(rr[6] || ''), peca: String(rr[7] || ''),
      mp: String(rr[8] || ''), qtd: Number(rr[9] || 0), gravidade: String(rr[10] || 'Média'),
      status: String(rr[11] || 'Aberta'), descricao: String(rr[12] || ''),
      contencao: String(rr[13] || ''), causa: String(rr[14] || ''),
      responsavel: String(rr[15] || 'Qualidade / SGQ')
    });
  }
  rncs.reverse();

  // 5) Ferramentaria: OS e Movimentacoes
  var moldesOs = [];
  var shOs = ss.getSheetByName(TAB_MOLDES_OS);
  var osVals = shOs.getDataRange().getValues();
  for (var oi = 1; oi < osVals.length; oi++) {
    if (osVals[oi][6]) {
      try { moldesOs.push(JSON.parse(String(osVals[oi][6]))); } catch (eO) {}
    }
  }

  var moldesMovs = [];
  var shMov = ss.getSheetByName(TAB_MOLDES_MOV);
  var movVals = shMov.getDataRange().getValues();
  for (var vi = Math.max(1, movVals.length - 150); vi < movVals.length; vi++) {
    var mv = movVals[vi];
    if (!mv[1]) continue;
    moldesMovs.push({
      dataHora: String(mv[0] || ''), molde: String(mv[1] || ''), tipo: String(mv[2] || ''),
      de: String(mv[3] || ''), para: String(mv[4] || ''),
      responsavel: String(mv[5] || ''), obs: String(mv[6] || '')
    });
  }
  moldesMovs.reverse();

  // 6) Ultimo log de backup
  var lastBackup = null;
  var shBk = ss.getSheetByName(TAB_LOG_BACKUPS);
  if (shBk && shBk.getLastRow() >= 2) {
    var bkRow = shBk.getRange(shBk.getLastRow(), 1, 1, 6).getValues()[0];
    lastBackup = {
      data: String(bkRow[0]), modo: String(bkRow[1]),
      arquivadas: Number(bkRow[2] || 0), mantidas: Number(bkRow[3] || 0),
      nome: String(bkRow[4] || ''), link: String(bkRow[5] || '')
    };
  }

  // 7) Analista de Qualidade IA (ultimas 80 analises + config compartilhada)
  var aiInsights = [];
  var shAi = ss.getSheetByName(TAB_ANALISTA_IA);
  if (shAi && shAi.getLastRow() >= 2) {
    var aiVals = shAi.getDataRange().getValues();
    for (var ai = Math.max(1, aiVals.length - 80); ai < aiVals.length; ai++) {
      var ar = aiVals[ai];
      if (!ar[7]) continue;
      var isoStr = String(ar[0] || '');
      var dObj = isoStr ? new Date(isoStr) : null;
      var validD = dObj && !isNaN(dObj.getTime());
      aiInsights.push({
        id: 'ai-cld-' + ai + '-' + (validD ? dObj.getTime() : ai),
        ts: validD ? dObj.getTime() : Date.now(),
        data: validD ? Utilities.formatDate(dObj, 'America/Sao_Paulo', 'yyyy-MM-dd') : '',
        hora: validD ? Utilities.formatDate(dObj, 'America/Sao_Paulo', 'HH:mm') : '',
        tipo: String(ar[1] || 'SISTEMA'),
        maquina: String(ar[2] || ''),
        op: String(ar[3] || ''),
        responsavel: String(ar[4] || ''),
        actorRole: String(ar[4] || ''),
        risco: String(ar[5] || 'baixo'),
        origem: String(ar[6] || 'regra'),
        titulo: String(ar[7] || ''),
        notificacao: String(ar[8] || ''),
        acao: String(ar[9] || ''),
        dica: String(ar[10] || ''),
        telegramEnviado: Boolean(ar[11])
      });
    }
    aiInsights.reverse();
  }
  var props = PropertiesService.getScriptProperties();
  var aiConfig = {
    mode: String(props.getProperty('AI_MODE') || 'quality_only'),
    aiEnabled: String(props.getProperty('AI_ENABLED') || 'true') !== 'false',
    telegramCritico: String(props.getProperty('AI_TELEGRAM_CRITICO') || 'true') !== 'false'
  };

  return {
    ok: true,
    syncedAt: new Date().toISOString(),
    estadoMaquinas: estadoMaquinas,
    moinhos: moinhos,
    laudos: laudos,
    rncs: rncs,
    moldesOs: moldesOs,
    moldesMovs: moldesMovs,
    lastBackup: lastBackup,
    aiInsights: aiInsights,
    aiConfig: aiConfig
  };
}

// ==================== POST (Portal SGQ + Ferramentaria) ====================
function doPost(e) {
  var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  var data;
  try {
    data = JSON.parse(raw);
  } catch (eParse) {
    return jsonOut_({ ok: false, error: 'JSON invalido' });
  }
  var action = String(data.action || '');

  // Executa chamadas externas de IA/Telegram FORA do LockService para nao travar apontamentos simultaneos
  if (action === 'analyzeEvent' && data.event) {
    try {
      return jsonOut_(handleAnalyzeEvent_(data));
    } catch (eAi) {
      return jsonOut_({ ok: false, error: String(eAi) });
    }
  }

  if (action === 'saveAiConfig' && data.config) {
    try {
      var pAi = PropertiesService.getScriptProperties();
      if (data.config.mode) pAi.setProperty('AI_MODE', data.config.mode === 'all_roles' ? 'all_roles' : 'quality_only');
      if (data.config.aiEnabled !== undefined) pAi.setProperty('AI_ENABLED', String(Boolean(data.config.aiEnabled)));
      if (data.config.telegramCritico !== undefined) pAi.setProperty('AI_TELEGRAM_CRITICO', String(Boolean(data.config.telegramCritico)));
      return jsonOut_({ ok: true, action: action });
    } catch (eCfg) {
      return jsonOut_({ ok: false, error: String(eCfg) });
    }
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    var ss = getSS_();
    ensureAllTabs_(ss);

    if (action === 'syncEstadoMaquina' && data.id) {
      var shEst = ss.getSheetByName(TAB_ESTADO);
      var rowEst = [
        String(data.id), String(data.op || ''), String(data.peca || ''), String(data.descricao || ''),
        Number(data.meta || 0), Number(data.prod || 0), Number(data.refugo || 0),
        String(data.mp || ''), Number(data.pesoG || 0), String(data.beneficiamento || 'Produto Final'),
        String(data.status || 'Conforme'), String(data.workflowStage || 'LIBERADA'),
        Boolean(data.bloqueadaSgq), String(data.motivoBloqueio || ''),
        String(data.lastOperator || ''), String(data.moinho || ''),
        JSON.stringify(data.paradasTurno || []), JSON.stringify(data.opHistory || []),
        new Date().toISOString(), String(data.popVideoChoice || ''),
        String(data.popDisplayMode || ''), String(data.molde || ''),
        Number(data.prodEstimadaDia || 0),
        String(data.setupFimAt || ''),
        String(data.regulagemInicioAt || ''),
        Number(data.esperaRegMin || 0)
      ];
      upsertByCol1_(shEst, String(data.id), rowEst);
      return jsonOut_({ ok: true, action: action, id: data.id });
    }

    if ((action === 'saveLaudo' || action === 'emitirLaudo') && data.laudo && data.laudo.id) {
      var l = data.laudo;
      var shL = ss.getSheetByName(TAB_LAUDOS);
      upsertByCol1_(shL, String(l.id), [
        String(l.id), String(l.data || ''), String(l.hora || ''), String(l.maquinaId || ''),
        String(l.maquinaNome || ''), String(l.op || ''), String(l.peca || ''), String(l.descricao || ''),
        Number(l.meta || 0), Number(l.prod || 0), Number(l.refugo || 0), Number(l.refugoPct || 0),
        Number(l.paradasMin || 0), String(l.mp || ''), Number(l.pesoG || 0),
        String(l.beneficiamento || ''), String(l.responsavel || ''), String(l.status || 'Emitido'),
        JSON.stringify(l)
      ]);
      return jsonOut_({ ok: true, action: action, id: l.id });
    }

    if ((action === 'saveRnc' || action === 'registrarRnc') && data.rnc && data.rnc.id) {
      var r = data.rnc;
      var shR = ss.getSheetByName(TAB_RNC);
      upsertByCol1_(shR, String(r.id), [
        String(r.id), String(r.data || ''), String(r.hora || ''), String(r.setor || 'Injeção Termoplástica'),
        String(r.maquinaId || ''), String(r.maquinaNome || ''), String(r.op || ''), String(r.peca || ''),
        String(r.mp || ''), Number(r.qtd || 0), String(r.gravidade || 'Média'), String(r.status || 'Aberta'),
        String(r.descricao || ''), String(r.contencao || ''), String(r.causa || ''), String(r.responsavel || '')
      ]);
      return jsonOut_({ ok: true, action: action, id: r.id });
    }

    if (action === 'syncMoldesOs' && Array.isArray(data.osList)) {
      var shOs = ss.getSheetByName(TAB_MOLDES_OS);
      for (var i = 0; i < data.osList.length; i++) {
        var o = data.osList[i];
        if (!o || !o.id) continue;
        upsertByCol1_(shOs, String(o.id), [
          String(o.id), String(o.molde || ''), String(o.tipo || ''), String(o.status || ''),
          Boolean(o.lockMold), String(o.dataHora || ''), JSON.stringify(o)
        ]);
      }
      return jsonOut_({ ok: true, action: action, count: data.osList.length });
    }

    if (action === 'syncMoldesMovs' && Array.isArray(data.movs)) {
      var shMov = ss.getSheetByName(TAB_MOLDES_MOV);
      var existingKeys = {};
      var curMovs = shMov.getDataRange().getValues();
      for (var j = 1; j < curMovs.length; j++) {
        existingKeys[curMovs[j][0] + '|' + curMovs[j][1] + '|' + curMovs[j][4]] = true;
      }
      var added = 0;
      for (var k = data.movs.length - 1; k >= 0; k--) {
        var mv = data.movs[k];
        if (!mv || !mv.molde) continue;
        var key = mv.dataHora + '|' + mv.molde + '|' + mv.para;
        if (!existingKeys[key]) {
          shMov.appendRow([mv.dataHora || '', mv.molde || '', mv.tipo || '', mv.de || '', mv.para || '', mv.responsavel || '', mv.obs || '']);
          existingKeys[key] = true;
          added++;
        }
      }
      return jsonOut_({ ok: true, action: action, added: added });
    }

    // Fallback: gravacao padrao de apontamento na aba apontamentorespostas
    var shAp = ss.getSheetByName(TAB_APONTAMENTOS);
    if (shAp && (data.maquina || data.op || data.peca)) {
      shAp.appendRow([
        new Date(), data.data || '', data.horario || '', data.maquina || '',
        data.inspetor || data.operador || '', data.op || '', data.peca || '',
        Number(data.meta || 0), Number(data.prod || 0), Number(data.refugo || 0),
        data.motivoRefugo || '', Number(data.paradaMin || 0), data.motivoParada || '',
        '', '', '', '', '', data.observacao || '', data.status || ''
      ]);
    }
    return jsonOut_({ ok: true, action: action || 'appendApontamento' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (eRel) {}
  }
}

// ==================== ANALISTA DE QUALIDADE IA (MULTI-IA FAILOVER + TELEGRAM) ====================
function parseAiJson_(text) {
  if (!text) return null;
  var clean = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  try {
    var obj = JSON.parse(clean);
    if (obj && obj.acao && obj.dica) return obj;
  } catch (e) {
    var s = clean.indexOf('{'), f = clean.lastIndexOf('}');
    if (s >= 0 && f > s) {
      try {
        var sub = JSON.parse(clean.slice(s, f + 1));
        if (sub && sub.acao && sub.dica) return sub;
      } catch (e2) {}
    }
  }
  return null;
}

function callGeminiInteractions_(apiKey, model, sysPrompt, prompt, diagErrors) {
  var payload = {
    model: model,
    input: prompt,
    system_instruction: sysPrompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          risco: { type: 'string', enum: ['baixo', 'medio', 'alto', 'critico'] },
          titulo: { type: 'string', description: 'Titulo curto (max 65 caracteres)' },
          notificacao: { type: 'string', description: 'Resumo objetivo do que aconteceu e do risco' },
          acao: { type: 'string', description: '1 a 2 acoes praticas imediatas para a equipe' },
          dica: { type: 'string', description: '1 dica tecnica util de prevencao ou boa pratica' }
        },
        required: ['risco', 'titulo', 'notificacao', 'acao', 'dica']
      }
    }
  };
  var resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    if (diagErrors) diagErrors.push(model + ': HTTP ' + code + ' ' + String(resp.getContentText() || '').slice(0, 140));
    return null;
  }
  var body = JSON.parse(resp.getContentText() || '{}');
  var steps = body.steps || [];
  for (var i = steps.length - 1; i >= 0; i--) {
    if (steps[i] && steps[i].type === 'model_output' && Array.isArray(steps[i].content)) {
      var parts = [];
      for (var j = 0; j < steps[i].content.length; j++) {
        if (steps[i].content[j] && steps[i].content[j].type === 'text') {
          parts.push(String(steps[i].content[j].text || ''));
        }
      }
      if (parts.length) return parseAiJson_(parts.join(''));
    }
  }
  if (diagErrors) diagErrors.push(model + ': sem JSON valido no retorno');
  return null;
}

function callOpenAiCompat_(url, apiKey, model, sysPrompt, prompt, extraHeaders, diagErrors) {
  var headers = { Authorization: 'Bearer ' + apiKey };
  if (extraHeaders) {
    for (var k in extraHeaders) headers[k] = extraHeaders[k];
  }
  var payload = {
    model: model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: sysPrompt + ' Responda APENAS um objeto JSON valido com as chaves: risco ("baixo"|"medio"|"alto"|"critico"), titulo, notificacao, acao, dica.' },
      { role: 'user', content: prompt }
    ]
  };
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    if (diagErrors) diagErrors.push(model + ': HTTP ' + code + ' ' + String(resp.getContentText() || '').slice(0, 140));
    return null;
  }
  var body = JSON.parse(resp.getContentText() || '{}');
  var msg = body && body.choices && body.choices[0] && body.choices[0].message ? body.choices[0].message.content : '';
  var parsed = parseAiJson_(msg);
  if (!parsed && diagErrors) diagErrors.push(model + ': sem JSON valido');
  return parsed;
}

function handleAnalyzeEvent_(data) {
  var props = PropertiesService.getScriptProperties();
  var geminiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  var groqKey = String(props.getProperty('GROQ_API_KEY') || '').trim();
  var groqModel = String(props.getProperty('GROQ_MODEL') || 'llama-3.3-70b-versatile').trim();
  var openRouterKey = String(props.getProperty('OPENROUTER_API_KEY') || '').trim();
  var openRouterModel = String(props.getProperty('OPENROUTER_MODEL') || 'openrouter/free').trim();
  var tgToken = String(props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim();
  var tgChatId = String(props.getProperty('TELEGRAM_CHAT_ID') || '').trim();
  var diagErrors = [];

  var evt = data.event || {};
  var ctx = data.context || null;
  var draft = data.localDraft || {};
  var analysis = null;
  var origem = 'regra';

  var sysPrompt = 'Especialista senior em injecao plastica (PC, PMMA, ABS, PP, PA), SGQ, SMED e defeitos de processo na Plasmoto. Seja objetivo, pratico e nunca invente dados nao informados.';
  var prompt = [
    'Voce e o Analista de Qualidade IA da Plasmoto (injecao plastica de pecas de motocicleta).',
    'Analise o evento abaixo e responda SOMENTE em JSON em portugues brasileiro claro e direto.',
    'Adapte o tom a quem executou a acao (operador: simples e pratico; regulador: tecnico de parametros; trocador: SMED e checklist; qualidade: rastreabilidade e causa raiz).',
    '',
    'EVENTO:', JSON.stringify(evt),
    'CONTEXTO DA MAQUINA:', JSON.stringify(ctx || {}),
    'ANALISE PRELIMINAR (regra local):', JSON.stringify(draft)
  ].join('\n');

  // Fila automatica de failover entre IAs gratuitas configuradas
  var providers = [];
  if (geminiKey) {
    providers.push({ id: 'gemini', run: function () { return callGeminiInteractions_(geminiKey, 'gemini-helium', sysPrompt, prompt, diagErrors); } });
    providers.push({ id: 'gemini-lite', run: function () { return callGeminiInteractions_(geminiKey, 'gemini-3.1-flash-lite', sysPrompt, prompt, diagErrors); } });
  }
  if (groqKey) {
    providers.push({ id: 'groq', run: function () { return callOpenAiCompat_('https://api.groq.com/openai/v1/chat/completions', groqKey, groqModel, sysPrompt, prompt, null, diagErrors); } });
  }
  if (openRouterKey) {
    providers.push({ id: 'openrouter', run: function () { return callOpenAiCompat_('https://openrouter.ai/api/v1/chat/completions', openRouterKey, openRouterModel, sysPrompt, prompt, { 'HTTP-Referer': 'https://eulernotah.github.io/portal-qualidade-plasmoto/', 'X-Title': 'Plasmoto SGQ 3.0' }, diagErrors); } });
  }

  for (var p = 0; p < providers.length; p++) {
    try {
      var res = providers[p].run();
      if (res && res.acao && res.dica) {
        analysis = res;
        origem = providers[p].id;
        break;
      }
    } catch (eProv) {
      diagErrors.push(providers[p].id + ': ' + String(eProv).slice(0, 120));
    }
  }

  if (!analysis) {
    analysis = {
      risco: String(draft.risco || 'baixo'),
      titulo: String(draft.titulo || 'Evento analisado'),
      notificacao: String(draft.notificacao || evt.detalhes || ''),
      acao: String(draft.acao || 'Acompanhar proximo ciclo.'),
      dica: String(draft.dica || '')
    };
  }

  var telegramSent = false;
  var shouldTg = data.telegramCritico !== false && (analysis.risco === 'critico' || analysis.risco === 'alto');
  if (shouldTg && tgToken && tgChatId) {
    try {
      var msg = [
        'ALERTA SGQ PLASMOTO [' + String(analysis.risco || '').toUpperCase() + ']',
        analysis.titulo,
        '',
        (evt.maquina ? 'Maquina: ' + evt.maquina + ' | ' : '') + (evt.op ? 'OP: ' + evt.op + ' | ' : '') + 'Resp: ' + (evt.responsavel || ''),
        'Evento: ' + analysis.notificacao,
        'Acao: ' + analysis.acao,
        'Dica: ' + analysis.dica,
        'Origem: ' + origem
      ].join('\n');

      var tgResp = UrlFetchApp.fetch('https://api.telegram.org/bot' + encodeURIComponent(tgToken) + '/sendMessage', {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ chat_id: tgChatId, text: msg }),
        muteHttpExceptions: true
      });
      telegramSent = tgResp.getResponseCode() >= 200 && tgResp.getResponseCode() < 300;
    } catch (eTg) {
      telegramSent = false;
    }
  }

  // Lock rapido APENAS para gravar a linha no log da planilha
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(6000);
    var ss = getSS_();
    var shAi = ensureSheet_(ss, TAB_ANALISTA_IA, ['DataHora','Tipo','Maquina','OP','Responsavel','Risco','Origem','Titulo','Notificacao','Acao','Dica','TelegramEnviado']);
    shAi.appendRow([
      new Date().toISOString(), String(evt.tipo || ''), String(evt.maquina || ''),
      String(evt.op || ''), String(evt.responsavel || ''), String(analysis.risco || ''),
      origem, String(analysis.titulo || ''), String(analysis.notificacao || ''),
      String(analysis.acao || ''), String(analysis.dica || ''), telegramSent
    ]);
  } catch (eLog) {
    // Nao falha o retorno se o log nao puder ser gravado
  } finally {
    try { lock.releaseLock(); } catch (eRel) {}
  }

  return {
    ok: true,
    origem: origem,
    analysis: analysis,
    telegramSent: telegramSent,
    diagnostics: {
      geminiKeySet: Boolean(geminiKey),
      openRouterKeySet: Boolean(openRouterKey),
      groqKeySet: Boolean(groqKey),
      telegramSet: Boolean(tgToken && tgChatId),
      errors: diagErrors
    }
  };
}

function upsertByCol1_(sheet, id, rowValues) {
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) {
        sheet.getRange(i + 2, 1, 1, rowValues.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

// ============================================================================
// BACKUP & ARQUIVAMENTO TRIMESTRAL SEGURO (ZERO PERDA + ZERO LENTIDAO)
// ============================================================================
function getOrCreateBackupFolder_() {
  var folders = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(BACKUP_FOLDER_NAME);
}

/**
 * MODO SIMULACAO (SOMENTE LEITURA): nao altera nem apaga nada!
 * Mostra exatamente quantas linhas seriam arquivadas (> 90 dias) e mantidas.
 */
function simularBackupTrimestralPlasmoto() {
  var ss = getSS_();
  var shAp = ss.getSheetByName(TAB_APONTAMENTOS);
  if (!shAp) return { ok: false, error: 'Aba ' + TAB_APONTAMENTOS + ' nao encontrada.' };

  var vals = shAp.getDataRange().getValues();
  var cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);

  var toArchive = 0;
  var toKeep = 0;
  for (var i = 1; i < vals.length; i++) {
    var dt = vals[i][0] instanceof Date ? vals[i][0] : new Date(vals[i][0]);
    if (!isNaN(dt.getTime()) && dt < cutoff) toArchive++;
    else toKeep++;
  }

  var res = {
    ok: true,
    modo: 'SIMULACAO (nenhum dado alterado)',
    dataCorte90Dias: cutoff.toISOString().slice(0, 10),
    totalLinhasAtuais: Math.max(0, vals.length - 1),
    linhasParaArquivarNoDrive: toArchive,
    linhasQuePermanecemAtivas: toKeep,
    abasIntactasSempre: [TAB_ESTADO, TAB_LAUDOS, TAB_RNC, TAB_MOINHOS, TAB_MOLDES_OS, TAB_MOLDES_MOV, 'Fichas_Tecnicas', 'Fichas_OPs']
  };
  Logger.log(JSON.stringify(res, null, 2));
  return res;
}

/**
 * EXECUCAO REAL DO BACKUP TRIMESTRAL:
 * 1) Cria copia completa da planilha inteira na pasta Backups_Portal_Plasmoto no Drive.
 * 2) Confirma que o arquivo de backup existe e tem o mesmo numero de linhas.
 * 3) SOMENTE APOS confirmacao, remove da aba ativa "apontamentorespostas" as linhas
 *    com mais de 90 dias — mantendo sempre os ultimos 90 dias + todas as outras abas intactas!
 */
function executarBackupTrimestralPlasmoto() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getSS_();
    ensureAllTabs_(ss);
    var folder = getOrCreateBackupFolder_();

    var now = new Date();
    var q = Math.floor(now.getMonth() / 3) + 1;
    var stamp = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    var backupName = 'Backup_Trimestral_Plasmoto_' + now.getFullYear() + '_T' + q + '_' + stamp;

    // 1) Copia de seguranca integral da planilha inteira (todas as abas!)
    var origFile = DriveApp.getFileById(ss.getId());
    var backupFile = origFile.makeCopy(backupName, folder);
    var backupSs = SpreadsheetApp.openById(backupFile.getId());

    var shAp = ss.getSheetByName(TAB_APONTAMENTOS);
    var shApBackup = backupSs.getSheetByName(TAB_APONTAMENTOS);
    var totalOrig = shAp ? shAp.getLastRow() : 0;
    var totalBk = shApBackup ? shApBackup.getLastRow() : 0;

    // Verificacao de integridade: so limpa linhas antigas se o backup tiver 100% das linhas!
    if (!shAp || totalBk < totalOrig) {
      throw new Error('Falha na verificacao de integridade do backup. Nenhuma linha foi removida.');
    }

    // 2) Filtra apontamentorespostas: mantem cabecalho + ultimos 90 dias
    var vals = shAp.getDataRange().getValues();
    var cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);

    var header = vals[0];
    var keepRows = [];
    var archivedCount = 0;
    for (var i = 1; i < vals.length; i++) {
      var dt = vals[i][0] instanceof Date ? vals[i][0] : new Date(vals[i][0]);
      if (!isNaN(dt.getTime()) && dt < cutoff) {
        archivedCount++;
      } else {
        keepRows.push(vals[i]);
      }
    }

    // 3) Compacta aba ativa apenas se houver linhas > 90 dias para arquivar
    if (archivedCount > 0) {
      shAp.clearContents();
      var finalData = [header].concat(keepRows);
      shAp.getRange(1, 1, finalData.length, header.length).setValues(finalData);
    }

    // 4) Grava log auditavel na aba Log_Backups
    var shLog = ss.getSheetByName(TAB_LOG_BACKUPS);
    shLog.appendRow([
      now.toISOString(),
      'AUTOMATICO_90D',
      archivedCount,
      keepRows.length,
      backupName,
      backupFile.getUrl()
    ]);

    return {
      ok: true,
      backupName: backupName,
      backupUrl: backupFile.getUrl(),
      archivedRows: archivedCount,
      keptRows: keepRows.length
    };
  } finally {
    try { lock.releaseLock(); } catch (eRel) {}
  }
}

/**
 * INSTALA O GATILHO AUTOMATICO (rode uma unica vez no Apps Script):
 * Executa no dia 1 de cada mes as 03:00 da manha — e so realiza o backup/compactacao
 * nos meses de fechamento trimestral (Janeiro, Abril, Julho e Outubro)!
 */
function verificarEExecutarBackupTrimestral() {
  var mes = new Date().getMonth() + 1; // 1=Jan, 4=Abr, 7=Jul, 10=Out
  if (mes === 1 || mes === 4 || mes === 7 || mes === 10) {
    return executarBackupTrimestralPlasmoto();
  }
  return { ok: true, skipped: true, motivo: 'Mes ' + mes + ' nao e fechamento de trimestre (Jan/Abr/Jul/Out).' };
}

function instalarGatilhoBackupTrimestral() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'verificarEExecutarBackupTrimestral') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('verificarEExecutarBackupTrimestral')
    .timeBased()
    .onMonthDay(1)
    .atHour(3)
    .create();
  Logger.log('Gatilho trimestral instalado com sucesso (dia 1 de Jan/Abr/Jul/Out as 03h).');
}
