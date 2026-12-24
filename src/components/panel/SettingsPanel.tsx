import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { TRANSLATIONS } from '../../i18n/translations';
import { useSimStore } from '../../store/useSimStore';
import { CourtStandardId, UnitSystem } from '../../types/basketball';
import { Hint, Section, Segmented, SliderRow, SwitchRow } from '../ui';

const COURT_IDS: CourtStandardId[] = ['FIBA', 'NBA', 'NCAA', 'NFHS', 'FIBA_3X3', 'CUSTOM'];

export const SettingsPanel: React.FC = () => {
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      court: st.court,
      unit: st.unit,
      activePresetId: st.activePresetId,
      scaleOnCourtSwitch: st.scaleOnCourtSwitch,
      showRoutes: st.showRoutes,
      showOpenness: st.showOpenness,
      showDefenseLinks: st.showDefenseLinks,
      showTrails: st.showTrails,
      showGrid: st.showGrid,
      setCourtStandard: st.setCourtStandard,
      updateCustomCourt: st.updateCustomCourt,
      setScaleOnCourtSwitch: st.setScaleOnCourtSwitch,
      setUnit: st.setUnit,
      toggleOverlay: st.toggleOverlay,
      exportPlayJson: st.exportPlayJson,
      importPlayJson: st.importPlayJson,
    }))
  );
  const t = TRANSLATIONS[s.language];
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importFailed, setImportFailed] = useState(false);

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([s.exportPlayJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `play-${s.activePresetId}-${s.court.id.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setImportFailed(!s.importPlayJson(await file.text()));
    input.value = '';
  };

  const overlays = [
    ['showRoutes', t.viewRoutes],
    ['showOpenness', t.viewOpen],
    ['showDefenseLinks', t.viewMatch],
    ['showTrails', t.viewTrails],
    ['showGrid', t.viewGrid],
  ] as const;
  const fileBtn =
    'flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-800 text-[13px] font-medium text-slate-200 hover:bg-slate-700';

  return (
    <div className="space-y-4">
      <Section title={t.court}>
        <Segmented<CourtStandardId>
          columns={3}
          options={COURT_IDS.map((id) => ({ id, label: t.courtLabels[id] }))}
          value={s.court.id}
          onChange={s.setCourtStandard}
        />
        {s.court.id === 'CUSTOM' && (
          <div className="mt-1">
            <SliderRow
              label={t.width}
              display={`${s.court.width.toFixed(1)}m`}
              min={12}
              max={17}
              step={0.1}
              value={s.court.width}
              onChange={(width) => s.updateCustomCourt({ width })}
            />
            <SliderRow
              label={t.length}
              display={`${s.court.halfLength.toFixed(1)}m`}
              min={10}
              max={16}
              step={0.1}
              value={s.court.halfLength}
              onChange={(halfLength) => s.updateCustomCourt({ halfLength })}
            />
            <SliderRow
              label={t.arc}
              display={`${s.court.threePointRadius.toFixed(2)}m`}
              min={5.5}
              max={7.8}
              step={0.05}
              value={s.court.threePointRadius}
              onChange={(threePointRadius) => s.updateCustomCourt({ threePointRadius })}
            />
          </div>
        )}
        <SwitchRow
          label={t.keepProportions}
          checked={s.scaleOnCourtSwitch}
          onChange={s.setScaleOnCourtSwitch}
        />
      </Section>
      <Section title={t.display}>
        {overlays.map(([key, label]) => (
          <SwitchRow
            key={key}
            label={label}
            checked={s[key]}
            onChange={() => s.toggleOverlay(key)}
          />
        ))}
      </Section>
      <Section title={t.unit}>
        <Segmented<UnitSystem>
          options={[
            { id: 'm', label: t.meters },
            { id: 'ft', label: t.feet },
          ]}
          value={s.unit}
          onChange={s.setUnit}
        />
      </Section>
      <Section title={t.file}>
        <div className="flex gap-2">
          <button onClick={exportFile} className={fileBtn}>
            <Download className="h-4 w-4" aria-hidden />
            {t.exportBtn}
          </button>
          <button onClick={() => fileRef.current?.click()} className={fileBtn}>
            <Upload className="h-4 w-4" aria-hidden />
            {t.importBtn}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={importFile}
          className="hidden"
        />
        {importFailed && <Hint warn>{t.importFailed}</Hint>}
      </Section>
    </div>
  );
};
