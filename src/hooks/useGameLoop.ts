'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useGameContext } from '@/context/GameContext';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Game speed: days per real second */
const SPEED_DAYS_PER_SECOND: Record<number, number> = {
  0: 0,
  1: 1,
  2: 3,
  4: 8,
  8: 20,
};

export function useGameLoop() {
  const {
    gameStateRef, setMoney, setDateString, gameSpeed, isPaused,
    setTrainCount, addNotification, isGameInitialized,
    tracksDirty, buildingsDirty,
  } = useGameContext();

  const lastTimeRef = useRef(0);
  const accumulatorRef = useRef(0);

  const tick = useCallback((timestamp: number) => {
    const state = gameStateRef.current;
    if (!state || isPaused) {
      lastTimeRef.current = timestamp;
      return;
    }

    const deltaMs = timestamp - (lastTimeRef.current || timestamp);
    lastTimeRef.current = timestamp;

    if (deltaMs > 200) return; // skip large deltas (tab was hidden)

    const daysPerSecond = SPEED_DAYS_PER_SECOND[gameSpeed] || 1;
    const dayDelta = (deltaMs / 1000) * daysPerSecond;

    state.time.day += dayDelta;
    state.time.totalDays += dayDelta;

    // Month advance
    while (state.time.day >= 30) {
      state.time.day -= 30;
      state.time.month++;

      // Monthly processing
      processMonthly(state);

      // Year advance
      if (state.time.month > 12) {
        state.time.month = 1;
        state.time.year++;
      }

      // Update React state
      setDateString(`${MONTH_NAMES[state.time.month - 1]} ${state.time.year}`);
      const company = state.companies.find(c => c.id === state.playerCompanyId);
      if (company) {
        setMoney(company.cash);
      }
    }

    // Update train positions (every frame)
    updateTrainPositions(state, dayDelta);

  }, [gameStateRef, isPaused, gameSpeed, setMoney, setDateString, addNotification]);

  // Main loop
  useEffect(() => {
    if (!isGameInitialized) return;

    let animFrameId: number;

    const loop = (timestamp: number) => {
      tick(timestamp);
      animFrameId = requestAnimationFrame(loop);
    };

    animFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animFrameId);
  }, [isGameInitialized, tick]);
}

function processMonthly(state: any) {
  // Transfer cargo from industries to stations
  for (const industry of state.industries) {
    if (!industry.nearestStationId) continue;
    const station = state.stations.find((s: any) => s.id === industry.nearestStationId);
    if (!station) continue;

    // Primary industries produce cargo
    const def = getIndustryDef(industry.type);
    if (def) {
      for (const output of def.outputs) {
        const current = industry.stockpile.get(output.cargo) || 0;
        industry.stockpile.set(output.cargo, Math.min(current + output.amount, 200));

        // Transfer to station
        const stationCargo = station.cargo.get(output.cargo) || 0;
        const transfer = Math.min(industry.stockpile.get(output.cargo) || 0, 50);
        if (transfer > 0) {
          station.cargo.set(output.cargo, stationCargo + transfer);
          industry.stockpile.set(output.cargo, (industry.stockpile.get(output.cargo) || 0) - transfer);
        }
      }
    }
  }

  // City demand -> passengers/mail at station
  for (const city of state.cities) {
    if (!city.nearestStationId) continue;
    const station = state.stations.find((s: any) => s.id === city.nearestStationId);
    if (!station) continue;

    const passengerDemand = Math.floor(city.population / 100);
    const mailDemand = Math.floor(city.population / 200);
    const currentPass = station.cargo.get('passengers') || 0;
    const currentMail = station.cargo.get('mail') || 0;
    station.cargo.set('passengers', Math.min(currentPass + passengerDemand, 500));
    station.cargo.set('mail', Math.min(currentMail + mailDemand, 200));
  }

  // Process expenses
  for (const company of state.companies) {
    const trainMaint = company.trainIds.length * 500;
    const trackMaint = company.trackCount * 50;
    const stationUpkeep = company.stationIds.length * 400;
    const bondInterest = Math.round(company.bonds * company.bondInterestRate / 12);
    const totalExpenses = trainMaint + trackMaint + stationUpkeep + bondInterest;
    company.cash -= totalExpenses;
    company.monthlyExpenses = totalExpenses;
    company.expenses += totalExpenses;
  }

  // City growth
  for (const city of state.cities) {
    const hasStation = city.nearestStationId !== null;
    const growthMult = hasStation ? 1.5 : 0.5;
    const growth = Math.floor(city.population * 0.01 * growthMult);
    city.population += growth;

    // Update size tier
    if (city.population >= 20000) city.size = 'metropolis';
    else if (city.population >= 5000) city.size = 'city';
    else if (city.population >= 1000) city.size = 'town';
    else city.size = 'village';
  }
}

