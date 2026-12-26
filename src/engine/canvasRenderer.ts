import { actionText, resultText } from '../i18n/gameText';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import {
  CourtSpec,
  PlayerConfig,
  PlayerRuntime,
  PlayStep,
  SimWorld,
  UnitSystem,
  Vec2,
} from '../types/basketball';
import {
  formatDistance,
  getHoopPos,
  getThreePointCornerJoinY,
  isThreePointer,
} from '../data/courtSpecs';
import { dist } from './math';

export interface CourtTransform {
  scale: number; // px per meter
  originX: number; // canvas px of court x=0
  originY: number; // canvas px of court y=0 (baseline)
  courtLeftPx: number;
  courtTopPx: number;
  courtWidthPx: number;
  courtHeightPx: number;
}

export interface RenderOptions {
  court: CourtSpec;
  world: SimWorld;
  configs: PlayerConfig[];
  steps: PlayStep[];
  activeStepIndex: number;
  selectedPlayerId: string | null;
  hoveredPlayerId: string | null;
  draftRoute: Vec2[] | null;
  draftRouteType: 'run' | 'screen' | 'pass' | 'shot';
  draftFromPlayerId: string | null;
  showRoutes: boolean;
  showDefenseLinks: boolean;
  showOpenness: boolean;
  showTrails: boolean;
  showGrid: boolean;
  unit: UnitSystem;
  isSimRunning: boolean;
  /** Name every attacker's type, even on small courts */
  labelOffense?: boolean;
  language: Language;
  visibleLength?: number;
}

export function computeCourtTransform(
  canvasWidth: number,
  canvasHeight: number,
  court: CourtSpec,
  /** Meters from the baseline that must fit; less than the half-court crops the far end */
  visibleLength = court.halfLength
): CourtTransform {
  // Small screens give the space to the court rather than to margins
  const padX = canvasWidth < 640 ? 10 : 24;
  const padTop = padX;
  const padBottom = padX;
  const availW = Math.max(100, canvasWidth - padX * 2);
  const availH = Math.max(100, canvasHeight - padTop - padBottom);

  const shown = Math.min(visibleLength, court.halfLength);
  const scale = Math.min(availW / court.width, availH / shown);
  const courtWidthPx = court.width * scale;
  const courtHeightPx = court.halfLength * scale;
  const courtLeftPx = (canvasWidth - courtWidthPx) / 2;
  const courtTopPx = Math.max(padTop, (canvasHeight - courtHeightPx) / 2);

  // Baseline at the top (y = 0 at courtTopPx), half-court line at bottom (y = halfLength)
  return {
    scale,
    originX: courtLeftPx + courtWidthPx / 2,
    originY: courtTopPx,
    courtLeftPx,
    courtTopPx,
    courtWidthPx,
    courtHeightPx,
  };
}

export function courtToScreen(pos: Vec2, tf: CourtTransform): { x: number; y: number } {
  return {
    x: tf.originX + pos.x * tf.scale,
    y: tf.originY + pos.y * tf.scale,
  };
}

export function screenToCourt(px: number, py: number, tf: CourtTransform): Vec2 {
  return {
    x: (px - tf.originX) / tf.scale,
    y: (py - tf.originY) / tf.scale,
  };
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  size: number,
  color: string
) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - size * Math.cos(angle - Math.PI / 6), toY - size * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(toX - size * Math.cos(angle + Math.PI / 6), toY - size * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawScreenBar(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  barWidth: number,
  color: string
) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const perp = angle + Math.PI / 2;
  const half = barWidth / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(toX - Math.cos(perp) * half, toY - Math.sin(perp) * half);
  ctx.lineTo(toX + Math.cos(perp) * half, toY + Math.sin(perp) * half);
  ctx.stroke();
  ctx.restore();
}

