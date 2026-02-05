'use client';

import { useEffect, useCallback } from 'react';
import { useGameContext, ToolType, StyleName } from '@/context/GameContext';

export function useInput() {
  const {
    setSelectedTool, setGameSpeed, setIsPaused, isPaused, gameSpeed,
    setCurrentStyle, currentStyle, setShowTrainPanel, setShowEconomyPanel,
  } = useGameContext();

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Don't handle if input is focused
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    switch (e.key.toLowerCase()) {
      case ' ':
        e.preventDefault();
        setIsPaused(!isPaused);
        break;
      case '1':
        setIsPaused(false);
        setGameSpeed(1);
        break;
      case '2':
        setIsPaused(false);
        setGameSpeed(2);
        break;
      case '3':
        setIsPaused(false);
        setGameSpeed(4);
        break;
      case '4':
        setIsPaused(false);
        setGameSpeed(8);
        break;
      case 'q':
        setSelectedTool('select');
        break;
      case 't':
        setSelectedTool('track');
        break;
      case 's':
        setSelectedTool('station');
        break;
      case 'r':
        setSelectedTool('train');
        setShowTrainPanel(true);
        break;
      case 'x':
        setSelectedTool('demolish');
        break;
      case 'e':
        setShowEconomyPanel(true);
        break;
      case 'v':
        const styles: StyleName[] = ['procedural', 'pixel', 'isocity'];
        const idx = styles.indexOf(currentStyle);
        setCurrentStyle(styles[(idx + 1) % styles.length]);
        break;
      case 'escape':
        setSelectedTool('select');
        break;
    }
  }, [isPaused, gameSpeed, currentStyle, setIsPaused, setGameSpeed, setSelectedTool, setCurrentStyle, setShowTrainPanel, setShowEconomyPanel]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
