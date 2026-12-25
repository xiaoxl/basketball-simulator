import { describe, expect, it } from 'vitest';
import { PlayerTraits, PlayPreset } from '../types/basketball';
import { balancedSandbox as sandbox, run } from './testUtils';

describe('player traits in Read & React', () => {
  const RUNS = 200;
  const tune = (id: string, traits: Partial<PlayerTraits>) => ({
    ...sandbox,
    players: sandbox.players.map((p) => (p.id === id ? { ...p, traits } : p)),
  });
  function sample(play: PlayPreset) {
    const shotsBy: Record<string, number> = {};
    let steals = 0;
    let time = 0;
    for (let seed = 1; seed <= RUNS; seed++) {
      const { world } = run(play, { seed });
      time += world.time;
      if (world.turnover?.kind === 'steal') steals++;
      const shooter = world.scoreResult?.shooter;
      if (shooter) shotsBy[shooter] = (shotsBy[shooter] ?? 0) + 1;
    }
    return { shotsBy, steals, time: time / RUNS };
  }

  it('high shot priority gets a player more shots', () => {
    const low = sample(tune('o2', { shotPriority: 0 })).shotsBy.SG ?? 0;
    const high = sample(tune('o2', { shotPriority: 1 })).shotsBy.SG ?? 0;
    expect(high).toBeGreaterThan(low * 1.5);
  });

  it('high shot tendency makes a player shoot more', () => {
    const low = sample(tune('o1', { shotTendency: 0 })).shotsBy.PG ?? 0;
    const high = sample(tune('o1', { shotTendency: 1 })).shotsBy.PG ?? 0;
    expect(high).toBeGreaterThan(low * 1.5);
  });

  it('a shoot-first team shoots sooner than a pass-first team', () => {
    const team = (shotTendency: number) => ({
      ...sandbox,
      players: sandbox.players.map((p) => ({ ...p, traits: { shotTendency } })),
    });
    expect(sample(team(1)).time).toBeLessThan(sample(team(0)).time - 1);
  });

  it('weak passing and handling lead to more steals', () => {
    const team = (v: number) => ({
      ...sandbox,
      players: sandbox.players.map((p) => ({ ...p, traits: { passing: v, handling: v } })),
    });
    expect(sample(team(0.3)).steals).toBeGreaterThan(sample(team(0.95)).steals);
  });
});
