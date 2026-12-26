import { hypot } from '../engine/math';
import { CourtSpec, CourtStandardId, Vec2 } from '../types/basketball';

export const COURT_SPECS: Record<Exclude<CourtStandardId, 'CUSTOM'>, CourtSpec> = {
  FIBA: {
    id: 'FIBA',
    name: 'FIBA International',
    shortName: 'FIBA',
    description: '15.0m × 14.0m half-court · 6.75m arc / 6.60m corner 3PT',
    width: 15.0,
    halfLength: 14.0,
    hoopFromBaseline: 1.575,
    backboardFromBaseline: 1.2,
    backboardWidth: 1.8,
    paintWidth: 4.9,
    paintLength: 5.8,
    freeThrowRadius: 1.8,
    restrictedRadius: 1.25,
    threePointRadius: 6.75,
    threePointCornerX: 6.6,
    centerCircleRadius: 1.8,
  },
  NBA: {
    id: 'NBA',
    name: 'NBA Pro',
    shortName: 'NBA',
    description: '50ft × 47ft (15.24m × 14.33m) · 23\'9" arc / 22\' corner 3PT',
    width: 15.24,
    halfLength: 14.325,
    hoopFromBaseline: 1.6, // 5.25 ft
    backboardFromBaseline: 1.22, // 4 ft
    backboardWidth: 1.83, // 6 ft
    paintWidth: 4.88, // 16 ft
    paintLength: 5.79, // 19 ft
    freeThrowRadius: 1.83, // 6 ft
    restrictedRadius: 1.22, // 4 ft
    threePointRadius: 7.24, // 23 ft 9 in
    threePointCornerX: 6.71, // 22 ft
    centerCircleRadius: 1.83,
  },
  NCAA: {
    id: 'NCAA',
    name: 'NCAA Men\'s',
    shortName: 'NCAA',
    description: '50ft × 47ft · Narrow 12ft key · 22\'1.75" (6.75m) 3PT arc',
    width: 15.24,
    halfLength: 14.325,
    hoopFromBaseline: 1.6,
    backboardFromBaseline: 1.22,
    backboardWidth: 1.83,
    paintWidth: 3.66, // 12 ft narrow key
    paintLength: 5.79, // 19 ft
    freeThrowRadius: 1.83,
    restrictedRadius: 1.22,
    threePointRadius: 6.75,
    threePointCornerX: 6.6,
    centerCircleRadius: 1.83,
  },
  NFHS: {
    id: 'NFHS',
    name: 'High School (NFHS)',
    shortName: 'HS / NFHS',
    description: '50ft × 42ft (15.24m × 12.8m) · 19\'9" (6.02m) 3PT arc',
    width: 15.24,
    halfLength: 12.8,
    hoopFromBaseline: 1.6,
    backboardFromBaseline: 1.22,
    backboardWidth: 1.83,
    paintWidth: 3.66, // 12 ft
    paintLength: 5.79,
    freeThrowRadius: 1.83,
    restrictedRadius: 1.22,
    threePointRadius: 6.02, // 19 ft 9 in
    threePointCornerX: null, // Pure arc down to baseline
    centerCircleRadius: 1.83,
  },
  FIBA_3X3: {
    id: 'FIBA_3X3',
    name: 'FIBA 3x3 / Street Half',
    shortName: '3x3 Half',
    description: '15.0m × 11.0m compact half-court · 6.75m 3PT arc',
    width: 15.0,
    halfLength: 11.0,
    hoopFromBaseline: 1.575,
    backboardFromBaseline: 1.2,
    backboardWidth: 1.8,
    paintWidth: 4.9,
    paintLength: 5.8,
    freeThrowRadius: 1.8,
    restrictedRadius: 1.25,
    threePointRadius: 6.75,
    threePointCornerX: 6.6,
    centerCircleRadius: 1.8,
  },
};

export function createCustomCourtSpec(overrides?: Partial<CourtSpec>): CourtSpec {
  return {
    ...COURT_SPECS.FIBA,
    id: 'CUSTOM',
    name: 'Custom Court',
    shortName: 'Custom',
    description: 'User-defined court dimensions',
    ...overrides,
  };
}

export function getHoopPos(court: CourtSpec): Vec2 {
  return { x: 0, y: court.hoopFromBaseline };
}

/**
 * Computes the Y coordinate where the straight corner 3-point line meets the circular arc.
 */
export function getThreePointCornerJoinY(court: CourtSpec): number {
  if (court.threePointCornerX === null) return 0;
  const r = court.threePointRadius;
  const cx = Math.min(court.threePointCornerX, r - 0.01);
  const dy = Math.sqrt(Math.max(0, r * r - cx * cx));
  return court.hoopFromBaseline + dy;
}

/**
 * Returns true if the given court position (in meters) is behind the 3-point line.
 */
export function isThreePointer(pos: Vec2, court: CourtSpec): boolean {
  const hoop = getHoopPos(court);
  const dx = pos.x - hoop.x;
  const dy = pos.y - hoop.y;
  const dist = hypot(dx, dy);

  if (court.threePointCornerX !== null) {
    const joinY = getThreePointCornerJoinY(court);
    if (pos.y <= joinY) {
      return Math.abs(pos.x) >= court.threePointCornerX;
    }
  }
  return dist >= court.threePointRadius;
}

/**
 * Returns true if the position is inside the paint (key).
 */
export function isInPaint(pos: Vec2, court: CourtSpec): boolean {
  return Math.abs(pos.x) <= court.paintWidth / 2 && pos.y >= 0 && pos.y <= court.paintLength;
}

/**
 * Clamps a position safely inside the half-court boundaries.
 */
export function clampToCourt(pos: Vec2, court: CourtSpec, margin = 0.45): Vec2 {
  const halfW = court.width / 2 - margin;
  return {
    x: Math.max(-halfW, Math.min(halfW, pos.x)),
    y: Math.max(margin, Math.min(court.halfLength - margin, pos.y)),
  };
}

/**
 * Scales a position proportionally when switching between court standards in proportional mode.
 */
export function scalePosBetweenCourts(pos: Vec2, from: CourtSpec, to: CourtSpec): Vec2 {
  const nx = pos.x / (from.width / 2);
  const ny = pos.y / from.halfLength;
  return clampToCourt(
    {
      x: nx * (to.width / 2),
      y: ny * to.halfLength,
    },
    to
  );
}

export function formatDistance(meters: number, unit: 'm' | 'ft'): string {
  if (unit === 'ft') {
    const feet = meters * 3.28084;
    return `${feet.toFixed(1)} ft`;
  }
  return `${meters.toFixed(2)} m`;
}
