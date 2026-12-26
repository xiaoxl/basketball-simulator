import { ARCHETYPES } from '../data/archetypes';
import { getHoopPos, isThreePointer } from '../data/courtSpecs';
import {
  CourtSpec,
  PlayerConfig,
  PlayerRuntime,
  PlayerTraits,
  PositionLabel,
  Vec2,
} from '../types/basketball';
import { dist, dot, pointToSegmentDist, sub } from './math';

/** Within this distance of the hoop a shot counts as a layup / finish. */
export const RIM_RANGE = 2.25;

type PositionTraits = Omit<PlayerTraits, 'three' | 'mid'>;

const NEUTRAL_DEFENSE = { pressure: 0.5, help: 0.5, gamble: 0.5 };

/** Typical traits by position. Shooting defaults come from the player's `shooting`. */
export const POSITION_TRAITS: Record<PositionLabel, PositionTraits> = {
  PG: { strength: 0.5, finishing: 0.68, passing: 0.85, handling: 0.88, defense: 0.68, shotPriority: 0.6, shotTendency: 0.5, driveTendency: 0.5, ...NEUTRAL_DEFENSE },
  SG: { strength: 0.55, finishing: 0.7, passing: 0.7, handling: 0.76, defense: 0.68, shotPriority: 0.65, shotTendency: 0.6, driveTendency: 0.5, ...NEUTRAL_DEFENSE },
  SF: { strength: 0.65, finishing: 0.74, passing: 0.66, handling: 0.7, defense: 0.72, shotPriority: 0.6, shotTendency: 0.55, driveTendency: 0.5, ...NEUTRAL_DEFENSE },
  PF: { strength: 0.75, finishing: 0.78, passing: 0.6, handling: 0.55, defense: 0.72, shotPriority: 0.5, shotTendency: 0.5, driveTendency: 0.5, ...NEUTRAL_DEFENSE },
  C: { strength: 0.85, finishing: 0.84, passing: 0.55, handling: 0.42, defense: 0.78, shotPriority: 0.5, shotTendency: 0.5, driveTendency: 0.5, ...NEUTRAL_DEFENSE },
};

/** Position defaults, then the player's type, then their own tweaks. */
export function resolveTraits(cfg: PlayerConfig): PlayerTraits {
  // Asked for many times per frame. Configs are replaced, never edited, so caching is safe.
  let traits = resolved.get(cfg);
  if (!traits) {
    traits = combineTraits(cfg);
    resolved.set(cfg, traits);
  }
  return traits;
}

const resolved = new WeakMap<PlayerConfig, PlayerTraits>();

function combineTraits(cfg: PlayerConfig): PlayerTraits {
  return {
    three: cfg.shooting,
    mid: cfg.shooting,
    ...POSITION_TRAITS[cfg.position],
    ...(cfg.archetype && ARCHETYPES[cfg.archetype]?.traits),
    ...cfg.traits,
  };
}

export const POSITION_WEIGHT: Record<PositionLabel, number> = { PG: 84, SG: 91, SF: 100, PF: 108, C: 116 };

/** How hard a player is to move: body weight scaled by strength. */
export function bodyPower(cfg: PlayerConfig): number {
  return (cfg.weight ?? POSITION_WEIGHT[cfg.position]) * (0.7 + 0.6 * resolveTraits(cfg).strength);
}

/**
 * When an attacker and a defender collide, the share of the push the attacker takes: 0 means
 * they run the defender over, 1 means they are stopped cold. A defender who is set holds better.
 */
export function contactShare(attacker: PlayerConfig, defender: PlayerConfig, isSet: boolean): number {
  const edge = (bodyPower(defender) * (isSet ? 1.2 : 1)) / bodyPower(attacker) - 1;
  return Math.max(0, Math.min(1, 0.5 + edge * 2.5));
}

/** How far a shooter's reputation pulls the defense out: 0 for most players, about 1 for the best. */
export function shootingGravity(three: number): number {
  return Math.max(0, Math.min(1, (three - 0.84) / 0.12));
}

/** Extra meters behind the arc an elite shooter is comfortable from. */
export function extraRange(three: number): number {
  return shootingGravity(three) * 0.9;
}

