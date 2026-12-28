import Phaser from 'phaser';
import './style.css';
import { SaveFile } from './game/save';
import { bestRotation, emptyLayout, goalReached, PipeEditor } from './game/state';
import { LEVELS } from './levels';
import { canBuild, key } from './sim/grid';
import { PIECES } from './sim/pieces';
import { simulate } from './sim/simulate';
import type { Dir, NetworkId } from './sim/types';
import { TownScene } from './render/TownScene';
import { Hud, type Tool } from './ui/hud';

/** Connects the rules, the picture of the town and the buttons. */
class PipeTown {
  private save = new SaveFile(LEVELS, browserStorage());
  private index = 0;
  private editor!: PipeEditor;
  private tool: Tool = 'straight';
  private network: NetworkId = 'water';
  private xray = false;
  private running = false;
  private hasRun = false;
  /** Which tip is showing. Replaying tips from Help doesn't skip ahead by itself. */
  private tip = 0;
  private replaying = false;
  private hover: { x: number; y: number } | null = null;
  private lastTurn: Dir = 1;
  private hud: Hud;

  constructor(private scene: TownScene) {
    this.hud = new Hud({
      tool: (t) => this.pickTool(t),
      network: (n) => this.pickNetwork(n),
      undo: () => this.undo(),
      restart: () => this.restart(),
      xray: () => this.setXray(!this.xray),
      help: () => this.replayTips(),
      stages: () => this.stages(),
      go: () => (this.running ? this.turnOff() : this.turnOn()),
      zoom: (f) => (f === 'fit' ? this.scene.fit() : this.scene.zoomBy(f)),
    });
    scene.handlers = {
      tap: (x, y) => this.tap(x, y),
      secondary: (x, y) => this.edit(() => this.editor.rotate(this.netAt(x, y), x, y)),
      hover: (x, y) => {
        if (this.hover?.x === x && this.hover.y === y) return;
        this.hover = { x, y };
        this.showCursor();
      },
      leave: () => {
        if (!this.hover) return;
        this.hover = null;
        this.showCursor();
      },
    };
    window.addEventListener('keydown', (e) => this.onKey(e));
    let start = 0;
    LEVELS.forEach((_, i) => this.save.isUnlocked(i) && (start = i));
    this.open(start);
  }

  // ------------------------------------------------------------ stages

  private open(index: number, grow = false) {
    const before = LEVELS[this.index];
    this.index = index;
    const level = LEVELS[index];
    this.running = this.hasRun = this.replaying = false;
    this.network = 'water';
    this.tool = 'straight';
    this.xray = false;
    this.hover = null;
    this.editor = new PipeEditor(level, this.save.currentLayout(index));
    this.tip = this.save.tutorialStep(index);
    this.scene.setLevel(level, grow ? before : undefined);
    this.refresh();
    this.hud.say(level.intro, false);
  }

  private stages() {
    this.hud.showStages(LEVELS, this.index, (i) => this.save.best(i), (i) => this.save.isUnlocked(i), this.save.savings, (i) => {
      if (i !== this.index) this.open(i);
    });
  }

  private restart() {
    const start = this.save.startLayout(this.index);
    const carried = Object.keys(start.water).length + Object.keys(start.sewage).length > 0;
    const to = (layout: typeof start) => () => this.edit(() => (this.editor.reset(layout), 'deleted'));
    this.hud.showRestart(carried, to(start), to(emptyLayout()));
  }

  // ------------------------------------------------------------ editing

  private pickTool(tool: Tool) {
    this.tool = tool;
    this.hud.clearSay();
    this.refresh();
  }
  private pickNetwork(net: NetworkId) {
    this.network = net;
    this.xray = net === 'sewage';
    if (!this.hud.tools(LEVELS[this.index], net).includes(this.tool)) this.tool = 'straight';
    this.hud.clearSay();
    this.refresh();
  }
  private setXray(on: boolean) {
    this.xray = on;
    this.refresh();
  }

  /** Rotate and Delete work on the open tab first, then on the other network. */
  private netAt(x: number, y: number): NetworkId {
    const other = this.network === 'water' ? 'sewage' : 'water';
    const has = (n: NetworkId) => !!this.editor.layout[n][key(x, y)];
    return !has(this.network) && has(other) ? other : this.network;
  }

  private tap(x: number, y: number) {
    const { tool } = this;
    this.edit(() => {
      if (tool === 'rotate') return this.editor.rotate(this.netAt(x, y), x, y);
      if (tool === 'remove') return this.editor.remove(this.netAt(x, y), x, y);
      const result = this.editor.place(this.network, tool, x, y, this.lastTurn);
      const placed = this.editor.layout[this.network][key(x, y)];
      if (placed && result !== 'too-expensive') this.lastTurn = placed.rot;
      if (result === 'blocked') this.hud.say('You can’t build there. Pick an empty patch of ground.');
      if (result === 'too-expensive') {
        this.hud.say(`${PIECES[tool].name} costs ${PIECES[tool].cost}, but you have ${this.editor.left} left. Delete something to get coins back.`);
      }
      return result;
    });
  }

  private edit(change: () => string) {
    const result = change();
    if (result === 'blocked' || result === 'too-expensive' || result === 'nothing') return;
    this.stopWater();
    this.hud.clearSay();
    this.save.saveCurrent(this.index, this.editor.layout);
    this.refresh();
  }

