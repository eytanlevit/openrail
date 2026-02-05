/** Terrain map generator using Perlin noise */

import { TerrainType, Tile, MapData, MapConfig } from '../types/grid';
import { SeededRandom } from '../../lib/random';

// ─── Perlin Noise Implementation ─────────────────────────────────────────────
// Classic 2D Perlin noise with gradient vectors, deterministic from seed.

/** Precomputed gradients for Perlin noise (unit vectors at 45-degree increments) */
const GRADIENTS: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
];

// Normalize diagonal gradients to unit length
for (let i = 4; i < 8; i++) {
  const len = Math.sqrt(2);
  GRADIENTS[i] = [GRADIENTS[i][0] / len, GRADIENTS[i][1] / len];
}

/** Quintic fade curve for smooth interpolation: 6t^5 - 15t^4 + 10t^3 */
function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Build a shuffled permutation table from a seed */
function buildPermutation(seed: number): Uint8Array {
  const rng = new SeededRandom(seed);
  const perm = new Uint8Array(512);
  // Fill first 256 with 0..255
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
  }
  // Fisher-Yates shuffle
  for (let i = 255; i > 0; i--) {
    const j = rng.nextInt(0, i);
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  // Duplicate for wrapping
  for (let i = 0; i < 256; i++) {
    perm[i + 256] = perm[i];
  }
  return perm;
}

/** Dot product of gradient and distance vector */
function grad(hash: number, x: number, y: number): number {
  const g = GRADIENTS[hash & 7];
  return g[0] * x + g[1] * y;
}

/** 2D Perlin noise at (x, y), returns value in approximately [-1, 1] */
function perlin2D(x: number, y: number, perm: Uint8Array): number {
  // Grid cell coordinates
  const xi = Math.floor(x) & 255;
  const yi = Math.floor(y) & 255;

  // Fractional position within cell
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);

  // Fade curves
  const u = fade(xf);
  const v = fade(yf);

  // Hash corners
  const aa = perm[perm[xi] + yi];
  const ab = perm[perm[xi] + yi + 1];
  const ba = perm[perm[xi + 1] + yi];
  const bb = perm[perm[xi + 1] + yi + 1];

  // Bilinear interpolation of gradient dot products
  const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
  const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);

  return lerp(x1, x2, v);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Multi-octave fractal noise (fBm).
 * Combines multiple octaves of Perlin noise for natural-looking terrain.
 */
function fractalNoise(
  x: number,
  y: number,
  perm: Uint8Array,
  octaves: number,
  lacunarity: number,
  persistence: number,
): number {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxAmplitude = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * perlin2D(x * frequency, y * frequency, perm);
    maxAmplitude += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }

  // Normalize to [-1, 1]
  return value / maxAmplitude;
}

// ─── Terrain Classification ──────────────────────────────────────────────────

/**
 * Classify terrain based on elevation and moisture values.
 * Both elevation and moisture are normalized to [0, 1].
 */
function classifyTerrain(
  elevation: number,
  moisture: number,
  config: MapConfig,
): TerrainType {
  // Water: below water level
  if (elevation < config.waterLevel) {
    return TerrainType.WATER;
  }

  // Sand: thin coastal band just above water level
  const coastalBand = 0.04;
  if (elevation < config.waterLevel + coastalBand) {
    return TerrainType.SAND;
  }

  // Normalize remaining elevation to [0, 1] for land classification
  const landElev = (elevation - config.waterLevel - coastalBand) /
    (1 - config.waterLevel - coastalBand);

  // Mountain: high elevation (scaled by hilliness)
  const mountainThreshold = 1 - config.hilliness * 0.35;
  if (landElev > mountainThreshold) {
    return TerrainType.MOUNTAIN;
  }

  // Hills: moderate-high elevation
  const hillThreshold = 1 - config.hilliness * 0.6;
  if (landElev > hillThreshold) {
    return TerrainType.HILLS;
  }

  // Low-to-moderate elevation: depends on moisture
  // Desert: very low moisture
  if (moisture < 0.25) {
    return TerrainType.DESERT;
  }

  // Forest: high moisture (scaled by forestDensity)
  if (moisture > (1 - config.forestDensity * 1.2)) {
    return TerrainType.FOREST;
  }

  // Default: grass
  return TerrainType.GRASS;
}

/**
 * Convert raw elevation [-1, 1] to normalized [0, 1] with distribution shaping.
 * Ensures a good mix of terrain types.
 */
function normalizeElevation(raw: number): number {
  // Shift from [-1,1] to [0,1]
  let n = (raw + 1) / 2;
  // Apply slight redistribution to create more flat areas
  // This power curve pushes values toward the middle, giving more buildable land
  n = Math.pow(n, 0.9);
  return Math.max(0, Math.min(1, n));
}

/**
 * Map normalized elevation [0,1] to game elevation [0-5].
 */
