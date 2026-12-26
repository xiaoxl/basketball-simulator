import React, { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { CourtCanvas } from './components/CourtCanvas';
import { EditDock } from './components/EditDock';
import { Panel } from './components/panel/Panel';
import { PlayBar } from './components/PlayBar';
import { DuelBar, DuelResult, DuelScreens } from './components/Duel';
import { useDuelStore } from './store/useDuelStore';
import { useSimStore } from './store/useSimStore';

export const App: React.FC = () => {
  const duelPhase = useDuelStore((s) => s.phase);
  const editing = duelPhase === null || duelPhase === 'offense';

  // Spacebar to toggle Play/Pause, R to Reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        useDuelStore.getState().phase !== null ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        useSimStore.getState().togglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        useSimStore.getState().resetSim();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="app-grid bg-slate-950 text-slate-100">
      <TopBar />
      <CourtCanvas />
      {editing && <EditDock />}
      {(editing || duelPhase === 'defense') && <Panel />}
      {duelPhase === null ? <PlayBar /> : <DuelBar />}
      <DuelResult />
      <DuelScreens />
    </div>
  );
};

export default App;
