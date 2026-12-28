/** Shared data shapes. Nothing in src/sim knows about graphics. */

/** 0 = north (y-1), 1 = east (x+1), 2 = south (y+1), 3 = west (x-1). */
export type Dir = 0 | 1 | 2 | 3;

export type NetworkId = 'water' | 'sewage';
export type PieceKind = 'straight' | 'corner' | 'splitter' | 'merger' | 'filter' | 'pump';

export interface Piece {
  kind: PieceKind;
  /** Quarter turns clockwise. For one-way pieces this is the direction the flow leaves. */
  rot: Dir;
}

/** Pieces keyed by "x,y". Water runs near the surface, sewage in a layer beneath it. */
export type NetworkLayout = Record<string, Piece>;
export type Layout = Record<NetworkId, NetworkLayout>;

export interface Source {
  x: number;
  y: number;
  /** The one side water comes out of. */
  facing: Dir;
  flow: number;
  dirty: boolean;
  name: string;
}

export interface Outlet {
  x: number;
  y: number;
  /** The one side sewage goes in. */
  facing: Dir;
  name: string;
}

export type BuildingLook = 'cottage' | 'townhouse' | 'school' | 'cafe';

export interface Building {
  id: string;
  name: string;
  look: BuildingLook;
  x: number;
  y: number;
  /** Clean water needed. The building sends out the same amount of sewage. */
  need: number;
}

export type TutorialGoal =
  | { type: 'placed'; network: NetworkId; piece: PieceKind }
  | { type: 'ran' }
  | { type: 'waterOk'; buildings: number }
  | { type: 'sewageOk'; buildings: number };

export interface TutorialStep {
  title: string;
  text: string;
  /** When reached, the tutorial moves on by itself. Without one, the player presses Next. */
  goal?: TutorialGoal;
}

export interface Level {
  id: string;
  name: string;
  intro: string;
  /** One character per tile: 0 low, 1 high, t/T tree on low/high, r/R rock on low/high. */
  map: string[];
  sources: Source[];
  outlets: Outlet[];
  buildings: Building[];
  pieces: PieceKind[];
  budget: number;
  /** Spend this much or less for two / three stars. */
  stars: { two: number; three: number };
  tutorial: TutorialStep[];
}

export type ProblemKind =
  | 'leak' // an open pipe end
  | 'climb' // uphill without a pump
  | 'backwards' // reached the wrong side of a one-way piece
  | 'clash' // two flows meet head-on
  | 'loop' // pipes feed back into themselves
  | 'into-building' // sewage is piped into another building
  | 'unconnected'; // nothing attached to a source or a drain

export interface Problem {
  network: NetworkId;
  kind: ProblemKind;
  x: number;
  y: number;
  /** Which side of the tile the trouble is on, if any. */
  dir?: Dir;
}

/** What is happening inside one piece while the water is on. */
export interface CellFlow {
  x: number;
  y: number;
  ins: Dir[];
  outs: Dir[];
  flowIn: number;
  flowOut: number;
  dirtyIn: boolean;
  dirtyOut: boolean;
  /** How many tiles from the start of the flow; drives the animation. */
  step: number;
}

export interface NetworkResult {
  cells: Map<string, CellFlow>;
  problems: Problem[];
  /** Number of steps until every tile has filled. */
  steps: number;
}

export type ReasonCode = 'no-water' | 'low-water' | 'dirty-water' | 'sewage-stuck';

export interface Reason {
  code: ReasonCode;
  text: string;
}

export interface BuildingReport {
  id: string;
  received: number;
  need: number;
  waterOk: boolean;
  sewageOk: boolean;
  happy: boolean;
  reasons: Reason[];
}

export interface SimulationResult {
  water: NetworkResult;
  sewage: NetworkResult;
  buildings: BuildingReport[];
  allHappy: boolean;
}
