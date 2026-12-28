import { starsFor } from '../game/state';
import { PIECE_KINDS, PIECES } from '../sim/pieces';
import type { Level, NetworkId, PieceKind, SimulationResult } from '../sim/types';
import { ICONS, PIECE_ICONS, stars } from './icons';

export type Tool = PieceKind | 'rotate' | 'remove';

const TOOL_HELP = {
  rotate: 'Rotate: click any piece to give it a quarter turn.',
  remove: 'Delete: click a piece to remove it and get its full price back.',
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface HudActions {
  tool(tool: Tool): void;
  network(net: NetworkId): void;
  undo(): void;
  restart(): void;
  xray(): void;
  help(): void;
  stages(): void;
  go(): void;
  zoom(factor: number | 'fit'): void;
}

export interface HudState {
  level: Level;
  index: number;
  spent: number;
  tool: Tool;
  network: NetworkId;
  xray: boolean;
  running: boolean;
  canUndo: boolean;
}

/** The buttons, cards and dialogs around the town. Plain web page elements. */
export class Hud {
  private hintTimer = 0;
  private state!: HudState;
  private paletteFor = '';

  constructor(private actions: HudActions) {
    const label = (id: string, icon: string, text: string, tip: string) => {
      $(id).innerHTML = `${icon}${text}`;
      $(id).title = tip;
    };
    label('undo', ICONS.undo, 'Undo', 'Undo (Z)');
    label('restart', ICONS.restart, 'Restart', 'Restart this stage');
    label('xray', ICONS.xray, 'X-ray', 'See through the ground (X)');
    label('help', ICONS.help, 'Help', 'Show the tips again');
    $('undo').onclick = () => actions.undo();
    $('restart').onclick = () => actions.restart();
    $('xray').onclick = () => actions.xray();
    $('help').onclick = () => actions.help();
    $('stage-button').onclick = () => actions.stages();
    $('go').onclick = () => actions.go();
    $('tab-water').onclick = () => actions.network('water');
    $('tab-sewage').onclick = () => actions.network('sewage');
    $('zoom-in').onclick = () => actions.zoom(1.3);
    $('zoom-out').onclick = () => actions.zoom(1 / 1.3);
    $('zoom-fit').onclick = () => actions.zoom('fit');
  }

  tools(level: Level, network: NetworkId): Tool[] {
    return [...PIECE_KINDS.filter((k) => level.pieces.includes(k) && PIECES[k].networks.includes(network)), 'rotate', 'remove'];
  }

  update(s: HudState) {
    this.state = s;
    const { level } = s;
    $('stage-name').textContent = `Stage ${s.index + 1}: ${level.name}`;
    $('left').textContent = `${level.budget - s.spent}`;
    $('budget').textContent = `coins left of ${level.budget}`;
    $('meter-fill').style.width = `${(s.spent / level.budget) * 100}%`;
    $('tick-three').style.left = `${(level.stars.three / level.budget) * 100}%`;
    $('tick-two').style.left = `${(level.stars.two / level.budget) * 100}%`;
    $('money').title = `Spend ${level.stars.three} or less for 3 stars, ${level.stars.two} or less for 2.`;
    $<HTMLButtonElement>('undo').disabled = !s.canUndo;
    $('xray').setAttribute('aria-pressed', String(s.xray));
    $('go').innerHTML = s.running ? `${ICONS.stop}Turn off` : `${ICONS.drop}Turn on water`;
    for (const net of ['water', 'sewage'] as const) $(`tab-${net}`).setAttribute('aria-pressed', String(s.network === net));

    const palette = $('palette');
    const wanted = `${level.id}/${s.network}`;
    if (this.paletteFor !== wanted) {
      this.paletteFor = wanted;
      palette.className = `palette ${s.network}-on`;
      palette.replaceChildren(
        ...this.tools(level, s.network).map((tool) => {
          const b = document.createElement('button');
          b.dataset.tool = tool;
          if (tool === 'rotate' || tool === 'remove') {
            b.innerHTML = `${ICONS[tool]}${tool === 'rotate' ? 'Rotate' : 'Delete'}`;
            if (tool === 'rotate') b.className = 'divider';
          } else {
            const info = PIECES[tool];
            b.innerHTML = `${PIECE_ICONS[tool]}${info.name.replace(/ (pipe|plant)$/, '')}<small>${info.cost}</small>`;
            b.setAttribute('aria-label', `${info.name}, ${info.cost} coins`);
          }
          b.onclick = () => this.actions.tool(tool);
          return b;
        }),
      );
    }
    for (const b of palette.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.tool === s.tool));
    if (!this.hintTimer) this.showToolHint();
  }

  private showToolHint() {
    const { tool } = this.state;
    const hint = $('hint');
    hint.className = '';
    hint.textContent = tool === 'rotate' || tool === 'remove' ? TOOL_HELP[tool] : `${PIECES[tool].name}: ${PIECES[tool].help}`;
  }

  /** A short message above the toolbar; the tool description returns afterwards. */
  say(text: string, bad = true) {
    clearTimeout(this.hintTimer);
    const hint = $('hint');
    hint.className = bad ? 'bad' : '';
    hint.textContent = text;
    this.hintTimer = window.setTimeout(() => this.clearSay(), 3200);
  }
  clearSay() {
    clearTimeout(this.hintTimer);
    this.hintTimer = 0;
    this.showToolHint();
  }

  // ------------------------------------------------------------ card

  hideCard() {
    $('card').hidden = true;
  }

  showTip(level: Level, step: number, on: { next(): void; back?(): void; skip(): void }) {
    const s = level.tutorial[step];
    const last = step === level.tutorial.length - 1;
    const card = $('card');
    card.hidden = false;
    card.innerHTML = `<h2></h2><p></p><div class="card-foot"><span>Tip ${step + 1} of ${level.tutorial.length}</span></div>`;
    card.querySelector('h2')!.textContent = s.title;
    card.querySelector('p')!.textContent = s.text;
    const foot = card.querySelector('.card-foot')!;
    const add = (text: string, run: () => void, main = false) => {
      const b = document.createElement('button');
      b.className = `small${main ? ' main' : ''}`;
      b.textContent = text;
      b.onclick = run;
      foot.append(b);
    };
    if (on.back) add('Back', on.back);
    if (!last) add('Hide tips', on.skip);
    add(last ? 'Got it' : 'Next', on.next, true);
  }

  showReport(level: Level, sim: SimulationResult, close: () => void) {
    const happy = sim.buildings.filter((b) => b.happy).length;
    const card = $('card');
    card.hidden = false;
    card.innerHTML = '<h2></h2><ul class="report"></ul><div class="card-foot"><span></span><button class="small main">Fix the pipes</button></div>';
    card.querySelector('h2')!.textContent = `${happy} of ${sim.buildings.length} buildings are happy`;
    const list = card.querySelector('ul')!;
    // Unhappy buildings first, since those need attention.
    for (const r of [...sim.buildings].sort((a, b) => Number(a.happy) - Number(b.happy))) {
      const li = document.createElement('li');
      li.className = r.happy ? 'ok' : '';
      const name = document.createElement('b');
      name.textContent = level.buildings.find((b) => b.id === r.id)!.name;
      li.append(name, r.happy ? 'Happy' : r.reasons.map((x) => x.text).join(' '));
      list.append(li);
    }
    card.querySelector('button')!.onclick = close;
    card.scrollTop = 0;
  }

  // ------------------------------------------------------------ dialogs

  private dialog(html: string, choices: { html: string; main?: boolean; disabled?: boolean; run?: () => void }[], className = '') {
    const d = $<HTMLDialogElement>('dialog');
    d.className = className;
    d.innerHTML = `${html}<div class="choices"></div>`;
    for (const c of choices) {
      const b = document.createElement('button');
      b.innerHTML = c.html;
      b.className = c.main ? 'main' : '';
      b.disabled = !!c.disabled;
      b.onclick = () => {
        d.close();
        c.run?.();
      };
      d.lastElementChild!.append(b);
    }
    if (d.open) d.close();
    d.showModal();
  }

  showStages(levels: Level[], current: number, best: (i: number) => number | undefined, unlocked: (i: number) => boolean, savings: number, pick: (i: number) => void) {
    this.dialog(
      `<h2>Willow District</h2><p>Town savings: <b>${savings}</b> coins. The two white marks on the coin bar are the limits for three stars and two stars.</p>`,
      [
        ...levels.map((l, i) => {
          const spent = best(i);
          const note = !unlocked(i) ? 'Finish the stage before to open' : spent === undefined ? `${l.buildings.length} buildings` : `Best: spent ${spent} of ${l.budget}`;
          return {
            html: `<span>Stage ${i + 1}: ${l.name}<small>${note}</small></span>${spent === undefined ? '' : stars(starsFor(l, spent))}`,
            disabled: !unlocked(i),
            main: i === current,
            run: () => pick(i),
          };
        }),
        { html: 'Close' },
      ],
    );
  }

  showRestart(carried: boolean, toStart: () => void, clear: () => void) {
    this.dialog(
      '<h2>Restart this stage?</h2><p>You can bring your pipes back with Undo.</p>',
      [
        ...(carried ? [{ html: 'Go back to how this stage started', main: true, run: toStart }] : []),
        { html: 'Remove every pipe', main: !carried, run: clear },
        { html: 'Keep playing' },
      ],
    );
  }

  showWin(level: Level, spent: number, savings: number, next: (() => void) | null, stay: () => void) {
    const n = starsFor(level, spent);
    const target = n === 3 ? '' : `<p>Spend ${n === 2 ? level.stars.three : level.stars.two} or less for ${n === 2 ? 'three' : 'two'} stars.</p>`;
    const end = next ? '' : '<p>That’s the whole district plumbed. Thank you for playing this first version!</p>';
    this.dialog(
      `<h2>Everyone’s happy!</h2>${stars(n)}
       <dl class="sums"><dt>Spent</dt><dd>${spent} of ${level.budget}</dd>
       <dt>Bonus for coins left over</dt><dd>+${level.budget - spent}</dd>
       <dt>Town savings</dt><dd>${savings}</dd></dl>${target}${end}`,
      [
        ...(next ? [{ html: 'Grow the town', main: true, run: next }] : []),
        { html: n === 3 ? 'Stay and look around' : 'Stay and spend less', main: !next, run: stay },
      ],
      'win',
    );
  }
}
