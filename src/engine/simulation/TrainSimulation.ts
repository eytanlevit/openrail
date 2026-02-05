/** Train movement, loading/unloading, and position interpolation */

import { GridPosition } from '../types/grid';
import { TrackPiece, DIRECTION_OFFSET, Direction, OPPOSITE_DIRECTION, TRACK_CONNECTIONS } from '../types/track';
import { Train, TrainState, CargoLoad } from '../types/train';
import { CargoType, CargoDelivery } from '../types/economy';
import { Station } from '../types/station';
import { lerp, clamp } from '../../lib/math';
import type { GameState } from './GameLoop';

const MAX_POSITION_HISTORY = 20;

/**
 * Update all trains for this tick.
 * @param state - Full game state (mutated in place)
 * @param deltaGameDays - Fractional game days elapsed this tick
 */
export function updateTrains(state: GameState, deltaGameDays: number): void {
  for (const train of state.trains) {
    switch (train.state) {
      case TrainState.RUNNING:
        updateRunningTrain(train, state, deltaGameDays);
        break;
      case TrainState.LOADING:
        updateLoadingTrain(train, state, deltaGameDays);
        break;
      case TrainState.WAITING_SIGNAL:
        // Signals not yet implemented; skip
        break;
      case TrainState.BROKEN_DOWN:
        updateBrokenTrain(train, deltaGameDays);
        break;
      case TrainState.IN_DEPOT:
        // Idle, do nothing
        break;
    }
  }
}

function updateRunningTrain(train: Train, state: GameState, deltaGameDays: number): void {
  if (!train.currentTrackId || train.pathTrackIds.length === 0) return;

  const currentTrack = state.trackPieces.get(train.currentTrackId);
  if (!currentTrack) return;

  // Calculate speed factors
  const speed = calculateSpeed(train, state);

  // Advance progress: speed is in tiles per game-day units
  train.progress += speed * deltaGameDays;

  // Record position history for car following
  recordPositionHistory(train, currentTrack);

  // Move through track pieces as progress overflows
  while (train.progress >= 1.0) {
    train.progress -= 1.0;
    train.totalDistance += 1;

    // Move to next track in path
    train.pathIndex++;

    if (train.pathIndex >= train.pathTrackIds.length) {
      // Reached end of current path segment
      handleReachedPathEnd(train, state);
      return;
    }

    const nextTrackId = train.pathTrackIds[train.pathIndex];
    const nextTrack = state.trackPieces.get(nextTrackId);
    if (!nextTrack) {
      // Path broken, stop train
      train.speed = 0;
      train.progress = 0;
      return;
    }

    train.currentTrackId = nextTrackId;
    train.position = { ...nextTrack.position };

    // Check if this tile has a station that's on our route
    const stationAtTile = findStationAtPosition(state.stations, nextTrack.position);
    if (stationAtTile && isStationOnRoute(train, stationAtTile.id)) {
      train.state = TrainState.LOADING;
      train.progress = 0;
      train.speed = 0;
      return;
    }

    recordPositionHistory(train, nextTrack);
  }

  train.speed = speed;
}

function updateLoadingTrain(train: Train, state: GameState, deltaGameDays: number): void {
  if (!train.route) return;

  const routeStop = train.route.stops[train.currentRouteStopIndex];
  if (!routeStop) return;

  const station = state.stations.find(s => s.id === routeStop.stationId);
  if (!station) return;

  // Process route actions: unload then load
  for (const action of routeStop.actions) {
    if (action.type === 'unload') {
      unloadCargo(train, station, action.cargoType, state);
    } else if (action.type === 'load') {
      loadCargo(train, station, action.cargoType);
    }
  }

  // Check wait condition
  const canDepart = checkWaitCondition(train, routeStop.waitCondition, deltaGameDays);

  if (canDepart) {
    // Advance to next stop
    train.currentRouteStopIndex = (train.currentRouteStopIndex + 1) % train.route.stops.length;
    train.state = TrainState.RUNNING;

    // Calculate path to next stop (requires pathfinder - stub for now)
    calculatePathToNextStop(train, state);
  }
}

