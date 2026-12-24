import React from 'react';
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { eventText } from '../i18n/gameText';
import { TRANSLATIONS } from '../i18n/translations';
import { useSimStore } from '../store/useSimStore';

const SPEEDS = [0.5, 1, 1.5, 2];

export const PlayBar: React.FC = () => {
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      isPlaying: st.isPlaying,
      playbackSpeed: st.playbackSpeed,
      stepCount: st.steps.length,
      activeStepIndex: st.activeStepIndex,
      phase: st.world.phase,
      clock: st.world.time.toFixed(1),
      event: st.world.events[st.world.events.length - 1],
      togglePlay: st.togglePlay,
      resetSim: st.resetSim,
      stepSim: st.stepSim,
      setPlaybackSpeed: st.setPlaybackSpeed,
    }))
  );
  const t = TRANSLATIONS[s.language];
  const finished = s.phase === 'finished';
  const phase = finished
    ? t.phaseFinished
    : s.phase === 'read_react'
    ? t.phaseFreestyle
    : t.phaseStep(s.activeStepIndex + 1, s.stepCount);
  const showEvent = s.event && s.event.key !== 'ready' && s.event.key !== 'step';
  const iconBtn =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 desk:h-10 desk:w-10';

  return (
    <footer className="area-play flex items-center gap-1 border-t border-slate-800 px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <button
        onClick={s.togglePlay}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 desk:h-10"
      >
        {s.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        {s.isPlaying ? t.pause : finished ? t.replay : t.play}
      </button>
      <button
        onClick={() => s.resetSim(true)}
        aria-label={t.restart}
        title={t.restart}
        className={iconBtn}
      >
        <RotateCcw className="h-4.5 w-4.5" />
      </button>
      <button
        onClick={() => s.stepSim(0.1)}
        disabled={s.isPlaying || finished}
        aria-label={t.frame}
        title={t.frame}
        className={`${iconBtn} max-[359px]:hidden`}
      >
        <StepForward className="h-4.5 w-4.5" />
      </button>
      <button
        onClick={() =>
          s.setPlaybackSpeed(SPEEDS[(SPEEDS.indexOf(s.playbackSpeed) + 1) % SPEEDS.length])
        }
        aria-label={`${t.playSpeed} ${s.playbackSpeed}x`}
        title={t.playSpeed}
        className={`${iconBtn} text-[13px] font-semibold`}
      >
        {s.playbackSpeed}x
      </button>

      <div className="ml-1 flex min-w-0 flex-1 flex-col items-end leading-tight desk:flex-row desk:items-center desk:justify-end desk:gap-3">
        <span className="text-[13px] font-medium whitespace-nowrap text-slate-200">
          {phase} <span className="tabular-nums text-slate-400">{s.clock}s</span>
        </span>
        <span className="max-w-full truncate text-xs text-slate-400 desk:order-first">
          {showEvent ? eventText(s.event, s.language) : ''}
        </span>
      </div>
    </footer>
  );
};
