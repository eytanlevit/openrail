'use client';

import React, { useState } from 'react';
import { useGameContext } from '@/context/GameContext';
import { StationType, STATION_CONFIG } from '@/engine/types/station';

export default function BuildMenu() {
  const { selectedTool, buildStation, money } = useGameContext();
  const [selectedStationType, setSelectedStationType] = useState<StationType>(StationType.DEPOT);

  if (selectedTool !== 'station') return null;

  const stationTypes: Array<{ type: StationType; label: string; icon: string }> = [
    { type: StationType.DEPOT, label: 'Depot', icon: '🏚️' },
    { type: StationType.STATION, label: 'Station', icon: '🏢' },
    { type: StationType.TERMINAL, label: 'Terminal', icon: '🏛️' },
  ];

  return (
    <div className="fixed left-16 top-14 bg-gray-900/95 backdrop-blur-sm border border-gray-700 rounded-lg p-3 z-40 w-56">
      <h3 className="text-white text-sm font-bold mb-2">Build Station</h3>
      <p className="text-gray-400 text-xs mb-3">Click on map to place. Must be on/near track.</p>

      <div className="space-y-2">
        {stationTypes.map(st => {
          const config = STATION_CONFIG[st.type];
          const canAfford = money >= config.cost;
          return (
            <button
              key={st.type}
              onClick={() => setSelectedStationType(st.type)}
              className={`w-full flex items-center gap-2 p-2 rounded transition-colors text-left ${
                selectedStationType === st.type
                  ? 'bg-amber-700 border border-amber-500'
                  : canAfford
                  ? 'bg-gray-800 hover:bg-gray-700 border border-transparent'
                  : 'bg-gray-800 opacity-50 border border-transparent'
              }`}
            >
              <span className="text-lg">{st.icon}</span>
              <div className="flex-1">
                <div className="text-white text-xs font-medium">{st.label}</div>
                <div className="text-gray-400 text-[10px]">
                  ${config.cost.toLocaleString()} · {config.platforms} platform{config.platforms > 1 ? 's' : ''} · {config.serviceRadius} tile radius
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 pt-2 border-t border-gray-700">
        <div className="text-gray-500 text-[10px]">
          Selected: <span className="text-amber-400">{selectedStationType}</span> · Cost: <span className="text-green-400">${STATION_CONFIG[selectedStationType].cost.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}
