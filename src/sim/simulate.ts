import { buildingAt, DELTA, DIRS, heightAt, key, outletAt } from './grid';
import { entrySides, exitSides, FILTER_KEEPS, openSides, opposite } from './pieces';
import type {
  BuildingReport,
  CellFlow,
  Dir,
  Layout,
  Level,
  NetworkId,
  NetworkLayout,
  NetworkResult,
  Problem,
  ProblemKind,
  Reason,
  SimulationResult,
} from './types';

const EPSILON = 1e-6;

/** Flow leaving one tile through one side, and what it runs into. */
interface Edge {
  x: number;
  y: number;
  dir: Dir;
  tx: number;
  ty: number;
  step: number;
  end: 'pipe' | 'building' | 'outlet' | ProblemKind;
  flow: number;
  dirty: boolean;
}

/** Where flow enters a network: a water source, or a building's drain. */
interface Emitter {
  x: number;
  y: number;
  dirs: Dir[];
  flow: number;
  dirty: boolean;
}

interface Trace {
  result: NetworkResult;
  /** Edges leaving each tile (including the emitters), keyed by "x,y". */
  edges: Map<string, Edge[]>;
  /** Tiles that never fill because they are in, or behind, a loop. */
  stuck: Set<string>;
}

/**
 * Follows the flow through one network.
 *  1. Walk outward from the emitters to learn which way each pipe runs.
 *  2. Add up the amounts in that order, so mergers wait for all their inputs.
 */
