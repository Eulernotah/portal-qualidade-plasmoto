/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — ai-analyst.js
   Agente "Analista de Qualidade IA" integrado ao fluxo de eventos do portal.
   - Escuta cada apontamento/ação via Store.addEvent()
   - Camada 1: Motor de regras instantâneo + base técnica Plasmoto (offline)
   - Camada 2: Enriquecimento opcional via Gemini (Apps Script analyzeEvent)
   - Alerta crítico opcional no Telegram (via Apps Script)
   - Modo Teste padrão: notifica na tela apenas Qualidade & Liderança (9999),
     mas registra análises de todos os perfis no feed da Qualidade.
   ========================================================================== */
window.AiAnalyst = (function () {
  'use strict';

  const MAX_INSIGHTS = 120;
  const COOLDOWN_MS = 10 * 60 * 1000; // 10 min anti-spam por máquina + regra
  const RISK_RANK = { baixo: 1, medio: 2, alto: 3, critico: 4 };
  const TOAST_TTL = { critico: 14000, alto: 12000, medio: 9000, baixo: 6500 };

  function moldHistoryNote(m) {
    if (!m || !Store.state) return '';
    const mNum = String(m.molde || '').trim();
    const rncs = (Store.state.rncs || []).filter(function (r) {
      return (mNum && String(r.molde || '') === mNum) || r.maquinaId === m.id;
    });
    const badLaudos = (Store.state.laudos || []).filter(function (l) {
      return ((mNum && String(l.molde || '') === mNum) || l.machineId === m.id) &&
        (l.status === 'Reprovado' || l.status === 'Aprovado com Ressalva');
    });
    const bits = [];
    if (rncs.length) bits.push(rncs.length + ' RNC(s) anterior(es)');
    if (badLaudos.length) bits.push(badLaudos.length + ' laudo(s) com ressalva/reprovado');
    if (!bits.length) return '';
    return ' Histórico ' + (mNum ? 'do molde #' + mNum : 'da ' + m.id) + ': ' + bits.join(' e ') + '.';
  }

  function originLabel(orig) {
    const map = {
      gemini: 'Gemini IA',
      'gemini-lite': 'Gemini Lite',
      groq: 'Groq IA',
      openrouter: 'OpenRouter IA',
      regra: 'Regra instantânea'
    };
    return map[orig] || 'Regra instantânea';
  }

  /* ---------- Base Técnica Plasmoto (derivada do Agente Copiloto SGQ) ---------- */
  const DEFECT_KB = [
    {
      match: /rebarba/i,
      risco: 'medio',
      acao: 'Inspecione as próximas 5 peças na linha de fechamento e avise o regulador se houver excesso contínuo.',
      dica: 'Antes de mexer na tonelagem, confira limpeza da face do molde e se o ponto de comutação (V/P) não está atrasado ou o recalque alto demais.'
    },
    {
      match: /incompleta|curta|falha de preenchimento/i,
      risco: 'medio',
      acao: 'Segregue as peças incompletas e confira se o funil está alimentando corretamente.',
      dica: 'Peça curta costuma vir de almofada zerada ou saída de gás entupida. Limpar os respiros antes de subir pressão evita gerar rebarba.'
    },
    {
      match: /rechup|chupad|vazio/i,
      risco: 'medio',
      acao: 'Separe as peças com depressão e solicite verificação da balança (peso da peça) ao regulador.',
      dica: 'Aumentar pressão ou tempo de recalque em pequenos passos costuma compensar a contração. Checar vazão de água na região espessa ajuda.'
    },
    {
      match: /empenam|torta/i,
      risco: 'medio',
      acao: 'Verifique se as peças estão apoiadas corretamente para esfriar (sem empilhar quentes).',
      dica: 'Meça com pirômetro a diferença de temperatura entre lado fixo e móvel do molde; água desbalanceada ou resfriamento curto entorta a peça.'
    },
    {
      match: /estria|pratead|umidade|bolha/i,
      risco: 'alto',
      acao: 'Confira imediatamente temperatura e tempo da estufa/desumidificador antes de continuar injetando.',
      dica: 'Em PC, PMMA, ABS e PA a causa nº 1 é umidade na resina. Também reduza descompressão (suck-back) se puxar ar para o bico.'
    },
    {
      match: /queim|ponto preto|mancha/i,
      risco: 'medio',
      acao: 'Verifique se os pontos pretos vêm em surtos e inspecione a limpeza do funil e do imã.',
      dica: 'Queimado no fim do fluxo indica efeito diesel (gás preso + velocidade alta). Pontos pretos intermitentes pedem purga ou baixa de temperatura em paradas.'
    },
    {
      match: /linha de solda|emenda/i,
      risco: 'baixo',
      acao: 'Verifique se a linha de emenda está apenas estética ou fragilizando a peça.',
      dica: 'Aumentar velocidade de injeção ou temperatura do molde faz as frentes se encontrarem mais quentes; limpe também a saída de gás no encontro.'
    },
    {
      match: /extracao|extração|pino|esbranquiç|amassad/i,
      risco: 'medio',
      acao: 'Cheque se a peça está prendendo no macho e avise o regulador/ferramentaria se repetir no mesmo pino.',
      dica: 'Recalque excessivo ou resfriamento longo prende a peça no macho. Reduzir levemente velocidade inicial de extração evita marcas.'
    },
    {
      match: /trinca|quebra|fragil/i,
      risco: 'alto',
      acao: 'Segregue o lote suspeito imediatamente e acione a Qualidade para teste de encaixe/impacto.',
      dica: 'Fragilidade em PC/ABS/PA geralmente está ligada a resina úmida, degradação térmica ou excesso de material moído.'
    },
    {
      match: /contamina|mistura/i,
      risco: 'alto',
      acao: 'Interrompa a alimentação suspeita, confira a etiqueta do lote e faça inspeção das últimas caixas.',
      dica: 'Siga sempre a sequência do mais claro/cristal para o escuro/preto na troca de cor e revise a limpeza do alimentador.'
    },
    {
      match: /delamina|descasc/i,
      risco: 'medio',
      acao: 'Separe as peças afetadas e verifique compatibilidade do lote de resina/masterbatch.',
      dica: 'Delaminação indica contaminação por resina incompatível ou cisalhamento excessivo na injeção.'
    },
    {
      match: /jateamento|fio torto/i,
      risco: 'baixo',
      acao: 'Verifique o aspecto próximo ao ponto de injeção e comunique o regulador.',
      dica: 'Reduzir a velocidade inicial de injeção (rampa suave na passagem pelo gate) costuma eliminar o jateamento.'
    },
    {
      match: /try-out|teste de molde/i,
      risco: 'baixo',
      acao: 'Mantenha as peças de try-out claramente identificadas e separadas da produção oficial.',
      dica: 'Registre os parâmetros usados no teste para facilitar a comparação na Ficha Técnica Digital.'
    },
    {
      match: /regulagem de in/i,
      risco: 'baixo',
      acao: 'Confirme que as peças de partida foram separadas como refugo de regulagem.',
      dica: 'Sempre anote a peça-padrão (1ª peça liberada) e compare o peso real na balança com o peso da BOM.'
    }
  ];

  function polymerTip(mpText) {
    const mp = String(mpText || '').toUpperCase();
    if (!mp) return '';
    if (/\bPC\b|POLICARBONATO/.test(mp)) {
      return 'Polímero PC: secagem típica 110–120 °C (3–4h). Em paradas > 15 min, reduza cilindro para ~180–200 °C para não degradar.';
    }
    if (/PMMA|ACR[ÍI]LICO/.test(mp)) {
      return 'Polímero PMMA: secagem 80–90 °C (3–4h, não passar de 95 °C). Evite velocidade extrema no gate.';
    }
    if (/\bABS\b/.test(mp)) {
      return 'Polímero ABS: secagem 80–85 °C (2–4h). Nunca usar silicone/desmoldante se a peça for para metalização ou pintura!';
    }
    if (/\bPA\b|PA6|NYLON|POLIAMIDA/.test(mp)) {
      return 'Polímero PA (Nylon): secagem 80 °C (4–6h). Baixa viscosidade — atenção redobrada a rebarba e babamento no bico.';
    }
    if (/\bPP\b|POLIPROPILENO/.test(mp)) {
      return 'Polímero PP: não é higroscópico (secar só se houver condensação). Maior contração: atenção a empenamento e rechupamento.';
    }
    return '';
  }

  /* ---------- Configuração & Estado ---------- */
  function defaultCfg() {
    return {
      enabled: true,
      mode: 'quality_only',   // 'quality_only' (modo teste) | 'all_roles'
      aiEnabled: true,        // tenta enriquecer via Apps Script (Gemini)
      telegramCritico: true,  // envia alerta alto/critico ao Telegram via Apps Script
      maxToasts: 3
    };
  }

  function cfg() {
    const s = Store.state;
    if (!s) return defaultCfg();
    if (!s.config) s.config = {};
    if (!s.config.aiAnalyst || typeof s.config.aiAnalyst !== 'object') {
      s.config.aiAnalyst = defaultCfg();
    } else {
      s.config.aiAnalyst = Object.assign(defaultCfg(), s.config.aiAnalyst);
    }
    return s.config.aiAnalyst;
  }

  function list() {
    const s = Store.state;
    if (!s) return [];
    if (!Array.isArray(s.aiInsights)) s.aiInsights = [];
    return s.aiInsights;
  }

  function canSeePopup() {
    const c = cfg();
    if (!c.enabled) return false;
    if (c.mode === 'all_roles') return true;
    return Store.isFullAccess(); // QUALIDADE / LIDERANCA (9999)
  }

  function unreadCount() {
    return list().filter(function (x) { return !x.lido; }).length;
  }

  function criticalUnreadCount() {
    return list().filter(function (x) { return !x.lido && (x.risco === 'critico' || x.risco === 'alto'); }).length;
  }

  /* ---------- Detecção de Perfil do Autor ---------- */
  function detectActorRole(respLabel) {
    const r = Store.role();
    const s = String(respLabel || '').toLowerCase();
    if (/trocador/.test(s)) return 'Trocador de Molde';
    if (/regulador/.test(s)) return 'Regulador';
    if (/ferramentaria/.test(s)) return 'Ferramentaria';
    if (/qualidade|lideran/.test(s)) return 'Qualidade / Liderança';
    if (/operador|\(m\d{2}\)/.test(s)) return 'Operador';
    if (r === 'TROCADOR') return 'Trocador de Molde';
    if (r === 'REGULADOR') return 'Regulador';
    if (r === 'FERRAMENTARIA') return 'Ferramentaria';
    if (r === 'OPERADOR') return 'Operador';
    if (r === 'QUALIDADE' || r === 'LIDERANCA') return 'Qualidade / Liderança';
    return 'Equipe';
  }

  /* ---------- Camada 1: Motor de Regras Instantâneo ---------- */
  function analyzeLocal(evt) {
    const s = Store.state;
    const m = evt.maquina ? Store.machine(evt.maquina) : null;
    const tipo = String(evt.tipo || 'SISTEMA').toUpperCase();
    const det = String(evt.detalhes || '');
    const actor = detectActorRole(evt.responsavel);
    const mpTip = m ? polymerTip(m.mp) : '';

    let risco = 'baixo';
    let titulo = 'Ação registrada no portal';
    let notificacao = (evt.responsavel || actor) + (m ? ' em ' + m.id : '') + ': ' + det;
    let acao = 'Acompanhar o próximo ciclo e manter o apontamento atualizado.';
    let dica = mpTip || 'Registros completos ajudam o SGQ a antecipar tendências de refugo e parada.';
    let regra = 'geral';

    if (tipo === 'RNC') {
      risco = 'critico';
      titulo = 'RNC aberta' + (m ? ' na ' + m.id : '');
      notificacao = det + (evt.op ? ' • OP ' + evt.op : '') + (evt.peca ? ' • ' + evt.peca : '');
      acao = 'Segregar imediatamente o lote suspeito, identificar com etiqueta vermelha e iniciar contenção na linha.';
      dica = 'Abra um Ishikawa 6Ms ou 5 Porquês na Central da Qualidade para atacar a causa raiz e não apenas o sintoma.';
      regra = 'rnc_aberta';
    } else if (tipo === 'PARADA') {
      const minMatch = det.match(/\+(\d+)\s*min/i);
      const min = minMatch ? Number(minMatch[1]) : 0;
      const totMin = m ? Store.downtime(m) : min;
      const isSetup = /setup|troca de molde/i.test(det);
      const isManut = /manuten/i.test(det);
      if (min >= 45 || totMin >= 90) {
        risco = 'alto';
        titulo = 'Parada longa registrada (' + min + ' min)';
        regra = 'parada_longa';
      } else if (min >= 20 || isManut) {
        risco = 'medio';
        titulo = (isManut ? 'Parada por manutenção (' : 'Parada relevante (') + min + ' min)';
        regra = 'parada_media';
      } else {
        risco = 'baixo';
        titulo = 'Parada registrada (' + min + ' min)';
        regra = 'parada_curta';
      }
      notificacao = (m ? m.id + ': ' : '') + det + (totMin > min ? ' • Acumulado no turno: ' + U.fmtMin(totMin) : '');
      if (isSetup) {
        acao = 'Conferir se o molde, presilhas, mangueiras e matéria-prima seca já estavam separados antes da parada.';
        dica = 'SMED: tudo que puder ser preparado com a máquina rodando (setup externo) reduz drasticamente o tempo de troca.';
      } else if (isManut) {
        acao = 'Confirmar se há necessidade de abrir OS e informar previsão de retorno para o líder do turno.';
        dica = 'Se a parada envolver cavidade ou extração, aproveite para verificar saídas de gás e pinos extratores.';
      } else if (m && /PC|POLICARBONATO/i.test(m.mp || '') && min >= 15) {
        acao = 'Como o polímero é PC e a parada passou de 15 min, reduza a temperatura do cilindro para evitar degradação.';
        dica = mpTip;
      } else {
        acao = 'Confirmar motivo real da parada e registrar ação para evitar reincidência no mesmo turno.';
        dica = mpTip || 'Reduzir microparadas eleva diretamente a Disponibilidade e o OEE da injetora.';
      }
    } else if (tipo === 'MOLDES') {
      const mNumMatch = det.match(/#?(\d{2,5})/);
      const mNum = m ? String(m.molde || (mNumMatch ? mNumMatch[1] : '')) : (mNumMatch ? mNumMatch[1] : '');
      const openOs = mNum ? (s.moldOs || []).find(function (o) {
        return String(o.molde) === mNum && o.status !== 'Concluída' && o.status !== 'Cancelada';
      }) : null;
      const isMount = /montado/i.test(det);
      const isNewOs = /aberta para molde/i.test(det);

      if (isMount && openOs) {
        risco = openOs.lockMold ? 'critico' : 'alto';
        titulo = 'Molde #' + mNum + ' montado com OS aberta!';
        notificacao = (m ? m.id + ': ' : '') + 'Molde #' + mNum + ' possui ' + openOs.id + ' (' + openOs.status + ')' + (openOs.lockMold ? ' — BLOQUEADO!' : '.');
        acao = 'Pausar liberação e confirmar imediatamente com a Ferramentaria/Qualidade antes de iniciar a regulagem.';
        dica = 'Evite rodar molde com manutenção pendente: isso agrava danos na linha de fechamento e gera refugo.';
        regra = 'molde_com_os';
      } else if (isMount) {
        const minM = det.match(/\((\d+)\s*min\)/i);
        const sMin = minM ? Number(minM[1]) : 0;
        risco = sMin > 45 ? 'medio' : 'baixo';
        titulo = sMin > 45 ? 'Setup acima de 45 min (' + sMin + ' min)' : 'Troca de molde concluída';
        notificacao = (m ? m.id + ': ' : '') + det;
        acao = 'Acionar o Regulador para etapa 2/3 e conferir ligação correta da água de refrigeração (lado fixo e móvel).';
        dica = sMin > 45
          ? 'SMED: prepare mangueiras, engates, grampos e matéria-prima antes de parar a injetora.'
          : 'Confira a força de fechamento compatível com o molde e a ficha técnica antes da primeira injeção.';
        regra = 'setup_concluido';
      } else if (isNewOs) {
        risco = /corretiva/i.test(det) ? 'medio' : 'baixo';
        titulo = 'OS aberta para molde #' + mNum;
        notificacao = det;
        acao = 'Acompanhar prazo de atendimento com a Ferramentaria e sinalizar no mapa de moldes.';
        dica = 'Descrever exatamente qual cavidade ou região apresentou falha reduz o tempo de diagnóstico na bancada.';
        regra = 'os_aberta';
      } else {
        risco = 'baixo';
        titulo = 'Atualização de molde';
        notificacao = det;
        acao = 'Validar localização física na prateleira e histórico de movimentações.';
        dica = 'Manter o endereço do molde atualizado agiliza o setup do próximo turno.';
        regra = 'molde_info';
      }
    } else if (tipo === 'PRODUCAO') {
      const scrapPct = m ? Store.scrapPct(m) : 0;
      const limit = Number(s.config.refugoLimitPct) || 2.5;
      const lastRef = m && Array.isArray(m.refugoLog) && m.refugoLog.length ? m.refugoLog[m.refugoLog.length - 1] : null;
      const sameTypeCount = (m && lastRef && Array.isArray(m.refugoLog))
        ? m.refugoLog.filter(function (x) { return x.tipo === lastRef.tipo; }).length
        : 0;
      const kb = lastRef ? DEFECT_KB.find(function (k) { return k.match.test(lastRef.tipo || ''); }) : null;

      if (m && Store.isScrapAlert(m)) {
        risco = scrapPct >= limit * 2 ? 'critico' : 'alto';
        titulo = 'Refugo acima da meta na ' + m.id + ' (' + U.fmt(scrapPct, 1) + '%)';
        notificacao = det + ' • Limite SGQ: ' + U.fmt(limit, 1) + '%' + (lastRef ? ' • Último motivo: ' + lastRef.tipo : '');
        acao = (kb && kb.acao) || 'Acionar o Regulador/Qualidade para conter o desvio e inspecionar as últimas caixas.';
        dica = (kb && kb.dica) || mpTip || 'Quando o refugo passa do limite, pare para corrigir a causa antes de acumular peças ruins.';
        regra = 'refugo_alto';
      } else if (lastRef && sameTypeCount >= 3) {
        risco = 'medio';
        titulo = 'Defeito recorrente na ' + (m ? m.id : '') + ' (' + sameTypeCount + 'x)';
        notificacao = 'Motivo "' + lastRef.tipo + '" já foi apontado ' + sameTypeCount + ' vezes no turno.';
        acao = (kb && kb.acao) || 'Escalar ao Regulador para revisar parâmetros na Ficha Técnica Digital.';
        dica = (kb && kb.dica) || mpTip || 'Reincidência indica variação de processo ou desgaste no molde.';
        regra = 'refugo_recorrente';
      } else if (lastRef && kb) {
        risco = kb.risco;
        titulo = 'Apontamento com refugo' + (m ? ' na ' + m.id : '');
        notificacao = det + ' • Motivo: ' + lastRef.tipo;
        acao = kb.acao;
        dica = kb.dica + (mpTip ? ' ' + mpTip : '');
        regra = 'refugo_motivo';
      } else {
        risco = 'baixo';
        titulo = 'Produção apontada' + (m ? ' na ' + m.id : '');
        notificacao = det + (m && m.meta > 0 ? ' • Progresso: ' + U.fmt(Store.progress(m), 0) + '%' : '');
        acao = m && Store.progress(m) >= 95
          ? 'Meta próxima de concluir: prepare a caixa final e avise o Trocador/Qualidade para encerramento da OP.'
          : 'Continue monitorando peso da peça e aparência visual nas rondas do turno.';
        dica = mpTip || 'Manter o apontamento em ritmo constante ajuda a detectar desvios cedo.';
        regra = 'producao_ok';
      }
    } else if (tipo === 'LAUDO') {
      const isRep = /reprovado/i.test(det);
      const isRes = /ressalva/i.test(det);
      risco = isRep ? 'alto' : (isRes ? 'medio' : 'baixo');
      titulo = isRep ? 'Laudo REPROVADO emitido' : (isRes ? 'Laudo com ressalva emitido' : 'Laudo de encerramento emitido');
      notificacao = (m ? m.id + ': ' : '') + det;
      acao = isRep
        ? 'Abrir RNC/plano 5W2H e manter o lote retido até definição da Qualidade.'
        : (isRes ? 'Documentar o motivo da ressalva na Passagem de Turno e monitorar na próxima OP.' : 'Arquivar laudo e liberar máquina para próxima troca de molde se aplicável.');
      dica = 'Compare o refugo real da OP com o histórico do molde no Pareto para priorizar melhorias.';
      regra = 'laudo';
    } else if (tipo === 'OP') {
      if (/regulagem conclu/i.test(det)) {
        risco = 'baixo';
        titulo = 'Regulagem concluída — 1ª peça pendente';
        notificacao = (m ? m.id + ': ' : '') + det;
        acao = 'Qualidade deve inspecionar visualmente, conferir peso na balança (tolerância ±2% da BOM) e liberar a produção.';
        dica = mpTip || 'Salve os parâmetros estáveis na Ficha Técnica Digital para acelerar o próximo setup.';
        regra = 'regulagem_ok';
      } else if (/finalizada/i.test(det)) {
        const scrapPct = m ? Store.scrapPct(m) : 0;
        risco = m && Store.isScrapAlert(m) ? 'medio' : 'baixo';
        titulo = 'OP finalizada — aguardando Laudo A4';
        notificacao = (m ? m.id + ': ' : '') + det + (m ? ' • Refugo final: ' + U.fmt(scrapPct, 1) + '%' : '');
        acao = 'Emitir o Laudo A4 de encerramento para liberar a máquina para o próximo molde.';
        dica = 'Antes de desmontar o molde, verifique se é necessário registrar alguma OS preventiva/corretiva.';
        regra = 'op_finalizada';
      } else if (/liberada pela qualidade/i.test(det)) {
        risco = 'baixo';
        titulo = '1ª peça aprovada e produção liberada';
        notificacao = (m ? m.id + ': ' : '') + det;
        acao = 'Orientar o operador sobre os pontos críticos de inspeção visual e o POP da peça.';
        dica = mpTip || 'Deixe uma amostra padrão identificada perto da bancada para referência rápida do turno.';
        regra = 'op_liberada';
      } else if (/passagem de turno/i.test(det)) {
        risco = 'baixo';
        titulo = 'Passagem de Turno registrada';
        notificacao = det;
        acao = 'Conferir máquinas em alerta de refugo, paradas em aberto e moldes aguardando OS no próximo turno.';
        dica = 'Uma passagem de turno clara reduz perdas na partida e evita regulagens desnecessárias.';
        regra = 'passagem_turno';
      } else {
        risco = 'baixo';
        titulo = 'Movimentação de OP';
        notificacao = (m ? m.id + ': ' : '') + det;
        acao = 'Validar código da peça, molde, meta e ficha técnica aplicável.';
        dica = mpTip || 'Confirme a secagem da matéria-prima antes de acelerar a produção.';
        regra = 'op_geral';
      }
    } else if (tipo === 'SISTEMA' && /ficha t/i.test(det)) {
      risco = 'baixo';
      titulo = 'Ficha Técnica atualizada';
      notificacao = (m ? m.id + ': ' : '') + det;
      acao = 'Confirmar que o operador/regulador da máquina esteja usando a revisão mais recente.';
      dica = 'Registre sempre o motivo da alteração no Histórico De → Para para rastreabilidade do SGQ.';
      regra = 'ficha_atualizada';
    }

    const histNote = moldHistoryNote(m);
    if (histNote && (risco === 'medio' || risco === 'alto' || risco === 'critico')) {
      dica = dica + histNote;
    }

    return {
      id: U.uid('ai'),
      ts: Date.now(),
      data: U.todayISO(),
      hora: evt.hora || U.nowHM(),
      tipo: tipo,
      maquina: evt.maquina || '',
      molde: m ? (m.molde || '') : '',
      op: evt.op || (m ? m.op || '' : ''),
      peca: evt.peca || (m ? m.peca || '' : ''),
      responsavel: evt.responsavel || actor,
      actorRole: actor,
      eventoDetalhes: det,
      risco: risco,
      titulo: titulo,
      notificacao: notificacao,
      acao: acao,
      dica: dica,
      regra: regra,
      reincidencia: 1,
      origem: 'regra', // 'regra' | 'gemini' | 'gemini-lite' | 'groq' | 'openrouter'
      telegramEnviado: false,
      lido: false,
      feito: false
    };
  }

  /* ---------- Camada 2: Chamada Gemini via Apps Script (Opcional) ---------- */
  function buildMachineContext(m) {
    if (!m) return null;
    const sh = Store.sheetByMachine(m.id);
    const openOs = (Store.state.moldOs || []).filter(function (o) {
      return String(o.molde) === String(m.molde) && o.status !== 'Concluída' && o.status !== 'Cancelada';
    }).map(function (o) { return o.id + ' (' + o.status + ')'; });
    return {
      id: m.id,
      nome: m.shortName,
      op: m.op || '',
      peca: m.peca || '',
      descricao: m.descricao || '',
      molde: m.molde || '',
      mp: m.mp || '',
      meta: m.meta || 0,
      prod: m.prod || 0,
      refugo: m.refugo || 0,
      refugoPct: Number(Store.scrapPct(m).toFixed(2)),
      limiteRefugoPct: Number(Store.state.config.refugoLimitPct) || 2.5,
      paradasMinTurno: Store.downtime(m),
      status: m.status || '',
      etapa: m.workflowStage || '',
      ultimosRefugos: (m.refugoLog || []).slice(-5),
      osAbertasMolde: openOs,
      temFichaTecnica: Boolean(sh)
    };
  }

  async function enrichWithGemini(insight, evt) {
    const c = cfg();
    const cloudCfg = (window.PLASMOTO_DATA && window.PLASMOTO_DATA.cloud) || {};
    if (!c.aiEnabled || !cloudCfg.portalWebappUrl) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    // Evita custo/ruído em eventos banais de produção ok sem refugo
    if (insight.regra === 'producao_ok' || insight.regra === 'geral') return;

    const m = evt.maquina ? Store.machine(evt.maquina) : null;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;

    try {
      const resp = await fetch(cloudCfg.portalWebappUrl, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          action: 'analyzeEvent',
          telegramCritico: Boolean(c.telegramCritico),
          event: {
            tipo: insight.tipo,
            maquina: insight.maquina,
            op: insight.op,
            peca: insight.peca,
            responsavel: insight.responsavel,
            actorRole: insight.actorRole,
            detalhes: insight.eventoDetalhes,
            hora: insight.hora
          },
          context: buildMachineContext(m),
          localDraft: {
            risco: insight.risco,
            titulo: insight.titulo,
            notificacao: insight.notificacao,
            acao: insight.acao,
            dica: insight.dica
          }
        })
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (!data || data.ok !== true || !data.analysis) return;

      const a = data.analysis;
      const validRisks = { baixo: 1, medio: 1, alto: 1, critico: 1 };
      if (a.risco && validRisks[a.risco]) insight.risco = a.risco;
      if (a.titulo) insight.titulo = String(a.titulo);
      if (a.notificacao) insight.notificacao = String(a.notificacao);
      if (a.acao) insight.acao = String(a.acao);
      if (a.dica) insight.dica = String(a.dica);
      insight.origem = String(data.origem || 'gemini');
      insight.telegramEnviado = Boolean(data.telegramSent);
      Store.save();
      updateToastIfVisible(insight);
      if (location.hash.indexOf('#/qualidade/analista') === 0) App.refresh();
    } catch (e) {
      // Silencioso: se Apps Script ainda não tiver analyzeEvent ou CORS/rede falhar, mantém análise local
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ---------- UI: Toast / Card Flutuante ---------- */
  function ensureStack() {
    let el = document.getElementById('aiToastStack');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aiToastStack';
      el.className = 'ai-toast-stack';
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function riskMeta(r) {
    if (r === 'critico') return { label: 'CRÍTICO', badge: 'b-danger', cls: 'risk-critico', icon: 'alert-circle' };
    if (r === 'alto') return { label: 'ALTO', badge: 'b-danger', cls: 'risk-alto', icon: 'alert' };
    if (r === 'medio') return { label: 'MÉDIO', badge: 'b-warn', cls: 'risk-medio', icon: 'info' };
    return { label: 'BAIXO', badge: 'b-ok', cls: 'risk-baixo', icon: 'sparkles' };
  }

  function cardInnerHTML(ins, compact) {
    const rm = riskMeta(ins.risco);
    const isAi = ins.origem && ins.origem !== 'regra';
    const originBadge = isAi
      ? '<span class="badge b-violet">' + U.icon('sparkles', 'sm') + U.esc(originLabel(ins.origem)) + '</span>'
      : '<span class="badge b-slate">Regra instantânea</span>';
    const repBadge = (Number(ins.reincidencia) || 1) > 1
      ? '<span class="badge b-warn">×' + Number(ins.reincidencia) + '</span>'
      : '';
    const tgBadge = ins.telegramEnviado ? '<span class="badge b-info">Telegram</span>' : '';
    return '' +
      '<div class="ai-card-head">' +
        '<div class="ai-card-title-row">' +
          '<span class="ai-dot ' + rm.cls + '"></span>' +
          '<strong>' + U.esc(ins.titulo) + '</strong>' +
        '</div>' +
        '<div class="ai-card-badges">' +
          '<span class="badge ' + rm.badge + '">' + rm.label + '</span>' +
          repBadge + originBadge + tgBadge +
          (compact ? '<button type="button" class="icon-btn sm" data-ai-close aria-label="Fechar">' + U.icon('x', 'sm') + '</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="ai-card-meta">' +
        '<span>' + U.esc(ins.hora) + '</span>' +
        (ins.maquina ? '<span class="mono">' + U.esc(ins.maquina) + '</span>' : '') +
        '<span>' + U.esc(ins.actorRole || ins.responsavel) + '</span>' +
        (ins.op ? '<span class="mono">OP ' + U.esc(ins.op) + '</span>' : '') +
      '</div>' +
      '<p class="ai-card-notif">' + U.esc(ins.notificacao) + '</p>' +
      '<div class="ai-card-box">' +
        '<div><b>Ação prática:</b> ' + U.esc(ins.acao) + '</div>' +
        '<div class="ai-card-tip">' + U.icon('lightbulb', 'sm') + '<span><b>Dica:</b> ' + U.esc(ins.dica) + '</span></div>' +
      '</div>';
  }

  function showPopup(ins) {
    if (!canSeePopup()) return;
    const stack = ensureStack();
    const maxT = Number(cfg().maxToasts) || 3;
    while (stack.children.length >= maxT) {
      stack.removeChild(stack.firstChild);
    }
    const rm = riskMeta(ins.risco);
    const el = document.createElement('div');
    el.className = 'ai-toast ' + rm.cls;
    el.setAttribute('data-ai-id', ins.id);
    el.innerHTML = cardInnerHTML(ins, true) +
      '<div class="ai-toast-foot">' +
        (ins.maquina ? '<button type="button" class="btn btn-sm" data-ai-goto="#/fabrica/' + U.esc(ins.maquina) + '">Ver ' + U.esc(ins.maquina) + '</button>' : '') +
        '<button type="button" class="btn btn-sm btn-primary" data-ai-goto="#/qualidade/analista">Painel IA</button>' +
      '</div>';

    const closeBtn = el.querySelector('[data-ai-close]');
    if (closeBtn) closeBtn.addEventListener('click', function () {
      ins.lido = true; Store.save();
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    });
    el.querySelectorAll('[data-ai-goto]').forEach(function (b) {
      b.addEventListener('click', function () {
        ins.lido = true; Store.save();
        if (el.parentNode) el.parentNode.removeChild(el);
        App.go(b.getAttribute('data-ai-goto'));
      });
    });

    stack.appendChild(el);
    const ttl = TOAST_TTL[ins.risco] || 8000;
    setTimeout(function () {
      if (!el.parentNode) return;
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }, ttl);
  }

  function updateToastIfVisible(ins) {
    const el = document.querySelector('#aiToastStack [data-ai-id="' + ins.id + '"]');
    if (!el) return;
    const rm = riskMeta(ins.risco);
    el.className = 'ai-toast ' + rm.cls;
    el.innerHTML = cardInnerHTML(ins, true) +
      '<div class="ai-toast-foot">' +
        (ins.maquina ? '<button type="button" class="btn btn-sm" data-ai-goto="#/fabrica/' + U.esc(ins.maquina) + '">Ver ' + U.esc(ins.maquina) + '</button>' : '') +
        '<button type="button" class="btn btn-sm btn-primary" data-ai-goto="#/qualidade/analista">Painel IA</button>' +
      '</div>';
    const closeBtn = el.querySelector('[data-ai-close]');
    if (closeBtn) closeBtn.addEventListener('click', function () {
      ins.lido = true; Store.save();
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    });
    el.querySelectorAll('[data-ai-goto]').forEach(function (b) {
      b.addEventListener('click', function () {
        ins.lido = true; Store.save();
        if (el.parentNode) el.parentNode.removeChild(el);
        App.go(b.getAttribute('data-ai-goto'));
      });
    });
  }

  /* ---------- Gancho Principal (chamado por Store.addEvent) ---------- */
  function onEvent(evt) {
    if (!evt || !cfg().enabled) return;
    const ins = analyzeLocal(evt);
    const arr = list();

    // Anti-spam: se houver alerta recente (< 10 min) para mesma maquina + regra, agrupa
    const now = Date.now();
    const isSim = /SIMULA[ÇC][ÃA]O/i.test(ins.eventoDetalhes || '');
    const recent = !isSim && arr.find(function (x) {
      return x.maquina === ins.maquina && x.regra === ins.regra && (now - (Number(x.ts) || 0)) < COOLDOWN_MS;
    });
    if (recent) {
      const escalated = (RISK_RANK[ins.risco] || 0) > (RISK_RANK[recent.risco] || 0);
      recent.reincidencia = (Number(recent.reincidencia) || 1) + 1;
      recent.ts = now;
      recent.hora = ins.hora;
      recent.notificacao = ins.notificacao;
      if (escalated) {
        recent.risco = ins.risco;
        recent.titulo = ins.titulo;
        recent.acao = ins.acao;
        recent.dica = ins.dica;
        recent.lido = false;
        showPopup(recent);
        enrichWithGemini(recent, evt);
      }
      Store.save();
      return recent;
    }

    arr.unshift(ins);
    if (arr.length > MAX_INSIGHTS) arr.length = MAX_INSIGHTS;
    Store.save();
    showPopup(ins);
    enrichWithGemini(ins, evt);
    return ins;
  }

  /* ---------- View: Aba "Analista IA" na Central da Qualidade ---------- */
  let fRisk = 'todos', fType = 'todos', search = '';

  function filtered() {
    const q = search.trim().toLowerCase();
    return list().filter(function (x) {
      if (fRisk === 'criticos' && x.risco !== 'critico' && x.risco !== 'alto') return false;
      if (fRisk !== 'todos' && fRisk !== 'criticos' && x.risco !== fRisk) return false;
      if (fType !== 'todos' && x.tipo !== fType) return false;
      if (!q) return true;
      return [x.titulo, x.notificacao, x.acao, x.dica, x.maquina, x.op, x.peca, x.responsavel, x.tipo].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderView(tabsHTML) {
    const c = cfg();
    const all = list();
    const rows = filtered();
    const nCrit = all.filter(function (x) { return x.risco === 'critico' || x.risco === 'alto'; }).length;
    const nGem = all.filter(function (x) { return x.origem && x.origem !== 'regra'; }).length;
    const nFeito = all.filter(function (x) { return x.feito; }).length;
    const nUnread = unreadCount();

    const modeLabel = c.mode === 'quality_only' ? 'Modo Teste (só Qualidade 9999)' : 'Liberado (todos os perfis)';

    return '' +
      '<div class="page-head">' +
        '<div>' +
          '<h1>Analista de Qualidade IA</h1>' +
          '<p class="lead">Monitora cada apontamento do portal (operadores, reguladores, trocadores e ferramentaria) e devolve alerta, ação prática e dica técnica.</p>' +
        '</div>' +
        '<div class="page-actions">' +
          '<button class="btn" type="button" data-ai-sim="refugo">' + U.icon('zap') + 'Simular alerta</button>' +
          (nUnread > 0 ? '<button class="btn" type="button" data-ai-mark-all>' + U.icon('check') + 'Marcar lidas (' + nUnread + ')</button>' : '') +
          (all.length ? '<button class="btn btn-danger" type="button" data-ai-clear>' + U.icon('trash') + 'Limpar feed</button>' : '') +
        '</div>' +
      '</div>' +
      (tabsHTML || '') +

      '<div class="kpi-row mb-16" style="--n:4">' +
        '<div class="kpi t-blue"><div class="kpi-head"><span class="kpi-ico">' + U.icon('sparkles') + '</span><span class="kpi-label">Análises registradas</span></div><div class="kpi-value">' + all.length + '</div><div class="kpi-sub">' + nUnread + ' não lida(s)</div></div>' +
        '<div class="kpi t-red"><div class="kpi-head"><span class="kpi-ico">' + U.icon('alert') + '</span><span class="kpi-label">Risco Alto / Crítico</span></div><div class="kpi-value">' + nCrit + '</div><div class="kpi-sub">Prioridade imediata</div></div>' +
        '<div class="kpi t-violet"><div class="kpi-head"><span class="kpi-ico">' + U.icon('cpu') + '</span><span class="kpi-label">Via IA (Failover)</span></div><div class="kpi-value">' + nGem + '</div><div class="kpi-sub">Gemini / Groq / OpenRouter</div></div>' +
        '<div class="kpi t-green"><div class="kpi-head"><span class="kpi-ico">' + U.icon('check-circle') + '</span><span class="kpi-label">Ações concluídas</span></div><div class="kpi-value">' + nFeito + '</div><div class="kpi-sub">Acompanhadas no turno</div></div>' +
      '</div>' +

      '<div class="card card-pad mb-16">' +
        '<div class="row between wrap" style="gap:12px">' +
          '<div>' +
            '<strong style="font-size:13.5px">Configuração do Analista IA</strong>' +
            '<div class="small muted">' + U.esc(modeLabel) + ' • ' + (c.aiEnabled ? 'Gemini ativo via Apps Script' : 'Apenas regras locais') + ' • Telegram crítico: ' + (c.telegramCritico ? 'ligado' : 'desligado') + '</div>' +
          '</div>' +
          '<div class="row wrap" style="gap:8px">' +
            '<button type="button" class="btn btn-sm ' + (c.enabled ? 'btn-primary' : '') + '" data-ai-toggle="enabled">' + (c.enabled ? 'Monitorando: ON' : 'Monitorando: OFF') + '</button>' +
            '<button type="button" class="btn btn-sm" data-ai-toggle="mode">' + (c.mode === 'quality_only' ? 'Visível: Só Qualidade' : 'Visível: Todos') + '</button>' +
            '<button type="button" class="btn btn-sm" data-ai-toggle="aiEnabled">' + (c.aiEnabled ? 'Gemini IA: ON' : 'Gemini IA: OFF') + '</button>' +
            '<button type="button" class="btn btn-sm" data-ai-toggle="telegramCritico">' + (c.telegramCritico ? 'Telegram: ON' : 'Telegram: OFF') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="card card-pad mb-16">' +
        '<div class="toolbar">' +
          '<div class="search-box">' + U.icon('search') + '<input class="input" id="aiSearch" type="search" placeholder="Buscar máquina, defeito, OP ou dica…" value="' + U.esc(search) + '" /></div>' +
          '<div class="chips">' +
            [['todos', 'Todas'], ['criticos', 'Alto / Crítico'], ['medio', 'Médio'], ['baixo', 'Baixo']].map(function (p) {
              return '<button type="button" class="chip' + (fRisk === p[0] ? ' active' : '') + '" data-ai-frisk="' + p[0] + '">' + p[1] + '</button>';
            }).join('') +
          '</div>' +
          '<select class="select" id="aiTypeSel" style="width:auto;min-width:150px">' +
            [['todos', 'Todos os tipos'], ['PRODUCAO', 'Produção / Refugo'], ['PARADA', 'Parada'], ['MOLDES', 'Moldes / Setup'], ['OP', 'OP / Regulagem'], ['RNC', 'RNC'], ['LAUDO', 'Laudo A4'], ['SISTEMA', 'Ficha Técnica']].map(function (p) {
              return '<option value="' + p[0] + '"' + (fType === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
      '</div>' +

      '<div class="ai-feed-list">' +
        (rows.length ? rows.map(function (ins) {
          const rm = riskMeta(ins.risco);
          return '<article class="card ai-feed-card ' + rm.cls + (ins.feito ? ' is-done' : '') + '" data-ai-card="' + U.esc(ins.id) + '">' +
            cardInnerHTML(ins, false) +
            '<div class="ai-feed-actions">' +
              '<button type="button" class="btn btn-sm ' + (ins.feito ? '' : 'btn-primary') + '" data-ai-done="' + U.esc(ins.id) + '">' +
                U.icon('check', 'sm') + (ins.feito ? 'Concluída' : 'Marcar ação feita') +
              '</button>' +
              (ins.maquina ? '<a class="btn btn-sm" href="#/fabrica/' + U.esc(ins.maquina) + '">Abrir ' + U.esc(ins.maquina) + '</a>' : '') +
              (ins.risco === 'critico' || ins.risco === 'alto'
                ? '<button type="button" class="btn btn-sm" data-ai-rnc="' + U.esc(ins.maquina || '') + '">Abrir RNC</button>' +
                  '<button type="button" class="btn btn-sm" data-ai-os="' + U.esc(ins.molde || '') + '">Abrir OS</button>' +
                  '<a class="btn btn-sm" href="#/qualidade/ishikawa">Ishikawa 6Ms</a>'
                : '') +
            '</div>' +
          '</article>';
        }).join('') : '<div class="card card-pad">' + U.empty(
          'sparkles',
          'Nenhuma análise no feed ainda',
          'Assim que alguém apontar produção, refugo, parada, setup, regulagem, RNC ou laudo no portal, o Analista IA registrará aqui. Clique em "Simular alerta" para testar agora.',
          '<button class="btn btn-primary mt-8" type="button" data-ai-sim="refugo">' + U.icon('zap') + 'Simular alerta</button>'
        ) + '</div>') +
      '</div>';
  }

  function runSimulation() {
    const sampleMachine = Store.state.machines[0] || { id: 'M01', op: '44335', peca: 'C1237A' };
    const demos = [
      { tipo: 'PRODUCAO', maquina: sampleMachine.id, op: sampleMachine.op, peca: sampleMachine.peca, detalhes: 'SIMULAÇÃO • Estrias prateadas / umidade detectadas em 12 pçs no turno', responsavel: 'Operador (' + sampleMachine.id + ')' },
      { tipo: 'PARADA', maquina: sampleMachine.id, op: sampleMachine.op, peca: sampleMachine.peca, detalhes: 'SIMULAÇÃO • +52 min • Setup / troca de molde', responsavel: 'Trocador de Molde' },
      { tipo: 'MOLDES', maquina: sampleMachine.id, op: sampleMachine.op, peca: sampleMachine.peca, detalhes: 'SIMULAÇÃO • Molde 115 montado (38 min) • aguardando Regulador', responsavel: 'Trocador de Molde' }
    ];
    const pick = demos[Math.floor(Math.random() * demos.length)];
    Store.addEvent(pick);
    App.refresh();
  }

  function mountView(root) {
    const inp = root.querySelector('#aiSearch');
    if (inp) inp.addEventListener('input', U.debounce(function () { search = inp.value; App.refresh(); }, 220));
    const sel = root.querySelector('#aiTypeSel');
    if (sel) sel.addEventListener('change', function () { fType = sel.value; App.refresh(); });

    root.addEventListener('click', function (e) {
      const fr = e.target.closest('[data-ai-frisk]');
      if (fr) { fRisk = fr.getAttribute('data-ai-frisk'); App.refresh(); return; }

      const tg = e.target.closest('[data-ai-toggle]');
      if (tg) {
        const key = tg.getAttribute('data-ai-toggle');
        const c = cfg();
        if (key === 'mode') c.mode = c.mode === 'quality_only' ? 'all_roles' : 'quality_only';
        else c[key] = !c[key];
        if (key === 'mode' || key === 'aiEnabled' || key === 'telegramCritico') {
          if (window.Cloud && typeof Cloud.pushAiConfig === 'function') Cloud.pushAiConfig(c);
        }
        Store.commit();
        U.toast('Configuração do Analista IA atualizada.', 'ok');
        return;
      }

      const rncBtn = e.target.closest('[data-ai-rnc]');
      if (rncBtn) {
        const mid = rncBtn.getAttribute('data-ai-rnc');
        if (typeof App.openRncModal === 'function') App.openRncModal(mid ? { machineId: mid } : undefined);
        else App.go('#/rnc');
        return;
      }

      const osBtn = e.target.closest('[data-ai-os]');
      if (osBtn) {
        const mNum = osBtn.getAttribute('data-ai-os');
        if (typeof App.openMoldOsModal === 'function') App.openMoldOsModal(mNum || '');
        else App.go('#/moldes/os');
        return;
      }

      const dn = e.target.closest('[data-ai-done]');
      if (dn) {
        const id = dn.getAttribute('data-ai-done');
        const item = list().find(function (x) { return x.id === id; });
        if (item) { item.feito = !item.feito; item.lido = true; Store.commit(); }
        return;
      }

      if (e.target.closest('[data-ai-mark-all]')) {
        list().forEach(function (x) { x.lido = true; });
        Store.commit();
        U.toast('Todas as análises marcadas como lidas.', 'ok');
        return;
      }

      if (e.target.closest('[data-ai-clear]')) {
        U.confirm({ title: 'Limpar feed do Analista IA?', text: 'Os eventos originais do portal não serão apagados.', ok: 'Limpar feed' }).then(function (ok) {
          if (!ok) return;
          Store.state.aiInsights = [];
          Store.commit();
          U.toast('Feed limpo.', 'ok');
        });
        return;
      }

      if (e.target.closest('[data-ai-sim]')) {
        runSimulation();
      }
    });
  }

  return {
    onEvent: onEvent,
    cfg: cfg,
    list: list,
    unreadCount: unreadCount,
    criticalUnreadCount: criticalUnreadCount,
    renderView: renderView,
    mountView: mountView
  };
})();
