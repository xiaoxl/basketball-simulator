import React, { useRef } from 'react';
import { Download, Upload, Ruler, BookOpen, CircleDot, Languages } from 'lucide-react';
import { useSimStore } from '../store/useSimStore';
import { CourtStandardId } from '../types/basketball';
import { PLAY_PRESETS } from '../data/playPresets';
import { TRANSLATIONS } from '../i18n/translations';

const COURT_IDS: CourtStandardId[] = ['FIBA', 'NBA', 'NCAA', 'NFHS', 'FIBA_3X3', 'CUSTOM'];

export const TopBar: React.FC = () => {
  const {
    language,
    court,
    unit,
    activePresetId,
    scaleOnCourtSwitch,
    setLanguage,
    setCourtStandard,
    setUnit,
    setScaleOnCourtSwitch,
    loadPreset,
    exportPlayJson,
    importPlayJson,
  } = useSimStore();

  const t = TRANSLATIONS[language];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const json = exportPlayJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `play-${activePresetId}-${court.id.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importPlayJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 text-sm">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
          <CircleDot className="h-4.5 w-4.5" />
        </div>
        <div className="leading-tight">
          <div className="font-bold tracking-tight text-slate-100">CourtCraft</div>
          <div className="text-[10px] text-slate-400 hidden sm:block">{t.appSubtitle}</div>
        </div>
      </div>

      {/* Center: Playbook Preset + Court Standard */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-2.5 py-1 border border-slate-700/80">
          <BookOpen className="h-3.5 w-3.5 text-amber-400" />
          <select
            value={activePresetId}
            onChange={(e) => loadPreset(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer max-w-[230px]"
          >
            {PLAY_PRESETS.map((p) => (
              <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
                {t.presetCategories[p.category] ?? p.category}: {t.presetNames[p.id] ?? p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Court standard pill group */}
        <div className="flex items-center rounded-lg bg-slate-800/80 p-0.5 border border-slate-700/80">
          <Ruler className="mx-1.5 h-3.5 w-3.5 text-sky-400 hidden md:block" />
          {COURT_IDS.map((id) => (
            <button
              key={id}
              onClick={() => setCourtStandard(id)}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                court.id === id
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              {t.courtLabels[id]}
            </button>
          ))}
        </div>

        {/* Unit & Scale toggles */}
        <button
          onClick={() => setUnit(unit === 'm' ? 'ft' : 'm')}
          className="rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-700/70 cursor-pointer"
        >
          {unit === 'm' ? t.meters : t.feet}
        </button>

        <button
          onClick={() => setScaleOnCourtSwitch(!scaleOnCourtSwitch)}
          className={`hidden xl:inline-flex items-center rounded-lg border px-2 py-1 text-xs font-medium transition cursor-pointer ${
            scaleOnCourtSwitch
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-slate-700/80 bg-slate-800/70 text-slate-400 hover:text-slate-200'
          }`}
          title={t.switchScaleTip}
        >
          {scaleOnCourtSwitch ? t.switchScaleFit : t.switchTrueDist}
        </button>
      </div>

      {/* Right: Language Toggle + Export / Import JSON */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => setLanguage(language === 'en' ? 'zh' : 'en')}
          className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition cursor-pointer"
          title="Switch language / 切换中英文"
        >
          <Languages className="h-3.5 w-3.5" />
          <span>{language === 'en' ? '中文' : 'EN'}</span>
        </button>

        <button
          onClick={handleExport}
          className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title={t.exportBtn}
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{t.exportBtn}</span>
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title={t.importBtn}
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{t.importBtn}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>
    </header>
  );
};
