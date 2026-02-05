/** Master simulation dispatcher - game loop and state management */

import { MapData } from '../types/grid';
import { TrackPiece } from '../types/track';
import { Train } from '../types/train';
import { Station } from '../types/station';
import { Industry, City, EconomicState, EconomicCycle, CargoDelivery, BASE_CARGO_PAYMENTS } from '../types/economy';
import { Company } from '../types/company';
import { SeededRandom } from '../../lib/random';
import { updateTrains } from './TrainSimulation';
import { calculateRevenue, processMonthlyFinances, advanceEconomicCycle } from './EconomySimulation';
import { updateProduction, updateDemand, transferCargoToStation } from './SupplyDemand';
import { updateCities } from './CityGrowth';

export interface Notification {
  id: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'revenue';
  timestamp: { month: number; year: number; day: number };
  dismissed: boolean;
}

export interface GameTime {
  month: number;   // 1-12
  year: number;    // starts 1830
  day: number;     // 1-30
  speed: number;   // 0=paused, 1=1x, 2=2x, 4=4x, 8=8x
  paused: boolean;
}

export interface GameState {
  map: MapData;
  trains: Train[];
  stations: Station[];
  industries: Industry[];
  cities: City[];
  companies: Company[];
  playerCompanyId: string;
  economy: EconomicState;
  time: GameTime;
  trackPieces: Map<string, TrackPiece>;
  notifications: Notification[];
  deliveries: CargoDelivery[];
  rng: SeededRandom;
}

/** Accumulated fractional day progress between ticks */
let dayAccumulator = 0;

/** Tracks which monthly/quarterly/yearly events have fired for the current period */
let lastProcessedMonth = -1;
let lastProcessedQuarter = -1;
let lastProcessedYear = -1;

/** Reset loop state (e.g. when loading a save) */
export function resetLoopState(): void {
  dayAccumulator = 0;
  lastProcessedMonth = -1;
  lastProcessedQuarter = -1;
  lastProcessedYear = -1;
}

/**
 * Main simulation tick. Called every frame by the game engine.
 * @param state - The full game state (mutated in place)
 * @param deltaTime - Real elapsed time in seconds since last tick
 * @returns The same state reference (mutated)
 */
export function tick(state: GameState, deltaTime: number): GameState {
  if (state.time.paused || state.time.speed === 0) {
    return state;
  }

  // 1 game-day per real second at 1x speed
  const gameDaysElapsed = deltaTime * state.time.speed;

  // Always update trains every tick
  updateTrains(state, gameDaysElapsed);

  // Advance game calendar
  dayAccumulator += gameDaysElapsed;

  while (dayAccumulator >= 1) {
    dayAccumulator -= 1;
    advanceDay(state);
  }

  return state;
}

/** Advance the calendar by one day and trigger periodic events */
function advanceDay(state: GameState): void {
  state.time.day++;

  if (state.time.day > 30) {
    state.time.day = 1;
    state.time.month++;

    if (state.time.month > 12) {
      state.time.month = 1;
      state.time.year++;
    }

    // Monthly events
    onMonthAdvance(state);
  }
}

function onMonthAdvance(state: GameState): void {
  const monthKey = state.time.year * 12 + state.time.month;
  if (monthKey === lastProcessedMonth) return;
  lastProcessedMonth = monthKey;

  // Production and demand
  updateProduction(state.industries);
  updateDemand(state.cities);
  transferCargoToStation(state.industries, state.stations);

  // Process deliveries and calculate revenue
  for (const delivery of state.deliveries) {
    if (delivery.revenue === 0) {
      delivery.revenue = calculateRevenue(delivery, state.economy);
    }
  }

  // Financial processing for all companies
  for (const company of state.companies) {
    processMonthlyFinances(company, state);
  }

  // Quarterly: city growth (every 3 months)
  const quarter = Math.ceil(state.time.month / 3);
  const quarterKey = state.time.year * 4 + quarter;
  if (quarterKey !== lastProcessedQuarter) {
    lastProcessedQuarter = quarterKey;
    onQuarterAdvance(state);
  }

  // Yearly: economic cycle (month 1)
  if (state.time.year !== lastProcessedYear && state.time.month === 1) {
    lastProcessedYear = state.time.year;
    onYearAdvance(state);
  }
}

function onQuarterAdvance(state: GameState): void {
  // Build satisfaction data from city satisfaction maps
  updateCities(state.cities, state.rng);
}

function onYearAdvance(state: GameState): void {
  advanceEconomicCycle(state, state.rng);

  state.notifications.push({
    id: `econ-${state.time.year}`,
    message: `Economic outlook for ${state.time.year}: ${formatCycleName(state.economy.cycle)}`,
    type: state.economy.cycle === EconomicCycle.BOOM || state.economy.cycle === EconomicCycle.GROWTH
      ? 'success' : state.economy.cycle === EconomicCycle.RECESSION || state.economy.cycle === EconomicCycle.DEPRESSION
      ? 'warning' : 'info',
    timestamp: { month: state.time.month, year: state.time.year, day: state.time.day },
    dismissed: false,
  });
}

function formatCycleName(cycle: EconomicCycle): string {
  switch (cycle) {
    case EconomicCycle.BOOM: return 'Boom';
    case EconomicCycle.GROWTH: return 'Growth';
    case EconomicCycle.STABLE: return 'Stable';
    case EconomicCycle.RECESSION: return 'Recession';
    case EconomicCycle.DEPRESSION: return 'Depression';
  }
}

/** Create a default initial GameState */
export function createInitialGameState(map: MapData, seed: number): GameState {
  return {
    map,
    trains: [],
    stations: [],
    industries: [],
    cities: [],
    companies: [],
    playerCompanyId: '',
    economy: {
      cycle: EconomicCycle.GROWTH,
      cycleMonth: 0,
      baseCargoPayments: { ...BASE_CARGO_PAYMENTS },
    },
    time: {
      month: 1,
      year: 1830,
      day: 1,
      speed: 1,
      paused: false,
    },
    trackPieces: new Map(),
    notifications: [],
    deliveries: [],
    rng: new SeededRandom(seed),
  };
}
