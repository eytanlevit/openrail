/** Track and signal types */

import { GridPosition } from './grid';

/** Cardinal directions for track connections */
export enum Direction {
  NORTH = 'north',
  SOUTH = 'south',
  EAST = 'east',
  WEST = 'west',
}

export enum TrackType {
  // Straight
  STRAIGHT_NS = 'straight_ns',
  STRAIGHT_EW = 'straight_ew',
  // Curves
  CURVE_NE = 'curve_ne',
  CURVE_NW = 'curve_nw',
  CURVE_SE = 'curve_se',
  CURVE_SW = 'curve_sw',
  // T-junctions
  T_NORTH = 't_north', // missing north arm (connects E, W, S)
  T_SOUTH = 't_south',
  T_EAST = 't_east',
  T_WEST = 't_west',
  // Cross
  CROSS = 'cross',
  // Terminus (dead ends)
  TERMINUS_N = 'terminus_n',
  TERMINUS_S = 'terminus_s',
  TERMINUS_E = 'terminus_e',
  TERMINUS_W = 'terminus_w',
  // Switches
  SWITCH_LEFT = 'switch_left',
  SWITCH_RIGHT = 'switch_right',
}

/** Which directions a track type connects to */
export const TRACK_CONNECTIONS: Record<TrackType, Direction[]> = {
  [TrackType.STRAIGHT_NS]: [Direction.NORTH, Direction.SOUTH],
  [TrackType.STRAIGHT_EW]: [Direction.EAST, Direction.WEST],
  [TrackType.CURVE_NE]: [Direction.NORTH, Direction.EAST],
  [TrackType.CURVE_NW]: [Direction.NORTH, Direction.WEST],
  [TrackType.CURVE_SE]: [Direction.SOUTH, Direction.EAST],
  [TrackType.CURVE_SW]: [Direction.SOUTH, Direction.WEST],
  [TrackType.T_NORTH]: [Direction.EAST, Direction.WEST, Direction.SOUTH],
  [TrackType.T_SOUTH]: [Direction.EAST, Direction.WEST, Direction.NORTH],
  [TrackType.T_EAST]: [Direction.NORTH, Direction.SOUTH, Direction.WEST],
  [TrackType.T_WEST]: [Direction.NORTH, Direction.SOUTH, Direction.EAST],
  [TrackType.CROSS]: [Direction.NORTH, Direction.SOUTH, Direction.EAST, Direction.WEST],
  [TrackType.TERMINUS_N]: [Direction.SOUTH],
  [TrackType.TERMINUS_S]: [Direction.NORTH],
  [TrackType.TERMINUS_E]: [Direction.WEST],
  [TrackType.TERMINUS_W]: [Direction.EAST],
  [TrackType.SWITCH_LEFT]: [Direction.NORTH, Direction.SOUTH, Direction.WEST],
  [TrackType.SWITCH_RIGHT]: [Direction.NORTH, Direction.SOUTH, Direction.EAST],
};

/** Opposite direction mapping */
export const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  [Direction.NORTH]: Direction.SOUTH,
  [Direction.SOUTH]: Direction.NORTH,
  [Direction.EAST]: Direction.WEST,
  [Direction.WEST]: Direction.EAST,
};

/** Direction to grid offset */
export const DIRECTION_OFFSET: Record<Direction, GridPosition> = {
  [Direction.NORTH]: { x: 0, y: -1 },
  [Direction.SOUTH]: { x: 0, y: 1 },
  [Direction.EAST]: { x: 1, y: 0 },
  [Direction.WEST]: { x: -1, y: 0 },
};

export interface TrackPiece {
  id: string;
  position: GridPosition;
  type: TrackType;
  connections: Direction[];
  elevation: number;
  ownerId: string; // company that built this
}

export enum SignalState {
  GREEN = 'green',
  YELLOW = 'yellow',
  RED = 'red',
}

export interface Signal {
  id: string;
  position: GridPosition;
  direction: Direction; // which direction it faces
  state: SignalState;
  blockId: string;
}

export interface TrackBlock {
  id: string;
  trackIds: string[];
  signals: string[];
  occupied: boolean;
  occupiedBy: string | null; // train ID
}
