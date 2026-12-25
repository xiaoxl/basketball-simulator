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
