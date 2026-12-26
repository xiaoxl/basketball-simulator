import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { TRANSLATIONS } from '../../i18n/translations';
import { useSimStore } from '../../store/useSimStore';
import { DefenseOrders, DefenseScheme, ScreenDefense } from '../../types/basketball';
import { DUEL_TEXT } from '../../i18n/duelText';
import { Hint, Section, Segmented, SelectRow } from '../ui';

const entries = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([id, label]) => ({ id, label }));

export const DefensePanel: React.FC = () => {
  const { language, scheme, coverage, orders, players, setScheme, setCoverage, setOrders } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      scheme: s.defenseScheme,
      coverage: s.screenDefense,
      orders: s.defenseOrders,
      players: s.players,
      setOrders: s.setDefenseOrders,
      setScheme: s.setDefenseScheme,
      setCoverage: s.setScreenDefense,
    }))
  );
  const t = TRANSLATIONS[language];
  const d = DUEL_TEXT[language];
  const targets = [
    { id: '', label: d.nobody },
    ...players
      .filter((p) => p.team === 'offense')
      .map((p) => ({
        id: p.id,
        label: p.archetype ? `${p.position} · ${t.archetypes[p.archetype]?.label}` : p.position,
      })),
  ];
  const order = (key: keyof DefenseOrders, label: string) => (
    <SelectRow
      label={label}
      value={orders[key] ?? ''}
      onChange={(id) => setOrders({ ...orders, [key]: id || undefined })}
      options={targets}
    />
  );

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
      <Section title={d.orders}>
        <div className="space-y-1">
          {order('doubleId', d.double)}
          {scheme === 'man_to_man' ? (
            <>
              {order('denyId', d.deny)}
              {order('leaveId', d.leave)}
              <Hint>{d.ordersHint}</Hint>
            </>
          ) : (
            <Hint>{d.manOnly}</Hint>
          )}
        </div>
      </Section>
    </div>
  );
};
