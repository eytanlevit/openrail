/** Directed graph representation of the rail network */

import { GridPosition } from '../types/grid';
import {
  TrackPiece,
  Direction,
  TRACK_CONNECTIONS,
  OPPOSITE_DIRECTION,
  DIRECTION_OFFSET,
} from '../types/track';

function posKey(pos: GridPosition): string {
  return `${pos.x},${pos.y}`;
}

export class TrackNetwork {
  /** All track pieces by ID */
  private tracksById: Map<string, TrackPiece> = new Map();
  /** Quick spatial lookup: position key -> track ID */
  private tracksByPosition: Map<string, string> = new Map();

  addTrack(piece: TrackPiece): void {
    this.tracksById.set(piece.id, piece);
    this.tracksByPosition.set(posKey(piece.position), piece.id);
  }

  removeTrack(id: string): void {
    const piece = this.tracksById.get(id);
    if (!piece) return;
    this.tracksByPosition.delete(posKey(piece.position));
    this.tracksById.delete(id);
  }

  getTrackAt(pos: GridPosition): TrackPiece | null {
    const id = this.tracksByPosition.get(posKey(pos));
    if (id === undefined) return null;
    return this.tracksById.get(id) ?? null;
  }

  getTrackById(id: string): TrackPiece | null {
    return this.tracksById.get(id) ?? null;
  }

  /**
   * Get all track pieces that are directly connected to the given track piece
   * (i.e. adjacent tiles whose connections face back toward this piece).
   */
  getNeighbors(id: string): TrackPiece[] {
    const piece = this.tracksById.get(id);
    if (!piece) return [];

    const neighbors: TrackPiece[] = [];
    const connections = TRACK_CONNECTIONS[piece.type];

    for (const dir of connections) {
      const offset = DIRECTION_OFFSET[dir];
      const neighborPos: GridPosition = {
        x: piece.position.x + offset.x,
        y: piece.position.y + offset.y,
      };
      const neighbor = this.getTrackAt(neighborPos);
      if (!neighbor) continue;

      // Check that the neighbor connects back toward us
      const oppositeDir = OPPOSITE_DIRECTION[dir];
      const neighborConnections = TRACK_CONNECTIONS[neighbor.type];
      if (neighborConnections.includes(oppositeDir)) {
        neighbors.push(neighbor);
      }
    }

    return neighbors;
  }

  /**
   * Get the track piece in the given direction from pos,
   * but only if it actually connects back.
   */
  getConnectedTrack(pos: GridPosition, direction: Direction): TrackPiece | null {
    const offset = DIRECTION_OFFSET[direction];
    const neighborPos: GridPosition = {
      x: pos.x + offset.x,
      y: pos.y + offset.y,
    };
    const neighbor = this.getTrackAt(neighborPos);
    if (!neighbor) return null;

    const oppositeDir = OPPOSITE_DIRECTION[direction];
    const neighborConnections = TRACK_CONNECTIONS[neighbor.type];
    if (neighborConnections.includes(oppositeDir)) {
      return neighbor;
    }
    return null;
  }

  /**
   * BFS connectivity check between two grid positions.
   */
  isConnected(posA: GridPosition, posB: GridPosition): boolean {
    const trackA = this.getTrackAt(posA);
    const trackB = this.getTrackAt(posB);
    if (!trackA || !trackB) return false;
    if (trackA.id === trackB.id) return true;

    const visited = new Set<string>();
    const queue: string[] = [trackA.id];
    visited.add(trackA.id);

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const neighbors = this.getNeighbors(currentId);
      for (const neighbor of neighbors) {
        if (neighbor.id === trackB.id) return true;
        if (!visited.has(neighbor.id)) {
          visited.add(neighbor.id);
          queue.push(neighbor.id);
        }
      }
    }

    return false;
  }

  getAllTracks(): TrackPiece[] {
    return Array.from(this.tracksById.values());
  }

  get size(): number {
    return this.tracksById.size;
  }
}
