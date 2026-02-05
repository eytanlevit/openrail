'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import { TerrainType } from '@/engine/types/grid';
import { useGameContext } from '@/context/GameContext';
import { gridToScreen, screenToGrid } from './utils';

const MINI_COLORS: Record<TerrainType, string> = {
  [TerrainType.GRASS]: '#4CAF50',
  [TerrainType.WATER]: '#2196F3',
  [TerrainType.FOREST]: '#1B5E20',
  [TerrainType.HILLS]: '#8D6E63',
  [TerrainType.MOUNTAIN]: '#78909C',
  [TerrainType.SAND]: '#FFD54F',
  [TerrainType.DESERT]: '#E65100',
};

const MINIMAP_SIZE = 180;

export default function MiniMap() {
  const { gameStateRef, cameraRef, terrainDirty, tracksDirty, buildingsDirty } = useGameContext();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafId = useRef<number>(0);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const state = gameStateRef.current;
    if (!canvas || !state?.map) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = state.map;
    const ts = MINIMAP_SIZE / Math.max(map.width, map.height);
    const cam = cameraRef.current;

    // Background
    ctx.fillStyle = 'rgba(20, 20, 30, 0.9)';
    ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

    // Terrain
    for (let gy = 0; gy < map.height; gy++) {
      for (let gx = 0; gx < map.width; gx++) {
        const tile = map.tiles[gy]?.[gx];
        if (!tile) continue;
        ctx.fillStyle = MINI_COLORS[tile.terrain];
        ctx.fillRect(gx * ts, gy * ts, Math.ceil(ts), Math.ceil(ts));
      }
    }

    // Tracks
    ctx.fillStyle = '#F44336';
    state.trackPieces.forEach(track => {
      ctx.fillRect(
        track.position.x * ts,
        track.position.y * ts,
        Math.max(1, Math.ceil(ts)),
        Math.max(1, Math.ceil(ts))
      );
    });

    // Cities
    ctx.fillStyle = '#FFFFFF';
    for (const city of state.cities) {
      const size = Math.max(2, ts * 2);
      ctx.beginPath();
      ctx.arc(city.position.x * ts + ts / 2, city.position.y * ts + ts / 2, size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stations
    ctx.fillStyle = '#FFEB3B';
    for (const station of state.stations) {
      const size = Math.max(1.5, ts * 1.5);
      ctx.fillRect(station.position.x * ts - size / 2, station.position.y * ts - size / 2, size, size);
    }

    // Trains
    ctx.fillStyle = '#FF5722';
    for (const train of state.trains) {
      ctx.beginPath();
      ctx.arc(train.position.x * ts + ts / 2, train.position.y * ts + ts / 2, Math.max(2, ts), 0, Math.PI * 2);
      ctx.fill();
    }

    // Viewport rectangle
    const w = window.innerWidth;
    const h = window.innerHeight;
    const topLeft = screenToGrid(0, 0, cam.x, cam.y, cam.zoom);
    const topRight = screenToGrid(w, 0, cam.x, cam.y, cam.zoom);
    const bottomLeft = screenToGrid(0, h, cam.x, cam.y, cam.zoom);
    const bottomRight = screenToGrid(w, h, cam.x, cam.y, cam.zoom);

    const minGX = Math.min(topLeft.x, topRight.x, bottomLeft.x, bottomRight.x);
    const maxGX = Math.max(topLeft.x, topRight.x, bottomLeft.x, bottomRight.x);
    const minGY = Math.min(topLeft.y, topRight.y, bottomLeft.y, bottomRight.y);
    const maxGY = Math.max(topLeft.y, topRight.y, bottomLeft.y, bottomRight.y);

    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(minGX * ts, minGY * ts, (maxGX - minGX) * ts, (maxGY - minGY) * ts);

    rafId.current = requestAnimationFrame(draw);
  }, [gameStateRef, cameraRef]);

  useEffect(() => {
    rafId.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId.current);
  }, [draw]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    const state = gameStateRef.current;
    if (!state?.map) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const ts = MINIMAP_SIZE / Math.max(state.map.width, state.map.height);
    const gx = Math.floor(mx / ts);
    const gy = Math.floor(my / ts);

    // Center camera on clicked grid position
    const screen = gridToScreen(gx, gy);
    cameraRef.current.x = -screen.x * cameraRef.current.zoom + window.innerWidth / 2;
    cameraRef.current.y = -screen.y * cameraRef.current.zoom + window.innerHeight / 2;
    terrainDirty.current = true;
    tracksDirty.current = true;
    buildingsDirty.current = true;
  }, [gameStateRef, cameraRef, terrainDirty, tracksDirty, buildingsDirty]);

  return (
    <div className="fixed bottom-4 right-4 z-40 rounded-lg overflow-hidden shadow-lg border border-gray-700">
      <canvas
        ref={canvasRef}
        width={MINIMAP_SIZE}
        height={MINIMAP_SIZE}
        className="cursor-pointer"
        onClick={handleClick}
      />
    </div>
  );
}
