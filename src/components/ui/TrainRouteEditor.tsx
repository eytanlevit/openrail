'use client';

import React, { useState, useCallback } from 'react';
import { useGameContext } from '@/context/GameContext';
import { Route, RouteStop, RouteAction, WaitCondition } from '@/engine/types/train';
import { CargoType } from '@/engine/types/economy';

export default function TrainRouteEditor() {
  const {
    showRouteEditor, setShowRouteEditor, editingTrainId, setEditingTrainId,
    gameStateRef, addNotification,
  } = useGameContext();

  const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
  const [routeName, setRouteName] = useState('');

  if (!showRouteEditor || !editingTrainId) return null;

  const state = gameStateRef.current;
  if (!state) return null;

  const train = state.trains.find(t => t.id === editingTrainId);
  if (!train) return null;

  const stations = state.stations.filter(s => s.ownerId === state.playerCompanyId);

  const addStop = (stationId: string) => {
    const station = stations.find(s => s.id === stationId);
    if (!station) return;

    const stop: RouteStop = {
      stationId,
      actions: [
        { type: 'unload', cargoType: 'all' },
        { type: 'load', cargoType: 'all' },
      ],
      waitCondition: { type: 'any_load' },
    };
    setRouteStops(prev => [...prev, stop]);
  };

  const removeStop = (index: number) => {
    setRouteStops(prev => prev.filter((_, i) => i !== index));
  };

  const saveRoute = () => {
    if (routeStops.length < 2) {
      addNotification('Route needs at least 2 stops!', 'warning');
      return;
    }

    const route: Route = {
      id: `route_${Date.now()}`,
      name: routeName || `Route ${train.name}`,
      stops: routeStops,
      color: '#FFD700',
    };

    train.route = route;
    train.currentRouteStopIndex = 0;

    // If train is in depot, start it
    if (train.state === 'in_depot') {
      train.state = 'running' as any;
      // Find path to first stop
      const firstStop = routeStops[0];
      const station = state.stations.find(s => s.id === firstStop.stationId);
      if (station) {
        // Simple pathfinding: just set the target
        // The simulation will handle actual pathfinding
        train.pathTrackIds = [];
        train.pathIndex = 0;
      }
    }

    addNotification(`Route "${route.name}" set for ${train.name}`, 'success');
    setShowRouteEditor(false);
    setEditingTrainId(null);
    setRouteStops([]);
    setRouteName('');
  };

  const cancel = () => {
    setShowRouteEditor(false);
    setEditingTrainId(null);
    setRouteStops([]);
    setRouteName('');
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
      <div className="bg-gray-900 border border-gray-700 rounded-lg w-96 max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b border-gray-700">
          <h2 className="text-white font-bold text-sm">Route Editor - {train.name}</h2>
          <button onClick={cancel} className="text-gray-400 hover:text-white">✕</button>
        </div>

        {/* Route name */}
        <div className="p-3 border-b border-gray-700">
          <input
            type="text"
            value={routeName}
            onChange={e => setRouteName(e.target.value)}
            placeholder="Route name..."
            className="w-full bg-gray-800 text-white text-xs rounded p-2 border border-gray-600 focus:border-amber-500 outline-none"
          />
        </div>

        {/* Current stops */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {routeStops.length === 0 ? (
            <div className="text-gray-500 text-xs text-center py-4">
              Add stations to create a route
            </div>
          ) : (
            routeStops.map((stop, i) => {
              const station = stations.find(s => s.id === stop.stationId);
              return (
                <div key={i} className="flex items-center gap-2 bg-gray-800 rounded p-2">
                  <span className="text-amber-400 text-xs font-bold w-6">{i + 1}.</span>
                  <span className="text-white text-xs flex-1">{station?.name || 'Unknown'}</span>
                  <select
                    value={stop.waitCondition.type}
                    onChange={e => {
                      const newStops = [...routeStops];
                      newStops[i] = { ...stop, waitCondition: { type: e.target.value as any } };
                      setRouteStops(newStops);
                    }}
                    className="bg-gray-700 text-gray-300 text-[10px] rounded px-1 py-0.5"
                  >
                    <option value="any_load">Any load</option>
                    <option value="full_load">Full load</option>
                    <option value="none">No wait</option>
                  </select>
                  <button
                    onClick={() => removeStop(i)}
                    className="text-red-400 hover:text-red-300 text-xs"
                  >
                    ✕
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Add station */}
        <div className="p-3 border-t border-gray-700">
          <select
            onChange={e => { if (e.target.value) addStop(e.target.value); e.target.value = ''; }}
            className="w-full bg-gray-800 text-white text-xs rounded p-1.5 border border-gray-600 mb-2"
            defaultValue=""
          >
            <option value="">+ Add station stop...</option>
            {stations.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <div className="flex gap-2">
            <button
              onClick={saveRoute}
              disabled={routeStops.length < 2}
              className="flex-1 py-2 bg-amber-700 hover:bg-amber-600 disabled:bg-gray-700 disabled:text-gray-500 rounded text-white text-xs font-medium transition-colors"
            >
              Save Route
            </button>
            <button
              onClick={cancel}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded text-gray-300 text-xs transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