function trace(level: Level, pipes: NetworkLayout, network: NetworkId, emitters: Emitter[]): Trace {
  const cells = new Map<string, CellFlow>();
  const edges = new Map<string, Edge[]>();
  const problems: Problem[] = [];
  const queue: Edge[] = [];

  /** Is there anything at the end of this side for a splitter to feed? */
  const connects = (x: number, y: number, dir: Dir): boolean => {
    const tx = x + DELTA[dir][0];
    const ty = y + DELTA[dir][1];
    if (network === 'water' && buildingAt(level, tx, ty)) return true;
    const piece = pipes[key(tx, ty)];
    return !!piece && openSides(piece).includes(opposite(dir));
  };

  const findEnd = (x: number, y: number, dir: Dir): Edge['end'] => {
    const tx = x + DELTA[dir][0];
    const ty = y + DELTA[dir][1];
    const side = opposite(dir);
    const uphill = heightAt(level, tx, ty) > heightAt(level, x, y);
    const blocked = uphill && pipes[key(x, y)]?.kind !== 'pump';

    if (buildingAt(level, tx, ty)) {
      if (blocked) return 'climb';
      return network === 'water' ? 'building' : 'into-building';
    }
    if (network === 'sewage' && outletAt(level, tx, ty)?.facing === side) return blocked ? 'climb' : 'outlet';

    const piece = pipes[key(tx, ty)];
    if (!piece || !openSides(piece).includes(side)) return 'leak';
    if (blocked) return 'climb';
    if (!entrySides(piece).includes(side)) return 'backwards';
    // A plain pipe that already flows out of this side is being fed from both ends.
    if (cells.get(key(tx, ty))?.outs.includes(side)) return 'clash';
    return 'pipe';
  };

  const send = (x: number, y: number, dir: Dir, step: number) => {
    const edge: Edge = {
      x, y, dir, step,
      tx: x + DELTA[dir][0],
      ty: y + DELTA[dir][1],
      end: 'leak', flow: 0, dirty: false,
    };
    const from = key(x, y);
    edges.set(from, [...(edges.get(from) ?? []), edge]);
    queue.push(edge);
  };

  // --- 1. Directions -------------------------------------------------------
  for (const e of emitters) for (const dir of e.dirs) send(e.x, e.y, dir, 0);

  for (let i = 0; i < queue.length; i++) {
    const edge = queue[i];
    edge.end = findEnd(edge.x, edge.y, edge.dir);
    if (edge.end !== 'pipe') continue;

    const id = key(edge.tx, edge.ty);
    const entry = opposite(edge.dir);
    const existing = cells.get(id);
    if (existing) {
      existing.ins.push(entry); // only a merger can be entered twice
      continue;
    }
    const piece = pipes[id];
    let outs = exitSides(piece).filter((d) => d !== entry);
    if (piece.kind === 'splitter') {
      const used = outs.filter((d) => connects(edge.tx, edge.ty, d));
      outs = used.length ? used : [outs[0]]; // unused outputs are capped
    }
    cells.set(id, {
      x: edge.tx, y: edge.ty, ins: [entry], outs,
      flowIn: 0, flowOut: 0, dirtyIn: false, dirtyOut: false,
      step: edge.step,
    });
    for (const d of outs) send(edge.tx, edge.ty, d, edge.step + 1);
  }

  // --- 2. Amounts ----------------------------------------------------------
  const waitingFor = new Map<string, number>();
  for (const [id, cell] of cells) waitingFor.set(id, cell.ins.length);
  const ready: string[] = [];

  const deliver = (edge: Edge, flow: number, dirty: boolean) => {
    edge.flow = flow;
    edge.dirty = dirty;
    if (edge.end !== 'pipe') return;
    const id = key(edge.tx, edge.ty);
    const cell = cells.get(id)!;
    cell.flowIn += flow;
    cell.dirtyIn ||= dirty && flow > EPSILON;
    const left = waitingFor.get(id)! - 1;
    waitingFor.set(id, left);
    if (left === 0) ready.push(id);
  };

  for (const e of emitters) {
    for (const edge of edges.get(key(e.x, e.y)) ?? []) deliver(edge, e.flow / e.dirs.length, e.dirty);
  }
  for (let i = 0; i < ready.length; i++) {
    const cell = cells.get(ready[i])!;
    const isFilter = pipes[ready[i]].kind === 'filter';
    cell.flowOut = isFilter ? cell.flowIn * FILTER_KEEPS : cell.flowIn;
    cell.dirtyOut = isFilter ? false : cell.dirtyIn;
    for (const edge of edges.get(ready[i]) ?? []) deliver(edge, cell.flowOut / cell.outs.length, cell.dirtyOut);
  }

  // Tiles never made ready are in (or behind) a loop: treat them as stuck.
  const stuck = [...cells].filter(([id]) => waitingFor.get(id)! > 0);
  if (stuck.length) {
    const first = stuck.reduce((a, b) => (b[1].step < a[1].step ? b : a))[1];
    problems.push({ network, kind: 'loop', x: first.x, y: first.y });
    for (const [, cell] of stuck) cell.flowIn = cell.flowOut = 0;
  }

  let steps = 0;
  const reported = new Set<string>();
  for (const edge of queue) {
    steps = Math.max(steps, edge.step + 1);
    if (edge.end === 'pipe' || edge.end === 'building' || edge.end === 'outlet' || edge.flow <= EPSILON) continue;
    // A head-on clash is seen from both sides; one warning is enough.
    const seam = edge.end === 'clash' ? [key(edge.x, edge.y), key(edge.tx, edge.ty)].sort().join('|') : key(edge.x, edge.y) + edge.dir;
    if (reported.has(seam)) continue;
    reported.add(seam);
    problems.push({ network, kind: edge.end, x: edge.x, y: edge.y, dir: edge.dir });
  }
  return { result: { cells, problems, steps }, edges, stuck: new Set(stuck.map(([id]) => id)) };
}

/** Follow one building's sewage. Returns what stops it, or null if all of it gets out. */
function sewageBlocker(start: string, t: Trace): ProblemKind | null {
  const seen = new Set<string>();
  const todo = [start];
  if (!t.edges.get(start)?.length) return 'unconnected';
  while (todo.length) {
    const id = todo.pop()!;
    if (t.stuck.has(id)) return 'loop';
    if (seen.has(id)) continue; // two of our own pipes joined by a merger
    seen.add(id);
    for (const edge of t.edges.get(id) ?? []) {
      if (edge.end === 'pipe') todo.push(key(edge.tx, edge.ty));
      else if (edge.end !== 'outlet' && edge.end !== 'building') return edge.end;
    }
  }
  return null;
}

