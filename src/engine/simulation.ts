import {
  CourtSpec,
  DefenseOrders,
  DefenseScheme,
  PlayerConfig,
  PlayerRuntime,
  PlayStep,
  ScreenDefense,
  SimMode,
  SimWorld,
  Vec2,
} from '../types/basketball';
import { clampToCourt, getHoopPos, isThreePointer } from '../data/courtSpecs';
import {
  endWithTurnover,
  initiatePass,
  initiateShot,
  moveToward,
  pushEvent,
  steerToward,
  throwContestedPass,
} from './actions';
import { hypot, add, dist, dot, lerpVec, normalize, pointToSegmentDist, scale, sub } from './math';
import { stepReadReactOffense } from './readReact';
import { contactShare, evaluateShot, nearestPlayer, resolveTraits, shootingGravity } from './traits';

const MIN_PLAYER_SEP = 0.72; // meters
export const SHOT_CLOCK = 24; // seconds
/** How much of their speed a defender keeps while a screen is in the way, on and off the ball. */
const SCREEN_SLOWDOWN = {
  onBall: 0.6,
  offBall: { drop: 0.35, fight_over: 0.95, go_under: 0.45, hedge: 0.35 },
};
/** Drops the last digits, where browsers disagree about trigonometry. */
const trim = (n: number) => Math.round(n * 1e6) / 1e6;
/** A runner who makes no headway for this long (seconds) has been cut off. */
const ROUTE_BLOCKED_AFTER = 0.7;
/** Long scripts still leave the offense this much time to improvise. */
const MIN_READ_REACT_CLOCK = 10;

/**
 * Follows the scripted passes of one step from whoever has the ball. Returns everyone who
 * gets to make their pass, in order, and who ends up with the ball. Passes drawn from a
 * player the ball never reaches, or to a non-teammate, are not part of the chain. A player
 * who shoots ends it.
 */
export function resolvePassChain(
  startHolderId: string,
  actions: PlayStep['actions'],
  isOffense: (id: string) => boolean,
  alreadyPassed: (id: string) => boolean = () => false
): { passers: string[]; finalHolderId: string } {
  const passers: string[] = [];
  let holder = startHolderId;
  for (;;) {
    const to = actions[holder]?.passToId;
    if (actions[holder]?.shoot || !to || to === holder || !isOffense(to)) break;
    if (passers.includes(holder) || alreadyPassed(holder)) break;
    passers.push(holder);
    holder = to;
  }
  return { passers, finalHolderId: holder };
}

/**
 * Makes one player the shooter of a step and returns the new actions. There is one shot per
 * step, so any other is dropped. If the ball would end up with someone else, that player
 * passes it to the shooter, which turns this into a catch-and-shoot.
 */
export function assignShooter(
  startHolderId: string,
  actions: PlayStep['actions'],
  shooterId: string,
  isOffense: (id: string) => boolean
): PlayStep['actions'] {
  const before = resolvePassChain(startHolderId, actions, isOffense);
  const replacesShooter = Boolean(actions[before.finalHolderId]?.shoot);
  const next: PlayStep['actions'] = {};
  for (const [id, action] of Object.entries(actions)) {
    next[id] = action.shoot ? { ...action, shoot: undefined } : action;
  }
  next[shooterId] = { ...(next[shooterId] ?? { route: [] }), passToId: undefined, shoot: true };

  const { passers, finalHolderId } = resolvePassChain(startHolderId, next, isOffense);
  if (finalHolderId !== shooterId) {
    // The pass that fed the previous shooter now goes to the new one. The same goes for a
    // give-and-go, where the last holder has already used their pass.
    const redirect = passers.length > 0 && (replacesShooter || passers.includes(finalHolderId));
    const from = redirect ? passers[passers.length - 1] : finalHolderId;
    next[from] = { ...(next[from] ?? { route: [] }), passToId: shooterId };
  }
  return next;
}

/** The first step whose shot will really be taken, which ends the play, or -1. */
export function findShotStep(
  steps: PlayStep[],
  initialBallHolderId: string,
  isOffense: (id: string) => boolean
): number {
  let holder = initialBallHolderId;
  return steps.findIndex(({ actions }) => {
    holder = resolvePassChain(holder, actions, isOffense).finalHolderId;
    return Boolean(actions[holder]?.shoot);
  });
}

export interface StepSnapshot {
  positions: Record<string, Vec2>;
  ballHolderId: string;
}

/**
 * Computes the starting court positions and ball holder at the beginning of `stepIndex`
 * by rolling forward the endpoints & passes of steps 0 .. stepIndex-1.
 */
