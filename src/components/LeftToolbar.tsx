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

const TOOLS: {
  id: InteractionTool;
  label: string;
  short: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'select', label: 'Select & Drag Players', short: 'Move', icon: MousePointer2 },
  { id: 'draw_run', label: 'Draw Run / Cut Route', short: 'Route', icon: Route },
  { id: 'draw_screen', label: 'Draw Screen Route', short: 'Screen', icon: ShieldAlert },
  { id: 'draw_pass', label: 'Link Scripted Pass', short: 'Pass', icon: ArrowUpRight },
];

export const LeftToolbar: React.FC = () => {
  const {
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

  return (
    <aside className="flex w-16 shrink-0 flex-col items-center justify-between border-r border-slate-800 bg-slate-900/90 py-3">
      {/* Drawing & Interaction tools */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
          Tools
        </span>
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTool(t.id)}
              title={t.label}
              className={`flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.short}</span>
            </button>
          );
        })}

        <div className="my-1.5 h-px w-8 bg-slate-800" />

        <button
          onClick={clearActiveStepActions}
          title="Clear all routes & passes in the current step"
          className="flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold text-rose-400/80 hover:bg-rose-500/15 hover:text-rose-300 transition cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          <span>Clear</span>
        </button>
      </div>

      {/* Visual overlay toggles */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
          View
        </span>
        <OverlayBtn
          active={showRoutes}
          onClick={() => toggleOverlay('showRoutes')}
          title="Toggle drawn routes"
          icon={<Eye className="h-4 w-4" />}
          label="Routes"
        />
        <OverlayBtn
          active={showOpenness}
          onClick={() => toggleOverlay('showOpenness')}
          title="Toggle open-shooter halos"
          icon={<Sparkles className="h-4 w-4" />}
          label="Open"
        />
        <OverlayBtn
          active={showDefenseLinks}
          onClick={() => toggleOverlay('showDefenseLinks')}
          title="Toggle defensive matchup lines"
          icon={<Link2 className="h-4 w-4" />}
          label="Match"
        />
        <OverlayBtn
          active={showTrails}
          onClick={() => toggleOverlay('showTrails')}
          title="Toggle movement trails"
          icon={<Activity className="h-4 w-4" />}
          label="Trails"
        />
        <OverlayBtn
          active={showGrid}
          onClick={() => toggleOverlay('showGrid')}
          title="Toggle 1-meter tactical grid"
          icon={<Grid3x3 className="h-4 w-4" />}
          label="Grid"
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
