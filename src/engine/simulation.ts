import {
  CourtSpec,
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
import { add, dist, lerpVec, normalize, pointToSegmentDist, scale, sub } from './math';

const MIN_PLAYER_SEP = 0.72; // meters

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

    // Advance ball holder if the current holder has a pass in step i
    const holderAction = step.actions[ballHolderId];
    if (holderAction?.passToId && positions[holderAction.passToId]) {
      ballHolderId = holderAction.passToId;
    } else {
      // Also support if another offensive player was explicitly given a pass action
      for (const action of Object.values(step.actions)) {
        if (action.passToId && positions[action.passToId]) {
          ballHolderId = action.passToId;
          break;
        }
      }
    }
  }

  return { positions, ballHolderId };
}

export function createInitialWorld(
  configs: PlayerConfig[],
  steps: PlayStep[],
  initialBallHolderId: string,
  court: CourtSpec,
  startStepIndex = 0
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
      stepRouteDone: false,
      stepPassSent: false,
      screenHoldLeft: 0,
      inReadReact: false,
      actionLabel: '',
      isScreening: false,
      decisionCooldown: 0.25 + Math.random() * 0.2,
      aiTarget: null,
      openness: 0.5,
      trail: [{ ...pos }],
    };
  });

  const holder = players.find((p) => p.hasBall) ?? players[0];
  const stepName = steps[clampedStep]?.name ?? 'Step 1';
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
        text: `Ready at ${stepName} — drag players, chain steps, or press Play.`,
        type: 'info',
      },
    ],
    scoreResult: null,
  };
}

function pushEvent(
  world: SimWorld,
  text: string,
  type: SimWorld['events'][number]['type'] = 'info'
) {
  world.events.push({ time: world.time, text, type });
  if (world.events.length > 50) {
    world.events.shift();
  }
}

function moveToward(
  p: PlayerRuntime,
  target: Vec2,
  speed: number,
  dt: number,
  court: CourtSpec
): number {
  const d = dist(p.pos, target);
  if (d < 0.06) {
    p.vel = { x: 0, y: 0 };
    return 0;
  }
  const dir = normalize(sub(target, p.pos));
  const step = Math.min(d, speed * dt);
  p.vel = scale(dir, step / Math.max(dt, 1e-4));
  p.pos = clampToCourt(add(p.pos, scale(dir, step)), court);
  p.facing = Math.atan2(dir.y, dir.x);
  return d - step;
}

function remainingRouteDistance(p: PlayerRuntime, route: Vec2[]): number {
  if (route.length < 2 || p.routeIndex >= route.length) return 0;
  let total = dist(p.pos, route[p.routeIndex]);
  for (let i = p.routeIndex; i < route.length - 1; i++) {
    total += dist(route[i], route[i + 1]);
  }
  return total;
}

function initiatePass(
  world: SimWorld,
  passer: PlayerRuntime,
  receiver: PlayerRuntime
) {
  const d = dist(passer.pos, receiver.pos);
  const duration = Math.max(0.26, Math.min(0.8, d / 14.0));
  passer.hasBall = false;
  world.ball = {
    pos: { ...passer.pos },
    z: 1.2,
    holderId: null,
    inFlight: true,
    flightType: 'pass',
    fromPos: { ...passer.pos },
    toPos: { ...receiver.pos },
    targetPlayerId: receiver.id,
    progress: 0,
    duration,
  };
  pushEvent(world, `${passer.position} passes to ${receiver.position}`, 'pass');
}

function initiateShot(
  world: SimWorld,
  shooter: PlayerRuntime,
  shooterCfg: PlayerConfig,
  court: CourtSpec
) {
  const hoop = getHoopPos(court);
  const d = dist(shooter.pos, hoop);
  const isThree = isThreePointer(shooter.pos, court);

  const basePct = isThree ? 0.36 : d < 2.3 ? 0.64 : 0.45;
  const skillMod = (shooterCfg.shooting - 0.7) * 0.4;
  const openMod = (shooter.openness - 0.5) * 0.35;
  const makeProb = Math.max(0.15, Math.min(0.92, basePct + skillMod + openMod));
  const willMake = Math.random() < makeProb;

  shooter.hasBall = false;
  shooter.actionLabel = isThree ? 'Shoot 3PT' : d < 2.3 ? 'Layup' : 'Jumper';
  world.ball = {
    pos: { ...shooter.pos },
    z: 2.1,
    holderId: null,
    inFlight: true,
    flightType: 'shot',
    fromPos: { ...shooter.pos },
    toPos: { ...hoop },
    progress: 0,
    duration: Math.max(0.55, Math.min(1.15, 0.45 + d * 0.085)),
    shotWillMake: willMake,
  };
  pushEvent(
    world,
    `${shooter.position} shoots ${isThree ? '3PT' : '2PT'} (${Math.round(makeProb * 100)}% look)`,
    'info'
  );
}

