import type { Dir, Layout, NetworkLayout, PieceKind } from '../src/sim/types';

/**
 * One worked solution per stage: "x,y piece direction", where the direction is
 * n/e/s/w. For one-way pieces it is where the flow leaves. Straight pipes use
 * "ns" or "ew", corners name the two sides they join.
 */
const DIRECTION: Record<string, Dir> = { n: 0, e: 1, s: 2, w: 3, ns: 0, ew: 1, ne: 0, es: 1, sw: 2, nw: 3 };

export function pipes(list: string): NetworkLayout {
  const out: NetworkLayout = {};
  for (const line of list.trim().split('\n')) {
    const [at, kind, dir] = line.trim().split(/\s+/);
    if (out[at] || !(dir in DIRECTION)) throw new Error(`Bad solution line: ${line}`);
    out[at] = { kind: kind as PieceKind, rot: DIRECTION[dir] };
  }
  return out;
}

const spring = `
  1,2 straight ew
  2,2 straight ew
  3,2 splitter e`;

const stage1: Layout = {
  water: pipes(`${spring}
    4,2 corner sw
    4,3 straight ns
    4,4 straight ns
    4,5 corner ne`),
  sewage: pipes(`
    3,4 straight ns
    4,5 straight ew
    3,5 merger w
    2,5 straight ew
    1,5 straight ew`),
};

const hill = `${spring}
  4,2 corner sw
  4,3 straight ns
  4,4 splitter s
  4,5 corner ne
  5,4 straight ew
  6,4 corner nw
  6,3 straight ns
  6,2 pump n`;

const stage2: Layout = {
  water: pipes(hill),
  sewage: pipes(`
    6,2 straight ns
    6,3 straight ns
    6,4 corner nw
    5,4 straight ew
    4,4 corner es
    4,5 merger w
    3,4 straight ns
    3,5 merger w
    2,5 straight ew
    1,5 straight ew`),
};

const stage3: Layout = {
  water: pipes(`${hill}
    8,7 filter n
    8,6 splitter n
    8,5 straight ns
    8,4 straight ns
    8,3 straight ns
    8,2 pump n
    7,6 straight ew
    6,6 straight ew
    5,6 corner es`),
  sewage: pipes(`
    7,1 corner es
    7,2 corner nw
    6,2 merger s
    6,3 straight ns
    6,4 corner nw
    5,4 straight ew
    4,4 corner es
    4,5 merger w
    3,4 straight ns
    3,5 merger w
    2,5 straight ew
    1,5 straight ew
    4,7 straight ew
    3,7 corner ne
    3,6 straight ns`),
};

export const SOLUTIONS: Record<string, Layout> = { 'stage-1': stage1, 'stage-2': stage2, 'stage-3': stage3 };
