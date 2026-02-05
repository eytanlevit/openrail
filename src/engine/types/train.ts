/** Train, locomotive, and route types */

import { GridPosition } from './grid';
import { CargoType } from './economy';

export enum TrainState {
  RUNNING = 'running',
  LOADING = 'loading',
  WAITING_SIGNAL = 'waiting_signal',
  BROKEN_DOWN = 'broken_down',
  IN_DEPOT = 'in_depot',
}

export interface Locomotive {
  id: string;
  name: string;
  year: number; // year available
  maxSpeed: number; // tiles per game-minute
  power: number; // affects hill climbing and max cars
  cost: number; // purchase price
  maintenanceCost: number; // per month
  fuelType: 'wood' | 'coal' | 'diesel' | 'electric';
  reliability: number; // 0-1, chance of not breaking down per month
  sprite: string; // key for rendering
}

export enum CarType {
  PASSENGER = 'passenger',
  MAIL = 'mail',
  FREIGHT = 'freight',
  COAL_CAR = 'coal_car',
  TANKER = 'tanker',
  LIVESTOCK = 'livestock',
  REFRIGERATED = 'refrigerated',
  FLATBED = 'flatbed',
}

export interface TrainCar {
  id: string;
  type: CarType;
  capacity: number;
  cargo: CargoLoad[];
  weight: number; // base weight when empty
  cost: number;
}

export interface CargoLoad {
  type: CargoType;
  amount: number;
  origin: string; // station ID where picked up
  destination: string | null; // station ID for delivery, null if no specific dest
}

export interface RouteStop {
  stationId: string;
  actions: RouteAction[];
  waitCondition: WaitCondition;
}

export interface RouteAction {
  type: 'load' | 'unload';
  cargoType: CargoType | 'all';
}

export interface WaitCondition {
  type: 'full_load' | 'any_load' | 'timed' | 'none';
  value?: number; // seconds for timed wait
}

export interface Route {
  id: string;
  name: string;
  stops: RouteStop[];
  color: string; // display color for route line
}

export interface Train {
  id: string;
  name: string;
  ownerId: string; // company ID
  locomotive: Locomotive;
  cars: TrainCar[];
  route: Route | null;
  currentRouteStopIndex: number;
  state: TrainState;
  // Position on track
  position: GridPosition;
  currentTrackId: string | null;
  progress: number; // 0-1 progress through current track piece
  heading: number; // angle in radians for rendering
  speed: number; // current speed (tiles per game-minute)
  // Path
  pathTrackIds: string[]; // ordered track IDs to follow
  pathIndex: number; // current index in path
  // History for carriage following
  positionHistory: Array<{ x: number; y: number; heading: number }>;
  // Stats
  totalRevenue: number;
  totalDistance: number;
  totalCargo: number;
  breakdownTimer: number; // months until potential breakdown
}

/** A simplified position for screen rendering */
export interface TrainRenderData {
  train: Train;
  screenX: number;
  screenY: number;
  heading: number;
  cars: Array<{ screenX: number; screenY: number; heading: number; type: CarType }>;
}
