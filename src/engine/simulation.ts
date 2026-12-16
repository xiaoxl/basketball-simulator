import {
  CourtSpec,
  DefenseScheme,
  PlayerConfig,
  PlayerRuntime,
  ScreenDefense,
  SimMode,
  SimWorld,
  Vec2,
} from '../types/basketball';
import { clampToCourt, getHoopPos, isThreePointer } from '../data/courtSpecs';
import { add, dist, lerpVec, normalize, pointToSegmentDist, scale, sub } from './math';

const MIN_PLAYER_SEP = 0.72; // meters

export function createInitialWorld(
  configs: PlayerConfig[],
  ballHolderId: string,
  court: CourtSpec
): SimWorld {
  const hoop = getHoopPos(court);
  const players: PlayerRuntime[] = configs.map((c) => {
    const pos = clampToCourt(c.startPos, court);
    const toHoop = sub(hoop, pos);
    const facing = Math.atan2(toHoop.y, toHoop.x);
    return {
      id: c.id,
      number: c.number,
      position: c.position,
      team: c.team,
      pos,
      vel: { x: 0, y: 0 },
      facing,
      hasBall: c.id === ballHolderId,
      offenseTask: c.offenseTask,
      defendTargetId: c.defendTargetId,
      routeIndex: c.route.length > 1 ? 1 : 0,
      inReadReact: false,
      actionLabel: '',
      isScreening: false,
      decisionCooldown: 0.25 + Math.random() * 0.25,
      aiTarget: null,
      openness: 0.5,
      trail: [{ ...pos }],
    };
  });

  const holder = players.find((p) => p.hasBall) ?? players[0];
  return {
    time: 0,
    phase: 'setup',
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
        text: 'Ready — drag players, sketch routes, or press Play.',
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
  if (world.events.length > 40) {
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

function initiatePass(
  world: SimWorld,
  passer: PlayerRuntime,
  receiver: PlayerRuntime
) {
  const d = dist(passer.pos, receiver.pos);
  const duration = Math.max(0.28, Math.min(0.85, d / 13.5));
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

  // Realistic make probability based on skill, openness, and distance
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

function isPassLaneClear(
  from: Vec2,
  to: Vec2,
  defenders: PlayerRuntime[]
): boolean {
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
      { x: -2.2, y: 6.3 }, // Top Left
      { x: 2.2, y: 6.3 }, // Top Right
      { x: -3.8, y: 2.9 }, // Bottom Left
      { x: 3.8, y: 2.9 }, // Bottom Right
      { x: 0, y: 2.4 }, // Center Anchor
    ];
    const b = base[defIndex % 5];
    return clampToCourt({ x: b.x + shiftX, y: b.y + shiftY }, court);
  }

  if (scheme === 'zone_3_2') {
    const base: Vec2[] = [
      { x: 0, y: 7.4 }, // Top Point
      { x: -3.7, y: 5.4 }, // Left Wing
      { x: 3.7, y: 5.4 }, // Right Wing
      { x: -2.2, y: 2.5 }, // Low Left
      { x: 2.2, y: 2.5 }, // Low Right
    ];
    const b = base[defIndex % 5];
    return clampToCourt({ x: b.x + shiftX * 0.9, y: b.y + shiftY }, court);
  }

  // Box-and-1 (4 box defenders for indices 1..4)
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

  // Candidate spacing spots around the half-court
  const candidates: Vec2[] = [
    { x: -cornerX, y: 1.7 },
    { x: cornerX, y: 1.7 },
    { x: -r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: 0, y: hoop.y + r3 + 0.3 },
    { x: -1.8, y: 2.4 }, // dunker spot left
    { x: 1.8, y: 2.4 }, // dunker spot right
  ].map((pt) => clampToCourt(pt, court));

  if (p.offenseTask === 'screener_roll') {
    const rimSpot = clampToCourt({ x: ballPos.x > 0 ? -1.1 : 1.1, y: 2.3 }, court);
    return rimSpot;
  }
  if (p.offenseTask === 'post_up') {
    return clampToCourt({ x: p.pos.x >= 0 ? court.paintWidth / 2 + 0.3 : -court.paintWidth / 2 - 0.3, y: 3.1 }, court);
  }

  let best = candidates[0];
  let bestScore = -999;

  for (const c of candidates) {
    // Prefer 3PT spots for spot_up / screener_pop
    const is3 = isThreePointer(c, court);
    let score = is3 && (p.offenseTask === 'spot_up' || p.offenseTask === 'screener_pop') ? 2.5 : 0;

    // Avoid crowding teammates
    let minMateDist = 99;
    for (const mate of offense) {
      if (mate.id === p.id) continue;
      minMateDist = Math.min(minMateDist, dist(c, mate.pos));
    }
    score += Math.min(minMateDist, 4.5) * 1.1;

    // Prefer open space away from defenders
    let minDefDist = 99;
    for (const d of defenders) {
      minDefDist = Math.min(minDefDist, dist(c, d.pos));
    }
    score += Math.min(minDefDist, 4.0) * 1.25;

    // Slight preference to stay reasonably close to current spot so movement isn't erratic
    score -= dist(p.pos, c) * 0.18;

    // Cutter occasionally dives to the rim if paint is open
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
  court: CourtSpec,
  defenseScheme: DefenseScheme,
  screenDefense: ScreenDefense,
  simMode: SimMode,
  dt: number
): void {
  if (world.phase === 'finished') return;

  if (world.phase === 'setup') {
    world.phase = 'scripted';
  }

  world.time += dt;
  const cfgMap = new Map(configs.map((c) => [c.id, c]));
  const playerMap = new Map(world.players.map((p) => [p.id, p]));
  const offense = world.players.filter((p) => p.team === 'offense');
  const defense = world.players.filter((p) => p.team === 'defense');
  const hoop = getHoopPos(court);

  // 1. Update Ball Flight
  if (world.ball.inFlight) {
    world.ball.progress += dt / Math.max(0.05, world.ball.duration);
    const t = Math.min(1, world.ball.progress);

    // Track moving pass receiver dynamically
    if (world.ball.flightType === 'pass' && world.ball.targetPlayerId) {
      const target = playerMap.get(world.ball.targetPlayerId);
      if (target) {
        world.ball.toPos = { ...target.pos };
      }
    }

    world.ball.pos = lerpVec(world.ball.fromPos, world.ball.toPos, t);
    const arcPeak = world.ball.flightType === 'shot' ? 3.8 : 1.3;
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
        const shooter = offense.find((p) => p.actionLabel.startsWith('Shoot') || p.actionLabel === 'Layup' || p.actionLabel === 'Jumper');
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

  // 3. Update Offensive Players (Scripted -> Read & React)
  let allEnteredReact = true;

  for (const p of offense) {
    const cfg = cfgMap.get(p.id)!;
    const speed = cfg.speed * (p.hasBall ? 0.92 : 1.0);

    // Check scripted route first
    if (!p.inReadReact && cfg.route.length > 1 && p.routeIndex < cfg.route.length) {
      allEnteredReact = false;
      const wp = cfg.route[p.routeIndex];
      const rem = moveToward(p, wp, speed, dt, court);
      p.actionLabel = p.hasBall ? 'Dribble Route' : cfg.endsWithScreen ? 'To Screen' : 'Run Route';

      if (rem <= 0.08) {
        p.routeIndex++;
        if (p.routeIndex >= cfg.route.length) {
          // Reached end of scripted route
          if (cfg.endsWithScreen) {
            p.isScreening = true;
            p.actionLabel = 'Screen!';
            p.decisionCooldown = 1.05; // Hold screen briefly
            pushEvent(world, `${p.position} sets a solid screen`, 'screen');
          }
          if (cfg.scriptedPassToId && p.hasBall && !world.ball.inFlight) {
            const target = playerMap.get(cfg.scriptedPassToId);
            if (target) {
              initiatePass(world, p, target);
            }
          }
          if (!cfg.endsWithScreen) {
            if (simMode === 'script_then_react') {
              p.inReadReact = true;
            } else {
              p.actionLabel = 'Set';
            }
          }
        }
      }
      continue;
    }

    // Hold screen briefly before rolling / popping into Read & React
    if (p.isScreening) {
      allEnteredReact = false;
      p.decisionCooldown -= dt;
      if (p.decisionCooldown <= 0) {
        p.isScreening = false;
        if (simMode === 'script_then_react') {
          p.inReadReact = true;
          p.actionLabel = p.offenseTask === 'screener_roll' ? 'Roll' : 'Pop';
        } else {
          p.actionLabel = 'Screen Held';
        }
      }
      continue;
    }

    // If no route was drawn, handle scripted pass immediately if any
    if (
      !p.inReadReact &&
      cfg.scriptedPassToId &&
      p.hasBall &&
      !world.ball.inFlight &&
      world.time > 0.35
    ) {
      const target = playerMap.get(cfg.scriptedPassToId);
      if (target) {
        initiatePass(world, p, target);
      }
    }

    // Transition to Read & React if allowed
    if (simMode === 'script_then_react' && !p.inReadReact) {
      p.inReadReact = true;
    }

    if (!p.inReadReact) {
      // Teaching mode finished route: face the ball
      const toBall = sub(world.ball.pos, p.pos);
      p.facing = Math.atan2(toBall.y, toBall.x);
      continue;
    }

    // --- READ & REACT AUTONOMOUS AI ---
    p.decisionCooldown -= dt;

    if (p.hasBall && !world.ball.inFlight) {
      const dHoop = dist(p.pos, hoop);
      if (p.decisionCooldown <= 0) {
        p.decisionCooldown = 0.42;

        // 1) Open 3PT or mid-range jumper
        if (p.openness > 0.72 && dHoop <= court.threePointRadius + 1.35 && world.time > 1.8) {
          initiateShot(world, p, cfg, court);
          continue;
        }
        // 2) Finish at the rim
        if (dHoop < 2.25 && p.openness > 0.28) {
          initiateShot(world, p, cfg, court);
          continue;
        }
        // 3) Look for a clearly more open teammate with a clean passing lane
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
        if (bestMate && world.time > 1.1) {
          initiatePass(world, p, bestMate);
          p.actionLabel = 'Kick Out';
          continue;
        }

        // 4) Attack downhill toward rim with slight lateral angle away from nearest defender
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
      // Off-ball Read & React movement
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

  if (allEnteredReact && simMode === 'script_then_react' && world.phase === 'scripted') {
    world.phase = 'read_react';
    pushEvent(world, 'Opening action complete → Read & React active!', 'mode');
  }

  // 4. Update Defensive Players
  const ballHolder = world.ball.holderId ? playerMap.get(world.ball.holderId) : null;
  const activeScreeners = offense.filter((o) => o.isScreening);

  defense.forEach((d, idx) => {
    const cfg = cfgMap.get(d.id)!;
    const speed = cfg.speed;

    // Zone defense logic
    const isZoneDefender =
      defenseScheme === 'zone_2_3' ||
      defenseScheme === 'zone_3_2' ||
      (defenseScheme === 'box_and_1' && idx > 0);

    if (isZoneDefender) {
      let target = getZoneAnchor(idx, defenseScheme, world.ball.pos, court);
      // Close out if ball holder enters this defender's zone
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

    // Man-to-Man (or the chaser in Box-and-1)
    let matchup = d.defendTargetId ? playerMap.get(d.defendTargetId) : offense[idx % offense.length];
    if (!matchup) matchup = offense[0];

    const isGuardingBall = matchup.hasBall;
    const toHoop = normalize(sub(hoop, matchup.pos));

    // Check screen interaction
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
        pushEvent(
          world,
          `Defense switches screen (${d.position} ↔ ${screenerDef.position})`,
          'screen'
        );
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
      // Big defender reacting to their man setting a ball screen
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
      // Off-ball help-side positioning (sag slightly toward ball & rim)
      const rimPull = scale(toHoop, 1.75);
      const ballPull = scale(normalize(sub(world.ball.pos, matchup.pos)), 0.55);
      targetPos = add(matchup.pos, add(rimPull, ballPull));
      d.actionLabel = '';

      // Help defense if ball-handler drives deep into the paint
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

  // 5. Soft Player Separation (prevent overlapping discs)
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

  // 6. Record trails periodically
  for (const p of world.players) {
    const last = p.trail[p.trail.length - 1];
    if (!last || dist(last, p.pos) > 0.25) {
      p.trail.push({ ...p.pos });
      if (p.trail.length > 36) {
        p.trail.shift();
      }
    }
  }
}
