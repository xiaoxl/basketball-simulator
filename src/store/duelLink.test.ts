import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAY_PRESETS } from '../data/playPresets';
import { decodeLink, encodeLink } from '../engine/duelLink';
import { smoothRoute } from '../engine/math';
import { useDuelStore } from './useDuelStore';
import { useSimStore } from './useSimStore';

const duel = () => useDuelStore.getState();
const sim = () => useSimStore.getState();
const code = () => duel().url.split('#m=')[1];

/** Each device has its own storage; switching devices means closing the page. */
let storage: Map<string, string>;
const devices = { a: new Map<string, string>(), b: new Map<string, string>() };
function use(device: keyof typeof devices) {
  if (duel().phase) duel().leave();
  storage = devices[device];
}
const playOut = () => {
  const path: number[] = [];
  for (let i = 0; i < 4000 && sim().world.phase !== 'finished'; i++) {
    sim().stepSim(1 / 60);
    if (i % 20 === 0) path.push(...sim().world.players.flatMap((p) => [p.pos.x, p.pos.y]));
  }
  return path;
};
const expectedReady = () => vi.waitFor(() => expect(duel().expected).not.toBeNull(), 10_000);

beforeEach(() => {
  devices.a.clear();
  devices.b.clear();
  storage = devices.a;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  });
  sim().loadPreset('horns_set');
});
afterEach(() => {
  if (duel().phase) duel().leave();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function sendFirst(preset = 'screen_catch_dribble_pass_rescreen') {
  duel().open();
  duel().startByLink('Ann', 1);
  duel().loadPlay(preset);
  expect(duel().submitOffense()).toBe(true);
  return code();
}

describe('match by link', () => {
  it('goes back and forth to a shared final score', async () => {
    const first = sendFirst();
    expect(duel().phase).toBe('share');

    use('b');
    duel().openLink(first);
    expect(duel()).toMatchObject({ phase: 'invite', played: 0, link: { me: 1 } });
    expect(duel().sides[0].name).toBe('Ann');
    duel().accept('Bo');
    expect(duel().phase).toBe('defense');
    sim().setDefenseOrders({ doubleId: 'o2' });
    duel().submitDefense();
    const seenByB = playOut();
    expect(duel().phase).toBe('result');
    await expectedReady();
    const points = duel().sides[0].score;
    duel().next();
    expect(duel().phase).toBe('offense');
    duel().loadPlay('pin_down_three');
    duel().submitOffense();
    const second = code();

    use('a');
    duel().openLink(second);
    expect(duel()).toMatchObject({ phase: 'invite', played: 1, link: { me: 0 } });
    expect(duel().sides.map((s) => s.name)).toEqual(['Ann', 'Bo']);
    duel().accept('');
    expect(duel().phase).toBe('reviewing');
    expect(sim().defenseOrders.doubleId).toBe('o2');
    const sent = PLAY_PRESETS.find((p) => p.id === 'screen_catch_dribble_pass_rescreen')!;
    expect(sim().steps.map((s) => [s.id, s.name])).toEqual(sent.steps.map((s) => [s.id, s.name]));
    expect(playOut()).toEqual(seenByB); // both watch the same possession
    expect(sim().world.scoreResult?.made ? sim().world.scoreResult?.points : 0).toBe(points);
    expect(duel()).toMatchObject({ phase: 'review' });
    expect(duel().sides[0].score).toBe(points); // not counted again
    duel().next();
    expect(duel().phase).toBe('defense');
    duel().submitDefense();
    playOut();
    await expectedReady();
    duel().next();
    expect(duel().phase).toBe('over');
    const final = duel().sides.map((s) => s.score);
    const third = code();

    use('b');
    duel().openLink(third);
    duel().accept('');
    playOut();
    duel().next();
    expect(duel().phase).toBe('over');
    expect(duel().sides.map((s) => s.score)).toEqual(final);
    duel().leave();
    expect(sim()).toMatchObject({ match: false, activePresetId: 'horns_set' });
  });

  it('picks up where this device left off', async () => {
    duel().open();
    duel().startByLink('Ann', 1);
    duel().loadPlay('zone_buster_23');
    duel().leave(); // the page closes while drawing
    duel().open();
    duel().resumeLast();
    expect(duel().phase).toBe('offense');
    expect(sim().activePresetId).toBe('zone_buster_23');
    duel().submitOffense();
    const link = code();

    // The sender only gets back to the share page, not to their opponent's turn
    duel().leave();
    duel().openLink(link);
    expect(duel().phase).toBe('share');
    expect(code()).toBe(link);

    // A defense that was played stands: opening the link again shows the same possession
    use('b');
    duel().openLink(link);
    duel().accept('Bo');
    duel().submitDefense();
    const path = playOut();
    const score = duel().sides[0].score;
    duel().leave();
    duel().openLink(link);
    expect(duel().phase).toBe('playing');
    expect(playOut()).toEqual(path);
    expect(duel().sides[0].score).toBe(score);
  });

  it('keeps links short enough to send', () => {
    for (const preset of PLAY_PRESETS) {
      expect(sendFirst(preset.id).length).toBeLessThan(900);
      duel().leave();
    }
    // A long hand-drawn curve loses its spare points
    duel().open();
    duel().startByLink('Ann', 1);
    const curve = Array.from({ length: 200 }, (_, i) => ({ x: -5 + i / 20, y: 5 + 2 * Math.sin(i / 25) }));
    for (const id of ['o1', 'o2', 'o3', 'o4', 'o5']) {
      sim().setStepPlayerRoute(id, smoothRoute(curve), false);
    }
    const drawn = sim().steps[0].actions.o1.route.at(-1)!;
    duel().submitOffense();
    expect(code().length).toBeLessThan(1200);
    const route = decodeLink(code())!.attack!.steps[0].actions[0][1];
    expect(route.slice(-2)).toEqual([Math.round(100 * drawn.x), Math.round(100 * drawn.y)]);
  });

  it('refuses damaged or tampered links', () => {
    const good = sendFirst();
    const link = decodeLink(good)!;
    expect(decodeLink(good.slice(0, -20))).toBeNull();
    expect(decodeLink('')).toBeNull();
    expect(decodeLink('hello')).toBeNull();
    const broken = [
      { ...link, played: 1 },
      { ...link, attack: null },
      { ...link, rounds: 999 },
      { ...link, seed: Infinity },
      { ...link, attack: { ...link.attack!, ball: 9 } },
      { ...link, attack: { ...link.attack!, steps: [] } },
    ];
    for (const bad of broken) expect(decodeLink(encodeLink(bad))).toBeNull();
    duel().leave();
    duel().openLink('hello');
    expect(duel()).toMatchObject({ phase: null, badLink: true });
    duel().dismissBadLink();
  });

  it.each(PLAY_PRESETS.map((p) => p.id))('plays %s alike in browsers whose math differs', (preset) => {
    const link = sendFirst(preset);
    use('b');
    duel().openLink(link);
    duel().accept('Bo');
    duel().submitDefense();
    const path = playOut();
    const { sin, cos, atan2, hypot } = Math;
    const off = (n: number) => n * (1 + 3e-16);
    vi.spyOn(Math, 'sin').mockImplementation((x) => off(sin(x)));
    vi.spyOn(Math, 'cos').mockImplementation((x) => off(cos(x)));
    vi.spyOn(Math, 'atan2').mockImplementation((y, x) => off(atan2(y, x)));
    vi.spyOn(Math, 'hypot').mockImplementation((...v) => off(hypot(...v)));
    duel().replay();
    expect(playOut()).toEqual(path);
  });
});