const SEWAGE_TEXT: Record<ProblemKind, string> = {
  unconnected: 'no sewage pipe is attached to this building.',
  leak: 'the pipe stops before it reaches the sewage works.',
  climb: 'it cannot flow uphill without a pump.',
  backwards: 'it runs into a one-way piece that faces the wrong way.',
  clash: 'two flows meet head-on. Join them with a merger.',
  loop: 'the pipes go round in a circle.',
  'into-building': 'the pipe leads into another building.',
};

export const PROBLEM_TEXT: Record<ProblemKind, string> = {
  unconnected: 'Nothing is connected to the pipe opening here.',
  leak: 'Spilling out of an open pipe end.',
  climb: 'Can’t flow uphill here without a pump.',
  backwards: 'This one-way piece is facing the wrong way.',
  clash: 'Two flows meet head-on here.',
  loop: 'These pipes go round in a circle.',
  'into-building': 'Sewage is being piped into a building!',
};

export const showAmount = (n: number) => String(Math.round(n * 10) / 10);

export function simulate(level: Level, layout: Layout): SimulationResult {
  // Water
  const loose: Problem[] = [];
  const water = trace(
    level, layout.water, 'water',
    level.sources.flatMap((s) => {
      const piece = layout.water[key(s.x + DELTA[s.facing][0], s.y + DELTA[s.facing][1])];
      if (!piece || !openSides(piece).includes(opposite(s.facing))) {
        loose.push({ network: 'water', kind: 'unconnected', x: s.x, y: s.y, dir: s.facing });
        return [];
      }
      return [{ x: s.x, y: s.y, dirs: [s.facing], flow: s.flow, dirty: s.dirty }];
    }),
  );
  water.result.problems.push(...loose);

  const received = new Map<string, { flow: number; dirty: boolean }>();
  for (const list of water.edges.values()) {
    for (const edge of list) {
      if (edge.end !== 'building' || edge.flow <= EPSILON) continue;
      const id = buildingAt(level, edge.tx, edge.ty)!.id;
      const sum = received.get(id) ?? { flow: 0, dirty: false };
      received.set(id, { flow: sum.flow + edge.flow, dirty: sum.dirty || edge.dirty });
    }
  }

  // Sewage: a building drains into every sewage pipe that will take it.
  const sewage = trace(
    level, layout.sewage, 'sewage',
    level.buildings.map((b) => ({
      x: b.x, y: b.y, flow: b.need, dirty: true,
      dirs: DIRS.filter((d) => {
        const piece = layout.sewage[key(b.x + DELTA[d][0], b.y + DELTA[d][1])];
        return !!piece && entrySides(piece).includes(opposite(d));
      }),
    })),
  );

  const buildings: BuildingReport[] = level.buildings.map((b) => {
    const got = received.get(b.id) ?? { flow: 0, dirty: false };
    const reasons: Reason[] = [];
    if (got.flow <= EPSILON) reasons.push({ code: 'no-water', text: 'Not enough water: none is arriving.' });
    else {
      if (got.flow < b.need - EPSILON) {
        reasons.push({ code: 'low-water', text: `Not enough water: getting ${showAmount(got.flow)}, needs ${b.need}.` });
      }
      if (got.dirty) reasons.push({ code: 'dirty-water', text: 'Dirty water: it must go through a filter plant first.' });
    }
    const waterOk = reasons.length === 0;
    const blocker = sewageBlocker(key(b.x, b.y), sewage);
    if (blocker) reasons.push({ code: 'sewage-stuck', text: `Sewage has nowhere to go: ${SEWAGE_TEXT[blocker]}` });
    return {
      id: b.id, received: got.flow, need: b.need,
      waterOk, sewageOk: !blocker, happy: reasons.length === 0, reasons,
    };
  });

  return {
    water: water.result,
    sewage: sewage.result,
    buildings,
    allHappy: buildings.every((b) => b.happy),
  };
}

