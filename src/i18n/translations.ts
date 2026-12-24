import {
  CourtStandardId,
  DefenseScheme,
  OffenseTask,
  PlayerTraits,
  ScreenDefense,
} from '../types/basketball';

export type Language = 'en' | 'zh';

export interface Translations {
  appSubtitle: string;
  meters: string;
  feet: string;
  switchScaleFit: string;
  switchTrueDist: string;
  switchScaleTip: string;
  exportBtn: string;
  importBtn: string;
  toolsHeader: string;
  viewHeader: string;
  toolMove: string;
  toolMoveTip: string;
  toolRoute: string;
  toolRouteTip: string;
  toolScreen: string;
  toolScreenTip: string;
  toolPass: string;
  toolPassTip: string;
  toolClear: string;
  toolClearTip: string;
  viewRoutes: string;
  viewOpen: string;
  viewMatch: string;
  viewTrails: string;
  viewGrid: string;

  tabPlayer: string;
  tabTactics: string;
  tabSteps: string;

  selectPlayer: string;
  offense: string;
  defense: string;
  editing: string;
  startBall: string;
  giveBall: string;
  actionIn: string;
  clear: string;
  routeLabel: string;
  pts: string;
  endsWithScreen: string;
  noRouteHint: string;
  passTargetLabel: string;
  noScriptedPass: string;
  leadPassTo: (pos: string, num: number) => string;
  startDelay: string;
  startDelayHint: string;
  readReactRole: string;
  manMatchup: string;
  guardPlayer: (pos: string, num: number) => string;
  speed: string;
  shootingSkill: string;
  abilities: string;
  abilitiesHint: string;
  shotHabits: string;
  shotHabitsHint: string;
  traits: Record<keyof PlayerTraits, string>;
  passNoBallHint: string;

  executionMode: string;
  modeScriptReactTitle: string;
  modeScriptReactDesc: string;
  modeTeachingTitle: string;
  modeTeachingDesc: string;
  defenseFormation: string;
  screenCoverage: string;
  courtGeometry: string;
  width: string;
  halfCourtLength: string;
  threePtArcRadius: string;

  playSequenceBreakdown: string;
  stepNotePlaceholder: string;
  livePlayByPlay: string;

  sequence: string;
  addStep: string;
  addStepTip: string;
  deleteStepTip: string;
  readAndReact: string;
  readReactActive: string;
  play: string;
  pause: string;
  replay: string;
  playFromStep1: string;
  step: string;
  reset: string;
  ready: string;

  phaseSetup: (cur: number, total: number) => string;
  phaseRunning: (cur: number, total: number) => string;
  phaseReadReact: string;
  phaseFinished: string;

  hintSelectStep1: string;
  hintSelectStepN: (stepNum: number) => string;
  hintDrawRun: (stepName: string) => string;
  hintDrawScreen: (stepName: string) => string;
  hintDrawPass: (stepName: string) => string;

  newStepName: (n: number) => string;
  newStepNote: (n: number) => string;

  courtLabels: Record<CourtStandardId, string>;
  offenseTasks: Record<OffenseTask, { label: string; desc: string }>;
  defenseSchemes: Record<DefenseScheme, string>;
  screenDefenses: Record<ScreenDefense, string>;
  presetCategories: Record<string, string>;
  presetNames: Record<string, string>;
  presetSteps: Record<string, { name: string; note: string }>;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appSubtitle: '5v5 Half-Court Tactical Simulator',
    meters: 'Meters',
    feet: 'Feet',
    switchScaleFit: 'Switch: Scale Fit',
    switchTrueDist: 'Switch: True Dist',
    switchScaleTip:
      'When switching court standards, keep true physical distances or scale players proportionally',
    exportBtn: 'Export',
    importBtn: 'Import',
    toolsHeader: 'Tools',
    viewHeader: 'View',
    toolMove: 'Move',
    toolMoveTip: 'Select & Drag Players',
    toolRoute: 'Route',
    toolRouteTip: 'Draw Run / Cut Route',
    toolScreen: 'Screen',
    toolScreenTip: 'Draw Screen Route',
    toolPass: 'Pass',
    toolPassTip: 'Link Scripted Pass',
    toolClear: 'Clear',
    toolClearTip: 'Clear all routes & passes in current step',
    viewRoutes: 'Routes',
    viewOpen: 'Open',
    viewMatch: 'Match',
    viewTrails: 'Trails',
    viewGrid: 'Grid',

