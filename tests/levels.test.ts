import { describe, expect, it } from 'vitest';
import { layoutCost, sanitise, starsFor } from '../src/game/state';
import { LEVELS } from '../src/levels';
import { buildingAt, canBuild, DELTA, heightAt, inside, key, outletAt, sceneryAt, sourceAt } from '../src/sim/grid';
import { PIECES } from '../src/sim/pieces';
import { simulate } from '../src/sim/simulate';
import type { Layout, PieceKind } from '../src/sim/types';
import { SOLUTIONS } from './solutions';

const without = (layout: Layout, kind: PieceKind): Layout => ({
  water: Object.fromEntries(Object.entries(layout.water).filter(([, p]) => p.kind !== kind)),
  sewage: Object.fromEntries(Object.entries(layout.sewage).filter(([, p]) => p.kind !== kind)),
});

it('has the three planned stages with 2, 3 and 5 buildings', () => {
  expect(LEVELS.map((l) => l.buildings.length)).toEqual([2, 3, 5]);
});

describe.each(LEVELS.map((l) => [l.name, l] as const))('%s', (_name, level) => {
  const solution = SOLUTIONS[level.id];

  it('can be solved within budget, using only allowed tiles and pieces', () => {
    expect(solution, 'every stage needs a worked solution').toBeDefined();
    expect(sanitise(level, solution)).toEqual(solution);
    const result = simulate(level, solution);
    expect(result.buildings.flatMap((b) => b.reasons)).toEqual([]);
    expect(result.allHappy).toBe(true);
    expect(layoutCost(solution)).toBeLessThanOrEqual(level.budget);
  });

  it('has a reachable three-star target and sensible star order', () => {
    expect(starsFor(level, layoutCost(solution))).toBe(3);
    expect(level.stars.three).toBeLessThan(level.stars.two);
    expect(level.stars.two).toBeLessThan(level.budget);
  });

  it('has a valid map', () => {
    expect(new Set(level.map.map((r) => r.length)).size).toBe(1);
    expect(level.map.join('')).toMatch(/^[01tTrR]+$/);
    expect(new Set(level.map.join('').replace(/[^01]/g, ''))).toEqual(new Set(['0', '1']));
    const things = [...level.buildings, ...level.sources, ...level.outlets];
    expect(new Set(things.map((t) => key(t.x, t.y))).size).toBe(things.length);
    for (const t of things) {
      expect(inside(level, t.x, t.y)).toBe(true);
      expect(sceneryAt(level, t.x, t.y)).toBeNull();
    }
    for (const t of [...level.sources, ...level.outlets]) {
      expect(canBuild(level, t.x + DELTA[t.facing][0], t.y + DELTA[t.facing][1])).toBe(true);
    }
  });

  it('never hides a usable tile behind higher ground', () => {
    level.map.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (heightAt(level, x + 1, y + 1) > heightAt(level, x, y)) expect(canBuild(level, x, y)).toBe(false);
      }
    });
  });

  it('starts unsolved', () => {
    expect(simulate(level, { water: {}, sewage: {} }).buildings.some((b) => b.happy)).toBe(false);
  });

  it('does not offer a new piece without teaching it', () => {
    const index = LEVELS.indexOf(level);
    const known = index ? LEVELS[index - 1].pieces : [];
    const words = level.tutorial.map((s) => s.title + s.text).join(' ').toLowerCase();
    for (const kind of level.pieces.filter((p) => !known.includes(p))) {
      expect(words).toContain(PIECES[kind].name.toLowerCase());
    }
  });
});

describe('the town grows', () => {
  it.each([1, 2])('stage %i keeps everything from the stage before', (i) => {
    const [before, after] = [LEVELS[i - 1], LEVELS[i]];
    before.map.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        expect(after.map[y][x]).toBe(row[x]);
        expect(heightAt(after, x, y)).toBe(heightAt(before, x, y));
        for (const at of [buildingAt, sourceAt, outletAt]) expect(at(after, x, y)).toEqual(at(before, x, y));
      }
    });
    // and the old pipes no longer solve it
    const carried = sanitise(after, SOLUTIONS[before.id]);
    expect(carried).toEqual(SOLUTIONS[before.id]);
    expect(simulate(after, carried).allHappy).toBe(false);
  });
});

describe('the new idea in each stage really matters', () => {
  it('stage 2 needs its pump', () => {
    const plain = structuredClone(SOLUTIONS['stage-2']);
    plain.water['6,2'] = { kind: 'straight', rot: 0 };
    const result = simulate(LEVELS[1], plain);
    expect(result.allHappy).toBe(false);
    expect(result.water.problems.map((p) => p.kind)).toContain('climb');
  });
  it('stage 2 cannot use one equal three-way split', () => {
    const { flow } = LEVELS[1].sources[0];
    expect(flow / 3).toBeLessThan(Math.max(...LEVELS[1].buildings.map((b) => b.need)));
  });
  it('stage 3 needs its filter', () => {
    expect(simulate(LEVELS[2], without(SOLUTIONS['stage-3'], 'filter')).allHappy).toBe(false);
    const plain = structuredClone(SOLUTIONS['stage-3']);
    plain.water['8,7'] = { kind: 'straight', rot: 0 };
    const codes = simulate(LEVELS[2], plain).buildings.flatMap((b) => b.reasons.map((r) => r.code));
    expect(codes).toEqual(['dirty-water', 'dirty-water']);
  });
});
