import type Phaser from 'phaser';
import { DELTA } from '../sim/grid';
import { exitSides, isTwoWay, openSides } from '../sim/pieces';
import type { Building, CellFlow, Dir, NetworkId, Piece, Source } from '../sim/types';
import { EDGE, HALF_H, HALF_W, local, STEP, toward, type Point } from './iso';

/** Everything here draws simple original shapes around (0, 0), the centre of a tile. */
type G = Phaser.GameObjects.Graphics;

const INK = 0x24404a;
const FLUID = {
  clean: { fill: 0x2b8ae2, mark: 0xffffff },
  dirty: { fill: 0x9aa232, mark: 0x3d4210 },
  sewage: { fill: 0xb9642a, mark: 0x4a2410 },
};
const CASING = {
  water: { outline: 0x4c7488, inside: 0xe6f1f6 },
  sewage: { outline: 0x5b3420, inside: 0xe2c3a4 },
};

function poly(g: G, colour: number, points: Point[], alpha = 1) {
  g.fillStyle(colour, alpha);
  g.fillPoints(points, true);
}

function segment(g: G, colour: number, w: number, a: Point, b: Point) {
  g.lineStyle(w, colour, 1);
  g.lineBetween(a.x, a.y, b.x, b.y);
  g.fillStyle(colour, 1);
  g.fillCircle(a.x, a.y, w / 2);
  g.fillCircle(b.x, b.y, w / 2);
}

const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** A box standing on the tile. Colours: top, right-hand face, left-hand face. */
function box(g: G, u: number, v: number, z0: number, z1: number, [top, right, left]: [number, number, number]) {
  poly(g, right, [local(u, -v, z0), local(u, v, z0), local(u, v, z1), local(u, -v, z1)]);
  poly(g, left, [local(-u, v, z0), local(u, v, z0), local(u, v, z1), local(-u, v, z1)]);
  poly(g, top, [local(-u, -v, z1), local(u, -v, z1), local(u, v, z1), local(-u, v, z1)]);
}

function cylinder(g: G, r: number, z0: number, z1: number, side: number, top: number) {
  const w = r * HALF_W * 2;
  const h = r * HALF_H * 2;
  g.fillStyle(side, 1);
  g.fillEllipse(0, -z0, w, h);
  g.fillRect(-w / 2, -z1, w, z1 - z0);
  g.fillStyle(top, 1);
  g.fillEllipse(0, -z1, w, h);
}

/** An arrowhead lying flat on the ground, pointing toward a side. */
function arrow(g: G, dir: Dir, far: number, z: number, colour: number, size = 0.13) {
  const [dx, dy] = DELTA[dir];
  const at = (along: number, across: number) =>
    local((dx * far) / 2 + dx * along - dy * across, (dy * far) / 2 + dy * along + dx * across, z);
  const shape = (s: number) => [at(s, 0), at(-s * 0.7, s), at(-s * 0.7, -s)];
  poly(g, INK, shape(size * 1.45));
  poly(g, colour, shape(size));
}

// ---------------------------------------------------------------- ground

export function drawGround(
  g: G, x: number, y: number, height: number, dropRight: number, dropLeft: number,
) {
  const odd = (x + y) % 2 === 0;
  const top = height ? (odd ? 0xd3dc8c : 0xc9d481) : odd ? 0x9fd08a : 0x95c880;
  const face = (steps: number) => (steps < 0 ? EDGE + height * STEP : steps * STEP);
  const right = { x: HALF_W, y: 0 };
  const left = { x: -HALF_W, y: 0 };
  const front = { x: 0, y: HALF_H };
  const down = (p: Point, by: number) => ({ x: p.x, y: p.y + by });
  if (dropRight) {
    const d = face(dropRight);
    poly(g, 0x9a6f4a, [right, front, down(front, d), down(right, d)]);
    poly(g, 0x7fae62, [right, front, down(front, 5), down(right, 5)]);
  }
  if (dropLeft) {
    const d = face(dropLeft);
    poly(g, 0xb98a5e, [left, front, down(front, d), down(left, d)]);
    poly(g, 0x8fbd6f, [left, front, down(front, 5), down(left, 5)]);
  }
  poly(g, top, [{ x: 0, y: -HALF_H }, right, front, left]);
  g.lineStyle(1, 0x4d7a45, 0.28);
  g.strokePoints([{ x: 0, y: -HALF_H }, right, front, left], true);
}

