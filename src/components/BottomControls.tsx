import React from 'react';
import { Play, Pause, RotateCcw, StepForward } from 'lucide-react';
import { useSimStore } from '../store/useSimStore';

const SPEEDS = [0.5, 1, 1.5, 2];

export const BottomControls: React.FC = () => {
  const {
    isPlaying,
    playbackSpeed,
    world,
    togglePlay,
    resetSim,
    stepSim,
    setPlaybackSpeed,
  } = useSimStore();

  const latestEvent = world.events[world.events.length - 1];

  const phaseBadge =
    world.phase === 'setup'
      ? { label: 'Setup', cls: 'bg-slate-700 text-slate-200' }
      : world.phase === 'scripted'
      ? { label: 'Scripted Play', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' }
      : world.phase === 'read_react'
      ? {
          label: 'Read & React AI',
          cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
        }
      : { label: 'Possession End', cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };

  return (
    <footer className="flex h-14 shrink-0 items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/95 px-4">
      {/* Transport Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={togglePlay}
          className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
            isPlaying
              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isPlaying ? 'Pause' : world.phase === 'finished' ? 'Replay' : 'Play'}
        </button>

        <button
          onClick={() => stepSim(0.1)}
          disabled={isPlaying || world.phase === 'finished'}
          title="Step forward 0.1s (great for teaching)"
          className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
        >
          <StepForward className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Step</span>
        </button>

        <button
          onClick={resetSim}
          title="Reset players to starting formation"
          className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        {/* Speed selector */}
        <div className="ml-1 flex items-center rounded-lg bg-slate-800 p-0.5 border border-slate-700/80">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setPlaybackSpeed(s)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                playbackSpeed === s
                  ? 'bg-slate-200 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Live Status Ticker */}
      <div className="hidden md:flex items-center gap-2.5 min-w-0 flex-1 justify-center">
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${phaseBadge.cls}`}>
          {phaseBadge.label}
        </span>
        <span className="truncate text-xs text-slate-300">
          {latestEvent?.text ?? 'Ready'}
        </span>
      </div>

      {/* Clock */}
      <div className="font-mono text-sm font-bold text-slate-200 tabular-nums">
        {world.time.toFixed(1)}s
      </div>
    </footer>
  );
};