    tabPlayer: 'Player',
    tabTactics: 'Tactics',
    tabSteps: 'Steps',

    selectPlayer: 'Select Player',
    offense: 'Offense',
    defense: 'Defense',
    editing: 'Editing',
    startBall: 'Start Ball',
    giveBall: 'Give Ball',
    actionIn: 'Action in',
    clear: 'Clear',
    routeLabel: 'Route',
    pts: 'pts',
    endsWithScreen: 'Ends w/ Screen',
    noRouteHint: 'None (use Route/Screen tool or drag)',
    passTargetLabel: 'Pass Target in This Step',
    noScriptedPass: 'No scripted pass',
    leadPassTo: (pos, num) => `Lead pass → ${pos} (#${num})`,
    startDelay: 'Start Delay',
    startDelayHint: 'Delay cutting/dribbling so a teammate can set their screen first.',
    readReactRole: 'Read & React Role (After Steps Finish)',
    manMatchup: 'Man-to-Man Matchup',
    guardPlayer: (pos, num) => `Guard ${pos} (#${num})`,
    speed: 'Speed',
    shootingSkill: 'Shooting (Mid / 3PT)',
    abilities: 'Abilities',
    shotHabits: 'Shot Selection',
    shotHabitsHint:
      'Priority: how much teammates look for this player. Tendency: pass first (low) or shoot first (high).',
    abilitiesHint: 'Shape decisions and results in Read & React. Scripted steps only use speed.',
    traits: {
      finishing: 'Finishing at Rim',
      passing: 'Passing / Vision',
      handling: 'Ball Handling',
      defense: 'Defense',
      shotPriority: 'Shot Priority',
      shotTendency: 'Shot Tendency',
    },
    passNoBallHint: 'The ball does not reach this player in this step, so the pass will be skipped.',

    executionMode: 'Execution Mode',
    modeScriptReactTitle: 'Multi-Step → Read & React',
    modeScriptReactDesc: 'Chain all scripted steps, then players freestyle, pass & shoot.',
    modeTeachingTitle: 'Teaching Walkthrough Only',
    modeTeachingDesc: 'Stop after the final scripted step for whiteboard coaching.',
    defenseFormation: 'Defense Formation',
    screenCoverage: 'Screen Coverage (Man-to-Man)',
    courtGeometry: 'Court Geometry',
    width: 'Width',
    halfCourtLength: 'Half-Court Length',
    threePtArcRadius: '3PT Arc Radius',

    playSequenceBreakdown: 'Play Sequence Breakdown',
    stepNotePlaceholder: 'Add coaching note for this step...',
    livePlayByPlay: 'Live Play-by-Play',

    sequence: 'Sequence',
    addStep: 'Add Step',
    addStepTip: 'Add next chained step (auto-inherits player positions & ball holder)',
    deleteStepTip: 'Delete this step',
    readAndReact: 'Read & React',
    readReactActive: 'Read & React Active',
    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    playFromStep1: 'Play From Step 1',
    step: 'Step',
    reset: 'Reset',
    ready: 'Ready',

    phaseSetup: (cur, total) => `Step ${cur}/${total}`,
    phaseRunning: (cur, total) => `Running Step ${cur}/${total}`,
    phaseReadReact: 'Read & React AI',
    phaseFinished: 'Possession End',

    hintSelectStep1: 'Step 1: Drag players to set formation · Click to assign tasks',
    hintSelectStepN: (n) => `Step ${n}: Drag any player to set their next destination`,
    hintDrawRun: (name) => `Drag from a player to draw their run/dribble path for ${name}`,
    hintDrawScreen: (name) => `Drag from a player to draw a screen for ${name}`,
    hintDrawPass: (name) => `Drag from passer to teammate to link a lead pass in ${name}`,

    newStepName: (n) => `${n}. Next Action`,
    newStepNote: (n) =>
      `Step ${n}: Sketch the next screen, cut, dribble, or pass from the updated positions.`,

