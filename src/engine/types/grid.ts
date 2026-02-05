/** Terrain and map grid types */

export enum TerrainType {
  GRASS = 'grass',
  WATER = 'water',
  FOREST = 'forest',
  HILLS = 'hills',
  MOUNTAIN = 'mountain',
  SAND = 'sand',
  DESERT = 'desert',
}

export interface GridPosition {
  x: number;
  y: number;
}

export interface Tile {
  terrain: TerrainType;
  elevation: number; // 0-5, affects track cost and train speed
  moisture: number; // 0-1, used for terrain generation
  hasTrack: boolean;
  trackId: string | null;
  buildingId: string | null;
  resourceId: string | null;
}

export interface MapData {
  width: number;
  height: number;
  tiles: Tile[][];
  seed: number;
}

export interface MapConfig {
  width: number;
  height: number;
  seed: number;
  waterLevel: number; // 0-1, fraction of map that is water
  forestDensity: number; // 0-1
  hilliness: number; // 0-1
}

export const DEFAULT_MAP_CONFIG: MapConfig = {
  width: 120,
  height: 120,
  seed: 42,
  waterLevel: 0.2,
  forestDensity: 0.25,
  hilliness: 0.4,
};
