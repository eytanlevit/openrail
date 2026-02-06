'use client';

import React, { useRef, useEffect, useCallback } from 'react';
import { useGameContext } from '@/context/GameContext';
import { gridToScreen, screenToGrid, isInViewport, getVisibleTileRange } from './utils';
import {
  LAYER_COUNT,
  CanvasLayer,
  MIN_ZOOM,
  MAX_ZOOM,
  HALF_TILE_W,
  HALF_TILE_H,
} from './constants';
import { ProceduralStyle } from './styles/ProceduralStyle';
import { PixelArtStyle } from './styles/PixelArtStyle';
import { IsoCityStyle } from './styles/IsoCityStyle';
import { RenderStyle } from './styles/RenderStyle';
import { StationType } from '@/engine/types/station';
import { TerrainType } from '@/engine/types/grid';
import { useTrackDrag } from '@/hooks/useTrackDrag';

const STYLES: Record<string, RenderStyle> = {
  procedural: ProceduralStyle,
  pixel: PixelArtStyle,
  isocity: IsoCityStyle,
};

export default function CanvasRenderer() {
  const {
    gameStateRef, cameraRef, currentStyle, selectedTool,
    terrainDirty, tracksDirty, buildingsDirty,
    buildTrack, buildStation, demolish,
    setSelectedStationId, addNotification,
  } = useGameContext();

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>(new Array(LAYER_COUNT).fill(null));
  const rafId = useRef<number>(0);

  // Mouse state
  const isPanning = useRef(false);
  const isDragging = useRef(false);
  const lastMouseX = useRef(0);
  const lastMouseY = useRef(0);
  const hoverTile = useRef<{ x: number; y: number } | null>(null);
  const hoverDirty = useRef(false);

  // Build error feedback
  const buildErrors = useRef<{ x: number; y: number; time: number }[]>([]);

  // Track drag
  const { dragState, startDrag, updateDrag, endDrag, cancelDrag } = useTrackDrag();

  const style = STYLES[currentStyle] || ProceduralStyle;

  // ── Canvas sizing ──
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
    terrainDirty.current = true;
    tracksDirty.current = true;
    buildingsDirty.current = true;
  }, [terrainDirty, tracksDirty, buildingsDirty]);

  // ── Render: Terrain ──
  const renderTerrain = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const state = gameStateRef.current;
    if (!state?.map) return;
    const cam = cameraRef.current;

    ctx.clearRect(0, 0, w, h);

    const range = getVisibleTileRange(w, h, cam.x, cam.y, cam.zoom, state.map.width);

    for (let gy = range.minY; gy <= range.maxY; gy++) {
      for (let gx = range.minX; gx <= range.maxX; gx++) {
        const tile = state.map.tiles[gy]?.[gx];
        if (!tile) continue;

        const screen = gridToScreen(gx, gy, tile.elevation);
        const sx = screen.x * cam.zoom + cam.x;
        const sy = screen.y * cam.zoom + cam.y;

        if (sx < -HALF_TILE_W * cam.zoom * 2 || sx > w + HALF_TILE_W * cam.zoom * 2) continue;
        if (sy < -HALF_TILE_H * cam.zoom * 2 || sy > h + HALF_TILE_H * cam.zoom * 2) continue;

        style.drawTerrainTile(ctx, tile, sx, sy, cam.zoom);
      }
    }
  }, [gameStateRef, cameraRef, style]);

  // ── Render: Tracks ──
  const renderTracks = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const state = gameStateRef.current;
    if (!state) return;
    const cam = cameraRef.current;

    ctx.clearRect(0, 0, w, h);

    state.trackPieces.forEach((track) => {
      const screen = gridToScreen(track.position.x, track.position.y, track.elevation);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;

      if (!isInViewport(screen.x, screen.y, w, h, cam.x, cam.y, cam.zoom)) return;

      style.drawTrackPiece(ctx, track, sx, sy, cam.zoom);
    });
  }, [gameStateRef, cameraRef, style]);

  // ── Render: Buildings ──
  const renderBuildings = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const state = gameStateRef.current;
    if (!state) return;
    const cam = cameraRef.current;

    ctx.clearRect(0, 0, w, h);

    type Entry = { depth: number; draw: () => void };
    const entries: Entry[] = [];

    for (const station of state.stations) {
      const screen = gridToScreen(station.position.x, station.position.y);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      if (!isInViewport(screen.x, screen.y, w, h, cam.x, cam.y, cam.zoom)) continue;
      entries.push({
        depth: station.position.x + station.position.y,
        draw: () => style.drawStation(ctx, station, sx, sy, cam.zoom),
      });
    }

    for (const industry of state.industries) {
      const screen = gridToScreen(industry.position.x, industry.position.y);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      if (!isInViewport(screen.x, screen.y, w, h, cam.x, cam.y, cam.zoom)) continue;
      entries.push({
        depth: industry.position.x + industry.position.y,
        draw: () => style.drawIndustry(ctx, industry, sx, sy, cam.zoom),
      });
    }

    for (const city of state.cities) {
      const screen = gridToScreen(city.position.x, city.position.y);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      if (!isInViewport(screen.x, screen.y, w, h, cam.x, cam.y, cam.zoom)) continue;
      entries.push({
        depth: city.position.x + city.position.y,
        draw: () => style.drawCity(ctx, city, sx, sy, cam.zoom),
      });
    }

    entries.sort((a, b) => a.depth - b.depth);
    for (const e of entries) e.draw();
  }, [gameStateRef, cameraRef, style]);

  // ── Render: Trains ──
  const renderTrains = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const state = gameStateRef.current;
    if (!state) return;
    const cam = cameraRef.current;

    ctx.clearRect(0, 0, w, h);

    for (const train of state.trains) {
      const screen = gridToScreen(train.position.x, train.position.y);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;

      if (sx < -100 || sx > w + 100 || sy < -100 || sy > h + 100) continue;

      const company = state.companies.find(c => c.id === train.ownerId);
      const color = company?.color || '#E53935';

      style.drawTrain(ctx, sx, sy, train.heading, cam.zoom, color, train.locomotive.name);

      // Draw cars following
      const history = train.positionHistory;
      for (let i = 0; i < train.cars.length && i < history.length; i++) {
        const histIdx = Math.max(0, history.length - 1 - (i + 1) * 3);
        const carPos = history[histIdx];
        if (!carPos) continue;

        const carScreen = gridToScreen(carPos.x, carPos.y);
        const carSx = carScreen.x * cam.zoom + cam.x;
        const carSy = carScreen.y * cam.zoom + cam.y;

        style.drawTrainCar(ctx, carSx, carSy, carPos.heading, cam.zoom, color, train.cars[i].type);
      }
    }
  }, [gameStateRef, cameraRef, style]);

  // ── Render: Hover ──
  const renderHover = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    const cam = cameraRef.current;

    // Draw track preview path
    const drag = dragState.current;
    if (drag.isDragging && drag.previewPath.length > 0) {
      const state = gameStateRef.current;
      for (const pos of drag.previewPath) {
        const tile = state?.map.tiles[pos.y]?.[pos.x];
        const valid = tile
          && tile.terrain !== TerrainType.WATER
          && !tile.hasTrack
          && !tile.buildingId;
        const screen = gridToScreen(pos.x, pos.y, tile?.elevation || 0);
        const sx = screen.x * cam.zoom + cam.x;
        const sy = screen.y * cam.zoom + cam.y;
        style.drawTrackPreview(ctx, sx, sy, cam.zoom, !!valid);
      }
    }

    // Draw build errors (red X marks that fade after 1 second)
    const now = Date.now();
    buildErrors.current = buildErrors.current.filter(e => now - e.time < 1000);
    for (const err of buildErrors.current) {
      const state = gameStateRef.current;
      const tile = state?.map.tiles[err.y]?.[err.x];
      const screen = gridToScreen(err.x, err.y, tile?.elevation || 0);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      const alpha = 1 - (now - err.time) / 1000;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = 3 * cam.zoom;
      const size = 10 * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(sx - size, sy - size);
      ctx.lineTo(sx + size, sy + size);
      ctx.moveTo(sx + size, sy - size);
      ctx.lineTo(sx - size, sy + size);
      ctx.stroke();
      ctx.restore();
    }

    // Draw hover tile
    const hover = hoverTile.current;
    if (hover && selectedTool !== 'select') {
      const state = gameStateRef.current;
      const tile = state?.map.tiles[hover.y]?.[hover.x];
      const screen = gridToScreen(hover.x, hover.y, tile?.elevation || 0);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      const valid = tile && tile.terrain !== TerrainType.WATER;

      if (selectedTool === 'track' || selectedTool === 'station') {
        style.drawTrackPreview(ctx, sx, sy, cam.zoom, !!valid);
      } else if (selectedTool === 'demolish') {
        style.drawTrackPreview(ctx, sx, sy, cam.zoom, false);
      }
    } else if (hover && selectedTool === 'select') {
      const state = gameStateRef.current;
      const tile = state?.map.tiles[hover.y]?.[hover.x];
      const screen = gridToScreen(hover.x, hover.y, tile?.elevation || 0);
      const sx = screen.x * cam.zoom + cam.x;
      const sy = screen.y * cam.zoom + cam.y;
      style.drawSelectionHighlight(ctx, sx, sy, cam.zoom);
    }
  }, [cameraRef, dragState, gameStateRef, selectedTool, style]);

  // ── Main render loop ──
  const render = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      rafId.current = requestAnimationFrame(render);
      return;
    }
    const w = container.clientWidth;
    const h = container.clientHeight;

    // Always redraw trains
    const trainCanvas = canvasRefs.current[CanvasLayer.TRAINS];
    if (trainCanvas) {
      const ctx = trainCanvas.getContext('2d');
      if (ctx) renderTrains(ctx, w, h);
    }

    // Always redraw hover
    const hoverCanvas = canvasRefs.current[CanvasLayer.HOVER];
    if (hoverCanvas) {
      const ctx = hoverCanvas.getContext('2d');
      if (ctx) renderHover(ctx, w, h);
    }

    // Dirty static layers
    if (terrainDirty.current) {
      const canvas = canvasRefs.current[CanvasLayer.TERRAIN];
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) renderTerrain(ctx, w, h);
      }
      terrainDirty.current = false;
    }

    if (tracksDirty.current) {
      const canvas = canvasRefs.current[CanvasLayer.TRACKS];
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) renderTracks(ctx, w, h);
      }
      tracksDirty.current = false;
    }

    if (buildingsDirty.current) {
      const canvas = canvasRefs.current[CanvasLayer.BUILDINGS];
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) renderBuildings(ctx, w, h);
      }
      buildingsDirty.current = false;
    }

    rafId.current = requestAnimationFrame(render);
  }, [renderTerrain, renderTracks, renderBuildings, renderTrains, renderHover, terrainDirty, tracksDirty, buildingsDirty]);

  // ── Mouse handlers ──
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 1 || e.button === 2) {
      isPanning.current = true;
      lastMouseX.current = e.clientX;
      lastMouseY.current = e.clientY;
      e.preventDefault();
      return;
    }

    if (e.button === 0) {
      isDragging.current = false;
      lastMouseX.current = e.clientX;
      lastMouseY.current = e.clientY;

      // Start track drag if track tool selected
      if (selectedTool === 'track') {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const cam = cameraRef.current;
          const grid = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, cam.x, cam.y, cam.zoom);
          startDrag(grid);
        }
      }
    }
  }, [selectedTool, cameraRef, startDrag]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cam = cameraRef.current;

    // Update hover tile
    const grid = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, cam.x, cam.y, cam.zoom);
    hoverTile.current = grid;
    hoverDirty.current = true;

    if (isPanning.current) {
      const dx = e.clientX - lastMouseX.current;
      const dy = e.clientY - lastMouseY.current;
      cam.x += dx;
      cam.y += dy;
      lastMouseX.current = e.clientX;
      lastMouseY.current = e.clientY;
      terrainDirty.current = true;
      tracksDirty.current = true;
      buildingsDirty.current = true;
      return;
    }

    if (e.buttons === 1) {
      const dx = e.clientX - lastMouseX.current;
      const dy = e.clientY - lastMouseY.current;

      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        isDragging.current = true;
      }

      // Track drag update
      if (selectedTool === 'track' && dragState.current.isDragging) {
        updateDrag(grid);
      }
      // Pan with left mouse when select tool
      else if (selectedTool === 'select') {
        cam.x += dx;
        cam.y += dy;
        lastMouseX.current = e.clientX;
        lastMouseY.current = e.clientY;
        terrainDirty.current = true;
        tracksDirty.current = true;
        buildingsDirty.current = true;
      }
    }
  }, [cameraRef, selectedTool, terrainDirty, tracksDirty, buildingsDirty, dragState, updateDrag]);

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (isPanning.current) {
      isPanning.current = false;
      return;
    }

    // End track drag
    if (selectedTool === 'track' && dragState.current.isDragging) {
      // Capture preview path before endDrag clears it
      const previewPath = [...dragState.current.previewPath];
      endDrag();

      // Check which positions failed to build and show error feedback
      const state = gameStateRef.current;
      if (state && previewPath.length > 0) {
        const now = Date.now();
        for (const pos of previewPath) {
          const tile = state.map.tiles[pos.y]?.[pos.x];
          if (!tile || tile.terrain === TerrainType.WATER || tile.buildingId) {
            buildErrors.current.push({ x: pos.x, y: pos.y, time: now });
          }
        }
      }
      return;
    }

    // Click (no drag)
    if (e.button === 0 && !isDragging.current) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cam = cameraRef.current;
      const grid = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, cam.x, cam.y, cam.zoom);
      const state = gameStateRef.current;
      if (!state) return;

      if (selectedTool === 'station') {
        buildStation(grid, StationType.DEPOT);
      } else if (selectedTool === 'demolish') {
        demolish(grid);
      } else if (selectedTool === 'track') {
        // Single-click track placement
        buildTrack([grid]);
      } else if (selectedTool === 'select') {
        // Check if clicked on a station
        const station = state.stations.find(s =>
          s.position.x === grid.x && s.position.y === grid.y
        );
        if (station) {
          setSelectedStationId(station.id);
        } else {
          setSelectedStationId(null);
        }
      }
    }

    isDragging.current = false;
  }, [selectedTool, cameraRef, gameStateRef, buildStation, demolish, buildTrack, setSelectedStationId, dragState, endDrag]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cam = cameraRef.current;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const oldZoom = cam.zoom;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZoom * delta));

    cam.x = mouseX - (mouseX - cam.x) * (newZoom / oldZoom);
    cam.y = mouseY - (mouseY - cam.y) * (newZoom / oldZoom);
    cam.zoom = newZoom;

    terrainDirty.current = true;
    tracksDirty.current = true;
    buildingsDirty.current = true;
  }, [cameraRef, terrainDirty, tracksDirty, buildingsDirty]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  // ── Lifecycle ──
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
    terrainDirty.current = true;
    tracksDirty.current = true;
    buildingsDirty.current = true;
  }, [currentStyle, terrainDirty, tracksDirty, buildingsDirty]);

  const layerNames = ['terrain', 'tracks', 'buildings', 'trains', 'effects', 'lighting', 'hover'];

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      onContextMenu={handleContextMenu}
    >
      {layerNames.map((name, i) => (
        <canvas
          key={name}
          ref={(el) => { canvasRefs.current[i] = el; }}
          className="absolute inset-0"
          style={{ zIndex: i, pointerEvents: i === LAYER_COUNT - 1 ? 'auto' : 'none' }}
        />
      ))}
    </div>
  );
}
