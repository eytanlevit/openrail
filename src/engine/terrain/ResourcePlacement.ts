/** Resource and city placement on generated terrain maps */

import { TerrainType, MapData, GridPosition } from '../types/grid';
import {
  Industry, IndustryType, City, CitySize, CargoType,
} from '../types/economy';
import { INDUSTRY_DEFINITIONS, getPrimaryIndustries, getSecondaryIndustries } from '../data/industries';
import { CITY_NAMES } from '../data/scenarios';
import { CITY_DEMAND_PER_1000_POP } from '../data/industries';
import { SeededRandom } from '../../lib/random';
import { distance } from '../../lib/math';

// ─── Constants ───────────────────────────────────────────────────────────────

const MIN_CITY_DISTANCE = 20; // Minimum tiles between city centers
const INDUSTRY_CITY_MAX_DIST = 10; // Industries within 10 tiles of a city
const INDUSTRY_CITY_MIN_DIST = 3; // Not directly on top of cities
const MIN_CITIES = 6;
const MAX_CITIES = 8;
const PRIMARY_INDUSTRY_MIN = 2;
const PRIMARY_INDUSTRY_MAX = 3;
const SECONDARY_INDUSTRY_MIN = 1;
const SECONDARY_INDUSTRY_MAX = 2;

// Terrain types where cities can be placed (flat, buildable)
const CITY_TERRAIN: Set<TerrainType> = new Set([
  TerrainType.GRASS,
  TerrainType.SAND,
]);

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Check if a position is valid (within map bounds) */
function inBounds(pos: GridPosition, map: MapData): boolean {
  return pos.x >= 0 && pos.x < map.width && pos.y >= 0 && pos.y < map.height;
}

/** Check if a tile is suitable for city placement */
function isCityTerrain(map: MapData, x: number, y: number): boolean {
  if (x < 0 || x >= map.width || y < 0 || y >= map.height) return false;
  return CITY_TERRAIN.has(map.tiles[y][x].terrain);
}

/** Check that a 3x3 area around position is all suitable for a city */
function isCitySuitable(map: MapData, pos: GridPosition): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!isCityTerrain(map, pos.x + dx, pos.y + dy)) {
        return false;
      }
    }
  }
  return true;
}

/** Check if position is far enough from all existing cities */
function isFarFromCities(pos: GridPosition, cities: GridPosition[], minDist: number): boolean {
  for (const city of cities) {
    if (distance(pos, city) < minDist) return false;
  }
  return true;
}

/** Check if a tile terrain matches an industry's preferred terrain */
function matchesTerrain(map: MapData, pos: GridPosition, preferredTerrain: string[]): boolean {
  if (!inBounds(pos, map)) return false;
  const terrain = map.tiles[pos.y][pos.x].terrain;
  return preferredTerrain.includes(terrain);
}

/** Find candidate positions for an industry near a set of cities */
function findIndustryPositions(
  map: MapData,
  cities: GridPosition[],
  preferredTerrain: string[],
  occupiedPositions: Set<string>,
  rng: SeededRandom,
): GridPosition | null {
  // Collect candidates near cities on preferred terrain
  const candidates: GridPosition[] = [];

  for (const city of cities) {
    for (let dy = -INDUSTRY_CITY_MAX_DIST; dy <= INDUSTRY_CITY_MAX_DIST; dy++) {
      for (let dx = -INDUSTRY_CITY_MAX_DIST; dx <= INDUSTRY_CITY_MAX_DIST; dx++) {
        const pos: GridPosition = { x: city.x + dx, y: city.y + dy };
        const dist = distance(pos, city);

        if (dist < INDUSTRY_CITY_MIN_DIST || dist > INDUSTRY_CITY_MAX_DIST) continue;
        if (!matchesTerrain(map, pos, preferredTerrain)) continue;

        const key = `${pos.x},${pos.y}`;
        if (occupiedPositions.has(key)) continue;

        candidates.push(pos);
      }
    }
  }

  if (candidates.length === 0) return null;
  return rng.pick(candidates);
}

/**
 * Find candidate positions anywhere on the map for an industry
 * (fallback when no positions near cities are available).
 */
function findIndustryPositionAnywhere(
  map: MapData,
  preferredTerrain: string[],
  occupiedPositions: Set<string>,
  rng: SeededRandom,
): GridPosition | null {
  const candidates: GridPosition[] = [];
  // Sample rather than exhaustively checking all tiles
  const step = 3;
  for (let y = 5; y < map.height - 5; y += step) {
    for (let x = 5; x < map.width - 5; x += step) {
      const pos: GridPosition = { x, y };
      if (!matchesTerrain(map, pos, preferredTerrain)) continue;
      const key = `${x},${y}`;
      if (occupiedPositions.has(key)) continue;
      candidates.push(pos);
    }
  }
  if (candidates.length === 0) return null;
  return rng.pick(candidates);
}

// ─── City Demand Calculation ─────────────────────────────────────────────────

/** Build a demand map for a city based on its population */
function buildCityDemand(population: number): Map<CargoType, number> {
  const demand = new Map<CargoType, number>();
  const popThousands = population / 1000;

  for (const [cargoStr, perThousand] of Object.entries(CITY_DEMAND_PER_1000_POP)) {
    const cargo = cargoStr as CargoType;
    demand.set(cargo, Math.round(popThousands * perThousand));
  }

  return demand;
}

/** Build initial satisfaction map (all zeros) */
function buildSatisfaction(): Map<CargoType, number> {
  const satisfaction = new Map<CargoType, number>();
  for (const cargoStr of Object.keys(CITY_DEMAND_PER_1000_POP)) {
    satisfaction.set(cargoStr as CargoType, 0);
  }
  return satisfaction;
}

