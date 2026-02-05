'use client';

import { useRef, useCallback } from 'react';
import { GridPosition } from '@/engine/types/grid';
import { useGameContext } from '@/context/GameContext';

export interface TrackDragState {
  isDragging: boolean;
  startPos: GridPosition | null;
  currentPos: GridPosition | null;
  previewPath: GridPosition[];
}

export function useTrackDrag() {
  const { selectedTool, buildTrack, gameStateRef } = useGameContext();
  const dragState = useRef<TrackDragState>({
    isDragging: false,
    startPos: null,
    currentPos: null,
    previewPath: [],
  });

  const startDrag = useCallback((pos: GridPosition) => {
    if (selectedTool !== 'track') return;
    dragState.current = {
      isDragging: true,
      startPos: pos,
      currentPos: pos,
      previewPath: [pos],
    };
  }, [selectedTool]);

  const updateDrag = useCallback((pos: GridPosition) => {
    if (!dragState.current.isDragging || !dragState.current.startPos) return;
    dragState.current.currentPos = pos;

    // Build a simple straight-line path from start to current
    const start = dragState.current.startPos;
    const path: GridPosition[] = [];
    let cx = start.x;
    let cy = start.y;
    path.push({ x: cx, y: cy });

    // Walk toward target (first x, then y for L-shaped paths)
    while (cx !== pos.x || cy !== pos.y) {
      if (cx !== pos.x) {
        cx += cx < pos.x ? 1 : -1;
      } else if (cy !== pos.y) {
        cy += cy < pos.y ? 1 : -1;
      }
      path.push({ x: cx, y: cy });
    }

    dragState.current.previewPath = path;
  }, []);

  const endDrag = useCallback(() => {
    if (!dragState.current.isDragging) return;

    const path = dragState.current.previewPath;
    if (path.length > 0) {
      buildTrack(path);
    }

    dragState.current = {
      isDragging: false,
      startPos: null,
      currentPos: null,
      previewPath: [],
    };
  }, [buildTrack]);

  const cancelDrag = useCallback(() => {
    dragState.current = {
      isDragging: false,
      startPos: null,
      currentPos: null,
      previewPath: [],
    };
  }, []);

  return {
    dragState,
    startDrag,
    updateDrag,
    endDrag,
    cancelDrag,
  };
}
