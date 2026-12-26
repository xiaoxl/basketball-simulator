import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { ARCHETYPES } from '../data/archetypes';
import { PLAY_PRESETS } from '../data/playPresets';
import {
  ArchetypeId,
  CourtSpec,
  DefenseScheme,
  OffenseTask,
  PlayerConfig,
  PlayStep,
  ScreenDefense,
  Vec2,
} from '../types/basketball';
import { Matchup } from './duel';
import { pointToSegmentDist } from './math';

/**
 * A match by link has no server: each link carries the whole match in its address. Plans are
 * packed small, and both phones play the unpacked version, so they see the same possession.
 * Links come from other people, so everything read from one is checked.
 */

/** Both sides use the same squad: fixed bodies and skills by position, plus one of each type. */
export const SQUAD = PLAY_PRESETS.find((p) => p.id === 'blank_sandbox')!.players;

/** Names of steps in preset plays, which every device has in its own language */
const PRESET_STEPS = new Map(PLAY_PRESETS.flatMap((p) => p.steps).map((s) => [s.id, s.name]));

const TYPES = Object.keys(ARCHETYPES) as ArchetypeId[];
const TASKS: OffenseTask[] = [
  'ball_handler', 'screener_roll', 'screener_pop', 'spot_up', 'cutter', 'post_up', 'freestyle',
];
const SCHEMES: DefenseScheme[] = ['man_to_man', 'zone_2_3', 'zone_3_2', 'box_and_1'];
const COVERAGES: ScreenDefense[] = ['fight_over', 'go_under', 'switch', 'drop', 'hedge'];

/** x and y in cm, type (-1 for none), then the task (offense) or the matchup 1-5 (defense) */
type PackedPlayer = [number, number, number, number];
/** player 1-5, route as x,y pairs in cm, screen, pass target 1-5 or 0, shot, delay in 0.1 s */
type PackedAction = [number, number[], number, number, number, number];

export interface PackedOffense {
  players: PackedPlayer[];
  ball: number;
  preset: string;
  /** Preset steps go by id; others by name */
  steps: { id: string; name: string; actions: PackedAction[] }[];
}

export interface PackedDefense {
  players: PackedPlayer[];
  scheme: number;
  coverage: number;
  /** Double, deny, leave: 1-5 or 0 */
  orders: number[];
}

export interface PastPossession {
  offense: PackedOffense;
  defense: PackedDefense;
  seed: number;
  points: number;
  expected: number;
}

export interface MatchLink {
  id: string;
  lang: 'en' | 'zh';
  rounds: number;
  /** Possessions finished before this link was sent */
  played: number;
  sides: { name: string; score: number; expected: number }[];
  last: PastPossession | null;
  /** The attack to defend next; null once the match is over */
  attack: PackedOffense | null;
  seed: number;
}

const cm = (n: number) => Math.round(n * 100);
const slot = (id?: string) => (id ? Number(id.slice(1)) : 0);

