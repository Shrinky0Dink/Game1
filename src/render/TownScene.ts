import Phaser from 'phaser';
import {
  buildingAt, DELTA, depth, heightAt, inside, key, outletAt, sceneryAt, sourceAt, width,
} from '../sim/grid';
import { openSides, opposite } from '../sim/pieces';
import { showAmount } from '../sim/simulate';
import type { Dir, Layout, Level, NetworkId, Piece, SimulationResult } from '../sim/types';
import * as draw from './draw';
import { EDGE, HALF_H, HALF_W, project, SEWER_DROP, toward } from './iso';

type G = Phaser.GameObjects.Graphics;

interface Tile {
  x: number;
  y: number;
  sewer: G;
  ground: G;
  mark: G;
  water: G;
  thing: G;
}

export interface SceneEvents {
  tap(x: number, y: number): void;
  hover(x: number, y: number): void;
  leave(): void;
  secondary(x: number, y: number): void;
}

/** What to preview under the pointer. */
export interface Cursor {
  x: number;
  y: number;
  ghost?: Piece;
  ok: boolean;
}

const STEP_MS = 150;
const NETS: NetworkId[] = ['water', 'sewage'];

/** Draws the town. It is told what to show and reports taps; it holds no game rules. */
export class TownScene extends Phaser.Scene {
  handlers!: SceneEvents;
  /** Screen pixels per CSS pixel, so pictures stay sharp on phones. */
  pixelRatio = 1;

  private level!: Level;
  private layout: Layout = { water: {}, sewage: {} };
  private tiles = new Map<string, Tile>();
  private network: NetworkId = 'water';
  private xray = false;
  private signs: Phaser.GameObjects.Container[] = [];
  private faces: Phaser.GameObjects.Container[] = [];
  private cursor!: G;
  private ghost!: G;
  private flow: { sim: SimulationResult; startedAt: number; sewageAt: number; endsAt: number; phase: number } | null = null;
  private onPhase: ((phase: 'sewage' | 'done') => void) | null = null;
  private pressed: { x: number; y: number; moved: boolean } | null = null;
  private pinch = 0;
  private minZoom = 0.3;

  constructor(private ready: () => void) {
    super('town');
  }