export function getStepStartSnapshot(
  configs: PlayerConfig[],
  steps: PlayStep[],
  initialBallHolderId: string,
  stepIndex: number,
  court: CourtSpec
): StepSnapshot {
  const positions: Record<string, Vec2> = {};
  for (const c of configs) {
    positions[c.id] = clampToCourt(c.startPos, court);
  }
  const isOffense = (id: string) => configs.some((c) => c.id === id && c.team === 'offense');
  let ballHolderId = initialBallHolderId;

  const limit = Math.min(stepIndex, steps.length);
  for (let i = 0; i < limit; i++) {
    const step = steps[i];
    if (!step) continue;

    // Advance positions to the end of each drawn route in step i
    for (const [pid, action] of Object.entries(step.actions)) {
      if (action.route && action.route.length >= 2) {
        positions[pid] = clampToCourt(action.route[action.route.length - 1], court);
      }
    }

    ballHolderId = resolvePassChain(ballHolderId, step.actions, isOffense).finalHolderId;
  }

  return { positions, ballHolderId };
}

export function createInitialWorld(
  configs: PlayerConfig[],
  steps: PlayStep[],
  initialBallHolderId: string,
  court: CourtSpec,
  startStepIndex = 0,
  rng: () => number = Math.random
): SimWorld {
  const hoop = getHoopPos(court);
  const clampedStep = Math.max(0, Math.min(startStepIndex, Math.max(0, steps.length - 1)));
  const snap = getStepStartSnapshot(configs, steps, initialBallHolderId, clampedStep, court);

  const players: PlayerRuntime[] = configs.map((c) => {
    const pos = snap.positions[c.id] ?? clampToCourt(c.startPos, court);
    const toHoop = sub(hoop, pos);
    const facing = Math.atan2(toHoop.y, toHoop.x);
    return {
      id: c.id,
      number: c.number,
      position: c.position,
      team: c.team,
      pos: { ...pos },
      vel: { x: 0, y: 0 },
      facing,
      hasBall: c.id === snap.ballHolderId,
      offenseTask: c.offenseTask,
      defendTargetId: c.defendTargetId,
      routeIndex: 1,
      routeLeft: Infinity,
      stuckFor: 0,
      stepRouteDone: false,
      stepPassSent: false,
      screenHoldLeft: 0,
      inReadReact: false,
      actionLabel: '',
      isScreening: false,
      screenSwitched: false,
      screenCooldown: 0,
      aiMode: 'space',
      holdTime: 0,
      beatenLeft: 0,
      showLeft: 0,
      decisionCooldown: 0.25 + rng() * 0.2,
      aiTarget: null,
      openness: 0.5,
      gatherOpenness: 0.5,
      trail: [{ ...pos }],
    };
  });

  const holder = players.find((p) => p.hasBall) ?? players[0];
  return {
    time: 0,
    phase: 'setup',
    currentStepIndex: clampedStep,
    stepElapsed: 0,
    players,
    ball: {
      pos: holder ? { ...holder.pos } : { x: 0, y: 8 },
      z: 0.9,
      holderId: holder ? holder.id : null,
      inFlight: false,
      flightType: 'none',
      fromPos: holder ? { ...holder.pos } : { x: 0, y: 8 },
      toPos: holder ? { ...holder.pos } : { x: 0, y: 8 },
      progress: 0,
      duration: 0,
    },
    events: [
      {
        time: 0,
        key: 'ready',
        type: 'info',
      },
    ],
    scoreResult: null,
    turnover: null,
    shotClock: SHOT_CLOCK,
    orders: {},
    rng,
  };
}

function remainingRouteDistance(p: PlayerRuntime, route: Vec2[]): number {
  if (route.length < 2 || p.routeIndex >= route.length) return 0;
  let total = dist(p.pos, route[p.routeIndex]);
  for (let i = p.routeIndex; i < route.length - 1; i++) {
    total += dist(route[i], route[i + 1]);
  }
  return total;
}

