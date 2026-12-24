import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { TRANSLATIONS } from '../../i18n/translations';
import { useSimStore } from '../../store/useSimStore';
import { DefenseScheme, ScreenDefense } from '../../types/basketball';
import { Hint, Section, Segmented } from '../ui';

const entries = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([id, label]) => ({ id, label }));

export const DefensePanel: React.FC = () => {
  const { language, scheme, coverage, setScheme, setCoverage } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      scheme: s.defenseScheme,
      coverage: s.screenDefense,
      setScheme: s.setDefenseScheme,
      setCoverage: s.setScreenDefense,
    }))
  );
  const t = TRANSLATIONS[language];
  return (
    <div className="space-y-4">
      <Section title={t.formation}>
        <Segmented<DefenseScheme>
          columns={2}
          options={entries(t.defenseSchemes)}
          value={scheme}
          onChange={setScheme}
        />
      </Section>
      <Section title={t.coverage}>
        {scheme === 'man_to_man' ? (
          <Segmented<ScreenDefense>
            columns={2}
            options={entries(t.screenDefenses)}
            value={coverage}
            onChange={setCoverage}
          />
        ) : (
          <Hint>{t.coverageManOnly}</Hint>
        )}
      </Section>
    </div>
  );
};
