import { clampToCourt, getHoopPos, isThreePointer } from '../data/courtSpecs';
import { CourtSpec, PlayerConfig, PlayerRuntime, SimWorld, Vec2 } from '../types/basketball';
import { endWithTurnover, initiatePass, initiateShot, pushEvent, steerToward } from './actions';
import { add, dist, normalize, pointToSegmentDist, scale, sub } from './math';
import {
  evaluatePassRisk,
  evaluateShot,
  extraRange,
  nearestPlayer,
  resolveTraits,
  RIM_RANGE,
} from './traits';

const OFFENSE_ACCEL = 11;
const SCREEN_HOLD = 0.9;

interface Ctx {
  world: SimWorld;
  cfg: (id: string) => PlayerConfig;
  offense: PlayerRuntime[];
  defense: PlayerRuntime[];
  court: CourtSpec;
  hoop: Vec2;
  dt: number;
}

/**
 * Expected points a player holds out for: picky early in the shot clock, then taking
 * whatever is there as it runs down.
 */
function shotStandard(clock: number): number {
  if (clock <= 2) return 0;
  if (clock < 7) return 0.45 + (clock - 2) * 0.09;
  return 0.88 + (clock - 7) * 0.016;
}

/** Per-frame autonomous offense, once scripted steps are over. */
export function stepReadReactOffense(
  world: SimWorld,
  configs: Map<string, PlayerConfig>,
  offense: PlayerRuntime[],
  defense: PlayerRuntime[],
  court: CourtSpec,
  dt: number
): void {
  const ctx: Ctx = {
    world,
    cfg: (id) => configs.get(id)!,
    offense,
    defense,
    court,
    hoop: getHoopPos(court),
    dt,
  };
  for (const p of offense) {
    p.inReadReact = true;
    p.decisionCooldown -= dt;
    p.screenCooldown = Math.max(0, p.screenCooldown - dt);
    if (p.hasBall) {
      stepBallHandler(ctx, p);
      if (world.phase === 'finished') return;
    } else {
      p.holdTime = 0;
      stepOffBall(ctx, p);
    }
  }
}

function stepBallHandler(ctx: Ctx, p: PlayerRuntime): void {
  const { world, court, hoop, defense, dt } = ctx;
  const cfg = ctx.cfg(p.id);
  const skills = resolveTraits(cfg);
  if (p.holdTime === 0) {
    // Just caught it: take a beat to read the floor. Better passers read
    // faster, and shoot-first players catch ready to fire.
    p.aiTarget = null;
    p.aiMode = 'space';
    p.isScreening = false;
    p.decisionCooldown = Math.max(
      0.08,
      0.45 - 0.25 * skills.passing - 0.3 * Math.max(0, skills.shotTendency - 0.5) + world.rng() * 0.15
    );
  }
  p.holdTime += dt;

  if (p.decisionCooldown <= 0) {
    p.decisionCooldown = 0.3 + world.rng() * 0.2;
    decideWithBall(ctx, p);
    if (!p.hasBall) return;
  }

  if (!p.aiTarget) {
    steerToward(p, p.pos, 0, OFFENSE_ACCEL, dt, court);
    p.facing = Math.atan2(hoop.y - p.pos.y, hoop.x - p.pos.x);
    return;
  }

  const near = nearestPlayer(p.pos, defense);
  let speed = cfg.speed * (0.8 + 0.16 * skills.handling);
  let target = p.aiTarget;
  if (near.player && near.d < 1.3) {
    const heading = normalize(sub(p.aiTarget, p.pos));
    const toDef = normalize(sub(near.player.pos, p.pos));
    const ahead = heading.x * toDef.x + heading.y * toDef.y;
    if (ahead > 0.35) {
      // A body in the way: slow down and dribble around it instead of through it.
      speed *= 0.62 + 0.25 * skills.handling;
      const side = heading.x * toDef.y - heading.y * toDef.x > 0 ? 1 : -1;
      const around = { x: heading.y * side, y: -heading.x * side };
      target = clampToCourt(add(p.pos, add(scale(heading, 1), scale(around, 0.9))), court);
    }
  }
  steerToward(p, target, speed, OFFENSE_ACCEL, dt, court);
  if (dist(p.pos, p.aiTarget) < 0.2) p.aiTarget = null;
}

