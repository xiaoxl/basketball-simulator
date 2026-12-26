import { describe, expect, it } from 'vitest';
import { PLAY_PRESETS } from '../data/playPresets';
import { DefenseScheme, PlayPreset, PlayStep } from '../types/basketball';
import { dist } from './math';
import {
  assignShooter,
  findShotStep,
  getStepStartSnapshot,
  resolvePassChain,
  SHOT_CLOCK,
} from './simulation';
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
        const n = events.filter((e) => e.key === 'switch').length;
        const screens = events.filter((e) => e.key === 'screen').length;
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
    expect(events.some((e) => e.key === 'pass_skipped')).toBe(true);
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

describe('scripted shots', () => {
  const isOffense = (id: string) => id.startsWith('o');

  it('catches and shoots', () => {
    const { world, events } = run(
      withActions({ o1: { route: [], passToId: 'o2' }, o2: { route: [], shoot: true } })
    );
    expect(events.map((e) => e.key)).toEqual(
      expect.arrayContaining(['pass', 'shot', world.scoreResult?.made ? 'made' : 'missed'])
    );
    expect(events.some((e) => e.key === 'freestyle')).toBe(false);
    expect(world.scoreResult).toMatchObject({ shooter: 'SG', points: 3 });
  });

  it('finishes the route before shooting, and works after a pass in an earlier step', () => {
    const spot = { x: 2, y: 5.5 };
    const { world } = run(
      withActions(
        { o1: { route: [], passToId: 'o2' } },
        { o2: { route: [{ x: 5.5, y: 6.4 }, spot], shoot: true } }
      )
    );
    expect(world.scoreResult).toMatchObject({ shooter: 'SG', points: 2 });
    expect(dist(world.ball.fromPos, spot)).toBeLessThan(0.8);
  });

  it('ends the play before later steps', () => {
    const play = withActions({ o1: { route: [], shoot: true } }, { o1: { route: [], passToId: 'o2' } });
    const { world } = run(play);
    expect(world.currentStepIndex).toBe(0);
    expect(world.scoreResult?.shooter).toBe('PG');
    expect(findShotStep(play.steps, 'o1', isOffense)).toBe(0);
  });

  it('skips a shot from a player without the ball', () => {
    const play = withActions({ o3: { route: [], shoot: true } });
    const { world, events } = run(play);
    expect(events.some((e) => e.key === 'shot_skipped' && e.who === 'SF')).toBe(true);
    expect(world.phase).toBe('finished');
    expect(findShotStep(play.steps, 'o1', isOffense)).toBe(-1);
  });

  it('assigning a shooter gets them the ball', () => {
    const none = assignShooter('o1', {}, 'o2', isOffense);
    expect(none.o1.passToId).toBe('o2');
    expect(none.o2.shoot).toBe(true);
    // One shot per step: picking someone else sends them the pass instead
    const moved = assignShooter('o1', none, 'o3', isOffense);
    expect(moved.o1.passToId).toBe('o3');
    expect(moved.o2.shoot).toBeUndefined();
    expect(moved.o3.shoot).toBe(true);
    // A drawn pass is kept, and its receiver passes on to the shooter
    const swing = assignShooter('o1', { o1: { route: [], passToId: 'o2' } }, 'o3', isOffense);
    expect(resolvePassChain('o1', swing, isOffense)).toEqual({ passers: ['o1', 'o2'], finalHolderId: 'o3' });
    // Someone already holding the ball keeps it instead of passing
    expect(assignShooter('o1', none, 'o1', isOffense).o1).toMatchObject({ shoot: true, passToId: undefined });
    // After a give-and-go the last pass goes to the shooter instead
    const giveAndGo = { o1: { route: [], passToId: 'o5' }, o5: { route: [], passToId: 'o1' } };
    const loop = assignShooter('o1', giveAndGo, 'o2', isOffense);
    expect(resolvePassChain('o1', loop, isOffense)).toEqual({ passers: ['o1', 'o5'], finalHolderId: 'o2' });
  });

  it('rewards a well-timed off-ball screen', () => {
    const play = preset('pin_down_three');
    const lookWith = (screen: PlayStep['actions'][string], delay: number) => {
      const [setup, shot] = play.steps;
      const actions = { ...shot.actions, o5: screen, o2: { ...shot.actions.o2, delay } };
      const { events } = run({ ...play, steps: [setup, { ...shot, actions }] }, { coverage: 'drop' });
      return events.find((e) => e.key === 'shot')!.percent!;
    };
    const { o5: screen, o2 } = play.steps[1].actions;
    const onTime = lookWith(screen, o2.delay!);
    expect(onTime).toBeGreaterThan(lookWith({ route: [] }, o2.delay!) + 4); // no screen
    expect(onTime).toBeGreaterThan(lookWith(screen, 0.8) + 2); // runs after the screen is gone
  });
});