/** Drops route points that hardly change the line (Douglas-Peucker). */
function simplifyRoute(route: Vec2[], tolerance = 0.04): Vec2[] {
  if (route.length < 3) return route;
  const [first, last] = [route[0], route[route.length - 1]];
  let far = 0;
  let farthest = tolerance;
  for (let i = 1; i < route.length - 1; i++) {
    const d = pointToSegmentDist(route[i], first, last);
    if (d > farthest) {
      far = i;
      farthest = d;
    }
  }
  if (!far) return [first, last];
  return [
    ...simplifyRoute(route.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplifyRoute(route.slice(far), tolerance),
  ];
}

function packTeam(players: PlayerConfig[], team: 'o' | 'd'): PackedPlayer[] {
  return [1, 2, 3, 4, 5].map((n) => {
    const p = players.find((q) => q.id === `${team}${n}`)!;
    return [
      cm(p.startPos.x),
      cm(p.startPos.y),
      p.archetype ? TYPES.indexOf(p.archetype) : -1,
      team === 'o' ? TASKS.indexOf(p.offenseTask) : slot(p.defendTargetId),
    ];
  });
}

export function packOffense(plan: {
  players: PlayerConfig[];
  steps: PlayStep[];
  ballHolderId: string;
  activePresetId: string;
}): PackedOffense {
  return {
    players: packTeam(plan.players, 'o'),
    ball: slot(plan.ballHolderId),
    preset: plan.activePresetId,
    steps: plan.steps.map((step) => ({
      id: PRESET_STEPS.has(step.id) ? step.id : '',
      name: PRESET_STEPS.has(step.id) ? '' : step.name,
      actions: Object.entries(step.actions)
        .filter(([id]) => /^o[1-5]$/.test(id))
        .map(([id, a]) => [
          slot(id),
          simplifyRoute(a.route).flatMap((p) => [cm(p.x), cm(p.y)]),
          a.endsWithScreen ? 1 : 0,
          /^o[1-5]$/.test(a.passToId ?? '') ? slot(a.passToId) : 0,
          a.shoot ? 1 : 0,
          Math.round((a.delay ?? 0) * 10),
        ]),
    })),
  };
}

export function packDefense(
  plan: Pick<Matchup, 'players' | 'defenseScheme' | 'screenDefense' | 'defenseOrders'>
): PackedDefense {
  const { doubleId, denyId, leaveId } = plan.defenseOrders;
  return {
    players: packTeam(plan.players, 'd'),
    scheme: SCHEMES.indexOf(plan.defenseScheme),
    coverage: COVERAGES.indexOf(plan.screenDefense),
    orders: [slot(doubleId), slot(denyId), slot(leaveId)],
  };
}

const oId = (n: number) => (n ? `o${n}` : undefined);

export function unpackOffense(o: PackedOffense) {
  const players = SQUAD.map((base) => {
    if (base.team === 'defense') return { ...base, archetype: undefined };
    const [x, y, type, task] = o.players[slot(base.id) - 1];
    return {
      ...base,
      startPos: { x: x / 100, y: y / 100 },
      archetype: TYPES[type],
      offenseTask: TASKS[task],
    };
  });
  const steps: PlayStep[] = o.steps.map((s, i) => ({
    id: s.id || `linked-${i}`,
    name: PRESET_STEPS.get(s.id) ?? s.name,
    note: '',
    actions: Object.fromEntries(
      s.actions.map(([n, flat, screen, pass, shoot, delay]) => {
        const route: Vec2[] = [];
        for (let k = 0; k < flat.length; k += 2) route.push({ x: flat[k] / 100, y: flat[k + 1] / 100 });
        return [
          `o${n}`,
          {
            route,
            endsWithScreen: !!screen,
            passToId: oId(pass),
            shoot: !!shoot,
            delay: delay / 10,
          },
        ];
      })
    ),
  }));
  return { players, steps, ballHolderId: `o${o.ball}`, activePresetId: o.preset };
}

export function unpackMatchup(o: PackedOffense, d: PackedDefense, court: CourtSpec) {
  const offense = unpackOffense(o);
  return {
    ...offense,
    players: offense.players.map((p) => {
      if (p.team === 'offense') return p;
      const [x, y, type, target] = d.players[slot(p.id) - 1];
      return {
        ...p,
        startPos: { x: x / 100, y: y / 100 },
        archetype: TYPES[type],
        defendTargetId: oId(target),
      };
    }),
    court,
    defenseScheme: SCHEMES[d.scheme],
    screenDefense: COVERAGES[d.coverage],
    defenseOrders: {
      doubleId: oId(d.orders[0]),
      denyId: oId(d.orders[1]),
      leaveId: oId(d.orders[2]),
    },
  };
}

// --- Reading what someone else sent: anything unexpected throws

const fail = (): never => {
  throw new Error('Bad match link');
};
const num = (v: unknown, min: number, max: number): number =>
  typeof v === 'number' && v >= min && v <= max ? v : fail();
const int = (v: unknown, min: number, max: number): number =>
  Number.isInteger(v) ? num(v, min, max) : fail();
const str = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.slice(0, max) : fail();
const list = (v: unknown, min: number, max: number): unknown[] =>
  Array.isArray(v) && v.length >= min && v.length <= max ? v : fail();

function readTeam(v: unknown, lastMin: number, lastMax: number): PackedPlayer[] {
  return list(v, 5, 5).map((p) => {
    const [x, y, type, last] = list(p, 4, 4);
    return [
      int(x, -760, 760),
      int(y, 0, 1400),
      int(type, -1, TYPES.length - 1),
      int(last, lastMin, lastMax),
    ];
  });
}

function readOffense(v: unknown): PackedOffense {
  const [players, ball, preset, steps] = list(v, 4, 4);
  return {
    players: readTeam(players, 0, TASKS.length - 1),
    ball: int(ball, 1, 5),
    preset: PLAY_PRESETS.find((p) => p.id === preset)?.id ?? 'blank_sandbox',
    steps: list(steps, 1, 30).map((s) => {
      const [id, name, actions] = list(s, 3, 3);
      return {
        id: typeof id === 'string' && PRESET_STEPS.has(id) ? id : '',
        name: str(name, 60),
        actions: list(actions, 0, 5).map((a): PackedAction => {
          const [n, flat, screen, pass, shoot, delay] = list(a, 6, 6);
          const route = list(flat, 0, 400).map((c) => int(c, -2000, 2000));
          if (route.length % 2) fail();
          return [
            int(n, 1, 5), route, int(screen, 0, 1), int(pass, 0, 5), int(shoot, 0, 1), int(delay, 0, 100),
          ];
        }),
      };
    }),
  };
}

function readDefense(v: unknown): PackedDefense {
  const [players, scheme, coverage, orders] = list(v, 4, 4);
  return {
    players: readTeam(players, 0, 5),
    scheme: int(scheme, 0, SCHEMES.length - 1),
    coverage: int(coverage, 0, COVERAGES.length - 1),
    orders: list(orders, 3, 3).map((n) => int(n, 0, 5)),
  };
}

const offenseRow = (o: PackedOffense) => [
  o.players, o.ball, o.preset, o.steps.map((s) => [s.id, s.name, s.actions]),
];
const defenseRow = (d: PackedDefense) => [d.players, d.scheme, d.coverage, d.orders];
const cents = (n: number) => Math.round(n * 100) / 100;
const MAX_SEED = 0xffffffff;
/** Raise this when old links can no longer be read */
const FORMAT = 1;

/** The part of the address after `#m=` */
export function encodeLink(m: MatchLink): string {
  const row = [
    FORMAT, m.id, m.lang, m.rounds, m.played,
    m.sides.map((s) => [s.name, s.score, cents(s.expected)]),
    m.last && [
      offenseRow(m.last.offense), defenseRow(m.last.defense), m.last.seed, m.last.points, cents(m.last.expected),
    ],
    m.attack && offenseRow(m.attack),
    m.seed,
  ];
  const bytes = deflateSync(strToU8(JSON.stringify(row)), { level: 9 });
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Null when the link is damaged or not ours. */
export function decodeLink(code: string): MatchLink | null {
  try {
    if (code.length > 20_000) return null;
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    // A fixed output size, so a hostile link cannot unpack into something huge
    const bytes = inflateSync(Uint8Array.from(binary, (c) => c.charCodeAt(0)), {
      out: new Uint8Array(200_000),
    });
    const [format, id, lang, rounds, played, sides, last, attack, seed] = list(
      JSON.parse(strFromU8(bytes)), 9, 9
    );
    if (format !== FORMAT || !/^[a-z0-9]{4,20}$/.test(str(id, 30))) fail();
    const total = int(rounds, 1, 5) * 2;
    const done = int(played, 0, total);
    if ((done === 0) !== (last === null) || (done === total) !== (attack === null)) fail();
    const readLast = (v: unknown): PastPossession => {
      const [o, d, s, points, expected] = list(v, 5, 5);
      return {
        offense: readOffense(o),
        defense: readDefense(d),
        seed: int(s, 0, MAX_SEED),
        points: int(points, 0, 3),
        expected: num(expected, 0, 3),
      };
    };
    return {
      id: id as string,
      lang: lang === 'zh' ? 'zh' : 'en',
      rounds: total / 2,
      played: done,
      sides: list(sides, 2, 2).map((s) => {
        const [name, score, expected] = list(s, 3, 3);
        return { name: str(name, 10), score: int(score, 0, 15), expected: num(expected, 0, 15) };
      }),
      last: last === null ? null : readLast(last),
      attack: attack === null ? null : readOffense(attack),
      seed: int(seed, 0, MAX_SEED),
    };
  } catch {
    return null;
  }
}
