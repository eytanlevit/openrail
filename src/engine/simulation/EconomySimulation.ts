/** Revenue calculation, monthly finances, and economic cycle management */

import {
  CargoDelivery,
  EconomicState,
  EconomicCycle,
  CYCLE_MULTIPLIERS,
  CYCLE_TRANSITIONS,
} from '../types/economy';
import { Company } from '../types/company';
import { STATION_CONFIG } from '../types/station';
import { SeededRandom } from '../../lib/random';
import type { GameState } from './GameLoop';

/** Track maintenance cost per track piece per month */
const TRACK_MAINTENANCE_PER_PIECE = 50;

/**
 * Calculate revenue for a cargo delivery.
 * revenue = basePayment * amount * distance * speedBonus * cycleMult
 */
export function calculateRevenue(delivery: CargoDelivery, economy: EconomicState): number {
  const basePayment = economy.baseCargoPayments[delivery.cargoType] ?? 1;
  const cycleMult = CYCLE_MULTIPLIERS[economy.cycle];

  // Speed bonus: faster deliveries pay more (simplified - based on distance)
  // 1.0 base, would be enhanced by train speed tiers in the future
  const speedBonus = 1.0;

  return Math.round(basePayment * delivery.amount * delivery.distance * speedBonus * cycleMult);
}

/**
 * Process monthly finances for a company.
 * Calculates expenses, applies revenue from deliveries, updates cash.
 */
export function processMonthlyFinances(company: Company, state: GameState): void {
  // Calculate expenses
  const trainMaintenance = calculateTrainMaintenance(company, state);
  const trackMaintenance = company.trackCount * TRACK_MAINTENANCE_PER_PIECE;
  const stationUpkeep = calculateStationUpkeep(company, state);
  const bondInterest = Math.round((company.bonds * company.bondInterestRate) / 12);

  const totalExpenses = trainMaintenance + trackMaintenance + stationUpkeep + bondInterest;

  // Calculate revenue from this month's deliveries
  const monthlyDeliveries = state.deliveries.filter(
    d => d.month === state.time.month && d.year === state.time.year
  );

  let monthlyRevenue = 0;
  for (const delivery of monthlyDeliveries) {
    // Only count deliveries by this company's trains
    const train = state.trains.find(t => t.id === delivery.trainId);
    if (train && train.ownerId === company.id) {
      monthlyRevenue += delivery.revenue;
    }
  }

  // Update company financials
  company.monthlyRevenue = monthlyRevenue;
  company.monthlyExpenses = totalExpenses;
  company.cash += monthlyRevenue - totalExpenses;
  company.revenue += monthlyRevenue;
  company.expenses += totalExpenses;

  // Recalculate net worth (simplified: cash + estimated asset value - bonds)
  const assetValue = estimateAssetValue(company, state);
  company.netWorth = company.cash + assetValue - company.bonds;
}

function calculateTrainMaintenance(company: Company, state: GameState): number {
  let total = 0;
  for (const train of state.trains) {
    if (train.ownerId === company.id) {
      total += train.locomotive.maintenanceCost;
    }
  }
  return total;
}

function calculateStationUpkeep(company: Company, state: GameState): number {
  let total = 0;
  for (const station of state.stations) {
    if (station.ownerId === company.id) {
      total += STATION_CONFIG[station.type].maintenance;
    }
  }
  return total;
}

function estimateAssetValue(company: Company, state: GameState): number {
  let value = 0;

  // Trains: use locomotive cost as proxy
  for (const train of state.trains) {
    if (train.ownerId === company.id) {
      value += train.locomotive.cost;
      for (const car of train.cars) {
        value += car.cost;
      }
    }
  }

  // Stations
  for (const station of state.stations) {
    if (station.ownerId === company.id) {
      value += STATION_CONFIG[station.type].cost;
    }
  }

  // Track: rough estimate
  value += company.trackCount * 100;

  return value;
}

/**
 * Advance the economic cycle using Markov chain transitions.
 */
export function advanceEconomicCycle(state: GameState, rng: SeededRandom): void {
  const current = state.economy.cycle;
  const transitions = CYCLE_TRANSITIONS[current];

  // Build arrays for weighted random selection
  const cycles: EconomicCycle[] = [];
  const weights: number[] = [];

  for (const [cycle, weight] of Object.entries(transitions)) {
    cycles.push(cycle as EconomicCycle);
    weights.push(weight as number);
  }

  const nextCycle = rng.weightedPick(cycles, weights);

  if (nextCycle !== current) {
    state.economy.cycleMonth = 0;
  } else {
    state.economy.cycleMonth += 12;
  }

  state.economy.cycle = nextCycle;
}
