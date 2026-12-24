import React from 'react';
import { CircleDot } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { PLAY_PRESETS } from '../data/playPresets';
import { TRANSLATIONS } from '../i18n/translations';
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

  return (
    <header className="area-header flex h-12 items-center gap-3 border-b border-slate-800 px-3">
      <CircleDot className="h-5 w-5 shrink-0 text-amber-400" aria-hidden />
      <h1 className="hidden text-sm font-bold desk:block">CourtCraft</h1>
      <select
        aria-label={t.playbook}
        value={activePresetId}
        onChange={(e) => loadPreset(e.target.value)}
        className="h-9 min-w-0 flex-1 truncate rounded-lg bg-slate-800 px-2.5 text-[13px] font-medium desk:max-w-80"
      >
        {PLAY_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {t.presetNames[p.id] ?? p.name}
          </option>
        ))}
      </select>
      <button
        onClick={() => setLanguage(language === 'en' ? 'zh' : 'en')}
        className="h-9 shrink-0 rounded-lg px-2.5 text-[13px] font-medium text-slate-300 hover:bg-slate-800 desk:ml-auto"
      >
        {language === 'en' ? '中文' : 'EN'}
      </button>
    </header>
  );
};
