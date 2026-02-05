'use client';

import React from 'react';
import { useGameContext } from '@/context/GameContext';
import { CargoType } from '@/engine/types/economy';

const CARGO_ICONS: Record<string, string> = {
  [CargoType.PASSENGERS]: '👥',
  [CargoType.MAIL]: '📬',
  [CargoType.COAL]: '⛏️',
  [CargoType.IRON]: '🔩',
  [CargoType.LUMBER]: '🪵',
  [CargoType.GRAIN]: '🌾',
  [CargoType.LIVESTOCK]: '🐄',
  [CargoType.GOODS]: '📦',
  [CargoType.STEEL]: '🔧',
  [CargoType.BEER]: '🍺',
  [CargoType.FOOD]: '🍖',
  [CargoType.OIL]: '🛢️',
};

export default function StationPanel() {
  const { selectedStationId, setSelectedStationId, gameStateRef } = useGameContext();

  if (!selectedStationId) return null;

  const state = gameStateRef.current;
  if (!state) return null;

  const station = state.stations.find(s => s.id === selectedStationId);
  if (!station) return null;

  const cargoEntries: Array<[string, number]> = [];
  station.cargo.forEach((amount, type) => {
    if (amount > 0) cargoEntries.push([type, amount]);
  });

  return (
    <div className="fixed left-16 bottom-4 bg-gray-900/95 backdrop-blur-sm border border-gray-700 rounded-lg p-3 z-40 w-64">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-white text-sm font-bold">{station.name}</h3>
        <button onClick={() => setSelectedStationId(null)} className="text-gray-400 hover:text-white text-xs">✕</button>
      </div>

      <div className="text-gray-400 text-xs mb-2">
        Type: <span className="text-amber-400 capitalize">{station.type}</span> · Radius: {station.serviceRadius} tiles
      </div>

      {/* Served entities */}
      <div className="text-gray-400 text-[10px] mb-2">
        {station.servedCityIds.length > 0 && (
          <span>Serving {station.servedCityIds.length} {station.servedCityIds.length === 1 ? 'city' : 'cities'}</span>
        )}
        {station.servedIndustryIds.length > 0 && (
          <span> · {station.servedIndustryIds.length} {station.servedIndustryIds.length === 1 ? 'industry' : 'industries'}</span>
        )}
      </div>

      {/* Cargo */}
      <div className="border-t border-gray-700 pt-2">
        <h4 className="text-gray-300 text-[10px] font-medium mb-1">Cargo Waiting:</h4>
        {cargoEntries.length === 0 ? (
          <div className="text-gray-500 text-[10px]">No cargo</div>
        ) : (
          <div className="grid grid-cols-2 gap-1">
            {cargoEntries.map(([type, amount]) => (
              <div key={type} className="flex items-center gap-1 text-[10px]">
                <span>{CARGO_ICONS[type] || '📦'}</span>
                <span className="text-gray-300 capitalize">{type}</span>
                <span className="text-amber-400 font-mono ml-auto">{amount}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Monthly stats */}
      <div className="border-t border-gray-700 pt-2 mt-2 text-[10px]">
        <div className="flex justify-between text-gray-400">
          <span>Monthly Revenue:</span>
          <span className="text-green-400 font-mono">${station.monthlyRevenue.toLocaleString()}</span>
        </div>
        <div className="flex justify-between text-gray-400">
          <span>Cargo Handled:</span>
          <span className="text-blue-400 font-mono">{station.monthlyCargoHandled}</span>
        </div>
      </div>
    </div>
  );
}