export function nearestPlayer(
  pos: Vec2,
  players: PlayerRuntime[]
): { player: PlayerRuntime | null; d: number } {
  let player: PlayerRuntime | null = null;
  let best = 99;
  for (const p of players) {
    const d = dist(p.pos, pos);
    if (d < best) {
      best = d;
      player = p;
    }
  }
  return { player, d: best };
}

export interface ShotLook {
  makeProb: number;
  points: 2 | 3;
  /** Expected points */
  value: number;
}

/**
 * Quality of a shot from the shooter's current spot. Both the AI's decision and the actual
 * outcome use this, so players choose shots by the same odds that decide them.
 */
export function evaluateShot(
  shooter: PlayerRuntime,
  cfg: PlayerConfig,
  defenders: PlayerRuntime[],
  traitsOf: (id: string) => Pick<PlayerTraits, 'defense' | 'help'>,
  court: CourtSpec
): ShotLook {
  const d = dist(shooter.pos, getHoopPos(court));
  const points: 2 | 3 = isThreePointer(shooter.pos, court) ? 3 : 2;
  const { player: closest } = nearestPlayer(shooter.pos, defenders);
  const doubled = defenders.filter((o) => dist(o.pos, shooter.pos) < 1.7).length >= 2;
  const contest =
    (1 - shooter.openness) *
    (0.3 + (closest ? traitsOf(closest.id).defense : 0)) *
    (doubled ? 1.25 : 1);

  const { three, mid, finishing } = resolveTraits(cfg);

  let p: number;
  if (points === 3) {
    // Elite shooters release quickly, so a hand in the face bothers them less
    const gravity = shootingGravity(three);
    const tooDeep = Math.max(0, d - court.threePointRadius - 0.6 - extraRange(three));
    p = (0.06 + 0.4 * three + 0.07 * gravity) * (1 - (0.55 - 0.17 * gravity) * contest) - tooDeep * 0.12;
  } else if (d < RIM_RANGE) {
    // A true rim protector nearby alters shots even when guarding someone else
    let protection = 0;
    for (const defender of defenders) {
      if (dist(defender.pos, shooter.pos) > 2) continue;
      const { defense, help } = traitsOf(defender.id);
      protection = Math.max(protection, defense * help - 0.45);
    }
    p = (0.44 + 0.38 * finishing) * (1 - 0.3 * contest) * (1 - 0.5 * protection);
  } else {
    // The best mid-range scorers get their shot off over a hand
    const composure = Math.max(0, mid - 0.88) * 1.5;
    p = (0.16 + 0.42 * mid) * (1 - (0.32 - composure) * contest);
  }
  const makeProb = Math.max(0.03, Math.min(0.92, p));
  return { makeProb, points, value: makeProb * points };
}

/** The defender most likely to pick off a pass, and the chance that they do. */
export function evaluatePassRisk(
  from: Vec2,
  to: Vec2,
  passing: number,
  defenders: PlayerRuntime[],
  traitsOf: (id: string) => Pick<PlayerTraits, 'defense' | 'gamble'>
): { risk: number; defenderId: string | null } {
  const lane = sub(to, from);
  const lenSq = Math.max(1e-6, dot(lane, lane));
  let risk = 0;
  let defenderId: string | null = null;
  for (const d of defenders) {
    const gap = pointToSegmentDist(d.pos, from, to);
    const { defense, gamble } = traitsOf(d.id);
    const reach = 0.95 + (gamble - 0.5) * 0.7;
    if (gap >= reach) continue;
    // A defender right on the passer or the receiver can bother a pass, but seldom catches it:
    // passers go around or over them. Mid-lane defenders have time to step in.
    const t = dot(sub(d.pos, from), lane) / lenSq;
    const inLane = t > 0.2 && t < 0.85 ? 1 : 0.12;
    const r = (1 - gap / reach) * inLane * Math.max(0.03, 0.09 + 0.12 * defense + 0.28 * (gamble - 0.5)) * (1.15 - 0.9 * passing);
    if (r > risk) {
      risk = r;
      defenderId = d.id;
    }
  }
  return { risk: Math.min(0.85, risk), defenderId };
}
