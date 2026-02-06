import { RenderStyle } from './RenderStyle';
import { Tile, TerrainType } from '@/engine/types/grid';
import { TrackPiece, TrackType } from '@/engine/types/track';
import { CarType } from '@/engine/types/train';
import { Station, StationType } from '@/engine/types/station';
import { Industry, IndustryType } from '@/engine/types/economy';
import { City, CitySize } from '@/engine/types/economy';
import { HALF_TILE_W, HALF_TILE_H } from '../constants';

// ── helpers ──────────────────────────────────────────────────────────────

/** Draw a standard isometric diamond path */
function isoPath(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hw: number,
  hh: number
) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh);       // top
  ctx.lineTo(sx + hw, sy);       // right
  ctx.lineTo(sx, sy + hh);       // bottom
  ctx.lineTo(sx - hw, sy);       // left
  ctx.closePath();
}

/** Deterministic hash for per-tile variation */
function tileHash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 0xffffffff; // 0–1
}

// ── terrain colours ──────────────────────────────────────────────────────

const TERRAIN_COLORS: Record<TerrainType, string> = {
  [TerrainType.GRASS]:    '#4CAF50',
  [TerrainType.WATER]:    '#2196F3',
  [TerrainType.FOREST]:   '#2E7D32',
  [TerrainType.HILLS]:    '#8D6E63',
  [TerrainType.MOUNTAIN]: '#78909C',
  [TerrainType.SAND]:     '#FFD54F',
  [TerrainType.DESERT]:   '#E65100',
};

// ── ProceduralStyle ──────────────────────────────────────────────────────