function isPassLaneClear(from: Vec2, to: Vec2, defenders: PlayerRuntime[]): boolean {
  for (const d of defenders) {
    if (pointToSegmentDist(d.pos, from, to) < 0.85) {
      return false;
    }
  }
  return true;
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
  const b = boxBase[(defIndex - 1) % 4];
  return clampToCourt({ x: b.x + shiftX * 0.7, y: b.y + shiftY * 0.7 }, court);
}

function pickReadReactSpot(
  p: PlayerRuntime,
  offense: PlayerRuntime[],
  defenders: PlayerRuntime[],
  ballPos: Vec2,
  court: CourtSpec
): Vec2 {
  const hoop = getHoopPos(court);
  const cornerX = (court.threePointCornerX ?? court.threePointRadius - 0.3) + 0.25;
  const r3 = court.threePointRadius + 0.45;

  const candidates: Vec2[] = [
    { x: -cornerX, y: 1.7 },
    { x: cornerX, y: 1.7 },
    { x: -r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: 0, y: hoop.y + r3 + 0.3 },
    { x: -1.8, y: 2.4 },
    { x: 1.8, y: 2.4 },
  ].map((pt) => clampToCourt(pt, court));

  if (p.offenseTask === 'screener_roll') {
    return clampToCourt({ x: ballPos.x > 0 ? -1.1 : 1.1, y: 2.3 }, court);
  }
  if (p.offenseTask === 'post_up') {
    return clampToCourt(
      { x: p.pos.x >= 0 ? court.paintWidth / 2 + 0.3 : -court.paintWidth / 2 - 0.3, y: 3.1 },
      court
    );
  }

  let best = candidates[0];
  let bestScore = -999;

  for (const c of candidates) {
    const is3 = isThreePointer(c, court);
    let score = is3 && (p.offenseTask === 'spot_up' || p.offenseTask === 'screener_pop') ? 2.5 : 0;

    let minMateDist = 99;
    for (const mate of offense) {
      if (mate.id === p.id) continue;
      minMateDist = Math.min(minMateDist, dist(c, mate.pos));
    }
    score += Math.min(minMateDist, 4.5) * 1.1;

    let minDefDist = 99;
    for (const d of defenders) {
      minDefDist = Math.min(minDefDist, dist(c, d.pos));
    }
    score += Math.min(minDefDist, 4.0) * 1.25;
    score -= dist(p.pos, c) * 0.18;

    if (p.offenseTask === 'cutter' && !is3) {
      score += 1.8;
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function stepWorld(
  world: SimWorld,
  configs: PlayerConfig[],
  steps: PlayStep[],
  court: CourtSpec,
  defenseScheme: DefenseScheme,
  screenDefense: ScreenDefense,
  simMode: SimMode,
  dt: number
): void {
  if (world.phase === 'finished') return;

  if (world.phase === 'setup') {
    world.phase = steps.length > 0 ? 'scripted' : 'read_react';
    if (steps[world.currentStepIndex]) {
      pushEvent(world, `Executing ${steps[world.currentStepIndex].name}`, 'mode');
    }
  }

  world.time += dt;
  world.stepElapsed += dt;

  const cfgMap = new Map(configs.map((c) => [c.id, c]));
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

    if (t >= 1) {
      if (world.ball.flightType === 'pass' && world.ball.targetPlayerId) {
        const receiver = playerMap.get(world.ball.targetPlayerId);
        if (receiver) {
          receiver.hasBall = true;
          world.ball.holderId = receiver.id;
          world.ball.inFlight = false;
          world.ball.flightType = 'none';
          world.ball.z = 0.9;
        }
      } else if (world.ball.flightType === 'shot') {
        const shooter = offense.find(
          (p) =>
            p.actionLabel.startsWith('Shoot') ||
            p.actionLabel === 'Layup' ||
            p.actionLabel === 'Jumper'
        );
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
          made
            ? `SWISH! ${shooter?.position ?? 'Offense'} scores +${points}!`
            : `Rim out! ${shooter?.position ?? 'Offense'} misses the ${points}PT attempt.`,
          made ? 'shot_make' : 'shot_miss'
        );
        return;
      }
    }
  } else if (world.ball.holderId) {
    const holder = playerMap.get(world.ball.holderId);
    if (holder) {
      const offset = {
        x: Math.cos(holder.facing) * 0.36,
        y: Math.sin(holder.facing) * 0.36,
      };
      world.ball.pos = add(holder.pos, offset);
      world.ball.z = 0.55 + Math.abs(Math.sin(world.time * 9)) * 0.45;
    }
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

          if (rem <= 0.08) {
            p.routeIndex++;
            if (p.routeIndex >= action.route.length) {
              p.stepRouteDone = true;
              if (action.endsWithScreen) {
                p.isScreening = true;
                p.screenHoldLeft = 0.85;
                p.actionLabel = 'Screen!';
                pushEvent(world, `${p.position} sets screen (${activeStep.name})`, 'screen');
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
        if (action.passToId && !p.stepPassSent) {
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
                initiatePass(world, p, receiver);
              }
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
        const nextIdx = world.currentStepIndex + 1;
        if (nextIdx < steps.length) {
          world.currentStepIndex = nextIdx;
          world.stepElapsed = 0;
          for (const o of offense) {
            o.routeIndex = 1;
            o.stepRouteDone = false;
            o.stepPassSent = false;
            o.screenHoldLeft = 0;
            o.isScreening = false;
          }
          pushEvent(world, `Next → ${steps[nextIdx].name}`, 'mode');
        } else {
          if (simMode === 'script_then_react') {
            world.phase = 'read_react';
            for (const o of offense) {
              o.inReadReact = true;
              o.isScreening = false;
              o.aiTarget = null;
              o.decisionCooldown = 0.2;
            }
            pushEvent(world, 'All steps complete → Read & React freestyle active!', 'mode');
          } else {
            world.phase = 'finished';
            pushEvent(world, 'Teaching walkthrough complete.', 'mode');
          }
        }
      }
    }
  } else if (world.phase === 'read_react') {
    // --- READ & REACT AUTONOMOUS AI ---
    for (const p of offense) {
      const cfg = cfgMap.get(p.id)!;
      const speed = cfg.speed * (p.hasBall ? 0.92 : 1.0);
      p.inReadReact = true;
      p.decisionCooldown -= dt;

      if (p.hasBall && !world.ball.inFlight) {
        const dHoop = dist(p.pos, hoop);
        if (p.decisionCooldown <= 0) {
          p.decisionCooldown = 0.42;

          if (p.openness > 0.7 && dHoop <= court.threePointRadius + 1.35 && world.time > 1.2) {
            initiateShot(world, p, cfg, court);
            continue;
          }
          if (dHoop < 2.25 && p.openness > 0.28) {
            initiateShot(world, p, cfg, court);
            continue;
          }

          let bestMate: PlayerRuntime | null = null;
          let bestMateScore = p.openness + 0.14;
          for (const mate of offense) {
            if (mate.id === p.id) continue;
            const mateHoopDist = dist(mate.pos, hoop);
            if (mateHoopDist > court.threePointRadius + 1.8) continue;
            if (!isPassLaneClear(p.pos, mate.pos, defense)) continue;
            const rimBonus = mateHoopDist < 3.0 ? 0.22 : 0;
            const score = mate.openness + rimBonus;
            if (score > bestMateScore) {
              bestMateScore = score;
              bestMate = mate;
            }
          }
          if (bestMate) {
            initiatePass(world, p, bestMate);
            p.actionLabel = 'Kick Out';
            continue;
          }

          let nearestDef = defense[0];
          let minDefD = 99;
          for (const d of defense) {
            const dd = dist(p.pos, d.pos);
            if (dd < minDefD) {
              minDefD = dd;
              nearestDef = d;
            }
          }
          const toHoopDir = normalize(sub(hoop, p.pos));
          const awayDef = nearestDef ? normalize(sub(p.pos, nearestDef.pos)) : { x: 0, y: 0 };
          const driveDir = normalize(add(scale(toHoopDir, 1.3), scale(awayDef, 0.75)));
          p.aiTarget = clampToCourt(add(p.pos, scale(driveDir, 2.6)), court);
          p.actionLabel = 'Attack';
        }

        if (p.aiTarget) {
          moveToward(p, p.aiTarget, speed, dt, court);
        }
      } else {
        if (p.decisionCooldown <= 0 || !p.aiTarget) {
          p.decisionCooldown = 0.75 + Math.random() * 0.4;
          p.aiTarget = pickReadReactSpot(p, offense, defense, world.ball.pos, court);
          p.actionLabel =
            p.offenseTask === 'screener_roll'
              ? 'Roll'
              : p.offenseTask === 'screener_pop'
              ? 'Pop'
              : p.offenseTask === 'cutter'
              ? 'Cut'
              : 'Space';
        }
        if (p.aiTarget) {
          const rem = moveToward(p, p.aiTarget, speed * 0.94, dt, court);
          if (rem < 0.25) {
            const toBall = sub(world.ball.pos, p.pos);
            p.facing = Math.atan2(toBall.y, toBall.x);
          }
        }
      }
    }
  }

  // 4. Update Defensive Players (active during both Scripted Steps and Read & React)
  const ballHolder = world.ball.holderId ? playerMap.get(world.ball.holderId) : null;
  const activeScreeners = offense.filter((o) => o.isScreening);

  defense.forEach((d, idx) => {
    const cfg = cfgMap.get(d.id)!;
    const speed = cfg.speed;

    const isZoneDefender =
      defenseScheme === 'zone_2_3' ||
      defenseScheme === 'zone_3_2' ||
      (defenseScheme === 'box_and_1' && idx > 0);

    if (isZoneDefender) {
      let target = getZoneAnchor(idx, defenseScheme, world.ball.pos, court);
      if (ballHolder && dist(ballHolder.pos, target) < 2.9) {
        const toHoop = normalize(sub(hoop, ballHolder.pos));
        target = clampToCourt(add(ballHolder.pos, scale(toHoop, 1.05)), court);
        d.actionLabel = 'Close Out';
      } else {
        d.actionLabel = 'Zone';
      }
      moveToward(d, target, speed * 0.92, dt, court);
      const toBall = sub(world.ball.pos, d.pos);
      d.facing = Math.atan2(toBall.y, toBall.x);
      return;
    }

    let matchup = d.defendTargetId ? playerMap.get(d.defendTargetId) : offense[idx % offense.length];
    if (!matchup) matchup = offense[0];

    const isGuardingBall = matchup.hasBall;
    const toHoop = normalize(sub(hoop, matchup.pos));

    let targetPos: Vec2;
    const screenerBlocking = activeScreeners.find(
      (s) => s.id !== matchup!.id && pointToSegmentDist(s.pos, d.pos, matchup!.pos) < 1.15
    );

    if (screenerBlocking && isGuardingBall) {
      const screenerDef = defense.find((other) => other.defendTargetId === screenerBlocking.id);
      if (screenDefense === 'switch' && screenerDef) {
        const oldTarget = d.defendTargetId;
        d.defendTargetId = screenerDef.defendTargetId;
        screenerDef.defendTargetId = oldTarget;
        d.actionLabel = 'Switch!';
        screenerDef.actionLabel = 'Switch!';
        pushEvent(world, `Defense switches (${d.position} ↔ ${screenerDef.position})`, 'screen');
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
    } else if (isGuardingBall) {
      d.actionLabel = 'On-Ball';
      targetPos = add(matchup.pos, scale(toHoop, 1.05));
    } else {
      const rimPull = scale(toHoop, 1.75);
      const ballPull = scale(normalize(sub(world.ball.pos, matchup.pos)), 0.55);
      targetPos = add(matchup.pos, add(rimPull, ballPull));
      d.actionLabel = '';

      if (ballHolder && dist(ballHolder.pos, hoop) < 3.5 && dist(d.pos, hoop) < 4.5) {
        const helpSpot = lerpVec(ballHolder.pos, hoop, 0.45);
        targetPos = lerpVec(targetPos, helpSpot, 0.65);
        d.actionLabel = 'Help';
      }
    }

    moveToward(d, clampToCourt(targetPos, court), speed, dt, court);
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
        const push = scale(normalize(sub(a.pos, b.pos)), (MIN_PLAYER_SEP - d) * 0.5);
        a.pos = clampToCourt(add(a.pos, push), court);
        b.pos = clampToCourt(sub(b.pos, push), court);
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