function updateTrainPositions(state: any, dayDelta: number) {
  for (const train of state.trains) {
    if (train.state !== 'running') continue;
    if (!train.route || train.route.stops.length < 2) continue;

    // Advance position along path
    const speed = train.locomotive.maxSpeed * 0.01; // tiles per day-fraction
    train.progress += speed * dayDelta;

    if (train.progress >= 1.0) {
      train.progress = 0;

      // Move toward next route stop
      const currentStop = train.route.stops[train.currentRouteStopIndex];
      const station = state.stations.find((s: any) => s.id === currentStop.stationId);

      if (station) {
        // Calculate direction to station
        const dx = station.position.x - train.position.x;
        const dy = station.position.y - train.position.y;

        if (Math.abs(dx) + Math.abs(dy) <= 1) {
          // Arrived at station
          train.state = 'loading';
          train.position = { ...station.position };

          // Unload cargo and earn revenue
          let totalRevenue = 0;
          for (const car of train.cars) {
            for (const cargo of car.cargo) {
              const dist = Math.abs(train.position.x - (cargo.origin ? 0 : train.position.x)) + 10; // min 10 tile distance for revenue
              const basePay = getBasePayment(cargo.type);
              const revenue = Math.round(basePay * cargo.amount * Math.sqrt(dist));
              totalRevenue += revenue;
            }
            car.cargo = [];
          }

          if (totalRevenue > 0) {
            const company = state.companies.find((c: any) => c.id === train.ownerId);
            if (company) {
              company.cash += totalRevenue;
              company.revenue += totalRevenue;
              company.monthlyRevenue += totalRevenue;
              train.totalRevenue += totalRevenue;
            }
            state.deliveries.push({
              cargoType: 'mixed',
              amount: 1,
              originStationId: '',
              destinationStationId: currentStop.stationId,
              distance: 10,
              revenue: totalRevenue,
              trainId: train.id,
              month: state.time.month,
              year: state.time.year,
            });
          }

          // Load cargo from station
          for (const car of train.cars) {
            station.cargo.forEach((amount: number, cargoType: string) => {
              if (amount > 0 && car.cargo.length === 0) {
                const loadAmount = Math.min(amount, car.capacity);
                car.cargo.push({
                  type: cargoType,
                  amount: loadAmount,
                  origin: station.id,
                  destination: null,
                });
                station.cargo.set(cargoType, amount - loadAmount);
              }
            });
          }

          // Move to next stop
          train.currentRouteStopIndex = (train.currentRouteStopIndex + 1) % train.route.stops.length;

          // Brief loading, then resume
          setTimeout(() => {
            if (train.state === 'loading') {
              train.state = 'running';
            }
          }, 500);

        } else {
          // Move one step toward station
          if (Math.abs(dx) >= Math.abs(dy)) {
            train.position.x += dx > 0 ? 1 : -1;
          } else {
            train.position.y += dy > 0 ? 1 : -1;
          }
          train.heading = Math.atan2(dy, dx);
        }
      }
    }

    // Save position history for car following
    train.positionHistory.push({
      x: train.position.x,
      y: train.position.y,
      heading: train.heading,
    });
    if (train.positionHistory.length > 20) {
      train.positionHistory.shift();
    }
  }
}

function getIndustryDef(type: string): any {
  const defs: Record<string, any> = {
    coal_mine: { outputs: [{ cargo: 'coal', amount: 30 }] },
    iron_mine: { outputs: [{ cargo: 'iron', amount: 20 }] },
    lumber_mill: { outputs: [{ cargo: 'lumber', amount: 25 }] },
    farm: { outputs: [{ cargo: 'grain', amount: 35 }] },
    ranch: { outputs: [{ cargo: 'livestock', amount: 15 }] },
    oil_well: { outputs: [{ cargo: 'oil', amount: 20 }] },
    quarry: { outputs: [{ cargo: 'iron', amount: 15 }] },
    steel_mill: { outputs: [{ cargo: 'steel', amount: 20 }] },
    factory: { outputs: [{ cargo: 'goods', amount: 25 }] },
    brewery: { outputs: [{ cargo: 'beer', amount: 20 }] },
    food_processing: { outputs: [{ cargo: 'food', amount: 25 }] },
    refinery: { outputs: [{ cargo: 'goods', amount: 15 }] },
    textile_mill: { outputs: [{ cargo: 'goods', amount: 15 }] },
    paper_mill: { outputs: [{ cargo: 'goods', amount: 10 }] },
  };
  return defs[type] || null;
}

function getBasePayment(cargoType: string): number {
  const payments: Record<string, number> = {
    passengers: 8, mail: 10, coal: 3, iron: 4, lumber: 3,
    grain: 3, livestock: 5, goods: 7, steel: 6, beer: 6,
    food: 5, oil: 5,
  };
  return payments[cargoType] || 3;
}