function drawCourtSurface(
  ctx: CanvasRenderingContext2D,
  tf: CourtTransform,
  court: CourtSpec,
  showGrid: boolean
) {
  const { courtLeftPx, courtTopPx, courtWidthPx, courtHeightPx, scale } = tf;

  // Outer apron
  ctx.save();
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Subtle drop shadow under hardwood
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;

  // Court hardwood gradient (modern warm-slate tactical floor)
  const floorGrad = ctx.createLinearGradient(
    courtLeftPx,
    courtTopPx,
    courtLeftPx,
    courtTopPx + courtHeightPx
  );
  floorGrad.addColorStop(0, '#c89b66');
  floorGrad.addColorStop(0.5, '#be8f58');
  floorGrad.addColorStop(1, '#b5844d');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(courtLeftPx, courtTopPx, courtWidthPx, courtHeightPx);
  ctx.restore();

  // Subtle wood planks
  ctx.save();
  ctx.beginPath();
  ctx.rect(courtLeftPx, courtTopPx, courtWidthPx, courtHeightPx);
  ctx.clip();

  const plankStep = Math.max(12, scale * 0.55);
  ctx.strokeStyle = 'rgba(72, 42, 16, 0.09)';
  ctx.lineWidth = 1;
  for (let x = courtLeftPx; x <= courtLeftPx + courtWidthPx; x += plankStep) {
    ctx.beginPath();
    ctx.moveTo(x, courtTopPx);
    ctx.lineTo(x, courtTopPx + courtHeightPx);
    ctx.stroke();
  }

  // Optional 1-meter tactical grid
  if (showGrid) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1;
    const halfW = Math.floor(court.width / 2);
    for (let gx = -halfW; gx <= halfW; gx += 1) {
      const p = courtToScreen({ x: gx, y: 0 }, tf);
      ctx.beginPath();
      ctx.moveTo(p.x, courtTopPx);
      ctx.lineTo(p.x, courtTopPx + courtHeightPx);
      ctx.stroke();
    }
    for (let gy = 0; gy <= Math.ceil(court.halfLength); gy += 1) {
      const p = courtToScreen({ x: 0, y: gy }, tf);
      ctx.beginPath();
      ctx.moveTo(courtLeftPx, p.y);
      ctx.lineTo(courtLeftPx + courtWidthPx, p.y);
      ctx.stroke();
    }
  }

  // Paint / Key fill
  const paintLeft = courtToScreen({ x: -court.paintWidth / 2, y: 0 }, tf);
  const paintW = court.paintWidth * scale;
  const paintH = court.paintLength * scale;
  ctx.fillStyle = 'rgba(30, 58, 138, 0.34)';
  ctx.fillRect(paintLeft.x, paintLeft.y, paintW, paintH);

  // Court lines style
  const lineColor = 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = Math.max(1.8, scale * 0.055);

  // Outer boundary
  ctx.strokeRect(courtLeftPx, courtTopPx, courtWidthPx, courtHeightPx);

  // Paint outline
  ctx.strokeRect(paintLeft.x, paintLeft.y, paintW, paintH);

  // Free throw circle (solid outer half, dashed inner half)
  const ftCenter = courtToScreen({ x: 0, y: court.paintLength }, tf);
  const ftR = court.freeThrowRadius * scale;
  ctx.beginPath();
  ctx.arc(ftCenter.x, ftCenter.y, ftR, 0, Math.PI, false);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(ftCenter.x, ftCenter.y, ftR, Math.PI, Math.PI * 2, false);
  ctx.stroke();
  ctx.restore();

  // Restricted area arc
  const hoopScreen = courtToScreen(getHoopPos(court), tf);
  ctx.beginPath();
  ctx.arc(hoopScreen.x, hoopScreen.y, court.restrictedRadius * scale, 0, Math.PI, false);
  ctx.stroke();

  // 3-point line
  const r3 = court.threePointRadius * scale;
  if (court.threePointCornerX !== null) {
    const joinY = getThreePointCornerJoinY(court);
    const leftBase = courtToScreen({ x: -court.threePointCornerX, y: 0 }, tf);
    const leftJoin = courtToScreen({ x: -court.threePointCornerX, y: joinY }, tf);
    const rightBase = courtToScreen({ x: court.threePointCornerX, y: 0 }, tf);
    const rightJoin = courtToScreen({ x: court.threePointCornerX, y: joinY }, tf);

    // Left straight corner line
    ctx.beginPath();
    ctx.moveTo(leftBase.x, leftBase.y);
    ctx.lineTo(leftJoin.x, leftJoin.y);
    ctx.stroke();

    // Right straight corner line
    ctx.beginPath();
    ctx.moveTo(rightBase.x, rightBase.y);
    ctx.lineTo(rightJoin.x, rightJoin.y);
    ctx.stroke();

    // Arc connecting rightJoin -> leftJoin (going downward in screen Y, i.e., angle from right to left)
    const startAngle = Math.atan2(rightJoin.y - hoopScreen.y, rightJoin.x - hoopScreen.x);
    const endAngle = Math.atan2(leftJoin.y - hoopScreen.y, leftJoin.x - hoopScreen.x);
    ctx.beginPath();
    ctx.arc(hoopScreen.x, hoopScreen.y, r3, startAngle, endAngle, false);
    ctx.stroke();
  } else {
    // Pure arc (e.g. NFHS high school)
    const dy = -court.hoopFromBaseline;
    const dx = Math.sqrt(Math.max(0, court.threePointRadius ** 2 - dy * dy));
    const rightPt = courtToScreen({ x: dx, y: 0 }, tf);
    const leftPt = courtToScreen({ x: -dx, y: 0 }, tf);
    const startAngle = Math.atan2(rightPt.y - hoopScreen.y, rightPt.x - hoopScreen.x);
    const endAngle = Math.atan2(leftPt.y - hoopScreen.y, leftPt.x - hoopScreen.x);
    ctx.beginPath();
    ctx.arc(hoopScreen.x, hoopScreen.y, r3, startAngle, endAngle, false);
    ctx.stroke();
  }

  // Half-court center circle (top half visible inside half-court)
  const midCenter = courtToScreen({ x: 0, y: court.halfLength }, tf);
  ctx.beginPath();
  ctx.arc(midCenter.x, midCenter.y, court.centerCircleRadius * scale, Math.PI, Math.PI * 2, false);
  ctx.stroke();

  // Backboard
  const bbLeft = courtToScreen({ x: -court.backboardWidth / 2, y: court.backboardFromBaseline }, tf);
  const bbRight = courtToScreen({ x: court.backboardWidth / 2, y: court.backboardFromBaseline }, tf);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = Math.max(3, scale * 0.1);
  ctx.beginPath();
  ctx.moveTo(bbLeft.x, bbLeft.y);
  ctx.lineTo(bbRight.x, bbRight.y);
  ctx.stroke();

  // Rim & bracket
  const rimR = Math.max(6, 0.23 * scale);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = Math.max(2.5, scale * 0.08);
  ctx.beginPath();
  ctx.moveTo(hoopScreen.x, bbLeft.y);
  ctx.lineTo(hoopScreen.x, hoopScreen.y - rimR);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(hoopScreen.x, hoopScreen.y, rimR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(234, 88, 12, 0.2)';
  ctx.fill();
  ctx.stroke();

  // Subtle watermark of court standard
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.font = `700 ${Math.max(12, Math.round(scale * 0.42))}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${court.shortName} · ${court.width.toFixed(1)}m × ${court.halfLength.toFixed(1)}m`,
    courtLeftPx + courtWidthPx - 12,
    courtTopPx + courtHeightPx - 10
  );

  ctx.restore();
}