export const ProceduralStyle: RenderStyle = {
  name: 'Procedural',

  // ────── terrain ────────────────────────────────────────────────────────
  drawTerrainTile(ctx, tile, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const baseColor = TERRAIN_COLORS[tile.terrain];

    // Slight per-tile shade variation
    const v = tileHash(sx | 0, sy | 0);
    const shade = Math.round((v - 0.5) * 16);

    isoPath(ctx, sx, sy, hw, hh);
    ctx.fillStyle = baseColor;
    ctx.fill();

    // Optional overlay for shade variation
    if (shade > 0) {
      isoPath(ctx, sx, sy, hw, hh);
      ctx.fillStyle = `rgba(255,255,255,${Math.abs(shade) / 100})`;
      ctx.fill();
    } else if (shade < 0) {
      isoPath(ctx, sx, sy, hw, hh);
      ctx.fillStyle = `rgba(0,0,0,${Math.abs(shade) / 100})`;
      ctx.fill();
    }

    // Water shimmer (animated via time-based offset baked into sx hash)
    if (tile.terrain === TerrainType.WATER) {
      const shimmer = Math.sin(Date.now() * 0.003 + v * 6.28) * 0.08;
      isoPath(ctx, sx, sy, hw, hh);
      ctx.fillStyle = `rgba(255,255,255,${0.06 + shimmer})`;
      ctx.fill();
    }

    // Forest: draw small triangle trees
    if (tile.terrain === TerrainType.FOREST) {
      const treeCount = 2 + Math.floor(v * 3);
      for (let i = 0; i < treeCount; i++) {
        const tv = tileHash(sx | 0, (sy + i * 97) | 0);
        const tx = sx + (tv - 0.5) * hw * 0.8;
        const ty = sy + (tileHash((sx + i * 41) | 0, sy | 0) - 0.5) * hh * 0.6;
        const ts = zoom * (3 + tv * 4);
        ctx.fillStyle = '#1B5E20';
        ctx.beginPath();
        ctx.moveTo(tx, ty - ts * 2);
        ctx.lineTo(tx - ts, ty);
        ctx.lineTo(tx + ts, ty);
        ctx.closePath();
        ctx.fill();
        // Trunk
        ctx.fillStyle = '#5D4037';
        ctx.fillRect(tx - zoom, ty, zoom * 2, ts * 0.6);
      }
    }

    // Hills: gradient overlay
    if (tile.terrain === TerrainType.HILLS) {
      isoPath(ctx, sx, sy, hw, hh);
      const grad = ctx.createLinearGradient(sx, sy - hh, sx, sy + hh);
      grad.addColorStop(0, 'rgba(255,255,255,0.15)');
      grad.addColorStop(1, 'rgba(0,0,0,0.15)');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Mountain: white snow cap
    if (tile.terrain === TerrainType.MOUNTAIN) {
      const peakH = hh * 0.4;
      ctx.fillStyle = '#ECEFF1';
      ctx.beginPath();
      ctx.moveTo(sx, sy - hh);
      ctx.lineTo(sx + hw * 0.3, sy - hh + peakH);
      ctx.lineTo(sx - hw * 0.3, sy - hh + peakH);
      ctx.closePath();
      ctx.fill();
    }

    // Desert: lighter patches
    if (tile.terrain === TerrainType.DESERT && v > 0.6) {
      ctx.fillStyle = 'rgba(255,200,50,0.25)';
      ctx.beginPath();
      ctx.arc(sx + (v - 0.5) * hw * 0.5, sy, hw * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // ────── tracks ─────────────────────────────────────────────────────────
  drawTrackPiece(ctx, track, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const tieW = zoom * 2;
    const tieSpacing = zoom * 6;
    const railGap = zoom * 3;

    ctx.save();
    ctx.translate(sx, sy);

    // Helper to draw straight track with ties along a given direction vector
    const drawStraight = (dx: number, dy: number) => {
      // Draw brown ties
      ctx.strokeStyle = '#6D4C41';
      ctx.lineWidth = zoom * 6;
      ctx.beginPath();
      ctx.moveTo(-dx * hw, -dy * hh);
      ctx.lineTo(dx * hw, dy * hh);
      ctx.stroke();

      // Two silver rails
      ctx.strokeStyle = '#AAAAAA';
      ctx.lineWidth = zoom * 1.5;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-dx * hw + sign * dy * railGap, -dy * hh + sign * (-dx) * railGap);
        ctx.lineTo(dx * hw + sign * dy * railGap, dy * hh + sign * (-dx) * railGap);
        ctx.stroke();
      }
    };

    // Helper for curved track
    const drawCurve = (startDx: number, startDy: number, endDx: number, endDy: number) => {
      // Tie bed (thick curve) — control at center (0,0) makes curves
      // enter/exit perpendicular to tile edges
      ctx.strokeStyle = '#6D4C41';
      ctx.lineWidth = zoom * 6;
      ctx.beginPath();
      ctx.moveTo(startDx * hw, startDy * hh);
      ctx.quadraticCurveTo(0, 0, endDx * hw, endDy * hh);
      ctx.stroke();

      // Rails
      ctx.strokeStyle = '#AAAAAA';
      ctx.lineWidth = zoom * 1.5;
      for (const offset of [-railGap, railGap]) {
        ctx.beginPath();
        ctx.moveTo(
          startDx * hw + startDy * offset,
          startDy * hh + (-startDx) * offset
        );
        ctx.quadraticCurveTo(offset * 0.5, offset * 0.5, endDx * hw + endDy * offset, endDy * hh + (-endDx) * offset);
        ctx.stroke();
      }
    };

    // Helper for branch half-line from edge midpoint to tile center
    const drawBranch = (dx: number, dy: number) => {
      ctx.strokeStyle = '#6D4C41';
      ctx.lineWidth = zoom * 6;
      ctx.beginPath();
      ctx.moveTo(dx * hw, dy * hh);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.strokeStyle = '#AAAAAA';
      ctx.lineWidth = zoom * 1.5;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dx * hw + sign * dy * railGap, dy * hh + sign * (-dx) * railGap);
        ctx.lineTo(sign * dy * railGap * 0.3, sign * (-dx) * railGap * 0.3);
        ctx.stroke();
      }
    };

    // Direction vectors in screen space (isometric)
    // N = up-right (y-1), S = down-left (y+1), E = down-right (x+1), W = up-left (x-1)
    const N = { dx: 0.5, dy: -0.5 };
    const S = { dx: -0.5, dy: 0.5 };
    const E = { dx: 0.5, dy: 0.5 };
    const W = { dx: -0.5, dy: -0.5 };

    switch (track.type) {
      case TrackType.STRAIGHT_NS:
        drawStraight(N.dx, N.dy);
        break;
      case TrackType.STRAIGHT_EW:
        drawStraight(E.dx, E.dy);
        break;
      case TrackType.CURVE_NE:
        drawCurve(N.dx, N.dy, E.dx, E.dy);
        break;
      case TrackType.CURVE_NW:
        drawCurve(N.dx, N.dy, W.dx, W.dy);
        break;
      case TrackType.CURVE_SE:
        drawCurve(S.dx, S.dy, E.dx, E.dy);
        break;
      case TrackType.CURVE_SW:
        drawCurve(S.dx, S.dy, W.dx, W.dy);
        break;
      case TrackType.CROSS:
        drawStraight(N.dx, N.dy);
        drawStraight(E.dx, E.dy);
        break;
      case TrackType.T_NORTH: // missing N, through=EW, branch=S
        drawStraight(E.dx, E.dy);
        drawBranch(S.dx, S.dy);
        break;
      case TrackType.T_SOUTH: // missing S, through=EW, branch=N
        drawStraight(E.dx, E.dy);
        drawBranch(N.dx, N.dy);
        break;
      case TrackType.T_EAST: // missing E, through=NS, branch=W
        drawStraight(N.dx, N.dy);
        drawBranch(W.dx, W.dy);
        break;
      case TrackType.T_WEST: // missing W, through=NS, branch=E
        drawStraight(N.dx, N.dy);
        drawBranch(E.dx, E.dy);
        break;
      case TrackType.TERMINUS_N:
      case TrackType.TERMINUS_S:
        drawStraight(N.dx, N.dy);
        break;
      case TrackType.TERMINUS_E:
      case TrackType.TERMINUS_W:
        drawStraight(E.dx, E.dy);
        break;
      case TrackType.SWITCH_LEFT: // NS through + W branch
        drawStraight(N.dx, N.dy);
        drawBranch(W.dx, W.dy);
        break;
      case TrackType.SWITCH_RIGHT: // NS through + E branch
        drawStraight(N.dx, N.dy);
        drawBranch(E.dx, E.dy);
        break;
    }

    ctx.restore();
  },

  // ────── train (locomotive) ─────────────────────────────────────────────
  drawTrain(ctx, x, y, heading, zoom, color, _locomotiveName) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    const w = 20 * zoom;
    const h = 10 * zoom;

    // Body
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Darker roof
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-w / 2 + zoom, -h / 2 + zoom, w - zoom * 2, h - zoom * 2);

    // Smokestack
    ctx.fillStyle = '#333';
    ctx.fillRect(w / 2 - zoom * 4, -h / 2 - zoom * 4, zoom * 3, zoom * 4);

    // Wheels
    ctx.fillStyle = '#222';
    const wheelR = zoom * 2;
    for (const wx of [-w * 0.3, w * 0.3]) {
      for (const wy of [-h / 2, h / 2]) {
        ctx.beginPath();
        ctx.arc(wx, wy, wheelR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  },

  // ────── train car ──────────────────────────────────────────────────────
  drawTrainCar(ctx, x, y, heading, zoom, color, carType) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    const w = 16 * zoom;
    const h = 8 * zoom;

    // Body color varies by type
    const carColors: Partial<Record<CarType, string>> = {
      [CarType.PASSENGER]: '#5C6BC0',
      [CarType.MAIL]:      '#FFA726',
      [CarType.FREIGHT]:   '#8D6E63',
      [CarType.COAL_CAR]:  '#424242',
      [CarType.TANKER]:    '#78909C',
      [CarType.LIVESTOCK]: '#A1887F',
      [CarType.REFRIGERATED]: '#B3E5FC',
      [CarType.FLATBED]:   '#6D4C41',
    };

    ctx.fillStyle = carColors[carType] || color;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Roof line
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(-w / 2 + zoom, -h / 2 + zoom, w - zoom * 2, h - zoom * 2);

    // Wheels
    ctx.fillStyle = '#222';
    const wheelR = zoom * 1.5;
    for (const wx of [-w * 0.3, w * 0.3]) {
      for (const wy of [-h / 2, h / 2]) {
        ctx.beginPath();
        ctx.arc(wx, wy, wheelR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  },

  // ────── station ────────────────────────────────────────────────────────
  drawStation(ctx, station, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const scale = station.type === StationType.TERMINAL ? 1.3
                : station.type === StationType.STATION ? 1.0 : 0.7;

    // Platform (gray rectangle, iso-ish)
    const pw = hw * 0.8 * scale;
    const ph = hh * 0.5 * scale;
    ctx.fillStyle = '#9E9E9E';
    ctx.fillRect(sx - pw, sy - ph, pw * 2, ph * 2);

    // Roof (darker, slightly offset up)
    ctx.fillStyle = '#616161';
    ctx.fillRect(sx - pw * 0.9, sy - ph - zoom * 4, pw * 1.8, ph * 0.8);

    // Sign
    ctx.fillStyle = '#FFF';
    ctx.font = `${Math.max(8, 10 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(station.name, sx, sy - ph - zoom * 5);
  },

  // ────── industry ───────────────────────────────────────────────────────
  drawIndustry(ctx, industry, sx, sy, zoom) {
    const s = zoom * 10;

    switch (industry.type) {
      // Primary – mines
      case IndustryType.COAL_MINE:
      case IndustryType.IRON_MINE:
      case IndustryType.QUARRY: {
        // Headframe (A-frame)
        ctx.strokeStyle = '#555';
        ctx.lineWidth = zoom * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - s * 3);
        ctx.lineTo(sx - s, sy);
        ctx.moveTo(sx, sy - s * 3);
        ctx.lineTo(sx + s, sy);
        ctx.stroke();
        // Base building
        ctx.fillStyle = '#795548';
        ctx.fillRect(sx - s * 1.2, sy - s * 0.5, s * 2.4, s);
        break;
      }
      // Farm / Ranch
      case IndustryType.FARM:
      case IndustryType.RANCH: {
        // Barn
        ctx.fillStyle = '#C62828';
        ctx.fillRect(sx - s * 1.2, sy - s, s * 2.4, s * 1.5);
        // Roof
        ctx.fillStyle = '#8B0000';
        ctx.beginPath();
        ctx.moveTo(sx - s * 1.4, sy - s);
        ctx.lineTo(sx, sy - s * 2);
        ctx.lineTo(sx + s * 1.4, sy - s);
        ctx.closePath();
        ctx.fill();
        break;
      }
      // Lumber mill
      case IndustryType.LUMBER_MILL: {
        ctx.fillStyle = '#5D4037';
        ctx.fillRect(sx - s, sy - s * 0.8, s * 2, s * 1.2);
        // Saw blade circle
        ctx.strokeStyle = '#AAA';
        ctx.lineWidth = zoom * 1.5;
        ctx.beginPath();
        ctx.arc(sx + s * 0.8, sy - s * 0.3, s * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      // Oil
      case IndustryType.OIL_WELL: {
        // Derrick
        ctx.strokeStyle = '#333';
        ctx.lineWidth = zoom * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - s * 3.5);
        ctx.lineTo(sx - s * 0.7, sy);
        ctx.moveTo(sx, sy - s * 3.5);
        ctx.lineTo(sx + s * 0.7, sy);
        ctx.moveTo(sx - s * 0.5, sy - s);
        ctx.lineTo(sx + s * 0.5, sy - s);
        ctx.stroke();
        break;
      }
      // Factories / secondary
      case IndustryType.STEEL_MILL:
      case IndustryType.FACTORY:
      case IndustryType.TEXTILE_MILL:
      case IndustryType.PAPER_MILL:
      case IndustryType.REFINERY: {
        // Main building
        ctx.fillStyle = '#757575';
        ctx.fillRect(sx - s * 1.5, sy - s, s * 3, s * 1.5);
        // Smokestack
        ctx.fillStyle = '#424242';
        ctx.fillRect(sx + s * 0.5, sy - s * 2.5, s * 0.5, s * 1.8);
        // Smoke puff
        ctx.fillStyle = 'rgba(150,150,150,0.4)';
        ctx.beginPath();
        ctx.arc(sx + s * 0.75, sy - s * 3, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      // Food / Brewery
      case IndustryType.BREWERY:
      case IndustryType.FOOD_PROCESSING: {
        ctx.fillStyle = '#FF8F00';
        ctx.fillRect(sx - s, sy - s * 0.8, s * 2, s * 1.2);
        // Silo
        ctx.fillStyle = '#FFB300';
        ctx.beginPath();
        ctx.arc(sx - s * 0.5, sy - s * 0.8, s * 0.5, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(sx - s, sy - s * 0.8, s, s * 1.2);
        break;
      }
    }

    // Label
    ctx.fillStyle = '#FFF';
    ctx.font = `${Math.max(7, 9 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(industry.name, sx, sy + s * 1.2);
  },

  // ────── city ───────────────────────────────────────────────────────────
  drawCity(ctx, city, sx, sy, zoom) {
    const buildingCount = city.size === CitySize.VILLAGE ? 3
                        : city.size === CitySize.TOWN ? 6
                        : city.size === CitySize.CITY ? 10 : 16;
    const spread = HALF_TILE_W * zoom * 0.7;
    const maxH = city.size === CitySize.METROPOLIS ? 25 : city.size === CitySize.CITY ? 18 : 12;

    for (let i = 0; i < buildingCount; i++) {
      const h = tileHash(i * 13, city.population) * maxH * zoom + zoom * 4;
      const w = zoom * (4 + tileHash(i * 37, city.population) * 6);
      const bx = sx + (tileHash(i * 59, city.population) - 0.5) * spread * 2;
      const by = sy + (tileHash(i * 71, city.population) - 0.5) * spread;

      // Building face
      ctx.fillStyle = `hsl(${200 + tileHash(i, 0) * 40}, 10%, ${55 + tileHash(i, 1) * 20}%)`;
      ctx.fillRect(bx - w / 2, by - h, w, h);

      // Roof
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(bx - w / 2, by - h, w, zoom * 2);
    }

    // City name
    ctx.fillStyle = '#FFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = zoom * 2;
    ctx.font = `bold ${Math.max(10, 12 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.strokeText(city.name, sx, sy + HALF_TILE_H * zoom * 0.6);
    ctx.fillText(city.name, sx, sy + HALF_TILE_H * zoom * 0.6);
  },

  // ────── selection highlight ────────────────────────────────────────────
  drawSelectionHighlight(ctx, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;

    isoPath(ctx, sx, sy, hw, hh);
    ctx.strokeStyle = '#FFEB3B';
    ctx.lineWidth = zoom * 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,235,59,0.15)';
    ctx.fill();
  },

  // ────── track preview ──────────────────────────────────────────────────
  drawTrackPreview(ctx, sx, sy, zoom, valid) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;

    isoPath(ctx, sx, sy, hw, hh);
    ctx.fillStyle = valid ? 'rgba(76,175,80,0.3)' : 'rgba(244,67,54,0.3)';
    ctx.fill();
    ctx.strokeStyle = valid ? '#4CAF50' : '#F44336';
    ctx.lineWidth = zoom * 1.5;
    ctx.stroke();
  },
};
