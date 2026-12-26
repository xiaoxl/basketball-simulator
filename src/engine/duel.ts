import {
  CourtSpec,
  DefenseOrders,
  DefenseScheme,
  PlayerConfig,
  PlayStep,
  ScreenDefense,
  Vec2,
} from '../types/basketball';
import { getHoopPos, isThreePointer } from '../data/courtSpecs';
import { add, normalize, scale, seededRandom, sub } from './math';
import { createInitialWorld, stepWorld } from './simulation';

export interface Matchup {
  players: PlayerConfig[];
  steps: PlayStep[];
  ballHolderId: string;
  court: CourtSpec;
  defenseScheme: DefenseScheme;
  screenDefense: ScreenDefense;
  defenseOrders: DefenseOrders;
}

export const DT = 1 / 60;

/** Points scored on one possession under match rules. */
export function playPossession(m: Matchup, seed: number): number {
  const world = createInitialWorld(m.players, m.steps, m.ballHolderId, m.court, 0, seededRandom(seed));
  while (world.phase !== 'finished' && world.time < 60) {
    stepWorld(
      world, m.players, m.steps, m.court, m.defenseScheme, m.screenDefense,
      'script_then_react', DT, m.defenseOrders, true
    );
  }
  return world.scoreResult?.made ? world.scoreResult.points : 0;
}

/** Average points over many possessions, in small slices so the page stays responsive. */
export async function expectedPoints(m: Matchup, runs: number): Promise<number> {
  let points = 0;
  for (let i = 0; i < runs; i++) {
    points += playPossession(m, 1000 + i);
    if (i % 4 === 3) await new Promise((resolve) => setTimeout(resolve));
  }
  return points / runs;
}

/** Puts every defender between their player and the hoop. */
export function placeDefenders(players: PlayerConfig[], court: CourtSpec): PlayerConfig[] {
  const hoop = getHoopPos(court);
  return players.map((p) => {
    const mark = players.find((o) => o.id === p.defendTargetId);
    if (p.team !== 'defense' || !mark) return p;
    const startPos: Vec2 = add(mark.startPos, scale(normalize(sub(hoop, mark.startPos)), 1.4));
    return { ...p, startPos };
  });
}

/** The ball starts behind the arc, so nobody can open with a layup. */
export function ballStartsOutside(
  m: Pick<Matchup, 'players' | 'ballHolderId' | 'court'>
): boolean {
  const holder = m.players.find((p) => p.id === m.ballHolderId);
  return !!holder && isThreePointer(holder.startPos, m.court);
}
