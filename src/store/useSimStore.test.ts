import { beforeEach, describe, expect, it } from 'vitest';
import { useSimStore } from './useSimStore';

const store = () => useSimStore.getState();
const passOf = (id: string) => store().steps[0].actions[id]?.passToId;

describe('store', () => {
  beforeEach(() => store().loadPreset('blank_sandbox'));

  it('only links passes between offensive teammates', () => {
    store().setStepPlayerPass('o1', 'd3');
    store().setStepPlayerPass('o1', 'o1');
    store().setStepPlayerPass('d1', 'o2');
    expect(passOf('o1')).toBeUndefined();
    expect(passOf('d1')).toBeUndefined();
    store().setStepPlayerPass('o1', 'o2');
    expect(passOf('o1')).toBe('o2');
    store().setStepPlayerPass('o1', undefined);
    expect(passOf('o1')).toBeUndefined();
  });

  it('sets up a catch-and-shoot in one go', () => {
    const route = [{ x: 5.5, y: 6.4 }, { x: 6.9, y: 2 }];
    store().setStepPlayerShot('o2', true, route);
    expect(passOf('o1')).toBe('o2');
    expect(store().steps[0].actions.o2).toMatchObject({ shoot: true, route });

    store().setStepPlayerPass('o2', 'o3'); // passing replaces shooting
    expect(store().steps[0].actions.o2.shoot).toBeUndefined();

    store().setStepPlayerShot('o2', true);
    store().setStepPlayerShot('o2', false);
    expect(store().steps[0].actions.o2).toMatchObject({ shoot: undefined, route });

    store().setStepPlayerShot('d2', true); // defenders do not shoot
    expect(store().steps[0].actions.d2).toBeUndefined();
  });

  it('keeps player traits through export and import', () => {
    store().updatePlayer('o2', { traits: { shotPriority: 0.9, shotTendency: 0.8 } });
    const json = store().exportPlayJson();
    store().loadPreset('blank_sandbox');
    expect(store().players.find((p) => p.id === 'o2')?.traits).toBeUndefined();
    expect(store().importPlayJson(json)).toBe(true);
    expect(store().players.find((p) => p.id === 'o2')?.traits).toEqual({
      shotPriority: 0.9,
      shotTendency: 0.8,
    });
  });

  it('keeps player types through export and import', () => {
    store().updatePlayer('o3', { archetype: 'slasher', traits: { three: 0.9 } });
    const json = store().exportPlayJson();
    store().updatePlayer('o3', { archetype: undefined, traits: undefined });

    expect(store().importPlayJson(json)).toBe(true);
    expect(store().players.find((p) => p.id === 'o3')).toMatchObject({
      archetype: 'slasher',
      traits: { three: 0.9 },
    });
  });

  it('folds the panel away when playing starts', () => {
    store().openPanel('defense');
    expect(store()).toMatchObject({ panelTab: 'defense', panelOpen: true });
    store().play();
    expect(store()).toMatchObject({ isPlaying: true, panelOpen: false });
    store().pause();
  });
});
