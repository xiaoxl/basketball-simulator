import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDuelStore } from './useDuelStore';
import { useSimStore } from './useSimStore';

const duel = () => useDuelStore.getState();
const sim = () => useSimStore.getState();
const typeOf = (id: string) => sim().players.find((p) => p.id === id)!.archetype;
const playOut = () => {
  for (let i = 0; i < 4000 && sim().world.phase !== 'finished'; i++) sim().stepSim(1 / 60);
};

describe('two-player match', () => {
  beforeEach(() => {
    if (duel().phase) duel().leave();
    sim().loadPreset('horns_set');
    duel().open();
    duel().start(['A', 'B'], 1);
  });

  it('plays through both attacks, keeps score, and gives practice back', async () => {
    const practice = duel().saved!;
    for (let i = 0; i < 2; i++) {
      expect(duel().phase).toBe('handoff_offense');
      duel().reveal();
      duel().loadPlay('pin_down_three');
      expect(duel().submitOffense()).toBe(true);
      expect(duel().phase).toBe('handoff_defense');
      duel().reveal();
      expect(sim().defenseOrders).toEqual({});
      duel().submitDefense();
      playOut();
      expect(duel().phase).toBe('result');
      const made = sim().world.scoreResult?.made ? 3 : 0;
      expect(duel().sides[i].score).toBe(made);

      const { scoreResult, time } = sim().world;
      duel().replay();
      playOut();
      expect(sim().world).toMatchObject({ scoreResult, time }); // a replay is a replay
      expect(duel().sides[i].score).toBe(made); // and does not count twice

      await vi.waitFor(() => expect(duel().expected).not.toBeNull(), 10_000);
      expect(duel().sides[i].expected).toBeGreaterThan(0);
      duel().next();
    }
    expect(duel().phase).toBe('over');
    duel().leave();
    expect(duel().phase).toBeNull();
    expect(sim()).toMatchObject({ match: false, activePresetId: 'horns_set', steps: practice.steps });
    expect(sim().players).toEqual(practice.players);
  });

  it('allows each type once per side', () => {
    duel().reveal();
    expect(typeOf('o2')).toBe('sharpshooter');
    duel().setType('o1', 'sharpshooter');
    expect(typeOf('o1')).toBe('sharpshooter');
    expect(typeOf('o2')).toBe('playmaker');
  });

  it('makes the ball start outside the arc', () => {
    duel().reveal();
    sim().movePlayerInActiveStep('o1', { x: 0, y: 3 });
    expect(duel().submitOffense()).toBe(false);
    expect(duel().phase).toBe('offense');
  });
});
