import { RenderStyle } from './RenderStyle';
import { Tile, TerrainType } from '@/engine/types/grid';
import { TrackPiece, TrackType } from '@/engine/types/track';
import { CarType } from '@/engine/types/train';
import { Station, StationType } from '@/engine/types/station';
import { Industry, IndustryType } from '@/engine/types/economy';
import { City, CitySize } from '@/engine/types/economy';
import { HALF_TILE_W, HALF_TILE_H } from '../constants';

// ── Pixel-art helpers ────────────────────────────────────────────────────

/** Draw a filled pixel-aligned rectangle (snapped to even multiples of pxSize) */
function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Deterministic hash for dithering */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 0xffffffff;
}

/** Draw isometric diamond using pixel blocks */
function pixelDiamond(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hw: number,
  hh: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh);
  ctx.lineTo(sx + hw, sy);
  ctx.lineTo(sx, sy + hh);
  ctx.lineTo(sx - hw, sy);
  ctx.closePath();
  ctx.fill();
}

// ── Retro earth-tone palette ─────────────────────────────────────────────

const PALETTE: Record<TerrainType, [string, string]> = {
  [TerrainType.GRASS]:    ['#228B22', '#2E8B57'],
  [TerrainType.WATER]:    ['#4169E1', '#1E90FF'],
  [TerrainType.FOREST]:   ['#006400', '#228B22'],
  [TerrainType.HILLS]:    ['#8B4513', '#A0522D'],
  [TerrainType.MOUNTAIN]: ['#696969', '#808080'],
  [TerrainType.SAND]:     ['#DAA520', '#FFD700'],
  [TerrainType.DESERT]:   ['#D2691E', '#CD853F'],
};

// ── PixelArtStyle ────────────────────────────────────────────────────────

