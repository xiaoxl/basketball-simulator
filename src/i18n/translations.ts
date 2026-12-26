import {
  ArchetypeId,
  CourtStandardId,
  DefenseScheme,
  OffenseTask,
  PlayerTraits,
  ScreenDefense,
} from '../types/basketball';

export type Language = 'en' | 'zh';

export interface Translations {
  playbook: string;
  close: string;

  toolMove: string;
  toolRoute: string;
  toolScreen: string;
  toolPass: string;
  toolShot: string;
  toolClear: string;
  hintMove: string;
  hintRoute: string;
  hintScreen: string;
  hintPass: string;
  hintShot: string;

  tabPlayer: string;
  tabDefense: string;
  tabSteps: string;
  tabSettings: string;

  offense: string;
  defense: string;
  startBall: string;
  giveBall: string;
  noPlayer: string;
  sectionTraits: string;
  sectionHabits: string;
  sectionAction: string;
  role: string;
  matchup: string;
  speed: string;
  weight: string;
  archetype: string;
  archetypeNone: string;
  archetypes: Record<ArchetypeId, { label: string; desc: string }>;
  resetTraits: string;
  traits: Record<keyof PlayerTraits, string>;
  shotHint: string;
  defenseHint: string;

  route: string;
  routePoints: (n: number) => string;
  routeScreen: string;
  routeNone: string;
  withBall: string;
  keepBall: string;
  passTo: (who: string) => string;
  passNoBall: string;
  shotNoBall: string;
  shotEndsPlay: string;
  delay: string;
  delayHint: string;
  clearAction: string;

  formation: string;
  coverage: string;
  coverageManOnly: string;

  addStep: string;
  deleteStep: string;
  afterFreestyle: string;
  afterStop: string;
  afterTip: string;
  notePlaceholder: string;
  log: string;

  court: string;
  width: string;
  length: string;
  arc: string;
  keepProportions: string;
  unit: string;
  meters: string;
  feet: string;
  display: string;
  viewRoutes: string;
  viewOpen: string;
  viewMatch: string;
  viewTrails: string;
  viewGrid: string;
  file: string;
  exportBtn: string;
  importBtn: string;
  importFailed: string;

  play: string;
  pause: string;
  replay: string;
  frame: string;
  restart: string;
  playSpeed: string;
  phaseStep: (cur: number, total: number) => string;
  phaseFreestyle: string;
  phaseFinished: string;

  newStepName: (n: number) => string;
  newStepNote: (n: number) => string;

  courtLabels: Record<CourtStandardId, string>;
  offenseTasks: Record<OffenseTask, { label: string; desc: string }>;
  defenseSchemes: Record<DefenseScheme, string>;
  screenDefenses: Record<ScreenDefense, string>;
  presetNames: Record<string, string>;
  presetSteps: Record<string, { name: string; note: string }>;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    playbook: 'Play',
    close: 'Done',

    toolMove: 'Move',
    toolRoute: 'Route',
    toolScreen: 'Screen',
    toolPass: 'Pass',
    toolShot: 'Shoot',
    toolClear: 'Clear this step',
    hintMove: 'Drag a player to move them. Tap a player to adjust them.',
    hintRoute: 'Drag from a player to draw a run or dribble.',
    hintScreen: 'Drag from a player to where they set the screen.',
    hintPass: 'Drag from the passer to a teammate.',
    hintShot: 'Tap a player to catch and shoot, or drag them to where they shoot from.',

    tabPlayer: 'Player',
    tabDefense: 'Defense',
    tabSteps: 'Steps',
    tabSettings: 'Settings',

