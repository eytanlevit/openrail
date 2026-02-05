export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 38.4; // 64 * 0.6
export const HALF_TILE_W = 32;
export const HALF_TILE_H = 19.2;
export const GRID_SIZE = 120;
export const ELEVATION_HEIGHT = 8;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3;
export const DEFAULT_ZOOM = 0.6;

export enum CanvasLayer {
  TERRAIN = 0,
  TRACKS = 1,
  BUILDINGS = 2,
  TRAINS = 3,
  EFFECTS = 4,
  LIGHTING = 5,
  HOVER = 6,
}
export const LAYER_COUNT = 7;