export function drawTileOutline(g: G, colour: number, alpha = 0.35) {
  const points = [{ x: 0, y: -HALF_H }, { x: HALF_W, y: 0 }, { x: 0, y: HALF_H }, { x: -HALF_W, y: 0 }];
  poly(g, colour, points, alpha);
  g.lineStyle(2.5, colour, 1);
  g.strokePoints(points, true);
}

export function drawTree(g: G) {
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(0, 2, 40, 18);
  g.fillStyle(0x7a5236, 1);
  g.fillRect(-3, -14, 6, 15);
  g.fillStyle(0x3f8a5b, 1);
  g.fillCircle(0, -26, 16);
  g.fillStyle(0x56a56f, 1);
  g.fillCircle(-4, -31, 10);
}

export function drawRock(g: G) {
  g.fillStyle(0x000000, 0.12);
  g.fillEllipse(0, 3, 46, 20);
  poly(g, 0x8d979c, [{ x: -20, y: 2 }, { x: -13, y: -14 }, { x: 3, y: -19 }, { x: 18, y: -6 }, { x: 19, y: 4 }, { x: 0, y: 10 }]);
  poly(g, 0xb5bec2, [{ x: -13, y: -14 }, { x: 3, y: -19 }, { x: 8, y: -8 }, { x: -6, y: -4 }]);
}

// ---------------------------------------------------------------- pipes

export interface FlowView {
  cell: CellFlow;
  /** 0 empty, 0.5 filled to the middle, 1 full. */
  fill: number;
  /** Seconds, for moving patterns. */
  time: number;
}

function pattern(g: G, style: 'clean' | 'dirty' | 'sewage', at: Point, a: Point, b: Point) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const { mark } = FLUID[style];
  if (style === 'dirty') {
    g.fillStyle(mark, 1);
    g.fillCircle(at.x - uy * 1.6, at.y + ux * 1.6, 1.9);
    g.fillCircle(at.x + ux * 4 + uy * 2, at.y + uy * 4 - ux * 2, 1.3);
  } else if (style === 'sewage') {
    g.lineStyle(3, mark, 1);
    g.lineBetween(at.x - uy * 4.5, at.y + ux * 4.5, at.x + uy * 4.5, at.y - ux * 4.5);
  } else {
    g.lineStyle(2, mark, 1);
    g.beginPath();
    g.moveTo(at.x - ux * 3 - uy * 3.4, at.y - uy * 3 + ux * 3.4);
    g.lineTo(at.x + ux * 1.5, at.y + uy * 1.5);
    g.lineTo(at.x - ux * 3 + uy * 3.4, at.y - uy * 3 - ux * 3.4);
    g.strokePath();
  }
}

const CENTRE: Point = { x: 0, y: 0 };

