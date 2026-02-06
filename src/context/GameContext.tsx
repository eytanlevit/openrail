'use client';

import React, { createContext, useContext, useRef, useState, useCallback, useEffect } from 'react';
import { MapData, DEFAULT_MAP_CONFIG, GridPosition, TerrainType } from '@/engine/types/grid';
import { TrackPiece, TrackType, Direction, TRACK_CONNECTIONS } from '@/engine/types/track';
import { Train, TrainState, Locomotive, TrainCar, Route, RouteStop, CarType } from '@/engine/types/train';
import { Station, StationType, STATION_CONFIG } from '@/engine/types/station';
import { Industry, City, CargoType, EconomicState, EconomicCycle, CargoDelivery, BASE_CARGO_PAYMENTS, CYCLE_MULTIPLIERS } from '@/engine/types/economy';
import { Company, PlayerCompany, COMPANY_COLORS } from '@/engine/types/company';
import { CAR_DEFINITIONS, createCar } from '@/engine/data/carTypes';

export type ToolType = 'select' | 'track' | 'station' | 'train' | 'demolish' | 'route';

export interface Notification {
  id: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'revenue';
  timestamp: number;
  dismissed: boolean;
}

export interface GameTime {
  month: number; // 1-12
  year: number;
  day: number; // 1-30
  speed: number; // 0=paused, 1, 2, 4, 8
  paused: boolean;
  totalDays: number;
}

export interface GameState {
  map: MapData;
  trains: Train[];
  stations: Station[];
  industries: Industry[];
  cities: City[];
  companies: Company[];
  playerCompanyId: string;
  economy: EconomicState;
  time: GameTime;
  trackPieces: Map<string, TrackPiece>;
  notifications: Notification[];
  deliveries: CargoDelivery[];
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export type StyleName = 'procedural' | 'pixel' | 'isocity';

interface GameContextValue {
  // Refs for 60fps rendering (no re-renders)
  gameStateRef: React.MutableRefObject<GameState | null>;
  cameraRef: React.MutableRefObject<Camera>;

  // React state (triggers UI re-renders)
  money: number;
  setMoney: (m: number) => void;
  dateString: string;
  setDateString: (d: string) => void;
  gameSpeed: number;
  setGameSpeed: (s: number) => void;
  isPaused: boolean;
  setIsPaused: (p: boolean) => void;
  selectedTool: ToolType;
  setSelectedTool: (t: ToolType) => void;
  currentStyle: StyleName;
  setCurrentStyle: (s: StyleName) => void;
  notifications: Notification[];
  addNotification: (message: string, type: Notification['type']) => void;
  dismissNotification: (id: string) => void;

  // UI panel state
  selectedStationId: string | null;
  setSelectedStationId: (id: string | null) => void;
  showTrainPanel: boolean;
  setShowTrainPanel: (show: boolean) => void;
  showEconomyPanel: boolean;
  setShowEconomyPanel: (show: boolean) => void;
  showRouteEditor: boolean;
  setShowRouteEditor: (show: boolean) => void;
  editingTrainId: string | null;
  setEditingTrainId: (id: string | null) => void;

  // Game data for UI (updated periodically, not every frame)
  trainCount: number;
  stationCount: number;
  trackCount: number;

  // Actions
  initGame: (seed?: number) => Promise<void>;
  buildTrack: (positions: GridPosition[]) => number; // returns cost
  buildStation: (pos: GridPosition, type: StationType) => boolean;
  buyTrain: (locomotive: Locomotive, stationId: string) => boolean;
  demolish: (pos: GridPosition) => void;

  // Dirty flags for renderer
  terrainDirty: React.MutableRefObject<boolean>;
  tracksDirty: React.MutableRefObject<boolean>;
  buildingsDirty: React.MutableRefObject<boolean>;

