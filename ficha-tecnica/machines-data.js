/* ============================================================================
   PLASMOTO — BASE DE INJETORAS (M01 a M11), PERFIS DE IHM E DADOS INICIAIS
   Espelho fiel do Portal de Qualidade Plasmoto + parâmetros por controlador
   ============================================================================ */

const CONTROLLER_PROFILES = {
  haitian: {
    id: 'haitian',
    familyName: 'Haitian (Mars MA / Saturn SA)',
    controllerLabel: 'Painel KEBA (Haitian)',
    badgeClass: 'bg-blue-600 text-white',
    softBadgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    shellClass: 'hmi-haitian',
    accentColor: '#3b82f6',
    pressureUnit: 'bar',
    speedUnit: 'mm/s',
    positionUnit: 'mm',
    timeUnit: 's',
    rpmUnit: 'RPM',
    notes:
      'Painel KEBA das injetoras Haitian (séries MA/SA): telas em português de Fechamento e Abertura, Injeção e Recalque (5 estágios), Dosagem e Descompressão, Extrator e Machos, e Aquecimento com modo economia.',
    injectionStages: 5,
    holdingStages: 3,
    chargingStages: 3,
    clampCloseStages: 4,
    clampOpenStages: 4,
    switchoverModes: ['Posição (mm)', 'Pressão Hidr. (bar)', 'Tempo (s)', 'Posição ou Pressão'],
    ejectorModes: ['Pulso / Repetição', 'Contínuo (Manter)', 'Vibração'],
    screenLabels: {
      molde: 'Molde • Fechamento e Abertura',
      injecao: 'Injeção • Perfil e Recalque',
      dosagem: 'Dosagem • Carga e Descompressão',
      extrator: 'Extrator • Pinos, Machos e Bico',
      temperatura: 'Temperaturas • Zonas e Ciclo',
      setup: 'Preparação • Água, Ambiente e Notas'
    }
  },
  yizumi: {
    id: 'yizumi',
    familyName: 'Yizumi Série A5',
    controllerLabel: 'Painel KEBA (Yizumi A5 • Tela 12")',
    badgeClass: 'bg-emerald-600 text-white',
    softBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    shellClass: 'hmi-yizumi',
    accentColor: '#10b981',
    pressureUnit: 'bar',
    speedUnit: 'mm/s',
    positionUnit: 'mm',
    timeUnit: 's',
    rpmUnit: 'RPM',
    notes:
      'Painel KEBA da linha Yizumi A5: controle linear em mm/s, perfil de injeção até 6 estágios, recalque em 4 estágios, contrapressão proporcional e controle de temperatura com precisão de ±0,5°C.',
    injectionStages: 6,
    holdingStages: 4,
    chargingStages: 4,
    clampCloseStages: 4,
    clampOpenStages: 4,
    switchoverModes: ['Posição (mm)', 'Pressão Hidr. (bar)', 'Tempo (s)', 'Posição ou Pressão'],
    ejectorModes: ['Múltiplos Pulsos', 'Contínuo', 'Sincronizado c/ Abertura'],
    screenLabels: {
      molde: 'Molde • Fechamento e Abertura',
      injecao: 'Injeção • Perfil e Recalque',
      dosagem: 'Dosagem • Carga e Descompressão',
      extrator: 'Extrator • Pinos e Machos',
      temperatura: 'Temperaturas • Zonas e Ciclo',
      setup: 'Preparação • Água, Ambiente e Notas'
    }
  },
  chenhsong: {
    id: 'chenhsong',
    familyName: 'Chen Hsong Jetmaster',
    controllerLabel: 'Painel Chen Hsong (Ai-01 / CPC)',
    badgeClass: 'bg-amber-600 text-white',
    softBadgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    shellClass: 'hmi-chenhsong',
    accentColor: '#f59e0b',
    pressureUnit: 'bar',
    speedUnit: '%',
    positionUnit: 'mm',
    timeUnit: 's',
    rpmUnit: '%',
    notes:
      'Painel Chen Hsong Jetmaster JM160: 5 estágios de injeção, 3 estágios de recalque com atraso configurável, 3 estágios de dosagem/contrapressão e trava de partida a frio.',
    injectionStages: 5,
    holdingStages: 3,
    chargingStages: 3,
    clampCloseStages: 4,
    clampOpenStages: 4,
    switchoverModes: ['Posição (mm)', 'Tempo (s)'],
    ejectorModes: ['Pulso (2 Estágios)', 'Manter', 'Vibração'],
    screenLabels: {
      molde: 'Molde • Fechamento e Proteção',
      injecao: 'Injeção • 5 Estágios e Recalque',
      dosagem: 'Dosagem • 3 Estágios e Descomp.',
      extrator: 'Extrator • 2 Estágios e Machos',
      temperatura: 'Temperaturas • Zonas e Tempos',
      setup: 'Preparação • Lote MP e Gargalos'
    }
  }
};

