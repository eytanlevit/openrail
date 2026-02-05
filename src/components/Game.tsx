'use client';

import React, { useEffect, useState } from 'react';
import { GameProvider, useGameContext } from '@/context/GameContext';
import TopBar from '@/components/ui/TopBar';
import Sidebar from '@/components/ui/Sidebar';
import BuildMenu from '@/components/ui/BuildMenu';
import NotificationBar from '@/components/ui/NotificationBar';
import TrainPanel from '@/components/ui/TrainPanel';
import TrainRouteEditor from '@/components/ui/TrainRouteEditor';
import StationPanel from '@/components/ui/StationPanel';
import EconomyPanel from '@/components/ui/EconomyPanel';
import { useGameLoop } from '@/hooks/useGameLoop';
import { useInput } from '@/hooks/useInput';
import { useSave } from '@/hooks/useSave';

function GameInner() {
  const { initGame, isGameInitialized } = useGameContext();
  const [loading, setLoading] = useState(true);
  const [CanvasRenderer, setCanvasRenderer] = useState<React.ComponentType | null>(null);
  const [MiniMap, setMiniMap] = useState<React.ComponentType | null>(null);

  // Initialize game
  useEffect(() => {
    initGame().then(() => setLoading(false));
  }, [initGame]);

  // Lazy load canvas components to avoid SSR issues
  useEffect(() => {
    import('@/components/game/CanvasRenderer').then(mod => setCanvasRenderer(() => mod.default));
    import('@/components/game/MiniMap').then(mod => setMiniMap(() => mod.default));
  }, []);

  // Hooks
  useGameLoop();
  useInput();
  useSave();

  if (loading || !isGameInitialized) {
    return (
      <div className="fixed inset-0 bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">🚂</div>
          <div className="text-white text-xl font-bold mb-2">Railroad Tycoon</div>
          <div className="text-gray-400 text-sm">Generating world...</div>
          <div className="mt-4 w-48 h-1 bg-gray-800 rounded-full overflow-hidden">
            <div className="h-full bg-amber-500 rounded-full animate-pulse w-3/4" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-gray-950 overflow-hidden">
      {/* Canvas layers */}
      {CanvasRenderer && <CanvasRenderer />}

      {/* Minimap */}
      {MiniMap && <MiniMap />}

      {/* UI Overlays */}
      <TopBar />
      <Sidebar />
      <BuildMenu />
      <NotificationBar />
      <TrainPanel />
      <TrainRouteEditor />
      <StationPanel />
      <EconomyPanel />
    </div>
  );
}

export default function Game() {
  return (
    <GameProvider>
      <GameInner />
    </GameProvider>
  );
}
