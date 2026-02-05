/** A* pathfinding for both track-graph traversal and raw terrain routing */

import { GridPosition, MapData, TerrainType } from '../types/grid';
import { TrackPiece, Direction, TRACK_CONNECTIONS, OPPOSITE_DIRECTION, DIRECTION_OFFSET } from '../types/track';
import { TrackNetwork } from './TrackNetwork';

// ---------------------------------------------------------------------------
// MinHeap priority queue
// ---------------------------------------------------------------------------

interface HeapEntry<T> {
  priority: number;
  value: T;
}

class MinHeap<T> {
  private data: HeapEntry<T>[] = [];

  get size(): number {
    return this.data.length;
  }

  push(value: T, priority: number): void {
    this.data.push({ priority, value });
    this.bubbleUp(this.data.length - 1);
  }

  pop(): T | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0].value;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[i].priority < this.data[parent].priority) {
        [this.data[i], this.data[parent]] = [this.data[parent], this.data[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(i: number): void {
    const len = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < len && this.data[left].priority < this.data[smallest].priority) {
        smallest = left;
      }
      if (right < len && this.data[right].priority < this.data[smallest].priority) {
        smallest = right;
      }
      if (smallest !== i) {
        [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
        i = smallest;
      } else {
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function posKey(pos: GridPosition): string {
  return `${pos.x},${pos.y}`;
}

function heuristic(a: GridPosition, b: GridPosition): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** All four cardinal neighbor offsets */
const CARDINAL_OFFSETS: GridPosition[] = [
  { x: 0, y: -1 }, // N
  { x: 0, y: 1 },  // S
  { x: 1, y: 0 },  // E
  { x: -1, y: 0 }, // W
];

// ---------------------------------------------------------------------------
// Terrain cost map (used by terrain path finder)
// ---------------------------------------------------------------------------

const TERRAIN_MOVE_COST: Record<TerrainType, number> = {
  [TerrainType.GRASS]: 1,
  [TerrainType.SAND]: 1.5,
  [TerrainType.DESERT]: 1.5,
  [TerrainType.FOREST]: 2,
  [TerrainType.HILLS]: 3,
  [TerrainType.MOUNTAIN]: 12,
  [TerrainType.WATER]: 8,
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Find a path along existing track from `from` to `to`.
 * Returns the ordered array of TrackPieces, or null if unreachable.
 */
export function findPath(
  from: GridPosition,
  to: GridPosition,
  network: TrackNetwork,
): TrackPiece[] | null {
  const startTrack = network.getTrackAt(from);
  const endTrack = network.getTrackAt(to);
  if (!startTrack || !endTrack) return null;
  if (startTrack.id === endTrack.id) return [startTrack];

  const open = new MinHeap<string>();
  const gScore = new Map<string, number>();
  const cameFrom = new Map<string, string>();

  gScore.set(startTrack.id, 0);
  open.push(startTrack.id, heuristic(from, to));

  while (open.size > 0) {
    const currentId = open.pop()!;
    if (currentId === endTrack.id) {
      return reconstructTrackPath(cameFrom, currentId, network);
    }

    const current = network.getTrackById(currentId);
    if (!current) continue;
    const currentG = gScore.get(currentId)!;

    const neighbors = network.getNeighbors(currentId);
    for (const neighbor of neighbors) {
      // Base cost = 1. Add elevation penalty and curve penalty.
      const elevationDiff = Math.abs(neighbor.elevation - current.elevation);
      const elevationPenalty = elevationDiff * 2;

      const currentConnections = TRACK_CONNECTIONS[current.type];
      const curvePenalty = currentConnections.length > 2 ? 1.5 : 0;

      const tentativeG = currentG + 1 + elevationPenalty + curvePenalty;
      const prevG = gScore.get(neighbor.id);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(neighbor.id, currentId);
        gScore.set(neighbor.id, tentativeG);
        const f = tentativeG + heuristic(neighbor.position, to);
        open.push(neighbor.id, f);
      }
    }
  }

  return null; // no path
}

function reconstructTrackPath(
  cameFrom: Map<string, string>,
  endId: string,
  network: TrackNetwork,
): TrackPiece[] {
  const path: TrackPiece[] = [];
  let currentId: string | undefined = endId;
  while (currentId !== undefined) {
    const piece = network.getTrackById(currentId);
    if (piece) path.push(piece);
    currentId = cameFrom.get(currentId);
  }
  path.reverse();
  return path;
}

// ---------------------------------------------------------------------------
// Terrain pathfinding (for track building / route planning on raw map)
// ---------------------------------------------------------------------------

/**
 * Find the cheapest path across terrain from `from` to `to`.
 * Uses terrain build costs so the builder can route tracks optimally.
 * Returns an ordered array of GridPositions, or null if unreachable.
 */
export function findTerrainPath(
  from: GridPosition,
  to: GridPosition,
  map: MapData,
): GridPosition[] | null {
  if (from.x === to.x && from.y === to.y) return [from];

  const open = new MinHeap<string>();
  const gScore = new Map<string, number>();
  const cameFrom = new Map<string, string>();

  const startKey = posKey(from);
  gScore.set(startKey, 0);
  open.push(startKey, heuristic(from, to));

  const endKey = posKey(to);

  while (open.size > 0) {
    const currentKey = open.pop()!;
    if (currentKey === endKey) {
      return reconstructPositionPath(cameFrom, currentKey);
    }

    const [cx, cy] = currentKey.split(',').map(Number);
    const currentG = gScore.get(currentKey)!;

    for (const offset of CARDINAL_OFFSETS) {
      const nx = cx + offset.x;
      const ny = cy + offset.y;

      // Bounds check
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;

      const tile = map.tiles[ny][nx];
      const terrainCost = TERRAIN_MOVE_COST[tile.terrain];
      const elevationDiff = Math.abs(tile.elevation - map.tiles[cy][cx].elevation);
      const moveCost = terrainCost + elevationDiff * 2;

      const neighborKey = posKey({ x: nx, y: ny });
      const tentativeG = currentG + moveCost;
      const prevG = gScore.get(neighborKey);

      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(neighborKey, currentKey);
        gScore.set(neighborKey, tentativeG);
        const f = tentativeG + heuristic({ x: nx, y: ny }, to);
        open.push(neighborKey, f);
      }
    }
  }

  return null; // unreachable
}

function reconstructPositionPath(
  cameFrom: Map<string, string>,
  endKey: string,
): GridPosition[] {
  const path: GridPosition[] = [];
  let currentKey: string | undefined = endKey;
  while (currentKey !== undefined) {
    const [x, y] = currentKey.split(',').map(Number);
    path.push({ x, y });
    currentKey = cameFrom.get(currentKey);
  }
  path.reverse();
  return path;
}