  // Game running state
  isGameInitialized: boolean;
}

const GameContext = createContext<GameContextValue | null>(null);

export function useGameContext(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGameContext must be used within GameProvider');
  return ctx;
}

function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function GameProvider({ children }: { children: React.ReactNode }) {
  const gameStateRef = useRef<GameState | null>(null);
  const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 0.6 });

  // Dirty flags
  const terrainDirty = useRef(true);
  const tracksDirty = useRef(true);
  const buildingsDirty = useRef(true);

  // React UI state
  const [money, setMoney] = useState(500000);
  const [dateString, setDateString] = useState('January 1830');
  const [gameSpeed, setGameSpeed] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [selectedTool, setSelectedTool] = useState<ToolType>('select');
  const [currentStyle, setCurrentStyle] = useState<StyleName>('procedural');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [showTrainPanel, setShowTrainPanel] = useState(false);
  const [showEconomyPanel, setShowEconomyPanel] = useState(false);
  const [showRouteEditor, setShowRouteEditor] = useState(false);
  const [editingTrainId, setEditingTrainId] = useState<string | null>(null);
  const [isGameInitialized, setIsGameInitialized] = useState(false);
  const [trainCount, setTrainCount] = useState(0);
  const [stationCount, setStationCount] = useState(0);
  const [trackCount, setTrackCount] = useState(0);

  const addNotification = useCallback((message: string, type: Notification['type']) => {
    const notif: Notification = {
      id: generateId(),
      message,
      type,
      timestamp: Date.now(),
      dismissed: false,
    };
    setNotifications(prev => [...prev.slice(-9), notif]); // keep last 10
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const initGame = useCallback(async (seed?: number) => {
    // Dynamic import to avoid SSR issues
    const { generateMap } = await import('@/engine/terrain/MapGenerator');
    const { placeResources } = await import('@/engine/terrain/ResourcePlacement');

    const config = { ...DEFAULT_MAP_CONFIG, seed: seed ?? Math.floor(Math.random() * 100000) };
    const map = generateMap(config);
    const { industries, cities } = placeResources(map, config.seed);

    const playerCompany: PlayerCompany = {
      id: 'player',
      name: 'Player Railroad',
      color: COMPANY_COLORS[0],
      cash: 500000,
      revenue: 0,
      expenses: 0,
      monthlyRevenue: 0,
      monthlyExpenses: 0,
      bonds: 0,
      bondInterestRate: 0.05,
      trainIds: [],
      stationIds: [],
      trackCount: 0,
      isPlayer: true,
      isAI: false,
      netWorth: 500000,
      shareholdings: [],
      personalCash: 0,
    };

    const state: GameState = {
      map,
      trains: [],
      stations: [],
      industries,
      cities,
      companies: [playerCompany],
      playerCompanyId: 'player',
      economy: {
        cycle: EconomicCycle.STABLE,
        cycleMonth: 0,
        baseCargoPayments: { ...BASE_CARGO_PAYMENTS },
      },
      time: {
        month: 1,
        year: 1830,
        day: 1,
        speed: 1,
        paused: false,
        totalDays: 0,
      },
      trackPieces: new Map(),
      notifications: [],
      deliveries: [],
    };

    gameStateRef.current = state;
    setMoney(500000);
    setDateString('January 1830');

    // Center camera on map center BEFORE setting dirty flags
    const cx = config.width / 2;
    const cy = config.height / 2;
    const worldX = (cx - cy) * 32;
    const worldY = (cx + cy) * 19.2 - 1 * 8;
    const zoom = 0.6;
    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const screenH = typeof window !== 'undefined' ? window.innerHeight : 720;
    cameraRef.current = {
      x: screenW / 2 - worldX * zoom,
      y: screenH / 2 - worldY * zoom,
      zoom,
    };

    // Now mark dirty and enable rendering
    terrainDirty.current = true;
    tracksDirty.current = true;
    buildingsDirty.current = true;
    setIsGameInitialized(true);

    addNotification('Welcome to Railroad Tycoon! Build your empire.', 'info');
  }, [addNotification]);

  const buildTrack = useCallback((positions: GridPosition[]): number => {
    const state = gameStateRef.current;
    if (!state) return 0;

    let totalCost = 0;
    const newPieces: TrackPiece[] = [];

    for (const pos of positions) {
      const tile = state.map.tiles[pos.y]?.[pos.x];
      if (!tile || tile.terrain === TerrainType.WATER) continue;
      if (state.trackPieces.has(posKey(pos.x, pos.y))) continue;

      // Calculate cost
      let cost = 1000;
      if (tile.terrain === TerrainType.FOREST) cost = 2000;
      if (tile.terrain === TerrainType.HILLS) cost = 3000 * Math.max(1, tile.elevation);
      if (tile.terrain === TerrainType.MOUNTAIN) cost = 12000;

      const company = state.companies.find(c => c.id === state.playerCompanyId);
      if (!company || company.cash < totalCost + cost) break;

      totalCost += cost;

      // Determine connections from neighbors
      const connections: Direction[] = [];
      const dirs: Direction[] = [Direction.NORTH, Direction.SOUTH, Direction.EAST, Direction.WEST];
      const offsets: Record<Direction, { dx: number; dy: number }> = {
        [Direction.NORTH]: { dx: 0, dy: -1 },
        [Direction.SOUTH]: { dx: 0, dy: 1 },
        [Direction.EAST]: { dx: 1, dy: 0 },
        [Direction.WEST]: { dx: -1, dy: 0 },
      };

      for (const dir of dirs) {
        const off = offsets[dir];
        const nx = pos.x + off.dx;
        const ny = pos.y + off.dy;
        const neighborKey = posKey(nx, ny);
        const neighborTrack = state.trackPieces.get(neighborKey);
        if (neighborTrack) {
          // Check if neighbor connects toward us
          const oppositeDir = dir === Direction.NORTH ? Direction.SOUTH
            : dir === Direction.SOUTH ? Direction.NORTH
            : dir === Direction.EAST ? Direction.WEST : Direction.EAST;
          if (neighborTrack.connections.includes(oppositeDir)) {
            connections.push(dir);
          }
        }
        // Also connect if next position in the build list
        const posIndex = positions.indexOf(pos);
        const prevPos = posIndex > 0 ? positions[posIndex - 1] : null;
        const nextPos = posIndex < positions.length - 1 ? positions[posIndex + 1] : null;
        const isSequentialNeighbor = (prevPos && prevPos.x === nx && prevPos.y === ny) ||
                                      (nextPos && nextPos.x === nx && nextPos.y === ny);
        if (isSequentialNeighbor && !connections.includes(dir)) {
          connections.push(dir);
        }
      }

      // Determine track type from connections
      let trackType = TrackType.STRAIGHT_NS; // default
      if (connections.length === 0) {
        trackType = TrackType.TERMINUS_S;
      } else if (connections.length === 1) {
        const d = connections[0];
        if (d === Direction.NORTH) trackType = TrackType.TERMINUS_N;
        else if (d === Direction.SOUTH) trackType = TrackType.TERMINUS_S;
        else if (d === Direction.EAST) trackType = TrackType.TERMINUS_E;
        else trackType = TrackType.TERMINUS_W;
      } else if (connections.length === 2) {
        const [a, b] = connections;
        const pair = new Set([a, b]);
        if (pair.has(Direction.NORTH) && pair.has(Direction.SOUTH)) trackType = TrackType.STRAIGHT_NS;
        else if (pair.has(Direction.EAST) && pair.has(Direction.WEST)) trackType = TrackType.STRAIGHT_EW;
        else if (pair.has(Direction.NORTH) && pair.has(Direction.EAST)) trackType = TrackType.CURVE_NE;
        else if (pair.has(Direction.NORTH) && pair.has(Direction.WEST)) trackType = TrackType.CURVE_NW;
        else if (pair.has(Direction.SOUTH) && pair.has(Direction.EAST)) trackType = TrackType.CURVE_SE;
        else if (pair.has(Direction.SOUTH) && pair.has(Direction.WEST)) trackType = TrackType.CURVE_SW;
      } else if (connections.length === 3) {
        if (!connections.includes(Direction.NORTH)) trackType = TrackType.T_NORTH;
        else if (!connections.includes(Direction.SOUTH)) trackType = TrackType.T_SOUTH;
        else if (!connections.includes(Direction.EAST)) trackType = TrackType.T_EAST;
        else trackType = TrackType.T_WEST;
      } else {
        trackType = TrackType.CROSS;
      }

      const piece: TrackPiece = {
        id: `track_${pos.x}_${pos.y}`,
        position: { x: pos.x, y: pos.y },
        type: trackType,
        connections,
        elevation: tile.elevation,
        ownerId: state.playerCompanyId,
      };

      newPieces.push(piece);
    }

    // Apply changes
    if (totalCost > 0) {
      const company = state.companies.find(c => c.id === state.playerCompanyId)!;
      company.cash -= totalCost;
      company.trackCount += newPieces.length;

      for (const piece of newPieces) {
        state.trackPieces.set(posKey(piece.position.x, piece.position.y), piece);
        const tile = state.map.tiles[piece.position.y][piece.position.x];
        tile.hasTrack = true;
        tile.trackId = piece.id;
      }

      // Update neighbor track types (immutable updates)
      for (const piece of newPieces) {
        const dirs: Direction[] = [Direction.NORTH, Direction.SOUTH, Direction.EAST, Direction.WEST];
        const offsets: Record<Direction, { dx: number; dy: number }> = {
          [Direction.NORTH]: { dx: 0, dy: -1 },
          [Direction.SOUTH]: { dx: 0, dy: 1 },
          [Direction.EAST]: { dx: 1, dy: 0 },
          [Direction.WEST]: { dx: -1, dy: 0 },
        };
        for (const dir of dirs) {
          const off = offsets[dir];
          const neighborKey = posKey(piece.position.x + off.dx, piece.position.y + off.dy);
          const neighbor = state.trackPieces.get(neighborKey);
          if (neighbor) {
            const oppositeDir = dir === Direction.NORTH ? Direction.SOUTH
              : dir === Direction.SOUTH ? Direction.NORTH
              : dir === Direction.EAST ? Direction.WEST : Direction.EAST;
            if (!neighbor.connections.includes(oppositeDir)) {
              const updatedConnections = [...neighbor.connections, oppositeDir];
              const updated: TrackPiece = {
                ...neighbor,
                connections: updatedConnections,
                type: determineTrackType(updatedConnections),
              };
              state.trackPieces.set(neighborKey, updated);
            }
          }
        }
      }

      setMoney(company.cash);
      setTrackCount(state.trackPieces.size);
      tracksDirty.current = true;
      addNotification(`Built ${newPieces.length} track sections for $${totalCost.toLocaleString()}`, 'info');
    }

    return totalCost;
  }, [addNotification]);

  const buildStation = useCallback((pos: GridPosition, type: StationType): boolean => {
    const state = gameStateRef.current;
    if (!state) return false;

    const config = STATION_CONFIG[type];
    const company = state.companies.find(c => c.id === state.playerCompanyId);
    if (!company || company.cash < config.cost) {
      addNotification('Not enough money to build station!', 'warning');
      return false;
    }

    const tile = state.map.tiles[pos.y]?.[pos.x];
    if (!tile || tile.terrain === TerrainType.WATER || tile.buildingId) {
      addNotification('Cannot build station here!', 'warning');
      return false;
    }

    // Must be on or adjacent to track
    const hasTrack = state.trackPieces.has(posKey(pos.x, pos.y));
    if (!hasTrack) {
      // Check adjacent
      const adjacent = [
        posKey(pos.x, pos.y - 1), posKey(pos.x, pos.y + 1),
        posKey(pos.x - 1, pos.y), posKey(pos.x + 1, pos.y),
      ];
      if (!adjacent.some(k => state.trackPieces.has(k))) {
        addNotification('Station must be on or adjacent to track!', 'warning');
        return false;
      }
    }

    const station: Station = {
      id: `station_${generateId()}`,
      name: `Station ${state.stations.length + 1}`,
      type,
      position: pos,
      ownerId: state.playerCompanyId,
      trackIds: hasTrack ? [state.trackPieces.get(posKey(pos.x, pos.y))!.id] : [],
      cargo: new Map(),
      serviceRadius: config.serviceRadius,
      servedIndustryIds: [],
      servedCityIds: [],
      monthlyRevenue: 0,
      monthlyCargoHandled: 0,
    };

    // Find served industries and cities
    for (const industry of state.industries) {
      const dx = Math.abs(industry.position.x - pos.x);
      const dy = Math.abs(industry.position.y - pos.y);
      if (dx + dy <= config.serviceRadius) {
        station.servedIndustryIds.push(industry.id);
        industry.nearestStationId = station.id;
      }
    }
    for (const city of state.cities) {
      const dx = Math.abs(city.position.x - pos.x);
      const dy = Math.abs(city.position.y - pos.y);
      if (dx + dy <= config.serviceRadius) {
        station.servedCityIds.push(city.id);
        city.nearestStationId = station.id;
      }
    }

    company.cash -= config.cost;
    company.stationIds.push(station.id);
    state.stations.push(station);
    tile.buildingId = station.id;

    setMoney(company.cash);
    setStationCount(state.stations.length);
    buildingsDirty.current = true;
    addNotification(`Built ${type} "${station.name}" for $${config.cost.toLocaleString()}`, 'success');
    return true;
  }, [addNotification]);

  const buyTrain = useCallback((locomotive: Locomotive, stationId: string): boolean => {
    const state = gameStateRef.current;
    if (!state) return false;

    const company = state.companies.find(c => c.id === state.playerCompanyId);
    if (!company) return false;

    const station = state.stations.find(s => s.id === stationId);
    if (!station) return false;

    // Cost = locomotive + 2 default freight cars
    const carDef = CAR_DEFINITIONS.find(c => c.type === CarType.FREIGHT)!;
    const totalCost = locomotive.cost + carDef.cost * 2;

    if (company.cash < totalCost) {
      addNotification('Not enough money to buy train!', 'warning');
      return false;
    }

    const train: Train = {
      id: `train_${generateId()}`,
      name: `Train ${state.trains.length + 1}`,
      ownerId: state.playerCompanyId,
      locomotive,
      cars: [createCar(carDef), createCar(carDef)],
      route: null,
      currentRouteStopIndex: 0,
      state: TrainState.IN_DEPOT,
      position: { ...station.position },
      currentTrackId: station.trackIds[0] || null,
      progress: 0,
      heading: 0,
      speed: 0,
      pathTrackIds: [],
      pathIndex: 0,
      positionHistory: [],
      totalRevenue: 0,
      totalDistance: 0,
      totalCargo: 0,
      breakdownTimer: 12,
    };

    company.cash -= totalCost;
    company.trainIds.push(train.id);
    state.trains.push(train);

    setMoney(company.cash);
    setTrainCount(state.trains.length);
    addNotification(`Purchased ${locomotive.name} with 2 freight cars for $${totalCost.toLocaleString()}`, 'success');
    return true;
  }, [addNotification]);

  const demolish = useCallback((pos: GridPosition) => {
    const state = gameStateRef.current;
    if (!state) return;

    const key = posKey(pos.x, pos.y);
    const track = state.trackPieces.get(key);
    if (track) {
      state.trackPieces.delete(key);
      const tile = state.map.tiles[pos.y][pos.x];
      tile.hasTrack = false;
      tile.trackId = null;

      const company = state.companies.find(c => c.id === state.playerCompanyId)!;
      company.trackCount--;
      setTrackCount(state.trackPieces.size);
      tracksDirty.current = true;
      addNotification('Track demolished', 'info');
    }
  }, [addNotification]);

  const value: GameContextValue = {
    gameStateRef,
    cameraRef,
    money,
    setMoney,
    dateString,
    setDateString,
    gameSpeed,
    setGameSpeed,
    isPaused,
    setIsPaused,
    selectedTool,
    setSelectedTool,
    currentStyle,
    setCurrentStyle,
    notifications,
    addNotification,
    dismissNotification,
    selectedStationId,
    setSelectedStationId,
    showTrainPanel,
    setShowTrainPanel,
    showEconomyPanel,
    setShowEconomyPanel,
    showRouteEditor,
    setShowRouteEditor,
    editingTrainId,
    setEditingTrainId,
    trainCount,
    stationCount,
    trackCount,
    initGame,
    buildTrack,
    buildStation,
    buyTrain,
    demolish,
    terrainDirty,
    tracksDirty,
    buildingsDirty,
    isGameInitialized,
  };

  return (
    <GameContext.Provider value={value}>
      {children}
    </GameContext.Provider>
  );
}

function determineTrackType(connections: Direction[]): TrackType {
  const set = new Set(connections);
  if (set.size === 0) return TrackType.TERMINUS_S;
  if (set.size === 1) {
    if (set.has(Direction.NORTH)) return TrackType.TERMINUS_N;
    if (set.has(Direction.SOUTH)) return TrackType.TERMINUS_S;
    if (set.has(Direction.EAST)) return TrackType.TERMINUS_E;
    return TrackType.TERMINUS_W;
  }
  if (set.size === 2) {
    if (set.has(Direction.NORTH) && set.has(Direction.SOUTH)) return TrackType.STRAIGHT_NS;
    if (set.has(Direction.EAST) && set.has(Direction.WEST)) return TrackType.STRAIGHT_EW;
    if (set.has(Direction.NORTH) && set.has(Direction.EAST)) return TrackType.CURVE_NE;
    if (set.has(Direction.NORTH) && set.has(Direction.WEST)) return TrackType.CURVE_NW;
    if (set.has(Direction.SOUTH) && set.has(Direction.EAST)) return TrackType.CURVE_SE;
    if (set.has(Direction.SOUTH) && set.has(Direction.WEST)) return TrackType.CURVE_SW;
  }
  if (set.size === 3) {
    if (!set.has(Direction.NORTH)) return TrackType.T_NORTH;
    if (!set.has(Direction.SOUTH)) return TrackType.T_SOUTH;
    if (!set.has(Direction.EAST)) return TrackType.T_EAST;
    return TrackType.T_WEST;
  }
  return TrackType.CROSS;
}
