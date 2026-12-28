import type { Layout, Level } from '../sim/types';
import { emptyLayout, sanitise } from './state';

const STORAGE_KEY = 'pipe-town-save-v1';

interface SaveData {
  /** Least spent on each finished stage. */
  best: Record<string, number>;
  /** Work in progress. */
  current: Record<string, Layout>;
  /** The latest winning pipes, which the next stage starts from. */
  solved: Record<string, Layout>;
  /** Tutorial step reached on each stage. */
  tutorial: Record<string, number>;
}

const blank = (): SaveData => ({ best: {}, current: {}, solved: {}, tutorial: {} });

/** Progress is kept in this browser only. If storage is blocked the game still works. */
export class SaveFile {
  private data: SaveData;

  constructor(private levels: Level[], private storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.data = blank();
    try {
      const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
      for (const field of Object.keys(this.data) as (keyof SaveData)[]) {
        if (raw?.[field] && typeof raw[field] === 'object') Object.assign(this.data[field], raw[field]);
      }
    } catch {
      /* unreadable save: start fresh */
    }
  }

  private write() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* storage full or blocked */
    }
  }

  best(index: number): number | undefined {
    const spent = this.data.best[this.levels[index].id];
    return typeof spent === 'number' ? spent : undefined;
  }
  isUnlocked(index: number) {
    return index === 0 || this.best(index - 1) !== undefined;
  }
  /** Money left over across all finished stages. */
  get savings() {
    return this.levels.reduce((sum, l, i) => sum + (this.best(i) === undefined ? 0 : l.budget - this.best(i)!), 0);
  }

  /** The pipes a stage begins with: whatever solved the stage before. */
  startLayout(index: number): Layout {
    return index === 0 ? emptyLayout() : sanitise(this.levels[index], this.data.solved[this.levels[index - 1].id]);
  }
  currentLayout(index: number): Layout {
    const saved = this.data.current[this.levels[index].id];
    return saved ? sanitise(this.levels[index], saved) : this.startLayout(index);
  }
  saveCurrent(index: number, layout: Layout) {
    this.data.current[this.levels[index].id] = layout;
    this.write();
  }
  saveWin(index: number, layout: Layout, spent: number) {
    const id = this.levels[index].id;
    this.data.best[id] = Math.min(spent, this.data.best[id] ?? Infinity);
    this.data.solved[id] = layout;
    this.write();
  }

  tutorialStep(index: number): number {
    return Number(this.data.tutorial[this.levels[index].id]) || 0;
  }
  saveTutorialStep(index: number, step: number) {
    this.data.tutorial[this.levels[index].id] = step;
    this.write();
  }
}
