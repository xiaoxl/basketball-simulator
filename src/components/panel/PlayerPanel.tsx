import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getStepStartSnapshot, resolvePassChain } from '../../engine/simulation';
import { resolveTraits } from '../../engine/traits';
import { getStepDisplay, TRANSLATIONS } from '../../i18n/translations';
import { useSimStore } from '../../store/useSimStore';
import { OffenseTask, PlayerConfig, PlayerTraits } from '../../types/basketball';
import { Hint, Segmented, SelectRow, SliderRow } from '../ui';

type PlayerSection = 'traits' | 'shots' | 'action';
const SHOT_HABITS: (keyof PlayerTraits)[] = ['shotPriority', 'shotTendency'];

export const PlayerPanel: React.FC = () => {
  const { language, players, selectedPlayerId, selectPlayer } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      players: s.players,
      selectedPlayerId: s.selectedPlayerId,
      selectPlayer: s.selectPlayer,
    }))
  );
  const [section, setSection] = useState<PlayerSection>('traits');
  const t = TRANSLATIONS[language];
  const selected = players.find((p) => p.id === selectedPlayerId);
  const onOffense = selected?.team === 'offense';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-10 gap-1 desk:grid-cols-5">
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
      {selected && onOffense && (
        <Segmented<PlayerSection>
          options={[
            { id: 'traits', label: t.sectionTraits },
            { id: 'shots', label: t.sectionShots },
            { id: 'action', label: t.sectionAction },
          ]}
          value={section}
          onChange={setSection}
        />
      )}
      {selected &&
        (onOffense && section === 'action' ? (
          <ActionSection player={selected} />
        ) : (
          <TraitSection player={selected} shots={onOffense && section === 'shots'} />
        ))}
    </div>
  );
};

const TraitSection: React.FC<{ player: PlayerConfig; shots: boolean }> = ({ player, shots }) => {
  const { language, players, updatePlayer, setPlayerTask } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      players: s.players,
      updatePlayer: s.updatePlayer,
      setPlayerTask: s.setPlayerTask,
    }))
  );
  const t = TRANSLATIONS[language];
  const traits = resolveTraits(player);
  const trait = (key: keyof PlayerTraits) => (
    <SliderRow
      key={key}
      label={t.traits[key]}
      min={SHOT_HABITS.includes(key) ? 0 : 0.3}
      max={SHOT_HABITS.includes(key) ? 1 : 0.99}
      value={traits[key]}
      onChange={(v) => updatePlayer(player.id, { traits: { ...player.traits, [key]: v } })}
    />
  );
  const speed = (
    <SliderRow
      label={t.speed}
      display={player.speed.toFixed(1)}
      min={3.8}
      max={6.8}
      step={0.1}
      value={player.speed}
      onChange={(v) => updatePlayer(player.id, { speed: v })}
    />
  );

  if (player.team === 'defense') {
    return (
      <div className="space-y-1">
        <SelectRow
          label={t.matchup}
          value={player.defendTargetId ?? ''}
          onChange={(id) => updatePlayer(player.id, { defendTargetId: id })}
          options={players
            .filter((p) => p.team === 'offense')
            .map((p) => ({ id: p.id, label: `${p.position} #${p.number}` }))}
        />
        {speed}
        {trait('defense')}
      </div>
    );
  }

  if (shots) {
    return (
      <div className="space-y-1">
        <SelectRow
          label={t.role}
          value={player.offenseTask}
          onChange={(id) => setPlayerTask(player.id, id as OffenseTask)}
          options={Object.entries(t.offenseTasks).map(([id, task]) => ({ id, label: task.label }))}
        />
        {SHOT_HABITS.map(trait)}
        <Hint>{t.shotHint}</Hint>
      </div>
    );
  }

  return (
    <div>
      {speed}
      <SliderRow
        label={t.shooting}
        min={0.45}
        max={0.95}
        value={player.shooting}
        onChange={(v) => updatePlayer(player.id, { shooting: v })}
      />
      {trait('finishing')}
      {trait('passing')}
      {trait('handling')}
    </div>
  );
};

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
  const passSkipped =
    Boolean(action?.passToId) &&
    !resolvePassChain(
      getStepStartSnapshot(s.players, s.steps, s.ballHolderId, s.activeStepIndex, s.court)
        .ballHolderId,
      step.actions,
      (id) => teammates.some((p) => p.id === id)
    ).passers.includes(player.id);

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
        label={t.passTo}
        value={action?.passToId ?? ''}
        onChange={(id) => s.setStepPlayerPass(player.id, id || undefined)}
        options={[
          { id: '', label: t.passNone },
          ...teammates
            .filter((p) => p.id !== player.id)
            .map((p) => ({ id: p.id, label: `${p.position} #${p.number}` })),
        ]}
      />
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
