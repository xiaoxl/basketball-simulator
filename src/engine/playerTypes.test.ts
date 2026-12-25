import { describe, expect, it } from 'vitest';
import { archetypePatch } from '../data/archetypes';
import { ArchetypeId, PlayPreset } from '../types/basketball';
import { dist } from './math';
import { balancedSandbox as sandbox, run } from './testUtils';

describe('player types', () => {
  const RUNS = 200;
  const HOOP = { x: 0, y: 1.575 };
  const as = (play: PlayPreset, id: string, type: ArchetypeId): PlayPreset => ({
    ...play,
    players: play.players.map((p) => (p.id === id ? { ...p, ...archetypePatch(p, type) } : p)),
  });

  function sample(play: PlayPreset, id: string) {
    const r = { shots: 0, threes: 0, mids: 0, rims: 0, steals: 0, teamRims: 0 };
    for (let seed = 1; seed <= RUNS; seed++) {
      const { world } = run(play, { seed });
      if (world.turnover?.kind === 'steal' && world.ball.holderId === id) r.steals++;
      if (!world.scoreResult) continue;
      const atRim = dist(world.ball.fromPos, HOOP) < 2.25;
      if (atRim) r.teamRims++;
      if (world.ball.fromPlayerId !== id) continue;
      r.shots++;
      if (world.scoreResult.points === 3) r.threes++;
      else if (atRim) r.rims++;
      else r.mids++;
    }
    return r;
  }

  // Several tests look at the same star, so play those possessions once
  const samples = new Map<ArchetypeId, ReturnType<typeof sample>>();
  const star = (type: ArchetypeId) => {
    if (!samples.has(type)) samples.set(type, sample(as(sandbox, 'o2', type), 'o2'));
    return samples.get(type)!;
  };
  const balanced = sample(sandbox, 'o2');

  it('a sharpshooter lives behind the arc', () => {
    const s = star('sharpshooter');
    expect(s.threes / s.shots).toBeGreaterThan(0.7);
    expect(s.threes).toBeGreaterThan(balanced.threes * 1.5);
  });

  it('a slasher gets to the rim', () => {
    const s = star('slasher');
    expect(s.rims / s.shots).toBeGreaterThan(0.8);
    expect(s.rims).toBeGreaterThan(balanced.rims * 1.5);
  });

  it('a mid-range scorer takes the shots others pass up', () => {
    const s = star('mid_scorer');
    expect(s.mids).toBeGreaterThan(Math.max(20, balanced.mids * 3));
  });

  it('a playmaker shoots less than they would otherwise', () => {
    expect(star('playmaker').shots).toBeLessThan(balanced.shots * 0.75);
  });

  it('a ball hawk steals more', () => {
    const plain = sample(sandbox, 'd1').steals;
    expect(sample(as(sandbox, 'd1', 'ball_hawk'), 'd1').steals).toBeGreaterThan(plain * 1.8);
  });

  it('a rim protector keeps the offense away from the rim', () => {
    const plain = sample(sandbox, 'd5').teamRims;
    expect(sample(as(sandbox, 'd5', 'rim_protector'), 'd5').teamRims).toBeLessThan(plain * 0.8);
  });

  it('a lockdown defender takes shots away from a star', () => {
    for (const type of ['sharpshooter', 'slasher'] as const) {
      const guarded = as(as(sandbox, 'o2', type), 'd2', 'lockdown');
      expect(sample(guarded, 'o2').shots).toBeLessThan(star(type).shots * 0.8);
    }
  });

  it('no single star takes every shot', () => {
    for (const type of ['sharpshooter', 'slasher', 'mid_scorer', 'finisher'] as const) {
      expect(star(type).shots / RUNS).toBeLessThan(0.85);
    }
  });
});
