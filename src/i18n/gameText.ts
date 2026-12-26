import { SimEvent, SimWorld } from '../types/basketball';
import type { Language } from './translations';

/** Labels under players on the court. The engine uses the English names as codes. */
const ACTIONS_ZH: Record<string, string> = {
  Hold: '持球',
  Wait: '等待',
  Dribble: '运球',
  'To Screen': '去掩护',
  'Cut / Run': '跑位',
  'Screen!': '掩护',
  Set: '到位',
  Pass: '传球',
  'Kick Out': '分球',
  Gather: '起步',
  Attack: '突破',
  Probe: '试探',
  Catch: '接球',
  Pop: '外弹',
  Roll: '顺下',
  Cut: '空切',
  'Post Up': '要位',
  Space: '拉开',
  'Shoot 3PT': '三分',
  Layup: '上篮',
  Jumper: '跳投',
  'Steal!': '抢断',
  'Close Out': '扑防',
  Zone: '联防',
  'Switch!': '换防',
  'Go Under': '绕过',
  'Fight Over': '挤过',
  Chase: '追防',
  Drop: '沉退',
  Hedge: '延误',
  Show: '上提',
  Beaten: '被过',
  Lunge: '扑空',
  'On-Ball': '盯球',
  Help: '协防',
  Double: '包夹',
  Deny: '断路',
  Blocked: '被挡',
  Sag: '放空',
};

export function actionText(label: string, lang: Language): string {
  return lang === 'zh' ? ACTIONS_ZH[label] ?? label : label;
}

export function eventText(e: SimEvent, lang: Language): string {
  const zh = lang === 'zh';
  switch (e.key) {
    case 'ready':
      return zh ? '准备就绪' : 'Ready';
    case 'step':
      return zh ? `第 ${e.step} 步` : `Step ${e.step}`;
    case 'freestyle':
      return zh ? '步骤跑完，开始自由发挥' : 'Steps done, freestyle begins';
    case 'walkthrough_done':
      return zh ? '演示结束' : 'Walkthrough complete';
    case 'pass':
      return zh ? `${e.who} 传给 ${e.to}` : `${e.who} passes to ${e.to}`;
    case 'pass_skipped':
      return zh ? `${e.who} 没拿到球，传球跳过` : `${e.who} has no ball, pass skipped`;
    case 'shot_skipped':
      return zh ? `${e.who} 没拿到球，投篮跳过` : `${e.who} has no ball, shot skipped`;
    case 'route_blocked':
      return zh ? `防守 ${e.who} 挡住了 ${e.to} 的路线` : `Defensive ${e.who} cuts off ${e.to}`;
    case 'screen':
      if (!e.to) return zh ? `${e.who} 做掩护` : `${e.who} sets a screen`;
      return zh ? `${e.who} 给 ${e.to} 做掩护` : `${e.who} screens for ${e.to}`;
    case 'switch':
      return zh ? `换防：${e.who} ↔ ${e.to}` : `Switch: ${e.who} ↔ ${e.to}`;
    case 'shot':
      return zh
        ? `${e.who} 投${e.points === 3 ? '三分' : '两分'}（命中率 ${e.percent}%）`
        : `${e.who} shoots a ${e.points} (${e.percent}% look)`;
    case 'made':
      return zh ? `${e.who} 命中，+${e.points} 分` : `${e.who} scores +${e.points}`;
    case 'missed':
      return zh ? `${e.who} ${e.points === 3 ? '三分' : '两分'}不中` : `${e.who} misses the ${e.points}`;
    case 'steal':
      return zh ? `防守 ${e.who} 抢断` : `Steal by defensive ${e.who}`;
    case 'shot_clock':
      return zh ? '24 秒违例' : 'Shot clock violation';
  }
}

/** How the possession ended, or null while it is still going. */
export function resultText(world: SimWorld, lang: Language): string | null {
  if (!world.scoreResult && !world.turnover) return null;
  const last = world.events[world.events.length - 1];
  return last ? eventText(last, lang) : null;
}