function updateBrokenTrain(train: Train, deltaGameDays: number): void {
  // Breakdown lasts 2 game days
  train.breakdownTimer -= deltaGameDays;
  if (train.breakdownTimer <= 0) {
    train.state = TrainState.RUNNING;
    train.breakdownTimer = 0;
  }
}

/**
 * Calculate effective speed considering grade and load.
 */
export function calculateSpeed(train: Train, state: GameState): number {
  const baseSpeed = train.locomotive.maxSpeed;

  // Grade factor based on elevation change
  const gradeFactor = calculateGradeFactor(train, state);

  // Load factor: 1.0 empty to 0.7 full
  const loadFactor = calculateLoadFactor(train);

  return baseSpeed * gradeFactor * loadFactor;
}

function calculateGradeFactor(train: Train, state: GameState): number {
  if (!train.currentTrackId) return 1.0;

  const currentTrack = state.trackPieces.get(train.currentTrackId);
  if (!currentTrack) return 1.0;

  // Look at the next track piece for elevation comparison
  const nextIndex = train.pathIndex + 1;
  if (nextIndex >= train.pathTrackIds.length) return 1.0;

  const nextTrack = state.trackPieces.get(train.pathTrackIds[nextIndex]);
  if (!nextTrack) return 1.0;

  const elevDiff = nextTrack.elevation - currentTrack.elevation;

  if (elevDiff > 0) return 0.5;   // uphill
  if (elevDiff < 0) return 1.3;   // downhill
  return 1.0;                      // flat
}

function calculateLoadFactor(train: Train): number {
  let totalCapacity = 0;
  let totalLoaded = 0;

  for (const car of train.cars) {
    totalCapacity += car.capacity;
    for (const cargo of car.cargo) {
      totalLoaded += cargo.amount;
    }
  }

  if (totalCapacity === 0) return 1.0;

  const loadRatio = totalLoaded / totalCapacity;
  // 1.0 when empty, 0.7 when full
  return 1.0 - 0.3 * loadRatio;
}

/**
 * Get interpolated world position and heading for a train.
 */
export function getTrainPosition(
  train: Train,
  trackPieces: Map<string, TrackPiece>
): { x: number; y: number; heading: number } {
  if (!train.currentTrackId) {
    return { x: train.position.x, y: train.position.y, heading: train.heading };
  }

  const currentTrack = trackPieces.get(train.currentTrackId);
  if (!currentTrack) {
    return { x: train.position.x, y: train.position.y, heading: train.heading };
  }

  // Get next track position for interpolation
  const nextIndex = train.pathIndex + 1;
  let nextPos: GridPosition;

  if (nextIndex < train.pathTrackIds.length) {
    const nextTrack = trackPieces.get(train.pathTrackIds[nextIndex]);
    nextPos = nextTrack ? nextTrack.position : currentTrack.position;
  } else {
    nextPos = currentTrack.position;
  }

  const x = lerp(currentTrack.position.x, nextPos.x, train.progress);
  const y = lerp(currentTrack.position.y, nextPos.y, train.progress);
  const heading = Math.atan2(nextPos.y - currentTrack.position.y, nextPos.x - currentTrack.position.x);

  return { x, y, heading };
}

function recordPositionHistory(train: Train, track: TrackPiece): void {
  const pos = { x: track.position.x, y: track.position.y, heading: train.heading };
  train.positionHistory.push(pos);
  if (train.positionHistory.length > MAX_POSITION_HISTORY) {
    train.positionHistory.shift();
  }
}

function handleReachedPathEnd(train: Train, state: GameState): void {
  // We've traversed the entire path segment. Check if current position has a station.
  train.progress = 0;
  train.pathIndex = train.pathTrackIds.length - 1;

  const lastTrackId = train.pathTrackIds[train.pathIndex];
  const lastTrack = state.trackPieces.get(lastTrackId);
  if (!lastTrack) return;

  const station = findStationAtPosition(state.stations, lastTrack.position);
  if (station && isStationOnRoute(train, station.id)) {
    train.state = TrainState.LOADING;
    train.speed = 0;
  } else {
    // No station at end of path; recalculate
    calculatePathToNextStop(train, state);
  }
}