function toGameElevation(normalized: number, terrain: TerrainType): number {
  if (terrain === TerrainType.WATER) return 0;
  if (terrain === TerrainType.SAND) return 0;
  if (terrain === TerrainType.MOUNTAIN) return 4 + Math.min(1, (normalized - 0.85) * 6.67);
  if (terrain === TerrainType.HILLS) return 2 + normalized * 2;
  // Grass, forest, desert
  return 1 + normalized * 0.5;
}

// ─── Map Generator ───────────────────────────────────────────────────────────

/**
 * Generate a terrain map using multi-octave Perlin noise.
 * Produces deterministic output for a given MapConfig seed.
 */
export function generateMap(config: MapConfig): MapData {
  // Two separate permutation tables: one for elevation, one for moisture
  // Using different seed offsets ensures independence
  const elevPerm = buildPermutation(config.seed);
  const moistPerm = buildPermutation(config.seed + 31337);

  // Noise parameters
  const elevScale = 0.02; // Lower = larger features
  const moistScale = 0.03; // Slightly different scale for variety
  const octaves = 6;
  const lacunarity = 2.0;
  const persistence = 0.5;

  // Generate raw noise values first so we can do histogram-based normalization
  const rawElevation: number[][] = [];
  const rawMoisture: number[][] = [];

  for (let y = 0; y < config.height; y++) {
    rawElevation[y] = [];
    rawMoisture[y] = [];
    for (let x = 0; x < config.width; x++) {
      rawElevation[y][x] = fractalNoise(
        x * elevScale, y * elevScale, elevPerm, octaves, lacunarity, persistence,
      );
      rawMoisture[y][x] = fractalNoise(
        x * moistScale + 500, y * moistScale + 500, moistPerm, 4, lacunarity, persistence,
      );
    }
  }

  // Normalize elevation and moisture to [0, 1]
  const elevValues = rawElevation.flat();
  const moistValues = rawMoisture.flat();

  const elevMin = Math.min(...elevValues);
  const elevMax = Math.max(...elevValues);
  const moistMin = Math.min(...moistValues);
  const moistMax = Math.max(...moistValues);

  const elevRange = elevMax - elevMin || 1;
  const moistRange = moistMax - moistMin || 1;

  // Build tile grid
  const tiles: Tile[][] = [];

  for (let y = 0; y < config.height; y++) {
    tiles[y] = [];
    for (let x = 0; x < config.width; x++) {
      // Normalize to [0, 1]
      const normElev = (rawElevation[y][x] - elevMin) / elevRange;
      const normMoist = (rawMoisture[y][x] - moistMin) / moistRange;

      // Apply redistribution for more natural terrain distribution
      const elevation = normalizeElevation(normElev * 2 - 1);
      const moisture = Math.max(0, Math.min(1, normMoist));

      // Apply island effect: reduce elevation near map edges to create coastal borders
      const edgeDist = Math.min(
        x / config.width,
        (config.width - 1 - x) / config.width,
        y / config.height,
        (config.height - 1 - y) / config.height,
      );
      const edgeFactor = Math.min(1, edgeDist * 8); // Fade in over ~12% of map edge
      const finalElevation = elevation * edgeFactor;

      const terrain = classifyTerrain(finalElevation, moisture, config);
      const gameElevation = toGameElevation(finalElevation, terrain);

      tiles[y][x] = {
        terrain,
        elevation: Math.round(gameElevation * 10) / 10, // one decimal place
        moisture,
        hasTrack: false,
        trackId: null,
        buildingId: null,
        resourceId: null,
      };
    }
  }

  // Post-processing: ensure enough flat terrain for railroad building
  ensureBuildableTerrain(tiles, config);

  return {
    width: config.width,
    height: config.height,
    tiles,
    seed: config.seed,
  };
}

/**
 * Post-processing pass: if too little flat (grass) terrain exists,
 * convert some forest/desert tiles to grass to ensure playability.
 */
function ensureBuildableTerrain(tiles: Tile[][], config: MapConfig): void {
  const totalTiles = config.width * config.height;
  let grassCount = 0;
  let flatBuildableCount = 0; // grass + sand + desert (non-water, non-mountain, non-hills)

  for (let y = 0; y < config.height; y++) {
    for (let x = 0; x < config.width; x++) {
      const t = tiles[y][x].terrain;
      if (t === TerrainType.GRASS) grassCount++;
      if (t !== TerrainType.WATER && t !== TerrainType.MOUNTAIN) {
        flatBuildableCount++;
      }
    }
  }

  // We want at least 20% of total tiles to be grass for reasonable gameplay
  const minGrass = totalTiles * 0.2;
  if (grassCount >= minGrass) return;

  // Convert some forest and desert tiles to grass until we have enough
  let needed = minGrass - grassCount;
  for (let y = 0; y < config.height && needed > 0; y++) {
    for (let x = 0; x < config.width && needed > 0; x++) {
      const tile = tiles[y][x];
      if (tile.terrain === TerrainType.FOREST || tile.terrain === TerrainType.DESERT) {
        tile.terrain = TerrainType.GRASS;
        needed--;
      }
    }
  }
}