  create() {
    this.cursor = this.add.graphics().setDepth(4000);
    this.ghost = this.add.graphics().setDepth(4001).setAlpha(0.75);
    this.input.addPointer(1);
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.pressed = { x: p.x, y: p.y, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', () => (this.pressed = null));
    this.input.on('gameout', () => this.handlers.leave());
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.zoomBy(Math.exp(-dy * 0.0012), p.x, p.y);
    });
    this.ready();
  }

  // ------------------------------------------------------------ level

  /** `grownFrom` is the earlier, smaller town: new tiles pop up out of the ground. */
  setLevel(level: Level, grownFrom?: Level) {
    this.stopFlow();
    this.level = level;
    for (const t of this.tiles.values()) for (const g of [t.sewer, t.ground, t.mark, t.water, t.thing]) g.destroy();
    this.tiles.clear();
    this.signs.forEach((s) => s.destroy());
    this.signs = [];

    for (let y = 0; y < depth(level); y++) {
      for (let x = 0; x < width(level); x++) {
        const h = heightAt(level, x, y);
        const p = project(x, y, h);
        const d = (x + y) * 10;
        const layer = (n: number, dy = 0) => this.add.graphics({ x: p.x, y: p.y + dy }).setDepth(d + n);
        const tile: Tile = { x, y, sewer: layer(0, SEWER_DROP), ground: layer(1), mark: layer(2), water: layer(3), thing: layer(4) };
        const drop = (nx: number, ny: number) => (inside(level, nx, ny) ? Math.max(0, h - heightAt(level, nx, ny)) : -1);
        draw.drawGround(tile.ground, x, y, h, drop(x + 1, y), drop(x, y + 1));

        const building = buildingAt(level, x, y);
        const source = sourceAt(level, x, y);
        const outlet = outletAt(level, x, y);
        const scenery = sceneryAt(level, x, y);
        if (building) draw.drawBuilding(tile.thing, building.look);
        if (source) draw.drawSource(tile.thing, source);
        if (outlet) draw.drawOutlet(tile.thing, outlet.facing);
        if (scenery === 'tree') draw.drawTree(tile.thing);
        if (scenery === 'rock') draw.drawRock(tile.thing);
        if (building) this.addTag(p.x, p.y + 24, 'clean', String(building.need));
        if (source) this.addTag(p.x, p.y + 27, source.dirty ? 'dirty' : 'clean', `+${source.flow}`);
        this.tiles.set(key(x, y), tile);

        if (grownFrom && (!inside(grownFrom, x, y) || (building && !buildingAt(grownFrom, x, y)))) {
          const parts = [tile.sewer, tile.ground, tile.mark, tile.water, tile.thing];
          for (const g of parts) {
            const end = g.y;
            g.y = end + 90;
            g.scale = 0.01;
            this.tweens.add({ targets: g, y: end, scale: 1, duration: 480, delay: (x + y) * 45, ease: 'Back.easeOut' });
          }
        }
      }
    }
    this.fit();
    this.redraw();
  }

  private addTag(x: number, y: number, look: 'clean' | 'dirty', text: string) {
    const label = this.add.text(8, 0, text, {
      fontFamily: '"Trebuchet MS", system-ui, sans-serif', fontStyle: 'bold', fontSize: '15px', color: '#24404a',
    }).setOrigin(0.5).setResolution(4);
    const w = label.width + 28;
    const g = this.add.graphics();
    draw.drawTag(g, look, w);
    this.signs.push(this.add.container(x, y, [g, label]).setDepth(3000));
  }

  setLayout(layout: Layout) {
    this.layout = layout;
    this.redraw();
  }

  setView(network: NetworkId, xray: boolean) {
    this.network = network;
    this.xray = xray;
    this.redraw();
  }

  setCursor(c: Cursor | null) {
    this.cursor.clear();
    this.ghost.clear();
    if (!c || !inside(this.level, c.x, c.y)) return;
    const p = project(c.x, c.y, heightAt(this.level, c.x, c.y));
    this.cursor.setPosition(p.x, p.y);
    draw.drawTileOutline(this.cursor, c.ok ? 0xffffff : 0xd6473a, 0.3);
    if (c.ghost) {
      this.ghost.setPosition(p.x, p.y + (this.network === 'sewage' ? SEWER_DROP : 0));
      draw.drawPiece(this.ghost, c.ghost, this.network, this.capped(this.network, c.x, c.y, c.ghost));
    }
  }

  // ------------------------------------------------------------ pipes

  /** Does anything join on to this side? */
  private joins(net: NetworkId, x: number, y: number, dir: Dir): boolean {
    const nx = x + DELTA[dir][0];
    const ny = y + DELTA[dir][1];
    const side = opposite(dir);
    if (buildingAt(this.level, nx, ny)) return true;
    const mouth = net === 'water' ? sourceAt(this.level, nx, ny) : outletAt(this.level, nx, ny);
    if (mouth) return mouth.facing === side;
    const other = this.layout[net][key(nx, ny)];
    return !!other && openSides(other).includes(side);
  }
  private capped(net: NetworkId, x: number, y: number, piece: Piece): Dir[] {
    return openSides(piece).filter((d) => !this.joins(net, x, y, d));
  }

  private redraw() {
    if (!this.level) return;
    for (const t of this.tiles.values()) {
      t.ground.setAlpha(this.xray ? 0.3 : 1);
      t.thing.setAlpha(this.xray && buildingAt(this.level, t.x, t.y) ? 0.6 : 1);
      t.water.setAlpha(this.xray && this.network === 'sewage' ? 0.38 : 1);
      t.mark.clear();
      const sewer = this.layout.sewage[key(t.x, t.y)];
      if (sewer && !this.xray) draw.drawBuriedMark(t.mark, sewer);
      this.drawPipes(t);
    }
  }

  private drawPipes(t: Tile) {
    const k = key(t.x, t.y);
    const h = heightAt(this.level, t.x, t.y);
    for (const net of NETS) {
      const g = net === 'water' ? t.water : t.sewer;
      g.clear();
      const piece = this.layout[net][k];
      const terminal = net === 'water' ? sourceAt(this.level, t.x, t.y) : outletAt(this.level, t.x, t.y);
      const cell = this.flow?.sim[net].cells.get(k);
      const fill = cell ? this.fillOf(net, cell.step) : 0;
      if (piece) {
        const view = cell && fill > 0 ? { cell, fill, time: this.time.now / 1000 } : undefined;
        draw.drawPiece(g, piece, net, this.capped(net, t.x, t.y, piece), view);
      }
      if (h === 0) continue;
      // Pipes that go up or down the cliff in front of this tile.
      const sides = piece ? openSides(piece) : buildingAt(this.level, t.x, t.y) ? ([1, 2] as Dir[]) : terminal ? [terminal.facing] : [];
      for (const d of sides) {
        if (d !== 1 && d !== 2) continue; // hidden behind the hill
        const [nx, ny] = [t.x + DELTA[d][0], t.y + DELTA[d][1]];
        const other = this.layout[net][key(nx, ny)];
        if (!inside(this.level, nx, ny) || heightAt(this.level, nx, ny) >= h) continue;
        if (!other || !openSides(other).includes(opposite(d))) continue;
        const below = this.flow?.sim[net].cells.get(key(nx, ny));
        const wetHere = !!cell && fill > 0 && cell.flowIn > 0;
        const wetBelow = !!below && this.fillOf(net, below.step) >= 1 && below.flowIn > 0;
        const wet = piece ? wetHere : wetBelow;
        const dirty = piece ? cell?.dirtyOut : below?.dirtyOut;
        draw.drawRiser(g, d, net, wet ? (net === 'sewage' ? 'sewage' : dirty ? 'dirty' : 'clean') : undefined);
      }
    }
  }

  // ------------------------------------------------------------ flow

  private fillOf(net: NetworkId, step: number) {
    if (!this.flow) return 0;
    const start = net === 'water' ? this.flow.startedAt : this.flow.sewageAt;
    return Phaser.Math.Clamp((this.time.now - start) / STEP_MS - step, 0, 1);
  }

  startFlow(sim: SimulationResult, onPhase: (phase: 'sewage' | 'done') => void) {
    this.stopFlow();
    const now = this.time.now;
    const sewageAt = now + sim.water.steps * STEP_MS + 350;
    this.flow = { sim, startedAt: now, sewageAt, endsAt: sewageAt + sim.sewage.steps * STEP_MS + 250, phase: 0 };
    this.onPhase = onPhase;
  }

  stopFlow() {
    this.flow = null;
    this.onPhase = null;
    this.faces.forEach((f) => f.destroy());
    this.faces = [];
    if (this.level) this.redraw();
  }

  update() {
    if (!this.flow) return;
    for (const net of NETS) {
      for (const k of this.flow.sim[net].cells.keys()) {
        const tile = this.tiles.get(k);
        if (tile) this.drawPipes(tile);
      }
    }
    // Buildings on the hill have their own risers.
    for (const b of this.level.buildings) this.drawPipes(this.tiles.get(key(b.x, b.y))!);

    const now = this.time.now;
    if (this.flow.phase === 0 && now >= this.flow.sewageAt) {
      this.flow.phase = 1;
      this.onPhase?.('sewage');
    }
    if (this.flow?.phase === 1 && now >= this.flow.endsAt) {
      this.flow.phase = 2;
      this.showResults(this.flow.sim);
      this.onPhase?.('done');
    }
  }

  private pop(x: number, y: number, build: (g: G) => void, note?: string) {
    const g = this.add.graphics();
    build(g);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    if (note) {
      parts.push(this.add.text(0, -26, note, {
        fontFamily: '"Trebuchet MS", system-ui, sans-serif', fontStyle: 'bold', fontSize: '13px',
        color: '#ffffff', backgroundColor: '#24404a', padding: { x: 5, y: 2 },
      }).setOrigin(0.5).setResolution(4));
    }
    const c = this.add.container(x, y, parts).setDepth(3500).setScale(0.2);
    this.tweens.add({ targets: c, scale: 1, duration: 320, ease: 'Back.easeOut' });
    this.faces.push(c);
  }

  private showResults(sim: SimulationResult) {
    for (const problem of [...sim.water.problems, ...sim.sewage.problems]) {
      const p = project(problem.x, problem.y, heightAt(this.level, problem.x, problem.y));
      const edge = problem.dir === undefined ? { x: 0, y: 0 } : toward(problem.dir, 1);
      const dirty = sim[problem.network].cells.get(key(problem.x, problem.y))?.dirtyOut;
      const puddle = problem.kind !== 'leak' ? null : problem.network === 'sewage' ? 'sewage' : dirty ? 'dirty' : 'clean';
      this.pop(p.x + edge.x, p.y + edge.y, (g) => draw.drawWarning(g, puddle));
    }
    for (const report of sim.buildings) {
      const b = this.level.buildings.find((i) => i.id === report.id)!;
      const p = project(b.x, b.y, heightAt(this.level, b.x, b.y));
      const short = !report.waterOk && report.received < report.need;
      this.pop(p.x, p.y - 58, (g) => draw.drawFace(g, report.happy), short ? `${showAmount(report.received)} of ${report.need}` : undefined);
    }
  }

  // ------------------------------------------------------------ camera and input

  /** Centre the whole town in the window. */
  fit() {
    if (!this.level) return;
    const w = width(this.level);
    const d = depth(this.level);
    const left = -(d - 1) * HALF_W - HALF_W;
    const right = (w - 1) * HALF_W + HALF_W;
    const top = -HALF_H - 60;
    const bottom = (w + d - 2) * HALF_H + HALF_H + EDGE;
    const pad = 12 * this.pixelRatio;
    const cam = this.cameras.main;
    const zoom = Math.min((cam.width - pad * 2) / (right - left), (cam.height - pad * 2) / (bottom - top), 1.7 * this.pixelRatio);
    this.minZoom = zoom * 0.7;
    cam.setZoom(Math.max(zoom, 0.05));
    cam.centerOn((left + right) / 2, (top + bottom) / 2);
  }

  zoomBy(factor: number, sx = this.scale.width / 2, sy = this.scale.height / 2) {
    const cam = this.cameras.main;
    const before = cam.zoom;
    const after = Phaser.Math.Clamp(before * factor, this.minZoom, 3 * this.pixelRatio);
    // Keep the point under the fingers still.
    cam.scrollX += (sx - cam.width / 2) * (1 / before - 1 / after);
    cam.scrollY += (sy - cam.height / 2) * (1 / before - 1 / after);
    cam.setZoom(after);
  }

  private worldAt(sx: number, sy: number) {
    const cam = this.cameras.main;
    return {
      x: (sx - cam.width / 2) / cam.zoom + cam.scrollX + cam.width / 2,
      y: (sy - cam.height / 2) / cam.zoom + cam.scrollY + cam.height / 2,
    };
  }

  /** The tile under a screen position; tiles nearer the front win. */
  private tileAt(sx: number, sy: number): { x: number; y: number } | null {
    const w = this.worldAt(sx, sy);
    let found: { x: number; y: number } | null = null;
    for (const t of this.tiles.values()) {
      const p = project(t.x, t.y, heightAt(this.level, t.x, t.y));
      const hit = Math.abs(w.x - p.x) / HALF_W + Math.abs(w.y - p.y) / HALF_H <= 1;
      if (hit && (!found || t.x + t.y > found.x + found.y)) found = { x: t.x, y: t.y };
    }
    return found;
  }

  /** Position on the page of a tile's centre. Used by automated play-throughs. */
  screenOf(x: number, y: number) {
    const p = project(x, y, heightAt(this.level, x, y));
    const cam = this.cameras.main;
    const box = this.game.canvas.getBoundingClientRect();
    return {
      x: box.left + ((p.x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2) / this.pixelRatio,
      y: box.top + ((p.y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2) / this.pixelRatio,
    };
  }

  private onMove(p: Phaser.Input.Pointer) {
    const { pointer1: a, pointer2: b } = this.input;
    if (a.isDown && b.isDown) {
      const gap = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      if (this.pinch) this.zoomBy(gap / this.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      this.pinch = gap;
      if (this.pressed) this.pressed.moved = true;
      return;
    }
    this.pinch = 0;
    if (p.isDown && this.pressed) {
      const far = Math.hypot(p.x - this.pressed.x, p.y - this.pressed.y) > 9 * this.pixelRatio;
      if (far) this.pressed.moved = true;
      if (this.pressed.moved) {
        const cam = this.cameras.main;
        cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
        cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
        this.handlers.leave();
        return;
      }
    }
    if (p.wasTouch) return;
    const t = this.tileAt(p.x, p.y);
    if (t) this.handlers.hover(t.x, t.y);
    else this.handlers.leave();
  }

  private onUp(p: Phaser.Input.Pointer) {
    this.pinch = 0;
    const press = this.pressed;
    if (this.input.pointer1.isDown || this.input.pointer2.isDown) return; // one finger of a pinch lifted
    this.pressed = null;
    if (!press || press.moved) return;
    const t = this.tileAt(p.x, p.y);
    if (!t) return;
    if (p.rightButtonReleased()) this.handlers.secondary(t.x, t.y);
    else this.handlers.tap(t.x, t.y);
  }
}