/** One pipe piece. `capped` lists the openings with nothing attached. */
export function drawPiece(g: G, piece: Piece, net: NetworkId, capped: Dir[], flow?: FlowView) {
  const casing = CASING[net];
  const twoWay = isTwoWay(piece.kind);
  const reach = (d: Dir) => toward(d, !twoWay && capped.includes(d) ? 0.62 : 1);
  const sides = openSides(piece);
  for (const d of sides) segment(g, casing.outline, 14, CENTRE, reach(d));
  for (const d of sides) segment(g, casing.inside, 9, CENTRE, reach(d));

  if (!flow && net === 'sewage') {
    // Bands mark sewage pipes even when they are empty.
    for (const d of sides) for (const t of [0.35, 0.8]) pattern(g, 'sewage', mix(CENTRE, reach(d), t), CENTRE, reach(d));
  }
  if (flow && flow.cell.flowIn > 0) {
    const { cell, fill } = flow;
    const style = (dirty: boolean) => (net === 'sewage' ? 'sewage' : dirty ? 'dirty' : 'clean');
    const runs = [
      ...cell.ins.map((d) => ({ a: reach(d), b: CENTRE, from: 0, look: style(cell.dirtyIn) }) as const),
      ...cell.outs.map((d) => ({ a: CENTRE, b: reach(d), from: 0.5, look: style(cell.dirtyOut) }) as const),
    ];
    for (const r of runs) {
      const t = Math.min(1, (fill - r.from) * 2);
      if (t > 0) segment(g, FLUID[r.look].fill, 9, r.a, mix(r.a, r.b, t));
    }
    for (const r of runs) {
      for (let k = 0; k < 4; k++) {
        const s = (k / 4 + flow.time * 0.55) % 1;
        const t = (s - r.from) * 2;
        if (s <= fill && t >= 0 && t < 1) pattern(g, r.look, mix(r.a, r.b, t), r.a, r.b);
      }
    }
  }

  if (twoWay) return;
  const out = exitSides(piece);
  switch (piece.kind) {
    case 'splitter':
      box(g, 0.17, 0.17, 0, 11, [0x7cc4f5, 0x2f6d9e, 0x3f86bd]);
      for (const d of out) arrow(g, d, capped.includes(d) ? 0.5 : 0.68, 5, 0xffffff, 0.1);
      break;
    case 'merger':
      cylinder(g, 0.21, 0, 11, net === 'sewage' ? 0x7d4726 : 0x2c7f83, net === 'sewage' ? 0xd99a63 : 0x7fd3cf);
      arrow(g, out[0], 0.7, 5, 0xffe08a, 0.14);
      break;
    case 'filter': {
      box(g, 0.25, 0.25, 0, 24, [0xf7fbf4, 0xb9d3bf, 0xd9e9d9]);
      g.lineStyle(1.5, 0x3f8a5b, 1);
      for (const t of [-0.12, 0, 0.12]) {
        const [a, b, c, d] = [local(t, -0.25, 24), local(t, 0.25, 24), local(-0.25, t, 24), local(0.25, t, 24)];
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineBetween(c.x, c.y, d.x, d.y);
      }
      arrow(g, out[0], 0.76, 5, 0x8be0a4, 0.12);
      break;
    }
    case 'pump':
      cylinder(g, 0.24, 0, 22, 0xd9702e, 0xf6a65b);
      g.lineStyle(3, 0xffffff, 1);
      for (const z of [7, 13]) {
        g.beginPath();
        g.moveTo(-6, -z + 8);
        g.lineTo(0, -z + 2);
        g.lineTo(6, -z + 8);
        g.strokePath();
      }
      arrow(g, out[0], 0.76, 5, 0xffe08a, 0.13);
      break;
  }
}

/** The pipe that climbs a cliff face, drawn with the tile at the top. */
export function drawRiser(g: G, dir: Dir, net: NetworkId, look?: 'clean' | 'dirty' | 'sewage') {
  const top = toward(dir, 1);
  const bottom = { x: top.x, y: top.y + STEP };
  segment(g, CASING[net].outline, 14, top, bottom);
  segment(g, look ? FLUID[look].fill : CASING[net].inside, 9, top, bottom);
  if (net === 'sewage') for (const t of [0.3, 0.7]) pattern(g, 'sewage', mix(top, bottom, t), top, bottom);
}

/** Dashes on the grass showing where a sewage pipe is buried. */
export function drawBuriedMark(g: G, piece: Piece) {
  g.lineStyle(3, 0x7d4726, 0.75);
  for (const d of openSides(piece)) {
    for (const [a, b] of [[0.18, 0.42], [0.64, 0.88]]) {
      const p = toward(d, a);
      const q = toward(d, b);
      g.lineBetween(p.x, p.y, q.x, q.y);
    }
  }
}

// ---------------------------------------------------------------- town

function gable(g: G, u: number, v: number, z: number, rise: number, light: number, dark: number, wall: number) {
  const over = 0.04;
  const [a, b] = [u + over, v + over];
  poly(g, wall, [local(u, -v, z), local(u, v, z), local(u, 0, z + rise)]);
  poly(g, dark, [local(-a, -b, z - 1), local(a, -b, z - 1), local(a, 0, z + rise), local(-a, 0, z + rise)]);
  poly(g, light, [local(-a, b, z - 1), local(a, b, z - 1), local(a, 0, z + rise), local(-a, 0, z + rise)]);
}

