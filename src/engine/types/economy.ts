/** Economy, cargo, industry, and city types */

import { GridPosition } from './grid';

export enum CargoType {
  PASSENGERS = 'passengers',
  MAIL = 'mail',
  COAL = 'coal',
  IRON = 'iron',
  LUMBER = 'lumber',
  GRAIN = 'grain',
  LIVESTOCK = 'livestock',
  GOODS = 'goods',
  STEEL = 'steel',
  BEER = 'beer',
  FOOD = 'food',
  OIL = 'oil',
}

export enum IndustryType {
  // Primary (produce from terrain)
  COAL_MINE = 'coal_mine',
  IRON_MINE = 'iron_mine',
  LUMBER_MILL = 'lumber_mill',
  FARM = 'farm',
  RANCH = 'ranch',
  OIL_WELL = 'oil_well',
  QUARRY = 'quarry',
  // Secondary (process primary goods)
  STEEL_MILL = 'steel_mill',
  FACTORY = 'factory',
  BREWERY = 'brewery',
  FOOD_PROCESSING = 'food_processing',
  REFINERY = 'refinery',
  TEXTILE_MILL = 'textile_mill',
  PAPER_MILL = 'paper_mill',
}

export interface IndustryDefinition {
  type: IndustryType;
  name: string;
  inputs: Array<{ cargo: CargoType; amount: number }>; // consumed per month
  outputs: Array<{ cargo: CargoType; amount: number }>; // produced per month (if inputs met)
  preferredTerrain: string[]; // terrain types where this can be placed
  cost: number; // build cost (for future player building)
}

export interface Industry {
  id: string;
  type: IndustryType;
  position: GridPosition;
  name: string;
  stockpile: Map<CargoType, number>; // cargo waiting for pickup
  inputBuffer: Map<CargoType, number>; // raw materials received
  productionRate: number; // multiplier (1.0 = normal)
  nearestStationId: string | null;
}

export enum CitySize {
  VILLAGE = 'village',
  TOWN = 'town',
  CITY = 'city',
  METROPOLIS = 'metropolis',
}

export interface City {
  id: string;
  name: string;
  position: GridPosition;
  population: number;
  size: CitySize;
  growthRate: number; // base growth per month
  demand: Map<CargoType, number>; // cargo demanded per month
  satisfaction: Map<CargoType, number>; // 0-1, how well demand is met
  tiles: GridPosition[]; // all tiles this city occupies (grows with population)
  nearestStationId: string | null;
}

export enum EconomicCycle {
  BOOM = 'boom',
  GROWTH = 'growth',
  STABLE = 'stable',
  RECESSION = 'recession',
  DEPRESSION = 'depression',
}

/** Multipliers for each economic cycle */
export const CYCLE_MULTIPLIERS: Record<EconomicCycle, number> = {
  [EconomicCycle.BOOM]: 1.5,
  [EconomicCycle.GROWTH]: 1.2,
  [EconomicCycle.STABLE]: 1.0,
  [EconomicCycle.RECESSION]: 0.7,
  [EconomicCycle.DEPRESSION]: 0.4,
};

/** Transition probabilities (Markov chain) */
export const CYCLE_TRANSITIONS: Record<EconomicCycle, Partial<Record<EconomicCycle, number>>> = {
  [EconomicCycle.BOOM]: { [EconomicCycle.BOOM]: 0.3, [EconomicCycle.GROWTH]: 0.5, [EconomicCycle.STABLE]: 0.2 },
  [EconomicCycle.GROWTH]: { [EconomicCycle.BOOM]: 0.2, [EconomicCycle.GROWTH]: 0.3, [EconomicCycle.STABLE]: 0.4, [EconomicCycle.RECESSION]: 0.1 },
  [EconomicCycle.STABLE]: { [EconomicCycle.GROWTH]: 0.2, [EconomicCycle.STABLE]: 0.4, [EconomicCycle.RECESSION]: 0.3, [EconomicCycle.DEPRESSION]: 0.1 },
  [EconomicCycle.RECESSION]: { [EconomicCycle.STABLE]: 0.2, [EconomicCycle.RECESSION]: 0.3, [EconomicCycle.DEPRESSION]: 0.3, [EconomicCycle.GROWTH]: 0.2 },
  [EconomicCycle.DEPRESSION]: { [EconomicCycle.DEPRESSION]: 0.3, [EconomicCycle.RECESSION]: 0.4, [EconomicCycle.STABLE]: 0.3 },
};

export interface EconomicState {
  cycle: EconomicCycle;
  cycleMonth: number; // months in current cycle
  baseCargoPayments: Record<CargoType, number>; // base payment per unit per tile distance
}

/** Base payment per unit of cargo per tile of distance */
export const BASE_CARGO_PAYMENTS: Record<CargoType, number> = {
  [CargoType.PASSENGERS]: 8,
  [CargoType.MAIL]: 10,
  [CargoType.COAL]: 3,
  [CargoType.IRON]: 4,
  [CargoType.LUMBER]: 3,
  [CargoType.GRAIN]: 3,
  [CargoType.LIVESTOCK]: 5,
  [CargoType.GOODS]: 7,
  [CargoType.STEEL]: 6,
  [CargoType.BEER]: 6,
  [CargoType.FOOD]: 5,
  [CargoType.OIL]: 5,
};

export interface CargoDelivery {
  cargoType: CargoType;
  amount: number;
  originStationId: string;
  destinationStationId: string;
  distance: number; // tiles traveled
  revenue: number;
  trainId: string;
  month: number;
  year: number;
}
