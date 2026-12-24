import { describe, expect, it } from 'vitest';
import { PLAY_PRESETS } from '../data/playPresets';
import { DefenseScheme, PlayPreset, PlayStep } from '../types/basketball';
import { getStepStartSnapshot, SHOT_CLOCK } from './simulation';
import { court, preset, run, sandbox } from './testUtils';

const withActions = (...actions: PlayStep['actions'][]): PlayPreset => ({
  ...sandbox,
  steps: actions.map((a, i) => ({ id: `s${i}`, name: `S${i + 1}`, note: '', actions: a })),
});

describe('possessions always end', () => {
  const schemes: DefenseScheme[] = ['man_to_man', 'zone_2_3', 'zone_3_2', 'box_and_1'];
  for (const play of PLAY_PRESETS) {
    it.each(schemes)(`${play.id} vs %s`, (scheme) => {
      for (let seed = 1; seed <= 15; seed++) {
        const { world } = run(play, { seed, scheme });
        expect(world.phase).toBe('finished');
        // Presets are short, so the shot clock plus one shot's flight bounds the possession
        expect(world.time).toBeLessThan(SHOT_CLOCK + 1.5);
        expect(Boolean(world.scoreResult) !== Boolean(world.turnover)).toBe(true);
        if (world.scoreResult) {
          expect(['PG', 'SG', 'SF', 'PF', 'C']).toContain(world.scoreResult.shooter);
        }
      }
    });
  }

  it('mostly ends in shots, not turnovers', () => {
    let shots = 0;
    let total = 0;
    for (const play of PLAY_PRESETS) {
      for (let seed = 1; seed <= 25; seed++) {
        total++;
        if (run(play, { seed, scheme: 'man_to_man' }).world.scoreResult) shots++;
      }
    }
    expect(shots / total).toBeGreaterThan(0.75);
  });

  it('replays identically with the same seed', () => {
    const a = run(sandbox, { seed: 7 });
    const b = run(sandbox, { seed: 7 });
    expect(a.world.time).toBe(b.world.time);
    expect(a.events).toEqual(b.events);
  });
});

describe('switch coverage', () => {
  it.each(['screen_catch_dribble_pass_rescreen', 'spread_pnr', 'horns_set'])(
    '%s: switches at most once per screen and keeps every matchup covered',
    (id) => {
      let switches = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const { events } = run(preset(id), {
          seed,
          scheme: 'man_to_man',
          coverage: 'switch',
          onFrame: (w) => {
            const targets = w.players.filter((p) => p.team === 'defense').map((p) => p.defendTargetId);
            expect(new Set(targets).size).toBe(5);
          },
        });
        const n = events.filter((e) => e.text.startsWith('Defense switches')).length;
        const screens = events.filter((e) => / sets (a ball )?screen/.test(e.text)).length;
        expect(n).toBeLessThanOrEqual(screens);
        switches += n;
      }
      expect(switches).toBeGreaterThan(0);
    }
  );
});

describe('scripted passes', () => {
  const teach = { mode: 'teaching_script' as const, maxTime: 10 };
  const holderAfter = (play: PlayPreset) =>
    getStepStartSnapshot(play.players, play.steps, play.ballHolderId, play.steps.length, court)
      .ballHolderId;

  it('skips a pass from a player without the ball', () => {
    const play = withActions({ o2: { route: [], passToId: 'o3' } });
    const { world, events } = run(play, teach);
    expect(world.phase).toBe('finished');
    expect(world.ball.holderId).toBe('o1');
    expect(events.some((e) => e.text.includes('pass skipped'))).toBe(true);
    expect(holderAfter(play)).toBe('o1');
  });

  it('plays a chain of passes inside one step', () => {
    const play = withActions({
      o3: { route: [], passToId: 'o4' },
      o1: { route: [], passToId: 'o2' },
      o2: { route: [], passToId: 'o3' },
    });
    const { world } = run(play, teach);
    expect(world.phase).toBe('finished');
    expect(world.ball.holderId).toBe('o4');
    expect(holderAfter(play)).toBe('o4');
  });

  it('plays a give-and-go', () => {
    const play = withActions({
      o1: { route: [], passToId: 'o2' },
      o2: { route: [], passToId: 'o1' },
    });
    expect(run(play, teach).world.ball.holderId).toBe('o1');
    expect(holderAfter(play)).toBe('o1');
  });

  it.each(['d3', 'o1', 'nobody'])('ignores a pass to %s', (target) => {
    const play = withActions({ o1: { route: [], passToId: target } });
    const { world } = run(play, teach);
    expect(world.phase).toBe('finished');
    expect(world.ball.holderId).toBe('o1');
    expect(holderAfter(play)).toBe('o1');
  });

  it('never intercepts a scripted pass', () => {
    for (const play of PLAY_PRESETS) {
      for (let seed = 1; seed <= 5; seed++) {
        expect(run(play, { ...teach, seed, maxTime: 30 }).world.turnover).toBeNull();
      }
    }
  });
});
