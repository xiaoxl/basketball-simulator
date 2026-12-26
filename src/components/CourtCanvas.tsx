import React, { useEffect, useRef, useState } from 'react';
import { DuelPhase, useDuelStore } from '../store/useDuelStore';
import { useSimStore } from '../store/useSimStore';
import {
  CourtTransform,
  computeCourtTransform,
  renderCourtFrame,
  screenToCourt,
} from '../engine/canvasRenderer';
import { dist, smoothRoute } from '../engine/math';
import { Vec2 } from '../types/basketball';
import { clampToCourt } from '../data/courtSpecs';

/** Whose players may be touched: everyone in practice, your own side while planning a match. */
function editableTeam(phase: DuelPhase | null): 'all' | 'offense' | 'defense' | 'none' {
  if (phase === null) return 'all';
  return phase === 'offense' || phase === 'defense' ? phase : 'none';
}

export const CourtCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tfRef = useRef<CourtTransform | null>(null);

  const [hoveredPlayerId, setHoveredPlayerId] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 800, height: 640 });

  const dragModeRef = useRef<'none' | 'move_player' | 'draw_route'>('none');
  const activePlayerIdRef = useRef<string | null>(null);
  const draftRouteRef = useRef<Vec2[] | null>(null);

  const tool = useSimStore((s) => s.tool);
  /** On phones the open panel leaves little height: crop the backcourt nobody is using. */
  const visibleLengthRef = useRef<number | undefined>(undefined);
  const pressRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = useSimStore.getState();
      if (s.isPlaying) {
        s.stepSim(dt);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.floor(size.width * dpr);
        const targetH = Math.floor(size.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          const fresh = useSimStore.getState();
          if (dragModeRef.current === 'none') {
            // Held still during a drag so the court does not rescale under the finger
            const farthest = Math.max(...fresh.world.players.map((p) => p.pos.y));
            visibleLengthRef.current =
              fresh.panelOpen && size.height < 420 ? Math.max(10, farthest + 0.8) : undefined;
          }
          const duelPhase = useDuelStore.getState().phase;
          const draftType =
            fresh.tool === 'draw_screen'
              ? 'screen'
              : fresh.tool === 'draw_pass'
              ? 'pass'
              : fresh.tool === 'draw_shot'
              ? 'shot'
              : 'run';

          tfRef.current = renderCourtFrame(ctx, size.width, size.height, {
            court: fresh.court,
            world: fresh.world,
            configs: fresh.players,
            steps: fresh.steps,
            activeStepIndex: fresh.activeStepIndex,
            selectedPlayerId: fresh.selectedPlayerId,
            hoveredPlayerId,
            draftRoute: draftRouteRef.current,
            draftRouteType: draftType,
            draftFromPlayerId: activePlayerIdRef.current,
            // The play stays secret until the possession is over
            showRoutes:
              duelPhase === null || duelPhase === 'offense'
                ? fresh.showRoutes
                : ['result', 'review', 'reviewing'].includes(duelPhase),
            labelOffense: duelPhase === 'defense',
            showDefenseLinks: fresh.showDefenseLinks,
            showOpenness: fresh.showOpenness,
            showTrails: fresh.showTrails,
            showGrid: fresh.showGrid,
            unit: fresh.unit,
            isSimRunning: fresh.isPlaying,
            language: fresh.language,
            visibleLength: visibleLengthRef.current,
          });
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [size, hoveredPlayerId]);

  const getCourtPosFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const tf = tfRef.current ?? computeCourtTransform(size.width, size.height, useSimStore.getState().court);
    return screenToCourt(px, py, tf);
  };

  /** Finds the closest player. Small courts get a hit area no smaller than a fingertip. */
  const findPlayerAt = (
    courtPos: Vec2,
    radiusMeters = 0.65,
    offenseOnly = false
  ): string | null => {
    const team = editableTeam(useDuelStore.getState().phase);
    const players = useSimStore
      .getState()
      .world.players.filter(
        (p) => (!offenseOnly || p.team === 'offense') && (team === 'all' || p.team === team)
      );
    let closest: string | null = null;
    let bestD = Math.max(radiusMeters, 24 / (tfRef.current?.scale ?? 40));
    for (const p of players) {
      const d = dist(p.pos, courtPos);
      if (d < bestD) {
        bestD = d;
        closest = p.id;
      }
    }
    return closest;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const courtPos = getCourtPosFromEvent(e);
    if (!courtPos || editableTeam(useDuelStore.getState().phase) === 'none') return;

    const canvas = canvasRef.current;
    if (!e.isPrimary) return; // ignore extra fingers
    canvas?.setPointerCapture(e.pointerId);
    pressRef.current = { x: e.clientX, y: e.clientY };

    const s = useSimStore.getState();
    const offenseOnly = s.tool === 'draw_pass' || s.tool === 'draw_shot';
    const hitId = findPlayerAt(courtPos, 0.72, offenseOnly);

    if (s.tool === 'select') {
      if (hitId) {
        s.selectPlayer(hitId);
        if (s.isPlaying) s.pause();
        dragModeRef.current = 'move_player';
        activePlayerIdRef.current = hitId;
      } else {
        s.selectPlayer(null);
        s.closePanel();
      }
      return;
    }

    const sourceId = hitId ?? s.selectedPlayerId;
    if (!sourceId) return;

    const sourceRt = s.world.players.find((p) => p.id === sourceId);
    if (!sourceRt) return;
    if (offenseOnly && sourceRt.team !== 'offense') return;

    s.selectPlayer(sourceId);
    if (s.isPlaying) s.pause();

    dragModeRef.current = 'draw_route';
    activePlayerIdRef.current = sourceId;
    draftRouteRef.current = [{ ...sourceRt.pos }, clampToCourt(courtPos, s.court)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const courtPos = getCourtPosFromEvent(e);
    if (!courtPos) return;

    const s = useSimStore.getState();
    if (!e.isPrimary) return;

    if (dragModeRef.current === 'none') {
      if (e.pointerType === 'touch') return;
      const hitId = findPlayerAt(courtPos, 0.65);
      if (hitId !== hoveredPlayerId) {
        setHoveredPlayerId(hitId);
      }
      return;
    }

    if (dragModeRef.current === 'move_player' && activePlayerIdRef.current) {
      // A tap always wobbles a little; only a real drag moves the player
      const press = pressRef.current;
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) return;
      pressRef.current = null;
      s.movePlayerInActiveStep(activePlayerIdRef.current, courtPos);
      return;
    }

    if (dragModeRef.current === 'draw_route' && draftRouteRef.current) {
      const clamped = clampToCourt(courtPos, s.court);
      const last = draftRouteRef.current[draftRouteRef.current.length - 1];
      if (!last || dist(last, clamped) > 0.18) {
        draftRouteRef.current = [...draftRouteRef.current, clamped];
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>, finished: boolean) => {
    if (!e.isPrimary) return;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const s = useSimStore.getState();
    const press = pressRef.current;
    const tapped = !!press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8;

    if (finished && dragModeRef.current === 'move_player' && pressRef.current) {
      s.openPanel('player'); // tapped, not dragged
    }
    pressRef.current = null;

    if (finished && dragModeRef.current === 'draw_route' && activePlayerIdRef.current && draftRouteRef.current) {
      const fromId = activePlayerIdRef.current;
      const pts = draftRouteRef.current;

      if (s.tool === 'draw_pass') {
        const endPt = pts[pts.length - 1];
        const targetId = findPlayerAt(endPt, 1.15, true);
        if (targetId && targetId !== fromId) {
          s.setStepPlayerPass(fromId, targetId);
        }
      } else if (s.tool === 'draw_shot') {
        if (tapped && findPlayerAt(pts[1], 0.72, true) === fromId) {
          // Tapped the player: shoot from here, or take the shot back
          s.setStepPlayerShot(fromId, !s.steps[s.activeStepIndex]?.actions[fromId]?.shoot);
        } else {
          s.setStepPlayerShot(fromId, true, smoothRoute(pts, 0.35));
        }
      } else if (pts.length >= 2) {
        const smoothed = smoothRoute(pts, 0.35);
        s.setStepPlayerRoute(fromId, smoothed, s.tool === 'draw_screen');
      }
    }

    dragModeRef.current = 'none';
    activePlayerIdRef.current = null;
    draftRouteRef.current = null;
  };

  const cursorClass =
    tool === 'select'
      ? hoveredPlayerId
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-default'
      : 'cursor-crosshair';

  return (
    <div ref={containerRef} className="area-court relative min-h-0 min-w-0 overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height, touchAction: 'none' }}
        className={`absolute inset-0 block ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => handlePointerUp(e, true)}
        onPointerCancel={(e) => handlePointerUp(e, false)}
      />
    </div>
  );
};