    offense: 'Offense',
    defense: 'Defense',
    startBall: 'Starts with ball',
    giveBall: 'Give ball',
    noPlayer: 'Pick a player here or tap one on the court.',
    sectionTraits: 'Skills',
    sectionHabits: 'Tendencies',
    sectionAction: 'This step',
    role: 'Role',
    matchup: 'Guards',
    speed: 'Speed',
    weight: 'Weight',
    archetype: 'Type',
    archetypeNone: 'Balanced',
    archetypes: {
      sharpshooter: { label: 'Sharpshooter', desc: 'Deadly from three with deep range and a quick release. Defenders cannot leave them.' },
      slasher: { label: 'Slasher', desc: 'Attacks the rim and cuts hard. Weak from three, so defenders lay off.' },
      playmaker: { label: 'Playmaker', desc: 'Great passer and handler who looks for teammates before shooting.' },
      mid_scorer: { label: 'Mid-range scorer', desc: 'Pulls up off the dribble and works from the elbows.' },
      finisher: { label: 'Inside finisher', desc: 'Dominant at the rim, little threat outside.' },
      lockdown: { label: 'Lockdown', desc: 'Smothers their own player and rarely leaves to help.' },
      ball_hawk: { label: 'Ball hawk', desc: 'Jumps passing lanes and reaches for steals. Gets beaten when it fails.' },
      rim_protector: { label: 'Rim protector', desc: 'Lays off, guards the paint and helps early. Gives up outside shots.' },
    },
    resetTraits: 'Undo my tweaks',
    traits: {
      three: 'Three',
      mid: 'Mid-range',
      finishing: 'Finishing',
      passing: 'Passing',
      handling: 'Handling',
      defense: 'Defense',
      strength: 'Strength',
      shotPriority: 'Priority',
      shotTendency: 'Shoot first',
      driveTendency: 'Drive',
      pressure: 'Pressure',
      help: 'Help',
      gamble: 'Gamble',
    },
    shotHint: 'Priority: how much teammates look for them. Shoot first: low passes, high shoots. Drive: low stays outside.',
    defenseHint: 'Pressure: low lays off, high crowds. Help: how readily they leave to help. Gamble: more steals, but beaten more often.',

    route: 'Route',
    routePoints: (n) => `${n} points`,
    routeScreen: 'ends in a screen',
    routeNone: 'None. Draw it on the court.',
    withBall: 'With ball',
    keepBall: 'Keep it',
    passTo: (who) => `Pass to ${who}`,
    passNoBall: 'The ball does not reach this player in this step, so the pass will be skipped.',
    shotNoBall: 'The ball does not reach this player in this step, so the shot will be skipped.',
    shotEndsPlay: 'The play ends with this shot, so later steps will not run.',
    delay: 'Delay',
    delayHint: 'Wait before starting, for example until a screen is set.',
    clearAction: 'Clear action',

    formation: 'Formation',
    coverage: 'Against screens',
    coverageManOnly: 'Applies to man-to-man defense.',

    addStep: 'Add step',
    deleteStep: 'Delete step',
    afterFreestyle: 'Then freestyle',
    afterStop: 'Then stop',
    afterTip: 'What happens after the last step',
    notePlaceholder: 'Coaching note',
    log: 'Play-by-play',

    court: 'Court',
    width: 'Width',
    length: 'Length',
    arc: '3PT arc',
    keepProportions: 'Scale positions when switching courts',
    unit: 'Units',
    meters: 'Meters',
    feet: 'Feet',
    display: 'Show on court',
    viewRoutes: 'Routes',
    viewOpen: 'Openness',
    viewMatch: 'Matchups',
    viewTrails: 'Trails',
    viewGrid: 'Grid',
    file: 'Play file',
    exportBtn: 'Export',
    importBtn: 'Import',
    importFailed: 'This file is not a valid play.',

    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    frame: 'Advance 0.1s',
    restart: 'Back to step 1',
    playSpeed: 'Playback speed',
    phaseStep: (cur, total) => `Step ${cur}/${total}`,
    phaseFreestyle: 'Freestyle',
    phaseFinished: 'Finished',

