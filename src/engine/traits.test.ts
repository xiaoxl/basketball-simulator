import { describe, expect, it } from 'vitest';
import { COURT_SPECS } from '../data/courtSpecs';
import { archetypePatch, ARCHETYPES } from '../data/archetypes';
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
  it('layers tweaks over the type over position defaults', () => {
    const plain = { ...cfg, archetype: undefined };
    const base = { ...POSITION_TRAITS.PG, three: cfg.shooting, mid: cfg.shooting };
    expect(resolveTraits(plain)).toEqual(base);

    const slasher = { ...plain, archetype: 'slasher' as const };
    expect(resolveTraits(slasher)).toEqual({ ...base, ...ARCHETYPES.slasher.traits });
    expect(resolveTraits({ ...slasher, traits: { three: 0.9 } }).three).toBe(0.9);
    // A file from a newer version may name a type this one does not know
    expect(resolveTraits({ ...plain, archetype: 'unknown' as never })).toEqual(base);
  });

  it('shot odds follow the matching skill and the contest', () => {
    const p = (x: number, y: number, open: number, over = {}, def = 0.7) =>
      evaluateShot(
        at(x, y, open),
        { ...cfg, ...over },
        [at(x + 1, y, 0)],
        () => ({ defense: def, help: 0.5 }),
        court
      ).makeProb;
    expect(p(0, 9, 1, { shooting: 0.9 })).toBeGreaterThan(p(0, 9, 1, { shooting: 0.5 }));
    expect(p(0, 2.5, 1, { traits: { finishing: 0.95 } })).toBeGreaterThan(
      p(0, 2.5, 1, { traits: { finishing: 0.4 } })
    );
    expect(p(0, 9, 1)).toBeGreaterThan(p(0, 9, 0));
    expect(p(0, 9, 0, {}, 0.3)).toBeGreaterThan(p(0, 9, 0, {}, 0.95));
  });

  it('a defender in the lane makes a pass risky, less so for a good passer', () => {
    const risk = (x: number, passing: number) =>
      evaluatePassRisk({ x: 0, y: 5 }, { x: 0, y: 11 }, passing, [at(x, 8, 0)], () => ({ defense: 0.8, gamble: 0.5 })).risk;
    expect(risk(3, 0.5)).toBe(0);
    expect(risk(0.1, 0.4)).toBeGreaterThan(risk(0.1, 0.95));
  });

  it('three-point and mid-range shooting are separate', () => {
    const p = (y: number, traits: object) =>
      evaluateShot(at(0, y, 1), { ...cfg, archetype: undefined, traits }, [], none, court).makeProb;
    const none = () => ({ defense: 0, help: 0 });
    expect(p(9, { three: 0.95 })).toBeGreaterThan(p(9, { three: 0.6 }));
    expect(p(9, { mid: 0.95 })).toBe(p(9, { mid: 0.6 }));
    expect(p(6, { mid: 0.95 })).toBeGreaterThan(p(6, { mid: 0.6 }));
    expect(p(9, { three: 0.96 })).toBeGreaterThan(0.48); // an elite, wide-open three
  });
});

describe('player types', () => {
  it('replace old tweaks and suggest a fitting role', () => {
    const screener = { ...cfg, offenseTask: 'screener_roll' as const, traits: { three: 0.4 } };
    expect({ ...screener, ...archetypePatch(screener, 'sharpshooter') }).toMatchObject({
      archetype: 'sharpshooter',
      traits: undefined,
      offenseTask: 'screener_pop',
    });
    expect(archetypePatch(screener, undefined).offenseTask).toBe('screener_roll');
  });

  it('are assigned to the right side in every preset', () => {
    for (const p of PLAY_PRESETS.flatMap((play) => play.players)) {
      if (p.archetype) expect(ARCHETYPES[p.archetype].team).toBe(p.team);
    }
  });
});