    courtLabels: {
      FIBA: 'FIBA',
      NBA: 'NBA',
      NCAA: 'NCAA',
      NFHS: 'HS (NFHS)',
      FIBA_3X3: '3x3',
      CUSTOM: 'Custom',
    },
    offenseTasks: {
      ball_handler: { label: 'Ball Handler', desc: 'Initiates offense, drives or kicks' },
      screener_roll: { label: 'Screener → Roll', desc: 'Sets screen then dives to rim' },
      screener_pop: { label: 'Screener → Pop', desc: 'Sets screen then pops for 3PT' },
      spot_up: { label: 'Spot-Up Shooter', desc: 'Holds 3PT spacing & drifts open' },
      cutter: { label: 'Off-Ball Cutter', desc: 'Attacks backdoor & paint gaps' },
      post_up: { label: 'Post-Up / Seal', desc: 'Establishes low/high post position' },
      freestyle: { label: 'Read & React Free', desc: 'Adapts dynamically to spacing' },
    },
    defenseSchemes: {
      man_to_man: 'Man-to-Man',
      zone_2_3: '2-3 Zone',
      zone_3_2: '3-2 Zone',
      box_and_1: 'Box-and-1',
    },
    screenDefenses: {
      drop: 'Drop Coverage',
      switch: 'Switch All',
      fight_over: 'Fight Over',
      go_under: 'Go Under',
      hedge: 'Hard Hedge',
    },
    presetCategories: {
      'Multi-Step Chain': 'Multi-Step Chain',
      'Pick & Roll': 'Pick & Roll',
      Motion: 'Motion',
      'Set Play': 'Set Play',
      'Zone Offense': 'Zone Offense',
      Sandbox: 'Sandbox',
    },
    presetNames: {
      screen_catch_dribble_pass_rescreen: 'Screen → Catch → Dribble → Pass → Re-Screen',
      spread_pnr: 'Spread High Pick & Roll',
      horns_set: 'Horns Elbow Action',
      five_out_motion: '5-Out Pass & Cut Motion',
      zone_buster_23: '2-3 Zone High-Low Buster',
      blank_sandbox: 'Blank Sandbox (Custom)',
    },
    presetSteps: {},
  },

  zh: {
    appSubtitle: '5v5 半场篮球战术模拟器',
    meters: '米 (m)',
    feet: '英尺 (ft)',
    switchScaleFit: '切场: 比例适配',
    switchTrueDist: '切场: 真实距离',
    switchScaleTip: '切换球场规格时，保持真实物理距离（对比空间）或按比例缩放站位',
    exportBtn: '导出',
    importBtn: '导入',
    toolsHeader: '工具',
    viewHeader: '显示',
    toolMove: '拖动',
    toolMoveTip: '选择并拖动球员',
    toolRoute: '路线',
    toolRouteTip: '手画跑位 / 运球路线',
    toolScreen: '掩护',
    toolScreenTip: '手画掩护路线 (T字端)',
    toolPass: '传球',
    toolPassTip: '连线预设传球',
    toolClear: '清空',
    toolClearTip: '清空当前步骤的所有路线与传球',
    viewRoutes: '路线',
    viewOpen: '空位',
    viewMatch: '对位',
    viewTrails: '轨迹',
    viewGrid: '网格',

    tabPlayer: '球员',
    tabTactics: '战术',
    tabSteps: '步骤',

    selectPlayer: '选择球员',
    offense: '进攻',
    defense: '防守',
    editing: '当前编辑',
    startBall: '初始持球',
    giveBall: '设为持球',
    actionIn: '本步动作：',
    clear: '清除',
    routeLabel: '当前路线',
    pts: '点',
    endsWithScreen: '终点设掩护',
    noRouteHint: '无（切换路线/掩护工具或直接拖动）',
    passTargetLabel: '本步预设传球目标',
    noScriptedPass: '无预设传球',
    leadPassTo: (pos, num) => `提前量传球 → ${pos} (#${num})`,
    startDelay: '延迟启动',
    startDelayHint: '设置延迟秒数，等队友先跑到位做掩护后再借掩护启动。',
    readReactRole: '后续自由发挥角色（Read & React）',
    manMatchup: '盯人防守对位',
    guardPlayer: (pos, num) => `盯防 ${pos} (#${num})`,
    speed: '移动速度',
    shootingSkill: '投篮（中距离 / 三分）',
    abilities: '球员能力',
    shotHabits: '出手分配',
    shotHabitsHint: '出手权：队友多想把球交给他。出手倾向：拿球后先传（低）还是先投（高）。',
    abilitiesHint: '影响自由发挥时的选择和结果；编排好的步骤只受速度影响。',
    traits: {
      finishing: '篮下终结',
      passing: '传球视野',
      handling: '控球突破',
      defense: '防守能力',
      shotPriority: '出手权',
      shotTendency: '出手倾向',
    },
    passNoBallHint: '这一步球不会到该球员手上，这次传球会被跳过。',

    executionMode: '执行模式',
    modeScriptReactTitle: '多步战术 → 自由发挥',
    modeScriptReactDesc: '先按编排的多步连续路线跑位，结束后自动转入 Read & React 自由进攻。',
    modeTeachingTitle: '仅战术教学演示',
    modeTeachingDesc: '跑完最后一步编排动作即停下，适合白板讲解。',
    defenseFormation: '防守阵型',
    screenCoverage: '挡拆防守策略（盯人）',
    courtGeometry: '球场几何尺寸',
    width: '球场宽度',
    halfCourtLength: '半场长度',
    threePtArcRadius: '三分弧半径',

    playSequenceBreakdown: '连续战术分步讲解',
    stepNotePlaceholder: '输入这一步的战术讲解要点...',
    livePlayByPlay: '实时回合战报',

    sequence: '连续步骤',
    addStep: '添加下一步',
    addStepTip: '添加下一步连续动作（自动继承上一步终点站位和持球人）',
    deleteStepTip: '删除该步骤',
    readAndReact: '自由发挥',
    readReactActive: '自由发挥中',
    play: '播放',
    pause: '暂停',
    replay: '重播',
    playFromStep1: '从第1步连播',
    step: '单步',
    reset: '重置',
    ready: '就绪',

    phaseSetup: (cur, total) => `第 ${cur}/${total} 步`,
    phaseRunning: (cur, total) => `执行第 ${cur}/${total} 步`,
    phaseReadReact: 'Read & React 自由发挥',
    phaseFinished: '回合结束',

    hintSelectStep1: '第 1 步：拖动任意球员摆放站位 · 单击编辑任务',
    hintSelectStepN: (n) => `第 ${n} 步：直接拖动球员即可设定本步目标位置`,
    hintDrawRun: (name) => `按住球员拖出本步的跑位/运球路线（${name}）`,
    hintDrawScreen: (name) => `按住球员拖出掩护路线（${name}）`,
    hintDrawPass: (name) => `从传球人拖向队友，建立本步提前量传球（${name}）`,

    newStepName: (n) => `${n}. 后续动作`,
    newStepNote: (n) => `第 ${n} 步：在最新站位基础上继续画掩护、跑位、运球或传球。`,

    courtLabels: {
      FIBA: 'FIBA',
      NBA: 'NBA',
      NCAA: 'NCAA',
      NFHS: '高中',
      FIBA_3X3: '3x3',
      CUSTOM: '自定义',
    },
    offenseTasks: {
      ball_handler: { label: '持球核心 (Ball Handler)', desc: '主控发起进攻，突破或分球' },
      screener_roll: { label: '掩护顺下 (Roll)', desc: '做完掩护后迅速切向篮筐' },
      screener_pop: { label: '掩护外弹 (Pop)', desc: '做完掩护后弹至三分线外' },
      spot_up: { label: '定点射手 (Spot-Up)', desc: '拉满三分空间并寻找空位漂移' },
      cutter: { label: '无球空切 (Cutter)', desc: '寻找防守盲区反跑切入禁区' },
      post_up: { label: '低位/高位要位 (Post)', desc: '在油漆区边缘卡位策应或单打' },
      freestyle: { label: '自由发挥 (Read & React)', desc: '根据场空间和防守动态补位' },
    },
    defenseSchemes: {
      man_to_man: '人盯人 (Man)',
      zone_2_3: '2-3 联防',
      zone_3_2: '3-2 联防',
      box_and_1: 'Box-and-1',
    },
    screenDefenses: {
      drop: '沉退护筐 (Drop)',
      switch: '无限换防 (Switch)',
      fight_over: '挤过追防 (Fight Over)',
      go_under: '绕过掩护 (Go Under)',
      hedge: '延误夹击 (Hedge)',
    },
    presetCategories: {
      'Multi-Step Chain': '多步连续',
      'Pick & Roll': '挡拆战术',
      Motion: '动态进攻',
      'Set Play': '落位战术',
      'Zone Offense': '破联防',
      Sandbox: '自由画板',
    },
    presetNames: {
      screen_catch_dribble_pass_rescreen: '掩护 → 兜出接球 → 运球传球 → 再设掩护',
      spread_pnr: '高位拉开挡拆 (Spread PnR)',
      horns_set: '牛角双高位战术 (Horns)',
      five_out_motion: '五外传切动态进攻 (5-Out)',
      zone_buster_23: '破 2-3 联防高低位配合',
      blank_sandbox: '空白画板（自由编排）',
    },
    presetSteps: {
      'step-1': {
        name: '1. 无球掩护',
        note: 'SG 先下沉给 PF 做无球掩护，PG 弧顶向右微调拉开传球角度。',
      },
      'step-2': {
        name: '2. 兜出接球',
        note: 'SG 掩护后迅速兜出右翼三分线，PG 送出提前量传球，C 同步提上准备挡拆。',
      },
      'step-3': {
        name: '3. 运球传球',
        note: 'C 设高位掩护，SG 接球借掩护向左运球吸引协防，顺势分球给顺下的 C。',
      },
      'step-4': {
        name: '4. 再设掩护 & 自由发挥',
        note: 'SG 传完球立刻冲向左侧给 PG 设反掩护（Flare Screen），随后全员转入 Read & React 自由发挥！',
      },
      'pnr-1': {
        name: '1. 提上掩护 & 突破',
        note: 'C 提上弧顶给 PG 做高质量掩护，PG 延迟 0.25s 后贴着掩护向右侧突破。',
      },
      'pnr-2': {
        name: '2. 顺下 & 阅读防守',
        note: 'C 顺下直插篮筐，PG 压迫防线，随后进入 Read & React 判断传顺下或分底角三分。',
      },
      'horns-1': {
        name: '1. 肘区掩护 & 外弹',
        note: 'C 提上给 PG 做球掩护，PF 从左肘区外弹至三分线外准备接应。',
      },
      'horns-2': {
        name: '2. 回传外弹 & 高低位',
        note: 'PG 回传弧顶外弹的 PF，C 顺下卡位，SF 提上翼侧，转入自由发挥。',
      },
      '5out-1': {
        name: '1. 传球空切',
        note: 'PG 传球给右翼 SG 后立刻加速空切篮筐，弱侧 PF 与 C 向上轮转补位。',
      },
      '5out-2': {
        name: '2. 清空底角 & 突破',
        note: 'PG 切完兜往弱侧底角拉开空间，SG 顺势攻击空虚的油漆区。',
      },
      'zone-1': {
        name: '1. 闪切罚球线',
        note: 'PF 闪切入 2-3 联防腹地（罚球线），PG 及时传中，射手群沉底角拉扯防线。',
      },
      'zone-2': {
        name: '2. 高低位 / 分底角',
        note: '联防收缩罚球线后，PF 直接喂球给篮下 C 或分球给大空位底角射手。',
      },
      'custom-1': {
        name: '1. 起手动作',
        note: '画出第 1 步的跑位、掩护或传球，然后点击下方「+ 添加下一步」即可编排连续动作。',
      },
    },
  },
};

export function getStepDisplay(
  step: { id: string; name: string; note: string },
  lang: Language
): { name: string; note: string } {
  const mapped = TRANSLATIONS[lang].presetSteps[step.id];
  if (mapped) return mapped;
  return { name: step.name, note: step.note };
}