    newStepName: (n) => `${n}. Next action`,
    newStepNote: () => '',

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
    presetNames: {
      screen_catch_dribble_pass_rescreen: 'Screen → Catch → Dribble → Pass → Re-Screen',
      spread_pnr: 'Spread High Pick & Roll',
      horns_set: 'Horns Elbow Action',
      five_out_motion: '5-Out Pass & Cut Motion',
      zone_buster_23: '2-3 Zone High-Low Buster',
      pin_down_three: 'Pin-Down Catch & Shoot',
      blank_sandbox: 'Blank Sandbox (Custom)',
    },
    presetSteps: {},
  },

  zh: {
    playbook: '战术',
    close: '完成',

    toolMove: '移动',
    toolRoute: '跑位',
    toolScreen: '掩护',
    toolPass: '传球',
    toolShot: '投篮',
    toolClear: '清空本步',
    hintMove: '拖动球员改变站位，点一下球员可调整能力。',
    hintRoute: '从球员身上拖出跑位或运球路线。',
    hintScreen: '从球员身上拖到掩护位置。',
    hintPass: '从传球人拖到接球队友。',
    hintShot: '点球员让他接球投篮，或把他拖到要出手的位置。',

    tabPlayer: '球员',
    tabDefense: '防守',
    tabSteps: '步骤',
    tabSettings: '设置',

    offense: '进攻',
    defense: '防守',
    startBall: '开局持球',
    giveBall: '设为持球',
    noPlayer: '在这里或球场上点选一名球员。',
    sectionTraits: '能力',
    sectionHabits: '倾向',
    sectionAction: '本步动作',
    role: '角色',
    matchup: '盯防',
    speed: '速度',
    weight: '体重',
    archetype: '类型',
    archetypeNone: '均衡型',
    archetypes: {
      sharpshooter: { label: '三分射手', desc: '三分极准、射程远、出手快，防守人不敢离开他。' },
      slasher: { label: '突破手', desc: '爱冲篮筐、爱空切；三分弱，防守人会放空他。' },
      playmaker: { label: '组织者', desc: '传球和控球顶尖，先找队友再考虑自己投。' },
      mid_scorer: { label: '中投手', desc: '运球急停跳投，爱在罚球线两侧要球。' },
      finisher: { label: '内线终结者', desc: '篮下统治力强，外线没有威胁。' },
      lockdown: { label: '贴身铁闸', desc: '死缠自己盯的人，很少去协防。' },
      ball_hawk: { label: '抢断手', desc: '爱抢传球路线、爱掏球，扑空就会被过。' },
      rim_protector: { label: '护筐者', desc: '退守禁区、早早协防，会放外线投篮。' },
    },
    resetTraits: '撤销我的微调',
    traits: {
      three: '三分',
      mid: '中距离',
      finishing: '终结',
      passing: '传球',
      handling: '控球',
      defense: '防守',
      strength: '力量',
      shotPriority: '出手权',
      shotTendency: '出手倾向',
      driveTendency: '突破倾向',
      pressure: '贴防',
      help: '协防',
      gamble: '抢断',
    },
    shotHint: '出手权：队友多想把球交给他。出手倾向：低为先传，高为先投。突破倾向：低为留在外线。',
    defenseHint: '贴防：低为退守，高为紧逼。协防：多愿意离开自己的人去帮忙。抢断：越高抢得越多，也越容易被过。',

    route: '路线',
    routePoints: (n) => `${n} 个点`,
    routeScreen: '终点做掩护',
    routeNone: '无，可在球场上画',
    withBall: '拿到球后',
    keepBall: '持球',
    passTo: (who) => `传给 ${who}`,
    passNoBall: '这一步球不会到该球员手上，这次传球会被跳过。',
    shotNoBall: '这一步球不会到该球员手上，这次投篮会被跳过。',
    shotEndsPlay: '投篮后回合就结束，后面的步骤不会再跑。',
    delay: '延迟',
    delayHint: '等一会儿再启动，比如等队友站好掩护。',
    clearAction: '清除动作',

    formation: '阵型',
    coverage: '应对掩护',
    coverageManOnly: '只在人盯人时生效。',

    addStep: '加一步',
    deleteStep: '删除这一步',
    afterFreestyle: '之后自由发挥',
    afterStop: '之后停下',
    afterTip: '最后一步跑完后做什么',
    notePlaceholder: '讲解要点',
    log: '回合记录',

    court: '球场',
    width: '宽度',
    length: '长度',
    arc: '三分线',
    keepProportions: '换球场时按比例缩放站位',
    unit: '单位',
    meters: '米',
    feet: '英尺',
    display: '球场上显示',
    viewRoutes: '路线',
    viewOpen: '空位',
    viewMatch: '对位',
    viewTrails: '轨迹',
    viewGrid: '网格',
    file: '战术文件',
    exportBtn: '导出',
    importBtn: '导入',
    importFailed: '这个文件不是有效的战术。',

    play: '播放',
    pause: '暂停',
    replay: '重播',
    frame: '前进 0.1 秒',
    restart: '回到第 1 步',
    playSpeed: '播放速度',
    phaseStep: (cur, total) => `第 ${cur}/${total} 步`,
    phaseFreestyle: '自由发挥',
    phaseFinished: '回合结束',

    newStepName: (n) => `${n}. 后续动作`,
    newStepNote: () => '',

    courtLabels: {
      FIBA: 'FIBA',
      NBA: 'NBA',
      NCAA: 'NCAA',
      NFHS: '高中',
      FIBA_3X3: '3x3',
      CUSTOM: '自定义',
    },
    offenseTasks: {
      ball_handler: { label: '持球核心', desc: '主控发起进攻，突破或分球' },
      screener_roll: { label: '掩护后顺下', desc: '做完掩护后迅速切向篮筐' },
      screener_pop: { label: '掩护后外弹', desc: '做完掩护后弹至三分线外' },
      spot_up: { label: '定点射手', desc: '拉满三分空间并寻找空位漂移' },
      cutter: { label: '无球空切', desc: '寻找防守盲区反跑切入禁区' },
      post_up: { label: '低位要位', desc: '在油漆区边缘卡位策应或单打' },
      freestyle: { label: '自由发挥', desc: '根据场空间和防守动态补位' },
    },
    defenseSchemes: {
      man_to_man: '人盯人',
      zone_2_3: '2-3 联防',
      zone_3_2: '3-2 联防',
      box_and_1: '四联一盯',
    },
    screenDefenses: {
      drop: '沉退护筐',
      switch: '换防',
      fight_over: '挤过掩护',
      go_under: '绕过掩护',
      hedge: '延误上提',
    },
    presetNames: {
      screen_catch_dribble_pass_rescreen: '掩护 → 兜出接球 → 运球传球 → 再设掩护',
      spread_pnr: '高位拉开挡拆',
      horns_set: '牛角双高位战术',
      five_out_motion: '五外传切动态进攻',
      zone_buster_23: '破 2-3 联防高低位配合',
      pin_down_three: '下掩护接球三分',
      blank_sandbox: '空白画板（自由编排）',
    },
    presetSteps: {
      'pin-1': {
        name: '1. 下掩护',
        note: 'C 从肘区下来给底角的 SG 做下掩护，PG 运球到右侧，拉好传球角度。',
      },
      'pin-2': {
        name: '2. 接球三分',
        note: 'SG 借掩护兜到右翼，接 PG 的提前量传球直接出手三分。',
      },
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
        note: 'SG 传完球立刻冲向左侧给 PG 设反掩护，随后全员转入自由发挥。',
      },
      'pnr-1': {
        name: '1. 提上掩护 & 突破',
        note: 'C 提上弧顶给 PG 做高质量掩护，PG 延迟 0.25s 后贴着掩护向右侧突破。',
      },
      'pnr-2': {
        name: '2. 顺下 & 阅读防守',
        note: 'C 顺下直插篮筐，PG 压迫防线，随后自由发挥，判断传顺下或分底角三分。',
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
        note: '画出第 1 步的跑位、掩护或传球，再点「加一步」继续编排。',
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
