import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Plus,
  X,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { useSimStore } from '../store/useSimStore';
import { TRANSLATIONS, getStepDisplay } from '../i18n/translations';

const SPEEDS = [0.5, 1, 1.5, 2];

export const BottomControls: React.FC = () => {
  const {
    language,
    isPlaying,
    playbackSpeed,
    steps,
    activeStepIndex,
    simMode,
    world,
    togglePlay,
    play,
    resetSim,
    stepSim,
    setPlaybackSpeed,
    selectStep,
    addStep,
    deleteStep,
  } = useSimStore();

  const t = TRANSLATIONS[language];
  const latestEvent = world.events[world.events.length - 1];

  const phaseBadge =
    world.phase === 'setup'
      ? {
          label: t.phaseSetup(activeStepIndex + 1, steps.length),
          cls: 'bg-slate-700 text-slate-200',
        }
      : world.phase === 'scripted'
      ? {
          label: t.phaseRunning(world.currentStepIndex + 1, steps.length),
          cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
        }
      : world.phase === 'read_react'
      ? {
          label: t.phaseReadReact,
          cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
        }
      : { label: t.phaseFinished, cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };

  return (
    <footer className="flex shrink-0 flex-col border-t border-slate-800 bg-slate-900/95">
      {/* Multi-Step Action Chain Timeline */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-950/60 px-3 py-1.5">
        <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
          {t.sequence}
        </span>
        {steps.map((step, idx) => {
          const isCurrent =
            isPlaying && world.phase === 'scripted'
              ? world.currentStepIndex === idx
              : activeStepIndex === idx && world.phase !== 'read_react';
          const actionCount = Object.keys(step.actions).length;
          const disp = getStepDisplay(step, language);
          return (
            <React.Fragment key={step.id}>
              <div
                className={`group flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  isCurrent
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <button
                  onClick={() => selectStep(idx)}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{disp.name}</span>
                  {actionCount > 0 && (
                    <span className="rounded bg-slate-800/90 px-1 text-[10px] text-slate-400">
                      {actionCount}
                    </span>
                  )}
                </button>
                {steps.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteStep(idx);
                    }}
                    title={t.deleteStepTip}
                    className="ml-0.5 rounded p-0.5 text-slate-500 opacity-60 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            </React.Fragment>
          );
        })}

        <button
          onClick={addStep}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-700 bg-slate-900/60 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:border-sky-400 hover:bg-sky-500/10 transition cursor-pointer"
          title={t.addStepTip}
        >
          <Plus className="h-3.5 w-3.5" />
          {t.addStep}
        </button>

        {simMode === 'script_then_react' && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <div
              className={`flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                world.phase === 'read_react'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/40 text-emerald-400/70'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {t.readAndReact}
            </div>
          </>
        )}
      </div>

      {/* Main Transport Bar */}
      <div className="flex h-13 items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-2">
          <button
            onClick={togglePlay}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
              isPlaying
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isPlaying ? t.pause : world.phase === 'finished' ? t.replay : t.play}
          </button>

          {activeStepIndex > 0 && !isPlaying && (
            <button
              onClick={() => play(true)}
              className="flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              {t.playFromStep1}
            </button>
          )}

          <button
            onClick={() => stepSim(0.1)}
            disabled={isPlaying || world.phase === 'finished'}
            className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <StepForward className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.step}</span>
          </button>

          <button
            onClick={() => resetSim(true)}
            className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.reset}</span>
          </button>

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
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${phaseBadge.cls}`}
          >
            {phaseBadge.label}
          </span>
          <span className="truncate text-xs text-slate-300">
            {latestEvent?.text ?? t.ready}
          </span>
        </div>

        {/* Clock */}
        <div className="font-mono text-sm font-bold text-slate-200 tabular-nums">
          {world.time.toFixed(1)}s
        </div>
      </div>
    </footer>
  );
};
