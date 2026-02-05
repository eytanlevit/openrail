'use client';

import React, { useState } from 'react';
import { useGameContext } from '@/context/GameContext';
import { getAvailableLocomotives } from '@/engine/data/locomotives';
import { TrainState, Locomotive } from '@/engine/types/train';

const STATE_LABELS: Record<TrainState, { label: string; color: string }> = {
  [TrainState.RUNNING]: { label: 'Running', color: 'text-green-400' },
  [TrainState.LOADING]: { label: 'Loading', color: 'text-blue-400' },
  [TrainState.WAITING_SIGNAL]: { label: 'Waiting', color: 'text-yellow-400' },
  [TrainState.BROKEN_DOWN]: { label: 'Broken', color: 'text-red-400' },
  [TrainState.IN_DEPOT]: { label: 'In Depot', color: 'text-gray-400' },
};

export default function TrainPanel() {
  const {
    showTrainPanel, setShowTrainPanel, gameStateRef, buyTrain, money,
    setShowRouteEditor, setEditingTrainId, cameraRef,
  } = useGameContext();
  const [showBuyMenu, setShowBuyMenu] = useState(false);
  const [selectedStation, setSelectedStation] = useState<string | null>(null);

  if (!showTrainPanel) return null;

  const state = gameStateRef.current;
  if (!state) return null;

  const trains = state.trains;
  const stations = state.stations.filter(s => s.ownerId === state.playerCompanyId);
  const locos = getAvailableLocomotives(state.time.year);

  const handleBuyTrain = (loco: Locomotive) => {
    if (!selectedStation) return;
    const success = buyTrain(loco, selectedStation);
    if (success) setShowBuyMenu(false);
  };

  const handleTrainClick = (trainId: string) => {
    const train = trains.find(t => t.id === trainId);
    if (train) {
      // Center camera on train
      const gridToScreenX = (train.position.x - train.position.y) * 32;
      const gridToScreenY = (train.position.x + train.position.y) * 19.2;
      cameraRef.current.x = -gridToScreenX;
      cameraRef.current.y = -gridToScreenY;
    }
  };

  const handleSetRoute = (trainId: string) => {
    setEditingTrainId(trainId);
    setShowRouteEditor(true);
  };

  return (
    <div className="fixed right-0 top-12 bottom-0 w-72 bg-gray-900/95 backdrop-blur-sm border-l border-gray-700 z-40 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-gray-700">
        <h2 className="text-white font-bold text-sm">Trains</h2>
        <button onClick={() => setShowTrainPanel(false)} className="text-gray-400 hover:text-white">✕</button>
      </div>

      {/* Train list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {trains.length === 0 ? (
          <div className="text-gray-500 text-xs text-center py-8">
            No trains yet. Buy one to get started!
          </div>
        ) : (
          trains.map(train => {
            const stateInfo = STATE_LABELS[train.state];
            return (
              <div
                key={train.id}
                className="bg-gray-800 rounded-lg p-2 cursor-pointer hover:bg-gray-750 border border-gray-700"
                onClick={() => handleTrainClick(train.id)}
              >
                <div className="flex items-center justify-between">
                  <span className="text-white text-xs font-medium">{train.name}</span>
                  <span className={`text-[10px] ${stateInfo.color}`}>{stateInfo.label}</span>
                </div>
                <div className="text-gray-400 text-[10px] mt-1">
                  {train.locomotive.name} · {train.cars.length} cars
                </div>
                <div className="flex gap-1 mt-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); handleSetRoute(train.id); }}
                    className="px-2 py-0.5 bg-blue-800 hover:bg-blue-700 rounded text-[10px] text-blue-200 transition-colors"
                  >
                    {train.route ? 'Edit Route' : 'Set Route'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Buy train section */}
      <div className="border-t border-gray-700 p-2">
        {!showBuyMenu ? (
          <button
            onClick={() => setShowBuyMenu(true)}
            disabled={stations.length === 0}
            className="w-full py-2 bg-amber-700 hover:bg-amber-600 disabled:bg-gray-700 disabled:text-gray-500 rounded text-white text-xs font-medium transition-colors"
          >
            {stations.length === 0 ? 'Build a station first' : 'Buy Train'}
          </button>
        ) : (
          <div className="space-y-2">
            {/* Station selector */}
            <select
              value={selectedStation || ''}
              onChange={e => setSelectedStation(e.target.value || null)}
              className="w-full bg-gray-800 text-white text-xs rounded p-1.5 border border-gray-600"
            >
              <option value="">Select depot station...</option>
              {stations.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>

            {/* Locomotive list */}
            <div className="max-h-48 overflow-y-auto space-y-1">
              {locos.map(loco => (
                <button
                  key={loco.id}
                  onClick={() => handleBuyTrain(loco)}
                  disabled={!selectedStation || money < loco.cost + 6000}
                  className="w-full flex items-center justify-between p-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 rounded text-left transition-colors"
                >
                  <div>
                    <div className="text-white text-[10px] font-medium">{loco.name} ({loco.year})</div>
                    <div className="text-gray-400 text-[9px]">
                      Speed: {loco.maxSpeed} · Power: {loco.power} · {loco.fuelType}
                    </div>
                  </div>
                  <div className="text-green-400 text-[10px] font-mono">
                    ${loco.cost.toLocaleString()}
                  </div>
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowBuyMenu(false)}
              className="w-full py-1 bg-gray-700 hover:bg-gray-600 rounded text-gray-300 text-xs transition-colors"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
