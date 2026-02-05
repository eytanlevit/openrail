/** Industry production, city demand, and cargo transfer logic */

import { Industry, CargoType, City } from '../types/economy';
import { Station } from '../types/station';
import { Train, CargoLoad } from '../types/train';
import { getIndustryDefinition } from '../data/industries';
import { CITY_DEMAND_PER_1000_POP } from '../data/industries';
import { distance } from '../../lib/math';

/** Maximum stockpile per cargo type at an industry */
const STOCKPILE_CAP = 200;

/**
 * Update production for all industries.
 * Primary industries produce cargo each month.
 * Secondary industries convert inputs to outputs if inputs are available.
 */
export function updateProduction(industries: Industry[]): void {
  for (const industry of industries) {
    const def = getIndustryDefinition(industry.type);

    if (def.inputs.length === 0) {
      // Primary industry: produce unconditionally
      for (const output of def.outputs) {
        const produced = Math.round(output.amount * industry.productionRate);
        const current = industry.stockpile.get(output.cargo) ?? 0;
        industry.stockpile.set(output.cargo, Math.min(current + produced, STOCKPILE_CAP));
      }
    } else {
      // Secondary industry: check if all inputs are available
      const canProduce = def.inputs.every(input => {
        const available = industry.inputBuffer.get(input.cargo) ?? 0;
        return available >= input.amount;
      });

      if (canProduce) {
        // Consume inputs
        for (const input of def.inputs) {
          const available = industry.inputBuffer.get(input.cargo) ?? 0;
          industry.inputBuffer.set(input.cargo, available - input.amount);
        }

        // Produce outputs
        for (const output of def.outputs) {
          const produced = Math.round(output.amount * industry.productionRate);
          const current = industry.stockpile.get(output.cargo) ?? 0;
          industry.stockpile.set(output.cargo, Math.min(current + produced, STOCKPILE_CAP));
        }
      }
    }
  }
}

/**
 * Recalculate city demand based on current population.
 * Uses CITY_DEMAND_PER_1000_POP rates.
 */
export function updateDemand(cities: City[]): void {
  for (const city of cities) {
    const popFactor = city.population / 1000;

    for (const [cargoTypeStr, ratePerK] of Object.entries(CITY_DEMAND_PER_1000_POP)) {
      const cargoType = cargoTypeStr as CargoType;
      const demand = Math.round(popFactor * ratePerK);
      city.demand.set(cargoType, demand);
    }
  }
}

/**
 * Transfer cargo from industry stockpiles to their nearest station.
 * Only transfers if the industry has a nearestStationId set.
 */
export function transferCargoToStation(industries: Industry[], stations: Station[]): void {
  for (const industry of industries) {
    if (!industry.nearestStationId) continue;

    const station = stations.find(s => s.id === industry.nearestStationId);
    if (!station) continue;

    const maxCargo = getStationMaxCargo(station);

    for (const [cargoType, amount] of industry.stockpile) {
      if (amount <= 0) continue;

      const stationCurrent = station.cargo.get(cargoType) ?? 0;
      const stationTotal = getTotalStationCargo(station);

      // Don't exceed station capacity
      const room = maxCargo - stationTotal;
      if (room <= 0) break;

      const toTransfer = Math.min(amount, room);
      station.cargo.set(cargoType, stationCurrent + toTransfer);
      industry.stockpile.set(cargoType, amount - toTransfer);
    }
  }
}

/**
 * Collect cargo from a station that matches the train's route orders.
 * Returns the cargo loads picked up.
 */
export function collectCargoFromStation(train: Train, station: Station): CargoLoad[] {
  const collected: CargoLoad[] = [];

  if (!train.route) return collected;

  const currentStop = train.route.stops[train.currentRouteStopIndex];
  if (!currentStop) return collected;

  // Find load actions
  const loadActions = currentStop.actions.filter(a => a.type === 'load');
  if (loadActions.length === 0) return collected;

  for (const car of train.cars) {
    const currentLoad = car.cargo.reduce((sum, c) => sum + c.amount, 0);
    let availableCapacity = car.capacity - currentLoad;
    if (availableCapacity <= 0) continue;

    for (const action of loadActions) {
      for (const [cargoType, stationAmount] of station.cargo) {
        if (stationAmount <= 0) continue;
        if (action.cargoType !== 'all' && action.cargoType !== cargoType) continue;

        const toLoad = Math.min(stationAmount, availableCapacity);
        if (toLoad <= 0) continue;

        const load: CargoLoad = {
          type: cargoType,
          amount: toLoad,
          origin: station.id,
          destination: null,
        };

        car.cargo.push(load);
        collected.push(load);

        station.cargo.set(cargoType, stationAmount - toLoad);
        availableCapacity -= toLoad;

        if (availableCapacity <= 0) break;
      }
      if (availableCapacity <= 0) break;
    }
  }

  return collected;
}

/** Get total cargo currently at a station across all types */
function getTotalStationCargo(station: Station): number {
  let total = 0;
  for (const [, amount] of station.cargo) {
    total += amount;
  }
  return total;
}

/** Get max cargo capacity for a station based on its type */
function getStationMaxCargo(station: Station): number {
  // Import would be circular; inline the lookup from STATION_CONFIG
  // Station type -> maxCargo is: depot=200, station=500, terminal=1500
  switch (station.type) {
    case 'depot': return 200;
    case 'station': return 500;
    case 'terminal': return 1500;
    default: return 200;
  }
}
