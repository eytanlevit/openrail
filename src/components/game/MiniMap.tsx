'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import { MapData, TerrainType } from '@/engine/types/grid';
import { TrackPiece } from '@/engine/types/track';
import { Station } from '@/engine/types/station';
import { City } from '@/engine/types/economy';
import { screenToGrid } from './utils';

// ── Minimap terrain colors ───────────────────────────────────────────────

const MINI_COLORS: Record<TerrainType, string> = {
  [TerrainType.GRASS]:    '#4CAF50',
  [TerrainType.WATER]:    '#2196F3',
  [TerrainType.FOREST]:   '#1B5E20',
  [TerrainType.HILLS]:    '#8D6E63',
  [TerrainType.MOUNTAIN]: '#78909C',
  [TerrainType.SAND]:     '#FFD54F',
  [TerrainType.DESERT]:   '#E65100',
};

// ── Props ────────────────────────────────────────────────────────────────

export interface MiniMapProps {
  map: MapData | null;
  tracks: TrackPiece[];
  stations: Station[];
  cities: City[];
  cameraX: number;
  cameraY: number;
  zoom: number;
  canvasWidth: number;
  canvasHeight: number;
  onNavigate?: (gx: number, gy: number) => void;
}

// ── Component ────────────────────────────────────────────────────────────

const MINIMAP_SIZE = 200;

export function MiniMap({
  map,
  tracks,
  stations,
  cities,
  cameraX,
  cameraY,
  zoom,
  canvasWidth,
  canvasHeight,
  onNavigate,
}: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const tileSize = map ? MINIMAP_SIZE / Math.max(map.width, map.height) : 1;

  // ── Render minimap ───────────────────────────────────────────────────

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ts = tileSize;

    // Background
    ctx.fillStyle = 'rgba(20, 20, 30, 0.85)';
    ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

    // Terrain dots
    for (let gy = 0; gy < map.height; gy++) {
      for (let gx = 0; gx < map.width; gx++) {
        const tile = map.tiles[gy]?.[gx];
        if (!tile) continue;
        ctx.fillStyle = MINI_COLORS[tile.terrain];
        ctx.fillRect(gx * ts, gy * ts, Math.ceil(ts), Math.ceil(ts));
      }
    }

    // Tracks (red lines)
    ctx.fillStyle = '#F44336';
    for (const track of tracks) {
      ctx.fillRect(
        track.position.x * ts,
        track.position.y * ts,
        Math.max(1, Math.ceil(ts)),
        Math.max(1, Math.ceil(ts))
      );
    }

    // Cities / stations (white dots)
    ctx.fillStyle = '#FFFFFF';
    for (const city of cities) {
      const size = Math.max(2, ts * 2);
      ctx.beginPath();
      ctx.arc(city.position.x * ts + ts / 2, city.position.y * ts + ts / 2, size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFEB3B';
    for (const station of stations) {
      const size = Math.max(1.5, ts * 1.5);
      ctx.fillRect(
        station.position.x * ts - size / 2,
        station.position.y * ts - size / 2,
        size,
        size
      );
    }

    // Viewport rectangle (bounding box of visible grid area)
    // Because isometric projection rotates the grid, the viewport in grid space
    // is a diamond. We approximate with a bounding rectangle from all 4 corners.
    const topLeft = screenToGrid(0, 0, cameraX, cameraY, zoom);
    const topRight = screenToGrid(canvasWidth, 0, cameraX, cameraY, zoom);
    const bottomLeft = screenToGrid(0, canvasHeight, cameraX, cameraY, zoom);
    const bottomRight = screenToGrid(canvasWidth, canvasHeight, cameraX, cameraY, zoom);

    const minGX = Math.min(topLeft.x, topRight.x, bottomLeft.x, bottomRight.x);
    const maxGX = Math.max(topLeft.x, topRight.x, bottomLeft.x, bottomRight.x);
    const minGY = Math.min(topLeft.y, topRight.y, bottomLeft.y, bottomRight.y);
    const maxGY = Math.max(topLeft.y, topRight.y, bottomLeft.y, bottomRight.y);

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      minGX * ts,
      minGY * ts,
      (maxGX - minGX) * ts,
      (maxGY - minGY) * ts
    );
  }, [map, tracks, stations, cities, cameraX, cameraY, zoom, canvasWidth, canvasHeight, tileSize]);

  useEffect(() => {
    draw();
  }, [draw]);

  // ── Click to navigate ────────────────────────────────────────────────

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!onNavigate || !map) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const gx = Math.floor(mx / tileSize);
      const gy = Math.floor(my / tileSize);

      onNavigate(gx, gy);
    },
    [onNavigate, map, tileSize]
  );

  return (
    <div className="absolute bottom-4 right-4 z-50 rounded-lg overflow-hidden shadow-lg border border-gray-700">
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
