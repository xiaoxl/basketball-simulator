import React from 'react';
import { ChevronDown, ListOrdered, Settings, Shield, User } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { TRANSLATIONS } from '../../i18n/translations';
import { useDuelStore } from '../../store/useDuelStore';
import { PanelTab, useSimStore } from '../../store/useSimStore';
import { DefensePanel } from './DefensePanel';
import { PlayerPanel } from './PlayerPanel';
import { SettingsPanel } from './SettingsPanel';
import { StepsPanel } from './StepsPanel';

const BODIES: Record<PanelTab, React.FC> = {
  player: PlayerPanel,
  defense: DefensePanel,
  steps: StepsPanel,
  settings: SettingsPanel,
};

/** Desktop: always open beside the court. Phones: tabs that open and close the panel. */
export const Panel: React.FC = () => {
  const { language, tab, open, isPlaying, openPanel, closePanel } = useSimStore(
    useShallow((s) => ({
      language: s.language,
      tab: s.panelTab,
      open: s.panelOpen,
      isPlaying: s.isPlaying,
      openPanel: s.openPanel,
      closePanel: s.closePanel,
    }))
  );
  const duelPhase = useDuelStore((s) => s.phase);
  const t = TRANSLATIONS[language];
  const Body = BODIES[tab];
  const allTabs: { id: PanelTab; label: string; icon: typeof User }[] = [
    { id: 'player', label: t.tabPlayer, icon: User },
    { id: 'defense', label: t.tabDefense, icon: Shield },
    { id: 'steps', label: t.tabSteps, icon: ListOrdered },
    { id: 'settings', label: t.tabSettings, icon: Settings },
  ];
  // A match only offers what the side holding the phone may change (and see)
  const tabs =
    duelPhase === null
      ? allTabs
      : allTabs.filter(({ id }) => id === 'player' || id === (duelPhase === 'defense' ? 'defense' : ''));

  return (
    <>
      <nav
        className={`area-tabs flex border-t border-slate-800 desk:border-t-0 desk:border-b desk:border-l ${
          isPlaying && !open ? 'short:hidden' : ''
        }`}
      >
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => (active && open ? closePanel() : openPanel(id))}
              aria-expanded={active && open}
              className={`flex h-11 flex-1 items-center justify-center gap-1.5 text-[13px] font-medium desk:h-10 ${
                active
                  ? `desk:text-amber-300 desk:shadow-[inset_0_-2px_0] ${
                      open ? 'text-amber-300' : 'text-slate-400'
                    }`
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          );
        })}
        {open && (
          <button
            onClick={closePanel}
            aria-label={t.close}
            className="flex h-11 w-12 shrink-0 items-center justify-center border-l border-slate-800 text-slate-200 desk:hidden"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        )}
      </nav>
      <aside
        key={tab}
        className={`area-main h-[min(46dvh,24rem)] overflow-y-auto overscroll-contain border-t border-slate-800 p-3 side:h-auto side:min-h-0 side:border-t-0 desk:area-panel desk:block desk:h-auto desk:border-t-0 desk:border-l desk:p-4 ${
          open ? 'block' : 'hidden'
        }`}
      >
        <Body />
      </aside>
    </>
  );
};
