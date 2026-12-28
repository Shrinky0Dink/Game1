import type { Dir, NetworkId, Piece, PieceKind } from './types';

export interface PieceInfo {
  name: string;
  cost: number;
  networks: NetworkId[];
  /** Sides when rot = 0 (pointing north). `both` sides work in either direction. */
  both: Dir[];
  ins: Dir[];
  outs: Dir[];
  help: string;
}

/** Share of the flow that makes it through a filter. */
export const FILTER_KEEPS = 0.75;

export const PIECES: Record<PieceKind, PieceInfo> = {
  straight: {
    name: 'Straight pipe',
    cost: 5,
    networks: ['water', 'sewage'],
    both: [0, 2],
    ins: [],
    outs: [],
    help: 'Carries flow in a straight line, either way.',
  },
  corner: {
    name: 'Corner pipe',
    cost: 5,
    networks: ['water', 'sewage'],
    both: [0, 1],
    ins: [],
    outs: [],
    help: 'Turns the flow around a corner, either way.',
  },
  splitter: {
    name: 'Splitter',
    cost: 20,
    networks: ['water'],
    both: [],
    ins: [2],
    outs: [0, 3, 1],
    help: 'One way in, up to three ways out. Shares water equally between the outputs you connect.',
  },
  merger: {
    name: 'Merger',
    cost: 20,
    networks: ['water', 'sewage'],
    both: [],
    ins: [2, 3, 1],
    outs: [0],
    help: 'Joins up to three pipes into one. Everything leaves by the arrow.',
  },
  filter: {
    name: 'Filter plant',
    cost: 50,
    networks: ['water'],
    both: [],
    ins: [2],
    outs: [0],
    help: 'Makes dirty water clean, but only three quarters of the flow gets through.',
  },
  pump: {
    name: 'Pump',
    cost: 40,
    networks: ['water', 'sewage'],
    both: [],
    ins: [2],
    outs: [0],
    help: 'Pushes flow up one step. Put it on the low tile, with its arrow pointing at the hill.',
  },
};

export const PIECE_KINDS = Object.keys(PIECES) as PieceKind[];

export const turn = (dir: Dir, by: number): Dir => ((((dir + by) % 4) + 4) % 4) as Dir;
export const opposite = (dir: Dir): Dir => turn(dir, 2);

const turned = (sides: Dir[], rot: Dir) => sides.map((s) => turn(s, rot));

/** Sides the flow may enter by. */
export const entrySides = (p: Piece): Dir[] =>
  turned([...PIECES[p.kind].both, ...PIECES[p.kind].ins], p.rot);
/** Sides the flow may leave by. */
export const exitSides = (p: Piece): Dir[] =>
  turned([...PIECES[p.kind].both, ...PIECES[p.kind].outs], p.rot);
/** Every side with an opening. */
export const openSides = (p: Piece): Dir[] => [...new Set([...entrySides(p), ...exitSides(p)])];

export const isTwoWay = (kind: PieceKind) => PIECES[kind].both.length > 0;
