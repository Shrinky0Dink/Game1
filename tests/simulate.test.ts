import { describe, expect, it } from 'vitest';
import { key } from '../src/sim/grid';
import { simulate } from '../src/sim/simulate';
import type { Building, Level, NetworkLayout } from '../src/sim/types';
import { pipes } from './solutions';

const house = (id: string, x: number, y: number, need = 4): Building => ({ id, name: id, look: 'cottage', x, y, need });

function town(over: Partial<Level> = {}): Level {
  return {
    id: 'test', name: 'Test', intro: '', map: Array(5).fill('0000000'),
    sources: [{ x: 0, y: 2, facing: 1, flow: 12, dirty: false, name: 'Spring' }],
    outlets: [{ x: 0, y: 4, facing: 1, name: 'Works' }],
    buildings: [house('a', 4, 2)],
    pieces: ['straight', 'corner', 'splitter', 'merger', 'filter', 'pump'],
    budget: 999, stars: { two: 2, three: 1 }, tutorial: [], ...over,
  };
}
const run = (level: Level, water: NetworkLayout, sewage: NetworkLayout = {}) => simulate(level, { water, sewage });
const kinds = (list: { kind: string }[]) => list.map((p) => p.kind);
const line = pipes(`1,2 straight ew
  2,2 straight ew
  3,2 straight ew`);

describe('water', () => {
  it('runs along straight pipes to a building', () => {
    const r = run(town(), line);
    expect(r.buildings[0]).toMatchObject({ received: 12, waterOk: true, sewageOk: false, happy: false });
    expect(r.water.problems).toEqual([]);
    expect([1, 2, 3].map((x) => r.water.cells.get(key(x, 2))!.step)).toEqual([0, 1, 2]);
  });

  it('spills from an open end', () => {
    const r = run(town(), pipes('1,2 straight ew'));
    expect(r.water.problems).toEqual([{ network: 'water', kind: 'leak', x: 1, y: 2, dir: 1 }]);
    expect(r.buildings[0].reasons[0].code).toBe('no-water');
  });

  it('notices when nothing is attached to the source', () => {
    expect(kinds(run(town(), pipes('1,2 straight ns')).water.problems)).toEqual(['unconnected']);
  });

  const fork = (buildings: Building[]) => run(town({ buildings }), pipes(`1,2 straight ew
    2,2 splitter e`));
  it('is shared equally by a splitter', () => {
    const three = fork([house('n', 2, 1), house('e', 3, 2), house('s', 2, 3)]);
    expect(three.buildings.map((b) => b.received)).toEqual([4, 4, 4]);
    const two = fork([house('n', 2, 1), house('s', 2, 3)]);
    expect(two.buildings.map((b) => b.received)).toEqual([6, 6]); // the unused output is capped
    expect(two.water.problems).toEqual([]);
  });

  it('cannot enter a splitter by an output', () => {
    expect(kinds(run(town(), pipes('1,2 splitter w')).water.problems)).toEqual(['backwards']);
  });

  it('reports too little water with numbers', () => {
    const r = run(town({ buildings: [house('a', 4, 2, 20)] }), line);
    expect(r.buildings[0].reasons[0]).toMatchObject({ code: 'low-water', text: 'Not enough water: getting 12, needs 20.' });
  });

  it('is added together by a merger, and one dirty input spoils it', () => {
    const level = town({
      buildings: [house('a', 3, 2)],
      sources: [
        { x: 0, y: 2, facing: 1, flow: 5, dirty: false, name: '' },
        { x: 2, y: 0, facing: 2, flow: 3, dirty: true, name: '' },
      ],
    });
    const r = run(level, pipes(`1,2 straight ew
      2,1 straight ns
      2,2 merger e`));
    expect(r.buildings[0].received).toBe(8);
    expect(r.buildings[0].reasons[0].code).toBe('dirty-water');
  });

  it('is cleaned but reduced by a filter', () => {
    const level = town({ sources: [{ x: 0, y: 2, facing: 1, flow: 12, dirty: true, name: '' }] });
    expect(run(level, line).buildings[0].reasons[0].code).toBe('dirty-water');
    const r = run(level, { ...line, ...pipes('2,2 filter e') });
    expect(r.buildings[0]).toMatchObject({ received: 9, waterOk: true });
  });

  describe('and hills', () => {
    const hill = town({ map: Array(5).fill('0001111') });
    it('will not climb without a pump', () => {
      const r = run(hill, line);
      expect(r.water.problems).toMatchObject([{ kind: 'climb', x: 2, y: 2 }]);
      expect(r.buildings[0].received).toBe(0);
    });
    it('climbs from a pump just before the step', () => {
      expect(run(hill, { ...line, ...pipes('2,2 pump e') }).buildings[0].received).toBe(12);
    });
    it('is not helped by a pump further back', () => {
      expect(run(hill, { ...line, ...pipes('1,2 pump e') }).buildings[0].received).toBe(0);
    });
    it('runs downhill by itself', () => {
      expect(run(town({ map: Array(5).fill('1110000') }), line).buildings[0].received).toBe(12);
    });
  });

  it('stops where two sources meet head-on', () => {
    const level = town({
      buildings: [house('a', 6, 4)],
      sources: [
        { x: 0, y: 2, facing: 1, flow: 5, dirty: false, name: '' },
        { x: 4, y: 2, facing: 3, flow: 5, dirty: false, name: '' },
      ],
    });
    expect(kinds(run(level, line).water.problems)).toEqual(['clash']);
  });

  it('does not hang or invent water when pipes form a circle', () => {
    const r = run(town(), pipes(`1,2 merger e
      2,2 corner nw
      2,1 corner sw
      1,1 corner es`));
    expect(kinds(r.water.problems)).toEqual(['loop']);
    expect(r.buildings[0].received).toBe(0);
  });
});

describe('sewage', () => {
  const level = town({ buildings: [house('a', 3, 4), house('b', 2, 2)] });
  const ok = (r: ReturnType<typeof run>) => r.buildings.map((b) => b.sewageOk);

  it('needs its own route to the works', () => {
    const r = run(level, {}, {});
    expect(ok(r)).toEqual([false, false]);
    expect(r.buildings[0].reasons.at(-1)!.text).toContain('no sewage pipe');
  });
  it('from two buildings is joined by a merger', () => {
    const r = run(level, {}, pipes(`2,4 merger w
      2,3 straight ns
      1,4 straight ew`));
    expect(ok(r)).toEqual([true, true]);
    expect(r.sewage.cells.get('1,4')!.flowIn).toBe(8);
  });
  it('from one building may leave by two pipes that join again', () => {
    const r = run(town({ buildings: [house('a', 2, 3)] }), {}, pipes(`2,4 corner nw
      1,3 corner es
      1,4 merger w`));
    expect(ok(r)).toEqual([true]);
  });
  it('is refused when it runs into another building', () => {
    const r = run(town({ buildings: [house('a', 3, 4), house('b', 1, 4)] }), {}, pipes('2,4 straight ew'));
    expect(ok(r)).toEqual([false, false]);
    expect(kinds(r.sewage.problems)).toContain('into-building');
  });
  it('never mixes with the water pipes', () => {
    const r = run(level, pipes('2,4 straight ew\n1,4 straight ew'), {});
    expect(ok(r)).toEqual([false, false]);
  });
});
