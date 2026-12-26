import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { archetypePatch, ARCHETYPES } from '../../data/archetypes';
import { findShotStep, getStepStartSnapshot, resolvePassChain } from '../../engine/simulation';
import { POSITION_WEIGHT, resolveTraits } from '../../engine/traits';
import { getStepDisplay, TRANSLATIONS } from '../../i18n/translations';
import { useDuelStore } from '../../store/useDuelStore';
import { useSimStore } from '../../store/useSimStore';
import { ArchetypeId, OffenseTask, PlayerConfig, PlayerTraits, TeamSide } from '../../types/basketball';
import { Hint, Segmented, SelectRow, SliderRow } from '../ui';

type PlayerSection = 'traits' | 'habits' | 'action';
const SKILLS: Record<TeamSide, (keyof PlayerTraits)[]> = {
  offense: ['three', 'mid', 'finishing', 'passing', 'handling', 'strength'],
  defense: ['defense', 'strength'],
};
const HABITS: Record<TeamSide, (keyof PlayerTraits)[]> = {
  offense: ['shotPriority', 'shotTendency', 'driveTendency'],
  defense: ['pressure', 'help', 'gamble'],
};
const ARCHETYPE_IDS = Object.keys(ARCHETYPES) as ArchetypeId[];

export const PlayerPanel: React.FC = () => {
  // In a match each side only sees and edits their own players
  const duelPhase = useDuelStore((s) => s.phase);
  const side = duelPhase === null ? null : duelPhase === 'defense' ? 'defense' : 'offense';
  const { language, players: everyone, selectedPlayerId, selectPlayer } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      players: s.players,
      selectedPlayerId: s.selectedPlayerId,
      selectPlayer: s.selectPlayer,
    }))
  );
  const players = everyone.filter((p) => !side || p.team === side);
  const [section, setSection] = useState<PlayerSection>('traits');
  const t = TRANSLATIONS[language];
  const selected = players.find((p) => p.id === selectedPlayerId);
  const onOffense = selected?.team === 'offense';
  const allowed: PlayerSection[] = [
    'traits',
    ...(side ? [] : (['habits'] as const)),
    ...(onOffense ? (['action'] as const) : []),
  ];
  const shown = allowed.includes(section) ? section : 'traits';
  const labels = { traits: t.sectionTraits, habits: t.sectionHabits, action: t.sectionAction };

  return (
    <div className="space-y-3">
      <div className={`grid gap-1 desk:grid-cols-5 ${side ? 'grid-cols-5' : 'grid-cols-10'}`}>
        {players.map((p) => {
          const active = p.id === selected?.id;
          const off = p.team === 'offense';
          return (
            <button
              key={p.id}
              onClick={() => selectPlayer(p.id)}
              aria-pressed={active}
              aria-label={`${off ? t.offense : t.defense} ${p.position}`}
              className={`h-10 rounded-lg text-xs font-bold transition desk:h-8 ${
                active
                  ? off
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-sky-500 text-slate-950'
                  : off
                  ? 'bg-amber-500/12 text-amber-300 hover:bg-amber-500/25'
                  : 'bg-sky-500/12 text-sky-300 hover:bg-sky-500/25'
              }`}
            >
              {p.position}
            </button>
          );
        })}
      </div>

      {!selected && <Hint>{t.noPlayer}</Hint>}
      {selected && allowed.length > 1 && (
        <Segmented<PlayerSection>
          options={allowed.map((id) => ({ id, label: labels[id] }))}
          value={shown}
          onChange={setSection}
        />
      )}
      {selected &&
        (shown === 'action' ? (
          <ActionSection player={selected} />
        ) : (
          <TraitSection player={selected} habits={shown === 'habits'} />
        ))}
    </div>
  );
};

