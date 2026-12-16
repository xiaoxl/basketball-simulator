import React, { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { LeftToolbar } from './components/LeftToolbar';
import { CourtCanvas } from './components/CourtCanvas';
import { RightInspector } from './components/RightInspector';
import { BottomControls } from './components/BottomControls';
import { useSimStore } from './store/useSimStore';

export const App: React.FC = () => {
  // Spacebar to toggle Play/Pause, R to Reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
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
    <div className="flex h-screen w-screen flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <TopBar />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftToolbar />
        <CourtCanvas />
        <RightInspector />
      </div>
      <BottomControls />
    </div>
  );
};

export default App;
