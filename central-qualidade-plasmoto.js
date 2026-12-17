/* ==========================================================================
   Central da Qualidade • Plasmoto
   Ferramentas da Qualidade 100% Web • Zero dependências externas
   OEE • Ishikawa (6Ms) • Pareto 80/20 • 5 Porquês & 5W2H • CEP & Folha Refugo
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "central_qualidade_plasmoto_v1";
  const THEME_KEY = "central_qualidade_theme";
  const $ = (id) => document.getElementById(id);

  // =========================================================================
  // Templates pré-prontos calibrados para injeção plástica na Plasmoto
  // =========================================================================
  const SIX_MS = [
    { key: "maquina", label: "Máquina (Injetora)" },
    { key: "metodo", label: "Método / Molde" },
    { key: "material", label: "Matéria-Prima" },
    { key: "maoDeObra", label: "Mão de Obra" },
    { key: "medicao", label: "Medição" },
    { key: "meioAmbiente", label: "Meio Ambiente" }
  ];

  const ISHIKAWA_TEMPLATES = {
    rebarba: {
      effect: "Rebarba excessiva na carenagem / para-lama (Injetora 04)",
      causes: {
        maquina: [
          { text: "Força de fechamento abaixo do necessário", priority: true },
          { text: "Pressão de injeção ou recalque muito alta", priority: true }
        ],
        metodo: [
          { text: "Desgaste na linha de fechamento do molde", priority: true },
          { text: "Comutação de recalque atrasada", priority: false }
        ],
        material: [
          { text: "Polímero com fluidez acima do padrão (MFI alto)", priority: false },
          { text: "Temperatura do cilindro muito elevada", priority: false }
        ],
        maoDeObra: [
          { text: "Alteração de parâmetro fora da ficha técnica", priority: false }
        ],
        medicao: [
          { text: "Manômetro / sensor de pressão descalibrado", priority: false }
        ],
        meioAmbiente: [
          { text: "Sujeira ou resíduo na face de fechamento do molde", priority: false }
        ]
      }
    },
    falha_preenchimento: {
      effect: "Falha de preenchimento (peça incompleta na extremidade)",
      causes: {
        maquina: [
          { text: "Dosagem insuficiente / almofada zerada", priority: true },
          { text: "Pressão ou velocidade de injeção baixa", priority: true }
        ],
        metodo: [
          { text: "Saída de gases do molde entupida", priority: true },
          { text: "Temperatura do molde muito fria", priority: false }
        ],
        material: [
          { text: "Alta proporção de material moído (baixa fluidez)", priority: false },
          { text: "Bico de injeção parcialmente obstruído", priority: false }
        ],
        maoDeObra: [
          { text: "Falha na conferência do nível do funil", priority: false }
        ],
        medicao: [
          { text: "Termopar com leitura incorreta no bico", priority: false }
        ],
        meioAmbiente: [
          { text: "Corrente de ar frio batendo no bico / molde", priority: false }
        ]
      }
    },
    manchas: {
      effect: "Manchas de cor / pontos pretos em peças plásticas",
      causes: {
        maquina: [
          { text: "Purga incompleta na troca de cor", priority: true },
          { text: "Resina degradada presa na rosca / bico", priority: true }
        ],
        metodo: [
          { text: "Sequência de cores do escuro para o claro", priority: true },
          { text: "Tempo de residência alto com máquina parada", priority: false }
        ],
        material: [
          { text: "Pigmento / masterbatch mal homogeneizado", priority: false },
          { text: "Contaminação no material moído", priority: true }
        ],
        maoDeObra: [
          { text: "Falta de limpeza do funil na troca de lote", priority: false }
        ],
        medicao: [
          { text: "Dosador de pigmento desregulado", priority: false }
        ],
        meioAmbiente: [
          { text: "Poeira ou óleo de lubrificação caindo na cavidade", priority: false }
        ]
      }
    },
    empenamento: {
      effect: "Rechupamento e empenamento pós-injeção",
      causes: {
        maquina: [
          { text: "Pressão ou tempo de recalque insuficiente", priority: true }
        ],
        metodo: [
          { text: "Tempo de resfriamento curto demais", priority: true },
          { text: "Canais de água do molde entupidos (resfriamento desigual)", priority: true }
        ],
        material: [
          { text: "Umidade na resina (falha na estufa/desumidificador)", priority: false }
        ],
        maoDeObra: [
          { text: "Retirada/empilhamento da peça ainda quente sem gabarito", priority: true }
        ],
        medicao: [
          { text: "Falta de conferência da temperatura da água gelada", priority: false }
        ],
        meioAmbiente: [
          { text: "Temperatura ambiente alta atrasando resfriamento", priority: false }
        ]
      }
    },
    setup: {
      effect: "Tempo elevado de Setup / Troca de Molde (> 60 min)",
      causes: {
        maquina: [
          { text: "Falta de engate rápido padronizado nas mangueiras", priority: true }
        ],
        metodo: [
          { text: "Tarefas externas feitas só depois de parar a máquina", priority: true },
          { text: "Falta de receita salva no CLP para cada molde", priority: true }
        ],
        material: [
          { text: "Matéria-prima não seca previamente na estufa", priority: true }
        ],
        maoDeObra: [
          { text: "Busca de ferramentas e presilhas durante a parada", priority: false }
        ],
        medicao: [
          { text: "Não cronometrar etapas do setup para melhorar", priority: false }
        ],
        meioAmbiente: [
          { text: "Ponte rolante ocupada ou acesso obstruído ao molde", priority: false }
        ]
      }
    },
    vazio: {
      effect: "",
      causes: {
        maquina: [],
        metodo: [],
        material: [],
        maoDeObra: [],
        medicao: [],
        meioAmbiente: []
      }
    }
  };

  const PARETO_PRESETS = {
    defeitos: {
      title: "Refugo por Defeito de Injeção — Turno Semanal (peças)",
      items: [
        { name: "Rebarba na linha de fechamento", qty: 142 },
        { name: "Peças de partida / purga", qty: 96 },
        { name: "Falha de preenchimento", qty: 58 },
        { name: "Mancha de cor / ponto preto", qty: 34 },
        { name: "Rechupamento / empenamento", qty: 19 },
        { name: "Risco no manuseio / embalagem", qty: 11 }
      ]
    },
    paradas: {
      title: "Paradas de Injetora no Mês (minutos)",
      items: [
        { name: "Setup / troca de molde e cor", qty: 420 },
        { name: "Ajuste de regulagem / processo", qty: 215 },
        { name: "Manutenção corretiva (bico/resistência)", qty: 130 },
        { name: "Falta de matéria-prima / estufa", qty: 75 },
        { name: "Aguardando liberação da Qualidade", qty: 45 },
        { name: "Limpeza / outros", qty: 25 }
      ]
    }
  };

  const DEFAULT_TALLY = [
    { name: "Rebarba", count: 0 },
    { name: "Falha de preenchimento", count: 0 },
    { name: "Mancha / contaminação de cor", count: 0 },
    { name: "Rechupamento / empenamento", count: 0 },
    { name: "Peça de partida / purga", count: 0 },
    { name: "Risco / quebra na extração", count: 0 }
  ];

  // =========================================================================
  // Persistent State
  // =========================================================================
  function createDefaultStore() {
    return {
      oeeHistory: [
        {
          id: "oee-demo-1",
          date: "Turno A • Exemplo",
          machine: "Injetora 04 (250T)",
          part: "Para-lama Dianteiro CG 160",
          disp: 86.7,
          perf: 90.2,
          qual: 96.4,
          oee: 75.4,
          good: 1272,
          scrap: 48
        }
      ],
      ishikawaCurrent: structuredClone(ISHIKAWA_TEMPLATES.rebarba),
      ishikawaSaved: [
        {
          id: "ish-demo-1",
          savedAt: new Date().toLocaleDateString("pt-BR"),
          ...structuredClone(ISHIKAWA_TEMPLATES.rebarba)
        }
      ],
      pareto: structuredClone(PARETO_PRESETS.defeitos),
      fiveWhys: {
        problem: "Rebarba excessiva no para-lama dianteiro após 2 horas de produção",
        whys: [
          "O plástico escapou pela linha de fechamento do molde durante o recalque.",
          "A pressão de recalque estava 15% acima do padrão da ficha técnica.",
          "O operador aumentou o recalque para tentar corrigir uma falha leve de preenchimento.",
          "Os canais de saída de gases do molde estavam parcialmente entupidos por resíduo.",
          "Não existia limpeza preventiva programada das saídas de gás a cada troca de molde."
        ],
        rootCause: "Falta de limpeza preventiva padrão das saídas de gases do molde no setup, levando a aumento indevido da pressão de recalque."
      },
      actions5w2h: [
        {
          id: "act-1",
          what: "Incluir limpeza das saídas de gás no checklist de setup do molde",
          why: "Evitar entupimento que força aumento de pressão e gera rebarba",
          where: "Setor de Injeção / Ferramentaria",
          who: "Líder de Setup",
          when: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
          how: "Aplicar spray limpador + ar comprimido antes de montar na injetora",
          howMuch: "Sem custo adicional",
          status: "Em andamento"
        },
        {
          id: "act-2",
          what: "Travar receita padrão do molde no CLP com senha de alteração",
          why: "Impedir ajuste fora da ficha técnica sem validação da Qualidade",
          where: "Injetora 04",
          who: "Técnico de Processos",
          when: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
          how: "Salvar parâmetros validados e ativar nível de acesso no painel",
          howMuch: "Sem custo",
          status: "Pendente"
        }
      ],
      tally: structuredClone(DEFAULT_TALLY),
      fmeaItems: [
        {
          id: "fmea-1",
          step: "Injeção / Fechamento do molde",
          mode: "Rebarba na linha de fechamento",
          effect: "Retrabalho manual ou rejeição no cliente",
          cause: "Pressão de recalque elevada ou desgaste de molde",
          control: "Inspeção visual na 1ª peça e a cada hora",
          action: "Travar receita no CLP e limpeza preventiva das saídas de gás",
          s: 7,
          o: 6,
          d: 4
        },
        {
          id: "fmea-2",
          step: "Troca de cor / Purga",
          mode: "Peça com mancha ou ponto preto",
          effect: "Refugo de lote e atraso na entrega",
          cause: "Purga incompleta ou contaminação de moído",
          control: "Checklist visual de liberação da Qualidade",
          action: "Seguir sequência de cor (claro → escuro) e padrão de purga",
          s: 6,
          o: 5,
          d: 5
        },
        {
          id: "fmea-3",
          step: "Resfriamento / Extração",
          mode: "Empenamento da carenagem",
          effect: "Peça não encaixa na montagem da moto",
          cause: "Canais de água obstruídos ou retirada ainda quente",
          control: "Teste em gabarito passa/não-passa",
          action: "Limpeza periódica de refrigeração e gabarito de resfriamento",
          s: 8,
          o: 4,
          d: 3
        }
      ],
      gutItems: [
        { id: "gut-1", problem: "Rebarba recorrente no molde 184 (Injetora 04)", g: 4, u: 5, t: 5 },
        { id: "gut-2", problem: "Tempo de setup acima de 60 min nas trocas de cor", g: 4, u: 4, t: 4 },
        { id: "gut-3", problem: "Balança de conferência de peso sem etiqueta de calibração", g: 5, u: 3, t: 3 }
      ],
      machineParams: {}
    };
  }

  // Fallback mirror of the 11 Plasmoto machines when opened standalone outside the Portal
  const FALLBACK_LIVE_DATA = {
    connectedToPortal: false,
    shiftMinutes: 600,
    syncedAt: "Base local",
    machines: [
      { id: "M01", num: 1, shortName: "Haitian MA1600 (160T)", fullName: "Máquina 1 - Haitian MA1600", op: "44335", peca: "C1237A", meta: 10000, prod: 100, refugo: 10, mp: "MP0009 • PC Preto", pesoG: 110, status: "Conforme", paradasTurno: [] },
      { id: "M02", num: 2, shortName: "Haitian SA2500 (250T)", fullName: "Máquina 2 - Haitian SA2500", op: "44599", peca: "C0818A", meta: 1000, prod: 1010, refugo: 39, mp: "MP0009", pesoG: 238, status: "Produção Finalizada", paradasTurno: [] },
      { id: "M03", num: 3, shortName: "Haitian SA2500 (250T)", fullName: "Máquina 3 - Haitian SA2500", op: "44686", peca: "7009", meta: 1500, prod: 1535, refugo: 12, mp: "MP0020", pesoG: 110, status: "Produção Finalizada", paradasTurno: [] },
      { id: "M04", num: 4, shortName: "Haitian MA2800 (280T)", fullName: "Máquina 4 - Haitian MA2800", op: "44337", peca: "C1235A", meta: 10000, prod: 7468, refugo: 0, mp: "MP0158", pesoG: 115, status: "Conforme", paradasTurno: [{ hora: "15:34", minutos: 60, motivo: "Limpeza de máquina" }] },
      { id: "M05", num: 5, shortName: "Haitian SA1200 (120T)", fullName: "Máquina 5 - Haitian SA1200", op: "44687", peca: "C1055A", meta: 4000, prod: 1385, refugo: 0, mp: "MP0020", pesoG: 33, status: "Conforme", paradasTurno: [] },
      { id: "M06", num: 6, shortName: "Yizumi UN320 A5 (320T)", fullName: "Máquina 6 - Yizumi Alphamack UN320 A5", op: "44603", peca: "15009", meta: 200, prod: 91, refugo: 2, mp: "MP0166", pesoG: 140, status: "Conforme", paradasTurno: [{ hora: "15:37", minutos: 60, motivo: "Limpeza de máquina" }] },
      { id: "M07", num: 7, shortName: "Haitian SA1600 (160T)", fullName: "Máquina 7 - Haitian SA1600", op: "44573", peca: "C1233A", meta: 10000, prod: 4191, refugo: 0, mp: "MP0017", pesoG: 144, status: "Conforme", paradasTurno: [] },
      { id: "M08", num: 8, shortName: "Yizumi UN260 A5 (260T)", fullName: "Máquina 8 - Yizumi UN260 A5", op: "44606", peca: "C0817A", meta: 1000, prod: 725, refugo: 87, mp: "MP0017", pesoG: 95, status: "Conforme", paradasTurno: [{ hora: "15:42", minutos: 60, motivo: "Limpeza de máquina" }] },
      { id: "M09", num: 9, shortName: "Yizumi UN120 A5 (120T)", fullName: "Máquina 9 - Yizumi UN120 A5", op: "44407", peca: "C0607A", meta: 5000, prod: 977, refugo: 86, mp: "MP0091", pesoG: 59, status: "Conforme", paradasTurno: [{ hora: "15:48", minutos: 60, motivo: "Limpeza de máquina" }] },
      { id: "M10", num: 10, shortName: "Chen Hsong JM160 (160T)", fullName: "Máquina 10 - Chen Hsong Jetmaster JM160", op: "44574", peca: "C1234A", meta: 10000, prod: 5942, refugo: 0, mp: "MP0009", pesoG: 92, status: "Conforme", paradasTurno: [] },
      { id: "M11", num: 11, shortName: "Yizumi UN320 A5 (320T)", fullName: "Máquina 11 - Yizumi UN320 A5", op: "44681", peca: "19001", meta: 500, prod: 545, refugo: 0, mp: "MP0063+MP0094+MP0272", pesoG: 188, status: "Produção Finalizada", paradasTurno: [{ hora: "15:46", minutos: 60, motivo: "Limpeza de máquina" }] }
    ],
    rncs: [
      {
        id: "RNC-2026-001",
        data: "18/11/2026",
        maquinaId: "M08",
        maquinaNome: "Máquina 8 - Yizumi UN260 A5",
        op: "44606",
        peca: "C0817A",
        mp: "MP0017 - SANGEL CRISTAL NOVO",
        qtd: 87,
        gravidade: "Alta",
        status: "Aberta",
        descricao: "Trinca / Quebra na desmoldagem identificada durante inspeção de processo (taxa acima da meta SGQ 2,5%).",
        contencao: "Segregar 87 peças não conformes; acionar regulador para revisão dos pinos extratores."
      }
    ]
  };

  let liveData = structuredClone(FALLBACK_LIVE_DATA);
  let selectedMachineId = "ALL";
  let oeeStops = [];

  let store = loadStore();
  let actionFilter = "all";

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultStore();
      return { ...createDefaultStore(), ...JSON.parse(raw) };
    } catch {
      return createDefaultStore();
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {}
    renderDashboard();
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg, ms = 3000) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    $("toastContainer").appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s";
      setTimeout(() => el.remove(), 260);
    }, ms);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadSvgAsPng(svgContainerEl, filename) {
    const svg = svgContainerEl.querySelector("svg");
    if (!svg) return;
    const clone = svg.cloneNode(true);
    const w = Number(clone.getAttribute("width")) || 960;
    const h = Number(clone.getAttribute("height")) || 500;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

    const svgStr = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w * 1.5;
      canvas.height = h * 1.5;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = document.documentElement.getAttribute("data-theme") === "light" ? "#ffffff" : "#0d1420";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);

      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = filename;
      a.click();
      showToast("Imagem PNG baixada!");
    };
    img.src = url;
  }

  // =========================================================================
  // Navigation
  // =========================================================================
  function switchView(viewName) {
    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === viewName);
    });
    $("sidebar").classList.remove("open");
  }

  // =========================================================================
  // 1. DASHBOARD
  // =========================================================================
  function renderDashboard() {
    const lastOee = store.oeeHistory[0];
    if (lastOee) {
      $("dashOeeValue").textContent = `${lastOee.oee.toFixed(1).replace(".", ",")}%`;
      $("dashOeeMeta").textContent = `${lastOee.machine} • ${lastOee.part}`;
    } else {
      $("dashOeeValue").textContent = "--%";
      $("dashOeeMeta").textContent = "Nenhum turno salvo ainda";
    }

    const sortedPareto = [...(store.pareto.items || [])].sort((a, b) => b.qty - a.qty);
    const totalPareto = sortedPareto.reduce((s, x) => s + Number(x.qty || 0), 0);
    $("dashParetoTotal").textContent = totalPareto.toLocaleString("pt-BR");
    $("dashParetoTop").textContent = sortedPareto.length
      ? `Principal: ${sortedPareto[0].name}`
      : "Sem itens lançados";

    $("dashIshikawaCount").textContent = store.ishikawaSaved.length;

    const openAct = store.actions5w2h.filter((a) => a.status !== "Concluído").length;
    const doneAct = store.actions5w2h.filter((a) => a.status === "Concluído").length;
    $("dashActionsOpen").textContent = openAct;
    $("dashActionsDone").textContent = `${doneAct} concluída(s)`;
  }

  // =========================================================================
  // 2. OEE CALCULATOR
  // =========================================================================
  function calculateOee() {
    const planned = Math.max(1, Number($("oeePlannedMin").value) || 0);
    const schedStop = Math.max(0, Number($("oeeScheduledStop").value) || 0);
    const setupStop = Math.max(0, Number($("oeeSetupStop").value) || 0);
    const unplanStop = Math.max(0, Number($("oeeUnplannedStop").value) || 0);

    const idealCycleSec = Math.max(0.1, Number($("oeeIdealCycle").value) || 1);
    const cavities = Math.max(1, Number($("oeeCavities").value) || 1);
    const totalProduced = Math.max(0, Number($("oeeTotalProduced").value) || 0);
    const scrap = Math.min(totalProduced, Math.max(0, Number($("oeeScrap").value) || 0));
    const good = Math.max(0, totalProduced - scrap);

    $("oeeGoodPiecesOut").textContent = `${good.toLocaleString("pt-BR")} peças boas`;

    const availableTime = Math.max(1, planned - schedStop);
    const totalDowntime = setupStop + unplanStop;
    const runTime = Math.max(0, availableTime - totalDowntime);

    const disp = Math.min(1, runTime / availableTime);
    // Theoretical output during runTime (sec) = (runTime * 60 / idealCycleSec) * cavities
    const theoreticalPieces = runTime > 0 ? ((runTime * 60) / idealCycleSec) * cavities : 0;
    const perfRaw = theoreticalPieces > 0 ? totalProduced / theoreticalPieces : 0;
    const perf = Math.min(1.25, perfRaw); // allow seeing if running slightly faster than spec
    const perfForOee = Math.min(1, perfRaw);
    const qual = totalProduced > 0 ? good / totalProduced : 0;
    const oee = disp * perfForOee * qual;

    const dispPct = disp * 100;
    const perfPct = perf * 100;
    const qualPct = qual * 100;
    const oeePct = oee * 100;

    // Gauge update (circumference = 2 * pi * 90 = 565.48)
    const circ = 565.48;
    const offset = circ - (Math.min(100, oeePct) / 100) * circ;
    const circle = $("oeeGaugeCircle");
    circle.style.strokeDashoffset = offset.toFixed(2);

    const badge = $("oeeStatusBadge");
    badge.className = "badge";
    if (oeePct >= 85) {
      circle.style.stroke = "#10b981";
      badge.classList.add("badge-success");
      badge.textContent = "Classe Mundial (≥ 85%)";
    } else if (oeePct >= 70) {
      circle.style.stroke = "#38bdf8";
      badge.classList.add("badge-info");
      badge.textContent = "Bom Desempenho";
    } else if (oeePct >= 55) {
      circle.style.stroke = "#f59e0b";
      badge.classList.add("badge-warning");
      badge.textContent = "Atenção — Margem de Melhoria";
    } else {
      circle.style.stroke = "#ef4444";
      badge.classList.add("badge-danger");
      badge.textContent = "Crítico — Atacar Perdas";
    }

    $("oeeGlobalPct").textContent = `${oeePct.toFixed(1).replace(".", ",")}%`;
    $("oeeDispPct").textContent = `${dispPct.toFixed(1).replace(".", ",")}%`;
    $("oeePerfPct").textContent = `${perfPct.toFixed(1).replace(".", ",")}%`;
    $("oeeQualPct").textContent = `${qualPct.toFixed(1).replace(".", ",")}%`;

    $("oeeDispBar").style.width = `${Math.min(100, dispPct)}%`;
    $("oeePerfBar").style.width = `${Math.min(100, perfPct)}%`;
    $("oeeQualBar").style.width = `${Math.min(100, qualPct)}%`;

    const realCycleSec = totalProduced > 0 && runTime > 0 ? (runTime * 60) / (totalProduced / cavities) : 0;
    const lostByStop = Math.round(((totalDowntime * 60) / idealCycleSec) * cavities);
    const lostBySpeed = Math.max(0, Math.round(theoreticalPieces - totalProduced));

    $("oeeDispDetail").textContent = `Rodando ${runTime} min de ${availableTime} min úteis • Perda aprox.: ${lostByStop} peças (${setupStop} min setup + ${unplanStop} min paradas)`;
    $("oeePerfDetail").textContent = `Ciclo real médio: ${realCycleSec ? realCycleSec.toFixed(1) + "s" : "--"} (padrão ${idealCycleSec}s) • Perda velocidade: ${lostBySpeed} peças`;
    $("oeeQualDetail").textContent = `${good} boas / ${scrap} refugadas (${(100 - qualPct).toFixed(1)}% de refugo)`;

    // Automatic shop-floor diagnostic
    const losses = [
      { name: "Disponibilidade (setup/paradas)", pct: dispPct, pieces: lostByStop, tip: setupStop >= unplanStop ? "O maior gargalo está no tempo de setup/troca de molde. Vale aplicar SMED (preparar molde, mangueiras e matéria-prima antes de parar a injetora)." : "O maior gargalo está em paradas não programadas (quebras/ajustes). Registre os motivos no Gráfico de Pareto para atacar a causa principal." },
      { name: "Performance (ciclo lento)", pct: Math.min(100, perfPct), pieces: lostBySpeed, tip: `A injetora rodou em ciclo médio de ${realCycleSec.toFixed(1)}s contra ${idealCycleSec}s da ficha técnica. Confira canais de refrigeração do molde e tempo de resfriamento.` },
      { name: "Qualidade (refugo)", pct: qualPct, pieces: scrap, tip: "O refugo está pesando no resultado. Lance os tipos de defeito na Folha de Refugo / Ishikawa para atacar rebarba, purga ou falha de preenchimento." }
    ].sort((a, b) => a.pct - b.pct);

    const worst = losses[0];
    $("oeeDiagnosticText").textContent = `Principal oportunidade hoje: ${worst.name} (${worst.pct.toFixed(1)}% • ~${worst.pieces} peças perdidas). ${worst.tip}`;

    return {
      disp: Number(dispPct.toFixed(1)),
      perf: Number(perfPct.toFixed(1)),
      qual: Number(qualPct.toFixed(1)),
      oee: Number(oeePct.toFixed(1)),
      good,
      scrap
    };
  }

  function renderOeeHistory() {
    const tbody = $("oeeHistoryBody");
    if (!store.oeeHistory.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--text-soft);">Nenhum turno salvo ainda.</td></tr>`;
      return;
    }
    tbody.innerHTML = store.oeeHistory
      .map((row) => {
        const badgeCls = row.oee >= 85 ? "badge-success" : row.oee >= 70 ? "badge-info" : row.oee >= 55 ? "badge-warning" : "badge-danger";
        return `
          <tr>
            <td>${escapeHtml(row.date)}</td>
            <td><strong>${escapeHtml(row.machine)}</strong></td>
            <td>${escapeHtml(row.part)}</td>
            <td>${row.disp.toFixed(1)}%</td>
            <td>${row.perf.toFixed(1)}%</td>
            <td>${row.qual.toFixed(1)}%</td>
            <td><span class="badge ${badgeCls}">${row.oee.toFixed(1)}%</span></td>
            <td>${row.good} / <span class="text-danger">${row.scrap}</span></td>
            <td><button class="btn btn-ghost btn-sm text-danger del-oee-btn" data-id="${escapeHtml(row.id)}">✕</button></td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll(".del-oee-btn").forEach((b) => {
      b.addEventListener("click", () => {
        store.oeeHistory = store.oeeHistory.filter((x) => x.id !== b.dataset.id);
        saveStore();
        renderOeeHistory();
      });
    });
  }

  // =========================================================================
  // 3. ISHIKAWA (6Ms) — LIVE SVG FISHBONE
  // =========================================================================
  function renderIshikawa() {
    const data = store.ishikawaCurrent;
    $("ishikawaEffectInput").value = data.effect || "";

    // Render 6M editor cards
    $("ishikawaSixMGrid").innerHTML = SIX_MS.map((m) => {
      const list = data.causes[m.key] || [];
      return `
        <div class="m-card" data-mkey="${m.key}">
          <h4>${m.label}</h4>
          <div class="cause-list">
            ${
              list.length
                ? list
                    .map(
                      (c, idx) => `
                  <div class="cause-row ${c.priority ? "priority" : ""}">
                    <button class="cause-icon-btn ${c.priority ? "star-on" : ""}" data-action="star" data-m="${m.key}" data-i="${idx}" title="Marcar como causa raiz provável">★</button>
                    <span>${escapeHtml(c.text)}</span>
                    <button class="cause-icon-btn" data-action="del" data-m="${m.key}" data-i="${idx}" title="Remover">✕</button>
                  </div>`
                    )
                    .join("")
                : `<div style="font-size:0.78rem;color:var(--text-soft);">Nenhuma causa listada</div>`
            }
          </div>
          <div class="cause-add-row">
            <input type="text" placeholder="Adicionar causa..." data-minput="${m.key}" />
            <button type="button" class="btn btn-secondary btn-sm" data-madd="${m.key}">+</button>
          </div>
        </div>`;
    }).join("");

    // Bind 6M interactions
    $("ishikawaSixMGrid").querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mKey = btn.dataset.m;
        const idx = Number(btn.dataset.i);
        if (btn.dataset.action === "star") {
          store.ishikawaCurrent.causes[mKey][idx].priority = !store.ishikawaCurrent.causes[mKey][idx].priority;
        } else if (btn.dataset.action === "del") {
          store.ishikawaCurrent.causes[mKey].splice(idx, 1);
        }
        saveStore();
        renderIshikawa();
      });
    });

    $("ishikawaSixMGrid").querySelectorAll("[data-madd]").forEach((btn) => {
      const addCause = () => {
        const mKey = btn.dataset.madd;
        const inp = $("ishikawaSixMGrid").querySelector(`[data-minput="${mKey}"]`);
        const val = (inp.value || "").trim();
        if (!val) return;
        store.ishikawaCurrent.causes[mKey].push({ text: val, priority: false });
        saveStore();
        renderIshikawa();
      };
      btn.addEventListener("click", addCause);
      const inp = $("ishikawaSixMGrid").querySelector(`[data-minput="${btn.dataset.madd}"]`);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addCause();
        }
      });
    });

    renderIshikawaSvg();
    renderIshikawaSavedList();
  }

  function wrapLabel(text, maxChars) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length <= maxChars) {
        cur = (cur + " " + w).trim();
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }

  function renderIshikawaSvg() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const textCol = isLight ? "#0f172a" : "#eef3fa";
    const mutedCol = isLight ? "#475569" : "#9aa8be";
    const spineCol = isLight ? "#334155" : "#64748b";
    const boxFill = isLight ? "#f8fafc" : "#151e2e";

    const W = 1040;
    const H = 480;
    const midY = 240;
    const topBranches = [
      { key: "maquina", label: "MÁQUINA (INJETORA)", x: 240 },
      { key: "metodo", label: "MÉTODO / MOLDE", x: 500 },
      { key: "material", label: "MATÉRIA-PRIMA", x: 740 }
    ];
    const botBranches = [
      { key: "maoDeObra", label: "MÃO DE OBRA", x: 240 },
      { key: "medicao", label: "MEDIÇÃO", x: 500 },
      { key: "meioAmbiente", label: "MEIO AMBIENTE", x: 740 }
    ];

    let svgParts = [];
    // Spine
    svgParts.push(`<line x1="40" y1="${midY}" x2="815" y2="${midY}" stroke="${spineCol}" stroke-width="4" stroke-linecap="round"/>`);
    svgParts.push(`<polygon points="822,${midY} 805,${midY - 9} 805,${midY + 9}" fill="#f97316"/>`);

    // Head (Effect box)
    const effLines = wrapLabel(store.ishikawaCurrent.effect || "Defina o problema acima", 20);
    svgParts.push(`<rect x="826" y="${midY - 58}" width="196" height="116" rx="14" fill="rgba(249,115,22,0.16)" stroke="#f97316" stroke-width="2.5"/>`);
    svgParts.push(`<text x="924" y="${midY - 34}" text-anchor="middle" fill="#f97316" font-size="11" font-weight="800">EFEITO / PROBLEMA</text>`);
    effLines.forEach((ln, i) => {
      svgParts.push(`<text x="924" y="${midY - 8 + i * 19}" text-anchor="middle" fill="${textCol}" font-size="13.5" font-weight="700">${escapeHtml(ln)}</text>`);
    });

    const drawBranch = (branch, isTop) => {
      const startX = branch.x - 80;
      const startY = isTop ? 48 : H - 48;
      svgParts.push(`<line x1="${startX}" y1="${startY}" x2="${branch.x}" y2="${midY}" stroke="${spineCol}" stroke-width="2.5"/>`);

      const pillY = isTop ? 18 : H - 42;
      svgParts.push(`<rect x="${startX - 78}" y="${pillY}" width="166" height="26" rx="8" fill="${boxFill}" stroke="#f97316" stroke-width="1.5"/>`);
      svgParts.push(`<text x="${startX + 5}" y="${pillY + 17}" text-anchor="middle" fill="#f97316" font-size="11" font-weight="800">${branch.label}</text>`);

      const causes = (store.ishikawaCurrent.causes[branch.key] || []).slice(0, 4);
      causes.forEach((c, idx) => {
        const t = (idx + 1) / (causes.length + 1);
        const px = startX + (branch.x - startX) * t;
        const py = startY + (midY - startY) * t;
        const lineEndX = px - 14;
        const col = c.priority ? "#f97316" : mutedCol;
        const weight = c.priority ? "700" : "500";
        svgParts.push(`<line x1="${lineEndX}" y1="${py}" x2="${px}" y2="${py}" stroke="${col}" stroke-width="${c.priority ? 2.4 : 1.5}"/>`);
        const shortTxt = c.text.length > 30 ? c.text.slice(0, 29) + "…" : c.text;
        svgParts.push(`<text x="${lineEndX - 5}" y="${py + 4}" text-anchor="end" fill="${c.priority ? "#fb923c" : textCol}" font-size="11.5" font-weight="${weight}">${c.priority ? "★ " : ""}${escapeHtml(shortTxt)}</text>`);
      });
    };

    topBranches.forEach((b) => drawBranch(b, true));
    botBranches.forEach((b) => drawBranch(b, false));

    $("ishikawaSvgWrap").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svgParts.join("")}</svg>`;
  }

  function renderIshikawaSavedList() {
    const wrap = $("ishikawaSavedList");
    if (!store.ishikawaSaved.length) {
      wrap.innerHTML = `<span style="color:var(--text-soft);font-size:0.84rem;">Nenhuma análise salva ainda.</span>`;
      return;
    }
    wrap.innerHTML = store.ishikawaSaved
      .map(
        (item) => `
        <div class="saved-chip" data-load-ish="${escapeHtml(item.id)}">
          <span><strong>${escapeHtml(item.effect || "Sem título")}</strong> (${escapeHtml(item.savedAt)})</span>
          <button type="button" class="cause-icon-btn" data-del-ish="${escapeHtml(item.id)}" title="Excluir">✕</button>
        </div>`
      )
      .join("");

    wrap.querySelectorAll("[data-load-ish]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.dataset.delIsh) return;
        const found = store.ishikawaSaved.find((x) => x.id === el.dataset.loadIsh);
        if (found) {
          store.ishikawaCurrent = {
            effect: found.effect,
            causes: structuredClone(found.causes)
          };
          saveStore();
          renderIshikawa();
          showToast("Análise Ishikawa carregada!");
        }
      });
    });

    wrap.querySelectorAll("[data-del-ish]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        store.ishikawaSaved = store.ishikawaSaved.filter((x) => x.id !== btn.dataset.delIsh);
        saveStore();
        renderIshikawaSavedList();
      });
    });
  }

  // =========================================================================
  // 4. PARETO CHART (80/20)
  // =========================================================================
  function renderPareto() {
    $("paretoTitleInput").value = store.pareto.title || "";
    $("paretoChartHeading").textContent = store.pareto.title || "Gráfico de Pareto";

    const sorted = [...(store.pareto.items || [])].sort((a, b) => Number(b.qty) - Number(a.qty));
    const total = sorted.reduce((s, i) => s + Number(i.qty || 0), 0);
    $("paretoTotalBadge").textContent = `Total: ${total.toLocaleString("pt-BR")}`;

    let running = 0;
    const enriched = sorted.map((item, idx) => {
      const pct = total > 0 ? (item.qty / total) * 100 : 0;
      const prevCum = running;
      running += pct;
      const isVital = prevCum < 80;
      return { ...item, idx, pct, cum: Math.min(100, running), isVital };
    });

    // Table (with inline editable quantity)
    $("paretoTableBody").innerHTML = enriched.length
      ? enriched
          .map(
            (r) => `
          <tr>
            <td><strong>${escapeHtml(r.name)}</strong> ${r.isVital ? '<span class="badge badge-accent">80%</span>' : ""}</td>
            <td><input type="number" class="pareto-qty-input" min="1" step="1" value="${r.qty}" data-edit-pareto="${escapeHtml(r.name)}" /></td>
            <td>${r.pct.toFixed(1)}%</td>
            <td>${r.cum.toFixed(1)}%</td>
            <td><button class="btn btn-ghost btn-sm text-danger del-pareto-btn" data-name="${escapeHtml(r.name)}">✕</button></td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" style="text-align:center;color:var(--text-soft);">Adicione defeitos ou paradas acima.</td></tr>`;

    $("paretoTableBody").querySelectorAll("[data-edit-pareto]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const val = Math.max(1, Number(inp.value) || 1);
        const found = store.pareto.items.find((x) => x.name === inp.dataset.editPareto);
        if (found) found.qty = val;
        saveStore();
        renderPareto();
      });
    });

    $("paretoTableBody").querySelectorAll(".del-pareto-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = store.pareto.items.findIndex((x) => x.name === b.dataset.name);
        if (idx >= 0) store.pareto.items.splice(idx, 1);
        saveStore();
        renderPareto();
      });
    });

    // Summary 80/20
    const vitals = enriched.filter((x) => x.isVital);
    if (vitals.length) {
      const names = vitals.map((v) => `${v.name} (${v.pct.toFixed(0)}%)`).join(", ");
      const vitalSum = vitals.reduce((s, v) => s + v.pct, 0);
      $("paretoSummaryText").textContent = `Atacando apenas ${vitals.length} causa(s) — ${names} — você resolve cerca de ${vitalSum.toFixed(1)}% de todo o problema.`;
    } else {
      $("paretoSummaryText").textContent = "Cadastre ao menos 1 ocorrência para visualizar a análise 80/20.";
    }

    // SVG Pareto Chart
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const textCol = isLight ? "#0f172a" : "#eef3fa";
    const mutedCol = isLight ? "#64748b" : "#9aa8be";
    const gridCol = isLight ? "rgba(15,23,42,0.1)" : "rgba(255,255,255,0.08)";

    const W = 700;
    const H = 360;
    const padL = 52;
    const padR = 54;
    const padT = 26;
    const padB = 82;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(1, ...enriched.map((x) => x.qty));

    let svg = [];
    // Horizontal grid + right axis %
    [0, 20, 40, 60, 80, 100].forEach((p) => {
      const y = padT + plotH - (p / 100) * plotH;
      const is80 = p === 80;
      svg.push(
        `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${is80 ? "#f97316" : gridCol}" stroke-dasharray="${is80 ? "6,4" : ""}" stroke-width="${is80 ? 1.6 : 1}"/>`
      );
      svg.push(`<text x="${W - padR + 8}" y="${y + 4}" fill="${is80 ? "#f97316" : mutedCol}" font-size="11" font-weight="${is80 ? 700 : 500}">${p}%</text>`);
      const leftVal = Math.round((p / 100) * maxVal);
      svg.push(`<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${mutedCol}" font-size="11">${leftVal}</text>`);
    });

    if (enriched.length) {
      const step = plotW / enriched.length;
      const barW = Math.min(58, step * 0.62);
      const pts = [];

      enriched.forEach((item, i) => {
        const cx = padL + step * i + step / 2;
        const barH = (item.qty / maxVal) * plotH;
        const by = padT + plotH - barH;
        const fill = item.isVital ? "#38bdf8" : "rgba(148,163,184,0.45)";

        svg.push(`<rect x="${cx - barW / 2}" y="${by}" width="${barW}" height="${barH}" rx="5" fill="${fill}"/>`);
        svg.push(`<text x="${cx}" y="${by - 6}" text-anchor="middle" fill="${textCol}" font-size="11" font-weight="700">${item.qty}</text>`);

        const label = item.name.length > 15 ? item.name.slice(0, 14) + "…" : item.name;
        svg.push(`<text x="${cx}" y="${padT + plotH + 16}" text-anchor="end" transform="rotate(-24 ${cx} ${padT + plotH + 16})" fill="${mutedCol}" font-size="11">${escapeHtml(label)}</text>`);

        const py = padT + plotH - (item.cum / 100) * plotH;
        pts.push({ x: cx, y: py, cum: item.cum });
      });

      const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      svg.push(`<polyline points="${poly}" fill="none" stroke="#f97316" stroke-width="3" stroke-linejoin="round"/>`);
      pts.forEach((p) => {
        svg.push(`<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#f97316" stroke="#0b111b" stroke-width="1.5"/>`);
      });
    }

    $("paretoSvgWrap").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg.join("")}</svg>`;
  }

  // =========================================================================
  // 5. 5 PORQUÊS & 5W2H
  // =========================================================================
  function render5WhysAnd5W2H() {
    const fw = store.fiveWhys;
    $("whyProblem").value = fw.problem || "";
    for (let i = 0; i < 5; i++) {
      $(`why${i + 1}`).value = fw.whys?.[i] || "";
    }
    $("whyRootCause").value = fw.rootCause || "";

    const filtered = store.actions5w2h.filter((a) => actionFilter === "all" || a.status === actionFilter);
    const tbody = $("action5w2hBody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-soft);">Nenhuma ação neste filtro.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (a) => `
        <tr>
          <td><strong>${escapeHtml(a.what)}</strong></td>
          <td><div>${escapeHtml(a.where || "-")}</div><small style="color:var(--text-soft);">${escapeHtml(a.why || "")}</small></td>
          <td>${escapeHtml(a.who)}</td>
          <td>${escapeHtml(a.when || "-")}</td>
          <td><div>${escapeHtml(a.how || "-")}</div><small style="color:var(--text-soft);">${escapeHtml(a.howMuch || "")}</small></td>
          <td>
            <select class="status-select" data-act-status="${escapeHtml(a.id)}">
              <option value="Pendente" ${a.status === "Pendente" ? "selected" : ""}>Pendente</option>
              <option value="Em andamento" ${a.status === "Em andamento" ? "selected" : ""}>Em andamento</option>
              <option value="Concluído" ${a.status === "Concluído" ? "selected" : ""}>Concluído</option>
            </select>
          </td>
          <td><button class="btn btn-ghost btn-sm text-danger" data-del-act="${escapeHtml(a.id)}">✕</button></td>
        </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-act-status]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const found = store.actions5w2h.find((x) => x.id === sel.dataset.actStatus);
        if (found) found.status = sel.value;
        saveStore();
        render5WhysAnd5W2H();
      });
    });

    tbody.querySelectorAll("[data-del-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.actions5w2h = store.actions5w2h.filter((x) => x.id !== btn.dataset.delAct);
        saveStore();
        render5WhysAnd5W2H();
      });
    });
  }

  // =========================================================================
  // 6. CEP (Cp / Cpk + Control Chart) & FOLHA DE VERIFICAÇÃO
  // =========================================================================
  function renderCep() {
    const raw = $("cepValuesInput").value || "";
    const nums = raw
      .replace(/;/g, ",")
      .split(/[\s,\n]+/)
      .map((s) => Number(s.replace(",", ".")))
      .filter((n) => !Number.isNaN(n));

    const lsl = Number($("cepLsl").value);
    const usl = Number($("cepUsl").value);

    if (nums.length < 2) {
      $("cepMeanOut").textContent = "--";
      $("cepStdOut").textContent = "--";
      $("cepCpOut").textContent = "--";
      $("cepCpkOut").textContent = "--";
      $("cepOosOut").textContent = "0";
      $("cepVerdictText").textContent = "Digite pelo menos 2 medições para calcular Cp, Cpk e o gráfico.";
      $("cepSvgWrap").innerHTML = "";
      return;
    }

    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (nums.length - 1);
    const std = Math.sqrt(variance);
    const ucl = mean + 3 * std;
    const lcl = mean - 3 * std;

    const cp = std > 0 ? (usl - lsl) / (6 * std) : 0;
    const cpk = std > 0 ? Math.min((usl - mean) / (3 * std), (mean - lsl) / (3 * std)) : 0;
    const oos = nums.filter((v) => v < lsl || v > usl).length;

    $("cepMeanOut").textContent = mean.toFixed(2);
    $("cepStdOut").textContent = std.toFixed(3);
    $("cepCpOut").textContent = std > 0 ? cp.toFixed(2) : "∞";
    $("cepCpkOut").textContent = std > 0 ? cpk.toFixed(2) : "∞";
    $("cepOosOut").textContent = String(oos);

    let verdict = "";
    if (oos > 0) {
      verdict = `Atenção: há ${oos} amostra(s) FORA dos limites de especificação (${lsl} a ${usl}). Parar e conferir regulagem de dosagem/recalque na injetora.`;
    } else if (cpk >= 1.33) {
      verdict = `Processo CAPAZ e estável (Cpk = ${cpk.toFixed(2)} ≥ 1,33). A injetora está mantendo a característica bem centrada dentro da especificação.`;
    } else if (cpk >= 1.0) {
      verdict = `Processo ACEITÁVEL, mas próximo do limite (Cpk = ${cpk.toFixed(2)}). Vale monitorar variação de peso/dosagem e temperatura das zonas.`;
    } else {
      verdict = `Processo INCAPAZ (Cpk = ${cpk.toFixed(2)} < 1,00). Alta chance de gerar refugo — necessário centralizar o processo ou reduzir a variação.`;
    }
    $("cepVerdictText").textContent = verdict;

    // SVG Control Chart
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const mutedCol = isLight ? "#64748b" : "#9aa8be";
    const W = 680;
    const H = 260;
    const padL = 52;
    const padR = 54;
    const padT = 20;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const minY = Math.min(...nums, lsl, lcl) - Math.max(0.2, std);
    const maxY = Math.max(...nums, usl, ucl) + Math.max(0.2, std);
    const yPos = (val) => padT + plotH - ((val - minY) / Math.max(0.001, maxY - minY)) * plotH;

    let svg = [];
    const drawHLine = (val, label, col, dash = "") => {
      const y = yPos(val);
      svg.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${col}" stroke-dasharray="${dash}" stroke-width="1.5"/>`);
      svg.push(`<text x="${W - padR + 6}" y="${y + 4}" fill="${col}" font-size="10.5" font-weight="700">${label}</text>`);
      svg.push(`<text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="${mutedCol}" font-size="10">${val.toFixed(1)}</text>`);
    };

    drawHLine(usl, "LSE", "#ef4444", "5,4");
    drawHLine(lsl, "LIE", "#ef4444", "5,4");
    drawHLine(mean, "Média", "#10b981");

    const step = nums.length > 1 ? plotW / (nums.length - 1) : 0;
    const pts = nums.map((v, i) => ({ x: padL + i * step, y: yPos(v), v }));
    svg.push(`<polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#38bdf8" stroke-width="2.5"/>`);
    pts.forEach((p, i) => {
      const bad = p.v < lsl || p.v > usl;
      svg.push(`<circle cx="${p.x}" cy="${p.y}" r="${bad ? 5.5 : 4}" fill="${bad ? "#ef4444" : "#38bdf8"}"/>`);
      svg.push(`<text x="${p.x}" y="${H - 10}" text-anchor="middle" fill="${mutedCol}" font-size="10">${i + 1}</text>`);
    });

    $("cepSvgWrap").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg.join("")}</svg>`;
  }

  function renderTally() {
    const total = store.tally.reduce((s, x) => s + x.count, 0);
    $("tallyTotalCount").textContent = total;
    $("tallyList").innerHTML = store.tally
      .map(
        (item, idx) => `
        <div class="tally-row">
          <span class="tally-name">${escapeHtml(item.name)}</span>
          <div class="tally-controls">
            <button type="button" class="tally-btn" data-tminus="${idx}">−</button>
            <span class="tally-count">${item.count}</span>
            <button type="button" class="tally-btn plus" data-tplus="${idx}">+</button>
          </div>
        </div>`
      )
      .join("");

    $("tallyList").querySelectorAll("[data-tplus]").forEach((b) => {
      b.addEventListener("click", () => {
        store.tally[Number(b.dataset.tplus)].count += 1;
        saveStore();
        renderTally();
      });
    });

    $("tallyList").querySelectorAll("[data-tminus]").forEach((b) => {
      b.addEventListener("click", () => {
        const i = Number(b.dataset.tminus);
        store.tally[i].count = Math.max(0, store.tally[i].count - 1);
        saveStore();
        renderTally();
      });
    });
  }

  // =========================================================================
  // Bind Events & Init
  // =========================================================================
  function bindEvents() {
    // Theme toggle
    $("themeToggleBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      renderIshikawaSvg();
      renderPareto();
      renderCep();
    });

    // Navigation
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-jump]").forEach((card) => {
      card.addEventListener("click", () => switchView(card.dataset.jump));
    });
    $("goOeeQuickBtn").addEventListener("click", () => switchView("oee"));
    $("mobileMenuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("printCurrentBtn").addEventListener("click", () => window.print());

    // Share / Backup Modal
    const openShare = () => $("shareModal").classList.remove("hidden");
    $("openShareModalBtn").addEventListener("click", openShare);
    $("mobileShareBtn").addEventListener("click", openShare);
    $("dashCloudCard").addEventListener("click", openShare);
    $("closeShareModalBtn").addEventListener("click", () => $("shareModal").classList.add("hidden"));
    $("shareModal").addEventListener("click", (e) => {
      if (e.target === $("shareModal")) $("shareModal").classList.add("hidden");
    });

    $("exportBackupBtn").addEventListener("click", () => {
      downloadFile(
        `backup-central-qualidade-plasmoto-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(store, null, 2),
        "application/json;charset=utf-8"
      );
      showToast("Backup completo baixado!");
    });

    $("importBackupBtn").addEventListener("click", () => $("importBackupInput").click());
    $("importBackupInput").addEventListener("change", async () => {
      const f = $("importBackupInput").files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        store = { ...createDefaultStore(), ...parsed };
        saveStore();
        renderAll();
        $("shareModal").classList.add("hidden");
        showToast("Backup restaurado com sucesso!");
      } catch {
        showToast("Arquivo JSON inválido.", 4000);
      }
      $("importBackupInput").value = "";
    });

    // OEE live recalculation
    [
      "oeePlannedMin",
      "oeeScheduledStop",
      "oeeSetupStop",
      "oeeUnplannedStop",
      "oeeIdealCycle",
      "oeeCavities",
      "oeeTotalProduced",
      "oeeScrap"
    ].forEach((id) => $(id).addEventListener("input", calculateOee));

    $("oeeSampleBtn").addEventListener("click", () => {
      $("oeeMachine").value = "Injetora 04 (250T)";
      $("oeePart").value = "Para-lama Dianteiro CG 160";
      $("oeeShift").value = "Turno A";
      $("oeePlannedMin").value = 480;
      $("oeeScheduledStop").value = 30;
      $("oeeSetupStop").value = 35;
      $("oeeUnplannedStop").value = 25;
      $("oeeIdealCycle").value = 32;
      $("oeeCavities").value = 2;
      $("oeeTotalProduced").value = 1320;
      $("oeeScrap").value = 48;
      calculateOee();
      showToast("Exemplo Plasmoto carregado!");
    });

    $("oeeSaveBtn").addEventListener("click", () => {
      const res = calculateOee();
      const entry = {
        id: "oee-" + Date.now(),
        date: `${$("oeeShift").value.trim() || "Turno"} • ${new Date().toLocaleDateString("pt-BR")}`,
        machine: $("oeeMachine").value.trim() || "Injetora",
        part: $("oeePart").value.trim() || "Peça",
        ...res
      };
      store.oeeHistory.unshift(entry);
      saveStore();
      renderOeeHistory();
      showToast(`Turno salvo com OEE de ${res.oee.toFixed(1)}% !`);
    });

    $("oeeExportCsvBtn").addEventListener("click", () => {
      const rows = [
        "Data/Turno;Injetora;Peca;Disponibilidade%;Performance%;Qualidade%;OEE%;Boas;Refugo",
        ...store.oeeHistory.map(
          (r) => `"${r.date}";"${r.machine}";"${r.part}";${r.disp};${r.perf};${r.qual};${r.oee};${r.good};${r.scrap}`
        )
      ];
      downloadFile("historico-oee-plasmoto.csv", "\uFEFF" + rows.join("\n"), "text/csv;charset=utf-8");
      showToast("Histórico OEE exportado em CSV!");
    });

    // Ishikawa events
    $("ishikawaEffectInput").addEventListener("input", () => {
      store.ishikawaCurrent.effect = $("ishikawaEffectInput").value;
      saveStore();
      renderIshikawaSvg();
    });

    $("ishikawaTemplateSelect").addEventListener("change", () => {
      const key = $("ishikawaTemplateSelect").value;
      if (!key || !ISHIKAWA_TEMPLATES[key]) return;
      store.ishikawaCurrent = structuredClone(ISHIKAWA_TEMPLATES[key]);
      saveStore();
      renderIshikawa();
      $("ishikawaTemplateSelect").value = "";
      showToast("Modelo Ishikawa carregado!");
    });

    $("ishikawaSaveBtn").addEventListener("click", () => {
      const eff = ($("ishikawaEffectInput").value || "").trim();
      if (!eff) {
        showToast("Informe o problema/efeito antes de salvar.");
        return;
      }
      store.ishikawaSaved.unshift({
        id: "ish-" + Date.now(),
        savedAt: new Date().toLocaleDateString("pt-BR"),
        effect: eff,
        causes: structuredClone(store.ishikawaCurrent.causes)
      });
      saveStore();
      renderIshikawaSavedList();
      showToast("Análise Ishikawa salva!");
    });

    $("ishikawaDownloadPngBtn").addEventListener("click", () => {
      downloadSvgAsPng($("ishikawaSvgWrap"), "ishikawa-plasmoto.png");
    });

    $("ishikawaTo5WhysBtn").addEventListener("click", () => {
      store.fiveWhys.problem = store.ishikawaCurrent.effect || "";
      const starred = [];
      SIX_MS.forEach((m) => {
        (store.ishikawaCurrent.causes[m.key] || []).forEach((c) => {
          if (c.priority) starred.push(c.text);
        });
      });
      if (starred.length) store.fiveWhys.whys[0] = starred[0];
      saveStore();
      render5WhysAnd5W2H();
      switchView("action");
      showToast("Problema levado para os 5 Porquês!");
    });

    // Pareto events
    $("paretoTitleInput").addEventListener("input", () => {
      store.pareto.title = $("paretoTitleInput").value;
      $("paretoChartHeading").textContent = store.pareto.title || "Gráfico de Pareto";
      saveStore();
    });

    $("paretoPresetSelect").addEventListener("change", () => {
      const key = $("paretoPresetSelect").value;
      if (!key || !PARETO_PRESETS[key]) return;
      store.pareto = structuredClone(PARETO_PRESETS[key]);
      saveStore();
      renderPareto();
      $("paretoPresetSelect").value = "";
      showToast("Exemplo Pareto carregado!");
    });

    $("paretoAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("paretoItemName").value.trim();
      const qty = Number($("paretoItemQty").value);
      if (!name || !qty || qty <= 0) return;
      const existing = store.pareto.items.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (existing) existing.qty += qty;
      else store.pareto.items.push({ name, qty });
      $("paretoItemName").value = "";
      $("paretoItemQty").value = "";
      saveStore();
      renderPareto();
    });

    $("paretoDownloadPngBtn").addEventListener("click", () => {
      downloadSvgAsPng($("paretoSvgWrap"), "pareto-plasmoto.png");
    });

    $("paretoExportCsvBtn").addEventListener("click", () => {
      const sorted = [...store.pareto.items].sort((a, b) => b.qty - a.qty);
      const total = sorted.reduce((s, x) => s + x.qty, 0);
      let acc = 0;
      const rows = [
        "Causa;Quantidade;Percentual%;Acumulado%",
        ...sorted.map((x) => {
          const p = total ? (x.qty / total) * 100 : 0;
          acc += p;
          return `"${x.name}";${x.qty};${p.toFixed(1)};${acc.toFixed(1)}`;
        })
      ];
      downloadFile("pareto-plasmoto.csv", "\uFEFF" + rows.join("\n"), "text/csv;charset=utf-8");
      showToast("Pareto exportado em CSV!");
    });

    // 5 Whys & 5W2H events
    $("save5WhysBtn").addEventListener("click", () => {
      store.fiveWhys = {
        problem: $("whyProblem").value.trim(),
        whys: [1, 2, 3, 4, 5].map((n) => $(`why${n}`).value.trim()),
        rootCause: $("whyRootCause").value.trim()
      };
      saveStore();
      showToast("5 Porquês salvos!");
    });

    $("whySampleBtn").addEventListener("click", () => {
      store.fiveWhys = structuredClone(createDefaultStore().fiveWhys);
      saveStore();
      render5WhysAnd5W2H();
      showToast("Exemplo de 5 Porquês carregado!");
    });

    $("add5w2hForm").addEventListener("submit", (e) => {
      e.preventDefault();
      store.actions5w2h.unshift({
        id: "act-" + Date.now(),
        what: $("wWhat").value.trim(),
        why: $("wWhy").value.trim(),
        where: $("wWhere").value.trim(),
        who: $("wWho").value.trim(),
        when: $("wWhen").value,
        how: $("wHow").value.trim(),
        howMuch: $("wHowMuch").value.trim(),
        status: "Pendente"
      });
      $("add5w2hForm").reset();
      saveStore();
      render5WhysAnd5W2H();
      showToast("Ação adicionada ao 5W2H!");
    });

    $("actionStatusFilters").querySelectorAll(".pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        actionFilter = btn.dataset.filter;
        $("actionStatusFilters").querySelectorAll(".pill-btn").forEach((b) => b.classList.toggle("active", b === btn));
        render5WhysAnd5W2H();
      });
    });

    $("export5w2hCsvBtn").addEventListener("click", () => {
      const rows = [
        "O que;Por que;Onde;Quem;Quando;Como;Quanto;Status",
        ...store.actions5w2h.map(
          (a) => `"${a.what}";"${a.why}";"${a.where}";"${a.who}";"${a.when}";"${a.how}";"${a.howMuch}";"${a.status}"`
        )
      ];
      downloadFile("plano-acao-5w2h-plasmoto.csv", "\uFEFF" + rows.join("\n"), "text/csv;charset=utf-8");
      showToast("Plano 5W2H exportado em CSV!");
    });

    // CEP & Tally events
    ["cepMeasureName", "cepLsl", "cepUsl", "cepValuesInput"].forEach((id) => {
      $(id).addEventListener("input", renderCep);
    });

    $("cepSampleBtn").addEventListener("click", () => {
      $("cepMeasureName").value = "Peso Carenagem Lateral (g)";
      $("cepLsl").value = 143.0;
      $("cepUsl").value = 147.0;
      $("cepValuesInput").value = "145.1, 144.8, 145.3, 145.0, 144.6, 145.5, 145.2, 144.9, 146.2, 145.1, 144.7, 145.4, 145.0, 144.8, 145.2";
      renderCep();
      showToast("Exemplo de peso de peça carregado!");
    });

    $("tallyResetBtn").addEventListener("click", () => {
      store.tally.forEach((t) => (t.count = 0));
      saveStore();
      renderTally();
      showToast("Contadores zerados.");
    });

    $("tallyToParetoBtn").addEventListener("click", () => {
      const active = store.tally.filter((t) => t.count > 0);
      if (!active.length) {
        showToast("Conte pelo menos 1 refugo antes de enviar para o Pareto.");
        return;
      }
      store.pareto = {
        title: `Refugo do Turno (${new Date().toLocaleDateString("pt-BR")})`,
        items: active.map((a) => ({ name: a.name, qty: a.count }))
      };
      saveStore();
      renderPareto();
      switchView("pareto");
      showToast("Contagem enviada direto para o Gráfico de Pareto!");
    });

    // FMEA events
    ["fmeaS", "fmeaO", "fmeaD"].forEach((id) => $(id).addEventListener("input", updateFmeaPreview));
    $("fmeaAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const clamp10 = (v) => Math.max(1, Math.min(10, Number(v) || 1));
      store.fmeaItems.unshift({
        id: "fmea-" + Date.now(),
        step: $("fmeaStep").value.trim(),
        mode: $("fmeaMode").value.trim(),
        effect: $("fmeaEffect").value.trim(),
        cause: $("fmeaCause").value.trim(),
        control: $("fmeaControl").value.trim(),
        action: $("fmeaAction").value.trim(),
        s: clamp10($("fmeaS").value),
        o: clamp10($("fmeaO").value),
        d: clamp10($("fmeaD").value)
      });
      $("fmeaAddForm").reset();
      $("fmeaS").value = 7;
      $("fmeaO").value = 5;
      $("fmeaD").value = 4;
      updateFmeaPreview();
      saveStore();
      renderFmea();
      showToast("Item adicionado ao FMEA!");
    });

    $("fmeaSampleBtn").addEventListener("click", () => {
      store.fmeaItems = structuredClone(createDefaultStore().fmeaItems);
      saveStore();
      renderFmea();
      showToast("Exemplos PFMEA Plasmoto carregados!");
    });

    $("fmeaExportCsvBtn").addEventListener("click", () => {
      const sorted = [...store.fmeaItems].sort((a, b) => b.s * b.o * b.d - a.s * a.o * a.d);
      const rows = [
        "Etapa;Modo de Falha;Efeito;Causa;S;O;D;NPR;Controle;Acao Recomendada",
        ...sorted.map(
          (x) =>
            `"${x.step}";"${x.mode}";"${x.effect}";"${x.cause}";${x.s};${x.o};${x.d};${x.s * x.o * x.d};"${x.control}";"${x.action}"`
        )
      ];
      downloadFile("fmea-processo-plasmoto.csv", "\uFEFF" + rows.join("\n"), "text/csv;charset=utf-8");
      showToast("FMEA exportado em CSV!");
    });

    // Quick Calculators live listeners
    [
      "calcPpmTotal",
      "calcPpmBad",
      "calcOpCycle",
      "calcOpCav",
      "calcOpQty",
      "calcOpEff",
      "calcMpPartG",
      "calcMpRunnerG",
      "calcMpCav",
      "calcMpQty",
      "calcMpPigment",
      "calcMpRegrind",
      "calcNqaLot",
      "calcNqaLevel"
    ].forEach((id) => {
      $(id).addEventListener("input", renderQuickCalcs);
      $(id).addEventListener("change", renderQuickCalcs);
    });

    // GUT events
    $("gutAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const clamp5 = (v) => Math.max(1, Math.min(5, Number(v) || 1));
      store.gutItems.unshift({
        id: "gut-" + Date.now(),
        problem: $("gutProblem").value.trim(),
        g: clamp5($("gutG").value),
        u: clamp5($("gutU").value),
        t: clamp5($("gutT").value)
      });
      $("gutProblem").value = "";
      saveStore();
      renderGut();
      showToast("Item priorizado na Matriz GUT!");
    });

    $("gutSampleBtn").addEventListener("click", () => {
      store.gutItems = structuredClone(createDefaultStore().gutItems);
      saveStore();
      renderGut();
      showToast("Exemplos GUT Plasmoto carregados!");
    });

    // Live Global Machine Filter & Portal Sync controls
    $("globalMachineSelect").addEventListener("change", () => {
      selectedMachineId = $("globalMachineSelect").value || "ALL";
      renderLivePortalBar();
      applySelectedMachineToTools(false);
    });

    $("btnApplyMachineNow").addEventListener("click", () => {
      applySelectedMachineToTools(false);
    });

    $("btnRefreshPortalData").addEventListener("click", () => {
      if (window.self !== window.top) {
        window.parent.postMessage({ type: "plasmoto-request-data" }, "*");
        showToast("Sincronizando dados ao vivo das 11 máquinas...");
      } else {
        applySelectedMachineToTools(false);
      }
    });

    // Save per-machine cycle/cavities preference whenever edited
    ["oeeIdealCycle", "oeeCavities"].forEach((id) => {
      $(id).addEventListener("change", () => {
        if (selectedMachineId && selectedMachineId !== "ALL") {
          store.machineParams = store.machineParams || {};
          store.machineParams[selectedMachineId] = {
            cycle: Number($("oeeIdealCycle").value) || 32,
            cavities: Number($("oeeCavities").value) || 2
          };
          saveStore();
        }
      });
    });

    // Editable OEE stops list (add custom stop)
    $("oeeAddStopBtn").addEventListener("click", () => {
      const reason = ($("oeeNewStopReason").value || "").trim() || "Parada manual";
      const min = Math.max(1, Number($("oeeNewStopMin").value) || 0);
      const kind = $("oeeNewStopType").value || "unplanned";
      if (!min) {
        showToast("Informe os minutos da parada.");
        return;
      }
      oeeStops.push({
        id: "st-" + Date.now(),
        motivo: reason,
        minutos: min,
        isSetup: kind === "setup"
      });
      $("oeeNewStopReason").value = "";
      $("oeeNewStopMin").value = "";
      syncOeeStopsToInputs();
    });

    // Live Pareto buttons
    $("paretoLiveScrapBtn").addEventListener("click", loadLiveScrapPareto);
    $("paretoLiveStopsBtn").addEventListener("click", loadLiveStopsPareto);

    // Live RNC pickers for Ishikawa & 5 Porquês
    $("ishikawaRncSelect").addEventListener("change", () => {
      const rncId = $("ishikawaRncSelect").value;
      if (!rncId) return;
      const rnc = (liveData.rncs || []).find((r) => r.id === rncId);
      if (rnc) {
        store.ishikawaCurrent = structuredClone(ISHIKAWA_TEMPLATES.vazio);
        store.ishikawaCurrent.effect = `${rnc.id} • ${rnc.maquinaId} (${rnc.peca}) — ${rnc.descricao}`;
        store.ishikawaCurrent.causes.metodo.push({ text: `OP ${rnc.op} • ${rnc.qtd} pçs não conformes`, priority: true });
        if (rnc.mp) store.ishikawaCurrent.causes.material.push({ text: `MP: ${rnc.mp}`, priority: false });
        if (rnc.contencao) store.ishikawaCurrent.causes.maquina.push({ text: `Contenção: ${rnc.contencao}`, priority: true });
        saveStore();
        renderIshikawa();
        showToast(`Dados da ${rnc.id} carregados no Ishikawa!`);
      }
      $("ishikawaRncSelect").value = "";
    });

    $("whyRncSelect").addEventListener("change", () => {
      const rncId = $("whyRncSelect").value;
      if (!rncId) return;
      const rnc = (liveData.rncs || []).find((r) => r.id === rncId);
      if (rnc) {
        store.fiveWhys = {
          problem: `${rnc.id} (${rnc.maquinaId} • Peça ${rnc.peca} • OP ${rnc.op}): ${rnc.descricao}`,
          whys: [rnc.contencao ? `Ação imediata: ${rnc.contencao}` : "", "", "", "", ""],
          rootCause: ""
        };
        $("wWhere").value = rnc.maquinaNome || rnc.maquinaId || "";
        saveStore();
        render5WhysAnd5W2H();
        showToast(`Dados da ${rnc.id} carregados nos 5 Porquês!`);
      }
      $("whyRncSelect").value = "";
    });

    // Listen for live data & theme sync from parent Portal Qualidade SGQ 2.0 (when embedded in iframe)
    window.addEventListener("message", (event) => {
      if (!event.data) return;
      if (event.data.type === "plasmoto-theme") {
        const next = event.data.dark ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", next);
        renderIshikawaSvg();
        renderPareto();
        renderCep();
      } else if (event.data.type === "plasmoto-live-data") {
        applyIncomingPortalPayload(event.data, false);
      }
    });
  }

  // =========================================================================
  // LIVE PORTAL INTEGRATION (11 MÁQUINAS M01–M11, PARADAS E RNCs)
  // =========================================================================
  function applyIncomingPortalPayload(payload, isInitialSeed = false) {
    if (!payload || !Array.isArray(payload.machines)) return;
    const firstConnect = !liveData.connectedToPortal;
    liveData = {
      connectedToPortal: true,
      shiftMinutes: Number(payload.shiftMinutes) || 600,
      syncedAt: payload.syncedAt || new Date().toLocaleTimeString("pt-BR"),
      machines: payload.machines,
      rncs: Array.isArray(payload.rncs) ? payload.rncs : []
    };
    if (typeof payload.dark === "boolean") {
      document.documentElement.setAttribute("data-theme", payload.dark ? "dark" : "light");
    }
    populateLiveSelectors();
    renderLivePortalBar();
    if (firstConnect || isInitialSeed) {
      applySelectedMachineToTools(true);
    }
  }

  function populateLiveSelectors() {
    const sel = $("globalMachineSelect");
    const prev = selectedMachineId;
    const opts = [
      `<option value="ALL">Todas as Máquinas (Parque Fabril — ${liveData.machines.length} injetoras)</option>`,
      ...liveData.machines.map((m) => {
        const refTag = m.refugo > 0 ? ` • Refugo: ${m.refugo}` : "";
        return `<option value="${escapeHtml(m.id)}">${escapeHtml(m.id)} — ${escapeHtml(m.shortName)} | Peça ${escapeHtml(m.peca || "-")} (OP ${escapeHtml(m.op || "-")})${refTag}</option>`;
      })
    ];
    sel.innerHTML = opts.join("");
    if (prev && (prev === "ALL" || liveData.machines.some((m) => m.id === prev))) {
      sel.value = prev;
      selectedMachineId = prev;
    } else {
      sel.value = "ALL";
      selectedMachineId = "ALL";
    }

    // Populate RNC selectors in Ishikawa and 5 Whys
    const rncOpts = [
      `<option value="">Puxar de RNC aberta (${liveData.rncs.length})...</option>`,
      ...liveData.rncs.map(
        (r) =>
          `<option value="${escapeHtml(r.id)}">${escapeHtml(r.id)} • ${escapeHtml(r.maquinaId)} (${escapeHtml(r.peca)}) — ${r.qtd} pçs [${escapeHtml(r.status)}]</option>`
      )
    ].join("");
    $("ishikawaRncSelect").innerHTML = rncOpts;
    $("whyRncSelect").innerHTML = rncOpts;
  }

  function getSelectedMachine() {
    if (selectedMachineId === "ALL") return null;
    return liveData.machines.find((m) => m.id === selectedMachineId) || null;
  }

  function renderLivePortalBar() {
    $("livePortalStatusText").textContent = liveData.connectedToPortal
      ? `Ao vivo do Portal • ${liveData.syncedAt}`
      : `Base Plasmoto (${liveData.machines.length} injetoras)`;

    const m = getSelectedMachine();
    const chipsEl = $("liveMachineChips");
    if (m) {
      const stopsMin = (m.paradasTurno || []).reduce((s, p) => s + (Number(p.minutos) || 0), 0);
      const scrapPct = m.prod > 0 ? ((m.refugo / m.prod) * 100).toFixed(1) : "0.0";
      chipsEl.innerHTML = `
        <span class="live-chip">OP: <strong>${escapeHtml(m.op || "-")}</strong></span>
        <span class="live-chip">Peça: <strong>${escapeHtml(m.peca || "-")}</strong></span>
        <span class="live-chip">MP: <strong>${escapeHtml(m.mp || "-")}</strong></span>
        <span class="live-chip">Peso: <strong>${m.pesoG || 0} g</strong></span>
        <span class="live-chip ok">Produzido: <strong>${m.prod.toLocaleString("pt-BR")} / ${(m.meta || 0).toLocaleString("pt-BR")}</strong></span>
        <span class="live-chip ${m.refugo > 0 ? "warn" : ""}">Refugo: <strong>${m.refugo} (${scrapPct}%)</strong></span>
        <span class="live-chip">Paradas: <strong>${stopsMin} min</strong></span>
        <span class="live-chip">Status: <strong>${escapeHtml(m.status || "-")}</strong></span>
      `;
    } else {
      const totProd = liveData.machines.reduce((s, x) => s + (x.prod || 0), 0);
      const totRef = liveData.machines.reduce((s, x) => s + (x.refugo || 0), 0);
      const totStops = liveData.machines.reduce(
        (s, x) => s + (x.paradasTurno || []).reduce((a, p) => a + (Number(p.minutos) || 0), 0),
        0
      );
      const openRncs = liveData.rncs.filter((r) => r.status !== "Encerrada").length;
      const pctRef = totProd > 0 ? ((totRef / totProd) * 100).toFixed(2) : "0.00";
      chipsEl.innerHTML = `
        <span class="live-chip">Turno Portal: <strong>${liveData.shiftMinutes} min</strong></span>
        <span class="live-chip ok">Produzido Total: <strong>${totProd.toLocaleString("pt-BR")} pçs</strong></span>
        <span class="live-chip ${totRef > 0 ? "warn" : ""}">Refugo Total: <strong>${totRef} pçs (${pctRef}%)</strong></span>
        <span class="live-chip">Paradas Acum.: <strong>${totStops} min</strong></span>
        <span class="live-chip ${openRncs > 0 ? "warn" : ""}">RNCs Abertas: <strong>${openRncs}</strong></span>
      `;
    }
  }

  function renderOeeStopsList() {
    const wrap = $("oeeStopsList");
    if (!oeeStops.length) {
      wrap.innerHTML = `<span style="font-size:0.76rem;color:var(--text-soft);">Nenhuma parada registrada nesta seleção (você pode adicionar abaixo ou digitar direto nos campos acima).</span>`;
      return;
    }
    wrap.innerHTML = oeeStops
      .map(
        (s, idx) => `
        <span class="oee-stop-chip ${s.isSetup ? "is-setup" : ""}">
          <span>${s.isSetup ? "Setup" : "Parada"}: <strong>${escapeHtml(s.motivo)}</strong> (${s.minutos} min)</span>
          <button type="button" data-del-stop="${idx}" title="Remover parada">✕</button>
        </span>`
      )
      .join("");

    wrap.querySelectorAll("[data-del-stop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        oeeStops.splice(Number(btn.dataset.delStop), 1);
        syncOeeStopsToInputs();
      });
    });
  }

  function syncOeeStopsToInputs() {
    let setupMin = 0;
    let otherMin = 0;
    oeeStops.forEach((s) => {
      if (s.isSetup) setupMin += Number(s.minutos) || 0;
      else otherMin += Number(s.minutos) || 0;
    });
    $("oeeSetupStop").value = setupMin;
    $("oeeUnplannedStop").value = otherMin;
    renderOeeStopsList();
    calculateOee();
  }

  function applySelectedMachineToTools(silent = false) {
    const m = getSelectedMachine();
    const shiftMin = Number(liveData.shiftMinutes) || 600;

    if (m) {
      const savedP = store.machineParams?.[m.id] || {};
      $("oeeMachine").value = `${m.id} — ${m.shortName}`;
      $("oeePart").value = `Peça ${m.peca || "-"} • OP ${m.op || "-"}`;
      $("oeeShift").value = `Turno (${shiftMin} min)`;
      $("oeePlannedMin").value = shiftMin;
      $("oeeScheduledStop").value = 30;
      $("oeeIdealCycle").value = savedP.cycle || 32;
      $("oeeCavities").value = savedP.cavities || 2;
      $("oeeTotalProduced").value = m.prod || 0;
      $("oeeScrap").value = m.refugo || 0;

      oeeStops = (m.paradasTurno || []).map((p, i) => ({
        id: p.id || `st-${i}`,
        motivo: p.motivo || "Parada",
        minutos: Number(p.minutos) || 0,
        isSetup: /setup|troca|molde|cor/i.test(p.motivo || "")
      }));
      syncOeeStopsToInputs();

      // Quick Calcs synced to this machine (all editable!)
      $("calcPpmTotal").value = Math.max(1, m.prod || 0);
      $("calcPpmBad").value = m.refugo || 0;
      $("calcOpCycle").value = savedP.cycle || 32;
      $("calcOpCav").value = savedP.cavities || 2;
      $("calcOpQty").value = Math.max(1, m.meta || m.prod || 1000);
      if (m.pesoG > 0) {
        $("calcMpPartG").value = m.pesoG;
        $("cepMeasureName").value = `Peso Peça ${m.peca} — ${m.id} (g)`;
        const tol = Math.max(1, Number((m.pesoG * 0.02).toFixed(1)));
        $("cepLsl").value = (m.pesoG - tol).toFixed(1);
        $("cepUsl").value = (m.pesoG + tol).toFixed(1);
        const offsets = [0.1, -0.2, 0.3, 0, -0.4, 0.5, 0.2, -0.1, 0.4, 0.1, -0.3, 0.2];
        $("cepValuesInput").value = offsets.map((o) => (m.pesoG + o).toFixed(1)).join(", ");
      }
      $("calcMpCav").value = savedP.cavities || 2;
      $("calcMpQty").value = Math.max(1, m.meta || m.prod || 1000);
      $("calcNqaLot").value = Math.max(2, m.meta || m.prod || 500);

      // Context pre-fill in 5W2H & FMEA
      $("wWhere").value = `${m.id} — ${m.shortName}`;
      $("fmeaStep").value = `Injeção ${m.id} (Peça ${m.peca})`;
    } else {
      // Aggregate across all 11 machines
      const totProd = liveData.machines.reduce((s, x) => s + (x.prod || 0), 0);
      const totRef = liveData.machines.reduce((s, x) => s + (x.refugo || 0), 0);
      const totMeta = liveData.machines.reduce((s, x) => s + (x.meta || 0), 0);
      const activeCount = Math.max(1, liveData.machines.length);

      $("oeeMachine").value = `Parque Fabril (${activeCount} injetoras)`;
      $("oeePart").value = "Consolidado de todas as OPs ativas";
      $("oeeShift").value = `Turno (${shiftMin} min/máq)`;
      $("oeePlannedMin").value = shiftMin * activeCount;
      $("oeeScheduledStop").value = 30 * activeCount;
      $("oeeIdealCycle").value = 32;
      $("oeeCavities").value = 2;
      $("oeeTotalProduced").value = totProd;
      $("oeeScrap").value = totRef;

      oeeStops = [];
      liveData.machines.forEach((mach) => {
        (mach.paradasTurno || []).forEach((p, idx) => {
          oeeStops.push({
            id: `${mach.id}-${idx}`,
            motivo: `${mach.id}: ${p.motivo || "Parada"}`,
            minutos: Number(p.minutos) || 0,
            isSetup: /setup|troca|molde|cor/i.test(p.motivo || "")
          });
        });
      });
      syncOeeStopsToInputs();

      $("calcPpmTotal").value = Math.max(1, totProd);
      $("calcPpmBad").value = totRef;
      $("calcOpQty").value = Math.max(1, totMeta);
      $("calcNqaLot").value = Math.max(2, totProd || 1500);
    }

    renderQuickCalcs();
    renderCep();
    if (!silent) {
      showToast(
        m
          ? `Dados ao vivo da ${m.id} (${m.peca}) carregados — você pode editar qualquer campo livremente!`
          : "Visão consolidada das 11 injetoras carregada!"
      );
    }
  }

  function loadLiveScrapPareto() {
    const items = liveData.machines
      .filter((m) => (m.refugo || 0) > 0)
      .map((m) => ({ name: `${m.id} • ${m.peca || m.shortName}`, qty: m.refugo }));
    if (!items.length) {
      showToast("Nenhuma máquina está com refugo registrado no momento!");
      return;
    }
    store.pareto = {
      title: `Refugo Real por Máquina — Portal Plasmoto (${liveData.syncedAt})`,
      items
    };
    saveStore();
    renderPareto();
    showToast("Pareto atualizado com o refugo real das máquinas!");
  }

  function loadLiveStopsPareto() {
    const targetMachines = selectedMachineId === "ALL" ? liveData.machines : liveData.machines.filter((m) => m.id === selectedMachineId);
    const map = {};
    targetMachines.forEach((m) => {
      (m.paradasTurno || []).forEach((p) => {
        const key = (p.motivo || "Parada").trim();
        map[key] = (map[key] || 0) + (Number(p.minutos) || 0);
      });
    });
    const items = Object.entries(map)
      .filter(([, qty]) => qty > 0)
      .map(([name, qty]) => ({ name, qty }));
    if (!items.length) {
      showToast("Nenhuma parada registrada nesta seleção no momento.");
      return;
    }
    store.pareto = {
      title: `Paradas Reais no Turno (min) — ${selectedMachineId === "ALL" ? "Todas Máquinas" : selectedMachineId}`,
      items
    };
    saveStore();
    renderPareto();
    showToast("Pareto atualizado com as paradas reais do turno!");
  }

  // =========================================================================
  // 7. FMEA DE PROCESSO (NPR)
  // =========================================================================
  function updateFmeaPreview() {
    const s = Math.max(1, Math.min(10, Number($("fmeaS").value) || 1));
    const o = Math.max(1, Math.min(10, Number($("fmeaO").value) || 1));
    const d = Math.max(1, Math.min(10, Number($("fmeaD").value) || 1));
    const npr = s * o * d;
    const label = npr >= 100 ? "Crítico" : npr >= 60 ? "Atenção" : "Controlado";
    $("fmeaPreviewNpr").textContent = `${npr} (${label})`;
  }

  function renderFmea() {
    updateFmeaPreview();
    const sorted = [...(store.fmeaItems || [])].sort((a, b) => b.s * b.o * b.d - a.s * a.o * a.d);
    const tbody = $("fmeaTableBody");
    if (!sorted.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-soft);">Nenhum modo de falha cadastrado.</td></tr>`;
      return;
    }
    tbody.innerHTML = sorted
      .map((item) => {
        const npr = item.s * item.o * item.d;
        const badgeCls = npr >= 100 ? "badge-danger" : npr >= 60 ? "badge-warning" : "badge-success";
        return `
          <tr>
            <td><strong>${escapeHtml(item.mode)}</strong><br/><small style="color:var(--text-soft);">${escapeHtml(item.step)}</small></td>
            <td><div>${escapeHtml(item.effect || "-")}</div><small style="color:var(--text-soft);">Causa: ${escapeHtml(item.cause || "-")}</small></td>
            <td>${item.s}</td>
            <td>${item.o}</td>
            <td>${item.d}</td>
            <td><span class="badge ${badgeCls}">${npr}</span></td>
            <td><div>${escapeHtml(item.action || "-")}</div><small style="color:var(--text-soft);">Atual: ${escapeHtml(item.control || "-")}</small></td>
            <td><button class="btn btn-ghost btn-sm text-danger" data-del-fmea="${escapeHtml(item.id)}">✕</button></td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-del-fmea]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.fmeaItems = store.fmeaItems.filter((x) => x.id !== btn.dataset.delFmea);
        saveStore();
        renderFmea();
      });
    });
  }

  // =========================================================================
  // 8. CALCULADORAS RÁPIDAS (PPM, OP, MATÉRIA-PRIMA, NBR 5426 NQA)
  // =========================================================================
  // NBR 5426 / ISO 2859-1 — Inspeção Geral Nível II (Amostragem Simples Normal)
  const NBR5426_TABLE = [
    { max: 8, code: "A", n: 2, aql: { "1.0": 0, "1.5": 0, "2.5": 0, "4.0": 0 } },
    { max: 15, code: "B", n: 3, aql: { "1.0": 0, "1.5": 0, "2.5": 0, "4.0": 0 } },
    { max: 25, code: "C", n: 5, aql: { "1.0": 0, "1.5": 0, "2.5": 0, "4.0": 0 } },
    { max: 50, code: "D", n: 8, aql: { "1.0": 0, "1.5": 0, "2.5": 0, "4.0": 1 } },
    { max: 90, code: "E", n: 13, aql: { "1.0": 0, "1.5": 0, "2.5": 1, "4.0": 1 } },
    { max: 150, code: "F", n: 20, aql: { "1.0": 0, "1.5": 1, "2.5": 1, "4.0": 2 } },
    { max: 280, code: "G", n: 32, aql: { "1.0": 1, "1.5": 1, "2.5": 2, "4.0": 3 } },
    { max: 500, code: "H", n: 50, aql: { "1.0": 1, "1.5": 2, "2.5": 3, "4.0": 5 } },
    { max: 1200, code: "J", n: 80, aql: { "1.0": 2, "1.5": 3, "2.5": 5, "4.0": 7 } },
    { max: 3200, code: "K", n: 125, aql: { "1.0": 3, "1.5": 5, "2.5": 7, "4.0": 10 } },
    { max: 10000, code: "L", n: 200, aql: { "1.0": 5, "1.5": 7, "2.5": 10, "4.0": 14 } },
    { max: 35000, code: "M", n: 315, aql: { "1.0": 7, "1.5": 10, "2.5": 14, "4.0": 21 } },
    { max: 150000, code: "N", n: 500, aql: { "1.0": 10, "1.5": 14, "2.5": 21, "4.0": 21 } },
    { max: Infinity, code: "P", n: 800, aql: { "1.0": 14, "1.5": 21, "2.5": 21, "4.0": 21 } }
  ];

  function renderQuickCalcs() {
    // 1. PPM
    const total = Math.max(1, Number($("calcPpmTotal").value) || 0);
    const bad = Math.min(total, Math.max(0, Number($("calcPpmBad").value) || 0));
    const scrapPct = (bad / total) * 100;
    const ppm = Math.round((bad / total) * 1000000);
    $("outScrapPct").textContent = `${scrapPct.toFixed(2).replace(".", ",")}%`;
    $("outPpmVal").textContent = ppm.toLocaleString("pt-BR");
    $("outYieldPct").textContent = `${(100 - scrapPct).toFixed(2).replace(".", ",")}%`;

    // 2. Meta & Tempo de OP
    const cyc = Math.max(0.5, Number($("calcOpCycle").value) || 1);
    const cav = Math.max(1, Number($("calcOpCav").value) || 1);
    const opQty = Math.max(1, Number($("calcOpQty").value) || 1);
    const eff = Math.max(10, Math.min(100, Number($("calcOpEff").value) || 85)) / 100;
    const pcsHour100 = (3600 / cyc) * cav;
    const pcsHourReal = pcsHour100 * eff;
    const pcsShift8h = Math.round(pcsHourReal * 8);
    const totalMin = Math.round((opQty / pcsHourReal) * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    $("outPcsHour").textContent = Math.round(pcsHour100).toLocaleString("pt-BR");
    $("outPcsShift").textContent = pcsShift8h.toLocaleString("pt-BR");
    $("outOpTime").textContent = `${h}h ${String(m).padStart(2, "0")}m`;

    // 3. Consumo Matéria-Prima + Pigmento + Moído
    const partG = Math.max(0, Number($("calcMpPartG").value) || 0);
    const runnerG = Math.max(0, Number($("calcMpRunnerG").value) || 0);
    const mpCav = Math.max(1, Number($("calcMpCav").value) || 1);
    const mpQty = Math.max(1, Number($("calcMpQty").value) || 0);
    const pigPct = Math.max(0, Number($("calcMpPigment").value) || 0) / 100;
    const regPct = Math.max(0, Math.min(100, Number($("calcMpRegrind").value) || 0)) / 100;

    const cyclesNeeded = mpQty / mpCav;
    const totalKg = (mpQty * partG + cyclesNeeded * runnerG) / 1000;
    const regrindKg = totalKg * regPct;
    const virginKg = totalKg - regrindKg;
    const pigmentKg = totalKg * pigPct;

    $("outMpTotal").textContent = `${totalKg.toFixed(1).replace(".", ",")} kg`;
    $("outMpSplit").textContent = `${virginKg.toFixed(1).replace(".", ",")} / ${regrindKg.toFixed(1).replace(".", ",")} kg`;
    $("outMpPigment").textContent =
      pigmentKg >= 1
        ? `${pigmentKg.toFixed(2).replace(".", ",")} kg`
        : `${Math.round(pigmentKg * 1000)} g`;

    // 4. Amostragem NBR 5426
    const lot = Math.max(2, Number($("calcNqaLot").value) || 2);
    const aqlKey = $("calcNqaLevel").value || "1.5";
    const row = NBR5426_TABLE.find((r) => lot <= r.max) || NBR5426_TABLE[NBR5426_TABLE.length - 1];
    const sampleN = Math.min(lot, row.n);
    const ac = row.aql[aqlKey] ?? 0;
    $("outNqaSample").textContent = `${sampleN} peças`;
    $("outNqaAc").textContent = `${ac} defeito${ac === 1 ? "" : "s"}`;
    $("outNqaRe").textContent = `${ac + 1} defeitos`;
    $("outNqaCode").textContent = `Código NBR 5426: ${row.code} • Inspeção Geral Nível II • NQA ${aqlKey.replace(".", ",")}`;
  }

  // =========================================================================
  // 9. MATRIZ GUT
  // =========================================================================
  function renderGut() {
    const sorted = [...(store.gutItems || [])].sort((a, b) => b.g * b.u * b.t - a.g * a.u * a.t);
    const tbody = $("gutTableBody");
    if (!sorted.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-soft);">Nenhum item na matriz.</td></tr>`;
      return;
    }
    tbody.innerHTML = sorted
      .map((item, idx) => {
        const score = item.g * item.u * item.t;
        const badge =
          score >= 75
            ? `<span class="badge badge-danger">1ª Prioridade</span>`
            : score >= 36
            ? `<span class="badge badge-warning">Atenção</span>`
            : `<span class="badge badge-info">Planejar</span>`;
        return `
          <tr>
            <td><strong>#${idx + 1}</strong></td>
            <td><strong>${escapeHtml(item.problem)}</strong></td>
            <td>${item.g}</td>
            <td>${item.u}</td>
            <td>${item.t}</td>
            <td><strong>${score}</strong></td>
            <td>${badge}</td>
            <td><button class="btn btn-ghost btn-sm text-danger" data-del-gut="${escapeHtml(item.id)}">✕</button></td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-del-gut]").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.gutItems = store.gutItems.filter((x) => x.id !== btn.dataset.delGut);
        saveStore();
        renderGut();
      });
    });
  }

  function renderAll() {
    renderDashboard();
    calculateOee();
    renderOeeHistory();
    renderIshikawa();
    renderPareto();
    render5WhysAnd5W2H();
    renderCep();
    renderTally();
    renderFmea();
    renderQuickCalcs();
    renderGut();
  }

  function init() {
    const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);

    // Hide "Voltar ao Hub" link when already embedded inside Portal Qualidade SGQ 2.0
    if (window.self !== window.top && $("backToPortalLink")) {
      $("backToPortalLink").classList.add("hidden");
    }

    bindEvents();
    populateLiveSelectors();
    renderLivePortalBar();

    if (window.__PLASMOTO_LIVE_SEED__) {
      applyIncomingPortalPayload(window.__PLASMOTO_LIVE_SEED__, true);
    } else {
      applySelectedMachineToTools(true);
    }

    renderAll();

    // Ask parent Portal for fresh live snapshot right after boot
    if (window.self !== window.top) {
      try {
        window.parent.postMessage({ type: "plasmoto-request-data" }, "*");
      } catch {}
    }
  }

  init();
})();
