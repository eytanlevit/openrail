import { RenderStyle } from './RenderStyle';
import { Tile, TerrainType } from '@/engine/types/grid';
import { TrackPiece, TrackType } from '@/engine/types/track';
import { CarType } from '@/engine/types/train';
import { Station, StationType } from '@/engine/types/station';
import { Industry, IndustryType } from '@/engine/types/economy';
import { City, CitySize } from '@/engine/types/economy';
import { HALF_TILE_W, HALF_TILE_H } from '../constants';

// ── Helpers ──────────────────────────────────────────────────────────────

function isoPath(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hw: number,
  hh: number
) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - hh);
  ctx.lineTo(sx + hw, sy);
  ctx.lineTo(sx, sy + hh);
  ctx.lineTo(sx - hw, sy);
  ctx.closePath();
}

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 0xffffffff;
}

/** Draw a 3D box at isometric position with left, top, right faces */
function isoBox(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  w: number,
  d: number,
  h: number,
  colorTop: string,
  colorLeft: string,
  colorRight: string
) {
  const hw = w / 2;
  const hd = d / 2;

  // Top face
  ctx.fillStyle = colorTop;
  ctx.beginPath();
  ctx.moveTo(sx, sy - h - hd);        // back
  ctx.lineTo(sx + hw, sy - h);        // right
  ctx.lineTo(sx, sy - h + hd);        // front
  ctx.lineTo(sx - hw, sy - h);        // left
  ctx.closePath();
  ctx.fill();

  // Left face
  ctx.fillStyle = colorLeft;
  ctx.beginPath();
  ctx.moveTo(sx - hw, sy - h);        // top-left
  ctx.lineTo(sx, sy - h + hd);        // top-front
  ctx.lineTo(sx, sy + hd);            // bottom-front
  ctx.lineTo(sx - hw, sy);            // bottom-left
  ctx.closePath();
  ctx.fill();

  // Right face
  ctx.fillStyle = colorRight;
  ctx.beginPath();
  ctx.moveTo(sx + hw, sy - h);        // top-right
  ctx.lineTo(sx, sy - h + hd);        // top-front
  ctx.lineTo(sx, sy + hd);            // bottom-front
  ctx.lineTo(sx + hw, sy);            // bottom-right
  ctx.closePath();
  ctx.fill();
}

// ── Rich terrain colours ─────────────────────────────────────────────────

const TERRAIN_TOP: Record<TerrainType, string> = {
  [TerrainType.GRASS]:    '#66BB6A',
  [TerrainType.WATER]:    '#42A5F5',
  [TerrainType.FOREST]:   '#388E3C',
  [TerrainType.HILLS]:    '#A1887F',
  [TerrainType.MOUNTAIN]: '#90A4AE',
  [TerrainType.SAND]:     '#FFE082',
  [TerrainType.DESERT]:   '#FF8F00',
};

const TERRAIN_DARK: Record<TerrainType, string> = {
  [TerrainType.GRASS]:    '#43A047',
  [TerrainType.WATER]:    '#1E88E5',
  [TerrainType.FOREST]:   '#2E7D32',
  [TerrainType.HILLS]:    '#8D6E63',
  [TerrainType.MOUNTAIN]: '#78909C',
  [TerrainType.SAND]:     '#FFD54F',
  [TerrainType.DESERT]:   '#E65100',
};

// ── IsoCityStyle ─────────────────────────────────────────────────────────