function findStationAtPosition(stations: Station[], pos: GridPosition): Station | undefined {
  return stations.find(s => s.position.x === pos.x && s.position.y === pos.y);
}

function isStationOnRoute(train: Train, stationId: string): boolean {
  if (!train.route) return false;
  return train.route.stops[train.currentRouteStopIndex]?.stationId === stationId;
}

function unloadCargo(
  train: Train,
  station: Station,
  cargoFilter: CargoType | 'all',
  state: GameState
): void {
  for (const car of train.cars) {
    const remaining: CargoLoad[] = [];
    for (const load of car.cargo) {
      const shouldUnload = cargoFilter === 'all' || load.type === cargoFilter;
      const atDestination = load.destination === null || load.destination === station.id;

      if (shouldUnload && atDestination) {
        // Create delivery record
        const delivery: CargoDelivery = {
          cargoType: load.type,
          amount: load.amount,
          originStationId: load.origin,
          destinationStationId: station.id,
          distance: train.totalDistance, // approximate
          revenue: 0, // calculated later in monthly processing
          trainId: train.id,
          month: state.time.month,
          year: state.time.year,
        };
        state.deliveries.push(delivery);

        train.totalCargo += load.amount;
        station.monthlyCargoHandled += load.amount;

        // Add to station cargo pool (for industries/cities to consume)
        const existing = station.cargo.get(load.type) ?? 0;
        station.cargo.set(load.type, existing + load.amount);
      } else {
        remaining.push(load);
      }
    }
    car.cargo = remaining;
  }
}

function loadCargo(
  train: Train,
  station: Station,
  cargoFilter: CargoType | 'all'
): void {
  for (const car of train.cars) {
    const currentLoad = car.cargo.reduce((sum, c) => sum + c.amount, 0);
    let availableCapacity = car.capacity - currentLoad;
    if (availableCapacity <= 0) continue;

    // Try to load matching cargo from station
    for (const [cargoType, amount] of station.cargo) {
      if (amount <= 0) continue;
      if (cargoFilter !== 'all' && cargoType !== cargoFilter) continue;

      const toLoad = Math.min(amount, availableCapacity);
      if (toLoad <= 0) continue;

      car.cargo.push({
        type: cargoType,
        amount: toLoad,
        origin: station.id,
        destination: null, // will be set by route logic
      });

      station.cargo.set(cargoType, amount - toLoad);
      availableCapacity -= toLoad;

      if (availableCapacity <= 0) break;
    }
  }
}

function checkWaitCondition(
  train: Train,
  condition: { type: string; value?: number },
  deltaGameDays: number
): boolean {
  switch (condition.type) {
    case 'none':
      return true;

    case 'any_load': {
      const hasAnyCargo = train.cars.some(car => car.cargo.length > 0);
      return hasAnyCargo;
    }

    case 'full_load': {
      const isFull = train.cars.every(car => {
        const loaded = car.cargo.reduce((sum, c) => sum + c.amount, 0);
        return loaded >= car.capacity;
      });
      return isFull;
    }

    case 'timed': {
      // Use breakdownTimer as a general-purpose wait timer
      // (reusing the field to avoid adding new state)
      if (train.breakdownTimer <= 0) {
        train.breakdownTimer = condition.value ?? 5;
      }
      train.breakdownTimer -= deltaGameDays;
      return train.breakdownTimer <= 0;
    }

    default:
      return true;
  }
}

/**
 * Stub: Calculate path from current position to the next route stop.
 * This will be wired to the Pathfinder once the track system is ready.
 */
function calculatePathToNextStop(train: Train, state: GameState): void {
  if (!train.route) return;

  const nextStop = train.route.stops[train.currentRouteStopIndex];
  if (!nextStop) return;

  const targetStation = state.stations.find(s => s.id === nextStop.stationId);
  if (!targetStation) return;

  // TODO: Use Pathfinder.findPath() to calculate actual path through track network.
  // For now, clear path so the train waits for a proper path to be set.
  train.pathTrackIds = [];
  train.pathIndex = 0;
}
