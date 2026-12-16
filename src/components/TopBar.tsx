import React, { useRef } from 'react';
import { Download, Upload, Ruler, BookOpen, CircleDot } from 'lucide-react';
import { useSimStore } from '../store/useSimStore';
import { CourtStandardId } from '../types/basketball';
import { PLAY_PRESETS } from '../data/playPresets';

const COURT_OPTIONS: { id: CourtStandardId; label: string }[] = [
  { id: 'FIBA', label: 'FIBA' },
  { id: 'NBA', label: 'NBA' },
  { id: 'NCAA', label: 'NCAA' },
  { id: 'NFHS', label: 'HS (NFHS)' },
  { id: 'FIBA_3X3', label: '3x3' },
  { id: 'CUSTOM', label: 'Custom' },
];

export const TopBar: React.FC = () => {
  const {
    court,
    unit,
    activePresetId,
    scaleOnCourtSwitch,
    setCourtStandard,
    setUnit,
    setScaleOnCourtSwitch,
    loadPreset,
    exportPlayJson,
    importPlayJson,
  } = useSimStore();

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
    <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-3 text-sm">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
          <CircleDot className="h-4.5 w-4.5" />
        </div>
        <div className="leading-tight">
          <div className="font-bold tracking-tight text-slate-100">CourtCraft</div>
          <div className="text-[10px] text-slate-400 hidden sm:block">
            5v5 Half-Court Tactical Simulator
          </div>
        </div>
      </div>

      {/* Center: Playbook Preset + Court Standard */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Preset selector */}
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-2.5 py-1 border border-slate-700/80">
          <BookOpen className="h-3.5 w-3.5 text-amber-400" />
          <select
            value={activePresetId}
            onChange={(e) => loadPreset(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
            title="Load tactical playbook preset"
          >
            {PLAY_PRESETS.map((p) => (
              <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
                {p.category}: {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Court standard pill group */}
        <div className="flex items-center rounded-lg bg-slate-800/80 p-0.5 border border-slate-700/80">
          <Ruler className="mx-1.5 h-3.5 w-3.5 text-sky-400 hidden md:block" />
          {COURT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setCourtStandard(opt.id)}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                court.id === opt.id
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Unit & Scale toggles */}
        <button
          onClick={() => setUnit(unit === 'm' ? 'ft' : 'm')}
          className="rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-700/70 cursor-pointer"
          title="Toggle meters / feet"
        >
          {unit === 'm' ? 'Meters' : 'Feet'}
        </button>

        <button
          onClick={() => setScaleOnCourtSwitch(!scaleOnCourtSwitch)}
          className={`hidden lg:inline-flex items-center rounded-lg border px-2 py-1 text-xs font-medium transition cursor-pointer ${
            scaleOnCourtSwitch
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-slate-700/80 bg-slate-800/70 text-slate-400 hover:text-slate-200'
          }`}
          title="When switching court standards, keep true physical distances or scale players proportionally"
        >
          {scaleOnCourtSwitch ? 'Switch: Scale Fit' : 'Switch: True Dist'}
        </button>
      </div>

      {/* Right: Export / Import JSON */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleExport}
          className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title="Export current play as JSON"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Export</span>
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title="Import play JSON"
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Import</span>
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