// Exatamente as 11 injetoras registradas no Portal de Qualidade Plasmoto
const PLASMOTO_MACHINES = [
  {
    id: 'M01',
    num: 1,
    model: 'Haitian MA1600',
    shortName: 'Haitian MA1600 (160T)',
    fullName: 'Máquina 1 - Haitian MA1600',
    tonnage: 160,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian Mars)',
    barrelZones: 4,
    maxStrokeMm: 185,
    maxPressureBar: 160,
    currentOp: '44335',
    currentPiece: 'C1237A',
    currentMp: 'MP0009 • PC Preto'
  },
  {
    id: 'M02',
    num: 2,
    model: 'Haitian SA2500',
    shortName: 'Haitian SA2500 (250T)',
    fullName: 'Máquina 2 - Haitian SA2500',
    tonnage: 250,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian)',
    barrelZones: 4,
    maxStrokeMm: 230,
    maxPressureBar: 160,
    currentOp: '44599',
    currentPiece: 'C0818A',
    currentMp: 'MP0009 • PC Preto'
  },
  {
    id: 'M03',
    num: 3,
    model: 'Haitian SA2500',
    shortName: 'Haitian SA2500 (250T)',
    fullName: 'Máquina 3 - Haitian SA2500',
    tonnage: 250,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian)',
    barrelZones: 4,
    maxStrokeMm: 230,
    maxPressureBar: 160,
    currentOp: '44686',
    currentPiece: '7009',
    currentMp: 'MP0020 • ABS'
  },
  {
    id: 'M04',
    num: 4,
    model: 'Haitian MA2800',
    shortName: 'Haitian MA2800 (280T)',
    fullName: 'Máquina 4 - Haitian MA2800',
    tonnage: 280,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian Mars)',
    barrelZones: 5,
    maxStrokeMm: 260,
    maxPressureBar: 160,
    currentOp: '44337',
    currentPiece: 'C1235A',
    currentMp: 'MP0158 • ABS'
  },
  {
    id: 'M05',
    num: 5,
    model: 'Haitian SA1200',
    shortName: 'Haitian SA1200 (120T)',
    fullName: 'Máquina 5 - Haitian SA1200',
    tonnage: 120,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian)',
    barrelZones: 4,
    maxStrokeMm: 160,
    maxPressureBar: 160,
    currentOp: '44687',
    currentPiece: 'C1055A',
    currentMp: 'MP0020 • ABS'
  },
  {
    id: 'M06',
    num: 6,
    model: 'Yizumi Alphamack UN320 A5',
    shortName: 'Yizumi Alphamack UN320 A5 (320T)',
    fullName: 'Máquina 6 - Yizumi Alphamack UN320 A5',
    tonnage: 320,
    family: 'yizumi',
    controllerHint: 'KEBA KePlast A5',
    barrelZones: 5,
    maxStrokeMm: 280,
    maxPressureBar: 175,
    currentOp: '44603',
    currentPiece: '15009',
    currentMp: 'MP0166'
  },
  {
    id: 'M07',
    num: 7,
    model: 'Haitian SA1600',
    shortName: 'Haitian SA1600 (160T)',
    fullName: 'Máquina 7 - Haitian SA1600',
    tonnage: 160,
    family: 'haitian',
    controllerHint: 'KEBA KePlast (Haitian)',
    barrelZones: 4,
    maxStrokeMm: 185,
    maxPressureBar: 160,
    currentOp: '44573',
    currentPiece: 'C1233A',
    currentMp: 'MP0017 • Sangel Cristal'
  },
  {
    id: 'M08',
    num: 8,
    model: 'Yizumi UN260 A5',
    shortName: 'Yizumi UN260 A5 (260T)',
    fullName: 'Máquina 8 - Yizumi UN260 A5',
    tonnage: 260,
    family: 'yizumi',
    controllerHint: 'KEBA KePlast A5',
    barrelZones: 5,
    maxStrokeMm: 245,
    maxPressureBar: 175,
    currentOp: '44606',
    currentPiece: 'C0817A',
    currentMp: 'MP0017 • Sangel Cristal'
  },
  {
    id: 'M09',
    num: 9,
    model: 'Yizumi UN120 A5',
    shortName: 'Yizumi UN120 A5 (120T)',
    fullName: 'Máquina 9 - Yizumi UN120 A5',
    tonnage: 120,
    family: 'yizumi',
    controllerHint: 'KEBA KePlast A5',
    barrelZones: 4,
    maxStrokeMm: 165,
    maxPressureBar: 175,
    currentOp: '44407',
    currentPiece: 'C0607A',
    currentMp: 'MP0091'
  },
  {
    id: 'M10',
    num: 10,
    model: 'Chen Hsong Jetmaster JM160',
    shortName: 'Chen Hsong JM160 (160T)',
    fullName: 'Máquina 10 - Chen Hsong Jetmaster JM160',
    tonnage: 160,
    family: 'chenhsong',
    controllerHint: 'Ai-01 / CPC',
    barrelZones: 4,
    maxStrokeMm: 180,
    maxPressureBar: 140,
    currentOp: '44574',
    currentPiece: 'C1234A',
    currentMp: 'MP0009 • PC Preto'
  },
  {
    id: 'M11',
    num: 11,
    model: 'Yizumi UN320 A5',
    shortName: 'Yizumi UN320 A5 (320T)',
    fullName: 'Máquina 11 - Yizumi UN320 A5',
    tonnage: 320,
    family: 'yizumi',
    controllerHint: 'KEBA KePlast A5',
    barrelZones: 5,
    maxStrokeMm: 280,
    maxPressureBar: 175,
    currentOp: '44681',
    currentPiece: '19001',
    currentMp: 'MP0063+MP0094+MP0272'
  }
];