export const PixelArtStyle: RenderStyle = {
  name: 'Pixel Art',

  drawTerrainTile(ctx, tile, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const [c1, c2] = PALETTE[tile.terrain];
    const pxSize = Math.max(1, Math.round(zoom * 2));

    // Base diamond
    pixelDiamond(ctx, sx, sy, hw, hh, c1);

    // Dithering: checkerboard pattern using alternate color
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh);
    ctx.lineTo(sx + hw, sy);
    ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx - hw, sy);
    ctx.closePath();
    ctx.clip();

    for (let py = sy - hh; py < sy + hh; py += pxSize * 2) {
      for (let ppx = sx - hw; ppx < sx + hw; ppx += pxSize * 2) {
        const h = hash(Math.round(ppx / pxSize), Math.round(py / pxSize));
        if (h > 0.5) {
          px(ctx, ppx, py, pxSize, pxSize, c2);
        }
      }
    }
    ctx.restore();

    // Water animation: shifting bright pixels
    if (tile.terrain === TerrainType.WATER) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx, sy - hh);
      ctx.lineTo(sx + hw, sy);
      ctx.lineTo(sx, sy + hh);
      ctx.lineTo(sx - hw, sy);
      ctx.closePath();
      ctx.clip();
      const phase = Math.floor(Date.now() / 500) % 4;
      for (let i = 0; i < 3; i++) {
        const wx = sx + (hash(i, phase) - 0.5) * hw;
        const wy = sy + (hash(i + 5, phase) - 0.5) * hh * 0.5;
        px(ctx, wx, wy, pxSize, pxSize, '#87CEEB');
      }
      ctx.restore();
    }

    // Forest: pixel trees
    if (tile.terrain === TerrainType.FOREST) {
      const treeCount = 2 + Math.floor(hash(sx | 0, sy | 0) * 2);
      for (let i = 0; i < treeCount; i++) {
        const tx = sx + (hash(i * 17, sy | 0) - 0.5) * hw * 0.6;
        const ty = sy + (hash(sx | 0, i * 23) - 0.5) * hh * 0.4;
        const ts = pxSize * 2;
        // Trunk
        px(ctx, tx, ty, ts, ts * 2, '#8B4513');
        // Canopy (3-block triangle)
        px(ctx, tx - ts, ty - ts, ts * 3, ts, '#006400');
        px(ctx, tx, ty - ts * 2, ts, ts, '#006400');
      }
    }

    // Mountain: snow cap pixels
    if (tile.terrain === TerrainType.MOUNTAIN) {
      const capW = pxSize * 3;
      px(ctx, sx - capW / 2, sy - hh, capW, pxSize * 2, '#E0E0E0');
      px(ctx, sx - pxSize / 2, sy - hh - pxSize, pxSize, pxSize, '#FFFFFF');
    }
  },

  drawTrackPiece(ctx, track, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const railW = Math.max(1, Math.round(zoom * 2));

    ctx.save();
    ctx.translate(sx, sy);

    const N = { dx: 0.5, dy: -0.5 };
    const S = { dx: -0.5, dy: 0.5 };
    const E = { dx: 0.5, dy: 0.5 };
    const W = { dx: -0.5, dy: -0.5 };

    const drawLine = (from: { dx: number; dy: number }, to: { dx: number; dy: number }) => {
      // Brown tie background
      ctx.strokeStyle = '#8B4513';
      ctx.lineWidth = railW * 4;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.lineTo(to.dx * hw, to.dy * hh);
      ctx.stroke();
      // Silver rails
      ctx.strokeStyle = '#C0C0C0';
      ctx.lineWidth = railW;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.lineTo(to.dx * hw, to.dy * hh);
      ctx.stroke();
    };

    const drawCurve = (from: { dx: number; dy: number }, to: { dx: number; dy: number }) => {
      ctx.strokeStyle = '#8B4513';
      ctx.lineWidth = railW * 4;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.quadraticCurveTo(0, 0, to.dx * hw, to.dy * hh);
      ctx.stroke();
      ctx.strokeStyle = '#C0C0C0';
      ctx.lineWidth = railW;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.quadraticCurveTo(0, 0, to.dx * hw, to.dy * hh);
      ctx.stroke();
    };

    const drawBranch = (d: { dx: number; dy: number }) => {
      ctx.strokeStyle = '#8B4513';
      ctx.lineWidth = railW * 4;
      ctx.beginPath();
      ctx.moveTo(d.dx * hw, d.dy * hh);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.strokeStyle = '#C0C0C0';
      ctx.lineWidth = railW;
      ctx.beginPath();
      ctx.moveTo(d.dx * hw, d.dy * hh);
      ctx.lineTo(0, 0);
      ctx.stroke();
    };

    switch (track.type) {
      case TrackType.STRAIGHT_NS: drawLine(N, S); break;
      case TrackType.STRAIGHT_EW: drawLine(E, W); break;
      case TrackType.CURVE_NE: drawCurve(N, E); break;
      case TrackType.CURVE_NW: drawCurve(N, W); break;
      case TrackType.CURVE_SE: drawCurve(S, E); break;
      case TrackType.CURVE_SW: drawCurve(S, W); break;
      case TrackType.CROSS: drawLine(N, S); drawLine(E, W); break;
      case TrackType.T_NORTH: drawLine(E, W); drawBranch(S); break;
      case TrackType.T_SOUTH: drawLine(E, W); drawBranch(N); break;
      case TrackType.T_EAST: drawLine(N, S); drawBranch(W); break;
      case TrackType.T_WEST: drawLine(N, S); drawBranch(E); break;
      case TrackType.TERMINUS_N: case TrackType.TERMINUS_S: drawLine(N, S); break;
      case TrackType.TERMINUS_E: case TrackType.TERMINUS_W: drawLine(E, W); break;
      case TrackType.SWITCH_LEFT: drawLine(N, S); drawBranch(W); break;
      case TrackType.SWITCH_RIGHT: drawLine(N, S); drawBranch(E); break;
    }

    ctx.restore();
  },

  drawTrain(ctx, x, y, heading, zoom, color, _locomotiveName) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    const s = Math.max(2, Math.round(zoom * 3));

    // Body (pixel blocks)
    px(ctx, -s * 3, -s, s * 6, s * 2, color);
    // Cabin
    px(ctx, -s * 3, -s * 2, s * 2, s, '#333');
    // Smokestack
    px(ctx, s * 2, -s * 2, s, s, '#555');
    // Wheels
    px(ctx, -s * 2, s, s, s, '#222');
    px(ctx, s, s, s, s, '#222');

    ctx.restore();
  },

  drawTrainCar(ctx, x, y, heading, zoom, color, carType) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    const s = Math.max(2, Math.round(zoom * 3));

    const colors: Partial<Record<CarType, string>> = {
      [CarType.PASSENGER]: '#4169E1',
      [CarType.MAIL]:      '#DAA520',
      [CarType.FREIGHT]:   '#8B4513',
      [CarType.COAL_CAR]:  '#333',
      [CarType.TANKER]:    '#696969',
      [CarType.LIVESTOCK]: '#A0522D',
      [CarType.REFRIGERATED]: '#87CEEB',
      [CarType.FLATBED]:   '#654321',
    };

    px(ctx, -s * 2.5, -s, s * 5, s * 2, colors[carType] || color);
    // Wheels
    px(ctx, -s * 2, s, s, s, '#222');
    px(ctx, s, s, s, s, '#222');

    ctx.restore();
  },

  drawStation(ctx, station, sx, sy, zoom) {
    const s = Math.max(2, Math.round(zoom * 3));
    const scale = station.type === StationType.TERMINAL ? 2.5
                : station.type === StationType.STATION ? 1.8 : 1;
    const w = s * 5 * scale;
    const h = s * 3 * scale;

    // Platform
    px(ctx, sx - w / 2, sy - h, w, h, '#808080');
    // Roof
    px(ctx, sx - w / 2, sy - h - s * 2, w, s * 2, '#555');
    // Label
    ctx.fillStyle = '#FFF';
    ctx.font = `${Math.max(8, 9 * zoom)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(station.name, sx, sy - h - s * 2 - 2);
  },

  drawIndustry(ctx, industry, sx, sy, zoom) {
    const s = Math.max(2, Math.round(zoom * 3));

    const isMine = [IndustryType.COAL_MINE, IndustryType.IRON_MINE, IndustryType.QUARRY].includes(industry.type);
    const isFarm = [IndustryType.FARM, IndustryType.RANCH].includes(industry.type);

    if (isMine) {
      px(ctx, sx - s * 3, sy - s * 2, s * 6, s * 3, '#555');
      // Headframe
      px(ctx, sx - s, sy - s * 5, s * 2, s * 3, '#888');
      px(ctx, sx - s * 0.5, sy - s * 6, s, s, '#AAA');
    } else if (isFarm) {
      // Barn
      px(ctx, sx - s * 3, sy - s * 3, s * 6, s * 4, '#B22222');
      // Roof
      px(ctx, sx - s * 2, sy - s * 4, s * 4, s, '#8B0000');
    } else {
      // Factory
      px(ctx, sx - s * 3, sy - s * 2, s * 6, s * 3, '#666');
      // Chimney
      px(ctx, sx + s, sy - s * 5, s, s * 3, '#444');
      // Smoke pixel
      px(ctx, sx + s, sy - s * 6, s, s, '#999');
    }

    ctx.fillStyle = '#FFF';
    ctx.font = `${Math.max(7, 8 * zoom)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(industry.name, sx, sy + s * 2);
  },

  drawCity(ctx, city, sx, sy, zoom) {
    const s = Math.max(2, Math.round(zoom * 3));
    const count = city.size === CitySize.VILLAGE ? 2
                : city.size === CitySize.TOWN ? 4
                : city.size === CitySize.CITY ? 7 : 12;

    for (let i = 0; i < count; i++) {
      const bx = sx + (hash(i * 13, city.population) - 0.5) * HALF_TILE_W * zoom;
      const by = sy + (hash(i * 29, city.population) - 0.5) * HALF_TILE_H * zoom * 0.5;
      const bh = s * (2 + Math.floor(hash(i * 47, city.population) * 4));
      const bw = s * 2;
      px(ctx, bx - bw / 2, by - bh, bw, bh, `hsl(30, 15%, ${40 + hash(i, 0) * 25}%)`);
    }

    ctx.fillStyle = '#FFD700';
    ctx.font = `bold ${Math.max(8, 10 * zoom)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(city.name, sx, sy + HALF_TILE_H * zoom * 0.5);
  },

  drawSelectionHighlight(ctx, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh);
    ctx.lineTo(sx + hw, sy);
    ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx - hw, sy);
    ctx.closePath();
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = Math.max(1, zoom * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,215,0,0.15)';
    ctx.fill();
  },

  drawTrackPreview(ctx, sx, sy, zoom, valid) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh);
    ctx.lineTo(sx + hw, sy);
    ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx - hw, sy);
    ctx.closePath();
    ctx.fillStyle = valid ? 'rgba(34,139,34,0.3)' : 'rgba(178,34,34,0.3)';
    ctx.fill();
    ctx.strokeStyle = valid ? '#228B22' : '#B22222';
    ctx.lineWidth = Math.max(1, zoom * 1.5);
    ctx.stroke();
  },
};
