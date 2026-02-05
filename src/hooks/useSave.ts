'use client';

import { useEffect, useCallback } from 'react';
import { useGameContext } from '@/context/GameContext';
import lzString from 'lz-string';

const SAVE_KEY = 'railroad_tycoon_save';
const AUTO_SAVE_INTERVAL = 60000; // 1 minute

export function useSave() {
  const { gameStateRef, addNotification, initGame, isGameInitialized } = useGameContext();

  const save = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;

    // Serialize Maps to plain objects
    const serializable = {
      ...state,
      trackPieces: Array.from(state.trackPieces.entries()),
      industries: state.industries.map(i => ({
        ...i,
        stockpile: Array.from(i.stockpile.entries()),
        inputBuffer: Array.from(i.inputBuffer.entries()),
      })),
      cities: state.cities.map(c => ({
        ...c,
        demand: Array.from(c.demand.entries()),
        satisfaction: Array.from(c.satisfaction.entries()),
      })),
      stations: state.stations.map(s => ({
        ...s,
        cargo: Array.from(s.cargo.entries()),
      })),
    };

    try {
      const json = JSON.stringify(serializable);
      const compressed = lzString.compressToUTF16(json);
      localStorage.setItem(SAVE_KEY, compressed);
    } catch (e) {
      console.error('Save failed:', e);
    }
  }, [gameStateRef]);

  const load = useCallback((): boolean => {
    try {
      const compressed = localStorage.getItem(SAVE_KEY);
      if (!compressed) return false;

      const json = lzString.decompressFromUTF16(compressed);
      if (!json) return false;

      const data = JSON.parse(json);

      // Rebuild Maps
      data.trackPieces = new Map(data.trackPieces);
      data.industries = data.industries.map((i: any) => ({
        ...i,
        stockpile: new Map(i.stockpile),
        inputBuffer: new Map(i.inputBuffer),
      }));
      data.cities = data.cities.map((c: any) => ({
        ...c,
        demand: new Map(c.demand),
        satisfaction: new Map(c.satisfaction),
      }));
      data.stations = data.stations.map((s: any) => ({
        ...s,
        cargo: new Map(s.cargo),
      }));

      gameStateRef.current = data;
      addNotification('Game loaded!', 'success');
      return true;
    } catch (e) {
      console.error('Load failed:', e);
      return false;
    }
  }, [gameStateRef, addNotification]);

  // Auto-save
  useEffect(() => {
    if (!isGameInitialized) return;

    const interval = setInterval(save, AUTO_SAVE_INTERVAL);
    return () => clearInterval(interval);
  }, [isGameInitialized, save]);

  return { save, load };
}
