import type { PieceKind } from '../sim/types';

/** Small hand-drawn icons. Pipes take the colour of the open tab through CSS. */
const svg = (body: string) => `<svg viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
const pipe = (d: string) =>
  `<path d="${d}" class="pipe-edge"/><path d="${d}" class="pipe-fill"/><path d="${d}" class="pipe-bands"/>`;
const head = (x: number, y: number, turn: number) =>
  `<path d="M-5 4 0-5 5 4Z" transform="translate(${x} ${y}) rotate(${turn})" class="head"/>`;

export const PIECE_ICONS: Record<PieceKind, string> = {
  straight: svg(pipe('M4 20H36')),
  corner: svg(pipe('M4 20H20V36')),
  splitter: svg(`${pipe('M4 20H34M20 6V34')}<rect x="13" y="13" width="14" height="14" rx="2" class="hub"/>${head(34, 20, 90)}${head(20, 6, 0)}${head(20, 34, 180)}`),
  merger: svg(`${pipe('M4 20H32M20 5V35')}<circle cx="20" cy="20" r="8" class="hub"/>${head(33, 20, 90)}`),
  filter: svg(`${pipe('M3 20H37')}<rect x="10" y="8" width="18" height="24" rx="3" class="plant"/><path d="M10 14H28M10 20H28M10 26H28M16 8V32M22 8V32" class="mesh"/>${head(34, 20, 90)}`),
  pump: svg(`${pipe('M3 26H37')}<rect x="10" y="7" width="18" height="26" rx="6" class="motor"/><path d="M14 19l5-5 5 5M14 27l5-5 5 5" class="chevron"/>${head(34, 26, 90)}`),
};

const line = (d: string) => svg(`<path d="${d}" class="line"/>`);
export const ICONS = {
  rotate: line('M31 20a11 11 0 1 1-4-8.5M28 4v8h-8'),
  remove: line('M8 11h24M16 11V7h8v4M11 11l2 22h14l2-22M17 17v10M23 17v10'),
  undo: line('M14 8l-7 7 7 7M8 15h15a9 9 0 0 1 0 18h-8'),
  restart: line('M9 20a11 11 0 1 0 4-8.5M12 4v8h8'),
  xray: svg('<path d="M20 7 36 15 20 23 4 15Z" class="line"/><path d="M7 25l13 7 13-7" class="line" stroke-dasharray="4 4"/>'),
  help: line('M14 15a6 6 0 1 1 8 6c-2 1-2 2-2 4M20 31v.5'),
  drop: svg('<path d="M20 5c7 9 10 13 10 19a10 10 0 0 1-20 0c0-6 3-10 10-19z" fill="currentColor"/>'),
  stop: svg('<rect x="10" y="10" width="20" height="20" rx="3" fill="currentColor"/>'),
};

export const stars = (n: number) =>
  `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3]
    .map((i) => `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}"><path d="m12 2 3 6.6 7.2.8-5.400 4.900 1.500 7.100L12 17.800 5.700 21.400l1.500-7.100L1.800 9.400 9 8.600Z"/></svg>`)
    .join('')}</span>`;