function drawWavyPath(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  amplitude = 3.2,
  wavelength = 12
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  let phase = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1) continue;
    const steps = Math.max(2, Math.ceil(segLen / 3));
    const nx = -dy / segLen;
    const ny = dx / segLen;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const d = t * segLen;
      const offset = Math.sin(((phase + d) / wavelength) * Math.PI * 2) * amplitude;
      const px = a.x + dx * t + nx * offset;
      const py = a.y + dy * t + ny * offset;
      ctx.lineTo(px, py);
    }
    phase += segLen;
  }
  ctx.stroke();
}

function drawStepRoutes(
  ctx: CanvasRenderingContext2D,
  tf: CourtTransform,
  configs: PlayerConfig[],
  steps: PlayStep[],
  court: CourtSpec,
  activeStepIndex: number,
  world: SimWorld,
  selectedPlayerId: string | null,
  isSimRunning: boolean
) {
  const playerMap = new Map(world.players.map((p) => [p.id, p]));
  const displayIdx = isSimRunning ? world.currentStepIndex : activeStepIndex;

  // 1. Faint ghost of previous step's routes for continuity
  if (displayIdx > 0 && !isSimRunning) {
    const prevStep = steps[displayIdx - 1];
    if (prevStep) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      for (const action of Object.values(prevStep.actions)) {
        if (action.route.length >= 2) {
          ctx.beginPath();
          const p0 = courtToScreen(action.route[0], tf);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < action.route.length; i++) {
            const pt = courtToScreen(action.route[i], tf);
            ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // 2. Active step's routes & passes
  const step = steps[displayIdx];
  if (!step) return;

  for (const cfg of configs) {
    const action = step.actions[cfg.id];
    if (!action) continue;
    const rt = playerMap.get(cfg.id);
    if (!rt) continue;

    const isSelected = cfg.id === selectedPlayerId;
    const alpha = isSimRunning ? 0.38 : isSelected ? 0.96 : 0.72;

    if (action.route.length >= 2) {
      const color =
        cfg.team === 'offense'
          ? `rgba(251, 191, 36, ${alpha})`
          : `rgba(56, 189, 248, ${alpha})`;

      const screenPts = action.route.map((pt) => courtToScreen(pt, tf));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = isSelected ? 3.2 : 2.3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (rt.hasBall) {
        drawWavyPath(ctx, screenPts, 3.0, 13);
      } else {
        ctx.beginPath();
        ctx.moveTo(screenPts[0].x, screenPts[0].y);
        for (let i = 1; i < screenPts.length; i++) {
          ctx.lineTo(screenPts[i].x, screenPts[i].y);
        }
        ctx.stroke();
      }

      const prev = screenPts[screenPts.length - 2];
      const end = screenPts[screenPts.length - 1];
      if (action.endsWithScreen) {
        drawScreenBar(ctx, prev.x, prev.y, end.x, end.y, 18, color);
      } else {
        drawArrowHead(ctx, prev.x, prev.y, end.x, end.y, 10, color);
      }

      // Small delay badge near midpoint if delayed
      if (action.delay && action.delay > 0 && !isSimRunning) {
        const mid = screenPts[Math.floor(screenPts.length / 2)];
        const tag = `+${action.delay.toFixed(1)}s`;
        ctx.font = '700 9px system-ui, sans-serif';
        const tw = ctx.measureText(tag).width + 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(mid.x - tw / 2, mid.y - 8, tw, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, mid.x, mid.y - 1);
      }
      ctx.restore();
    }

    // Scripted shot: a dotted arc from the shooting spot to the hoop
    if (action.shoot) {
      const from = courtToScreen(
        action.route.length >= 2 ? action.route[action.route.length - 1] : rt.pos,
        tf
      );
      const hoop = courtToScreen(getHoopPos(court), tf);
      const bend = Math.hypot(hoop.x - from.x, hoop.y - from.y) * 0.16;
      const peak = { x: (from.x + hoop.x) / 2, y: (from.y + hoop.y) / 2 - bend };
      const color = `rgba(74, 222, 128, ${alpha})`;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.setLineDash([1, 7]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(peak.x, peak.y, hoop.x, hoop.y);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowHead(ctx, peak.x, peak.y, hoop.x, hoop.y, 10, color);
      ctx.restore();
    }

    // Scripted pass arrow for this step
    if (action.passToId) {
      const targetAction = step.actions[action.passToId];
      const targetRt = playerMap.get(action.passToId);
      if (targetRt) {
        const fromPos =
          action.route.length >= 2 ? action.route[action.route.length - 1] : rt.pos;
        const toPos =
          targetAction?.route && targetAction.route.length >= 2
            ? targetAction.route[targetAction.route.length - 1]
            : targetRt.pos;
        const pFrom = courtToScreen(fromPos, tf);
        const pTo = courtToScreen(toPos, tf);

        ctx.save();
        ctx.strokeStyle = `rgba(248, 250, 252, ${alpha * 0.9})`;
        ctx.lineWidth = 2.1;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(pFrom.x, pFrom.y);
        ctx.lineTo(pTo.x, pTo.y);
        ctx.stroke();
        ctx.setLineDash([]);
        drawArrowHead(ctx, pFrom.x, pFrom.y, pTo.x, pTo.y, 9, `rgba(248, 250, 252, ${alpha})`);
        ctx.restore();
      }
    }
  }
}

function drawDraftRoute(
  ctx: CanvasRenderingContext2D,
  tf: CourtTransform,
  points: Vec2[],
  type: 'run' | 'screen' | 'pass' | 'shot'
) {
  if (points.length < 2) return;
  ctx.save();
  const color =
    type === 'pass'
      ? '#f8fafc'
      : type === 'screen'
      ? '#f97316'
      : type === 'shot'
      ? '#4ade80'
      : '#fde047';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === 'pass') {
    ctx.setLineDash([7, 5]);
  }
  ctx.beginPath();
  const p0 = courtToScreen(points[0], tf);
  ctx.moveTo(p0.x, p0.y);
  for (let i = 1; i < points.length; i++) {
    const pt = courtToScreen(points[i], tf);
    ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  const prev = courtToScreen(points[points.length - 2], tf);
  const end = courtToScreen(points[points.length - 1], tf);
  if (type === 'screen') {
    drawScreenBar(ctx, prev.x, prev.y, end.x, end.y, 20, color);
  } else {
    drawArrowHead(ctx, prev.x, prev.y, end.x, end.y, 11, color);
  }
  ctx.restore();
}

function drawTrails(ctx: CanvasRenderingContext2D, tf: CourtTransform, players: PlayerRuntime[]) {
  for (const p of players) {
    if (p.trail.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < p.trail.length; i++) {
      const frac = i / p.trail.length;
      const a = courtToScreen(p.trail[i - 1], tf);
      const b = courtToScreen(p.trail[i], tf);
      ctx.strokeStyle =
        p.team === 'offense'
          ? `rgba(245, 158, 11, ${frac * 0.42})`
          : `rgba(56, 189, 248, ${frac * 0.32})`;
      ctx.lineWidth = 2 + frac * 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawDefenseLinks(
  ctx: CanvasRenderingContext2D,
  tf: CourtTransform,
  players: PlayerRuntime[]
) {
  const map = new Map(players.map((p) => [p.id, p]));
  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1.4;
  for (const p of players) {
    if (p.team !== 'defense' || !p.defendTargetId) continue;
    const target = map.get(p.defendTargetId);
    if (!target) continue;
    const a = courtToScreen(p.pos, tf);
    const b = courtToScreen(target.pos, tf);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayers(
  ctx: CanvasRenderingContext2D,
  tf: CourtTransform,
  options: RenderOptions
) {
  const { world, selectedPlayerId, hoveredPlayerId, showOpenness, court, unit, language } = options;
  const compact = tf.scale < 32;
  const radius = Math.max(13, Math.min(22, tf.scale * 0.44));

  const types = new Map(options.configs.map((c) => [c.id, c.archetype]));

  for (const p of world.players) {
    const scr = courtToScreen(p.pos, tf);
    const isSelected = p.id === selectedPlayerId;
    const isHovered = p.id === hoveredPlayerId;

    // Openness halo for offensive players
    if (showOpenness && p.team === 'offense' && p.openness > 0.55) {
      const openAlpha = Math.min(0.6, (p.openness - 0.5) * 1.1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, radius + 9, 0, Math.PI * 2);
      ctx.strokeStyle =
        p.openness > 0.78
          ? `rgba(34, 197, 94, ${openAlpha})`
          : `rgba(250, 204, 21, ${openAlpha})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Selection ring
    if (isSelected || isHovered) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, radius + 5, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Facing indicator triangle
    ctx.save();
    const fx = scr.x + Math.cos(p.facing) * (radius + 4);
    const fy = scr.y + Math.sin(p.facing) * (radius + 4);
    ctx.fillStyle = p.team === 'offense' ? '#fef3c7' : '#e0f2fe';
    ctx.beginPath();
    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Player disc
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(scr.x, scr.y, radius, 0, Math.PI * 2);
    if (p.team === 'offense') {
      ctx.fillStyle = p.hasBall ? '#ea580c' : '#d97706';
    } else {
      ctx.fillStyle = '#0284c7';
    }
    ctx.fill();
    ctx.restore();

    // Outer border
    ctx.save();
    ctx.beginPath();
    ctx.arc(scr.x, scr.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = p.hasBall
      ? '#fef08a'
      : p.isScreening
      ? '#fb923c'
      : 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = p.hasBall || p.isScreening ? 2.8 : 1.8;
    ctx.stroke();
    ctx.restore();

    // Jersey number / position
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(radius * 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.position, scr.x, scr.y + 0.5);
    ctx.restore();

    // Status pill under player (when active or selected)
    // On small courts only the ones that matter are labelled, so players stay readable
    // Before play starts, show who the special players are
    const type = world.phase === 'setup' ? types.get(p.id) : undefined;
    const label = type
      ? TRANSLATIONS[language].archetypes[type]?.label
      : actionText(p.actionLabel, language);
    // Defenders stand between their player and the hoop, so their type goes above them
    const typeAbove = !!type && p.team === 'defense';
    const mustLabel = options.labelOffense && type && p.team === 'offense';
    if (label && (!compact || mustLabel || isSelected || p.hasBall || p.isScreening)) {
      ctx.save();
      ctx.font = '600 10px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 10;
      const bx = scr.x - w / 2;
      const by = typeAbove ? scr.y - radius - 22 : scr.y + radius + 5;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(bx, by, w, 16, 4);
      ctx.fill();
      ctx.fillStyle = p.inReadReact ? '#86efac' : '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, scr.x, by + 8.5);
      ctx.restore();
    }

    // Distance to hoop tooltip for selected player
    if (isSelected && !compact) {
      const d = dist(p.pos, getHoopPos(court));
      const zoneTag = isThreePointer(p.pos, court) ? '3PT' : '2PT';
      const tip = `${formatDistance(d, unit)} · ${zoneTag}`;
      ctx.save();
      ctx.font = '600 10px system-ui, sans-serif';
      const tw = ctx.measureText(tip).width + 12;
      const tx = scr.x - tw / 2;
      const ty = scr.y - radius - (typeAbove ? 41 : 22);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, 17, 4);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tip, scr.x, ty + 8.5);
      ctx.restore();
    }
  }
}

function drawBall(ctx: CanvasRenderingContext2D, tf: CourtTransform, world: SimWorld) {
  const { ball } = world;
  const scr = courtToScreen(ball.pos, tf);
  const baseR = Math.max(6.5, Math.min(9.5, tf.scale * 0.19));
  const liftScale = 1 + Math.min(0.65, ball.z * 0.16);
  const r = baseR * liftScale;

  // Ground shadow
  if (ball.z > 0.05) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(scr.x + ball.z * 3, scr.y + ball.z * 4 + 3, baseR * 0.9, baseR * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Basketball sphere
  ctx.save();
  const grad = ctx.createRadialGradient(scr.x - r * 0.3, scr.y - r * 0.3, r * 0.15, scr.x, scr.y, r);
  grad.addColorStop(0, '#fb923c');
  grad.addColorStop(0.65, '#ea580c');
  grad.addColorStop(1, '#9a3412');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(scr.x, scr.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Seam lines
  ctx.strokeStyle = 'rgba(30, 15, 5, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(scr.x - r, scr.y);
  ctx.lineTo(scr.x + r, scr.y);
  ctx.moveTo(scr.x, scr.y - r);
  ctx.lineTo(scr.x, scr.y + r);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(scr.x, scr.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function renderCourtFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: RenderOptions
): CourtTransform {
  const tf = computeCourtTransform(width, height, options.court, options.visibleLength);

  drawCourtSurface(ctx, tf, options.court, options.showGrid);

  if (options.showTrails) {
    drawTrails(ctx, tf, options.world.players);
  }
  if (options.showDefenseLinks) {
    drawDefenseLinks(ctx, tf, options.world.players);
  }
  if (options.showRoutes) {
    drawStepRoutes(
      ctx,
      tf,
      options.configs,
      options.steps,
      options.court,
      options.activeStepIndex,
      options.world,
      options.selectedPlayerId,
      options.isSimRunning
    );
  }
  if (options.draftRoute && options.draftRoute.length >= 2) {
    drawDraftRoute(ctx, tf, options.draftRoute, options.draftRouteType);
  }

  drawPlayers(ctx, tf, options);
  drawBall(ctx, tf, options.world);

  // Score result banner on canvas when possession finishes
  const text = resultText(options.world, options.language);
  if (text) {
    const made = options.world.scoreResult?.made ?? false;
    ctx.save();
    ctx.font = '800 14px system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 28;
    const x = width / 2 - tw / 2;
    const y = tf.courtTopPx + 14;
    ctx.fillStyle = made ? 'rgba(22, 163, 74, 0.92)' : 'rgba(220, 38, 38, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, tw, 30, 999);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, y + 15.5);
    ctx.restore();
  }

  return tf;
}
