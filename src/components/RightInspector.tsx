import React, { useState } from 'react';
import {
  User,
  Shield,
  GraduationCap,
  CircleDot,
  Trash2,
  Sliders,
  Clock,
} from 'lucide-react';
import { useSimStore } from '../store/useSimStore';
import {
  DefenseScheme,
  OffenseTask,
  PlayerTraits,
  ScreenDefense,
  SimMode,
} from '../types/basketball';
import { getStepStartSnapshot, resolvePassChain } from '../engine/simulation';
import { resolveTraits } from '../engine/traits';
import { TRANSLATIONS, getStepDisplay } from '../i18n/translations';

const OFFENSE_TASK_IDS: OffenseTask[] = [
  'ball_handler',
  'screener_roll',
  'screener_pop',
  'spot_up',
  'cutter',
  'post_up',
  'freestyle',
];

const DEFENSE_SCHEME_IDS: DefenseScheme[] = [
  'man_to_man',
  'zone_2_3',
  'zone_3_2',
  'box_and_1',
];

const SCREEN_DEFENSE_IDS: ScreenDefense[] = [
  'drop',
  'switch',
  'fight_over',
  'go_under',
  'hedge',
];

const OFFENSE_ABILITIES: (keyof PlayerTraits)[] = ['finishing', 'passing', 'handling'];
const DEFENSE_ABILITIES: (keyof PlayerTraits)[] = ['defense'];
const SHOT_HABITS: (keyof PlayerTraits)[] = ['shotPriority', 'shotTendency'];

const AbilitySlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Defaults to the value on a 0-100 scale */
  display?: string;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step = 0.01, display, onChange }) => (
  <label className="block">
    <span className="flex justify-between text-xs mb-1">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono text-slate-200">{display ?? Math.round(value * 100)}</span>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full accent-amber-400"
    />
  </label>
);

