'use client';

import React from 'react';
import { useGameContext, ToolType } from '@/context/GameContext';

interface ToolDef {
  id: ToolType;
  label: string;
  icon: string;
  shortcut: string;
  description: string;
}

const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', icon: '🔍', shortcut: 'Q', description: 'Select and inspect' },
  { id: 'track', label: 'Track', icon: '🛤️', shortcut: 'T', description: 'Build railroad track' },
  { id: 'station', label: 'Station', icon: '🏗️', shortcut: 'S', description: 'Build station' },
  { id: 'train', label: 'Train', icon: '🚂', shortcut: 'R', description: 'Buy trains' },
  { id: 'demolish', label: 'Demolish', icon: '💥', shortcut: 'X', description: 'Remove track/buildings' },
];

export default function Sidebar() {
  const { selectedTool, setSelectedTool, setShowTrainPanel, setShowEconomyPanel } = useGameContext();

  const handleToolClick = (tool: ToolType) => {
    setSelectedTool(tool);
    if (tool === 'train') {
      setShowTrainPanel(true);
    }
  };

  return (
    <div className="fixed left-0 top-12 bottom-0 w-14 bg-gray-900/90 backdrop-blur-sm border-r border-gray-700 flex flex-col items-center py-2 gap-1 z-40">
      {TOOLS.map(tool => (
        <button
          key={tool.id}
          onClick={() => handleToolClick(tool.id)}
          className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg transition-all ${
            selectedTool === tool.id
              ? 'bg-amber-600 shadow-lg shadow-amber-600/30 scale-110'
              : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
          }`}
          title={`${tool.label} (${tool.shortcut})\n${tool.description}`}
        >
          {tool.icon}
        </button>
      ))}

      <div className="flex-1" />

      {/* Economy button */}
      <button
        onClick={() => setShowEconomyPanel(true)}
        className="w-10 h-10 rounded-lg flex items-center justify-center text-lg bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
        title="Economy Panel (E)"
      >
        💰
      </button>
    </div>
  );
}