function getZoneAnchor(
  defIndex: number,
  scheme: DefenseScheme,
  ballPos: Vec2,
  court: CourtSpec
): Vec2 {
  const shiftX = Math.max(-2.1, Math.min(2.1, ballPos.x * 0.32));
  const shiftY = Math.max(-0.8, Math.min(1.1, (ballPos.y - 6.0) * 0.16));

  if (scheme === 'zone_2_3') {
    const base: Vec2[] = [
      { x: -2.2, y: 6.3 },
      { x: 2.2, y: 6.3 },
      { x: -3.8, y: 2.9 },
      { x: 3.8, y: 2.9 },
      { x: 0, y: 2.4 },
    ];
    const b = base[defIndex % 5];
    return clampToCourt({ x: b.x + shiftX, y: b.y + shiftY }, court);
  }

  if (scheme === 'zone_3_2') {
    const base: Vec2[] = [
      { x: 0, y: 7.4 },
      { x: -3.7, y: 5.4 },
      { x: 3.7, y: 5.4 },
      { x: -2.2, y: 2.5 },
      { x: 2.2, y: 2.5 },
    ];
    const b = base[defIndex % 5];
    return clampToCourt({ x: b.x + shiftX * 0.9, y: b.y + shiftY }, court);
  }

  const boxBase: Vec2[] = [
    { x: -2.1, y: 5.8 },
    { x: 2.1, y: 5.8 },
    { x: -2.5, y: 2.6 },
    { x: 2.5, y: 2.6 },
  ];
  const b = boxBase[(defIndex + 3) % 4]; // defender 0 is the chaser, 1-4 form the box
  return clampToCourt({ x: b.x + shiftX * 0.7, y: b.y + shiftY * 0.7 }, court);
}