function decideWithBall(ctx: Ctx, p: PlayerRuntime): void {
  const { world, court, hoop, defense, offense } = ctx;
  const cfg = ctx.cfg(p.id);
  const skills = resolveTraits(cfg);
  const traitsOf = (id: string) => resolveTraits(ctx.cfg(id));
  const defenseSkill = (id: string) => traitsOf(id).defense;
  // Passers judge a lane by how good the defender is, not by who is about to gamble
  const visibleRisk = (id: string) => ({ defense: defenseSkill(id), gamble: 0.5 });
  const judgement = () => (world.rng() - 0.5) * 0.16;

  const near = nearestPlayer(p.pos, defense);
  const nearSkill = near.player ? defenseSkill(near.player.id) : 0;
  const dHoop = dist(p.pos, hoop);
  const atRim = dHoop < RIM_RANGE;
  const clock = world.shotClock;

  // 1. What is my own shot worth?
  const look = evaluateShot(p, cfg, defense, traitsOf, court);
  const inRange = dHoop <= court.threePointRadius + 1.3 + extraRange(skills.three);
  // Pull-up jumpers are taken in rhythm off the dribble, before help arrives.
  const pullUp = look.points === 2 && !atRim && p.actionLabel === 'Attack'
    ? 0.12 + Math.max(0, skills.mid - 0.8)
    : 0;
  // With time left nobody wants to fire over a defender in their face
  const crowded = !atRim && clock > 7 ? Math.max(0, 0.45 - p.openness) * 1.2 : 0;
  const shotValue = look.value + pullUp - crowded + judgement();
  // Shoot-first players settle for less and look past teammates; pass-first players wait.
  const eagerness = (skills.shotTendency - 0.5) * 0.45;

  // 2. Is a teammate in a better spot, and can I get it there?
  let bestMate: PlayerRuntime | null = null;
  let passValue = -1;
  for (const mate of offense) {
    if (mate.id === p.id || mate.isScreening || mate.aiMode === 'to_screen') continue;
    if (dist(p.pos, mate.pos) < 1.6) continue;
    const { risk } = evaluatePassRisk(p.pos, mate.pos, skills.passing, defense, visibleRisk);
    const mateTraits = traitsOf(mate.id);
    let mateValue = evaluateShot(mate, ctx.cfg(mate.id), defense, traitsOf, court).value;
    if (mate.offenseTask === 'post_up' && dist(mate.pos, hoop) < 4) {
      // Feeding the post is about the move that follows, not a shot from where they stand
      mateValue = Math.max(mateValue, 1.5 * mateTraits.finishing - 0.45);
    }
    let v = (1 - risk) * mateValue + judgement() * 2; // harder to judge someone else's look
    v += (mateTraits.shotPriority - 0.55) * 0.45;
    v -= risk * 1.8; // giving the ball away hurts more than a miss
    if (mate.id === p.lastPasserId) v -= 0.12;
    if (v > passValue) {
      passValue = v;
      bestMate = mate;
    }
  }

  // 3. Can I beat my man off the dribble?
  let driveValue = -1;
  if (!atRim) {
    const edge =
      (skills.handling - nearSkill) * 0.6 +
      (near.player ? (cfg.speed - ctx.cfg(near.player.id).speed) * 0.12 : 0.3);
    const traffic = defense.filter(
      (d) => d !== near.player && pointToSegmentDist(d.pos, p.pos, hoop) < 1.2
    ).length;
    const screenHelp = offense.some((o) => o.isScreening && dist(o.pos, p.pos) < 2.6) ? 0.15 : 0;
    driveValue =
      0.5 + 0.55 * skills.finishing + edge + screenHelp - 0.14 * traffic -
      0.25 * (1 - skills.handling) + (skills.driveTendency - 0.5) * 0.7 + judgement();
  }

  const mustShoot = clock < 2 || (atRim && p.holdTime > 0.9);
  const goodShot =
    inRange &&
    shotValue + eagerness >=
      Math.max(shotStandard(clock) - (atRim ? 0.15 : 0), passValue, driveValue);
  if (goodShot || (mustShoot && passValue < shotValue + 0.25) || clock < 1.2) {
    initiateShot(world, p, look, court);
    return;
  }

  // Swing the ball rather than hold it when nothing is developing.
  const patience = p.holdTime > 1.6 ? 0.15 : -0.08;
  if (bestMate && passValue > Math.max(inRange ? shotValue + eagerness : 0, driveValue) - patience) {
    const { risk, defenderId } = evaluatePassRisk(
      p.pos,
      bestMate.pos,
      skills.passing,
      defense,
      traitsOf
    );
    const picked = defenderId && world.rng() < risk ? defenderId : undefined;
    if (defenderId && !picked && world.rng() < traitsOf(defenderId).gamble - 0.4) {
      // Jumped the lane and missed: out of the play for a moment
      defense.find((d) => d.id === defenderId)!.beatenLeft = 0.7;
    }
    initiatePass(world, p, bestMate, picked);
    p.actionLabel = atRim ? 'Kick Out' : 'Pass';
    return;
  }

  if (atRim) {
    // Too deep to drive further: a moment to gather, then `mustShoot` applies.
    p.aiTarget = null;
    p.actionLabel = 'Gather';
    return;
  }

  if (driveValue > 0.7 || clock < 10 || p.holdTime > 2.2) {
    if (p.actionLabel !== 'Attack') startDrive(ctx, p, near.player, near.d, nearSkill);
    if (!p.hasBall) return;
    p.actionLabel = 'Attack';
    p.aiTarget = clampToCourt(add(hoop, scale(normalize(sub(p.pos, hoop)), 0.9)), court);
    return;
  }

  // Probe: a short dribble sideways to shift the defense.
  p.actionLabel = 'Probe';
  const side = world.rng() < 0.5 ? -1 : 1;
  p.aiTarget = clampToCourt({ x: p.pos.x + side * 1.1, y: p.pos.y - 0.2 }, court);
}