const VARIATION_CAUSES = [
  'Variação de lote / viscosidade da MP',
  'Umidade / secagem insuficiente da resina',
  'Temperatura da água (Chiller / Torre)',
  'Percentual de material moído alterado',
  'Desgaste / sujeira no molde ou saída de gases',
  'Setup inicial sem referência / ajuste empírico',
  'Variação de temperatura ambiente (turno dia/noite)',
  'Desvio de termopar / resistência do canhão',
  'Troca de máquina (molde rodou em outra injetora)',
  'Problema hidráulico / válvula / vedação'
];

const DEFECT_TYPES = [
  'Nenhum (Processo estável)',
  'Rebarba',
  'Chupagem / Afundamento',
  'Falha de enchimento (Curta)',
  'Empenamento / Deformação',
  'Trinca / Quebra na desmoldagem',
  'Mancha / Estria de umidade',
  'Queima / Efeito diesel',
  'Bolha interna / Prateado',
  'Peso fora da especificação'
];

function createEmptySheetTemplate(machineId) {
  const machine = PLASMOTO_MACHINES.find((m) => m.id === machineId) || PLASMOTO_MACHINES[0];
  const profile = CONTROLLER_PROFILES[machine.family];

  const makeStages = (count, defaults) =>
    Array.from({ length: count }, (_, idx) => ({
      stage: idx + 1,
      pressure: defaults.pressure?.[idx] ?? 0,
      speed: defaults.speed?.[idx] ?? 0,
      position: defaults.position?.[idx] ?? 0,
      time: defaults.time?.[idx] ?? 0,
      backPressure: defaults.backPressure?.[idx] ?? 0
    }));

  return {
    id: 'FT-' + Date.now().toString(36).toUpperCase(),
    code: `FT-${machine.id}-${String(Math.floor(Math.random() * 900) + 100)}`,
    machineId: machine.id,
    family: machine.family,
    controllerVariant: machine.controllerHint,
    status: 'Padrão Ouro',
    revision: 'Rev. 01',
    updatedAt: new Date().toISOString().slice(0, 10),
    author: 'Regulador / Qualidade',
    pieceCode: machine.currentPiece || '',
    pieceName: '',
    moldCode: '',
    cavities: 1,
    partWeightG: 0,
    runnerWeightG: 0,
    materialCode: machine.currentMp || '',
    regrindPct: 0,
    dryingTempC: 80,
    dryingHours: 3,
    targetCycleSec: 30,
    targetSetupMin: 35,
    params: {
      clamp: {
        clampingForceT: Math.round(machine.tonnage * 0.8),
        moldHeightMm: 280,
        lowPressurePosStart: 45,
        lowPressurePosEnd: 2,
        lowPressureBar: 22,
        lowPressureTimeS: 4.0,
        closeStages: [
          { label: 'Fech. Rápido', pressure: 70, speed: 65, position: 180 },
          { label: 'Desaceleração', pressure: 50, speed: 35, position: 50 },
          { label: 'Proteção Baixa P.', pressure: 22, speed: 18, position: 2 },
          { label: 'Trava Alta P.', pressure: 120, speed: 30, position: 0 }
        ],
        openStages: [
          { label: 'Descolamento', pressure: 65, speed: 20, position: 15 },
          { label: 'Abert. Rápida', pressure: 75, speed: 70, position: 220 },
          { label: 'Frenagem', pressure: 45, speed: 25, position: 280 },
          { label: 'Parada Final', pressure: 30, speed: 12, position: 300 }
        ]
      },
      injection: {
        stages: makeStages(profile.injectionStages, {
          pressure: [95, 105, 100, 90, 80, 70],
          speed: [45, 65, 60, 45, 30, 20],
          position: [85, 60, 38, 22, 12, 8]
        }),
        vpSwitchMode: profile.switchoverModes[0],
        vpSwitchValue: 10.0,
        cushionTargetMm: 5.0,
        maxInjectionTimeS: 4.5,
        holdingDelayS: 0.0,
        holdingStages: makeStages(profile.holdingStages, {
          pressure: [75, 60, 45, 30],
          speed: [20, 18, 15, 12],
          time: [3.0, 2.5, 1.5, 1.0]
        })
      },
      charging: {
        stages: makeStages(profile.chargingStages, {
          pressure: [85, 85, 75, 70],
          speed: [55, 60, 40, 30],
          position: [45, 80, 105, 115],
          backPressure: [8, 10, 8, 5]
        }),
        suckBackBeforeMm: 2.0,
        suckBackBeforeSpeed: 20,
        suckBackAfterMm: 5.0,
        suckBackAfterSpeed: 25,
        chargeDelayS: 0.5,
        totalShotMm: 105
      },
      ejector: {
        mode: profile.ejectorModes[0],
        pulses: 2,
        delayS: 0.3,
        fwdPressure: 55,
        fwdSpeed: 35,
        fwdPosMm: 45,
        bwdPressure: 50,
        bwdSpeed: 40,
        bwdPosMm: 0,
        corePullActive: 'Não utiliza',
        nozzleRetractMode: 'Após dosagem'
      },
      temperatures: {
        nozzle: 245,
        zones: Array.from({ length: machine.barrelZones }, (_, i) => 240 - i * 8),
        throat: 45,
        toleranceC: 5,
        moldFixedC: 55,
        moldMovingC: 55,
        hotRunnerC: 0,
        oilTempC: 42,
        standbyDropC: 40
      },
      timers: {
        injectionTimeS: 2.2,
        holdingTimeS: 7.0,
        coolingTimeS: 16.0,
        chargingTimeS: 6.5,
        openCloseTimeS: 4.8
      },
      environment: {
        waterSource: 'Chiller 12°C',
        ambientTempC: 26,
        notes: ''
      }
    }
  };
}