describe('defensive choices in scripted steps', () => {
  const SEEDS = 60;
  const stats = (play: PlayPreset, o: Parameters<typeof run>[1]) => {
    let points = 0;
    let steals = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { world } = run(play, { ...o, seed, match: true });
      if (world.scoreResult?.made) points += world.scoreResult.points;
      if (world.turnover?.kind === 'steal') steals++;
    }
    return { points, steals };
  };
  const look = (o: Parameters<typeof run>[1]) =>
    run(preset('pin_down_three'), o).events.find((e) => e.key === 'shot')!.percent!;

  it('a defender in the way stops a route, unless the runner is much stronger', () => {
    const run4 = (attacker: number, defender: number) => {
      const play = withActions({ o4: { route: [{ x: -4.2, y: 2.5 }, { x: -7, y: 2.5 }] } });
      play.players = play.players.map((p) => {
        if (p.id === 'o4') return { ...p, weight: attacker };
        return p.id === 'd4' ? { ...p, startPos: { x: -5.4, y: 2.5 }, speed: 0, weight: defender } : p;
      });
      let farthest = 0;
      const { world, events } = run(play, {
        mode: 'teaching_script',
        onFrame: (w) => (farthest = Math.min(farthest, w.players.find((p) => p.id === 'o4')!.pos.x)),
      });
      expect(world.time).toBeLessThan(8); // the play goes on either way
      return { farthest, blocked: events.some((e) => e.key === 'route_blocked' && e.who === 'PF') };
    };
    const even = run4(108, 108);
    expect(even.blocked).toBe(true);
    expect(even.farthest).toBeGreaterThan(-5.5);
    expect(run4(140, 85).farthest).toBeLessThan(even.farthest - 0.7);
  });

  it('off-ball screen coverage changes the look', () => {
    const chase = look({ coverage: 'drop' });
    for (const coverage of ['switch', 'hedge', 'fight_over'] as const) {
      expect(look({ coverage })).toBeLessThan(chase - 3);
    }
  });

  it('can steal scripted passes, but only in a match', () => {
    const play = withActions(
      { o1: { route: [], passToId: 'o2' } },
      { o2: { route: [], passToId: 'o3' } },
      { o3: { route: [], passToId: 'o2' } },
      { o2: { route: [], shoot: true } }
    );
    const plain = stats(play, {}).steals;
    expect(plain).toBeGreaterThan(0);
    expect(stats(play, { orders: { denyId: 'o3' } }).steals).toBeGreaterThan(plain);
  });

  it('doubling the star works, until the ball leaves', () => {
    const star = preset('spread_pnr');
    const base = stats(preset('five_out_motion'), {}).points;
    expect(stats(preset('five_out_motion'), { orders: { doubleId: 'o2' } }).points).toBeLessThan(base);
    expect(stats(star, { orders: { leaveId: 'o2' } }).points).toBeGreaterThan(stats(star, {}).points);
  });
});