/** First step of a drive: the ball handler may shake the defender, or get stripped. */
function startDrive(
  ctx: Ctx,
  p: PlayerRuntime,
  defender: PlayerRuntime | null,
  gap: number,
  defenderSkill: number
): void {
  if (!defender || gap > 2) return;
  const { world } = ctx;
  const cfg = ctx.cfg(p.id);
  const handling = resolveTraits(cfg).handling;
  const speedEdge = (cfg.speed - ctx.cfg(defender.id).speed) * 0.15;
  const { pressure, gamble } = resolveTraits(ctx.cfg(defender.id));

  const stripChance = Math.max(
    0.005,
    0.02 + (defenderSkill - handling) * 0.08 + (gamble - 0.5) * 0.09 + (pressure - 0.5) * 0.02
  );
  if (world.rng() < stripChance) {
    endWithTurnover(world, 'steal', defender);
    return;
  }
  // Reaching and crowding both give up the first step when they fail
  const beatChance =
    0.38 + (handling - defenderSkill) * 0.9 + speedEdge + (gamble - 0.5) * 0.25 + (pressure - 0.5) * 0.3;
  if (world.rng() < beatChance) {
    defender.beatenLeft = 0.5 + world.rng() * 0.35;
  }
}

function stepOffBall(ctx: Ctx, p: PlayerRuntime): void {
  const { world, court, hoop, offense, defense, dt } = ctx;
  const cfg = ctx.cfg(p.id);
  const holder = offense.find((o) => o.hasBall);
  const ballPos = world.ball.pos;
  let speed = cfg.speed * 0.8;

  // Coming to catch: meet the pass instead of running away from it.
  if (world.ball.inFlight && world.ball.targetPlayerId === p.id) {
    p.actionLabel = 'Catch';
    p.isScreening = false;
    steerToward(p, p.pos, 0, OFFENSE_ACCEL, dt, court);
    faceBall(p, ballPos);
    return;
  }

  if (p.aiMode === 'screening') {
    p.screenHoldLeft -= dt;
    p.vel = { x: 0, y: 0 };
    faceBall(p, ballPos);
    if (p.screenHoldLeft > 0) return;
    p.isScreening = false;
    p.aiMode = 'roll';
    p.decisionCooldown = 1.5;
    const pops = p.offenseTask === 'screener_pop';
    p.actionLabel = pops ? 'Pop' : 'Roll';
    p.aiTarget = pops
      ? clampToCourt(
          add(hoop, scale(normalize(sub(p.pos, hoop)), court.threePointRadius + 0.5)),
          court
        )
      : clampToCourt({ x: p.pos.x >= 0 ? 0.9 : -0.9, y: hoop.y + 0.8 }, court);
  }

  if (p.aiMode === 'to_screen') {
    const onBall = holder && nearestPlayer(holder.pos, defense).player;
    if (!holder || !onBall || p.decisionCooldown <= 0 || dist(holder.pos, hoop) < 5) {
      p.aiMode = 'space';
      p.aiTarget = null;
      p.decisionCooldown = 0;
    } else {
      const lane = normalize(sub(hoop, holder.pos));
      const side = p.pos.x > onBall.pos.x ? 1 : -1;
      p.aiTarget = clampToCourt(
        add(onBall.pos, scale({ x: Math.abs(lane.y), y: -lane.x * Math.sign(lane.y) }, 0.8 * side)),
        court
      );
      if (dist(p.pos, p.aiTarget) < 0.4) {
        p.aiMode = 'screening';
        p.isScreening = true;
        p.screenSwitched = false;
        p.screenHoldLeft = SCREEN_HOLD;
        p.screenCooldown = 6;
        p.actionLabel = 'Screen!';
        pushEvent(world, { key: 'screen', who: p.position, to: holder.position }, 'screen');
        return;
      }
    }
  }

  if (p.decisionCooldown <= 0 || !p.aiTarget) {
    p.aiMode = 'space';
    p.decisionCooldown = 0.9 + world.rng() * 0.8;
    if (holder && wantsToScreen(ctx, p, holder)) {
      p.aiMode = 'to_screen';
      p.actionLabel = 'To Screen';
      p.decisionCooldown = 2.2;
      p.aiTarget = { ...p.pos };
    } else if (shouldCut(ctx, p)) {
      p.aiMode = 'roll';
      p.decisionCooldown = 1.3;
      p.actionLabel = 'Cut';
      p.aiTarget = clampToCourt({ x: p.pos.x >= 0 ? 0.8 : -0.8, y: hoop.y + 0.7 }, court);
    } else {
      p.aiTarget = pickSpot(ctx, p);
      p.actionLabel = p.offenseTask === 'post_up' ? 'Post Up' : 'Space';
    }
  }

  if (p.aiMode === 'roll') speed = cfg.speed;
  if (p.aiTarget && steerToward(p, p.aiTarget, speed, OFFENSE_ACCEL, dt, court) < 0.35) {
    faceBall(p, ballPos);
  }
}