// Exemplos realistas pré-carregados usando peças e máquinas reais do Portal Plasmoto
const INITIAL_SHEETS = [
  {
    id: 'FT-M01-C1237A',
    code: 'FT-M01-001',
    machineId: 'M01',
    family: 'haitian',
    controllerVariant: 'KEBA KePlast (Haitian MA)',
    status: 'Padrão Ouro',
    revision: 'Rev. 03',
    updatedAt: '2026-12-10',
    author: 'Euler / Qualidade',
    pieceCode: 'C1237A',
    pieceName: 'Carenagem Lateral PC Preto',
    moldCode: 'M-124',
    cavities: 1,
    partWeightG: 110,
    runnerWeightG: 14,
    materialCode: 'MP0009 • PC Preto',
    regrindPct: 10,
    dryingTempC: 120,
    dryingHours: 4,
    targetCycleSec: 32.5,
    targetSetupMin: 30,
    params: {
      clamp: {
        clampingForceT: 145,
        moldHeightMm: 310,
        lowPressurePosStart: 40,
        lowPressurePosEnd: 1.5,
        lowPressureBar: 20,
        lowPressureTimeS: 3.5,
        closeStages: [
          { label: 'Fech. Rápido', pressure: 75, speed: 68, position: 170 },
          { label: 'Desaceleração', pressure: 50, speed: 32, position: 40 },
          { label: 'Proteção Baixa P.', pressure: 20, speed: 15, position: 1.5 },
          { label: 'Trava Alta P.', pressure: 130, speed: 30, position: 0 }
        ],
        openStages: [
          { label: 'Descolamento', pressure: 70, speed: 18, position: 12 },
          { label: 'Abert. Rápida', pressure: 78, speed: 72, position: 210 },
          { label: 'Frenagem', pressure: 45, speed: 24, position: 265 },
          { label: 'Parada Final', pressure: 30, speed: 12, position: 285 }
        ]
      },
      injection: {
        stages: [
          { stage: 1, pressure: 110, speed: 38, position: 82 },
          { stage: 2, pressure: 122, speed: 62, position: 58 },
          { stage: 3, pressure: 118, speed: 54, position: 34 },
          { stage: 4, pressure: 105, speed: 35, position: 18 },
          { stage: 5, pressure: 92, speed: 22, position: 11 }
        ],
        vpSwitchMode: 'Posição (mm)',
        vpSwitchValue: 11.0,
        cushionTargetMm: 5.5,
        maxInjectionTimeS: 4.0,
        holdingDelayS: 0.0,
        holdingStages: [
          { stage: 1, pressure: 88, speed: 22, time: 3.5 },
          { stage: 2, pressure: 72, speed: 18, time: 3.0 },
          { stage: 3, pressure: 55, speed: 15, time: 1.5 }
        ]
      },
      charging: {
        stages: [
          { stage: 1, pressure: 90, speed: 52, position: 42, backPressure: 10 },
          { stage: 2, pressure: 90, speed: 56, position: 78, backPressure: 12 },
          { stage: 3, pressure: 80, speed: 38, position: 98, backPressure: 8 }
        ],
        suckBackBeforeMm: 2.0,
        suckBackBeforeSpeed: 20,
        suckBackAfterMm: 5.5,
        suckBackAfterSpeed: 24,
        chargeDelayS: 0.5,
        totalShotMm: 98
      },
      ejector: {
        mode: 'Pulso / Repetição',
        pulses: 2,
        delayS: 0.2,
        fwdPressure: 55,
        fwdSpeed: 32,
        fwdPosMm: 42,
        bwdPressure: 50,
        bwdSpeed: 38,
        bwdPosMm: 0,
        corePullActive: 'Não utiliza',
        nozzleRetractMode: 'Fixo encostado'
      },
      temperatures: {
        nozzle: 292,
        zones: [290, 285, 278, 265],
        throat: 55,
        toleranceC: 5,
        moldFixedC: 80,
        moldMovingC: 78,
        hotRunnerC: 0,
        oilTempC: 44,
        standbyDropC: 50
      },
      timers: {
        injectionTimeS: 2.4,
        holdingTimeS: 8.0,
        coolingTimeS: 17.5,
        chargingTimeS: 7.2,
        openCloseTimeS: 4.6
      },
      environment: {
        waterSource: 'Termorregulador 80°C',
        ambientTempC: 25,
        notes: 'PC exige secagem rigorosa (120°C/4h). Se surgir estria prateada, checar estufa antes de subir temperatura.'
      }
    }
  },
  {
    id: 'FT-M08-C0817A',
    code: 'FT-M08-001',
    machineId: 'M08',
    family: 'yizumi',
    controllerVariant: 'KEBA KePlast i2000 (A5)',
    status: 'Padrão Ouro',
    revision: 'Rev. 04',
    updatedAt: '2026-12-12',
    author: 'Euler / Qualidade',
    pieceCode: 'C0817A',
    pieceName: 'Lente / Visor Sangel Cristal',
    moldCode: 'M-087',
    cavities: 2,
    partWeightG: 95,
    runnerWeightG: 16,
    materialCode: 'MP0017 • Sangel Cristal Novo',
    regrindPct: 0,
    dryingTempC: 85,
    dryingHours: 3,
    targetCycleSec: 36.0,
    targetSetupMin: 35,
    params: {
      clamp: {
        clampingForceT: 215,
        moldHeightMm: 345,
        lowPressurePosStart: 42,
        lowPressurePosEnd: 1.2,
        lowPressureBar: 18,
        lowPressureTimeS: 3.8,
        closeStages: [
          { label: 'Fech. Rápido', pressure: 80, speed: 320, position: 195 },
          { label: 'Desaceleração', pressure: 55, speed: 120, position: 42 },
          { label: 'Proteção Molde', pressure: 18, speed: 45, position: 1.2 },
          { label: 'Trava Alta P.', pressure: 145, speed: 95, position: 0 }
        ],
        openStages: [
          { label: 'Descolamento', pressure: 65, speed: 40, position: 10 },
          { label: 'Abert. Rápida', pressure: 80, speed: 340, position: 240 },
          { label: 'Frenagem', pressure: 45, speed: 110, position: 310 },
          { label: 'Parada Final', pressure: 28, speed: 35, position: 335 }
        ]
      },
      injection: {
        stages: [
          { stage: 1, pressure: 105, speed: 35, position: 115 },
          { stage: 2, pressure: 118, speed: 58, position: 86 },
          { stage: 3, pressure: 118, speed: 52, position: 58 },
          { stage: 4, pressure: 110, speed: 40, position: 34 },
          { stage: 5, pressure: 96, speed: 26, position: 19 },
          { stage: 6, pressure: 85, speed: 16, position: 12 }
        ],
        vpSwitchMode: 'Posição (mm)',
        vpSwitchValue: 12.0,
        cushionTargetMm: 6.0,
        maxInjectionTimeS: 5.0,
        holdingDelayS: 0.0,
        holdingStages: [
          { stage: 1, pressure: 82, speed: 18, time: 3.0 },
          { stage: 2, pressure: 68, speed: 15, time: 3.0 },
          { stage: 3, pressure: 52, speed: 12, time: 2.0 },
          { stage: 4, pressure: 38, speed: 10, time: 1.0 }
        ]
      },
      charging: {
        stages: [
          { stage: 1, pressure: 95, speed: 95, position: 45, backPressure: 7 },
          { stage: 2, pressure: 95, speed: 110, position: 90, backPressure: 9 },
          { stage: 3, pressure: 90, speed: 85, position: 118, backPressure: 8 },
          { stage: 4, pressure: 80, speed: 60, position: 132, backPressure: 5 }
        ],
        suckBackBeforeMm: 2.5,
        suckBackBeforeSpeed: 22,
        suckBackAfterMm: 6.0,
        suckBackAfterSpeed: 25,
        chargeDelayS: 0.4,
        totalShotMm: 132
      },
      ejector: {
        mode: 'Múltiplos Pulsos',
        pulses: 1,
        delayS: 0.4,
        fwdPressure: 42,
        fwdSpeed: 45,
        fwdPosMm: 38,
        bwdPressure: 45,
        bwdSpeed: 60,
        bwdPosMm: 0,
        corePullActive: 'Não utiliza',
        nozzleRetractMode: 'Após dosagem'
      },
      temperatures: {
        nozzle: 232,
        zones: [230, 226, 220, 212, 200],
        throat: 42,
        toleranceC: 3,
        moldFixedC: 60,
        moldMovingC: 60,
        hotRunnerC: 0,
        oilTempC: 41,
        standbyDropC: 40
      },
      timers: {
        injectionTimeS: 2.8,
        holdingTimeS: 9.0,
        coolingTimeS: 19.2,
        chargingTimeS: 8.4,
        openCloseTimeS: 5.0
      },
      environment: {
        waterSource: 'Termorregulador 60°C',
        ambientTempC: 24,
        notes: 'Atenção à RNC de trinca na desmoldagem: nunca ultrapassar 82 bar no 1º estágio de recalque e manter extração suave (45 mm/s).'
      }
    }
  },
  {
    id: 'FT-M10-C1234A',
    code: 'FT-M10-001',
    machineId: 'M10',
    family: 'chenhsong',
    controllerVariant: 'Chen Hsong Ai-01',
    status: 'Padrão Ouro',
    revision: 'Rev. 02',
    updatedAt: '2026-12-11',
    author: 'Euler / Qualidade',
    pieceCode: 'C1234A',
    pieceName: 'Suporte Frontal PC Preto',
    moldCode: 'M-118',
    cavities: 2,
    partWeightG: 92,
    runnerWeightG: 12,
    materialCode: 'MP0009 • PC Preto',
    regrindPct: 10,
    dryingTempC: 120,
    dryingHours: 4,
    targetCycleSec: 29.0,
    targetSetupMin: 25,
    params: {
      clamp: {
        clampingForceT: 140,
        moldHeightMm: 295,
        lowPressurePosStart: 38,
        lowPressurePosEnd: 1.5,
        lowPressureBar: 20,
        lowPressureTimeS: 3.5,
        closeStages: [
          { label: 'Fech. 1 (Ráp.)', pressure: 70, speed: 65, position: 165 },
          { label: 'Fech. 2 (Méd.)', pressure: 50, speed: 35, position: 38 },
          { label: 'Proteção Molde', pressure: 20, speed: 16, position: 1.5 },
          { label: 'Trava Alta P.', pressure: 125, speed: 28, position: 0 }
        ],
        openStages: [
          { label: 'Abert. 1 (Lenta)', pressure: 60, speed: 18, position: 14 },
          { label: 'Abert. 2 (Ráp.)', pressure: 75, speed: 70, position: 205 },
          { label: 'Abert. 3 (Freio)', pressure: 45, speed: 25, position: 260 },
          { label: 'Parada Final', pressure: 30, speed: 12, position: 280 }
        ]
      },
      injection: {
        stages: [
          { stage: 1, pressure: 100, speed: 42, position: 76 },
          { stage: 2, pressure: 112, speed: 60, position: 52 },
          { stage: 3, pressure: 108, speed: 50, position: 30 },
          { stage: 4, pressure: 96, speed: 34, position: 16 },
          { stage: 5, pressure: 85, speed: 22, position: 9 }
        ],
        vpSwitchMode: 'Posição (mm)',
        vpSwitchValue: 9.0,
        cushionTargetMm: 4.8,
        maxInjectionTimeS: 3.8,
        holdingDelayS: 0.0,
        holdingStages: [
          { stage: 1, pressure: 80, speed: 20, time: 3.0 },
          { stage: 2, pressure: 65, speed: 16, time: 2.5 },
          { stage: 3, pressure: 48, speed: 14, time: 1.5 }
        ]
      },
      charging: {
        stages: [
          { stage: 1, pressure: 85, speed: 50, position: 38, backPressure: 8 },
          { stage: 2, pressure: 85, speed: 55, position: 70, backPressure: 10 },
          { stage: 3, pressure: 75, speed: 35, position: 89, backPressure: 7 }
        ],
        suckBackBeforeMm: 2.0,
        suckBackBeforeSpeed: 20,
        suckBackAfterMm: 4.5,
        suckBackAfterSpeed: 22,
        chargeDelayS: 0.4,
        totalShotMm: 89
      },
      ejector: {
        mode: 'Pulso (2 Estágios)',
        pulses: 2,
        delayS: 0.2,
        fwdPressure: 52,
        fwdSpeed: 32,
        fwdPosMm: 36,
        bwdPressure: 48,
        bwdSpeed: 36,
        bwdPosMm: 0,
        corePullActive: 'Não utiliza',
        nozzleRetractMode: 'Após dosagem'
      },
      temperatures: {
        nozzle: 288,
        zones: [286, 282, 275, 262],
        throat: 50,
        toleranceC: 5,
        moldFixedC: 75,
        moldMovingC: 75,
        hotRunnerC: 0,
        oilTempC: 43,
        standbyDropC: 45
      },
      timers: {
        injectionTimeS: 2.1,
        holdingTimeS: 7.0,
        coolingTimeS: 15.5,
        chargingTimeS: 6.4,
        openCloseTimeS: 4.4
      },
      environment: {
        waterSource: 'Termorregulador 75°C',
        ambientTempC: 25,
        notes: 'Ai-01 com proteção de partida a frio ativa. Conferir almofada entre 4,2 e 5,5 mm na liberação da OP.'
      }
    }
  },
  {
    id: 'FT-M04-C1235A',
    code: 'FT-M04-001',
    machineId: 'M04',
    family: 'haitian',
    controllerVariant: 'KEBA KePlast (Haitian MA)',
    status: 'Padrão Ouro',
    revision: 'Rev. 02',
    updatedAt: '2026-12-09',
    author: 'Euler / Qualidade',
    pieceCode: 'C1235A',
    pieceName: 'Para-lama Dianteiro ABS',
    moldCode: 'M-184',
    cavities: 1,
    partWeightG: 115,
    runnerWeightG: 15,
    materialCode: 'MP0158 • ABS Cinza',
    regrindPct: 12,
    dryingTempC: 85,
    dryingHours: 3,
    targetCycleSec: 34.0,
    targetSetupMin: 35,
    params: {
      clamp: {
        clampingForceT: 245,
        moldHeightMm: 360,
        lowPressurePosStart: 48,
        lowPressurePosEnd: 1.5,
        lowPressureBar: 22,
        lowPressureTimeS: 4.0,
        closeStages: [
          { label: 'Fech. Rápido', pressure: 78, speed: 68, position: 210 },
          { label: 'Desaceleração', pressure: 52, speed: 34, position: 48 },
          { label: 'Proteção Baixa P.', pressure: 22, speed: 16, position: 1.5 },
          { label: 'Trava Alta P.', pressure: 140, speed: 32, position: 0 }
        ],
        openStages: [
          { label: 'Descolamento', pressure: 68, speed: 18, position: 14 },
          { label: 'Abert. Rápida', pressure: 78, speed: 74, position: 250 },
          { label: 'Frenagem', pressure: 46, speed: 24, position: 310 },
          { label: 'Parada Final', pressure: 30, speed: 12, position: 330 }
        ]
      },
      injection: {
        stages: [
          { stage: 1, pressure: 98, speed: 44, position: 98 },
          { stage: 2, pressure: 108, speed: 64, position: 70 },
          { stage: 3, pressure: 104, speed: 55, position: 42 },
          { stage: 4, pressure: 94, speed: 38, position: 22 },
          { stage: 5, pressure: 82, speed: 22, position: 12 }
        ],
        vpSwitchMode: 'Posição (mm)',
        vpSwitchValue: 12.0,
        cushionTargetMm: 5.0,
        maxInjectionTimeS: 4.5,
        holdingDelayS: 0.0,
        holdingStages: [
          { stage: 1, pressure: 76, speed: 20, time: 3.5 },
          { stage: 2, pressure: 60, speed: 18, time: 2.5 },
          { stage: 3, pressure: 44, speed: 14, time: 1.5 }
        ]
      },
      charging: {
        stages: [
          { stage: 1, pressure: 85, speed: 54, position: 48, backPressure: 7 },
          { stage: 2, pressure: 85, speed: 58, position: 90, backPressure: 9 },
          { stage: 3, pressure: 75, speed: 36, position: 112, backPressure: 6 }
        ],
        suckBackBeforeMm: 2.0,
        suckBackBeforeSpeed: 20,
        suckBackAfterMm: 5.0,
        suckBackAfterSpeed: 25,
        chargeDelayS: 0.5,
        totalShotMm: 112
      },
      ejector: {
        mode: 'Pulso / Repetição',
        pulses: 2,
        delayS: 0.3,
        fwdPressure: 55,
        fwdSpeed: 34,
        fwdPosMm: 46,
        bwdPressure: 50,
        bwdSpeed: 40,
        bwdPosMm: 0,
        corePullActive: 'Não utiliza',
        nozzleRetractMode: 'Após dosagem'
      },
      temperatures: {
        nozzle: 235,
        zones: [232, 228, 222, 215, 205],
        throat: 45,
        toleranceC: 5,
        moldFixedC: 55,
        moldMovingC: 55,
        hotRunnerC: 0,
        oilTempC: 43,
        standbyDropC: 40
      },
      timers: {
        injectionTimeS: 2.5,
        holdingTimeS: 7.5,
        coolingTimeS: 19.0,
        chargingTimeS: 7.6,
        openCloseTimeS: 5.0
      },
      environment: {
        waterSource: 'Chiller 14°C',
        ambientTempC: 26,
        notes: 'Molde 184 sensível a rebarba na linha de fechamento: respeitar comutação V/P em 12 mm e força mínima 245T.'
      }
    }
  }
];

