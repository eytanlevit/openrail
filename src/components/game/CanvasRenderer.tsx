'use client';

import React, { useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import { RenderStyle } from './styles/RenderStyle';
import { gridToScreen, isInViewport, getVisibleTileRange } from './utils';
import {
  LAYER_COUNT,
  CanvasLayer,
  DEFAULT_ZOOM,
  MIN_ZOOM,
  MAX_ZOOM,
  HALF_TILE_W,
  HALF_TILE_H,
} from './constants';
import { MapData, Tile } from '@/engine/types/grid';
import { TrackPiece } from '@/engine/types/track';
import { TrainRenderData } from '@/engine/types/train';
import { Station } from '@/engine/types/station';
import { Industry, City } from '@/engine/types/economy';

// ── Types ────────────────────────────────────────────────────────────────

export interface GameStateRef {
  map: MapData | null;
  tracks: TrackPiece[];
  trains: TrainRenderData[];
  stations: Station[];
  industries: Industry[];
  cities: City[];
}

export interface CanvasRendererProps {
  gameState: React.RefObject<GameStateRef | null>;
  currentStyle: RenderStyle;
  onTileClick?: (gx: number, gy: number) => void;
  onTileDrag?: (gx: number, gy: number) => void;
  selectedTool?: string | null;
  hoverTile?: { x: number; y: number } | null;
  hoverValid?: boolean;
}

export interface CanvasRendererHandle {
  markDirty(layer: CanvasLayer): void;
  markAllDirty(): void;
  getCamera(): { x: number; y: number; zoom: number };
  setCamera(x: number, y: number, zoom: number): void;
}

// ── Component ────────────────────────────────────────────────────────────

export const CanvasRenderer = forwardRef<CanvasRendererHandle, CanvasRendererProps>(
  function CanvasRenderer(
    { gameState, currentStyle, onTileClick, onTileDrag, selectedTool, hoverTile, hoverValid },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRefs = useRef<(HTMLCanvasElement | null)[]>(new Array(LAYER_COUNT).fill(null));

    // Camera state in refs for perf (avoids re-renders)
    const cameraX = useRef(0);
    const cameraY = useRef(0);
    const zoom = useRef(DEFAULT_ZOOM);

    // Dirty flags
    const dirty = useRef<boolean[]>(new Array(LAYER_COUNT).fill(true));

    // Mouse interaction state
    const isPanning = useRef(false);
    const isDragging = useRef(false);
    const lastMouseX = useRef(0);
    const lastMouseY = useRef(0);

    // Animation frame handle
    const rafId = useRef<number>(0);

    // ── Imperative handle ──────────────────────────────────────────────

    useImperativeHandle(ref, () => ({
      markDirty(layer: CanvasLayer) {
        dirty.current[layer] = true;
      },
      markAllDirty() {
        dirty.current.fill(true);
      },
      getCamera() {
        return { x: cameraX.current, y: cameraY.current, zoom: zoom.current };
      },
      setCamera(x: number, y: number, z: number) {
        cameraX.current = x;
        cameraY.current = y;
        zoom.current = z;
        dirty.current.fill(true);
      },
    }));

    // ── Canvas sizing ──────────────────────────────────────────────────

    const resizeCanvases = useCallback(() => {
      const container = containerRef.current;
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      const dpr = window.devicePixelRatio || 1;

      for (const canvas of canvasRefs.current) {
        if (!canvas) continue;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.scale(dpr, dpr);
      }
      dirty.current.fill(true);
    }, []);

    // ── Render functions ───────────────────────────────────────────────

    const renderTerrain = useCallback(
      (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const state = gameState.current;
        if (!state?.map) return;
        const map = state.map;
        const cx = cameraX.current;
        const cy = cameraY.current;
        const z = zoom.current;

        ctx.clearRect(0, 0, w, h);
        ctx.save();

        const range = getVisibleTileRange(w, h, cx, cy, z, map.width);

        // Iterate in isometric depth order
        for (let gy = range.minY; gy <= range.maxY; gy++) {
          for (let gx = range.minX; gx <= range.maxX; gx++) {
            const tile = map.tiles[gy]?.[gx];
            if (!tile) continue;

            const screen = gridToScreen(gx, gy, tile.elevation);
            const sx = screen.x * z + cx;
            const sy = screen.y * z + cy;

            // Viewport cull
            if (sx < -HALF_TILE_W * z * 2 || sx > w + HALF_TILE_W * z * 2) continue;
            if (sy < -HALF_TILE_H * z * 2 || sy > h + HALF_TILE_H * z * 2) continue;

            currentStyle.drawTerrainTile(ctx, tile, sx, sy, z);
          }
        }

        ctx.restore();
      },
      [gameState, currentStyle]
    );

    const renderTracks = useCallback(
      (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const state = gameState.current;
        if (!state) return;
        const cx = cameraX.current;
        const cy = cameraY.current;
        const z = zoom.current;

        ctx.clearRect(0, 0, w, h);
        ctx.save();

        for (const track of state.tracks) {
          const screen = gridToScreen(track.position.x, track.position.y, track.elevation);
          const sx = screen.x * z + cx;
          const sy = screen.y * z + cy;

          if (!isInViewport(screen.x, screen.y, w, h, cx, cy, z)) continue;

          currentStyle.drawTrackPiece(ctx, track, sx, sy, z);
        }

        ctx.restore();
      },
      [gameState, currentStyle]
    );

    const renderBuildings = useCallback(
      (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const state = gameState.current;
        if (!state) return;
        const cx = cameraX.current;
        const cy = cameraY.current;
        const z = zoom.current;

        ctx.clearRect(0, 0, w, h);
        ctx.save();

        // Collect all buildings with their depth for sorting
        type BuildingEntry = {
          depth: number;
          draw: () => void;
        };
        const entries: BuildingEntry[] = [];

        for (const station of state.stations) {
          const screen = gridToScreen(station.position.x, station.position.y);
          const sx = screen.x * z + cx;
          const sy = screen.y * z + cy;
          if (!isInViewport(screen.x, screen.y, w, h, cx, cy, z)) continue;
          entries.push({
            depth: station.position.x + station.position.y,
            draw: () => currentStyle.drawStation(ctx, station, sx, sy, z),
          });
        }

        for (const industry of state.industries) {
          const screen = gridToScreen(industry.position.x, industry.position.y);
          const sx = screen.x * z + cx;
          const sy = screen.y * z + cy;
          if (!isInViewport(screen.x, screen.y, w, h, cx, cy, z)) continue;
          entries.push({
            depth: industry.position.x + industry.position.y,
            draw: () => currentStyle.drawIndustry(ctx, industry, sx, sy, z),
          });
        }

        for (const city of state.cities) {
          const screen = gridToScreen(city.position.x, city.position.y);
          const sx = screen.x * z + cx;
          const sy = screen.y * z + cy;
          if (!isInViewport(screen.x, screen.y, w, h, cx, cy, z)) continue;
          entries.push({
            depth: city.position.x + city.position.y,
            draw: () => currentStyle.drawCity(ctx, city, sx, sy, z),
          });
        }

        // Depth sort (back-to-front)
        entries.sort((a, b) => a.depth - b.depth);
        for (const e of entries) e.draw();

        ctx.restore();
      },
      [gameState, currentStyle]
    );

    const renderTrains = useCallback(
      (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const state = gameState.current;
        if (!state) return;
        const cx = cameraX.current;
        const cy = cameraY.current;
        const z = zoom.current;

        ctx.clearRect(0, 0, w, h);
        ctx.save();

        for (const td of state.trains) {
          // Locomotive
          if (td.screenX * z + cx > -50 && td.screenX * z + cx < w + 50 &&
              td.screenY * z + cy > -50 && td.screenY * z + cy < h + 50) {
            const sx = td.screenX * z + cx;
            const sy = td.screenY * z + cy;
            const route = td.train.route;
            const color = route?.color || '#E53935';
            currentStyle.drawTrain(ctx, sx, sy, td.heading, z, color, td.train.locomotive.name);
          }

          // Cars
          for (const car of td.cars) {
            const carSx = car.screenX * z + cx;
            const carSy = car.screenY * z + cy;
            if (carSx < -50 || carSx > w + 50 || carSy < -50 || carSy > h + 50) continue;
            const route = td.train.route;
            const color = route?.color || '#E53935';
            currentStyle.drawTrainCar(ctx, carSx, carSy, car.heading, z, color, car.type);
          }
        }

        ctx.restore();
      },
      [gameState, currentStyle]
    );

    const renderHover = useCallback(
      (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        ctx.clearRect(0, 0, w, h);
        if (!hoverTile || !selectedTool) return;

        const cx = cameraX.current;
        const cy = cameraY.current;
        const z = zoom.current;

        const screen = gridToScreen(hoverTile.x, hoverTile.y);
        const sx = screen.x * z + cx;
        const sy = screen.y * z + cy;

        if (selectedTool === 'select') {
          currentStyle.drawSelectionHighlight(ctx, sx, sy, z);
        } else {
          currentStyle.drawTrackPreview(ctx, sx, sy, z, hoverValid ?? true);
        }
      },
      [currentStyle, hoverTile, hoverValid, selectedTool]
    );

    // ── Main render loop ───────────────────────────────────────────────

    const render = useCallback(() => {
      const container = containerRef.current;
      if (!container) {
        rafId.current = requestAnimationFrame(render);
        return;
      }
      const w = container.clientWidth;
      const h = container.clientHeight;

      // Always redraw trains (animated layer)
      const trainCanvas = canvasRefs.current[CanvasLayer.TRAINS];
      if (trainCanvas) {
        const ctx = trainCanvas.getContext('2d');
        if (ctx) renderTrains(ctx, w, h);
      }

      // Redraw dirty static layers
      const layerRenderers: Partial<
        Record<CanvasLayer, (ctx: CanvasRenderingContext2D, w: number, h: number) => void>
      > = {
        [CanvasLayer.TERRAIN]: renderTerrain,
        [CanvasLayer.TRACKS]: renderTracks,
        [CanvasLayer.BUILDINGS]: renderBuildings,
        [CanvasLayer.HOVER]: renderHover,
      };

      for (const [layerStr, renderFn] of Object.entries(layerRenderers)) {
        const layer = Number(layerStr) as CanvasLayer;
        if (!dirty.current[layer]) continue;

        const canvas = canvasRefs.current[layer];
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        renderFn(ctx, w, h);
        dirty.current[layer] = false;
      }

      rafId.current = requestAnimationFrame(render);
    }, [renderTerrain, renderTracks, renderBuildings, renderTrains, renderHover]);

    // ── Mouse event handlers ───────────────────────────────────────────

    const handleMouseDown = useCallback(
      (e: React.MouseEvent) => {
        // Middle mouse or right-click: start panning
        if (e.button === 1 || e.button === 2) {
          isPanning.current = true;
          lastMouseX.current = e.clientX;
          lastMouseY.current = e.clientY;
          e.preventDefault();
          return;
        }

        // Left click
        if (e.button === 0) {
          isDragging.current = false;
          lastMouseX.current = e.clientX;
          lastMouseY.current = e.clientY;
        }
      },
      []
    );

    const handleMouseMove = useCallback(
      (e: React.MouseEvent) => {
        if (isPanning.current) {
          const dx = e.clientX - lastMouseX.current;
          const dy = e.clientY - lastMouseY.current;
          cameraX.current += dx;
          cameraY.current += dy;
          lastMouseX.current = e.clientX;
          lastMouseY.current = e.clientY;
          dirty.current.fill(true);
          return;
        }

        // Detect drag for left mouse
        if (e.buttons === 1) {
          const dx = e.clientX - lastMouseX.current;
          const dy = e.clientY - lastMouseY.current;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
            if (!isDragging.current) {
              isDragging.current = true;
            }
            // Pan with left mouse if no tool selected, or drag-build
            if (!selectedTool) {
              cameraX.current += dx;
              cameraY.current += dy;
              lastMouseX.current = e.clientX;
              lastMouseY.current = e.clientY;
              dirty.current.fill(true);
            } else if (onTileDrag) {
              const { screenToGrid } = require('./utils');
              const rect = containerRef.current?.getBoundingClientRect();
              if (rect) {
                const grid = screenToGrid(
                  e.clientX - rect.left,
                  e.clientY - rect.top,
                  cameraX.current,
                  cameraY.current,
                  zoom.current
                );
                onTileDrag(grid.x, grid.y);
              }
            }
          }
        }
      },
      [selectedTool, onTileDrag]
    );

    const handleMouseUp = useCallback(
      (e: React.MouseEvent) => {
        if (isPanning.current) {
          isPanning.current = false;
          return;
        }

        // Left click release without drag: tile click
        if (e.button === 0 && !isDragging.current && onTileClick) {
          const { screenToGrid } = require('./utils');
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            const grid = screenToGrid(
              e.clientX - rect.left,
              e.clientY - rect.top,
              cameraX.current,
              cameraY.current,
              zoom.current
            );
            onTileClick(grid.x, grid.y);
          }
        }

        isDragging.current = false;
      },
      [onTileClick]
    );

    const handleWheel = useCallback((e: React.WheelEvent) => {
      e.preventDefault();

      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const oldZoom = zoom.current;
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZoom * delta));

      // Zoom toward mouse position
      cameraX.current = mouseX - (mouseX - cameraX.current) * (newZoom / oldZoom);
      cameraY.current = mouseY - (mouseY - cameraY.current) * (newZoom / oldZoom);
      zoom.current = newZoom;

      dirty.current.fill(true);
    }, []);

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
      e.preventDefault();
    }, []);

    // ── Lifecycle ──────────────────────────────────────────────────────

    useEffect(() => {
      resizeCanvases();
      const onResize = () => resizeCanvases();
      window.addEventListener('resize', onResize);

      rafId.current = requestAnimationFrame(render);

      return () => {
        window.removeEventListener('resize', onResize);
        cancelAnimationFrame(rafId.current);
      };
    }, [resizeCanvases, render]);

    // Mark all dirty when style changes
    useEffect(() => {
      dirty.current.fill(true);
    }, [currentStyle]);

    // Mark hover dirty when hover changes
    useEffect(() => {
      dirty.current[CanvasLayer.HOVER] = true;
    }, [hoverTile, hoverValid, selectedTool]);

    // ── Render ─────────────────────────────────────────────────────────

    const layerNames = ['terrain', 'tracks', 'buildings', 'trains', 'effects', 'lighting', 'hover'];

    return (
      <div
        ref={containerRef}
        className="relative w-full h-full overflow-hidden bg-gray-900"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onContextMenu={handleContextMenu}
      >
        {layerNames.map((name, i) => (
          <canvas
            key={name}
            ref={(el) => {
              canvasRefs.current[i] = el;
            }}
            className="absolute inset-0"
            style={{ zIndex: i, pointerEvents: i === LAYER_COUNT - 1 ? 'auto' : 'none' }}
          />
        ))}
      </div>
    );
  }
);
