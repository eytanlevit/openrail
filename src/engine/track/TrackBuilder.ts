/** Track placement, validation, cost calculation, and auto-connection */

import { GridPosition, MapData, TerrainType } from '../types/grid';
import {
  TrackPiece,
  TrackType,
  Direction,
  TRACK_CONNECTIONS,
  OPPOSITE_DIRECTION,
  DIRECTION_OFFSET,
} from '../types/track';
import { TrackNetwork } from './TrackNetwork';
import { findTerrainPath } from './Pathfinder';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function posKey(pos: GridPosition): string {
  return `${pos.x},${pos.y}`;
}

function makeTrackId(pos: GridPosition): string {
  return `track_${pos.x}_${pos.y}`;
}

/** All four cardinal directions (iteration order) */
const ALL_DIRECTIONS: Direction[] = [
  Direction.NORTH,
  Direction.SOUTH,
  Direction.EAST,
  Direction.WEST,
];

// ---------------------------------------------------------------------------
// Build cost table
// ---------------------------------------------------------------------------

const TERRAIN_BUILD_COST: Record<TerrainType, number> = {
  [TerrainType.GRASS]: 1000,
  [TerrainType.SAND]: 1000,
  [TerrainType.DESERT]: 1000,
  [TerrainType.FOREST]: 2000,
  [TerrainType.HILLS]: 3000,  // multiplied by elevation
  [TerrainType.MOUNTAIN]: 12000,
  [TerrainType.WATER]: 8000,
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Check whether we can build track at the given position.
 * Rejects water (no bridge support yet at this layer) and already-occupied tiles.
 */
export function canBuild(pos: GridPosition, map: MapData): boolean {
  if (pos.x < 0 || pos.y < 0 || pos.x >= map.width || pos.y >= map.height) return false;
  const tile = map.tiles[pos.y][pos.x];
  if (tile.terrain === TerrainType.WATER) return false;
  if (tile.hasTrack) return false;
  return true;
}

/**
 * Calculate dollar cost to lay track at a single position.
 */
export function getBuildCost(pos: GridPosition, map: MapData): number {
  const tile = map.tiles[pos.y][pos.x];
  const base = TERRAIN_BUILD_COST[tile.terrain];
  // Hills cost scales with elevation
  if (tile.terrain === TerrainType.HILLS) {
    return base * Math.max(1, tile.elevation);
  }
  return base;
}

/**
 * Determine the right TrackType given a set of connection directions.
 */
export function determineTrackType(connections: Direction[]): TrackType {
  const set = new Set(connections);
  const n = set.has(Direction.NORTH);
  const s = set.has(Direction.SOUTH);
  const e = set.has(Direction.EAST);
  const w = set.has(Direction.WEST);
  const count = set.size;

  // 4-way
  if (count >= 4) return TrackType.CROSS;

  // 3-way (T-junctions): named after the MISSING arm
  if (count === 3) {
    if (!n) return TrackType.T_NORTH;
    if (!s) return TrackType.T_SOUTH;
    if (!e) return TrackType.T_EAST;
    if (!w) return TrackType.T_WEST;
  }

  // 2-way
  if (count === 2) {
    if (n && s) return TrackType.STRAIGHT_NS;
    if (e && w) return TrackType.STRAIGHT_EW;
    if (n && e) return TrackType.CURVE_NE;
    if (n && w) return TrackType.CURVE_NW;
    if (s && e) return TrackType.CURVE_SE;
    if (s && w) return TrackType.CURVE_SW;
  }

  // 1-way (terminus)
  if (count === 1) {
    if (n) return TrackType.TERMINUS_S; // faces south, connects north side open
    if (s) return TrackType.TERMINUS_N;
    if (e) return TrackType.TERMINUS_W;
    if (w) return TrackType.TERMINUS_E;
  }

  // Fallback: isolated piece defaults to NS straight
  return TrackType.STRAIGHT_NS;
}

/**
 * Detect which neighboring directions already have track that can connect to `pos`.
 */
function detectNeighborConnections(pos: GridPosition, network: TrackNetwork): Direction[] {
  const connections: Direction[] = [];
  for (const dir of ALL_DIRECTIONS) {
    const offset = DIRECTION_OFFSET[dir];
    const neighborPos: GridPosition = { x: pos.x + offset.x, y: pos.y + offset.y };
    const neighbor = network.getTrackAt(neighborPos);
    if (!neighbor) continue;
    // The neighbor must have a connection facing back toward us
    const oppositeDir = OPPOSITE_DIRECTION[dir];
    if (TRACK_CONNECTIONS[neighbor.type].includes(oppositeDir)) {
      connections.push(dir);
    }
  }
  return connections;
}

/**
 * After placing or removing track at `pos`, update the TrackType of
 * all four cardinal neighbors so they auto-connect or disconnect.
 */
export function updateNeighborConnections(pos: GridPosition, network: TrackNetwork): void {
  for (const dir of ALL_DIRECTIONS) {
    const offset = DIRECTION_OFFSET[dir];
    const neighborPos: GridPosition = { x: pos.x + offset.x, y: pos.y + offset.y };
    const neighbor = network.getTrackAt(neighborPos);
    if (!neighbor) continue;

    const neighborConnections = detectNeighborConnections(neighborPos, network);
    // Also keep any existing connections the neighbor already has that point
    // to OTHER neighbors (not just us). detectNeighborConnections already
    // handles this because it scans all four directions.
    if (neighborConnections.length === 0) continue;

    const newType = determineTrackType(neighborConnections);
    if (newType !== neighbor.type) {
      const updated: TrackPiece = {
        ...neighbor,
        type: newType,
        connections: [...neighborConnections],
      };
      network.removeTrack(neighbor.id);
      network.addTrack(updated);
    }
  }
}

/**
 * Determine the direction from `from` to an adjacent `to` cell.
 */
function directionBetween(from: GridPosition, to: GridPosition): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === -1) return Direction.NORTH;
  if (dx === 0 && dy === 1) return Direction.SOUTH;
  if (dx === 1 && dy === 0) return Direction.EAST;
  if (dx === -1 && dy === 0) return Direction.WEST;
  return null;
}

