import { describe, expect, it } from 'vitest';
import { SaveFile } from '../src/game/save';
import { emptyLayout, goalReached, PipeEditor, sanitise } from '../src/game/state';
import { LEVELS } from '../src/levels';
import { parseKey } from '../src/sim/grid';
import { simulate } from '../src/sim/simulate';
import type { NetworkId } from '../src/sim/types';
import { SOLUTIONS } from './solutions';

const level = LEVELS[0];

describe('editing pipes', () => {
  it('places, rotates, swaps, deletes and undoes, with full refunds', () => {
    const e = new PipeEditor(level);
    expect(e.place('water', 'straight', 1, 2)).toBe('placed');
    expect(e.layout.water['1,2'].rot % 2).toBe(1); // lined itself up with the spring
    expect(e.spent).toBe(5);
    expect(e.place('water', 'straight', 1, 2)).toBe('rotated');
    expect(e.layout.water['1,2'].rot % 2).toBe(0);
    expect(e.place('water', 'splitter', 1, 2)).toBe('replaced');
    expect(e.spent).toBe(20);
    expect(e.remove('water', 1, 2)).toBe('deleted');
    expect(e.spent).toBe(0);
    for (let i = 0; i < 4; i++) expect(e.undo()).toBe(true);
    expect(e.undo()).toBe(false);
    expect(e.layout).toEqual(emptyLayout());
  });
  it('keeps the two networks separate on the same tile', () => {
    const e = new PipeEditor(level);
    e.place('water', 'straight', 2, 4);
    e.place('sewage', 'straight', 2, 4);
    e.remove('water', 2, 4);
    expect(e.layout.sewage['2,4']).toBeDefined();
  });
  it('refuses buildings, trees and overspending', () => {
    const e = new PipeEditor({ ...level, budget: 8 });
    expect(e.place('water', 'straight', 3, 3)).toBe('blocked');
    expect(e.place('water', 'straight', 0, 0)).toBe('blocked');
    expect(e.place('water', 'straight', 99, 0)).toBe('blocked');
    e.place('water', 'straight', 1, 2);
    expect(e.place('water', 'straight', 2, 2)).toBe('too-expensive');
    expect(e.canUndo).toBe(true);
    expect(e.spent).toBe(5);
  });
});

it('every solution can be built click by click without going over budget', () => {
  for (const l of LEVELS) {
    const e = new PipeEditor(l);
    for (const net of ['water', 'sewage'] as NetworkId[]) {
      for (const [k, piece] of Object.entries(SOLUTIONS[l.id][net])) {
        const [x, y] = parseKey(k);
        expect(e.place(net, piece.kind, x, y)).toBe('placed');
        for (let i = 0; i < 4 && e.layout[net][k].rot !== piece.rot; i++) e.place(net, piece.kind, x, y);
      }
    }
    expect(e.layout).toEqual(SOLUTIONS[l.id]);
  }
});

it('every tutorial goal is met by the solution', () => {
  for (const l of LEVELS) {
    const sim = simulate(l, SOLUTIONS[l.id]);
    l.tutorial.forEach((s, i) => {
      if (s.goal) expect(goalReached(l, i, SOLUTIONS[l.id], sim, true)).toBe(true);
    });
  }
});

describe('saving', () => {
  const memory = (initial?: string) => {
    let value = initial ?? null;
    return { getItem: () => value, setItem: (_: string, v: string) => void (value = v) };
  };
  it('remembers wins, unlocks the next stage and carries pipes over', () => {
    const store = memory();
    const save = new SaveFile(LEVELS, store);
    expect(save.isUnlocked(1)).toBe(false);
    save.saveWin(0, SOLUTIONS['stage-1'], 90);
    save.saveWin(0, SOLUTIONS['stage-1'], 100);
    const again = new SaveFile(LEVELS, store);
    expect(again.best(0)).toBe(90);
    expect(again.savings).toBe(40);
    expect(again.isUnlocked(1)).toBe(true);
    expect(again.currentLayout(1)).toEqual(SOLUTIONS['stage-1']);
  });
  it('survives damaged or missing storage', () => {
    expect(new SaveFile(LEVELS, memory('{oops')).currentLayout(0)).toEqual(emptyLayout());
    expect(new SaveFile(LEVELS, memory('{"current":{"stage-1":{"water":{"1,2":null,"x":1}}}}')).currentLayout(0)).toEqual(emptyLayout());
    expect(new SaveFile(LEVELS, null).isUnlocked(0)).toBe(true);
    expect(sanitise(level, 'junk')).toEqual(emptyLayout());
  });
});
