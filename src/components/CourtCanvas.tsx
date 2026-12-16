import React, { useEffect, useRef, useState } from 'react';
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

export const CourtCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tfRef = useRef<CourtTransform | null>(null);

  const [hoveredPlayerId, setHoveredPlayerId] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 800, height: 640 });

  // Pointer interaction refs (for zero-latency 60fps dragging & drawing)
  const dragModeRef = useRef<'none' | 'move_player' | 'draw_route'>('none');
  const activePlayerIdRef = useRef<string | null>(null);
  const draftRouteRef = useRef<Vec2[] | null>(null);

  const store = useSimStore();

  // ResizeObserver for responsive full-bleed canvas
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

  // Main 60fps simulation & render loop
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
          const draftType =
            fresh.tool === 'draw_screen'
              ? 'screen'
              : fresh.tool === 'draw_pass'
              ? 'pass'
              : 'run';

          tfRef.current = renderCourtFrame(ctx, size.width, size.height, {
            court: fresh.court,
            world: fresh.world,
            configs: fresh.players,
            selectedPlayerId: fresh.selectedPlayerId,
            hoveredPlayerId,
            draftRoute: draftRouteRef.current,
            draftRouteType: draftType,
            draftFromPlayerId: activePlayerIdRef.current,
            showRoutes: fresh.showRoutes,
            showDefenseLinks: fresh.showDefenseLinks,
            showOpenness: fresh.showOpenness,
            showTrails: fresh.showTrails,
            showGrid: fresh.showGrid,
            unit: fresh.unit,
            isSimRunning: fresh.isPlaying,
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
    const tf = tfRef.current ?? computeCourtTransform(size.width, size.height, store.court);
    return screenToCourt(px, py, tf);
  };

  const findPlayerAt = (courtPos: Vec2, hitRadiusMeters = 0.65): string | null => {
    const players = useSimStore.getState().world.players;
    let closest: string | null = null;
    let bestD = hitRadiusMeters;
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
    if (!courtPos) return;

    const canvas = canvasRef.current;
    canvas?.setPointerCapture(e.pointerId);

    const s = useSimStore.getState();
    const hitId = findPlayerAt(courtPos, 0.72);

    if (s.tool === 'select') {
      if (hitId) {
        s.selectPlayer(hitId);
        // Pause and allow direct drag repositioning
        if (s.isPlaying) s.pause();
        dragModeRef.current = 'move_player';
        activePlayerIdRef.current = hitId;
      } else {
        s.selectPlayer(null);
      }
      return;
    }

    // Drawing tools: draw_run, draw_screen, draw_pass
    const sourceId = hitId ?? s.selectedPlayerId;
    if (!sourceId) return;

    const sourcePlayer = s.players.find((p) => p.id === sourceId);
    if (!sourcePlayer) return;

    s.selectPlayer(sourceId);
    if (s.isPlaying) s.pause();

    dragModeRef.current = 'draw_route';
    activePlayerIdRef.current = sourceId;
    draftRouteRef.current = [{ ...sourcePlayer.startPos }, clampToCourt(courtPos, s.court)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const courtPos = getCourtPosFromEvent(e);
    if (!courtPos) return;

    const s = useSimStore.getState();

    if (dragModeRef.current === 'none') {
      const hitId = findPlayerAt(courtPos, 0.65);
      if (hitId !== hoveredPlayerId) {
        setHoveredPlayerId(hitId);
      }
      return;
    }

    if (dragModeRef.current === 'move_player' && activePlayerIdRef.current) {
      s.movePlayerStartPos(activePlayerIdRef.current, courtPos);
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

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const s = useSimStore.getState();

    if (dragModeRef.current === 'draw_route' && activePlayerIdRef.current && draftRouteRef.current) {
      const fromId = activePlayerIdRef.current;
      const pts = draftRouteRef.current;

      if (s.tool === 'draw_pass') {
        const endPt = pts[pts.length - 1];
        const targetId = findPlayerAt(endPt, 1.15);
        if (targetId && targetId !== fromId) {
          s.setPlayerPass(fromId, targetId);
        }
      } else if (pts.length >= 2) {
        const smoothed = smoothRoute(pts, 0.35);
        s.setPlayerRoute(fromId, smoothed, s.tool === 'draw_screen');
      }
    }

    dragModeRef.current = 'none';
    activePlayerIdRef.current = null;
    draftRouteRef.current = null;
  };

  const cursorClass =
    store.tool === 'select'
      ? hoveredPlayerId
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-default'
      : 'cursor-crosshair';

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full w-full overflow-hidden bg-slate-950 select-none"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height, touchAction: 'none' }}
        className={`block ${cursorClass}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {/* Floating hint pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 backdrop-blur border border-slate-800">
        {store.tool === 'select' && (
          <span>Drag any player to reposition · Click to edit task</span>
        )}
        {store.tool === 'draw_run' && (
          <span className="text-amber-300">Drag from a player to draw their run route</span>
        )}
        {store.tool === 'draw_screen' && (
          <span className="text-orange-300">Drag from a player to draw a screen route</span>
        )}
        {store.tool === 'draw_pass' && (
          <span className="text-sky-300">Drag from passer to target teammate to link a pass</span>
        )}
      </div>
    </div>
  );
};