export const IsoCityStyle: RenderStyle = {
  name: 'IsoCity',

  drawTerrainTile(ctx, tile, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const top = TERRAIN_TOP[tile.terrain];
    const dark = TERRAIN_DARK[tile.terrain];

    // Main diamond (top face with gradient feel)
    isoPath(ctx, sx, sy, hw, hh);
    const grad = ctx.createLinearGradient(sx - hw, sy, sx + hw, sy);
    grad.addColorStop(0, dark);
    grad.addColorStop(0.5, top);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Edge lines for definition
    isoPath(ctx, sx, sy, hw, hh);
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = zoom * 0.5;
    ctx.stroke();

    // Grass blades (subtle detail marks)
    if (tile.terrain === TerrainType.GRASS) {
      const v = hash(sx | 0, sy | 0);
      for (let i = 0; i < 3; i++) {
        const bx = sx + (hash(i * 7, sy | 0) - 0.5) * hw * 0.6;
        const by = sy + (hash(sx | 0, i * 11) - 0.5) * hh * 0.4;
        ctx.strokeStyle = 'rgba(27,94,32,0.3)';
        ctx.lineWidth = zoom * 0.5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + zoom, by - zoom * 2);
        ctx.stroke();
      }
    }

    // Water: rich shimmer with multiple layers
    if (tile.terrain === TerrainType.WATER) {
      const t = Date.now() * 0.002;
      const v = hash(sx | 0, sy | 0);
      // Shimmer wave
      isoPath(ctx, sx, sy, hw, hh);
      ctx.fillStyle = `rgba(255,255,255,${0.05 + Math.sin(t + v * 6.28) * 0.06})`;
      ctx.fill();
      // Specular highlight
      ctx.fillStyle = `rgba(255,255,255,${0.08 + Math.sin(t * 1.5 + v * 3.14) * 0.04})`;
      ctx.beginPath();
      ctx.arc(sx + Math.sin(t + v) * hw * 0.2, sy + Math.cos(t + v) * hh * 0.2, zoom * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Forest: detailed trees with shadow
    if (tile.terrain === TerrainType.FOREST) {
      const v = hash(sx | 0, sy | 0);
      const count = 2 + Math.floor(v * 2);
      for (let i = 0; i < count; i++) {
        const tx = sx + (hash(i * 13, sy | 0) - 0.5) * hw * 0.7;
        const ty = sy + (hash(sx | 0, i * 19) - 0.5) * hh * 0.5;
        const ts = zoom * (4 + hash(i, 0) * 3);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.ellipse(tx + zoom * 2, ty + ts * 0.3, ts * 0.8, ts * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Trunk
        ctx.fillStyle = '#5D4037';
        ctx.fillRect(tx - zoom * 0.5, ty - ts * 0.5, zoom, ts);

        // Canopy layers
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = j === 0 ? '#1B5E20' : '#2E7D32';
          ctx.beginPath();
          ctx.moveTo(tx, ty - ts * (1.8 - j * 0.5));
          ctx.lineTo(tx - ts * (0.8 - j * 0.15), ty - ts * (0.5 - j * 0.3));
          ctx.lineTo(tx + ts * (0.8 - j * 0.15), ty - ts * (0.5 - j * 0.3));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Hills: contour-like shading
    if (tile.terrain === TerrainType.HILLS) {
      isoPath(ctx, sx, sy, hw, hh);
      const hillGrad = ctx.createRadialGradient(sx, sy - hh * 0.3, 0, sx, sy, hw);
      hillGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
      hillGrad.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = hillGrad;
      ctx.fill();
    }

    // Mountain: snow cap + rocky detail
    if (tile.terrain === TerrainType.MOUNTAIN) {
      // Rock ridges
      ctx.strokeStyle = 'rgba(0,0,0,0.1)';
      ctx.lineWidth = zoom * 0.5;
      for (let i = 0; i < 2; i++) {
        const rx = sx + (hash(i * 31, sy | 0) - 0.5) * hw * 0.4;
        const ry = sy + (hash(sx | 0, i * 37) - 0.5) * hh * 0.3;
        ctx.beginPath();
        ctx.moveTo(rx - zoom * 3, ry + zoom);
        ctx.lineTo(rx, ry - zoom * 2);
        ctx.lineTo(rx + zoom * 3, ry + zoom);
        ctx.stroke();
      }
      // Snow
      const peakH = hh * 0.45;
      ctx.fillStyle = '#ECEFF1';
      ctx.beginPath();
      ctx.moveTo(sx, sy - hh);
      ctx.lineTo(sx + hw * 0.35, sy - hh + peakH);
      ctx.lineTo(sx - hw * 0.35, sy - hh + peakH);
      ctx.closePath();
      ctx.fill();
    }

    // Desert: heat ripples
    if (tile.terrain === TerrainType.DESERT) {
      const v = hash(sx | 0, sy | 0);
      if (v > 0.5) {
        ctx.fillStyle = 'rgba(255,200,50,0.2)';
        ctx.beginPath();
        ctx.ellipse(
          sx + (v - 0.5) * hw * 0.5,
          sy,
          hw * 0.15,
          hh * 0.1,
          0, 0, Math.PI * 2
        );
        ctx.fill();
      }
    }
  },

  drawTrackPiece(ctx, track, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;
    const railGap = zoom * 3.5;

    ctx.save();
    ctx.translate(sx, sy);

    const N = { dx: 0.5, dy: -0.5 };
    const S = { dx: -0.5, dy: 0.5 };
    const E = { dx: 0.5, dy: 0.5 };
    const W = { dx: -0.5, dy: -0.5 };

    const drawStraight = (from: { dx: number; dy: number }, to: { dx: number; dy: number }) => {
      // Ballast (wide, light gray)
      ctx.strokeStyle = '#9E9E9E';
      ctx.lineWidth = zoom * 8;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.lineTo(to.dx * hw, to.dy * hh);
      ctx.stroke();

      // Ties
      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = zoom * 5;
      ctx.setLineDash([zoom * 2, zoom * 4]);
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.lineTo(to.dx * hw, to.dy * hh);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rails
      const perpX = -(to.dy - from.dy);
      const perpY = to.dx - from.dx;
      const len = Math.sqrt(perpX * perpX + perpY * perpY) || 1;
      const nx = (perpX / len) * railGap;
      const ny = (perpY / len) * railGap;

      ctx.strokeStyle = '#BDBDBD';
      ctx.lineWidth = zoom * 1.5;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(from.dx * hw + sign * nx, from.dy * hh + sign * ny);
        ctx.lineTo(to.dx * hw + sign * nx, to.dy * hh + sign * ny);
        ctx.stroke();
      }
    };

    const drawCurve = (from: { dx: number; dy: number }, to: { dx: number; dy: number }) => {
      // Ballast
      ctx.strokeStyle = '#9E9E9E';
      ctx.lineWidth = zoom * 8;
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.quadraticCurveTo(0, 0, to.dx * hw, to.dy * hh);
      ctx.stroke();

      // Ties
      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = zoom * 5;
      ctx.setLineDash([zoom * 2, zoom * 4]);
      ctx.beginPath();
      ctx.moveTo(from.dx * hw, from.dy * hh);
      ctx.quadraticCurveTo(0, 0, to.dx * hw, to.dy * hh);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rails
      ctx.strokeStyle = '#BDBDBD';
      ctx.lineWidth = zoom * 1.5;
      for (const offset of [-railGap, railGap]) {
        ctx.beginPath();
        ctx.moveTo(
          from.dx * hw + from.dy * offset,
          from.dy * hh + (-from.dx) * offset
        );
        ctx.quadraticCurveTo(offset * 0.5, offset * 0.5, to.dx * hw + to.dy * offset, to.dy * hh + (-to.dx) * offset);
        ctx.stroke();
      }
    };

    const drawBranch = (d: { dx: number; dy: number }) => {
      // Ballast
      ctx.strokeStyle = '#9E9E9E';
      ctx.lineWidth = zoom * 8;
      ctx.beginPath();
      ctx.moveTo(d.dx * hw, d.dy * hh);
      ctx.lineTo(0, 0);
      ctx.stroke();
      // Ties
      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = zoom * 5;
      ctx.setLineDash([zoom * 2, zoom * 4]);
      ctx.beginPath();
      ctx.moveTo(d.dx * hw, d.dy * hh);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Rails
      ctx.strokeStyle = '#BDBDBD';
      ctx.lineWidth = zoom * 1.5;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(d.dx * hw + sign * d.dy * railGap, d.dy * hh + sign * (-d.dx) * railGap);
        ctx.lineTo(sign * d.dy * railGap * 0.3, sign * (-d.dx) * railGap * 0.3);
        ctx.stroke();
      }
    };

    switch (track.type) {
      case TrackType.STRAIGHT_NS: drawStraight(N, S); break;
      case TrackType.STRAIGHT_EW: drawStraight(E, W); break;
      case TrackType.CURVE_NE: drawCurve(N, E); break;
      case TrackType.CURVE_NW: drawCurve(N, W); break;
      case TrackType.CURVE_SE: drawCurve(S, E); break;
      case TrackType.CURVE_SW: drawCurve(S, W); break;
      case TrackType.CROSS: drawStraight(N, S); drawStraight(E, W); break;
      case TrackType.T_NORTH: drawStraight(E, W); drawBranch(S); break;
      case TrackType.T_SOUTH: drawStraight(E, W); drawBranch(N); break;
      case TrackType.T_EAST: drawStraight(N, S); drawBranch(W); break;
      case TrackType.T_WEST: drawStraight(N, S); drawBranch(E); break;
      case TrackType.TERMINUS_N: case TrackType.TERMINUS_S: drawStraight(N, S); break;
      case TrackType.TERMINUS_E: case TrackType.TERMINUS_W: drawStraight(E, W); break;
      case TrackType.SWITCH_LEFT: drawStraight(N, S); drawBranch(W); break;
      case TrackType.SWITCH_RIGHT: drawStraight(N, S); drawBranch(E); break;
    }

    ctx.restore();
  },

  drawTrain(ctx, x, y, heading, zoom, color, _locomotiveName) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    const w = 22 * zoom;
    const h = 11 * zoom;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(zoom * 2, h / 2 + zoom * 2, w * 0.5, h * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body (rounded rect approximation)
    ctx.fillStyle = color;
    const r = zoom * 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + r, -h / 2);
    ctx.lineTo(w / 2 - r, -h / 2);
    ctx.arcTo(w / 2, -h / 2, w / 2, -h / 2 + r, r);
    ctx.lineTo(w / 2, h / 2 - r);
    ctx.arcTo(w / 2, h / 2, w / 2 - r, h / 2, r);
    ctx.lineTo(-w / 2 + r, h / 2);
    ctx.arcTo(-w / 2, h / 2, -w / 2, h / 2 - r, r);
    ctx.lineTo(-w / 2, -h / 2 + r);
    ctx.arcTo(-w / 2, -h / 2, -w / 2 + r, -h / 2, r);
    ctx.closePath();
    ctx.fill();

    // Roof highlight
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(-w / 2 + zoom * 2, -h / 2 + zoom, w - zoom * 4, zoom * 2);

    // Cabin (darker)
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-w / 2 + zoom, -h / 2 + zoom, w * 0.3, h - zoom * 2);

    // Smokestack
    ctx.fillStyle = '#444';
    ctx.fillRect(w / 2 - zoom * 5, -h / 2 - zoom * 5, zoom * 3, zoom * 5);
    // Smoke puff
    ctx.fillStyle = 'rgba(200,200,200,0.4)';
    ctx.beginPath();
    ctx.arc(w / 2 - zoom * 3.5, -h / 2 - zoom * 7, zoom * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#333';
    const wheelR = zoom * 2.5;
    for (const wx of [-w * 0.3, 0, w * 0.3]) {
      for (const wy of [-h / 2, h / 2]) {
        ctx.beginPath();
        ctx.arc(wx, wy, wheelR, 0, Math.PI * 2);
        ctx.fill();
        // Hub
        ctx.fillStyle = '#666';
        ctx.beginPath();
        ctx.arc(wx, wy, wheelR * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#333';
      }
    }

    ctx.restore();
  },

  drawTrainCar(ctx, x, y, heading, zoom, color, carType) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    const w = 18 * zoom;
    const h = 9 * zoom;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(zoom * 2, h / 2 + zoom * 2, w * 0.45, h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    const carColors: Partial<Record<CarType, string>> = {
      [CarType.PASSENGER]:    '#5C6BC0',
      [CarType.MAIL]:         '#FFA726',
      [CarType.FREIGHT]:      '#8D6E63',
      [CarType.COAL_CAR]:     '#424242',
      [CarType.TANKER]:       '#78909C',
      [CarType.LIVESTOCK]:    '#A1887F',
      [CarType.REFRIGERATED]: '#B3E5FC',
      [CarType.FLATBED]:      '#6D4C41',
    };

    // Body
    ctx.fillStyle = carColors[carType] || color;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Top highlight
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(-w / 2, -h / 2, w, zoom * 2);

    // Side detail (darker bottom)
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(-w / 2, h / 2 - zoom * 2, w, zoom * 2);

    // Tanker: draw as cylinder
    if (carType === CarType.TANKER) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.4, h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wheels
    ctx.fillStyle = '#333';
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

  drawStation(ctx, station, sx, sy, zoom) {
    const scale = station.type === StationType.TERMINAL ? 1.4
                : station.type === StationType.STATION ? 1.0 : 0.7;

    const bw = HALF_TILE_W * zoom * 0.9 * scale;
    const bd = HALF_TILE_H * zoom * 0.4 * scale;
    const bh = zoom * 12 * scale;

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(sx + zoom * 3, sy + bd + zoom * 2, bw * 0.8, bd * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D building box
    isoBox(ctx, sx, sy, bw * 2, bd * 2, bh, '#BDBDBD', '#9E9E9E', '#757575');

    // Roof
    isoBox(ctx, sx, sy - bh * 0.05, bw * 2.2, bd * 2.2, zoom * 3, '#5D4037', '#4E342E', '#3E2723');

    // Sign
    ctx.fillStyle = '#FFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = zoom;
    ctx.font = `bold ${Math.max(9, 11 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeText(station.name, sx, sy - bh - zoom * 5);
    ctx.fillText(station.name, sx, sy - bh - zoom * 5);
  },

  drawIndustry(ctx, industry, sx, sy, zoom) {
    const s = zoom * 10;

    const isMine = [IndustryType.COAL_MINE, IndustryType.IRON_MINE, IndustryType.QUARRY].includes(industry.type);
    const isFarm = [IndustryType.FARM, IndustryType.RANCH].includes(industry.type);
    const isOil = industry.type === IndustryType.OIL_WELL;

    // Drop shadow for all
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(sx + zoom * 3, sy + zoom * 2, s * 1.5, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isMine) {
      isoBox(ctx, sx, sy, s * 2, s, s * 0.8, '#8D6E63', '#795548', '#5D4037');
      // Headframe
      ctx.strokeStyle = '#555';
      ctx.lineWidth = zoom * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - s * 3);
      ctx.lineTo(sx - s * 0.8, sy);
      ctx.moveTo(sx, sy - s * 3);
      ctx.lineTo(sx + s * 0.8, sy);
      ctx.moveTo(sx - s * 0.5, sy - s);
      ctx.lineTo(sx + s * 0.5, sy - s);
      ctx.stroke();
    } else if (isFarm) {
      isoBox(ctx, sx, sy, s * 2.4, s * 1.2, s * 1.5, '#E53935', '#C62828', '#B71C1C');
      // Barn roof peak
      ctx.fillStyle = '#8B0000';
      ctx.beginPath();
      ctx.moveTo(sx - s * 1.4, sy - s * 1.5);
      ctx.lineTo(sx, sy - s * 2.5);
      ctx.lineTo(sx + s * 1.4, sy - s * 1.5);
      ctx.closePath();
      ctx.fill();
      // Silo
      isoBox(ctx, sx + s * 1.5, sy, s * 0.5, s * 0.5, s * 1.8, '#BDBDBD', '#9E9E9E', '#757575');
    } else if (isOil) {
      // Derrick with 3D feel
      ctx.strokeStyle = '#444';
      ctx.lineWidth = zoom * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - s * 3.5);
      ctx.lineTo(sx - s * 0.8, sy);
      ctx.moveTo(sx, sy - s * 3.5);
      ctx.lineTo(sx + s * 0.8, sy);
      ctx.stroke();
      // Cross braces
      ctx.lineWidth = zoom;
      ctx.beginPath();
      ctx.moveTo(sx - s * 0.6, sy - s);
      ctx.lineTo(sx + s * 0.6, sy - s);
      ctx.moveTo(sx - s * 0.4, sy - s * 2);
      ctx.lineTo(sx + s * 0.4, sy - s * 2);
      ctx.stroke();
    } else {
      // Factory with 3D box
      isoBox(ctx, sx, sy, s * 3, s * 1.5, s * 1.2, '#9E9E9E', '#757575', '#616161');
      // Smokestack
      isoBox(ctx, sx + s * 0.8, sy - s * 0.2, s * 0.5, s * 0.5, s * 2.5, '#616161', '#424242', '#333');
      // Smoke
      ctx.fillStyle = 'rgba(180,180,180,0.4)';
      ctx.beginPath();
      ctx.arc(sx + s * 0.8, sy - s * 3.2, s * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,180,180,0.25)';
      ctx.beginPath();
      ctx.arc(sx + s * 1.1, sy - s * 3.8, s * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Label
    ctx.fillStyle = '#FFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = zoom;
    ctx.font = `${Math.max(8, 9 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.strokeText(industry.name, sx, sy + s * 1);
    ctx.fillText(industry.name, sx, sy + s * 1);
  },

  drawCity(ctx, city, sx, sy, zoom) {
    const buildingCount = city.size === CitySize.VILLAGE ? 3
                        : city.size === CitySize.TOWN ? 6
                        : city.size === CitySize.CITY ? 12 : 20;
    const spread = HALF_TILE_W * zoom * 0.8;
    const maxH = city.size === CitySize.METROPOLIS ? 30 : city.size === CitySize.CITY ? 22 : 14;

    // City-wide ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, spread, spread * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sort buildings by y position (back to front)
    const buildings: Array<{ x: number; y: number; w: number; d: number; h: number; hue: number }> = [];
    for (let i = 0; i < buildingCount; i++) {
      buildings.push({
        x: sx + (hash(i * 59, city.population) - 0.5) * spread * 2,
        y: sy + (hash(i * 71, city.population) - 0.5) * spread * 0.8,
        w: zoom * (6 + hash(i * 37, city.population) * 8),
        d: zoom * (4 + hash(i * 43, city.population) * 4),
        h: zoom * (5 + hash(i * 13, city.population) * maxH),
        hue: 200 + hash(i, 0) * 40,
      });
    }
    buildings.sort((a, b) => a.y - b.y);

    for (const b of buildings) {
      const light = 60 + hash(b.x | 0, b.y | 0) * 15;
      isoBox(
        ctx,
        b.x, b.y,
        b.w, b.d, b.h,
        `hsl(${b.hue}, 12%, ${light + 10}%)`,
        `hsl(${b.hue}, 12%, ${light - 5}%)`,
        `hsl(${b.hue}, 12%, ${light - 15}%)`
      );
    }

    // City name
    ctx.fillStyle = '#FFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = zoom * 2.5;
    ctx.font = `bold ${Math.max(11, 13 * zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.strokeText(city.name, sx, sy + spread * 0.5);
    ctx.fillText(city.name, sx, sy + spread * 0.5);
  },

  drawSelectionHighlight(ctx, sx, sy, zoom) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;

    // Glow
    isoPath(ctx, sx, sy, hw + zoom * 2, hh + zoom);
    ctx.fillStyle = 'rgba(255,235,59,0.08)';
    ctx.fill();

    isoPath(ctx, sx, sy, hw, hh);
    ctx.strokeStyle = '#FFEB3B';
    ctx.lineWidth = zoom * 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,235,59,0.12)';
    ctx.fill();
  },

  drawTrackPreview(ctx, sx, sy, zoom, valid) {
    const hw = HALF_TILE_W * zoom;
    const hh = HALF_TILE_H * zoom;

    isoPath(ctx, sx, sy, hw, hh);
    ctx.fillStyle = valid ? 'rgba(76,175,80,0.25)' : 'rgba(244,67,54,0.25)';
    ctx.fill();
    ctx.strokeStyle = valid ? '#66BB6A' : '#EF5350';
    ctx.lineWidth = zoom * 2;
    ctx.setLineDash([zoom * 3, zoom * 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  },
};
