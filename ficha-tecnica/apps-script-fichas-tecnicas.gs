/**
 * ============================================================================
 * PLASMOTO — MÓDULO APPS SCRIPT PARA FICHA TÉCNICA DIGITAL (M01–M11)
 * ============================================================================
 * NÃO ALTERA NENHUMA ABA EXISTENTE DA PLANILHA!
 * Cria automaticamente apenas 2 novas abas na sua planilha atual:
 *   1) "Fichas_Tecnicas" (receitas completas + histórico De -> Para)
 *   2) "Fichas_OPs"      (diário de OPs, desvios, setup, refugo e causas)
 *
 * COMO ATIVAR (2 MINUTOS):
 * 1. Abra sua Planilha Google -> Extensões -> Apps Script.
 * 2. Crie um novo arquivo de script (+) chamado "FichasTecnicas" e cole TODO este código.
 * 3. No seu arquivo principal (Código.gs), adicione:
 *
 *    a) Logo no início de doGet(e):
 *       var ftdGet = handleFichaTecnicaGet(e);
 *       if (ftdGet) return ftdGet;
 *
 *    b) Logo após fazer o JSON.parse(e.postData.contents) no doPost(e):
 *       var ftdPost = handleFichaTecnicaPost(data);
 *       if (ftdPost) return ftdPost;
 *
 * 4. Clique em "Implantar" -> "Gerenciar implantações" -> Editar -> Nova versão -> Implantar.
 *    (Mantém a MESMA URL do WebApp que o Portal já usa!)
 * ============================================================================
 */

var FTD_SHEET_FICHAS = 'Fichas_Tecnicas';
var FTD_SHEET_OPS = 'Fichas_OPs';

function ftdEnsureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var shF = ss.getSheetByName(FTD_SHEET_FICHAS);
  if (!shF) {
    shF = ss.insertSheet(FTD_SHEET_FICHAS);
    shF.appendRow([
      'ID', 'Codigo', 'Maquina', 'Peca', 'Descricao', 'Molde',
      'Status', 'Revisao', 'CicloS', 'SetupMin', 'AtualizadoEm', 'Autor', 'JSON_Completo'
    ]);
    shF.setFrozenRows(1);
  }

  var shO = ss.getSheetByName(FTD_SHEET_OPS);
  if (!shO) {
    shO = ss.insertSheet(FTD_SHEET_OPS);
    shO.appendRow([
      'ID', 'FichaID', 'Maquina', 'OP', 'Data', 'Turno', 'Operador', 'LoteMP',
      'SetupMin', 'CicloS', 'PressaoPicoBar', 'VelPico', 'Recalque1Bar',
      'ResfriamentoS', 'TempBicoC', 'TempMoldeC', 'AlmofadaMm', 'PesoG',
      'RefugoPct', 'Causa', 'Defeito', 'Observacoes', 'JSON_Completo'
    ]);
    shO.setFrozenRows(1);
  }

  return { shF: shF, shO: shO };
}

function ftdJsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Chame no início do seu doGet(e):
 *   var ftdGet = handleFichaTecnicaGet(e);
 *   if (ftdGet) return ftdGet;
 */
function handleFichaTecnicaGet(e) {
  var action = e && e.parameter ? String(e.parameter.action || '') : '';
  if (action !== 'fichasList') return null;

  try {
    var tabs = ftdEnsureSheets_();
    var sheetsArr = [];
    var runsArr = [];

    var fVals = tabs.shF.getDataRange().getValues();
    for (var i = 1; i < fVals.length; i++) {
      var rawJson = fVals[i][12];
      if (rawJson) {
        try {
          sheetsArr.push(JSON.parse(String(rawJson)));
        } catch (err1) {}
      }
    }

    var oVals = tabs.shO.getDataRange().getValues();
    for (var j = 1; j < oVals.length; j++) {
      var rawRun = oVals[j][22];
      if (rawRun) {
        try {
          runsArr.push(JSON.parse(String(rawRun)));
        } catch (err2) {}
      }
    }

    return ftdJsonOut_({
      ok: true,
      syncedAt: new Date().toISOString(),
      sheets: sheetsArr,
      runs: runsArr
    });
  } catch (err) {
    return ftdJsonOut_({ ok: false, error: String(err) });
  }
}

/**
 * Chame no seu doPost(e), logo após: var data = JSON.parse(e.postData.contents);
 *   var ftdPost = handleFichaTecnicaPost(data);
 *   if (ftdPost) return ftdPost;
 */
function handleFichaTecnicaPost(data) {
  if (!data || !data.action) return null;
  var action = String(data.action);

  if (
    action !== 'saveFichaTecnica' &&
    action !== 'deleteFichaTecnica' &&
    action !== 'saveFichaOp' &&
    action !== 'deleteFichaOp'
  ) {
    return null;
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var tabs = ftdEnsureSheets_();

    if (action === 'saveFichaTecnica' && data.sheet && data.sheet.id) {
      var s = data.sheet;
      var rowData = [
        String(s.id),
        String(s.code || ''),
        String(s.machineId || ''),
        String(s.pieceCode || ''),
        String(s.pieceName || ''),
        String(s.moldCode || ''),
        String(s.status || ''),
        String(s.revision || ''),
        Number(s.targetCycleSec || 0),
        Number(s.targetSetupMin || 0),
        String(s.updatedAt || ''),
        String(s.author || ''),
        JSON.stringify(s)
      ];
      ftdUpsertById_(tabs.shF, String(s.id), rowData);
      return ftdJsonOut_({ ok: true, action: action, id: s.id });
    }

    if (action === 'deleteFichaTecnica' && data.id) {
      ftdDeleteById_(tabs.shF, String(data.id));
      return ftdJsonOut_({ ok: true, action: action, id: data.id });
    }

    if (action === 'saveFichaOp' && data.run && data.run.id) {
      var r = data.run;
      var runRow = [
        String(r.id),
        String(r.sheetId || ''),
        String(r.machineId || ''),
        String(r.opNumber || ''),
        String(r.date || ''),
        String(r.shift || ''),
        String(r.operator || ''),
        String(r.mpLot || ''),
        Number(r.setupMinutes || 0),
        Number(r.actualCycleSec || 0),
        Number(r.actualPeakPressureBar || 0),
        Number(r.actualInjSpeedPeak || 0),
        Number(r.actualHolding1Bar || 0),
        Number(r.actualCoolingSec || 0),
        Number(r.actualNozzleTempC || 0),
        Number(r.actualMoldTempC || 0),
        Number(r.actualCushionMm || 0),
        Number(r.actualWeightG || 0),
        Number(r.scrapPct || 0),
        String(r.cause || ''),
        String(r.defect || ''),
        String(r.notes || ''),
        JSON.stringify(r)
      ];
      ftdUpsertById_(tabs.shO, String(r.id), runRow);
      return ftdJsonOut_({ ok: true, action: action, id: r.id });
    }

    if (action === 'deleteFichaOp' && data.id) {
      ftdDeleteById_(tabs.shO, String(data.id));
      return ftdJsonOut_({ ok: true, action: action, id: data.id });
    }

    return ftdJsonOut_({ ok: false, error: 'Payload inválido para ' + action });
  } catch (err) {
    return ftdJsonOut_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (eRel) {}
  }
}

function ftdUpsertById_(sheet, id, rowValues) {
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

function ftdDeleteById_(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === id) {
      sheet.deleteRow(i + 2);
    }
  }
}