export function stepWorld(
  world: SimWorld,
  configs: PlayerConfig[],
  steps: PlayStep[],
  court: CourtSpec,
  defenseScheme: DefenseScheme,
  screenDefense: ScreenDefense,
  simMode: SimMode,
  dt: number,
  orders: DefenseOrders = {},
  /** Match rules: scripted passes can be stolen and the shot clock never stops */
  match = false
): void {
  if (world.phase === 'finished') return;
  // Denying and leaving a player only make sense when each defender has their own
  if (defenseScheme !== 'man_to_man') orders = { doubleId: orders.doubleId };
  world.orders = orders;

  if (world.phase === 'setup') {
    world.phase = steps.length > 0 ? 'scripted' : 'read_react';
    if (steps[world.currentStepIndex]) {
      pushEvent(world, { key: 'step', step: world.currentStepIndex + 1 }, 'mode');
    }
  }

  world.time += dt;
  world.stepElapsed += dt;
  world.shotClock = Math.max(0, world.shotClock - dt);

  const cfgMap = new Map(configs.map((c) => [c.id, c]));
  const traitsOf = (id: string) => resolveTraits(cfgMap.get(id)!);
  const playerMap = new Map(world.players.map((p) => [p.id, p]));
  const offense = world.players.filter((p) => p.team === 'offense');
  const defense = world.players.filter((p) => p.team === 'defense');
  const hoop = getHoopPos(court);

  // 1. Update Ball Flight
  if (world.ball.inFlight) {
    world.ball.progress += dt / Math.max(0.05, world.ball.duration);
    const t = Math.min(1, world.ball.progress);

    if (world.ball.flightType === 'pass' && world.ball.targetPlayerId) {
      const target = playerMap.get(world.ball.targetPlayerId);
      if (target) {
        world.ball.toPos = { ...target.pos };
      }
    }

    world.ball.pos = lerpVec(world.ball.fromPos, world.ball.toPos, t);
    const arcPeak = world.ball.flightType === 'shot' ? 3.8 : 1.25;
    world.ball.z = 0.9 + Math.sin(t * Math.PI) * arcPeak;

    if (world.ball.interceptedById && t >= 0.55) {
      const thief = playerMap.get(world.ball.interceptedById);
      if (thief) {
        endWithTurnover(world, 'steal', thief);
        return;
      }
    }

    if (t >= 1) {
      if (world.ball.flightType === 'pass' && world.ball.targetPlayerId) {
        const receiver = playerMap.get(world.ball.targetPlayerId);
        if (receiver) {
          receiver.hasBall = true;
          receiver.holdTime = 0;
          receiver.lastPasserId = world.ball.fromPlayerId;
          if (receiver.id === orders.denyId) {
            // Beat the denial: the defender is on the wrong side
            const denier = defense.find((d) => d.defendTargetId === receiver.id);
            if (denier) denier.beatenLeft = Math.max(denier.beatenLeft, 0.45);
          }
          world.ball.holderId = receiver.id;
          world.ball.inFlight = false;
          world.ball.flightType = 'none';
          world.ball.z = 0.9;
        }
      } else if (world.ball.flightType === 'shot') {
        const shooter = playerMap.get(world.ball.fromPlayerId ?? '');
        const points: 2 | 3 = isThreePointer(world.ball.fromPos, court) ? 3 : 2;
        const made = Boolean(world.ball.shotWillMake);
        world.ball.inFlight = false;
        world.ball.flightType = 'none';
        world.ball.z = made ? 0.3 : 1.1;
        world.phase = 'finished';
        world.scoreResult = {
          made,
          points,
          shooter: shooter ? shooter.position : 'OFF',
        };
        pushEvent(
          world,
          { key: made ? 'made' : 'missed', who: shooter?.position, points },
          made ? 'shot_make' : 'shot_miss'
        );
        return;
      }
    }
  } else if (world.ball.holderId) {
    const holder = playerMap.get(world.ball.holderId);
    if (holder) {
      const offset = {
        x: trim(Math.cos(holder.facing) * 0.36),
        y: trim(Math.sin(holder.facing) * 0.36),
      };
      world.ball.pos = add(holder.pos, offset);
      world.ball.z = 0.55 + Math.abs(Math.sin(world.time * 9)) * 0.45;
    }
  }

  if (
    (match || world.phase === 'read_react') &&
    world.shotClock <= 0 &&
    world.ball.flightType !== 'shot'
  ) {
    endWithTurnover(world, 'shot_clock');
    return;
  }

  // 2. Compute Openness for Offense
  for (const o of offense) {
    let minD = 99;
    for (const d of defense) {
      minD = Math.min(minD, dist(o.pos, d.pos));
    }
    o.openness = Math.max(0, Math.min(1, (minD - 0.85) / 2.1));
  }

  // 3. Offensive Execution: Multi-Step Scripted vs Read & React
  if (world.phase === 'scripted') {
    const activeStep = steps[world.currentStepIndex];

    if (!activeStep) {
      world.phase = simMode === 'script_then_react' ? 'read_react' : 'finished';
    } else {
      let stepCompleted = true;
      const isOffense = (id: string) => playerMap.get(id)?.team === 'offense';
      // Passes that can still happen in this step, given where the ball is now
      const { passers: pendingPassers, finalHolderId } = resolvePassChain(
        world.ball.holderId ?? world.ball.targetPlayerId ?? '',
        activeStep.actions,
        isOffense,
        (id) => playerMap.get(id)?.stepPassSent ?? false
      );

      for (const p of offense) {
        const cfg = cfgMap.get(p.id)!;
        const action = activeStep.actions[p.id];
        const delay = action?.delay ?? 0;
        const speed = cfg.speed * (p.hasBall ? 0.92 : 1.0);

        if (!action) {
          p.isScreening = false;
          p.actionLabel = p.hasBall ? 'Hold' : '';
          const toBall = sub(world.ball.pos, p.pos);
          p.facing = Math.atan2(toBall.y, toBall.x);
          continue;
        }

        // Wait for per-player step delay
        if (world.stepElapsed < delay) {
          stepCompleted = false;
          p.actionLabel = 'Wait';
          continue;
        }

        // Execute drawn route for this step
        const hasRoute = action.route && action.route.length >= 2;
        if (hasRoute && !p.stepRouteDone) {
          stepCompleted = false;
          const wp = action.route[Math.min(p.routeIndex, action.route.length - 1)];
          const rem = moveToward(p, wp, speed, dt, court);
          p.actionLabel = p.hasBall
            ? 'Dribble'
            : action.endsWithScreen
            ? 'To Screen'
            : 'Cut / Run';

          // A defender in the way holds the runner up. They slip past a bend in the route,
          // but if they cannot get to the end the route stops here: a win for the defense.
          if (rem < p.routeLeft - 0.03) {
            p.routeLeft = rem;
            p.stuckFor = 0;
          } else {
            p.stuckFor += dt;
          }
          const lastPoint = p.routeIndex >= action.route.length - 1;
          const blocked = lastPoint && p.stuckFor > ROUTE_BLOCKED_AFTER;
          if (blocked) {
            p.stepRouteDone = true;
            p.actionLabel = 'Blocked';
            const blocker = nearestPlayer(p.pos, defense);
            if (blocker.player && blocker.d < 1) {
              pushEvent(world, { key: 'route_blocked', who: blocker.player.position, to: p.position });
            }
          } else if (rem <= 0.08 || (!lastPoint && p.stuckFor > 0.25)) {
            p.routeLeft = Infinity;
            p.stuckFor = 0;
            p.routeIndex++;
            if (p.routeIndex >= action.route.length) {
              p.stepRouteDone = true;
              if (action.endsWithScreen) {
                p.isScreening = true;
                p.screenSwitched = false;
                p.screenHoldLeft = 0.85;
                p.actionLabel = 'Screen!';
                pushEvent(world, { key: 'screen', who: p.position }, 'screen');
              } else {
                p.actionLabel = 'Set';
              }
            }
          }
        } else if (p.screenHoldLeft > 0) {
          stepCompleted = false;
          p.isScreening = true;
          p.screenHoldLeft -= dt;
          p.actionLabel = 'Screen!';
          if (p.screenHoldLeft <= 0) {
            p.isScreening = false;
          }
        } else {
          p.isScreening = false;
          const toBall = sub(world.ball.pos, p.pos);
          p.facing = Math.atan2(toBall.y, toBall.x);
        }

        // Handle scripted pass (with smart Lead Pass timing!)
        // A pass from someone the ball never reaches is skipped, so the play keeps moving.
        if (action.passToId && pendingPassers.includes(p.id)) {
          stepCompleted = false;
          if (p.hasBall && !world.ball.inFlight) {
            const receiver = playerMap.get(action.passToId);
            if (receiver) {
              const receiverAction = activeStep.actions[receiver.id];
              const receiverCfg = cfgMap.get(receiver.id)!;
              const passFlightEst = Math.max(0.26, dist(p.pos, receiver.pos) / 14.0);

              let readyToPass = false;
              if (hasRoute) {
                // Passer finishes their own dribble/route first, then passes
                readyToPass = p.stepRouteDone;
              } else if (receiverAction?.route && receiverAction.route.length >= 2) {
                // Lead pass: release right before receiver reaches their catch spot
                const remDist = remainingRouteDistance(receiver, receiverAction.route);
                const remTime = remDist / Math.max(2.5, receiverCfg.speed);
                readyToPass = receiver.stepRouteDone || remTime <= passFlightEst + 0.14;
              } else {
                readyToPass = world.stepElapsed >= delay + 0.15;
              }

              if (readyToPass) {
                p.stepPassSent = true;
                p.actionLabel = 'Pass';
                if (match) throwContestedPass(world, p, receiver, defense, traitsOf);
                else initiatePass(world, p, receiver);
              }
            }
          }
        }

        // Handle scripted shot: finish the route, catch, gather, and let it go.
        // Like passes, a shot by someone the ball never reaches is skipped.
        if (action.shoot && p.id === finalHolderId) {
          stepCompleted = false;
          const inPlace = (!hasRoute || p.stepRouteDone) && p.screenHoldLeft <= 0;
          if (p.hasBall && !world.ball.inFlight && inPlace) {
            const toHoop = sub(hoop, p.pos);
            p.facing = Math.atan2(toHoop.y, toHoop.x);
            if (p.holdTime === 0) p.gatherOpenness = p.openness;
            p.holdTime += dt;
            // Shoot-first players catch ready to fire
            if (p.holdTime >= 0.5 - 0.3 * traitsOf(p.id).shotTendency) {
              // A closeout that arrives mid-shot only bothers it partly
              p.openness = (p.gatherOpenness + p.openness) / 2;
              initiateShot(world, p, evaluateShot(p, cfg, defense, traitsOf, court), court);
            }
          }
        }
      }

      // Wait until any in-flight pass completes before advancing to the next step
      if (world.ball.inFlight) {
        stepCompleted = false;
      }

      // Advance to next step or transition into Read & React
      if (stepCompleted && world.stepElapsed >= 0.25) {
        for (const o of offense) {
          const action = activeStep.actions[o.id];
          if (action?.shoot) {
            pushEvent(world, { key: 'shot_skipped', who: o.position });
          } else if (action?.passToId && !o.stepPassSent) {
            pushEvent(world, { key: 'pass_skipped', who: o.position });
          }
        }
        const nextIdx = world.currentStepIndex + 1;
        if (nextIdx < steps.length) {
          world.currentStepIndex = nextIdx;
          world.stepElapsed = 0;
          for (const o of offense) {
            o.routeIndex = 1;
            o.routeLeft = Infinity;
            o.stuckFor = 0;
            o.stepRouteDone = false;
            o.stepPassSent = false;
            o.screenHoldLeft = 0;
            o.isScreening = false;
          }
          pushEvent(world, { key: 'step', step: nextIdx + 1 }, 'mode');
        } else {
          if (simMode === 'script_then_react') {
            world.phase = 'read_react';
            if (!match) world.shotClock = Math.max(world.shotClock, MIN_READ_REACT_CLOCK);
            for (const o of offense) {
              o.inReadReact = true;
              o.isScreening = false;
              o.aiTarget = null;
              o.decisionCooldown = 0.2;
            }
            pushEvent(world, { key: 'freestyle' }, 'mode');
          } else {
            world.phase = 'finished';
            pushEvent(world, { key: 'walkthrough_done' }, 'mode');
          }
        }
      }
    }
  } else if (world.phase === 'read_react') {
    stepReadReactOffense(world, cfgMap, offense, defense, court, dt);
    // A strip on the drive ends the possession (assertion: phase was narrowed above)
    if ((world.phase as SimWorld['phase']) === 'finished') return;
  }

  // 4. Update Defensive Players (active during both Scripted Steps and Read & React)
  const ballHolder = world.ball.holderId ? playerMap.get(world.ball.holderId) : null;
  const activeScreeners = offense.filter((o) => o.isScreening);

  const freestyle = world.phase === 'read_react';

  // One zone defender closes out on the ball; the rest keep the zone's shape
  const zoneTargets = defense.map((_, idx) =>
    getZoneAnchor(idx, defenseScheme, world.ball.pos, court)
  );
  let zoneCloser = -1;
  if (ballHolder) {
    let best = 3.4;
    zoneTargets.forEach((anchor, idx) => {
      if (defenseScheme === 'box_and_1' && idx === 0) return;
      const eager = traitsOf(defense[idx].id).help - 0.5;
      const d = dist(anchor, ballHolder.pos) - eager;
      if (d < best) {
        best = d;
        zoneCloser = idx;
      }
    });
  }

  // On a drive one off-ball defender leaves to help, so kick-outs stay open: usually the
  // closest, but willing helpers go from farther and nobody likes to leave a great shooter
  let helperId: string | null = null;
  if (ballHolder && dist(ballHolder.pos, hoop) < 5.5) {
    const ballDist = dist(ballHolder.pos, hoop);
    const helpSpot = lerpVec(ballHolder.pos, hoop, 0.45);
    let best = 4.5;
    for (const d of defense) {
      if (d.defendTargetId === ballHolder.id) continue;
      if (ballDist > 4.2 + (traitsOf(d.id).help - 0.5) * 2.6) continue;
      const mark = d.defendTargetId ? cfgMap.get(d.defendTargetId) : undefined;
      const reluctance =
        (0.5 - traitsOf(d.id).help) * 4 +
        (mark ? shootingGravity(resolveTraits(mark).three) : 0) -
        (d.defendTargetId === orders.leaveId ? 3 : 0);
      const gap = dist(d.pos, helpSpot) + reluctance;
      if (gap < best) {
        best = gap;
        helperId = d.id;
      }
    }
  }

  // The second defender on a double team: the nearest one who is not already on the ball
  let trapperId: string | null = null;
  if (ballHolder && ballHolder.id === orders.doubleId) {
    let best = 99;
    defense.forEach((d, idx) => {
      if (d.defendTargetId === ballHolder.id || idx === zoneCloser) return;
      const gap = dist(d.pos, ballHolder.pos);
      if (gap < best) {
        best = gap;
        trapperId = d.id;
      }
    });
  }

  // Who each off-ball screen is freeing, so the screener's defender can react
  const isBlocked = (d: PlayerRuntime, screener: PlayerRuntime, mark: PlayerRuntime) =>
    screener.id !== mark.id && pointToSegmentDist(screener.pos, d.pos, mark.pos) < 1.15;
  const freedBy = new Map<string, PlayerRuntime>();
  if (defenseScheme === 'man_to_man') {
    for (const d of defense) {
      const mark = d.defendTargetId ? playerMap.get(d.defendTargetId) : undefined;
      if (!mark || mark.hasBall) continue;
      const screener = activeScreeners.find((o) => isBlocked(d, o, mark));
      if (screener) freedBy.set(screener.id, mark);
    }
  }

  defense.forEach((d, idx) => {
    const cfg = cfgMap.get(d.id)!;
    const { defense: skill, pressure, help, gamble } = resolveTraits(cfg);
    d.beatenLeft = Math.max(0, d.beatenLeft - dt);
    let speed = cfg.speed;
    if (freestyle) {
      speed *= 0.88 + 0.14 * skill;
    }
    if (d.beatenLeft > 0) speed *= 0.4;
    // Scripted steps keep simple tracking; freestyle adds momentum and reaction
    const move = (target: Vec2, maxSpeed: number) =>
      freestyle
        ? steerToward(d, target, maxSpeed, 7 + 5 * skill, dt, court)
        : moveToward(d, target, maxSpeed, dt, court);

    if (ballHolder && d.id === trapperId) {
      // Trap from the side away from the hoop's defender
      const toHoop = normalize(sub(hoop, ballHolder.pos));
      const side = { x: -toHoop.y, y: toHoop.x };
      const near = dot(sub(d.pos, ballHolder.pos), side) >= 0 ? 1 : -1;
      const spot = add(ballHolder.pos, add(scale(side, near * 0.9), scale(toHoop, 0.3)));
      move(clampToCourt(spot, court), speed);
      d.actionLabel = 'Double';
      const toBall = sub(ballHolder.pos, d.pos);
      d.facing = Math.atan2(toBall.y, toBall.x);
      return;
    }

    const isZoneDefender =
      defenseScheme === 'zone_2_3' ||
      defenseScheme === 'zone_3_2' ||
      (defenseScheme === 'box_and_1' && idx > 0);

    if (isZoneDefender) {
      let target = zoneTargets[idx];
      // Zones stretch toward a great shooter in their area instead of leaving them alone
      for (const o of offense) {
        const pull = 0.55 * shootingGravity(traitsOf(o.id).three);
        if (pull > 0 && dist(o.pos, target) < 4.5) target = lerpVec(target, o.pos, pull);
      }
      if (ballHolder && idx === zoneCloser) {
        const toHoop = normalize(sub(hoop, ballHolder.pos));
        target = clampToCourt(add(ballHolder.pos, scale(toHoop, 1.5 - 0.9 * pressure)), court);
        d.actionLabel = 'Close Out';
      } else {
        d.actionLabel = 'Zone';
      }
      move(target, speed * 0.92);
      const toBall = sub(world.ball.pos, d.pos);
      d.facing = Math.atan2(toBall.y, toBall.x);
      return;
    }

    let matchup = d.defendTargetId ? playerMap.get(d.defendTargetId) : offense[idx % offense.length];
    if (!matchup) matchup = offense[0];

    const isGuardingBall = matchup.hasBall;
    const toHoop = normalize(sub(hoop, matchup.pos));

    let targetPos: Vec2;
    const screenerBlocking = activeScreeners.find((s) => isBlocked(d, s, matchup!));
    const manToMan = defenseScheme === 'man_to_man';
    const freed = freedBy.get(matchup.id);
    if (freed && screenDefense === 'hedge') {
      d.showId = freed.id;
      d.showLeft = 0.6;
    }
    d.showLeft = Math.max(0, d.showLeft - dt);
    const showing = d.showLeft > 0 && d.showId ? playerMap.get(d.showId) : undefined;

    // Caught on the screen, unless the coverage avoids it
    if (screenerBlocking && screenDefense !== 'switch') {
      speed *= isGuardingBall ? SCREEN_SLOWDOWN.onBall : SCREEN_SLOWDOWN.offBall[screenDefense];
    }

    if (screenerBlocking && (isGuardingBall || (manToMan && screenDefense === 'switch'))) {
      const screenerDef =
        manToMan
          ? defense.find((other) => other.defendTargetId === screenerBlocking.id)
          : undefined;
      // Switch once per screen. Without this the pair would swap back and forth every frame.
      if (screenDefense === 'switch' && screenerDef && !screenerBlocking.screenSwitched) {
        screenerBlocking.screenSwitched = true;
        const oldTarget = d.defendTargetId;
        d.defendTargetId = screenerDef.defendTargetId;
        screenerDef.defendTargetId = oldTarget;
        d.actionLabel = 'Switch!';
        screenerDef.actionLabel = 'Switch!';
        pushEvent(world, { key: 'switch', who: d.position, to: screenerDef.position }, 'screen');
        targetPos = add(screenerBlocking.pos, scale(toHoop, 1.1));
      } else if (screenDefense === 'go_under') {
        d.actionLabel = 'Go Under';
        targetPos = add(matchup.pos, scale(toHoop, 2.2));
      } else if (screenDefense === 'fight_over') {
        d.actionLabel = 'Fight Over';
        targetPos = add(matchup.pos, scale(toHoop, 0.95));
      } else {
        d.actionLabel = 'Chase';
        targetPos = add(matchup.pos, scale(toHoop, 1.15));
      }
    } else if (
      activeScreeners.some((s) => s.id === matchup!.id) &&
      ballHolder &&
      dist(matchup.pos, ballHolder.pos) < 3.2
    ) {
      if (screenDefense === 'drop') {
        d.actionLabel = 'Drop';
        targetPos = clampToCourt(
          { x: ballHolder.pos.x * 0.45, y: Math.min(4.6, hoop.y + 3.0) },
          court
        );
      } else if (screenDefense === 'hedge') {
        d.actionLabel = 'Hedge';
        targetPos = add(ballHolder.pos, scale(normalize(sub(hoop, ballHolder.pos)), 1.25));
      } else {
        d.actionLabel = 'Show';
        targetPos = add(matchup.pos, scale(toHoop, 1.4));
      }
    } else if (showing) {
      // Step out into the freed player's path until their own defender recovers
      d.actionLabel = 'Show';
      targetPos = add(showing.pos, scale(normalize(sub(hoop, showing.pos)), 1.1));
    } else if (matchup.id === orders.leaveId) {
      d.actionLabel = 'Sag';
      targetPos = lerpVec(matchup.pos, hoop, isGuardingBall ? 0.4 : 0.6);
      if (ballHolder && d.id === helperId) {
        targetPos = lerpVec(ballHolder.pos, hoop, 0.45);
        d.actionLabel = 'Help';
      }
    } else if (matchup.id === orders.denyId && !isGuardingBall && world.ball.flightType !== 'shot') {
      d.actionLabel = d.beatenLeft > 0 ? 'Lunge' : 'Deny';
      const toBall = normalize(sub(world.ball.pos, matchup.pos));
      targetPos = add(matchup.pos, add(scale(toBall, 1.1), scale(toHoop, 0.3)));
    } else if (isGuardingBall) {
      d.actionLabel = d.beatenLeft > 0 ? 'Beaten' : 'On-Ball';
      // Crowd good shooters and give poor ones room outside, each defender in their own style
      const three = traitsOf(matchup.id).three;
      const sag =
        dist(matchup.pos, hoop) > 5
          ? Math.max(0, Math.min(0.8, (0.82 - three) * 2.5)) - 0.2 * shootingGravity(three)
          : 0;
      const gap = Math.max(0.8, 1.05 + sag + (0.5 - pressure) * 0.9);
      targetPos = add(matchup.pos, scale(toHoop, gap));
    } else {
      // Off the ball: helpers sink toward the rim, gamblers shade into the passing lane, and
      // a great shooter keeps their defender close, which opens the floor for everyone else
      const gravity = shootingGravity(traitsOf(matchup.id).three);
      const sink = 2 + (help - 0.5) * 1.2 - (pressure - 0.5) * 1.2 - 1.1 * gravity;
      const shade = 0.55 + (gamble - 0.5) * 0.7;
      // Going under a screen is quick but leaves room for the jumper
      const under = screenerBlocking && screenDefense === 'go_under' ? 1.2 : 0;
      const rimPull = scale(toHoop, Math.max(0.7, sink) + under);
      const ballPull = scale(normalize(sub(world.ball.pos, matchup.pos)), shade);
      targetPos = add(matchup.pos, add(rimPull, ballPull));
      d.actionLabel = d.beatenLeft > 0 ? 'Lunge' : '';

      if (ballHolder && d.id === helperId) {
        const helpSpot = lerpVec(ballHolder.pos, hoop, 0.45);
        targetPos = lerpVec(targetPos, helpSpot, 0.5 + 0.3 * help);
        d.actionLabel = 'Help';
      }
    }

    move(clampToCourt(targetPos, court), speed);
    const lookTarget = isGuardingBall ? matchup.pos : lerpVec(matchup.pos, world.ball.pos, 0.5);
    const lookDir = sub(lookTarget, d.pos);
    d.facing = Math.atan2(lookDir.y, lookDir.x);
  });

  // 5. Soft Player Separation
  for (let i = 0; i < world.players.length; i++) {
    for (let j = i + 1; j < world.players.length; j++) {
      const a = world.players[i];
      const b = world.players[j];
      const d = dist(a.pos, b.pos);
      if (d > 1e-4 && d < MIN_PLAYER_SEP) {
        const push = scale(normalize(sub(a.pos, b.pos)), MIN_PLAYER_SEP - d);
        // Opponents settle it by weight and strength; teammates just make room
        let shareA = 0.5;
        if (a.team !== b.team) {
          const [attacker, defender] = a.team === 'offense' ? [a, b] : [b, a];
          const isSet = hypot(defender.vel.x, defender.vel.y) < 1.5;
          const share = contactShare(cfgMap.get(attacker.id)!, cfgMap.get(defender.id)!, isSet);
          shareA = attacker === a ? share : 1 - share;
        }
        a.pos = clampToCourt(add(a.pos, scale(push, shareA)), court);
        b.pos = clampToCourt(sub(b.pos, scale(push, 1 - shareA)), court);
      }
    }
  }

  // 6. Record trails
  for (const p of world.players) {
    const last = p.trail[p.trail.length - 1];
    if (!last || dist(last, p.pos) > 0.25) {
      p.trail.push({ ...p.pos });
      if (p.trail.length > 42) {
        p.trail.shift();
      }
    }
  }
}
