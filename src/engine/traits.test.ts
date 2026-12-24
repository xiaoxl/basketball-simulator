import { describe, expect, it } from 'vitest';
import { COURT_SPECS } from '../data/courtSpecs';
import { PLAY_PRESETS } from '../data/playPresets';
import { createInitialWorld } from './simulation';
import { evaluatePassRisk, evaluateShot, POSITION_TRAITS, resolveTraits } from './traits';

const court = COURT_SPECS.FIBA;
const { players, steps } = PLAY_PRESETS[0];
const cfg = players[0];
const world = createInitialWorld(players, steps, 'o1', court);
const at = (x: number, y: number, openness: number) => ({
  ...world.players[0],
  pos: { x, y },
  openness,
});

describe('traits', () => {
  it('uses position defaults for anything not set', () => {
    expect(resolveTraits(cfg)).toEqual(POSITION_TRAITS.PG);
    expect(resolveTraits({ ...cfg, traits: { passing: 0.4 } })).toEqual({
      ...POSITION_TRAITS.PG,
      passing: 0.4,
    });
  });

  it('shot odds follow the matching skill and the contest', () => {
    const p = (x: number, y: number, open: number, over = {}, def = 0.7) =>
      evaluateShot(at(x, y, open), { ...cfg, ...over }, def, court).makeProb;
    expect(p(0, 9, 1, { shooting: 0.9 })).toBeGreaterThan(p(0, 9, 1, { shooting: 0.5 }));
    expect(p(0, 2.5, 1, { traits: { finishing: 0.95 } })).toBeGreaterThan(
      p(0, 2.5, 1, { traits: { finishing: 0.4 } })
    );
    expect(p(0, 9, 1)).toBeGreaterThan(p(0, 9, 0));
    expect(p(0, 9, 0, {}, 0.3)).toBeGreaterThan(p(0, 9, 0, {}, 0.95));
  });

  it('a defender in the lane makes a pass risky, less so for a good passer', () => {
    const risk = (x: number, passing: number) =>
      evaluatePassRisk({ x: 0, y: 5 }, { x: 0, y: 11 }, passing, [at(x, 8, 0)], () => 0.8).risk;
    expect(risk(3, 0.5)).toBe(0);
    expect(risk(0.1, 0.4)).toBeGreaterThan(risk(0.1, 0.95));
  });
});
