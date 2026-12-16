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
  ScreenDefense,
  SimMode,
} from '../types/basketball';

const OFFENSE_TASKS: { id: OffenseTask; label: string; desc: string }[] = [
  { id: 'ball_handler', label: 'Ball Handler', desc: 'Initiates offense, drives or kicks' },
  { id: 'screener_roll', label: 'Screener → Roll', desc: 'Sets screen then dives to rim' },
  { id: 'screener_pop', label: 'Screener → Pop', desc: 'Sets screen then pops for 3PT' },
  { id: 'spot_up', label: 'Spot-Up Shooter', desc: 'Holds 3PT spacing & drifts open' },
  { id: 'cutter', label: 'Off-Ball Cutter', desc: 'Attacks backdoor & paint gaps' },
  { id: 'post_up', label: 'Post-Up / Seal', desc: 'Establishes low/high post position' },
  { id: 'freestyle', label: 'Read & React Free', desc: 'Adapts dynamically to spacing' },
];

const DEFENSE_SCHEMES: { id: DefenseScheme; label: string }[] = [
  { id: 'man_to_man', label: 'Man-to-Man' },
  { id: 'zone_2_3', label: '2-3 Zone' },
  { id: 'zone_3_2', label: '3-2 Zone' },
  { id: 'box_and_1', label: 'Box-and-1' },
];

const SCREEN_DEFENSES: { id: ScreenDefense; label: string }[] = [
  { id: 'drop', label: 'Drop Coverage' },
  { id: 'switch', label: 'Switch All' },
  { id: 'fight_over', label: 'Fight Over' },
  { id: 'go_under', label: 'Go Under' },
  { id: 'hedge', label: 'Hard Hedge' },
];

export const RightInspector: React.FC = () => {
  const [tab, setTab] = useState<'player' | 'tactics' | 'coach'>('player');
  const {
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

  const selected = players.find((p) => p.id === selectedPlayerId) ?? players[0];
  const offensePlayers = players.filter((p) => p.team === 'offense');
  const activeStep = steps[activeStepIndex];
  const stepAction = selected && activeStep ? activeStep.actions[selected.id] : undefined;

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
          Player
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
          Tactics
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
          Steps
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'player' && selected && (
          <>
            {/* Quick 10-player selector */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Select Player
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

            {/* Selected Player Header */}
            <div className="flex items-center justify-between rounded-xl bg-slate-800/70 p-2.5 border border-slate-700/70">
              <div>
                <div className="text-sm font-bold text-slate-100">
                  {selected.team === 'offense' ? 'Offense' : 'Defense'} · {selected.position} (#
                  {selected.number})
                </div>
                <div className="text-[11px] text-slate-400">
                  Editing: <span className="text-amber-300">{activeStep?.name}</span>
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
                  title="Set initial ball handler at Step 1"
                >
                  <CircleDot className="h-3.5 w-3.5" />
                  {ballHolderId === selected.id ? 'Start Ball' : 'Give Ball'}
                </button>
              )}
            </div>

            {/* Current Step Action Controls (Pass + Delay + Clear) */}
            {selected.team === 'offense' && activeStep && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Action in {activeStep.name}
                  </span>
                  {stepAction && (
                    <button
                      onClick={() => clearStepPlayerAction(selected.id)}
                      className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>

                <div className="text-[11px] text-slate-300">
                  Route:{' '}
                  <strong className="text-slate-100">
                    {stepAction?.route && stepAction.route.length >= 2
                      ? `${stepAction.route.length} pts${stepAction.endsWithScreen ? ' · Ends w/ Screen' : ''}`
                      : 'None (use Route/Screen tool or drag)'}
                  </strong>
                </div>

                {/* Scripted pass target in this step */}
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Pass Target in This Step
                  </label>
                  <select
                    value={stepAction?.passToId ?? ''}
                    onChange={(e) =>
                      setStepPlayerPass(selected.id, e.target.value || undefined)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="">No scripted pass</option>
                    {offensePlayers
                      .filter((o) => o.id !== selected.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          Lead pass → {o.position} (#{o.number})
                        </option>
                      ))}
                  </select>
                </div>

                {/* Start delay in this step */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="flex items-center gap-1 text-slate-400">
                      <Clock className="h-3 w-3" />
                      Start Delay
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
                  <div className="text-[10px] text-slate-500">
                    Delay cutting/dribbling so a teammate can set their screen first.
                  </div>
                </div>
              </div>
            )}

            {/* Role / Task Assignment */}
            {selected.team === 'offense' ? (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Read & React Role (After Steps Finish)
                </label>
                <div className="space-y-1">
                  {OFFENSE_TASKS.map((t) => {
                    const active = selected.offenseTask === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setPlayerTask(selected.id, t.id)}
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                            : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold">{t.label}</div>
                        <div className="text-[10px] text-slate-400">{t.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Man-to-Man Matchup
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
                      Guard {o.position} (#{o.number})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Attributes */}
            <div className="space-y-2.5 rounded-xl bg-slate-800/40 p-3 border border-slate-800">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Speed</span>
                  <span className="font-mono text-slate-200">{selected.speed.toFixed(1)} m/s</span>
                </div>
                <input
                  type="range"
                  min={3.8}
                  max={6.8}
                  step={0.1}
                  value={selected.speed}
                  onChange={(e) =>
                    updatePlayer(selected.id, { speed: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </div>

              {selected.team === 'offense' && (
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Shooting Skill</span>
                    <span className="font-mono text-slate-200">
                      {Math.round(selected.shooting * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.45}
                    max={0.95}
                    step={0.01}
                    value={selected.shooting}
                    onChange={(e) =>
                      updatePlayer(selected.id, { shooting: parseFloat(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'tactics' && (
          <>
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Execution Mode
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    {
                      id: 'script_then_react',
                      title: 'Multi-Step → Read & React',
                      desc: 'Chain all scripted steps, then players freestyle, pass & shoot.',
                    },
                    {
                      id: 'teaching_script',
                      title: 'Teaching Walkthrough Only',
                      desc: 'Stop after the final scripted step for whiteboard coaching.',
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
                Defense Formation
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DEFENSE_SCHEMES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setDefenseScheme(s.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      defenseScheme === s.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Screen Coverage (Man-to-Man)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SCREEN_DEFENSES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setScreenDefense(s.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      screenDefense === s.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-800/40 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-800/40 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Sliders className="h-3.5 w-3.5 text-sky-400" />
                Court Geometry ({court.shortName})
              </div>
              <p className="text-[10px] text-slate-400">{court.description}</p>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                  <span>Width</span>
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
                  <span>Half-Court Length</span>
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
                  <span>3PT Arc Radius</span>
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
            {/* Multi-Step Coaching Script Editor */}
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Play Sequence Breakdown
              </div>
              <div className="space-y-2">
                {steps.map((step, idx) => {
                  const isActive = idx === activeStepIndex;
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
                        value={step.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateStepMeta(idx, { name: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        value={step.note}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateStepMeta(idx, { note: e.target.value })}
                        placeholder="Add coaching note for this step..."
                        className="mt-1 w-full resize-none bg-transparent text-[11px] leading-snug text-slate-300 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Play-by-Play Log */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Live Play-by-Play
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
                          : ev.type === 'shot_miss'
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
