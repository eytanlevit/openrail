/** City population growth and tier management */

import { City, CitySize, CargoType } from '../types/economy';
import { SeededRandom } from '../../lib/random';
import { clamp } from '../../lib/math';

/** Population thresholds for city size tiers */
const SIZE_THRESHOLDS: Record<CitySize, number> = {
  [CitySize.VILLAGE]: 0,
  [CitySize.TOWN]: 1000,
  [CitySize.CITY]: 5000,
  [CitySize.METROPOLIS]: 20000,
};

/**
 * Update all cities: grow/shrink population, adjust tiers, expand tiles.
 * Called quarterly.
 */
export function updateCities(cities: City[], rng: SeededRandom): void {
  for (const city of cities) {
    const satisfaction = getCitySatisfaction(city);
    const satisfactionMult = clamp(satisfaction, 0.5, 2.0);
    const randomFactor = rng.nextFloat(0.8, 1.2);

    // Growth per quarter (3 months of base growth)
    const growth = Math.round(city.growthRate * 3 * satisfactionMult * randomFactor);
    city.population = Math.max(10, city.population + growth);

    // Update size tier
    updateCitySize(city);

    // Expand tiles as population grows
    expandCityTiles(city);
  }
}

/**
 * Calculate overall city satisfaction as the average of all cargo satisfaction scores.
 * Returns a value in the range [0, 1].
 */
export function getCitySatisfaction(city: City): number {
  if (city.satisfaction.size === 0) return 0.5; // neutral if no demand tracked

  let total = 0;
  let count = 0;

  for (const [, value] of city.satisfaction) {
    total += value;
    count++;
  }

  if (count === 0) return 0.5;
  return clamp(total / count, 0, 1);
}

/** Update city size tier based on population thresholds */
function updateCitySize(city: City): void {
  if (city.population >= SIZE_THRESHOLDS[CitySize.METROPOLIS]) {
    city.size = CitySize.METROPOLIS;
  } else if (city.population >= SIZE_THRESHOLDS[CitySize.CITY]) {
    city.size = CitySize.CITY;
  } else if (city.population >= SIZE_THRESHOLDS[CitySize.TOWN]) {
    city.size = CitySize.TOWN;
  } else {
    city.size = CitySize.VILLAGE;
  }
}

/**
 * Expand city tiles based on population.
 * Approximately 1 tile per 200 population, minimum of the center tile.
 */
function expandCityTiles(city: City): void {
  const targetTiles = Math.max(1, Math.floor(city.population / 200));

  // Only expand, never shrink (cities don't demolish buildings)
  if (city.tiles.length >= targetTiles) return;

  const tilesToAdd = targetTiles - city.tiles.length;

  // Add adjacent tiles expanding outward from existing city tiles
  for (let i = 0; i < tilesToAdd; i++) {
    const newTile = findAdjacentExpansionTile(city);
    if (newTile) {
      city.tiles.push(newTile);
    } else {
      break; // no more adjacent tiles available
    }
  }
}

/**
 * Find an adjacent grass tile to expand into.
 * Picks the tile closest to the city center that isn't already part of the city.
 */
function findAdjacentExpansionTile(city: City): { x: number; y: number } | null {
  const existing = new Set(city.tiles.map(t => `${t.x},${t.y}`));
  const candidates: { x: number; y: number; dist: number }[] = [];

  const cx = city.position.x;
  const cy = city.position.y;

  for (const tile of city.tiles) {
    // Check 4 cardinal neighbors
    const neighbors = [
      { x: tile.x + 1, y: tile.y },
      { x: tile.x - 1, y: tile.y },
      { x: tile.x, y: tile.y + 1 },
      { x: tile.x, y: tile.y - 1 },
    ];

    for (const n of neighbors) {
      const key = `${n.x},${n.y}`;
      if (existing.has(key)) continue;

      const dist = Math.abs(n.x - cx) + Math.abs(n.y - cy);
      candidates.push({ ...n, dist });
      existing.add(key); // prevent duplicates in candidates
    }
  }

  if (candidates.length === 0) return null;

  // Sort by distance to city center (closest first)
  candidates.sort((a, b) => a.dist - b.dist);
  return { x: candidates[0].x, y: candidates[0].y };
}
