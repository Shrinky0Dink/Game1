import type { Level } from '../sim/types';
import stage1 from './stage-1.json';
import stage2 from './stage-2.json';
import stage3 from './stage-3.json';

/**
 * Stages in playing order. To add one: copy a JSON file, change it, list it here,
 * and add a worked solution to tests/solutions.ts (the tests insist on it).
 */
export const LEVELS = [stage1, stage2, stage3] as unknown as Level[];