/**
 * Build a continuous track from `from` to `to`.
 * Uses terrain A* to find a good route, then places TrackPieces along it.
 * Returns the pieces created and total cost, or empty if the route is impossible.
 */
export function buildTrack(
  from: GridPosition,
  to: GridPosition,
  map: MapData,
  network: TrackNetwork,
  ownerId: string = 'player',
): { pieces: TrackPiece[]; totalCost: number } {
  const route = findTerrainPath(from, to, map);
  if (!route || route.length === 0) return { pieces: [], totalCost: 0 };

  const pieces: TrackPiece[] = [];
  let totalCost = 0;

  for (let i = 0; i < route.length; i++) {
    const pos = route[i];

    // Skip positions that already have track
    if (network.getTrackAt(pos)) continue;

    if (!canBuild(pos, map)) continue;

    // Determine connections from path context + existing neighbors
    const connections: Direction[] = [];

    // Connection to previous position in path
    if (i > 0) {
      const dir = directionBetween(pos, route[i - 1]);
      if (dir) connections.push(dir);
    }
    // Connection to next position in path
    if (i < route.length - 1) {
      const dir = directionBetween(pos, route[i + 1]);
      if (dir) connections.push(dir);
    }

    // Also detect connections from already-existing neighbors in the network
    const existingConnections = detectNeighborConnections(pos, network);
    for (const ec of existingConnections) {
      if (!connections.includes(ec)) {
        connections.push(ec);
      }
    }

    const trackType = determineTrackType(connections);
    const tile = map.tiles[pos.y][pos.x];
    const cost = getBuildCost(pos, map);
    totalCost += cost;

    const piece: TrackPiece = {
      id: makeTrackId(pos),
      position: { ...pos },
      type: trackType,
      connections: [...connections],
      elevation: tile.elevation,
      ownerId,
    };

    network.addTrack(piece);
    pieces.push(piece);

    // Mark tile as occupied
    tile.hasTrack = true;
    tile.trackId = piece.id;
  }

  // After all pieces placed, update neighbor connections for each new piece
  for (const piece of pieces) {
    updateNeighborConnections(piece.position, network);
  }

  return { pieces, totalCost };
}
