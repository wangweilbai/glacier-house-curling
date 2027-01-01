// Pointer + keyboard controls for the human player.
// Pointer: move to aim, press and drag down from the stone to charge power,
// let go to deliver; hold while a stone slides to sweep.
// Keys: arrows aim and charge, Space delivers or sweeps, Q/E pick the
// turn, R restarts the match, M mutes, Enter starts or advances.

import { SHEET } from './config.js';
import { clampRange } from './util.js';

// Sheet pixels of downward drag for a full-power charge.
const DRAG_SPAN = 240;
// Smallest charge a drag can leave behind — a tap still delivers.
const MIN_CHARGE = 0.05;
// Keyboard nudge sizes: angle radians per press, power per press.
const ANGLE_STEP = 0.01;
const POWER_STEP = 0.05;

export class InputController {
  constructor(canvas, game, sound) {
    this.canvas = canvas;
    this.game = game;
    this.sound = sound;
    // Live drag while one is in progress, { anchorY, charge }.
    this.chargeDrag = null;
    this.attach();
  }

  // Pointer position in sheet coordinates, whatever the canvas size is.
  sheetPoint(event) {
    const box = this.canvas.getBoundingClientRect();
    const factor = this.canvas.width / box.width;
    return {
      x: (event.clientX - box.left) * factor,
      y: (event.clientY - box.top) * factor,
    };
  }

  // Angle from the hack to a sheet point: 0 is straight up the sheet,
  // negative aims left.
  aimAngle(point) {
    return Math.atan2(point.x - SHEET.centerX, SHEET.hackY - point.y);
  }

  attach() {
    this.canvas.addEventListener('mousemove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('mousedown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('mouseup', () => this.onPointerUp());
    // Releasing outside the canvas still ends the drag: the window hears
    // the release even when the canvas does not. The second call (after
    // the canvas one, via bubbling) is a no-op — the drag is already gone.
    window.addEventListener('mouseup', () => this.onPointerUp());
    this.canvas.addEventListener('mouseleave', () => this.onPointerLeave());
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
  }

  onPointerMove(event) {
    if (this.game.phase !== 'aim') return;
    const point = this.sheetPoint(event);
    if (this.chargeDrag) {
      // Dragging down charges the throw; the angle stays where it was.
      const pulled = (point.y - this.chargeDrag.anchorY) / DRAG_SPAN;
      this.chargeDrag.charge = clampRange(pulled, 0, 1);
      const charge = Math.max(MIN_CHARGE, this.chargeDrag.charge);
      this.game.setAim(this.game.aiming.angle, charge);
      return;
    }
    // Not dragging: the pointer itself picks the aim line.
    this.game.setAim(this.aimAngle(point), this.game.aiming.power);
  }

  onPointerDown(event) {
    this.sound.ensure();
    if (this.game.phase === 'title') {
      this.game.startMatch();
      return;
    }
    if (this.game.phase === 'aim') {
      const point = this.sheetPoint(event);
      this.chargeDrag = { anchorY: point.y, charge: this.game.aiming.power };
      this.game.setAim(this.aimAngle(point), this.game.aiming.power);
    } else if (this.game.phase === 'sliding') {
      this.game.setSweep(true);
    }
  }

  onPointerUp() {
    if (this.chargeDrag && this.game.phase === 'aim') {
      const charge = Math.max(MIN_CHARGE, this.chargeDrag.charge);
      this.game.setAim(this.game.aiming.angle, charge);
      this.game.throwCurrent();
    }
    this.chargeDrag = null;
    this.game.setSweep(false);
  }

  onPointerLeave() {
    this.chargeDrag = null;
    this.game.setSweep(false);
  }

  onKeyDown(event) {
    if (event.repeat) return;
    const key = event.key;
    if (key === 'Enter') {
      if (this.game.phase === 'title') this.game.startMatch();
      else if (this.game.phase === 'endSummary') this.game.nextEnd();
      return;
    }
    if (key === 'r' || key === 'R') {
      this.game.resetMatch();
      return;
    }
    if (key === 'm' || key === 'M') {
      this.sound.toggleMute();
      return;
    }
    const aiming = this.game.aiming;
    if (this.game.phase === 'aim') {
      if (key === 'ArrowLeft') this.game.setAim(aiming.angle - ANGLE_STEP, aiming.power);
      if (key === 'ArrowRight') this.game.setAim(aiming.angle + ANGLE_STEP, aiming.power);
      if (key === 'ArrowUp') this.game.setAim(aiming.angle, aiming.power + POWER_STEP);
      if (key === 'ArrowDown') this.game.setAim(aiming.angle, aiming.power - POWER_STEP);
      if (key === 'q' || key === 'Q' || key === 'e' || key === 'E') this.game.toggleTurn();
      if (key === ' ') {
        event.preventDefault();
        this.game.throwCurrent();
      }
    } else if (this.game.phase === 'sliding' && key === ' ') {
      event.preventDefault();
      this.game.setSweep(true);
    }
  }

  onKeyUp(event) {
    if (event.key === ' ') this.game.setSweep(false);
  }
}

// Keep the bootstrap's one-line hookup: build a controller for the canvas.
export function attachInput(canvas, game, sound) {
  return new InputController(canvas, game, sound);
}