/** A window or door on the left-hand (v) face. */
function panelLeft(g: G, v: number, u0: number, u1: number, z0: number, z1: number, colour: number) {
  poly(g, colour, [local(u0, v, z0), local(u1, v, z0), local(u1, v, z1), local(u0, v, z1)]);
}
function panelRight(g: G, u: number, v0: number, v1: number, z0: number, z1: number, colour: number) {
  poly(g, colour, [local(u, v0, z0), local(u, v1, z0), local(u, v1, z1), local(u, v0, z1)]);
}

export function drawBuilding(g: G, look: Building['look']) {
  g.fillStyle(0x000000, 0.13);
  g.fillEllipse(0, 3, 62, 30);
  const glass = 0x9fd6ee;
  switch (look) {
    case 'cottage':
      box(g, 0.27, 0.25, 0, 19, [0xffffff, 0xd9c6ae, 0xf5e6cf]);
      panelLeft(g, 0.25, -0.05, 0.08, 0, 13, 0x7b4b32);
      panelLeft(g, 0.25, -0.21, -0.1, 7, 14, glass);
      panelRight(g, 0.27, -0.07, 0.07, 7, 14, glass);
      gable(g, 0.27, 0.25, 19, 14, 0xe0644f, 0xb94a3a, 0xd9c6ae);
      break;
    case 'townhouse':
      box(g, 0.29, 0.25, 0, 28, [0xffffff, 0xc7b4d6, 0xe6d8ef]);
      panelLeft(g, 0.25, -0.22, -0.1, 0, 12, 0x4d5f91);
      for (const [a, b, z] of [[0.02, 0.12, 4], [0.02, 0.12, 17], [-0.21, -0.11, 17], [0.16, 0.24, 17]]) panelLeft(g, 0.25, a, b, z, z + 7, glass);
      for (const z of [5, 17]) panelRight(g, 0.29, -0.07, 0.07, z, z + 7, glass);
      gable(g, 0.29, 0.25, 28, 12, 0x5c74b0, 0x445a92, 0xc7b4d6);
      break;
    case 'school':
      box(g, 0.36, 0.3, 0, 21, [0xf2c879, 0xcf7f4e, 0xe9a067]);
      box(g, 0.13, 0.12, 21, 33, [0xfbe3b4, 0xcf7f4e, 0xe9a067]);
      panelLeft(g, 0.3, -0.06, 0.06, 0, 13, 0x6d3f2b);
      for (const u of [-0.3, -0.18, 0.12, 0.24]) panelLeft(g, 0.3, u, u + 0.08, 7, 15, glass);
      for (const v of [-0.2, -0.04, 0.12]) panelRight(g, 0.36, v, v + 0.09, 7, 15, glass);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(4, -29, 3.6);
      g.lineStyle(2, INK, 1);
      g.lineBetween(0, -33, 0, -50);
      poly(g, 0xe0644f, [{ x: 0, y: -50 }, { x: 13, y: -46 }, { x: 0, y: -42 }]);
      break;
    case 'cafe':
      box(g, 0.31, 0.29, 0, 22, [0x8fc7b7, 0x4f9c8b, 0xf6efe0]);
      panelRight(g, 0.31, -0.2, 0.2, 5, 14, glass);
      panelLeft(g, 0.29, 0.08, 0.2, 0, 13, 0x4f9c8b);
      panelLeft(g, 0.29, -0.24, 0.02, 4, 13, glass);
      for (let i = 0; i < 6; i++) {
        const u0 = -0.31 + i * 0.1033;
        poly(g, i % 2 ? 0xffffff : 0xe0644f, [local(u0, 0.29, 20), local(u0 + 0.1033, 0.29, 20), local(u0 + 0.1033, 0.4, 13), local(u0, 0.4, 13)]);
      }
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(-7, -36, 13, 11, 3);
      g.lineStyle(2.5, 0xffffff, 1);
      g.strokeCircle(8, -31, 3.5);
      break;
  }
}

