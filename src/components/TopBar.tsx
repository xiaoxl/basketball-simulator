import React from 'react';
import { CircleDot, Swords, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { PLAY_PRESETS } from '../data/playPresets';
import { TRANSLATIONS } from '../i18n/translations';
import { DUEL_TEXT } from '../i18n/duelText';
import { useDuelStore } from '../store/useDuelStore';
import { useSimStore } from '../store/useSimStore';

export const TopBar: React.FC = () => {
  const { language, activePresetId, setLanguage, loadPreset } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      activePresetId: s.activePresetId,
      setLanguage: s.setLanguage,
      loadPreset: s.loadPreset,
    }))
  );
  const t = TRANSLATIONS[language];
  const duel = useDuelStore();
  const d = DUEL_TEXT[language];
  const inDuel = duel.phase !== null;

  return (
    <header className="area-header flex h-12 items-center gap-3 border-b border-slate-800 px-3">
      <CircleDot className="h-5 w-5 shrink-0 text-amber-400" aria-hidden />
      <h1 className="hidden text-sm font-bold desk:block">CourtCraft</h1>
      {inDuel && (
        <span className="min-w-0 truncate text-[13px] font-semibold">
          {duel.sides[0].name}{' '}
          <b className="text-amber-300 tabular-nums">
            {duel.sides[0].score}:{duel.sides[1].score}
          </b>{' '}
          {duel.sides[1].name}
          <span className="ml-2 text-xs font-normal text-slate-400">
            {d.possession(Math.min(duel.played + 1, duel.rounds * 2), duel.rounds * 2)}
          </span>
        </span>
      )}
      {(!inDuel || duel.phase === 'offense') && <select
        aria-label={t.playbook}
        value={activePresetId}
        onChange={(e) => (inDuel ? duel.loadPlay : loadPreset)(e.target.value)}
        className="h-9 min-w-0 flex-1 truncate rounded-lg bg-slate-800 px-2.5 text-[13px] font-medium desk:max-w-80"
      >
        {PLAY_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {t.presetNames[p.id] ?? p.name}
          </option>
        ))}
      </select>}
      {inDuel ? (
        <button
          onClick={() => (duel.phase === 'over' || window.confirm(d.exitConfirm)) && duel.leave()}
          aria-label={d.exit}
          title={d.exit}
          className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      ) : (
        <button
          onClick={duel.open}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 text-[13px] font-medium text-amber-300 hover:bg-slate-700 desk:ml-auto"
        >
          <Swords className="h-4 w-4" aria-hidden />
          {d.open}
        </button>
      )}
      {!inDuel && <button
        onClick={() => setLanguage(language === 'en' ? 'zh' : 'en')}
        className="h-9 shrink-0 rounded-lg px-2.5 text-[13px] font-medium text-slate-300 hover:bg-slate-800"
      >
        {language === 'en' ? '中文' : 'EN'}
      </button>}
    </header>
  );
};