// ─── Industry Stockpile Initialization ───────────────────────────────────────

/** Build initial stockpile and input buffer for an industry */
function buildInitialStockpile(
  type: IndustryType,
): { stockpile: Map<CargoType, number>; inputBuffer: Map<CargoType, number> } {
  const def = INDUSTRY_DEFINITIONS.find(d => d.type === type)!;
  const stockpile = new Map<CargoType, number>();
  const inputBuffer = new Map<CargoType, number>();

  // Initialize output stockpiles with a small starting amount for primary industries
  for (const output of def.outputs) {
    stockpile.set(output.cargo, def.inputs.length === 0 ? Math.round(output.amount * 0.5) : 0);
  }

  // Initialize input buffers at zero
  for (const input of def.inputs) {
    inputBuffer.set(input.cargo, 0);
  }

  return { stockpile, inputBuffer };
}

// ─── Main Placement Function ─────────────────────────────────────────────────

export interface PlacementResult {
  industries: Industry[];
  cities: City[];
}

/**
 * Place cities and industries on the map.
 * Cities are placed on flat terrain, well-distributed.
 * Industries are placed near cities on their preferred terrain.
 */
export function placeResources(map: MapData, seed: number): PlacementResult {
  const rng = new SeededRandom(seed + 99999); // Offset from map generation seed
  const occupiedPositions = new Set<string>();

  // ── Step 1: Place Cities ───────────────────────────────────────────────

  const cityCount = rng.nextInt(MIN_CITIES, MAX_CITIES);
  const cityPositions: GridPosition[] = [];
  const cities: City[] = [];

  // Build list of all valid city positions (interior of map, flat 3x3 area)
  const allCandidates: GridPosition[] = [];
  const margin = 10; // Keep cities away from edges
  for (let y = margin; y < map.height - margin; y += 2) {
    for (let x = margin; x < map.width - margin; x += 2) {
      if (isCitySuitable(map, { x, y })) {
        allCandidates.push({ x, y });
      }
    }
  }
  rng.shuffle(allCandidates);

  // Pick cities ensuring minimum distance between them
  const shuffledNames = rng.sample(CITY_NAMES, CITY_NAMES.length);
  let nameIndex = 0;

  for (const candidate of allCandidates) {
    if (cityPositions.length >= cityCount) break;
    if (!isFarFromCities(candidate, cityPositions, MIN_CITY_DISTANCE)) continue;

    cityPositions.push(candidate);
    const key = `${candidate.x},${candidate.y}`;
    occupiedPositions.add(key);
    // Mark surrounding tiles as occupied too
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        occupiedPositions.add(`${candidate.x + dx},${candidate.y + dy}`);
      }
    }

    const population = rng.nextInt(500, 2000);
    const city: City = {
      id: `city_${nameIndex}`,
      name: shuffledNames[nameIndex],
      position: candidate,
      population,
      size: CitySize.VILLAGE,
      growthRate: rng.nextFloat(0.5, 1.5),
      demand: buildCityDemand(population),
      satisfaction: buildSatisfaction(),
      tiles: [candidate], // starts as single tile; grows with population
      nearestStationId: null,
    };
    cities.push(city);
    nameIndex++;
  }

  // ── Step 2: Place Industries ───────────────────────────────────────────

  const industries: Industry[] = [];
  let industryId = 0;

  const primaryDefs = getPrimaryIndustries();
  const secondaryDefs = getSecondaryIndustries();

  // Place primary industries (2-3 of each type)
  for (const def of primaryDefs) {
    const count = rng.nextInt(PRIMARY_INDUSTRY_MIN, PRIMARY_INDUSTRY_MAX);
    for (let i = 0; i < count; i++) {
      let pos = findIndustryPositions(
        map, cityPositions, def.preferredTerrain, occupiedPositions, rng,
      );
      // Fallback: search anywhere on map
      if (!pos) {
        pos = findIndustryPositionAnywhere(map, def.preferredTerrain, occupiedPositions, rng);
      }
      if (!pos) continue; // Skip if truly no valid position

      const key = `${pos.x},${pos.y}`;
      occupiedPositions.add(key);

      const { stockpile, inputBuffer } = buildInitialStockpile(def.type);
      industries.push({
        id: `ind_${industryId++}`,
        type: def.type,
        position: pos,
        name: `${def.name} #${i + 1}`,
        stockpile,
        inputBuffer,
        productionRate: 1.0,
        nearestStationId: null,
      });
    }
  }

  // Place secondary industries (1-2 of each type)
  for (const def of secondaryDefs) {
    const count = rng.nextInt(SECONDARY_INDUSTRY_MIN, SECONDARY_INDUSTRY_MAX);
    for (let i = 0; i < count; i++) {
      let pos = findIndustryPositions(
        map, cityPositions, def.preferredTerrain, occupiedPositions, rng,
      );
      if (!pos) {
        pos = findIndustryPositionAnywhere(map, def.preferredTerrain, occupiedPositions, rng);
      }
      if (!pos) continue;

      const key = `${pos.x},${pos.y}`;
      occupiedPositions.add(key);

      const { stockpile, inputBuffer } = buildInitialStockpile(def.type);
      industries.push({
        id: `ind_${industryId++}`,
        type: def.type,
        position: pos,
        name: `${def.name} #${i + 1}`,
        stockpile,
        inputBuffer,
        productionRate: 1.0,
        nearestStationId: null,
      });
    }
  }

  return { industries, cities };
}