function faceBall(p: PlayerRuntime, ballPos: Vec2) {
  p.facing = Math.atan2(ballPos.y - p.pos.y, ballPos.x - p.pos.x);
}

function wantsToScreen(ctx: Ctx, p: PlayerRuntime, holder: PlayerRuntime): boolean {
  if (p.offenseTask !== 'screener_roll' && p.offenseTask !== 'screener_pop') return false;
  if (p.screenCooldown > 0 || ctx.world.shotClock < 6) return false;
  if (dist(holder.pos, ctx.hoop) < 5.5 || holder.actionLabel === 'Attack') return false;
  return !ctx.offense.some((o) => o.aiMode === 'to_screen' || o.aiMode === 'screening');
}

/** Cut behind a defender who has lost sight of the player or crowds the passing lane. */
function shouldCut(ctx: Ctx, p: PlayerRuntime): boolean {
  const { world, hoop, defense, offense } = ctx;
  if (p.offenseTask === 'post_up' || dist(p.pos, hoop) < 4) return false;
  if (offense.some((o) => o !== p && dist(o.pos, hoop) < 2.8)) return false;
  const near = nearestPlayer(p.pos, defense);
  const overplayed =
    near.player !== null &&
    near.d < 1.8 &&
    pointToSegmentDist(near.player.pos, p.pos, world.ball.pos) < 0.8;
  const urge = p.offenseTask === 'cutter' ? 0.35 : p.offenseTask === 'spot_up' ? 0.05 : 0.14;
  const habit = (resolveTraits(ctx.cfg(p.id)).driveTendency - 0.5) * 0.2;
  return world.rng() < urge + habit + (overplayed ? 0.25 : 0);
}

function pickSpot(ctx: Ctx, p: PlayerRuntime): Vec2 {
  const { court, hoop, offense, defense, world } = ctx;
  const { three, mid, finishing } = resolveTraits(ctx.cfg(p.id));
  if (p.offenseTask === 'post_up') {
    const edge = court.paintWidth / 2 + 0.3;
    return clampToCourt({ x: p.pos.x >= 0 ? edge : -edge, y: 3.1 }, court);
  }

  const cornerX = (court.threePointCornerX ?? court.threePointRadius - 0.3) + 0.25;
  const r3 = court.threePointRadius + 0.45;
  const elbows = [
    { x: -2.7, y: hoop.y + 3.7 },
    { x: 2.7, y: hoop.y + 3.7 },
  ];
  const candidates: Vec2[] = [
    ...(mid > 0.88 ? elbows : []),
    { x: -cornerX, y: 1.7 },
    { x: cornerX, y: 1.7 },
    { x: -r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: r3 * 0.72, y: hoop.y + r3 * 0.7 },
    { x: 0, y: hoop.y + r3 + 0.3 },
    { x: -2.6, y: 2.2 },
    { x: 2.6, y: 2.2 },
  ].map((pt) => clampToCourt(pt, court));

  let best = candidates[0];
  let bestScore = -999;
  for (const c of candidates) {
    // Shooters look for the arc, mid-range scorers the elbows, finishers the rim.
    let score = isThreePointer(c, court)
      ? (three - 0.55) * 6 + (p.offenseTask === 'spot_up' ? 1.5 : 0)
      : dist(c, hoop) > 4
      ? (mid - 0.6) * 9
      : (finishing - 0.6) * 5 + (p.offenseTask === 'screener_roll' ? 1.5 : 0);
    let mateGap = 99;
    for (const mate of offense) {
      if (mate.id === p.id) continue;
      mateGap = Math.min(mateGap, dist(c, mate.pos), mate.aiTarget ? dist(c, mate.aiTarget) : 99);
    }
    score += Math.min(mateGap, 4.5) * 1.3;
    score += Math.min(nearestPlayer(c, defense).d, 4) * 0.5;
    // Real players mostly hold their spot and drift, rather than crossing the floor.
    score -= dist(p.pos, c) * 0.45;
    score += world.rng() * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
