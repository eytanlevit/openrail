/** Block signal system: divide network into blocks and manage signal states */

import { GridPosition } from '../types/grid';
import { TrackBlock, SignalState, Direction, TRACK_CONNECTIONS } from '../types/track';
import { Train } from '../types/train';
import { TrackNetwork } from './TrackNetwork';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function posKey(pos: GridPosition): string {
  return `${pos.x},${pos.y}`;
}

/**
 * Check if a track piece is a junction (3+ connections) or at a station position.
 */
function isBlockBoundary(
  trackId: string,
  network: TrackNetwork,
  stationKeys: Set<string>,
): boolean {
  const piece = network.getTrackById(trackId);
  if (!piece) return false;
  // Station position is always a block boundary
  if (stationKeys.has(posKey(piece.position))) return true;
  // Junction (3+ connections) is a block boundary
  const connections = TRACK_CONNECTIONS[piece.type];
  return connections.length >= 3;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Divide the track network into blocks.
 * A block is a contiguous stretch of track between junctions and/or stations.
 * Each block gets an ID and the list of track IDs it contains.
 */
export function divideIntoBlocks(
  network: TrackNetwork,
  stationPositions: GridPosition[],
): TrackBlock[] {
  const stationKeys = new Set(stationPositions.map(posKey));
  const allTracks = network.getAllTracks();
  if (allTracks.length === 0) return [];

  const visited = new Set<string>();
  const blocks: TrackBlock[] = [];
  let blockCounter = 0;

  for (const startPiece of allTracks) {
    if (visited.has(startPiece.id)) continue;

    // BFS from this track piece, stopping at block boundaries.
    // Boundaries are included in the block but don't propagate further.
    const blockTrackIds: string[] = [];
    const queue: string[] = [startPiece.id];
    const localVisited = new Set<string>();
    localVisited.add(startPiece.id);

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if (visited.has(currentId)) continue;
      visited.add(currentId);
      blockTrackIds.push(currentId);

      const isBoundary = isBlockBoundary(currentId, network, stationKeys);

      // If this piece is a boundary (and not the very first piece), don't expand from it
      if (isBoundary && currentId !== startPiece.id) continue;

      const neighbors = network.getNeighbors(currentId);
      for (const neighbor of neighbors) {
        if (!localVisited.has(neighbor.id) && !visited.has(neighbor.id)) {
          localVisited.add(neighbor.id);
          queue.push(neighbor.id);
        }
      }
    }

    if (blockTrackIds.length > 0) {
      blocks.push({
        id: `block_${blockCounter++}`,
        trackIds: blockTrackIds,
        signals: [], // signals are placed at block boundaries by higher-level code
        occupied: false,
        occupiedBy: null,
      });
    }
  }

  return blocks;
}

/**
 * Update block occupancy and signal states based on current train positions.
 */
export function updateSignals(blocks: TrackBlock[], trains: Train[]): void {
  // Build a lookup: trackId -> block index
  const trackToBlock = new Map<string, number>();
  for (let i = 0; i < blocks.length; i++) {
    for (const trackId of blocks[i].trackIds) {
      trackToBlock.set(trackId, i);
    }
  }

  // Reset all blocks
  for (const block of blocks) {
    block.occupied = false;
    block.occupiedBy = null;
  }

  // Mark blocks occupied by trains
  for (const train of trains) {
    if (train.currentTrackId === null) continue;
    const blockIndex = trackToBlock.get(train.currentTrackId);
    if (blockIndex !== undefined) {
      blocks[blockIndex].occupied = true;
      blocks[blockIndex].occupiedBy = train.id;
    }
  }
}

/**
 * Get the signal state for a position and direction.
 * GREEN: the block ahead is clear.
 * YELLOW: the block ahead is clear but the block after that is occupied.
 * RED: the block immediately ahead is occupied.
 */
export function getSignalState(
  pos: GridPosition,
  direction: Direction,
  blocks: TrackBlock[],
  network: TrackNetwork,
): SignalState {
  // Find what block the next tile in `direction` belongs to
  const connectedTrack = network.getConnectedTrack(pos, direction);
  if (!connectedTrack) return SignalState.RED; // no track ahead

  const nextBlockIndex = findBlockForTrack(connectedTrack.id, blocks);
  if (nextBlockIndex === -1) return SignalState.RED;

  const nextBlock = blocks[nextBlockIndex];

  if (nextBlock.occupied) return SignalState.RED;

  // Look one block further: check if any adjacent block beyond the next is occupied
  // This gives us the YELLOW signal
  const beyondOccupied = isAnyAdjacentBlockOccupied(nextBlockIndex, blocks, network);
  if (beyondOccupied) return SignalState.YELLOW;

  return SignalState.GREEN;
}

/**
 * Whether a train should stop (block ahead is RED).
 */
export function shouldTrainStop(
  train: Train,
  blocks: TrackBlock[],
  network: TrackNetwork,
): boolean {
  if (train.currentTrackId === null) return false;

  // Look at the next track piece in the train's path
  const nextIndex = train.pathIndex + 1;
  if (nextIndex >= train.pathTrackIds.length) return false;

  const nextTrackId = train.pathTrackIds[nextIndex];
  const nextBlockIndex = findBlockForTrack(nextTrackId, blocks);
  if (nextBlockIndex === -1) return false;

  const currentBlockIndex = findBlockForTrack(train.currentTrackId, blocks);

  // If the next track is in a different block and that block is occupied (by someone else)
  if (nextBlockIndex !== currentBlockIndex) {
    const nextBlock = blocks[nextBlockIndex];
    if (nextBlock.occupied && nextBlock.occupiedBy !== train.id) {
      return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function findBlockForTrack(trackId: string, blocks: TrackBlock[]): number {
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].trackIds.includes(trackId)) return i;
  }
  return -1;
}

/**
 * Check if any block adjacent to block at `blockIndex` is occupied.
 * "Adjacent" means the blocks share a boundary track piece.
 */
function isAnyAdjacentBlockOccupied(
  blockIndex: number,
  blocks: TrackBlock[],
  network: TrackNetwork,
): boolean {
  const block = blocks[blockIndex];

  // Get all track IDs at the boundary of this block
  for (const trackId of block.trackIds) {
    const neighbors = network.getNeighbors(trackId);
    for (const neighbor of neighbors) {
      // Check if this neighbor is in a different block
      const neighborBlockIndex = findBlockForTrack(neighbor.id, blocks);
      if (neighborBlockIndex !== -1 && neighborBlockIndex !== blockIndex) {
        if (blocks[neighborBlockIndex].occupied) return true;
      }
    }
  }

  return false;
}