  private undo() {
    this.edit(() => (this.editor.undo() ? 'undone' : 'nothing'));
  }

  // ------------------------------------------------------------ water

  private turnOn() {
    const level = LEVELS[this.index];
    const sim = simulate(level, this.editor.layout);
    const xrayBefore = this.xray;
    this.running = true;
    this.hud.hideCard();
    this.refresh();
    this.scene.startFlow(sim, (phase) => {
      if (phase === 'sewage') return this.setXray(true); // so the sewers can be seen working
      this.hasRun = true;
      this.xray = xrayBefore || !sim.allHappy;
      this.refresh();
      if (!sim.allHappy) {
        this.hud.showReport(level, sim, () => this.turnOff());
        return;
      }
      const { spent } = this.editor;
      this.save.saveWin(this.index, this.editor.layout, spent);
      const next = this.index + 1 < LEVELS.length ? () => this.open(this.index + 1, true) : null;
      setTimeout(() => {
        if (this.running) this.hud.showWin(level, spent, this.save.savings, next, () => undefined);
      }, 900);
    });
  }

  private stopWater() {
    if (!this.running) return;
    this.running = false;
    this.xray = this.network === 'sewage';
    this.scene.stopFlow();
  }
  private turnOff() {
    this.stopWater();
    this.refresh();
  }

  // ------------------------------------------------------------ tips

  private replayTips() {
    this.turnOff();
    this.replaying = true;
    this.tip = 0;
    this.showTips();
  }

  private showTips() {
    const level = LEVELS[this.index];
    if (!this.replaying) {
      const sim = simulate(level, this.editor.layout);
      while (goalReached(level, this.tip, this.editor.layout, sim, this.hasRun)) this.tip++;
      this.save.saveTutorialStep(this.index, this.tip);
    }
    if (this.running) return;
    if (this.tip >= level.tutorial.length) {
      this.replaying = false;
      return this.hud.hideCard();
    }
    const go = (step: number) => () => {
      this.tip = step;
      this.showTips();
    };
    this.hud.showTip(level, this.tip, {
      next: go(this.tip + 1),
      back: this.replaying && this.tip > 0 ? go(this.tip - 1) : undefined,
      skip: go(level.tutorial.length),
    });
  }

  // ------------------------------------------------------------ display

  private showCursor() {
    if (!this.hover || this.running) return this.scene.setCursor(null);
    const { x, y } = this.hover;
    const { tool, editor, network } = this;
    if (tool === 'rotate' || tool === 'remove') {
      return this.scene.setCursor({ x, y, ok: !!editor.layout[this.netAt(x, y)][key(x, y)] });
    }
    const ok = canBuild(editor.level, x, y);
    const old = editor.layout[network][key(x, y)];
    const ghost = ok && !old ? { kind: tool, rot: bestRotation(editor.level, editor.layout, network, tool, x, y, this.lastTurn) } : undefined;
    this.scene.setCursor({ x, y, ok, ghost });
  }

  private refresh() {
    this.hud.update({
      level: LEVELS[this.index], index: this.index, spent: this.editor.spent, tool: this.tool,
      network: this.network, xray: this.xray, running: this.running, canUndo: this.editor.canUndo,
    });
    this.scene.setView(this.network, this.xray);
    this.scene.setLayout(this.editor.layout);
    this.showTips();
    this.showCursor();
  }

  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return this.undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    const tools = this.hud.tools(LEVELS[this.index], this.network);
    if (k === 'z') this.undo();
    else if (k === 'x') this.setXray(!this.xray);
    else if (k === 'r') {
      const h = this.hover;
      if (h) this.edit(() => this.editor.rotate(this.netAt(h.x, h.y), h.x, h.y));
    } else if (k === 'delete' || k === 'backspace') this.pickTool('remove');
    else if (/^[1-9]$/.test(k) && tools[Number(k) - 1]) this.pickTool(tools[Number(k) - 1]);
  }
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const holder = document.getElementById('town')!;
const ratio = () => Math.min(window.devicePixelRatio || 1, 3);
const size = () => ({ w: Math.max(1, Math.round(holder.clientWidth * ratio())), h: Math.max(1, Math.round(holder.clientHeight * ratio())) });

const scene = new TownScene(() => {
  const app = new PipeTown(scene);
  // Keep the picture sharp and centred whenever the window or the tip card changes size.
  const resize = () => {
    const { w, h } = size();
    scene.pixelRatio = ratio();
    if (w === scene.scale.width && h === scene.scale.height) return;
    scene.scale.setZoom(1 / ratio());
    scene.scale.resize(w, h);
    // Phaser leaves an old size behind on ordinary screens, so set it ourselves.
    Object.assign(scene.game.canvas.style, { width: `${w / ratio()}px`, height: `${h / ratio()}px` });
    scene.scale.refresh();
    scene.cameras.main.setSize(w, h);
    scene.fit();
  };
  new ResizeObserver(resize).observe(holder);
  // Lets automated play-throughs find tiles on the page. Off unless ?debug is in the address.
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { pipeTown: { scene, app } });
});
scene.pixelRatio = ratio();

const first = size();
new Phaser.Game({
  type: Phaser.AUTO,
  parent: holder,
  transparent: true,
  antialias: true,
  scale: { mode: Phaser.Scale.NONE, width: first.w, height: first.h, zoom: 1 / ratio() },
  audio: { noAudio: true },
  banner: false,
  scene,
});
