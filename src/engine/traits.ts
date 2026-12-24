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

/** Typical traits by position, used for any trait a player does not set explicitly. */
export const POSITION_TRAITS: Record<PositionLabel, PlayerTraits> = {
  PG: { finishing: 0.68, passing: 0.85, handling: 0.88, defense: 0.68, shotPriority: 0.6, shotTendency: 0.5 },
  SG: { finishing: 0.7, passing: 0.7, handling: 0.76, defense: 0.68, shotPriority: 0.65, shotTendency: 0.6 },
  SF: { finishing: 0.74, passing: 0.66, handling: 0.7, defense: 0.72, shotPriority: 0.6, shotTendency: 0.55 },
  PF: { finishing: 0.78, passing: 0.6, handling: 0.55, defense: 0.72, shotPriority: 0.5, shotTendency: 0.5 },
  C: { finishing: 0.84, passing: 0.55, handling: 0.42, defense: 0.78, shotPriority: 0.5, shotTendency: 0.5 },
};

export function resolveTraits(cfg: PlayerConfig): PlayerTraits {
  return { ...POSITION_TRAITS[cfg.position], ...cfg.traits };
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
  /** Defense skill (0..1) of the closest defender */
  defenderSkill: number,
  court: CourtSpec
): ShotLook {
  const d = dist(shooter.pos, getHoopPos(court));
  const points: 2 | 3 = isThreePointer(shooter.pos, court) ? 3 : 2;
  const contest = (1 - shooter.openness) * (0.65 + 0.5 * defenderSkill);

  let p: number;
  if (points === 3) {
    const tooDeep = Math.max(0, d - court.threePointRadius - 0.6);
    p = (0.06 + 0.4 * cfg.shooting) * (1 - 0.55 * contest) - tooDeep * 0.12;
  } else if (d < RIM_RANGE) {
    p = (0.44 + 0.38 * resolveTraits(cfg).finishing) * (1 - 0.3 * contest);
  } else {
    p = (0.16 + 0.42 * cfg.shooting) * (1 - 0.4 * contest);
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
  defenseSkill: (id: string) => number
): { risk: number; defenderId: string | null } {
  const lane = sub(to, from);
  const lenSq = Math.max(1e-6, dot(lane, lane));
  let risk = 0;
  let defenderId: string | null = null;
  for (const d of defenders) {
    const gap = pointToSegmentDist(d.pos, from, to);
    const reach = 0.95;
    if (gap >= reach) continue;
    // A defender right on the passer or the receiver can bother a pass, but seldom catches it:
    // passers go around or over them. Mid-lane defenders have time to step in.
    const t = dot(sub(d.pos, from), lane) / lenSq;
    const inLane = t > 0.2 && t < 0.85 ? 1 : 0.12;
    const r = (1 - gap / reach) * inLane * (0.15 + 0.2 * defenseSkill(d.id)) * (1.15 - 0.9 * passing);
    if (r > risk) {
      risk = r;
      defenderId = d.id;
    }
  }
  return { risk: Math.min(0.85, risk), defenderId };
}
