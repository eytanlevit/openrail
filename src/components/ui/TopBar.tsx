'use client';

import React from 'react';
import { useGameContext, StyleName } from '@/context/GameContext';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const SPEED_OPTIONS = [
  { value: 0, label: '⏸' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
  { value: 4, label: '4×' },
  { value: 8, label: '8×' },
];

const STYLE_LABELS: Record<StyleName, string> = {
  procedural: 'Clean',
  pixel: 'Pixel',
  isocity: 'IsoCity',
};

export default function TopBar() {
  const {
    money, dateString, gameSpeed, setGameSpeed,
    isPaused, setIsPaused, currentStyle, setCurrentStyle,
    trainCount, stationCount, trackCount,
  } = useGameContext();

  const cycleStyle = () => {
    const styles: StyleName[] = ['procedural', 'pixel', 'isocity'];
    const idx = styles.indexOf(currentStyle);
    setCurrentStyle(styles[(idx + 1) % styles.length]);
  };

  return (
    <div className="fixed top-0 left-0 right-0 h-12 bg-gray-900/90 backdrop-blur-sm border-b border-gray-700 flex items-center px-4 gap-6 z-50 text-white text-sm">
      {/* Company name */}
      <div className="font-bold text-amber-400 text-base">
        🚂 Railroad Tycoon
      </div>

      {/* Money */}
      <div className="flex items-center gap-1">
        <span className="text-gray-400">$</span>
        <span className={`font-mono font-bold ${money >= 0 ? 'text-green-400' : 'text-red-400'}`}>
          {money.toLocaleString()}
        </span>
      </div>

      {/* Date */}
      <div className="text-gray-300">
        {dateString}
      </div>

      {/* Speed controls */}
      <div className="flex items-center gap-1">
        {SPEED_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => {
              if (opt.value === 0) {
                setIsPaused(!isPaused);
              } else {
                setIsPaused(false);
                setGameSpeed(opt.value);
              }
            }}
            className={`px-2 py-1 rounded text-xs font-mono transition-colors ${
              (opt.value === 0 && isPaused) || (opt.value !== 0 && !isPaused && gameSpeed === opt.value)
                ? 'bg-amber-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-gray-400 text-xs">
        <span>Trains: {trainCount}</span>
        <span>Stations: {stationCount}</span>
        <span>Track: {trackCount}</span>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Style switcher */}
      <button
        onClick={cycleStyle}
        className="px-3 py-1 rounded bg-gray-700 text-gray-300 hover:bg-gray-600 text-xs transition-colors"
        title="Switch visual style (V)"
      >
        Style: {STYLE_LABELS[currentStyle]}
      </button>
    </div>
  );
}
