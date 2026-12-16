import React from 'react';
import {
  MousePointer2,
  Route,
  ShieldAlert,
  ArrowUpRight,
  Trash2,
  Eye,
  Link2,
  Sparkles,
  Activity,
  Grid3x3,
} from 'lucide-react';
import { useSimStore } from '../store/useSimStore';
import { InteractionTool } from '../types/basketball';
import { TRANSLATIONS } from '../i18n/translations';

export const LeftToolbar: React.FC = () => {
  const {
    language,
    tool,
    setTool,
    clearActiveStepActions,
    showRoutes,
    showDefenseLinks,
    showOpenness,
    showTrails,
    showGrid,
    toggleOverlay,
  } = useSimStore();

  const t = TRANSLATIONS[language];

  const tools: {
    id: InteractionTool;
    label: string;
    short: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'select', label: t.toolMoveTip, short: t.toolMove, icon: MousePointer2 },
    { id: 'draw_run', label: t.toolRouteTip, short: t.toolRoute, icon: Route },
    { id: 'draw_screen', label: t.toolScreenTip, short: t.toolScreen, icon: ShieldAlert },
    { id: 'draw_pass', label: t.toolPassTip, short: t.toolPass, icon: ArrowUpRight },
  ];

  return (
    <aside className="flex w-16 shrink-0 flex-col items-center justify-between border-r border-slate-800 bg-slate-900/90 py-3">
      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
          {t.toolsHeader}
        </span>
        {tools.map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTool(item.id)}
              title={item.label}
              className={`flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.short}</span>
            </button>
          );
        })}

        <div className="my-1.5 h-px w-8 bg-slate-800" />

        <button
          onClick={clearActiveStepActions}
          title={t.toolClearTip}
          className="flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold text-rose-400/80 hover:bg-rose-500/15 hover:text-rose-300 transition cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          <span>{t.toolClear}</span>
        </button>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
          {t.viewHeader}
        </span>
        <OverlayBtn
          active={showRoutes}
          onClick={() => toggleOverlay('showRoutes')}
          title={t.viewRoutes}
          icon={<Eye className="h-4 w-4" />}
          label={t.viewRoutes}
        />
        <OverlayBtn
          active={showOpenness}
          onClick={() => toggleOverlay('showOpenness')}
          title={t.viewOpen}
          icon={<Sparkles className="h-4 w-4" />}
          label={t.viewOpen}
        />
        <OverlayBtn
          active={showDefenseLinks}
          onClick={() => toggleOverlay('showDefenseLinks')}
          title={t.viewMatch}
          icon={<Link2 className="h-4 w-4" />}
          label={t.viewMatch}
        />
        <OverlayBtn
          active={showTrails}
          onClick={() => toggleOverlay('showTrails')}
          title={t.viewTrails}
          icon={<Activity className="h-4 w-4" />}
          label={t.viewTrails}
        />
        <OverlayBtn
          active={showGrid}
          onClick={() => toggleOverlay('showGrid')}
          title={t.viewGrid}
          icon={<Grid3x3 className="h-4 w-4" />}
          label={t.viewGrid}
        />
      </div>
    </aside>
  );
};

const OverlayBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, title, icon, label }) => (
  <button
    onClick={onClick}
    title={title}
    className={`flex w-12 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition cursor-pointer ${
      active
        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
        : 'text-slate-500 hover:bg-slate-800 hover:text-slate-300 border border-transparent'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);
