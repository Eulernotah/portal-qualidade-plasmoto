/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — views-sistema.js
   Nuvem (Modo Teste Seguro vs Gravação Produção), Status dos 4 Backends,
   PINs Oficiais (Qualidade, Liderança, Trocador, Regulador) e Backup JSON
   ========================================================================== */
(function () {
  'use strict';
  const V = { id: 'sistema', label: 'Sistema', crumb: 'Administração', title: 'Sistema, Nuvem & Backup', icon: 'database' };

  function stBadge(st) {
    if (st === 'ok') return '<span class="badge b-ok"><span class="dot"></span>Conectado</span>';
    if (st === 'syncing') return '<span class="badge b-info">Sincronizando…</span>';
    if (st === 'offline') return '<span class="badge b-warn">Offline / Local</span>';
    return '<span class="badge b-slate">Aguardando</span>';
  }

  V.render = function () {
    const s = Store.state, cfg = s.config, writeOn = Cloud.canWrite(), cs = Cloud.status;
    const sched = Store.shiftSchedule ? Store.shiftSchedule(cfg.holidayWeek) : { minutes: 570, label: 'Segunda a Quinta', matutino: '07:30 às 17:00', vespertino: '12:00 às 21:30', holidayWeek: false };
    return '' +
      '<div class="page-head"><div><h1>Sistema, Nuvem &amp; Backup</h1><p class="lead">Controle o modo de teste seguro, sincronize os 4 backends oficiais (Google Sheets + Supabase), gerencie PINs e faça backups JSON.</p></div>' +
        '<div class="page-actions"><button class="btn" type="button" data-sys="sync-now">' + U.icon('refresh') + 'Sincronizar Tudo Agora</button><button class="btn btn-primary" type="button" data-sys="export">' + U.icon('download') + 'Baixar Backup JSON</button></div></div>' +
      '<div class="card card-pad mb-16" style="border-color:' + (writeOn ? (cs.portal === 'ok' && cs.portalMachinesCount === 0 ? 'var(--warn)' : 'var(--ok)') : 'var(--warn)') + '">' +
        '<div class="row between wrap gap-12">' +
          '<div class="grow"><div class="row gap-8 wrap mb-4"><span class="badge ' + (writeOn ? 'b-ok' : 'b-warn') + '">' + (writeOn ? 'PRODUÇÃO — GRAVAÇÃO NA NUVEM ATIVA' : 'SOMENTE LOCAL — GRAVAÇÃO NA NUVEM DESLIGADA') + '</span>' +
            (cs.portal === 'ok' && cs.portalMachinesCount === 0 ? '<span class="badge b-warn">PLANILHA VAZIA (0 MÁQUINAS)</span>' : (cs.portal === 'ok' && cs.portalMachinesCount > 0 ? '<span class="badge b-ok">' + cs.portalMachinesCount + ' MÁQUINAS NA NUVEM</span>' : '')) + '</div>' +
            '<strong>' + (writeOn ? 'Alterações são enviadas em tempo real para o Google Sheets e Supabase da Plasmoto.' : 'ATENÇÃO: alterações feitas neste navegador NÃO estão sendo enviadas para o celular ou outros PCs.') + '</strong>' +
            '<p class="small muted mt-4">' + (cs.portal === 'ok' && cs.portalMachinesCount === 0
              ? 'A aba Estado_Maquinas na nuvem está vazia. Use o botão "Subir estado deste PC para a nuvem" abaixo para enviar todas as 11 máquinas, laudos, RNCs e moldes de uma vez.'
              : 'Para sincronizar o estado real deste PC com a planilha e o celular, clique em "Subir estado deste PC para a nuvem".') + '</p></div>' +
          '<div class="row wrap gap-8">' +
            '<button class="btn btn-primary" type="button" id="btnSysPushAll" data-sys="push-all">' + U.icon('upload') + 'Subir estado deste PC para a nuvem</button>' +
            '<button class="btn ' + (writeOn ? 'btn-warn' : 'btn-ok') + '" type="button" data-sys="toggle-write">' + U.icon(writeOn ? 'lock' : 'cloud') + (writeOn ? 'Pausar Gravação na Nuvem' : 'Ativar Gravação na Nuvem') + '</button>' +
          '</div>' +
        '</div>' +
        '<div id="sysPushProgress" class="small muted mt-8 hidden"></div>' +
      '</div>' +
      '<div class="grid cols-2 mb-16">' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('cloud') + 'Conexão com os 4 Backends Oficiais</h3><p class="card-sub">Os mesmos endpoints do portal online já integrados.</p></div></div>' +
          '<div class="card-b"><div class="list">' +
            '<div class="list-row"><div class="list-main"><div class="list-title">Portal SGQ + Ferramentaria (Apps Script)</div><div class="list-sub">Estado_Maquinas, Laudos, RNC, OS e Movimentações</div></div>' + stBadge(cs.portal) + '</div>' +
            '<div class="list-row"><div class="list-main"><div class="list-title">Ficha Técnica Digital (Apps Script)</div><div class="list-sub">Fichas_Tecnicas e Fichas_OPs</div></div>' + stBadge(cs.fichas) + '</div>' +
            '<div class="list-row"><div class="list-main"><div class="list-title">Central da Qualidade (Supabase)</div><div class="list-sub">OEE, Ishikawa, Pareto, 5 Porquês, 5W2H, CEP, FMEA, GUT</div></div>' + stBadge(cs.central) + '</div>' +
            '<div class="list-row"><div class="list-main"><div class="list-title">Controle de Borras — Novo Ciclo (Supabase + Forms)</div><div class="list-sub">borras_apontamentos (' + (s.borrasCloud || []).length + ' registros lidos)</div></div>' + stBadge(cs.borras) + '</div>' +
          '</div>' +
          (s.lastBackupInfo ? '<div class="alert ok mt-12 small">' + U.icon('check-circle') + '<div><strong>Último Backup Trimestral (Drive):</strong> ' + U.esc(s.lastBackupInfo.nome) + ' (' + U.esc(s.lastBackupInfo.data) + ')</div></div>' : '') +
        '</div></div>' +
        '<div class="card"><div class="card-h"><div><h3 class="card-title">' + U.icon('database') + 'Backup &amp; Restauração Local</h3></div></div><div class="card-b"><div class="stack gap-10">' +
          '<button class="btn w-100" type="button" data-sys="export">' + U.icon('download') + 'Exportar Backup Completo (.json)</button>' +
          '<input type="file" id="sysImportFile" accept=".json,application/json" hidden />' +
          '<button class="btn w-100" type="button" data-sys="import">' + U.icon('upload') + 'Importar / Restaurar Backup (.json)</button>' +
          '<button class="btn btn-danger w-100" type="button" data-sys="reset">' + U.icon('rotate') + 'Resetar Dados Locais (Padrão + Ler Nuvem)</button>' +
        '</div></div></div>' +
      '</div>' +
      '<div class="card mb-16"><div class="card-h"><div><h3 class="card-title">' + U.icon('sliders') + 'Parâmetros &amp; Códigos PIN de Acesso</h3><p class="card-sub">Qualidade &amp; Liderança têm acesso irrestrito e visualizam todos os códigos abaixo.</p></div>' +
        '<div class="row gap-8"><button class="btn btn-sm" type="button" data-sys="view-pins">' + U.icon('eye') + 'Abrir Cola de PINs</button><button class="btn btn-sm btn-primary" type="button" data-sys="save-config">' + U.icon('save') + 'Salvar</button></div></div>' +
        '<div class="card-b"><div class="form-grid cols-3f">' +
          '<div class="field"><label>Limite de refugo (%)</label><input class="input mono" id="sysRefugo" type="number" step="0.1" value="' + U.esc(cfg.refugoLimitPct) + '" /></div>' +
          '<div class="field"><label>Turno planejado (min)</label><input class="input mono" id="sysTurno" type="number" value="' + U.esc(cfg.shiftMinutes) + '" /></div>' +
          '<div class="field"><label>Empresa</label><input class="input" id="sysShop" value="' + U.esc(cfg.shop) + '" /></div>' +
        '</div>' +
        '<div class="card-soft mt-12">' +
          '<div class="row between wrap gap-12">' +
            '<div>' +
              '<strong style="font-size:13px">Jornada dos Turnos — Matutino &amp; Vespertino</strong>' +
              '<div class="small muted mt-4">' +
                '<strong>Seg–Qui:</strong> Matutino <code>07:30–17:00</code> • Vespertino <code>12:00–21:30</code> (<strong>570 min</strong>)<br/>' +
                '<strong>Sexta normal:</strong> Matutino <code>07:30–16:30</code> • Vespertino <code>12:00–21:00</code> (<strong>540 min</strong>)<br/>' +
                '<strong>Sexta c/ feriado na semana:</strong> Matutino sai às <code>17:00</code> • Vespertino sai às <code>21:30</code> (<strong>570 min</strong>)' +
              '</div>' +
              '<div class="small mt-6"><span class="badge b-brand">Hoje: ' + U.esc(sched.label) + '</span> <span class="badge b-ok mono">' + sched.matutino + ' / ' + sched.vespertino + ' (' + sched.minutes + ' min)</span></div>' +
            '</div>' +
            '<div class="stack gap-8" style="min-width:240px">' +
              '<label class="row gap-8" style="cursor:pointer;font-size:12.5px;font-weight:650">' +
                '<input type="checkbox" id="sysHolidayWeek"' + (cfg.holidayWeek ? ' checked' : '') + ' style="width:16px;height:16px" />' +
                '<span>Há feriado no meio desta semana</span>' +
              '</label>' +
              '<div class="row wrap gap-6">' +
                '<button class="btn btn-sm" type="button" data-sys-shift="570">Seg–Qui (570m)</button>' +
                '<button class="btn btn-sm" type="button" data-sys-shift="540">Sexta (540m)</button>' +
                '<button class="btn btn-sm" type="button" data-sys-shift="570h">Sexta c/ feriado (570m)</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid cols-3f mt-12">' +
          '<div class="field"><label>PIN Qualidade &amp; Liderança (Irrestrito)</label><input class="input mono" id="sysPinQ" value="' + U.esc(cfg.pinQuality || '9999') + '" /></div>' +
          '<div class="field"><label>PIN Regulador &amp; Trocador de Molde</label><input class="input mono" id="sysPinR" value="' + U.esc(cfg.pinRegulador || '5555') + '" /></div>' +
          '<div class="field"><label>PIN Ferramentaria</label><input class="input mono" id="sysPinF" value="' + U.esc(cfg.pinFerramentaria || '1212') + '" /></div>' +
          '<div class="field"><label>PIN Controle de Borras</label><input class="input mono" id="sysPinB" value="' + U.esc(cfg.pinBorras || '1313') + '" /></div>' +
          '<div class="field"><label>PIN Passagem de Turno</label><input class="input mono" id="sysPinP" value="' + U.esc(cfg.pinPassagem || '1414') + '" /></div>' +
        '</div>' +
        '<hr class="divider" />' +
        '<div class="lbl mb-8">Códigos PIN dos Operadores por Máquina (M01–M11)</div>' +
        '<div class="form-grid cols-3f">' + s.machines.map(function (m) {
          return '<div class="field"><label>' + U.esc(m.id + ' — ' + m.shortName.split(' (')[0]) + '</label><input class="input mono" data-mpin="' + m.id + '" value="' + U.esc(m.pin || '') + '" /></div>';
        }).join('') + '</div></div></div>';
  };

  function syncParamsToV2(cfg) {
    try {
      const raw = localStorage.getItem('plasmoto_sgq_state_v10');
      if (!raw) return;
      const v2 = JSON.parse(raw);
      if (!v2 || typeof v2 !== 'object') return;
      v2.refugoLimitPct = Number(cfg.refugoLimitPct) || 2.5;
      v2.shiftMinutes = Number(cfg.shiftMinutes) || 570;
      v2.holidayWeek = Boolean(cfg.holidayWeek);
      localStorage.setItem('plasmoto_sgq_state_v10', JSON.stringify(v2));
    } catch (e) {}
  }

  V.mount = function (root) {
    const fileInp = root.querySelector('#sysImportFile');
    if (fileInp) fileInp.addEventListener('change', function () {
      const f = fileInp.files && fileInp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = function () { try { Store.importJSON(String(r.result || '')); U.toast('Backup restaurado!', 'ok'); } catch (e) { U.toast(e.message, 'err'); } };
      r.readAsText(f, 'utf-8'); fileInp.value = '';
    });
    root.addEventListener('click', function (e) {
      const shBtn = e.target.closest('[data-sys-shift]');
      if (shBtn) {
        const mode = shBtn.getAttribute('data-sys-shift');
        const cfg = Store.state.config;
        if (mode === '540') { cfg.shiftMinutes = 540; cfg.holidayWeek = false; }
        else if (mode === '570h') { cfg.shiftMinutes = 570; cfg.holidayWeek = true; }
        else { cfg.shiftMinutes = 570; cfg.holidayWeek = false; }
        Store.commit();
        syncParamsToV2(cfg);
        U.toast('Turno atualizado para ' + cfg.shiftMinutes + ' min' + (cfg.holidayWeek ? ' (sexta c/ feriado na semana).' : '.'), 'ok');
        return;
      }
      const b = e.target.closest('[data-sys]'); if (!b) return;
      const act = b.getAttribute('data-sys');
      if (act === 'sync-now') Cloud.syncAll(false);
      else if (act === 'push-all') {
        const s = Store.state;
        const nM = (s.machines || []).length;
        const nL = Math.min((s.laudos || []).length, 80);
        const nR = Math.min((s.rncs || []).length, 80);
        const nO = (s.moldOs || []).length;
        const nV = Math.min((s.moldMovements || []).length, 50);
        const msg = 'Isso vai enviar o estado atual salvo neste PC para o Google Sheets oficial: ' +
          nM + ' máquinas, ' + nL + ' laudos, ' + nR + ' RNCs, ' + nO + ' OS e ' + nV + ' movimentações de moldes.' +
          (Cloud.canWrite() ? '' : ' A gravação na nuvem também será ativada automaticamente.');
        U.confirm({ title: 'Subir estado deste PC para a nuvem?', text: msg, ok: 'Subir agora' }).then(function (ok) {
          if (!ok) return;
          if (!Cloud.canWrite()) {
            Store.state.config.cloudWriteEnabled = true;
            Store.commit();
            Cloud.updateUI();
          }
          const btn = root.querySelector('#btnSysPushAll');
          const prog = root.querySelector('#sysPushProgress');
          if (btn) btn.disabled = true;
          if (prog) { prog.classList.remove('hidden'); prog.textContent = 'Iniciando envio para a nuvem…'; }
          Cloud.pushAllLocalState(function (p) {
            const el = root.querySelector('#sysPushProgress');
            if (el) { el.classList.remove('hidden'); el.textContent = p.label + ' (' + p.done + '/' + p.total + ')'; }
          }).then(function (res) {
            if (res && res.ok) {
              const confirmTxt = res.cloudCount > 0
                ? ('Nuvem confirmada com ' + res.cloudCount + ' máquina(s) em Estado_Maquinas!')
                : ('Envio disparado (' + res.sent + '/' + res.total + '). Aguarde alguns segundos e clique em Sincronizar Tudo Agora para confirmar no celular.');
              U.toast(confirmTxt, res.cloudCount > 0 ? 'ok' : 'info');
            } else {
              U.toast('Não foi possível subir o estado para a nuvem. Verifique a conexão e tente novamente.', 'err');
            }
          });
        });
      }
      else if (act === 'export') { U.download('plasmoto-sgq3-backup-' + U.todayISO() + '.json', Store.exportJSON(), 'application/json'); U.toast('Backup JSON gerado.', 'ok'); }
      else if (act === 'import') { if (fileInp) fileInp.click(); }
      else if (act === 'toggle-write') {
        const next = !Store.state.config.cloudWriteEnabled;
        if (next) {
          U.confirm({ title: 'Ativar gravação real na nuvem?', text: 'A partir de agora, apontamentos, laudos, RNCs, moldes, fichas e borras feitos aqui serão gravados no Google Sheets e Supabase oficiais da Plasmoto.', ok: 'Ativar Produção' }).then(function (ok) {
            if (!ok) return;
            Store.state.config.cloudWriteEnabled = true; Store.commit(); Cloud.updateUI(); U.toast('Gravação na nuvem ativada!', 'ok');
          });
        } else {
          Store.state.config.cloudWriteEnabled = false; Store.commit(); Cloud.updateUI(); U.toast('Modo Teste Seguro reativado (grava apenas local).', 'info');
        }
      } else if (act === 'view-pins') {
        App.openPinsDirectoryModal();
      } else if (act === 'save-config') {
        const cfg = Store.state.config;
        cfg.refugoLimitPct = U.num(root.querySelector('#sysRefugo').value);
        cfg.shiftMinutes = Math.round(U.num(root.querySelector('#sysTurno').value)) || 570;
        const holEl = root.querySelector('#sysHolidayWeek');
        if (holEl) cfg.holidayWeek = Boolean(holEl.checked);
        cfg.shop = root.querySelector('#sysShop').value.trim() || cfg.shop;
        cfg.pinQuality = root.querySelector('#sysPinQ').value.trim() || '9999';
        cfg.pinLideranca = cfg.pinQuality;
        cfg.pinRegulador = root.querySelector('#sysPinR').value.trim() || '5555';
        cfg.pinTrocador = cfg.pinRegulador;
        cfg.pinFerramentaria = root.querySelector('#sysPinF').value.trim() || '1212';
        cfg.pinBorras = root.querySelector('#sysPinB').value.trim() || '1313';
        cfg.pinPassagem = root.querySelector('#sysPinP').value.trim() || '1414';
        U.$$('[data-mpin]', root).forEach(function (inp) {
          const m = Store.machine(inp.getAttribute('data-mpin'));
          if (m && inp.value.trim()) m.pin = inp.value.trim();
        });
        Store.commit(); syncParamsToV2(cfg); U.toast('Configurações e códigos PIN salvos!', 'ok');
      } else if (act === 'reset') {
        U.confirm({ title: 'Resetar cache local?', text: 'Os dados locais serão limpos e recarregados da nuvem.', ok: 'Resetar', danger: true }).then(function (ok) {
          if (!ok) return;
          Store.reset(); Cloud.syncAll(false);
        });
      }
    });
  };

  App.register(V);
})();
