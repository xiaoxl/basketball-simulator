import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, Move, Plus, Route, ShieldAlert, Target, Trash2, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { findShotStep } from '../engine/simulation';
import { getStepDisplay, TRANSLATIONS } from '../i18n/translations';
import { useDuelStore } from '../store/useDuelStore';
import { useSimStore } from '../store/useSimStore';
import { InteractionTool } from '../types/basketball';

/** Drawing tools and the step timeline. On phones the settings panel takes its place. */
export const EditDock: React.FC = () => {
  const inDuel = useDuelStore((st) => st.phase !== null);
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      tool: st.tool,
      steps: st.steps,
      players: st.players,
      ballHolderId: st.ballHolderId,
      activeStepIndex: st.activeStepIndex,
      simMode: st.simMode,
      phase: st.world.phase,
      isPlaying: st.isPlaying,
      panelOpen: st.panelOpen,
      setTool: st.setTool,
      clearActiveStepActions: st.clearActiveStepActions,
      selectStep: st.selectStep,
      addStep: st.addStep,
      deleteStep: st.deleteStep,
      setSimMode: st.setSimMode,
    }))
  );
  const t = TRANSLATIONS[s.language];
  const stepsRef = useRef<HTMLDivElement | null>(null);

  const tools: { id: InteractionTool; label: string; hint: string; icon: typeof Move }[] = [
    { id: 'select', label: t.toolMove, hint: t.hintMove, icon: Move },
    { id: 'draw_run', label: t.toolRoute, hint: t.hintRoute, icon: Route },
    { id: 'draw_screen', label: t.toolScreen, hint: t.hintScreen, icon: ShieldAlert },
    { id: 'draw_pass', label: t.toolPass, hint: t.hintPass, icon: ArrowUpRight },
    { id: 'draw_shot', label: t.toolShot, hint: t.hintShot, icon: Target },
  ];

  // Keep the current step in view as the play advances
  useEffect(() => {
    const strip = stepsRef.current;
    const chip = strip?.querySelector<HTMLElement>('[data-active="true"]');
    if (strip && chip) {
      strip.scrollTo({ left: chip.offsetLeft - strip.offsetLeft - 48, behavior: 'smooth' });
    }
  }, [s.activeStepIndex, s.steps.length, s.panelOpen]);

  // A shot ends the play, so any steps after it are shown as unused
  const shotStep = findShotStep(s.steps, s.ballHolderId, (id) =>
    s.players.some((p) => p.id === id && p.team === 'offense')
  );
  const lastStep = shotStep < 0 ? s.steps.length - 1 : shotStep;

  const freestyle = s.simMode === 'script_then_react';
  const activeStep = s.steps[s.activeStepIndex];
  const note = activeStep ? getStepDisplay(activeStep, s.language).note : '';
  const hint = tools.find((x) => x.id === s.tool)?.hint ?? '';
  const running = s.isPlaying || (s.phase !== 'setup' && s.phase !== 'finished');

  return (
    <section
      className={`area-main min-w-0 flex-col gap-2 border-t border-slate-800 px-3 py-2 side:justify-end side:border-t-0 desk:area-edit desk:flex ${
        s.panelOpen ? 'hidden' : 'flex'
      }`}
    >
      <p className="line-clamp-2 flex h-8 items-center text-xs leading-4 text-slate-400 desk:h-5">
        <span className="line-clamp-2 desk:line-clamp-1">{running && note ? note : hint}</span>
      </p>

      <div className="flex min-w-0 flex-col gap-2 desk:flex-row desk:gap-4">
        <div className={`flex shrink-0 gap-1 ${s.isPlaying ? 'short:hidden' : ''}`}>
          {tools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => s.setTool(id)}
              aria-pressed={s.tool === id}
              className={`flex h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] leading-none font-medium whitespace-nowrap transition desk:h-9 desk:flex-row desk:gap-1 desk:px-3 desk:text-[13px] ${
                s.tool === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </button>
          ))}
          <button
            onClick={s.clearActiveStepActions}
            disabled={!activeStep || Object.keys(activeStep.actions).length === 0}
            aria-label={t.toolClear}
            title={t.toolClear}
            className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-30 desk:h-9 desk:w-9"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div ref={stepsRef} className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {s.steps.map((step, idx) => {
            const active = idx === s.activeStepIndex && s.phase !== 'read_react';
            return (
              <div
                key={step.id}
                data-active={idx === s.activeStepIndex}
                title={idx > lastStep ? t.shotEndsPlay : undefined}
                className={`flex h-10 shrink-0 items-center rounded-lg text-[13px] font-medium desk:h-9 ${
                  active ? 'bg-slate-700 text-white' : 'bg-slate-800/70 text-slate-400'
                } ${idx > lastStep ? 'opacity-45' : ''}`}
              >
                <button
                  onClick={() => s.selectStep(idx)}
                  aria-current={active ? 'step' : undefined}
                  className="h-full px-3 whitespace-nowrap"
                >
                  {getStepDisplay(step, s.language).name}
                </button>
                {active && s.steps.length > 1 && !s.isPlaying && (
                  <button
                    onClick={() => s.deleteStep(idx)}
                    aria-label={t.deleteStep}
                    title={t.deleteStep}
                    className="flex h-full w-9 items-center justify-center text-slate-400 hover:text-rose-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={s.addStep}
            className="flex h-10 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-amber-300 hover:bg-slate-800 desk:h-9"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {t.addStep}
          </button>
          <button
            onClick={() => s.setSimMode(freestyle ? 'teaching_script' : 'script_then_react')}
            title={t.afterTip}
            className={`hidden h-9 shrink-0 rounded-lg border px-3 text-[13px] font-medium whitespace-nowrap ${inDuel ? '' : 'desk:block'} ${
              s.phase === 'read_react'
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                : freestyle
                ? 'border-slate-700 text-emerald-300'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {freestyle ? t.afterFreestyle : t.afterStop}
          </button>
        </div>
      </div>
    </section>
  );
};
