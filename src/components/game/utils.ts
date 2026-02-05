import { HALF_TILE_W, HALF_TILE_H, ELEVATION_HEIGHT, TILE_WIDTH, TILE_HEIGHT } from './constants';

/**
 * Convert grid coordinates to isometric screen position.
 * The result is in "world" coordinates (before camera/zoom transform).
 */
export function gridToScreen(
  gx: number,
  gy: number,
  elevation: number = 0
): { x: number; y: number } {
  return {
    x: (gx - gy) * HALF_TILE_W,
    y: (gx + gy) * HALF_TILE_H - elevation * ELEVATION_HEIGHT,
  };
}

/**
 * Convert screen (canvas pixel) coordinates back to grid coordinates,
 * accounting for camera offset and zoom.
 */
export function screenToGrid(
  screenX: number,
  screenY: number,
  cameraX: number,
  cameraY: number,
  zoom: number
): { x: number; y: number } {
  // Reverse camera and zoom transform to get world coordinates
  const worldX = (screenX - cameraX) / zoom;
  const worldY = (screenY - cameraY) / zoom;

  // Inverse of the isometric projection:
  //   sx = (gx - gy) * HALF_TILE_W  =>  gx - gy = sx / HALF_TILE_W
  //   sy = (gx + gy) * HALF_TILE_H  =>  gx + gy = sy / HALF_TILE_H
  const gxMinusGy = worldX / HALF_TILE_W;
  const gxPlusGy = worldY / HALF_TILE_H;

  return {
    x: Math.floor((gxMinusGy + gxPlusGy) / 2),
    y: Math.floor((gxPlusGy - gxMinusGy) / 2),
  };
}

/**
 * Check whether a world-space point falls within the visible canvas area.
 */
export function isInViewport(
  screenX: number,
  screenY: number,
  canvasW: number,
  canvasH: number,
  cameraX: number,
  cameraY: number,
  zoom: number,
  margin: number = TILE_WIDTH
): boolean {
  const px = screenX * zoom + cameraX;
  const py = screenY * zoom + cameraY;
  const m = margin * zoom;
  return px > -m && px < canvasW + m && py > -m && py < canvasH + m;
}

/**
 * Compute the range of grid tiles that could be visible on screen.
 * Returns clamped min/max for both x and y grid axes.
 */
export function getVisibleTileRange(
  canvasW: number,
  canvasH: number,
  cameraX: number,
  cameraY: number,
  zoom: number,
  gridSize: number
): { minX: number; maxX: number; minY: number; maxY: number } {
  // Convert the four canvas corners into grid coordinates
  const corners = [
    screenToGrid(0, 0, cameraX, cameraY, zoom),
    screenToGrid(canvasW, 0, cameraX, cameraY, zoom),
    screenToGrid(0, canvasH, cameraX, cameraY, zoom),
    screenToGrid(canvasW, canvasH, cameraX, cameraY, zoom),
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }

  // Add padding so tiles at the edges aren't clipped
  const pad = 3;
  return {
    minX: Math.max(0, Math.floor(minX) - pad),
    maxX: Math.min(gridSize - 1, Math.ceil(maxX) + pad),
    minY: Math.max(0, Math.floor(minY) - pad),
    maxY: Math.min(gridSize - 1, Math.ceil(maxY) + pad),
  };
}
