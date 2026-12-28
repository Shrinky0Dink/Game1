import { canBuild, DELTA, DIRS, buildingAt, key, outletAt, parseKey, sourceAt } from '../sim/grid';
import { entrySides, exitSides, openSides, opposite, PIECES, turn } from '../sim/pieces';
import type { Dir, Layout, Level, NetworkId, Piece, PieceKind, SimulationResult } from '../sim/types';

export const emptyLayout = (): Layout => ({ water: {}, sewage: {} });
export const cloneLayout = (l: Layout): Layout => structuredClone(l);

export const layoutCost = (l: Layout) =>
  [...Object.values(l.water), ...Object.values(l.sewage)].reduce((sum, p) => sum + PIECES[p.kind].cost, 0);

export function starsFor(level: Level, spent: number): 1 | 2 | 3 {
  return spent <= level.stars.three ? 3 : spent <= level.stars.two ? 2 : 1;
}

/** Drops anything that doesn't fit the level, so old or damaged saves can't break the game. */
export function sanitise(level: Level, raw: unknown): Layout {
  const clean = emptyLayout();
  for (const net of ['water', 'sewage'] as const) {
    const pipes = (raw as Partial<Layout> | null)?.[net];
    if (!pipes || typeof pipes !== 'object') continue;
    for (const [k, p] of Object.entries(pipes)) {
      const [x, y] = parseKey(k);
      if (!canBuild(level, x, y) || key(x, y) !== k) continue;
      if (!p || !level.pieces.includes(p.kind) || !PIECES[p.kind].networks.includes(net)) continue;
      if (![0, 1, 2, 3].includes(p.rot)) continue;
      clean[net][k] = { kind: p.kind, rot: p.rot };
    }
  }
  return layoutCost(clean) <= level.budget ? clean : emptyLayout();
}

/** Turns a new piece so that it lines up with whatever is already around it. */
export function bestRotation(
  level: Level, layout: Layout, net: NetworkId, kind: PieceKind, x: number, y: number, preferred: Dir,
): Dir {
  let best = preferred;
  let bestScore = -Infinity;
  for (const by of [0, 1, 2, 3]) {
    const rot = turn(preferred, by);
    const piece: Piece = { kind, rot };
    let score = 0;
    for (const d of DIRS) {
      const nx = x + DELTA[d][0];
      const ny = y + DELTA[d][1];
      const side = opposite(d);
      const takesIn = entrySides(piece).includes(d);
      const sendsOut = exitSides(piece).includes(d);
      const other = layout[net][key(nx, ny)];
      if (net === 'water' && sourceAt(level, nx, ny)?.facing === side) score += takesIn ? 4 : -2;
      else if (net === 'sewage' && outletAt(level, nx, ny)?.facing === side) score += sendsOut ? 4 : 0;
      else if (other && openSides(other).includes(side)) {
        const fits = (takesIn && exitSides(other).includes(side)) || (sendsOut && entrySides(other).includes(side));
        score += fits ? 3 : takesIn || sendsOut ? -2 : 0;
      } else if (buildingAt(level, nx, ny) && (net === 'water' ? sendsOut : takesIn)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = rot;
    }
  }
  return best;
}

export type EditResult = 'placed' | 'replaced' | 'rotated' | 'deleted' | 'blocked' | 'too-expensive' | 'nothing';

/** The player's pipes for one stage, with undo. No graphics in here. */
export class PipeEditor {
  layout: Layout;
  private history: Layout[] = [];

  constructor(readonly level: Level, start: Layout = emptyLayout()) {
    this.layout = cloneLayout(start);
  }

  get spent() {
    return layoutCost(this.layout);
  }
  get left() {
    return this.level.budget - this.spent;
  }
  get canUndo() {
    return this.history.length > 0;
  }

  /** Click with a pipe tool: place on empty ground, rotate the same kind, swap a different kind. */
  place(net: NetworkId, kind: PieceKind, x: number, y: number, preferred: Dir = 0): EditResult {
    if (!canBuild(this.level, x, y)) return 'blocked';
    const k = key(x, y);
    const old = this.layout[net][k];
    if (old?.kind === kind) return this.rotate(net, x, y);
    const extra = PIECES[kind].cost - (old ? PIECES[old.kind].cost : 0);
    if (extra > this.left) return 'too-expensive';
    this.remember();
    delete this.layout[net][k];
    this.layout[net][k] = { kind, rot: bestRotation(this.level, this.layout, net, kind, x, y, preferred) };
    return old ? 'replaced' : 'placed';
  }

  rotate(net: NetworkId, x: number, y: number): EditResult {
    const piece = this.layout[net][key(x, y)];
    if (!piece) return 'nothing';
    this.remember();
    this.layout[net][key(x, y)] = { kind: piece.kind, rot: turn(piece.rot, 1) };
    return 'rotated';
  }

  remove(net: NetworkId, x: number, y: number): EditResult {
    if (!this.layout[net][key(x, y)]) return 'nothing';
    this.remember();
    delete this.layout[net][key(x, y)];
    return 'deleted';
  }

  /** Swap in a whole layout (used by Restart). Can be undone. */
  reset(to: Layout) {
    this.remember();
    this.layout = cloneLayout(to);
  }

  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.layout = previous;
    return true;
  }

  private remember() {
    this.history.push(cloneLayout(this.layout));
    if (this.history.length > 200) this.history.shift();
  }
}

/** Has the current tutorial step been achieved? */
export function goalReached(level: Level, index: number, layout: Layout, sim: SimulationResult, hasRun: boolean): boolean {
  const goal = level.tutorial[index]?.goal;
  if (!goal) return false;
  switch (goal.type) {
    case 'placed':
      return Object.values(layout[goal.network]).some((p) => p.kind === goal.piece);
    case 'ran':
      return hasRun;
    case 'waterOk':
      return sim.buildings.filter((b) => b.waterOk).length >= goal.buildings;
    case 'sewageOk':
      return sim.buildings.filter((b) => b.sewageOk).length >= goal.buildings;
  }
}
