import { clampToCourt, getHoopPos } from '../data/courtSpecs';
import { CourtSpec, PlayerRuntime, SimWorld, Vec2 } from '../types/basketball';
import { add, dist, normalize, scale, sub } from './math';
import { RIM_RANGE, ShotLook } from './traits';

export function pushEvent(
  world: SimWorld,
  text: string,
  type: SimWorld['events'][number]['type'] = 'info'
) {
  world.events.push({ time: world.time, text, type });
  if (world.events.length > 50) {
    world.events.shift();
  }
}

/** Constant-speed movement, used to follow drawn routes exactly. */
export function moveToward(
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

/**
 * Movement with momentum: players speed up, brake, and lose ground when changing direction.
 * Returns the remaining distance.
 */
export function steerToward(
  p: PlayerRuntime,
  target: Vec2,
  maxSpeed: number,
  accel: number,
  dt: number,
  court: CourtSpec
): number {
  const d = dist(p.pos, target);
  const wanted = scale(normalize(sub(target, p.pos)), d < 0.08 ? 0 : Math.min(maxSpeed, d * 4));
  const change = sub(wanted, p.vel);
  const size = Math.hypot(change.x, change.y);
  const limit = accel * dt;
  p.vel = size <= limit ? wanted : add(p.vel, scale(change, limit / size));
  p.pos = clampToCourt(add(p.pos, scale(p.vel, dt)), court);
  if (Math.hypot(p.vel.x, p.vel.y) > 0.4) {
    p.facing = Math.atan2(p.vel.y, p.vel.x);
  }
  return dist(p.pos, target);
}

export function initiatePass(
  world: SimWorld,
  passer: PlayerRuntime,
  receiver: PlayerRuntime,
  interceptedById?: string
) {
  const d = dist(passer.pos, receiver.pos);
  passer.hasBall = false;
  world.ball = {
    pos: { ...passer.pos },
    z: 1.2,
    holderId: null,
    inFlight: true,
    flightType: 'pass',
    fromPos: { ...passer.pos },
    toPos: { ...receiver.pos },
    fromPlayerId: passer.id,
    targetPlayerId: receiver.id,
    interceptedById,
    progress: 0,
    duration: Math.max(0.26, Math.min(0.8, d / 14.0)),
  };
  pushEvent(world, `${passer.position} passes to ${receiver.position}`, 'pass');
}

export function initiateShot(
  world: SimWorld,
  shooter: PlayerRuntime,
  look: ShotLook,
  court: CourtSpec
) {
  const hoop = getHoopPos(court);
  const d = dist(shooter.pos, hoop);
  shooter.hasBall = false;
  shooter.actionLabel = look.points === 3 ? 'Shoot 3PT' : d < RIM_RANGE ? 'Layup' : 'Jumper';
  world.ball = {
    pos: { ...shooter.pos },
    z: 2.1,
    holderId: null,
    inFlight: true,
    flightType: 'shot',
    fromPos: { ...shooter.pos },
    toPos: { ...hoop },
    fromPlayerId: shooter.id,
    progress: 0,
    duration: Math.max(0.55, Math.min(1.15, 0.45 + d * 0.085)),
    shotWillMake: world.rng() < look.makeProb,
  };
  pushEvent(
    world,
    `${shooter.position} shoots ${look.points}PT (${Math.round(look.makeProb * 100)}% look)`,
    'info'
  );
}

/** Ends the possession with the ball lost. */
export function endWithTurnover(
  world: SimWorld,
  kind: 'steal' | 'shot_clock',
  stealer?: PlayerRuntime
) {
  world.phase = 'finished';
  world.ball.inFlight = false;
  world.ball.flightType = 'none';
  world.ball.z = 0.9;
  for (const p of world.players) p.hasBall = false;
  if (stealer) {
    stealer.hasBall = true;
    stealer.actionLabel = 'Steal!';
    world.ball.holderId = stealer.id;
    world.ball.pos = { ...stealer.pos };
  }
  world.turnover = { kind, by: stealer?.position };
  pushEvent(
    world,
    stealer ? `Turnover: ${stealer.position} steals the ball!` : 'Turnover: shot clock violation.',
    'turnover'
  );
}