// Histórico realista de produções (OPs) para demonstrar análise de variação e gargalos entre entradas
const INITIAL_RUNS = [
  {
    id: 'RUN-001',
    sheetId: 'FT-M01-C1237A',
    machineId: 'M01',
    opNumber: '43910',
    date: '2026-10-18',
    shift: '1º Turno',
    operator: 'Carlos',
    mpLot: 'LOTE-PC-884',
    setupMinutes: 32,
    actualCycleSec: 32.8,
    actualCushionMm: 5.4,
    actualPeakPressureBar: 122,
    actualInjSpeedPeak: 62,
    actualHolding1Bar: 88,
    actualCoolingSec: 17.5,
    actualNozzleTempC: 292,
    actualMoldTempC: 80,
    actualWeightG: 110.2,
    scrapPct: 0.8,
    cause: 'Setup inicial sem referência / ajuste empírico',
    defect: 'Nenhum (Processo estável)',
    notes: 'Entrada limpa seguindo Padrão Ouro. Estabilizou em 32 min.'
  },
  {
    id: 'RUN-002',
    sheetId: 'FT-M01-C1237A',
    machineId: 'M01',
    opNumber: '44122',
    date: '2026-11-09',
    shift: '2º Turno',
    operator: 'Marcos',
    mpLot: 'LOTE-PC-902',
    setupMinutes: 68,
    actualCycleSec: 36.2,
    actualCushionMm: 3.6,
    actualPeakPressureBar: 136,
    actualInjSpeedPeak: 54,
    actualHolding1Bar: 96,
    actualCoolingSec: 20.0,
    actualNozzleTempC: 302,
    actualMoldTempC: 84,
    actualWeightG: 112.4,
    scrapPct: 3.4,
    cause: 'Variação de lote / viscosidade da MP',
    defect: 'Falha de enchimento (Curta)',
    notes: 'Lote 902 veio mais viscoso. Regulador subiu bico +10°C, pressão +14 bar e resfriamento +2,5s; perdeu 36 min extras no setup.'
  },
  {
    id: 'RUN-003',
    sheetId: 'FT-M01-C1237A',
    machineId: 'M01',
    opNumber: '44335',
    date: '2026-12-14',
    shift: '1º Turno',
    operator: 'Euler',
    mpLot: 'LOTE-PC-919',
    setupMinutes: 46,
    actualCycleSec: 34.1,
    actualCushionMm: 4.8,
    actualPeakPressureBar: 126,
    actualInjSpeedPeak: 60,
    actualHolding1Bar: 90,
    actualCoolingSec: 18.5,
    actualNozzleTempC: 296,
    actualMoldTempC: 80,
    actualWeightG: 110.6,
    scrapPct: 1.5,
    cause: 'Umidade / secagem insuficiente da resina',
    defect: 'Mancha / Estria de umidade',
    notes: 'Estufa ligou atrasada na troca de turno; precisou aguardar 16 min extras de secagem antes de liberar lote.'
  },
  {
    id: 'RUN-004',
    sheetId: 'FT-M08-C0817A',
    machineId: 'M08',
    opNumber: '44180',
    date: '2026-10-25',
    shift: '1º Turno',
    operator: 'Rafael',
    mpLot: 'LOTE-SG-401',
    setupMinutes: 36,
    actualCycleSec: 36.2,
    actualCushionMm: 5.9,
    actualPeakPressureBar: 118,
    actualInjSpeedPeak: 58,
    actualHolding1Bar: 82,
    actualCoolingSec: 19.2,
    actualNozzleTempC: 232,
    actualMoldTempC: 60,
    actualWeightG: 95.0,
    scrapPct: 1.1,
    cause: 'Setup inicial sem referência / ajuste empírico',
    defect: 'Nenhum (Processo estável)',
    notes: 'Processo estável dentro dos limites da KEBA.'
  },
  {
    id: 'RUN-005',
    sheetId: 'FT-M08-C0817A',
    machineId: 'M08',
    opNumber: '44606',
    date: '2026-11-18',
    shift: '2º Turno',
    operator: 'João',
    mpLot: 'LOTE-SG-418',
    setupMinutes: 74,
    actualCycleSec: 39.8,
    actualCushionMm: 7.4,
    actualPeakPressureBar: 132,
    actualInjSpeedPeak: 66,
    actualHolding1Bar: 95,
    actualCoolingSec: 21.5,
    actualNozzleTempC: 238,
    actualMoldTempC: 67,
    actualWeightG: 97.6,
    scrapPct: 8.7,
    cause: 'Temperatura da água (Chiller / Torre)',
    defect: 'Trinca / Quebra na desmoldagem',
    notes: 'Molde rodou 7°C mais quente; operador subiu recalque para 95 bar (+13 bar) causando sobre-empacotamento e RNC-2026-001.'
  },
  {
    id: 'RUN-006',
    sheetId: 'FT-M04-C1235A',
    machineId: 'M04',
    opNumber: '44337',
    date: '2026-11-18',
    shift: '1º Turno',
    operator: 'Euler',
    mpLot: 'LOTE-ABS-220',
    setupMinutes: 55,
    actualCycleSec: 35.8,
    actualCushionMm: 3.9,
    actualPeakPressureBar: 119,
    actualInjSpeedPeak: 68,
    actualHolding1Bar: 84,
    actualCoolingSec: 19.5,
    actualNozzleTempC: 242,
    actualMoldTempC: 58,
    actualWeightG: 116.8,
    scrapPct: 2.9,
    cause: 'Desgaste / sujeira no molde ou saída de gases',
    defect: 'Rebarba',
    notes: 'Necessitou limpeza do molde (60 min parada) por acúmulo nas saídas de gás antes de estabilizar pressão.'
  }
];