const TraitSection: React.FC<{ player: PlayerConfig; habits: boolean }> = ({ player, habits }) => {
  const { language, players, updatePlayer, setPlayerTask } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      players: s.players,
      updatePlayer: s.updatePlayer,
      setPlayerTask: s.setPlayerTask,
    }))
  );
  const t = TRANSLATIONS[language];
  const { team, archetype } = player;
  const inDuel = useDuelStore((s) => s.phase !== null);
  const setDuelType = useDuelStore((s) => s.setType);
  const traits = resolveTraits(player);
  const slider = (key: keyof PlayerTraits, min: number, max: number) => (
    <SliderRow
      key={key}
      label={t.traits[key]}
      min={min}
      max={max}
      value={traits[key]}
      onChange={(v) => updatePlayer(player.id, { traits: { ...player.traits, [key]: v } })}
    />
  );
  const reset = player.traits && Object.keys(player.traits).length > 0 && (
    <button
      onClick={() => updatePlayer(player.id, { traits: undefined })}
      className="h-10 text-[13px] font-medium text-amber-300 hover:text-amber-200"
    >
      {t.resetTraits}
    </button>
  );

  if (habits) {
    return (
      <div className="space-y-1">
        {team === 'offense' && (
          <SelectRow
            label={t.role}
            value={player.offenseTask}
            onChange={(id) => setPlayerTask(player.id, id as OffenseTask)}
            options={Object.entries(t.offenseTasks).map(([id, task]) => ({ id, label: task.label }))}
          />
        )}
        {HABITS[team].map((key) => slider(key, 0, 1))}
        <Hint>{team === 'offense' ? t.shotHint : t.defenseHint}</Hint>
        {reset}
      </div>
    );
  }

  // Matches lock skills and bodies so both sides are equal
  const sliders = (
    <>
      <SliderRow
        label={t.speed}
        display={player.speed.toFixed(1)}
        min={3.8}
        max={6.8}
        step={0.1}
        value={player.speed}
        onChange={(v) => updatePlayer(player.id, { speed: v })}
      />
      <SliderRow
        label={t.weight}
        display={`${player.weight ?? POSITION_WEIGHT[player.position]}kg`}
        min={65}
        max={150}
        step={1}
        value={player.weight ?? POSITION_WEIGHT[player.position]}
        onChange={(v) => updatePlayer(player.id, { weight: v })}
      />
      {SKILLS[team].map((key) => slider(key, 0.3, 0.99))}
      {reset}
    </>
  );

  return (
    <div className="space-y-1">
      <SelectRow
        label={t.archetype}
        value={archetype ?? ''}
        onChange={(id) => {
          const type = (id || undefined) as ArchetypeId | undefined;
          if (inDuel) setDuelType(player.id, type);
          else updatePlayer(player.id, archetypePatch(player, type));
        }}
        options={[
          { id: '', label: t.archetypeNone },
          ...ARCHETYPE_IDS.filter((id) => ARCHETYPES[id].team === team).map((id) => ({
            id,
            label: t.archetypes[id].label,
          })),
        ]}
      />
      {archetype && <Hint>{t.archetypes[archetype]?.desc}</Hint>}
      {team === 'defense' && (
        <SelectRow
          label={t.matchup}
          value={player.defendTargetId ?? ''}
          onChange={(id) => updatePlayer(player.id, { defendTargetId: id })}
          options={players
            .filter((p) => p.team === 'offense')
            .map((p) => ({ id: p.id, label: `${p.position} #${p.number}` }))}
        />
      )}
      {inDuel && team === 'offense' && (
        <SelectRow
          label={t.role}
          value={player.offenseTask}
          onChange={(id) => setPlayerTask(player.id, id as OffenseTask)}
          options={Object.entries(t.offenseTasks).map(([id, task]) => ({ id, label: task.label }))}
        />
      )}
      {!inDuel && sliders}
    </div>
  );
};

/** Option in the "with the ball" list next to the teammates to pass to */
const SHOOT = 'shoot';

