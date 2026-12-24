import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { eventText } from '../../i18n/gameText';
import { getStepDisplay, TRANSLATIONS } from '../../i18n/translations';
import { useSimStore } from '../../store/useSimStore';
import { SimEvent, SimMode } from '../../types/basketball';
import { Section, Segmented } from '../ui';

const EVENT_COLORS: Partial<Record<SimEvent['type'], string>> = {
  shot_make: 'text-emerald-300',
  shot_miss: 'text-rose-300',
  turnover: 'text-rose-300',
};

export const StepsPanel: React.FC = () => {
  const { language, steps, activeStepIndex, simMode, setSimMode, selectStep, updateStepMeta } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      steps: s.steps,
      activeStepIndex: s.activeStepIndex,
      simMode: s.simMode,
      setSimMode: s.setSimMode,
      selectStep: s.selectStep,
      updateStepMeta: s.updateStepMeta,
    }))
  );
  const t = TRANSLATIONS[language];

  return (
    <div className="space-y-4">
      {/* Desktop has this next to the step list */}
      <div className="desk:hidden">
        <Section title={t.afterTip}>
          <Segmented<SimMode>
            options={[
              { id: 'script_then_react', label: t.afterFreestyle },
              { id: 'teaching_script', label: t.afterStop },
            ]}
            value={simMode}
            onChange={setSimMode}
          />
        </Section>
      </div>
      <ol className="space-y-2">
        {steps.map((step, idx) => {
          const { name, note } = getStepDisplay(step, language);
          return (
            <li
              // By position: editing a preset step changes its id, which must not drop focus
              key={idx}
              onFocus={() => idx !== activeStepIndex && selectStep(idx)}
              className={`rounded-xl p-3 ${
                idx === activeStepIndex ? 'bg-slate-800' : 'bg-slate-800/40'
              }`}
            >
              <input
                aria-label={t.tabSteps}
                value={name}
                onChange={(e) => updateStepMeta(idx, { name: e.target.value, note })}
                className="w-full bg-transparent text-[13px] font-semibold text-slate-100"
              />
              <textarea
                aria-label={t.notePlaceholder}
                rows={2}
                value={note}
                onChange={(e) => updateStepMeta(idx, { name, note: e.target.value })}
                placeholder={t.notePlaceholder}
                className="mt-1 field-sizing-content w-full resize-none bg-transparent text-xs leading-relaxed text-slate-300"
              />
            </li>
          );
        })}
      </ol>
      <EventLog />
    </div>
  );
};

const EventLog: React.FC = () => {
  const language = useSimStore((s) => s.language);
  const events = useSimStore((s) => s.world.events);
  // The engine appends in place, so watch the newest event to know when to redraw
  useSimStore((s) => s.world.events[s.world.events.length - 1]);
  return (
    <Section title={TRANSLATIONS[language].log}>
      <ul className="space-y-1 text-xs">
        {[...events].reverse().map((ev, i) => (
          <li key={events.length - i} className="flex gap-2">
            <span className="w-9 shrink-0 tabular-nums text-slate-500">{ev.time.toFixed(1)}s</span>
            <span className={EVENT_COLORS[ev.type] ?? 'text-slate-300'}>
              {eventText(ev, language)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
};
