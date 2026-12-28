import { DELTA } from '../sim/grid';
import type { Dir } from '../sim/types';

/** Half the width and height of one ground tile, in world pixels. */
export const HALF_W = 40;
export const HALF_H = 20;
/** How tall one step of ground is, and how thick the edge of the town is. */
export const STEP = 26;
export const EDGE = 30;
/** How far below the surface the sewage pipes are drawn. */
export const SEWER_DROP = 11;

export interface Point {
  x: number;
  y: number;
}

/** Centre of a tile's surface, in world pixels. */
export const project = (x: number, y: number, height: number): Point => ({
  x: (x - y) * HALF_W,
  y: (x + y) * HALF_H - height * STEP,
});

/** A point inside a tile: u and v run from -0.5 to 0.5 along x and y; z is pixels up. */
export const local = (u: number, v: number, z = 0): Point => ({
  x: (u - v) * HALF_W,
  y: (u + v) * HALF_H - z,
});

/** A point `far` of the way (0 centre, 1 edge) toward one side of the tile. */
export const toward = (dir: Dir, far: number, z = 0): Point =>
  local((DELTA[dir][0] * far) / 2, (DELTA[dir][1] * far) / 2, z);
