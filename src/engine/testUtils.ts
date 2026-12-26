import { COURT_SPECS } from '../data/courtSpecs';
import { PLAY_PRESETS } from '../data/playPresets';
import {
  DefenseOrders,
  DefenseScheme,
  PlayPreset,
  ScreenDefense,
  SimEvent,
  SimMode,
  SimWorld,
} from '../types/basketball';
import { seededRandom } from './math';
import { createInitialWorld, stepWorld } from './simulation';

export const court = COURT_SPECS.FIBA;
export const preset = (id: string) => PLAY_PRESETS.find((p) => p.id === id)!;
export const sandbox = preset('blank_sandbox');
/** The sandbox with no player types, so a test can change one thing at a time. */
export const balancedSandbox: PlayPreset = {
  ...sandbox,
  players: sandbox.players.map((p) => ({ ...p, archetype: undefined })),
};

interface Options {
  seed?: number;
  scheme?: DefenseScheme;
  coverage?: ScreenDefense;
  mode?: SimMode;
  maxTime?: number;
  orders?: DefenseOrders;
  match?: boolean;
  onFrame?: (w: SimWorld) => void;
}

/** Plays one possession to the end (or `maxTime`) with a fixed seed. */
export function run(play: PlayPreset, o: Options = {}): { world: SimWorld; events: SimEvent[] } {
  const world = createInitialWorld(
    play.players, play.steps, play.ballHolderId, court, 0, seededRandom(o.seed ?? 1)
  );
  const seen = new Set<SimEvent>();
  while (world.phase !== 'finished' && world.time < (o.maxTime ?? 60)) {
    stepWorld(
      world, play.players, play.steps, court,
      o.scheme ?? play.defenseScheme, o.coverage ?? play.screenDefense,
      o.mode ?? 'script_then_react', 1 / 60,
      o.orders, o.match
    );
    world.events.forEach((e) => seen.add(e));
    o.onFrame?.(world);
  }
  return { world, events: [...seen] };
}