export function drawSource(g: G, source: Source) {
  const fluid = source.dirty ? FLUID.dirty : FLUID.clean;
  const spout = toward(source.facing, 1);
  segment(g, CASING.water.outline, 16, CENTRE, spout);
  segment(g, fluid.fill, 9, CENTRE, spout);
  g.fillStyle(0x8d979c, 1);
  g.fillEllipse(0, 2, 60, 32);
  g.fillStyle(0xb5bec2, 1);
  g.fillEllipse(0, -1, 60, 31);
  g.fillStyle(fluid.fill, 1);
  g.fillEllipse(0, -1, 48, 23);
  if (source.dirty) {
    g.fillStyle(fluid.mark, 1);
    for (const [x, y] of [[-13, -2], [-4, 4], [5, -5], [13, 1], [-3, -7], [6, 5]]) g.fillCircle(x, y, 2);
  } else {
    g.lineStyle(2, 0xffffff, 0.9);
    g.strokeEllipse(0, -1, 30, 13);
    g.strokeEllipse(0, -1, 12, 5);
  }
  arrow(g, source.facing, 0.86, 3, 0xffffff, 0.12);
}

export function drawOutlet(g: G, facing: Dir) {
  g.fillStyle(0x000000, 0.13);
  g.fillEllipse(0, 3, 66, 32);
  const mouth = toward(facing, 1);
  segment(g, CASING.sewage.outline, 17, CENTRE, mouth);
  segment(g, FLUID.sewage.fill, 11, CENTRE, mouth);
  for (const t of [0.7, 0.85, 1]) pattern(g, 'sewage', mix(CENTRE, mouth, t), CENTRE, mouth);
  box(g, 0.3, 0.3, 0, 15, [0xa7b1b5, 0x6d797f, 0x87949a]);
  g.fillStyle(CASING.sewage.outline, 1);
  g.fillEllipse(0, -15, 40, 20);
  g.fillStyle(FLUID.sewage.fill, 1);
  g.fillEllipse(0, -15, 32, 15);
  g.lineStyle(2.5, FLUID.sewage.mark, 1);
  g.lineBetween(-10, -18, 2, -11);
  g.lineBetween(-2, -20, 10, -13);
}

// ---------------------------------------------------------------- signs

/** A white label with a droplet; the number is added as text beside it. */
export function drawTag(g: G, look: 'clean' | 'dirty' | 'sewage', w: number) {
  g.fillStyle(INK, 1);
  g.fillRoundedRect(-w / 2 - 2, -12, w + 4, 24, 12);
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(-w / 2, -10, w, 20, 10);
  const x = -w / 2 + 11;
  g.fillStyle(FLUID[look].fill, 1);
  g.fillCircle(x, 2, 5);
  g.fillTriangle(x - 4.6, 0, x + 4.6, 0, x, -8);
  if (look === 'dirty') {
    g.fillStyle(FLUID.dirty.mark, 1);
    g.fillCircle(x - 1.5, 1, 1.2);
    g.fillCircle(x + 1.8, 3, 1.2);
  }
}

export function drawFace(g: G, happy: boolean) {
  g.fillStyle(INK, 1);
  g.fillCircle(0, 0, 17);
  g.fillStyle(happy ? 0x8fe08a : 0xffb36b, 1);
  g.fillCircle(0, 0, 14.5);
  g.fillStyle(INK, 1);
  g.fillCircle(-5, -3, 2.1);
  g.fillCircle(5, -3, 2.1);
  g.lineStyle(2.6, INK, 1);
  g.beginPath();
  if (happy) g.arc(0, 1, 7, Math.PI * 0.12, Math.PI * 0.88);
  else g.arc(0, 10, 6.5, Math.PI * 1.15, Math.PI * 1.85);
  g.strokePath();
}

export function drawWarning(g: G, puddle: 'clean' | 'dirty' | 'sewage' | null) {
  if (puddle) {
    g.fillStyle(FLUID[puddle].fill, 0.75);
    g.fillEllipse(0, 2, 30, 14);
    g.fillEllipse(11, 6, 14, 7);
  }
  g.fillStyle(INK, 1);
  g.fillTriangle(-14, -8, 14, -8, 0, -34);
  g.fillStyle(0xffd34d, 1);
  g.fillTriangle(-10, -10.5, 10, -10.5, 0, -29);
  g.fillStyle(INK, 1);
  g.fillRect(-1.4, -23, 2.8, 7);
  g.fillCircle(0, -13.4, 1.6);
}
