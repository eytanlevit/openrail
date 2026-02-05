import { Tile } from '@/engine/types/grid';
import { TrackPiece } from '@/engine/types/track';
import { CarType } from '@/engine/types/train';
import { Station } from '@/engine/types/station';
import { Industry } from '@/engine/types/economy';
import { City } from '@/engine/types/economy';

export interface RenderStyle {
  name: string;
  drawTerrainTile(ctx: CanvasRenderingContext2D, tile: Tile, screenX: number, screenY: number, zoom: number): void;
  drawTrackPiece(ctx: CanvasRenderingContext2D, track: TrackPiece, screenX: number, screenY: number, zoom: number): void;
  drawTrain(ctx: CanvasRenderingContext2D, x: number, y: number, heading: number, zoom: number, color: string, locomotiveName: string): void;
  drawTrainCar(ctx: CanvasRenderingContext2D, x: number, y: number, heading: number, zoom: number, color: string, carType: CarType): void;
  drawStation(ctx: CanvasRenderingContext2D, station: Station, screenX: number, screenY: number, zoom: number): void;
  drawIndustry(ctx: CanvasRenderingContext2D, industry: Industry, screenX: number, screenY: number, zoom: number): void;
  drawCity(ctx: CanvasRenderingContext2D, city: City, screenX: number, screenY: number, zoom: number): void;
  drawSelectionHighlight(ctx: CanvasRenderingContext2D, screenX: number, screenY: number, zoom: number): void;
  drawTrackPreview(ctx: CanvasRenderingContext2D, screenX: number, screenY: number, zoom: number, valid: boolean): void;
}
