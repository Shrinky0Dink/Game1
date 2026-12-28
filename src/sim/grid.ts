import type { Building, Dir, Level, Outlet, Source } from './types';

export const DELTA: Record<Dir, readonly [number, number]> = {
  0: [0, -1],
  1: [1, 0],
  2: [0, 1],
  3: [-1, 0],
};
export const DIRS: readonly Dir[] = [0, 1, 2, 3];

export const key = (x: number, y: number) => `${x},${y}`;
export const parseKey = (k: string): [number, number] => {
  const [x, y] = k.split(',').map(Number);
  return [x, y];
};

export const width = (level: Level) => level.map[0].length;
export const depth = (level: Level) => level.map.length;
export const inside = (level: Level, x: number, y: number) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width(level) && y < depth(level);

export const heightAt = (level: Level, x: number, y: number): number =>
  inside(level, x, y) && '1TR'.includes(level.map[y][x]) ? 1 : 0;

export type Scenery = 'tree' | 'rock';
export function sceneryAt(level: Level, x: number, y: number): Scenery | null {
  const c = level.map[y]?.[x];
  if (c === 't' || c === 'T') return 'tree';
  if (c === 'r' || c === 'R') return 'rock';
  return null;
}

const at = <T extends { x: number; y: number }>(list: T[], x: number, y: number): T | undefined =>
  list.find((i) => i.x === x && i.y === y);
export const buildingAt = (l: Level, x: number, y: number): Building | undefined => at(l.buildings, x, y);
export const sourceAt = (l: Level, x: number, y: number): Source | undefined => at(l.sources, x, y);
export const outletAt = (l: Level, x: number, y: number): Outlet | undefined => at(l.outlets, x, y);

/** Can the player put pipes on this tile? */
export const canBuild = (l: Level, x: number, y: number) =>
  inside(l, x, y) &&
  !sceneryAt(l, x, y) &&
  !buildingAt(l, x, y) &&
  !sourceAt(l, x, y) &&
  !outletAt(l, x, y);