export const RightInspector: React.FC = () => {
  const [tab, setTab] = useState<'player' | 'tactics' | 'coach'>('player');
  const {
    language,
    court,
    players,
    steps,
    activeStepIndex,
    selectedPlayerId,
    ballHolderId,
    defenseScheme,
    screenDefense,
    simMode,
    world,
    selectPlayer,
    selectStep,
    updateStepMeta,
    setPlayerTask,
    updatePlayer,
    setStepPlayerPass,
    setStepPlayerDelay,
    clearStepPlayerAction,
    setBallHolder,
    setDefenseScheme,
    setScreenDefense,
    setSimMode,
    updateCustomCourt,
  } = useSimStore();

  const t = TRANSLATIONS[language];
  const selected = players.find((p) => p.id === selectedPlayerId) ?? players[0];
  const offensePlayers = players.filter((p) => p.team === 'offense');
  const activeStep = steps[activeStepIndex];
  const activeStepDisplay = activeStep ? getStepDisplay(activeStep, language) : null;
  const stepAction = selected && activeStep ? activeStep.actions[selected.id] : undefined;
  const traitSlider = (key: keyof PlayerTraits) => (
    <AbilitySlider
      key={key}
      label={t.traits[key]}
      min={SHOT_HABITS.includes(key) ? 0 : 0.3}
      max={SHOT_HABITS.includes(key) ? 1 : 0.99}
      value={resolveTraits(selected)[key]}
      onChange={(v) => updatePlayer(selected.id, { traits: { ...selected.traits, [key]: v } })}
    />
  );
  const passWillBeSkipped =
    Boolean(stepAction?.passToId) &&
    !resolvePassChain(
      getStepStartSnapshot(players, steps, ballHolderId, activeStepIndex, court).ballHolderId,
      activeStep.actions,
      (id) => offensePlayers.some((p) => p.id === id)
    ).passers.includes(selected.id);

  return (
    <aside className="flex w-76 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800 text-xs font-semibold">
        <button
          onClick={() => setTab('player')}
          className={`flex items-center justify-center gap-1.5 py-2.5 transition cursor-pointer ${
            tab === 'player'
              ? 'border-b-2 border-amber-400 text-amber-300 bg-slate-800/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          {t.tabPlayer}
        </button>
        <button
          onClick={() => setTab('tactics')}
          className={`flex items-center justify-center gap-1.5 py-2.5 transition cursor-pointer ${
            tab === 'tactics'
              ? 'border-b-2 border-sky-400 text-sky-300 bg-slate-800/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          {t.tabTactics}
        </button>
        <button
          onClick={() => setTab('coach')}
          className={`flex items-center justify-center gap-1.5 py-2.5 transition cursor-pointer ${
            tab === 'coach'
              ? 'border-b-2 border-emerald-400 text-emerald-300 bg-slate-800/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          {t.tabSteps}
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'player' && selected && (
          <>
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.selectPlayer}
              </div>
              <div className="grid grid-cols-5 gap-1">
                {players.map((p) => {
                  const isSel = p.id === selected.id;
                  const isOff = p.team === 'offense';
                  return (
                    <button
                      key={p.id}
                      onClick={() => selectPlayer(p.id)}
                      className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer border ${
                        isSel
                          ? isOff
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-sky-500 text-slate-950 border-sky-300'
                          : isOff
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
                          : 'bg-sky-500/10 text-sky-300 border-sky-500/25 hover:bg-sky-500/20'
                      }`}
                    >
                      {isOff ? 'O' : 'D'}-{p.position}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-800/70 p-2.5 border border-slate-700/70">
              <div>
                <div className="text-sm font-bold text-slate-100">
                  {selected.team === 'offense' ? t.offense : t.defense} · {selected.position} (#
                  {selected.number})
                </div>
                <div className="text-[11px] text-slate-400">
                  {t.editing}: <span className="text-amber-300">{activeStepDisplay?.name}</span>
                </div>
              </div>
              {selected.team === 'offense' && (
                <button
                  onClick={() => setBallHolder(selected.id)}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    ballHolderId === selected.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  <CircleDot className="h-3.5 w-3.5" />
                  {ballHolderId === selected.id ? t.startBall : t.giveBall}
                </button>
              )}
            </div>

            {selected.team === 'offense' && activeStep && activeStepDisplay && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    {t.actionIn} {activeStepDisplay.name}
                  </span>
                  {stepAction && (
                    <button
                      onClick={() => clearStepPlayerAction(selected.id)}
                      className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t.clear}
                    </button>
                  )}
                </div>

                <div className="text-[11px] text-slate-300">
                  {t.routeLabel}:{' '}
                  <strong className="text-slate-100">
                    {stepAction?.route && stepAction.route.length >= 2
                      ? `${stepAction.route.length} ${t.pts}${stepAction.endsWithScreen ? ` · ${t.endsWithScreen}` : ''}`
                      : t.noRouteHint}
                  </strong>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.passTargetLabel}
                  </label>
                  <select
                    value={stepAction?.passToId ?? ''}
                    onChange={(e) =>
                      setStepPlayerPass(selected.id, e.target.value || undefined)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="">{t.noScriptedPass}</option>
                    {offensePlayers
                      .filter((o) => o.id !== selected.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {t.leadPassTo(o.position, o.number)}
                        </option>
                      ))}
                  </select>
                  {passWillBeSkipped && (
                    <p className="mt-1 text-[10px] text-rose-300">{t.passNoBallHint}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="flex items-center gap-1 text-slate-400">
                      <Clock className="h-3 w-3" />
                      {t.startDelay}
                    </span>
                    <span className="font-mono text-amber-300">
                      {(stepAction?.delay ?? 0).toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2.0}
                    step={0.05}
                    value={stepAction?.delay ?? 0}
                    onChange={(e) =>
                      setStepPlayerDelay(selected.id, parseFloat(e.target.value))
                    }
                    className="w-full accent-amber-400"
                  />
                  <div className="text-[10px] text-slate-500">{t.startDelayHint}</div>
                </div>
              </div>
            )}

            {selected.team === 'offense' ? (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t.readReactRole}
                </label>
                <div className="space-y-1">
                  {OFFENSE_TASK_IDS.map((taskId) => {
                    const active = selected.offenseTask === taskId;
                    const taskInfo = t.offenseTasks[taskId];
                    return (
                      <button
                        key={taskId}
                        onClick={() => setPlayerTask(selected.id, taskId)}
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                            : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold">{taskInfo.label}</div>
                        <div className="text-[10px] text-slate-400">{taskInfo.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t.manMatchup}
                </label>
                <select
                  value={selected.defendTargetId ?? ''}
                  onChange={(e) =>
                    updatePlayer(selected.id, { defendTargetId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                >
                  {offensePlayers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {t.guardPlayer(o.position, o.number)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2.5 rounded-xl bg-slate-800/40 p-3 border border-slate-800">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t.abilities}
                </div>
                <div className="text-[10px] text-slate-500">{t.abilitiesHint}</div>
              </div>
              <AbilitySlider
                label={t.speed}
                display={`${selected.speed.toFixed(1)} m/s`}
                min={3.8}
                max={6.8}
                step={0.1}
                value={selected.speed}
                onChange={(speed) => updatePlayer(selected.id, { speed })}
              />
              {selected.team === 'offense' && (
                <AbilitySlider
                  label={t.shootingSkill}
                  min={0.45}
                  max={0.95}
                  value={selected.shooting}
                  onChange={(shooting) => updatePlayer(selected.id, { shooting })}
                />
              )}
              {(selected.team === 'offense' ? OFFENSE_ABILITIES : DEFENSE_ABILITIES).map(traitSlider)}
            </div>

            {selected.team === 'offense' && (
              <div className="space-y-2.5 rounded-xl bg-slate-800/40 p-3 border border-slate-800">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.shotHabits}
                  </div>
                  <div className="text-[10px] text-slate-500">{t.shotHabitsHint}</div>
                </div>
                {SHOT_HABITS.map(traitSlider)}
              </div>
            )}
          </>
        )}

        {tab === 'tactics' && (
          <>
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.executionMode}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    {
                      id: 'script_then_react',
                      title: t.modeScriptReactTitle,
                      desc: t.modeScriptReactDesc,
                    },
                    {
                      id: 'teaching_script',
                      title: t.modeTeachingTitle,
                      desc: t.modeTeachingDesc,
                    },
                  ] as { id: SimMode; title: string; desc: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setSimMode(m.id)}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      simMode === m.id
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">{m.title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.defenseFormation}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DEFENSE_SCHEME_IDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setDefenseScheme(s)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      defenseScheme === s
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.defenseSchemes[s]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.screenCoverage}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SCREEN_DEFENSE_IDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setScreenDefense(s)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      screenDefense === s
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.screenDefenses[s]}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-800/40 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Sliders className="h-3.5 w-3.5 text-sky-400" />
                {t.courtGeometry} ({t.courtLabels[court.id]})
              </div>
              <p className="text-[10px] text-slate-400">{court.description}</p>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                  <span>{t.width}</span>
                  <span className="font-mono text-slate-200">{court.width.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={17}
                  step={0.1}
                  value={court.width}
                  onChange={(e) => updateCustomCourt({ width: parseFloat(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                  <span>{t.halfCourtLength}</span>
                  <span className="font-mono text-slate-200">{court.halfLength.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={16}
                  step={0.1}
                  value={court.halfLength}
                  onChange={(e) => updateCustomCourt({ halfLength: parseFloat(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                  <span>{t.threePtArcRadius}</span>
                  <span className="font-mono text-slate-200">
                    {court.threePointRadius.toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  min={5.5}
                  max={7.8}
                  step={0.05}
                  value={court.threePointRadius}
                  onChange={(e) =>
                    updateCustomCourt({ threePointRadius: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
            </div>
          </>
        )}

        {tab === 'coach' && (
          <>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.playSequenceBreakdown}
              </div>
              <div className="space-y-2">
                {steps.map((step, idx) => {
                  const isActive = idx === activeStepIndex;
                  const disp = getStepDisplay(step, language);
                  return (
                    <div
                      key={step.id}
                      onClick={() => selectStep(idx)}
                      className={`rounded-xl border p-2.5 transition cursor-pointer ${
                        isActive
                          ? 'border-emerald-400/70 bg-emerald-500/12'
                          : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="text"
                        value={disp.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateStepMeta(idx, { name: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        value={disp.note}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateStepMeta(idx, { note: e.target.value })}
                        placeholder={t.stepNotePlaceholder}
                        className="mt-1 w-full resize-none bg-transparent text-[11px] leading-snug text-slate-300 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.livePlayByPlay}
              </div>
              <div className="space-y-1 max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-[11px]">
                {[...world.events].reverse().map((ev, i) => (
                  <div key={i} className="flex gap-2 leading-snug">
                    <span className="font-mono text-slate-500 shrink-0">
                      {ev.time.toFixed(1)}s
                    </span>
                    <span
                      className={
                        ev.type === 'shot_make'
                          ? 'text-emerald-400 font-semibold'
                          : ev.type === 'shot_miss' || ev.type === 'turnover'
                          ? 'text-rose-400'
                          : ev.type === 'pass'
                          ? 'text-sky-300'
                          : ev.type === 'screen'
                          ? 'text-amber-300'
                          : ev.type === 'mode'
                          ? 'text-violet-300 font-medium'
                          : 'text-slate-300'
                      }
                    >
                      {ev.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
