/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — actions.js
   Login por PIN (Tablets + Qualidade/Liderança), RNC, Laudo A4 e POP + Vídeo
   ========================================================================== */
(function () {
  'use strict';
  const D = window.PLASMOTO_DATA;

  const TIP_LABELS = {
    umidade: 'Umidade / estrias prateadas',
    falha: 'Falha de preenchimento (peça curta)',
    rebarba: 'Rebarba excessiva',
    contaminacao: 'Contaminação / mancha / ponto preto',
    trinca: 'Trinca ou quebra na desmoldagem',
    metalizacao: 'Falha após metalização'
  };

  function machineOptions(selected) {
    return '<option value="">Selecione a injetora…</option>' + Store.state.machines.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === selected ? ' selected' : '') + '>' + m.id + ' — ' + U.esc(m.shortName) + '</option>';
    }).join('');
  }

  /* ======================================================================
     LISTA DE CÓDIGOS PIN (EXCLUSIVO QUALIDADE & LIDERANÇA)
     ====================================================================== */
  App.openPinsDirectoryModal = function () {
    if (!Store.isFullAccess()) {
      U.toast('Somente Qualidade e Liderança podem consultar a tabela de PINs.', 'warn');
      return;
    }
    const s = Store.state, cfg = s.config;
    const roleRows = [
      { perfil: 'Qualidade & Liderança', pin: cfg.pinQuality || '9999', escopo: 'Acesso irrestrito a todas as abas, funções, aprovações e códigos PIN' },
      { perfil: 'Regulador de Processo', pin: cfg.pinRegulador || '5555', escopo: 'Fábrica (Etapa 2/3 CLP + Try-Out), Fichas Técnicas + IA e Moldes (abrir OS)' },
      { perfil: 'Trocador de Molde', pin: cfg.pinTrocador || cfg.pinRegulador || '5555', escopo: 'Fábrica (Etapa 1/3 Setup), Moldes (montagem + abrir OS para Ferramentaria)' },
      { perfil: 'Ferramentaria', pin: cfg.pinFerramentaria || '1212', escopo: 'Gestão completa de Moldes (302), Etiquetas, Prateleiras, OS e Movimentações' },
      { perfil: 'Controle de Borras', pin: cfg.pinBorras || '1313', escopo: 'Apontamento de Borra/Pó, Etiqueta, WhatsApp e Acompanhar/Fechar Novo Ciclo' },
      { perfil: 'Passagem de Turno', pin: cfg.pinPassagem || '1414', escopo: 'Painel integrado de Passagem de Turno e conferência do turno' }
    ];
    const machCards = s.machines.map(function (m) {
      return '<div class="pin-dir-card">' +
        '<div><strong class="mono">' + U.esc(m.id) + '</strong><span>' + U.esc(m.shortName) + '</span></div>' +
        '<span class="badge lg b-brand mono">' + U.esc(m.pin || '—') + '</span>' +
      '</div>';
    }).join('');

    const body =
      '<div class="alert info mb-12">' + U.icon('shield') + '<div><strong>Consulta rápida de PINs (exclusivo Qualidade &amp; Liderança):</strong> esta tela nunca aparece para visitantes nem para operadores.</div></div>' +
      '<div class="lbl mb-8">Perfis de Equipe &amp; Funções</div>' +
      '<div class="tbl-wrap mb-16"><table class="tbl compact"><thead><tr><th>Perfil / Função</th><th>PIN</th><th>Acesso liberado</th></tr></thead><tbody>' +
        roleRows.map(function (r) {
          return '<tr><td><strong>' + U.esc(r.perfil) + '</strong></td><td><span class="badge lg b-ok mono">' + U.esc(r.pin) + '</span></td><td class="small muted">' + U.esc(r.escopo) + '</td></tr>';
        }).join('') +
      '</tbody></table></div>' +
      '<div class="lbl mb-8">Operadores por Injetora (M01–M11 — cada operador loga somente na sua máquina)</div>' +
      '<div class="pin-dir-grid">' + machCards + '</div>';

    U.modal({
      title: 'Códigos PIN da Fábrica — Qualidade & Liderança',
      sub: 'Referência completa de todos os códigos ativos no portal.',
      icon: 'lock', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Fechar</button>' +
        '<button class="btn" type="button" data-print-pins>' + U.icon('printer') + 'Imprimir Cola A4</button>' +
        '<button class="btn btn-primary" type="button" data-edit-pins>' + U.icon('sliders') + 'Editar PINs em Sistema</button>',
      onMount: function (el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-edit-pins]').addEventListener('click', function () { close(false); App.go('#/sistema'); });
        el.querySelector('[data-print-pins]').addEventListener('click', function () {
          const printHtml = '<div class="a4"><div class="a4-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div class="a4-company"><strong>PLASMOTO — CONTROLE INTERNO SGQ</strong>Tabela Oficial de Códigos PIN<br/>Uso exclusivo Qualidade e Liderança</div></div>' +
            '<h1>Códigos PIN — Portal SGQ Plasmoto</h1><div class="a4-sub">Emitido em ' + U.isoBR(U.todayISO()) + ' às ' + U.nowHM() + '</div>' +
            '<h2>1. Equipes e Funções</h2><table><thead><tr><th>Perfil</th><th>PIN</th><th>Escopo</th></tr></thead><tbody>' +
            roleRows.map(function (r) { return '<tr><td><b>' + U.esc(r.perfil) + '</b></td><td><b>' + U.esc(r.pin) + '</b></td><td>' + U.esc(r.escopo) + '</td></tr>'; }).join('') +
            '</tbody></table><h2>2. Operadores por Injetora (M01–M11)</h2><table><thead><tr><th>Máquina</th><th>Equipamento</th><th>PIN do Operador</th></tr></thead><tbody>' +
            s.machines.map(function (m) { return '<tr><td><b>' + U.esc(m.id) + '</b></td><td>' + U.esc(m.shortName) + '</td><td><b>' + U.esc(m.pin) + '</b></td></tr>'; }).join('') +
            '</tbody></table></div>';
          U.printHTML('Códigos PIN — Plasmoto SGQ', printHtml);
        });
      }
    });
  };

  /* ======================================================================
     LOGIN POR PIN (TECLADO TOUCH TABLET + TODOS OS PERFIS)
     ====================================================================== */
  App.openLoginModal = function (presetTarget, nextRoute) {
    const s = Store.state, cfg = s.config;
    const curSess = Store.session;
    let target = presetTarget || (curSess ? (curSess.machineId || curSess.role) : 'QUALIDADE');
    let pinBuf = '';
    let showDigits = false;

    const roles = [
      { id: 'QUALIDADE', title: 'Qualidade / Liderança', sub: 'Acesso irrestrito' },
      { id: 'REGULADOR', title: 'Regulador', sub: 'Etapa 2/3 • CLP e Fichas' },
      { id: 'TROCADOR', title: 'Trocador de Molde', sub: 'Etapa 1/3 • Setup + OS' },
      { id: 'FERRAMENTARIA', title: 'Ferramentaria', sub: 'Moldes, Prateleiras e OS' },
      { id: 'BORRAS', title: 'Controle de Borras', sub: 'Pesagem e Novo Ciclo' },
      { id: 'PASSAGEM_TURNO', title: 'Passagem de Turno', sub: 'Registro de Turno' }
    ];
    const machTargets = s.machines.map(function (m) {
      return { id: m.id, title: m.id, sub: (m.shortName || '').split(' (')[0] };
    });

    const body =
      (curSess
        ? '<div class="alert ok mb-12">' + U.icon('user') + '<div class="grow"><strong>Sessão ativa: ' + U.esc(curSess.label) + '</strong><div class="small">Você pode trocar de perfil abaixo ou sair para o modo visitante (Visão Geral).</div></div>' +
          '<button class="btn btn-sm btn-danger" type="button" id="btnModalLogout">' + U.icon('logout') + 'Deslogar</button></div>'
        : '') +
      '<div class="grid cols-2 gap-16">' +
        '<div>' +
          '<div class="field mb-12"><label for="loginName" id="loginNameLabel">Seu nome *</label><input class="input" id="loginName" placeholder="Ex.: Euler, Carlos, João…" value="' + U.esc(curSess ? curSess.operatorName : '') + '" /><span class="hint" id="loginNameHint">Obrigatório para Qualidade/Liderança, Regulador, Trocador e Operador.</span></div>' +
          '<div class="lbl mb-8">1. Selecione sua função</div>' +
          '<div class="pin-targets mb-12" id="loginRoles">' +
            roles.map(function (r) {
              return '<button type="button" class="pin-target' + (target === r.id ? ' active' : '') + '" data-target="' + r.id + '">' + U.esc(r.title) + '<small>' + U.esc(r.sub) + '</small></button>';
            }).join('') +
          '</div>' +
          '<div class="lbl mb-8">Ou posto do Operador (cada máquina tem seu PIN)</div>' +
          '<div class="pin-targets" id="loginMachines">' +
            machTargets.map(function (m) {
              return '<button type="button" class="pin-target' + (target === m.id ? ' active' : '') + '" data-target="' + m.id + '">' + U.esc(m.title) + '<small>' + U.esc(m.sub) + '</small></button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="card card-soft" style="display:flex;flex-direction:column;justify-content:center">' +
          '<div class="center"><div class="lbl">2. Digite seu PIN de 4 dígitos</div>' +
          '<div class="pin-dots" id="loginPinDots"><div class="pin-dot"></div><div class="pin-dot"></div><div class="pin-dot"></div><div class="pin-dot"></div></div>' +
          '<div class="small" id="loginPinErr" style="min-height:18px;color:var(--danger);font-weight:700"></div></div>' +
          '<div class="pin-keypad mt-8" id="loginKeypad">' +
            ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(function (d) { return '<button type="button" class="pin-key" data-k="' + d + '">' + d + '</button>'; }).join('') +
            '<button type="button" class="pin-key" data-k="clear" style="font-size:12px">Limpar</button>' +
            '<button type="button" class="pin-key" data-k="0">0</button>' +
            '<button type="button" class="pin-key" data-k="back" style="font-size:13px">⌫</button>' +
          '</div>' +
          '<div class="row between mt-12">' +
            '<button type="button" class="btn btn-xs btn-ghost" id="btnPinMask">' + U.icon('eye') + '<span>Mostrar dígitos</span></button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnPinSubmit">' + U.icon('unlock') + 'Entrar</button>' +
          '</div>' +
          '<p class="hint mt-12 center">Informe o PIN da sua função ou da sua injetora. Em caso de dúvida, solicite à Qualidade.</p>' +
        '</div>' +
      '</div>';

    U.modal({
      title: 'Acesso por PIN — Portal SGQ Plasmoto',
      sub: 'Selecione sua função ou sua injetora e informe o PIN de 4 dígitos.',
      icon: 'lock', size: 'lg', body: body, autofocus: false,
      onMount: function (el, close) {
        const nameEl = el.querySelector('#loginName');
        const nameLbl = el.querySelector('#loginNameLabel');
        const nameHint = el.querySelector('#loginNameHint');
        const errEl = el.querySelector('#loginPinErr');
        const dots = U.$$('#loginPinDots .pin-dot', el);

        function isNameRequired(t) {
          if (!t) return true;
          const up = String(t).toUpperCase();
          return up === 'QUALIDADE' || up === 'LIDERANCA' || up === 'REGULADOR' || up === 'TROCADOR' || up === 'OPERADOR' || /^M\d{2}$/.test(up);
        }
        function syncNameFieldUI() {
          const req = isNameRequired(target);
          nameEl.required = req;
          nameEl.style.borderColor = '';
          if (nameLbl) {
            nameLbl.innerHTML = req
              ? 'Seu nome * <span style="color:var(--danger);font-weight:800">(obrigatório)</span>'
              : 'Seu nome <span style="color:var(--muted);font-weight:600">(opcional)</span>';
          }
          if (nameHint) {
            nameHint.textContent = req
              ? 'Identificação obrigatória para registrar quem está operando/validando.'
              : 'Opcional para esta função — você pode informar seu nome ou entrar direto com o PIN.';
          }
        }
        syncNameFieldUI();

        function paintDots() {
          dots.forEach(function (d, i) {
            const ch = pinBuf[i];
            d.classList.toggle('filled', !!ch);
            d.textContent = ch ? (showDigits ? ch : '•') : '';
          });
        }
        function requireName(roleLabel) {
          const rawName = (nameEl.value || '').trim();
          if (rawName.length < 2) {
            errEl.textContent = 'Informe seu nome (mín. 2 letras) para entrar como ' + roleLabel + '.';
            nameEl.style.borderColor = 'var(--danger)';
            nameEl.focus();
            return '';
          }
          nameEl.style.borderColor = '';
          return rawName;
        }
        function doAuth() {
          errEl.textContent = '';
          const rawName = (nameEl.value || '').trim();
          if (pinBuf.length < 4) { errEl.textContent = 'Digite os 4 dígitos do PIN.'; return; }

          const pinQ = String(cfg.pinQuality || '9999');
          const pinL = String(cfg.pinLideranca || pinQ);
          const pinReg = String(cfg.pinRegulador || '5555');
          const pinTroc = String(cfg.pinTrocador || pinReg);
          const pinFerr = String(cfg.pinFerramentaria || '1212');
          const pinBor = String(cfg.pinBorras || '1313');
          const pinPass = String(cfg.pinPassagem || '1414');

          let sess = null;
          let dest = nextRoute || '';

          if (pinBuf === pinQ || pinBuf === pinL) {
            const nm = requireName('Qualidade / Liderança');
            if (!nm) return;
            sess = { role: 'QUALIDADE', operatorName: nm, label: nm + ' • Qualidade', machineId: null, pin: pinBuf };
            if (!dest) dest = '#/geral';
          } else if (pinBuf === pinReg || pinBuf === pinTroc) {
            if (target !== 'TROCADOR' && target !== 'REGULADOR') {
              errEl.textContent = 'Selecione "Regulador" ou "Trocador de Molde" à esquerda para usar este PIN.';
              pinBuf = ''; paintDots(); return;
            }
            const isReg = target === 'REGULADOR';
            const nm = requireName(isReg ? 'Regulador' : 'Trocador de Molde');
            if (!nm) return;
            sess = { role: isReg ? 'REGULADOR' : 'TROCADOR', operatorName: nm, label: nm + ' • ' + (isReg ? 'Regulador' : 'Trocador'), machineId: null, pin: pinBuf };
            if (!dest) dest = '#/fabrica';
          } else if (pinBuf === pinFerr) {
            const nm = rawName || 'Ferramentaria';
            sess = { role: 'FERRAMENTARIA', operatorName: nm, label: rawName ? (rawName + ' • Ferramentaria') : 'Ferramentaria', machineId: null, pin: pinBuf };
            if (!dest) dest = '#/moldes';
          } else if (pinBuf === pinBor) {
            const nm = rawName || 'Controle de Borras';
            sess = { role: 'BORRAS', operatorName: nm, label: rawName ? (rawName + ' • Borras') : 'Controle de Borras', machineId: null, pin: pinBuf };
            if (!dest) dest = '#/utilitarios/borras';
          } else if (pinBuf === pinPass) {
            const nm = rawName || 'Passagem de Turno';
            sess = { role: 'PASSAGEM_TURNO', operatorName: nm, label: rawName ? (rawName + ' • Passagem Turno') : 'Passagem de Turno', machineId: null, pin: pinBuf };
            if (!dest) dest = '#/utilitarios/passagem';
          } else {
            const m = s.machines.find(function (x) { return String(x.pin) === pinBuf; });
            if (m) {
              if (target && target.charAt(0) === 'M' && target !== m.id) {
                errEl.textContent = 'Este PIN pertence à ' + m.id + ', não à ' + target + '. Selecione ' + m.id + '.';
                pinBuf = ''; paintDots(); return;
              }
              const nm = requireName('Operador ' + m.id);
              if (!nm) return;
              sess = { role: 'OPERADOR', operatorName: nm, label: nm + ' (' + m.id + ')', machineId: m.id, pin: pinBuf };
              m.lastOperator = nm;
              Store.addOpHistory(m, 'LOGIN', 'Operador ' + nm + ' assumiu o posto ' + m.id, nm);
              Cloud.pushMachine(m);
              dest = '#/fabrica/' + m.id;
            }
          }

          if (!sess) {
            errEl.textContent = 'PIN inválido. Verifique o código com a Qualidade.';
            pinBuf = ''; paintDots(); return;
          }
          close(true);
          Store.setSession(sess);
          U.toast('Bem-vindo(a), ' + sess.label + '!', 'ok', 'Acesso liberado');
          if (dest) App.go(dest);
        }

        nameEl.addEventListener('input', function () {
          if (nameEl.value.trim().length >= 2) { nameEl.style.borderColor = ''; errEl.textContent = ''; }
        });

        el.addEventListener('click', function (e) {
          const t = e.target.closest('[data-target]');
          if (t) {
            target = t.getAttribute('data-target');
            U.$$('[data-target]', el).forEach(function (b) { b.classList.toggle('active', b === t); });
            errEl.textContent = '';
            syncNameFieldUI();
            return;
          }
          const k = e.target.closest('[data-k]');
          if (k) {
            const val = k.getAttribute('data-k');
            if (val === 'clear') pinBuf = '';
            else if (val === 'back') pinBuf = pinBuf.slice(0, -1);
            else if (pinBuf.length < 4) pinBuf += val;
            paintDots();
            if (pinBuf.length === 4) doAuth();
            return;
          }
          if (e.target.closest('#btnPinMask')) {
            showDigits = !showDigits;
            el.querySelector('#btnPinMask span').textContent = showDigits ? 'Ocultar dígitos' : 'Mostrar dígitos';
            paintDots();
            return;
          }
          if (e.target.closest('#btnPinSubmit')) { doAuth(); return; }
          if (e.target.closest('#btnModalLogout')) {
            close(false);
            Store.logout();
            U.toast('Sessão encerrada — retorno à Visão Geral sem PIN.', 'info');
            App.go('#/geral');
          }
        });

        const keyHandler = function (e) {
          if (document.activeElement === nameEl) {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (pinBuf.length === 4) doAuth();
              else nameEl.blur();
            }
            return;
          }
          if (/^\d$/.test(e.key) && pinBuf.length < 4) { pinBuf += e.key; paintDots(); if (pinBuf.length === 4) doAuth(); }
          else if (e.key === 'Backspace') { pinBuf = pinBuf.slice(0, -1); paintDots(); }
          else if (e.key === 'Enter') { e.preventDefault(); doAuth(); }
        };
        document.addEventListener('keydown', keyHandler);
        const obs = new MutationObserver(function () {
          if (!document.body.contains(el)) { document.removeEventListener('keydown', keyHandler); obs.disconnect(); }
        });
        obs.observe(document.getElementById('modalRoot'), { childList: true });
      }
    });
  };

  /* ======================================================================
     ABRIR RNC
     ====================================================================== */
  App.openRncModal = function (opts) {
    opts = opts || {};
    const ctx = Store.state.ctxMachineId !== 'all' ? Store.state.ctxMachineId : '';
    const selMachine = opts.machineId || ctx || '';
    const tipKeys = Object.keys(D.rncTips);
    const defaultGrav = opts.gravidade || 'Alta';
    const body =
      '<div class="form-grid cols-2f">' +
        '<div class="field"><label for="rncMachine">Máquina / Injetora *</label><select class="select" id="rncMachine">' + machineOptions(selMachine) + '</select></div>' +
        '<div class="field"><label for="rncTip">Dica de qualidade (preenche automaticamente)</label><select class="select" id="rncTip"><option value="">— Sem dica / preencher manualmente —</option>' +
          tipKeys.map(function (k) { return '<option value="' + k + '"' + (opts.tipo === k ? ' selected' : '') + '>' + U.esc(TIP_LABELS[k] || k) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="rncQtd">Quantidade não conforme</label><div class="input-group"><input class="input mono" id="rncQtd" type="number" min="0" step="1" value="' + U.esc(opts.qtd !== undefined ? opts.qtd : '') + '" placeholder="0" /><span class="addon">pçs</span></div></div>' +
        '<div class="field"><label for="rncGrav">Gravidade</label><select class="select" id="rncGrav">' + ['Baixa', 'Média', 'Alta', 'Crítica'].map(function (g) { return '<option' + (g === defaultGrav ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="rncSetor">Setor</label><input class="input" id="rncSetor" value="Injeção Termoplástica" /></div>' +
        '<div class="field"><label for="rncResp">Responsável</label><input class="input" id="rncResp" value="' + U.esc(Store.session ? Store.session.label : 'Qualidade / SGQ') + '" /></div>' +
        '<div class="field full"><div class="alert info" id="rncMachineInfo" style="padding:9px 11px;font-size:12.5px"></div></div>' +
        '<div class="field full"><label for="rncDesc">Descrição do problema *</label><textarea class="textarea" id="rncDesc" rows="2" placeholder="O que foi encontrado, onde e em qual condição?">' + U.esc(opts.descricao || '') + '</textarea></div>' +
        '<div class="field"><label for="rncCont">Contenção imediata</label><textarea class="textarea" id="rncCont" rows="2" placeholder="Ação de contenção já executada">' + U.esc(opts.contencao || '') + '</textarea></div>' +
        '<div class="field"><label for="rncCausa">Causa provável</label><textarea class="textarea" id="rncCausa" rows="2" placeholder="Hipótese de causa raiz">' + U.esc(opts.causa || '') + '</textarea></div>' +
      '</div>';

    U.modal({
      title: 'Abrir RNC — Não Conformidade',
      sub: 'Registre a ocorrência, segregue as peças e acione a análise.',
      icon: 'alert', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('alert') + 'Abrir RNC</button>',
      onMount: function (el, close) {
        const $ = function (s) { return el.querySelector(s); };
        const mSel = $('#rncMachine'), tipSel = $('#rncTip'), info = $('#rncMachineInfo');
        const desc = $('#rncDesc'), cont = $('#rncCont'), causa = $('#rncCausa'), qtd = $('#rncQtd');
        function refreshMachineInfo() {
          const m = Store.machine(mSel.value);
          if (!m) { info.innerHTML = U.icon('info') + ' <span>Selecione a máquina para puxar OP, peça e matéria-prima automaticamente.</span>'; return; }
          info.innerHTML = '<div><strong>' + U.esc(m.id) + ' • ' + U.esc(m.shortName) + '</strong> — OP ' + U.esc(m.op || '—') + ' • Peça ' + U.esc(m.peca || '—') + ' (' + U.esc((m.descricao || '').slice(0, 70)) + ') • ' + U.esc(m.mp || '—') + '</div>';
        }
        mSel.addEventListener('change', refreshMachineInfo);
        refreshMachineInfo();
        tipSel.addEventListener('change', function () {
          const k = tipSel.value;
          if (!k || !D.rncTips[k]) return;
          const t = D.rncTips[k];
          desc.value = t.desc || ''; cont.value = t.contencao || ''; causa.value = t.causa || '';
        });
        if (opts.tipo && D.rncTips[opts.tipo]) {
          desc.value = opts.descricao || D.rncTips[opts.tipo].desc;
          cont.value = opts.contencao || D.rncTips[opts.tipo].contencao;
          causa.value = opts.causa || D.rncTips[opts.tipo].causa;
        }
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const m = Store.machine(mSel.value);
          if (!m) { U.toast('Selecione a injetora.', 'warn'); mSel.focus(); return; }
          const descTxt = desc.value.trim();
          if (!descTxt) { U.toast('Descreva o problema encontrado.', 'warn'); desc.focus(); return; }
          const s = Store.state, year = new Date().getFullYear();
          const id = Store.nextId('RNC-' + year + '-', s.rncs, 3);
          const tipKey = tipSel.value;
          const rnc = {
            id: id, data: U.isoBR(U.todayISO()), hora: U.nowHM(), setor: $('#rncSetor').value.trim() || 'Injeção Termoplástica',
            maquinaId: m.id, maquinaNome: m.fullName || (m.id + ' — ' + m.shortName), op: m.op || '', peca: m.peca || '',
            mp: m.mp || '', qtd: Math.max(0, Math.round(U.num(qtd.value))), gravidade: $('#rncGrav').value,
            status: 'Aberta', tipo: tipKey ? (TIP_LABELS[tipKey] || tipKey) : 'Não conformidade de processo',
            descricao: descTxt, contencao: cont.value.trim(), causa: causa.value.trim(),
            responsavel: $('#rncResp').value.trim() || 'Qualidade / SGQ',
            history: [{ at: U.isoBR(U.todayISO()) + ' ' + U.nowHM(), status: 'Aberta', note: 'RNC registrada.' }]
          };
          U.closeModal(true);
          s.rncs.unshift(rnc);
          Store.addOpHistory(m, 'RNC', id + ' aberta • ' + rnc.qtd + ' pçs', rnc.responsavel);
          Store.addEvent({ tipo: 'RNC', maquina: m.id, op: rnc.op, peca: rnc.peca, detalhes: id + ' aberta • ' + rnc.qtd + ' pçs (' + rnc.tipo + ')', responsavel: rnc.responsavel });
          Cloud.pushRnc(rnc);
          Cloud.pushMachine(m);
          Store.commit();
          U.toast(id + ' aberta e vinculada à ' + m.id + '.', 'warn', 'Não conformidade registrada');
          if (typeof opts.onDone === 'function') opts.onDone(rnc);
        });
      }
    });
  };

  /* ======================================================================
     EMITIR LAUDO DE ENCERRAMENTO DE OP
     ====================================================================== */
  function calcTaxa(meta, prod, ref) {
    const base = Math.max(Number(meta) || 0, (Number(prod) || 0) + (Number(ref) || 0));
    return base > 0 ? ((Number(ref) || 0) / base) * 100 : 0;
  }

  App.openLaudoModal = function (machineId, opts) {
    opts = opts || {};
    const s = Store.state;
    const preselect = machineId || (s.ctxMachineId !== 'all' ? s.ctxMachineId : '') ||
      (s.machines.find(function (m) { return Store.awaitingLaudo(m); }) || {}).id || 'M02';
    const selM = Store.machine(preselect) || s.machines[0];
    const body =
      '<div class="form-grid cols-2f">' +
        '<div class="field"><label for="ldMachine">Máquina / Injetora *</label><select class="select" id="ldMachine">' +
          s.machines.map(function (m) { return '<option value="' + m.id + '"' + (m.id === selM.id ? ' selected' : '') + '>' + m.id + ' — ' + U.esc(m.shortName) + (Store.awaitingLaudo(m) ? ' • aguardando laudo' : '') + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="ldParecer">Parecer da Qualidade *</label><select class="select" id="ldParecer">' +
          ['Aprovado', 'Aprovado com Ressalva', 'Reprovado'].map(function (p) { return '<option>' + p + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="ldOp">OP</label><input class="input mono" id="ldOp" /></div>' +
        '<div class="field"><label for="ldPeca">Código da peça</label><input class="input mono" id="ldPeca" /></div>' +
        '<div class="field full"><label for="ldDesc">Descrição da peça</label><input class="input" id="ldDesc" /></div>' +
        '<div class="field"><label for="ldData">Data</label><input class="input" id="ldData" type="date" value="' + U.todayISO() + '" /></div>' +
        '<div class="field"><label for="ldTurno">Turno</label><select class="select" id="ldTurno"><option>1º Turno</option><option>2º Turno</option><option>3º Turno</option></select></div>' +
        '<div class="field"><label for="ldMeta">Meta da OP (pçs)</label><input class="input mono" id="ldMeta" type="number" min="0" /></div>' +
        '<div class="field"><label for="ldProd">Produzido (pçs)</label><input class="input mono" id="ldProd" type="number" min="0" /></div>' +
        '<div class="field"><label for="ldRef">Refugo (pçs)</label><input class="input mono" id="ldRef" type="number" min="0" /></div>' +
        '<div class="field"><label>Taxa de refugo apurada</label><div class="input mono" id="ldTaxa" style="display:flex;align-items:center;background:var(--surface-3);color:var(--text)">0,00%</div></div>' +
        '<div class="field"><label for="ldInsp">Inspetor / Responsável</label><input class="input" id="ldInsp" value="' + U.esc(Store.session ? Store.session.label : 'Qualidade / SGQ') + '" /></div>' +
        '<div class="field full"><label class="check"><input type="checkbox" id="ldResetForSetup" checked /> Zerar máquina e enviar para Etapa 1/3 (Aguardando Trocador de Molde) após o laudo</label></div>' +
        '<div class="field full"><label for="ldObs">Observações técnicas</label><textarea class="textarea" id="ldObs" rows="3" placeholder="Desvios, ações, segregação de refugo, condições de liberação…"></textarea></div>' +
      '</div>' +
      '<div class="alert info mt-12" id="ldInfo" style="font-size:12.5px"></div>';

    U.modal({
      title: 'Emitir Laudo de Encerramento de OP',
      sub: 'Registra o resultado oficial da OP, arquiva o laudo A4 e libera a máquina para o próximo ciclo.',
      icon: 'file', size: 'lg', body: body,
      footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>' + U.icon('save') + 'Emitir Laudo</button>',
      onMount: function (el, close) {
        const $ = function (q) { return el.querySelector(q); };
        const mSel = $('#ldMachine');
        function getM() { return Store.machine(mSel.value); }
        function recalc() {
          const t = calcTaxa(U.num($('#ldMeta').value), U.num($('#ldProd').value), U.num($('#ldRef').value));
          $('#ldTaxa').textContent = U.fmt(t, 2) + '%';
        }
        function fillFromMachine() {
          const m = getM(); if (!m) return;
          $('#ldOp').value = m.op || ''; $('#ldPeca').value = m.peca || ''; $('#ldDesc').value = m.descricao || '';
          $('#ldMeta').value = m.meta || 0; $('#ldProd').value = m.prod || 0; $('#ldRef').value = m.refugo || 0;
          $('#ldInfo').innerHTML = U.icon('info') + '<span><strong>' + m.id + ' • ' + U.esc(m.shortName) + '</strong> — Molde ' + U.esc(m.molde || '—') + ' • ' + U.esc(m.mp || '—') + '</span>';
          recalc();
        }
        ['#ldMeta', '#ldProd', '#ldRef'].forEach(function (q) { $(q).addEventListener('input', recalc); });
        mSel.addEventListener('change', fillFromMachine);
        fillFromMachine();
        el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
        el.querySelector('[data-save]').addEventListener('click', function () {
          const m = getM(); if (!m) { U.toast('Selecione a máquina.', 'warn'); return; }
          const prod = Math.round(U.num($('#ldProd').value)), ref = Math.round(U.num($('#ldRef').value));
          const meta = Math.round(U.num($('#ldMeta').value));
          const parecer = $('#ldParecer').value;
          const dataISO = $('#ldData').value || U.todayISO();
          const taxa = calcTaxa(meta, prod, ref);
          const id = Store.nextId('LD-' + new Date().getFullYear() + '-', s.laudos, 3);
          const resetForSetup = Boolean($('#ldResetForSetup').checked);
          const esperaMin = Number(m.esperaRegMin) || Store.waitRegMinutes(m) || 0;
          const laudo = {
            id: id, machineId: m.id, maquinaNome: m.shortName, op: $('#ldOp').value.trim(), peca: $('#ldPeca').value.trim(),
            descricao: $('#ldDesc').value.trim(), molde: m.molde || '', mp: m.mp || '',
            data: U.isoBR(dataISO), dataIso: dataISO, hora: U.nowHM(), turno: $('#ldTurno').value,
            meta: meta, produzido: prod, refugo: ref, paradasMin: Store.downtime(m),
            esperaRegMin: esperaMin,
            taxaRefugo: taxa, status: parecer, inspetor: $('#ldInsp').value.trim() || 'Qualidade / SGQ',
            obs: $('#ldObs').value.trim(), createdAt: Date.now()
          };
          U.closeModal(true);
          s.laudos.unshift(laudo);
          if (resetForSetup) {
            m.op = ''; m.peca = ''; m.descricao = ''; m.mp = ''; m.meta = 0; m.prod = 0; m.refugo = 0;
            m.molde = ''; m.paradasTurno = []; m.refugoLog = []; m.opHistory = []; m.prodEstimadaDia = 0;
            m.setupFimAt = ''; m.regulagemInicioAt = ''; m.esperaRegMin = 0;
            m.status = 'Aguardando Trocador'; m.workflowStage = 'AGUARDANDO_SETUP'; m.bloqueadaSgq = false;
            Store.syncMoldMountsFromMachines();
          } else {
            m.workflowStage = 'LIBERADA'; m.bloqueadaSgq = false;
          }
          m.lastUpdate = U.isoBR(dataISO) + ' ' + U.nowHM();
          Store.addEvent({ tipo: 'LAUDO', maquina: m.id, op: laudo.op, peca: laudo.peca, detalhes: id + ' emitido • ' + parecer + ' • ' + prod + ' pçs / ' + ref + ' refugo (' + U.fmt(taxa, 2) + '%)' + (resetForSetup ? ' • liberada p/ troca de molde' : ''), responsavel: laudo.inspetor });
          Cloud.pushLaudo(laudo);
          Cloud.pushMachine(m);
          Store.commit();
          U.toast(id + ' emitido para ' + m.id + '.', parecer === 'Reprovado' ? 'warn' : 'ok', 'Laudo registrado');
          if (typeof opts.onDone === 'function') opts.onDone(laudo);
        });
      }
    });
  };

  App.buildLaudoHTML = function (l) {
    const m = Store.machine(l.machineId) || {};
    const parecerCls = l.status === 'Reprovado' ? '#b91c1c' : l.status === 'Aprovado com Ressalva' ? '#b45309' : '#15803d';
    return '<div class="a4">' +
      '<div class="a4-head"><img src="assets/logo.jpg" alt="Plasmoto" /><div class="a4-company"><strong>PLASMOTO INDÚSTRIA E COMÉRCIO</strong>Injeção de Termoplásticos • Qualidade e inovação é a nossa marca<br>Sistema de Gestão da Qualidade — SGQ 3.0</div></div>' +
      '<h1>LAUDO DE ENCERRAMENTO DE ORDEM DE PRODUÇÃO</h1>' +
      '<div class="a4-sub">Documento nº ' + U.esc(l.id) + ' • Emitido em ' + U.esc(l.data) + ' às ' + U.esc(l.hora || '—') + ' • ' + U.esc(l.turno || '—') + '</div>' +
      '<h2>1. Identificação</h2>' +
      '<div class="a4-kv">' +
        '<div><span>Máquina / Injetora</span><b>' + U.esc(l.machineId || '—') + (m.shortName ? ' — ' + U.esc(m.shortName) : '') + '</b></div>' +
        '<div><span>Ordem de Produção (OP)</span><b>' + U.esc(l.op || '—') + '</b></div>' +
        '<div><span>Código da peça</span><b>' + U.esc(l.peca || '—') + '</b></div>' +
        '<div style="grid-column: span 2"><span>Descrição da peça</span><b>' + U.esc(l.descricao || '—') + '</b></div>' +
        '<div><span>Data / Turno</span><b>' + U.esc(l.data || '—') + ' • ' + U.esc(l.turno || '—') + '</b></div>' +
        '<div><span>Molde</span><b>' + U.esc(l.molde || m.molde || '—') + '</b></div>' +
        '<div style="grid-column: span 2"><span>Matéria-prima</span><b>' + U.esc(l.mp || m.mp || '—') + '</b></div>' +
        '<div><span>Inspetor / Responsável</span><b>' + U.esc(l.inspetor || 'Qualidade / SGQ') + '</b></div>' +
      '</div>' +
      '<h2>2. Resultado da produção</h2>' +
      '<table><thead><tr><th>Meta da OP (pçs)</th><th>Produzido (pçs)</th><th>Refugo (pçs)</th><th>Taxa de refugo</th><th>Saldo vs. meta</th></tr></thead>' +
      '<tbody><tr><td>' + U.fmt(l.meta, 0) + '</td><td>' + U.fmt(l.produzido, 0) + '</td><td>' + U.fmt(l.refugo, 0) + '</td><td>' + U.fmt(l.taxaRefugo, 2) + '%</td><td>' + (Number(l.produzido) - Number(l.meta) >= 0 ? '+' : '') + U.fmt(Number(l.produzido) - Number(l.meta), 0) + ' pçs</td></tr></tbody></table>' +
      '<table><thead><tr><th>Paradas totais da OP</th><th>Espera Troca → Regulador (ocioso)</th></tr></thead>' +
      '<tbody><tr><td>' + U.fmtMin(Number(l.paradasMin) || 0) + '</td><td><b>' + U.fmtMin(Number(l.esperaRegMin) || 0) + '</b></td></tr></tbody></table>' +
      '<h2>3. Parecer da Qualidade</h2>' +
      '<div class="a4-result"><span>Resultado do encerramento:</span><strong style="color:' + parecerCls + '">' + U.esc(String(l.status || '').toUpperCase()) + '</strong><span>Refugo de ' + U.fmt(l.refugo, 0) + ' pçs (' + U.fmt(l.taxaRefugo, 2) + '%)</span></div>' +
      '<h2>4. Observações técnicas</h2>' +
      '<div class="a4-note">' + U.esc(l.obs || 'Sem observações adicionais.') + '</div>' +
      '<div class="a4-sign"><div>Operador / Produção</div><div>Regulador / Processos</div><div>Inspetor da Qualidade</div></div>' +
      '<div class="a4-foot"><span>Plasmoto SGQ 3.0 — documento gerado eletronicamente.</span><span>' + U.esc(l.id) + '</span></div>' +
    '</div>';
  };
  App.printLaudo = function (laudo) { U.printHTML('Laudo ' + laudo.id, App.buildLaudoHTML(laudo)); };

  /* ======================================================================
     POP ILUSTRADO (SLIDES OFFLINE + PLAYER DE VÍDEO EMBUTIDO)
     ====================================================================== */
  App.openVideoModal = function (videoKey) {
    const v = (D.popVideos || {})[videoKey];
    if (!v) return;
    U.modal({
      title: v.title, sub: v.subtitle, icon: 'video', size: 'xl',
      body: '<div style="aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden"><iframe src="' + U.esc(v.embedUrl) + '" style="width:100%;height:100%;border:0" allow="autoplay; fullscreen" allowfullscreen></iframe></div>' +
            '<p class="hint mt-8">Se o vídeo não carregar na rede local, use o botão abaixo para abrir diretamente no Google Drive.</p>',
      footer: '<a class="btn" href="' + U.esc(v.viewUrl) + '" target="_blank" rel="noopener">' + U.icon('external') + 'Abrir no Google Drive</a><button class="btn btn-primary" type="button" data-ok>Fechar</button>',
      onMount: function (el, close) { el.querySelector('[data-ok]').addEventListener('click', function () { close(true); }); }
    });
  };

  App.openPopModal = function (key) {
    const pop = D.popCatalog[key];
    if (!pop) { U.toast('POP não encontrado no catálogo.', 'warn'); return; }
    const videos = D.popVideos || {};
    const videoBtns = Object.keys(videos).map(function (k) {
      return '<button class="btn btn-sm" type="button" data-play-vid="' + k + '">' + U.icon('video') + U.esc(videos[k].shortLabel || videos[k].title) + '</button>';
    }).join('');
    if (pop.pending || !pop.slides || !pop.slides.length) {
      U.modal({
        title: pop.label, sub: pop.code, icon: 'image', size: 'md',
        body: '<div class="alert ' + (pop.pending ? 'warn' : 'info') + '">' + U.icon(pop.pending ? 'clock' : 'info') + '<div>' + U.esc(pop.pending ? (pop.pendingMsg || 'POP em preparação.') : pop.statusText) + '</div></div>' +
          (videoBtns ? '<div class="row wrap mt-12">' + videoBtns + '</div>' : ''),
        footer: '<button class="btn" type="button" data-ok>Fechar</button>',
        onMount: function (el, close) {
          el.querySelector('[data-ok]').addEventListener('click', function () { close(true); });
          el.addEventListener('click', function (e) { const b = e.target.closest('[data-play-vid]'); if (b) App.openVideoModal(b.getAttribute('data-play-vid')); });
        }
      });
      return;
    }
    const slides = pop.slides;
    let idx = 0, keyNav = null;
    const body =
      '<div class="slides">' +
        '<div class="slide-stage">' +
          '<img id="slideImg" alt="Slide do POP" />' +
          '<button class="slide-nav prev" type="button" id="slidePrev" aria-label="Slide anterior">' + U.icon('chev-left') + '</button>' +
          '<button class="slide-nav next" type="button" id="slideNext" aria-label="Próximo slide">' + U.icon('chev-right') + '</button>' +
        '</div>' +
        '<div class="slide-cap"><span id="slideTitle" class="strong"></span><span class="mono" id="slideCount"></span></div>' +
        '<div class="slide-thumbs" id="slideThumbs"></div>' +
        '<div class="row wrap between">' +
          '<div class="row wrap">' + videoBtns + '</div>' +
          '<span class="hint">POP ilustrado oficial Plasmoto • ' + U.esc(pop.code) + '</span>' +
        '</div>' +
      '</div>';
    U.modal({
      title: pop.label, sub: pop.statusText, icon: 'image', size: 'xl', body: body,
      footer: '<button class="btn" type="button" id="slideClose">Fechar</button>',
      onClose: function () { if (keyNav) document.removeEventListener('keydown', keyNav); },
      onMount: function (el, close) {
        const img = el.querySelector('#slideImg'), title = el.querySelector('#slideTitle'), count = el.querySelector('#slideCount');
        const thumbs = el.querySelector('#slideThumbs');
        thumbs.innerHTML = slides.map(function (s, i) {
          return '<button type="button" data-idx="' + i + '" title="' + U.esc(s.title) + '"><img src="' + U.esc(s.img) + '" alt="" loading="lazy" /></button>';
        }).join('');
        function draw() {
          const s = slides[idx];
          img.src = s.img; img.alt = s.title;
          title.textContent = s.title; count.textContent = 'Slide ' + (idx + 1) + ' / ' + slides.length;
          U.$$('button[data-idx]', thumbs).forEach(function (b) { b.classList.toggle('active', Number(b.getAttribute('data-idx')) === idx); });
        }
        function go(step) { idx = (idx + step + slides.length) % slides.length; draw(); }
        el.querySelector('#slidePrev').addEventListener('click', function () { go(-1); });
        el.querySelector('#slideNext').addEventListener('click', function () { go(1); });
        thumbs.addEventListener('click', function (e) { const b = e.target.closest('button[data-idx]'); if (b) { idx = Number(b.getAttribute('data-idx')); draw(); } });
        el.addEventListener('click', function (e) { const b = e.target.closest('[data-play-vid]'); if (b) App.openVideoModal(b.getAttribute('data-play-vid')); });
        el.querySelector('#slideClose').addEventListener('click', function () { close(true); });
        keyNav = function (e) { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } };
        document.addEventListener('keydown', keyNav);
        draw();
      }
    });
  };
})();