const ActionSection: React.FC<{ player: PlayerConfig }> = ({ player }) => {
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      court: st.court,
      players: st.players,
      steps: st.steps,
      activeStepIndex: st.activeStepIndex,
      ballHolderId: st.ballHolderId,
      setBallHolder: st.setBallHolder,
      setStepPlayerPass: st.setStepPlayerPass,
      setStepPlayerShot: st.setStepPlayerShot,
      setStepPlayerDelay: st.setStepPlayerDelay,
      clearStepPlayerAction: st.clearStepPlayerAction,
    }))
  );
  const t = TRANSLATIONS[s.language];
  const step = s.steps[s.activeStepIndex];
  if (!step) return null;
  const action = step.actions[player.id];
  const teammates = s.players.filter((p) => p.team === 'offense');
  const startsWithBall = s.ballHolderId === player.id;
  const routeLength = action?.route.length ?? 0;
  const isOffense = (id: string) => teammates.some((p) => p.id === id);
  const { passers, finalHolderId } = resolvePassChain(
    getStepStartSnapshot(s.players, s.steps, s.ballHolderId, s.activeStepIndex, s.court)
      .ballHolderId,
    step.actions,
    isOffense
  );
  const passSkipped =
    !action?.shoot && Boolean(action?.passToId) && !passers.includes(player.id);
  const shotSkipped = Boolean(action?.shoot) && finalHolderId !== player.id;
  const cutsPlayShort =
    Boolean(action?.shoot) &&
    s.activeStepIndex < s.steps.length - 1 &&
    findShotStep(s.steps, s.ballHolderId, isOffense) === s.activeStepIndex;

  return (
    <div className="space-y-1">
      <div className="flex min-h-10 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold text-slate-100">
          {getStepDisplay(step, s.language).name}
        </span>
        <button
          onClick={() => s.setBallHolder(player.id)}
          disabled={startsWithBall}
          className="h-9 shrink-0 rounded-lg bg-slate-800 px-3 text-[13px] font-medium text-slate-200 disabled:bg-orange-500/20 disabled:text-orange-300"
        >
          {startsWithBall ? t.startBall : t.giveBall}
        </button>
      </div>
      <div className="flex min-h-10 items-center gap-3 text-[13px]">
        <span className="w-17 shrink-0 text-slate-300">{t.route}</span>
        <span className="text-slate-400">
          {routeLength >= 2
            ? `${t.routePoints(routeLength)}${action?.endsWithScreen ? ` · ${t.routeScreen}` : ''}`
            : t.routeNone}
        </span>
      </div>
      <SelectRow
        label={t.withBall}
        value={action?.shoot ? SHOOT : action?.passToId ?? ''}
        onChange={(id) =>
          id === SHOOT
            ? s.setStepPlayerShot(player.id, true)
            : s.setStepPlayerPass(player.id, id || undefined)
        }
        options={[
          { id: '', label: t.keepBall },
          { id: SHOOT, label: t.toolShot },
          ...teammates
            .filter((p) => p.id !== player.id)
            .map((p) => ({ id: p.id, label: t.passTo(`${p.position} #${p.number}`) })),
        ]}
      />
      {shotSkipped && <Hint warn>{t.shotNoBall}</Hint>}
      {cutsPlayShort && <Hint warn>{t.shotEndsPlay}</Hint>}
      {passSkipped && <Hint warn>{t.passNoBall}</Hint>}
      <SliderRow
        label={t.delay}
        display={`${(action?.delay ?? 0).toFixed(2)}s`}
        min={0}
        max={2}
        step={0.05}
        value={action?.delay ?? 0}
        onChange={(v) => s.setStepPlayerDelay(player.id, v)}
      />
      <Hint>{t.delayHint}</Hint>
      {action && (
        <button
          onClick={() => s.clearStepPlayerAction(player.id)}
          className="h-10 text-[13px] font-medium text-rose-300 hover:text-rose-200"
        >
          {t.clearAction}
        </button>
      )}
    </div>
  );
};
