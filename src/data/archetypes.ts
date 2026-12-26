import {
  ArchetypeId,
  OffenseTask,
  PlayerConfig,
  PlayerTraits,
  TeamSide,
} from '../types/basketball';

/**
 * Player types. Each one replaces the traits it is known for; the rest stay typical for the
 * position. Sliders the user moves sit on top (see `resolveTraits`).
 */
export const ARCHETYPES: Record<ArchetypeId, { team: TeamSide; traits: Partial<PlayerTraits> }> = {
  sharpshooter: {
    team: 'offense',
    traits: { three: 0.96, mid: 0.82, finishing: 0.6, shotPriority: 0.75, shotTendency: 0.8, driveTendency: 0.1 },
  },
  slasher: {
    team: 'offense',
    traits: { strength: 0.75, three: 0.6, mid: 0.7, finishing: 0.94, handling: 0.88, shotPriority: 0.65, shotTendency: 0.55, driveTendency: 0.95 },
  },
  playmaker: {
    team: 'offense',
    traits: { passing: 0.97, handling: 0.92, shotPriority: 0.35, shotTendency: 0.15, driveTendency: 0.5 },
  },
  mid_scorer: {
    team: 'offense',
    traits: { three: 0.7, mid: 0.96, handling: 0.84, shotPriority: 0.8, shotTendency: 0.8, driveTendency: 0.6 },
  },
  finisher: {
    team: 'offense',
    traits: { strength: 0.95, three: 0.45, mid: 0.6, finishing: 0.97, shotPriority: 0.7, shotTendency: 0.7, driveTendency: 0.7 },
  },
  lockdown: {
    team: 'defense',
    traits: { strength: 0.8, defense: 0.96, pressure: 0.75, help: 0.25, gamble: 0.4 },
  },
  ball_hawk: {
    team: 'defense',
    traits: { defense: 0.7, pressure: 0.65, help: 0.5, gamble: 1 },
  },
  rim_protector: {
    team: 'defense',
    traits: { strength: 0.95, defense: 0.88, pressure: 0.15, help: 1, gamble: 0.1 },
  },
};

/** The off-ball role that suits a type. Screeners keep screening, in their own way. */
function taskFor(archetype: ArchetypeId | undefined, current: OffenseTask): OffenseTask {
  const screens = current === 'screener_roll' || current === 'screener_pop';
  switch (archetype) {
    case 'sharpshooter':
      return screens ? 'screener_pop' : 'spot_up';
    case 'playmaker':
      return 'ball_handler';
    case 'slasher':
    case 'mid_scorer':
      return 'freestyle';
    case 'finisher':
      return screens ? 'screener_roll' : 'post_up';
    default:
      return current;
  }
}

/** The changes that turn a player into a type (or back to a plain player), dropping old tweaks. */
export function archetypePatch(
  player: PlayerConfig,
  archetype: ArchetypeId | undefined
): Partial<PlayerConfig> {
  return { archetype, traits: undefined, offenseTask: taskFor(archetype, player.offenseTask) };
}
