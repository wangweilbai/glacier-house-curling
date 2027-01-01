// Mouse + keyboard input. Mouse: move to aim, press and drag down from the
// stone to set power, release to throw; hold during a slide to sweep.
// Keyboard: arrows aim / set power, Space throws or sweeps, Q/E turn, R restart.

import { SHEET } from './config.js';
import { clamp } from './util.js';

export function attachInput(canvas, game, sound) {
  const rect = () => canvas.getBoundingClientRect();
  const scale = () => canvas.width / rect().width;

  function toGame(e) {
    const r = rect();
    const s = scale();
    return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s };
  }

  let dragging = false;
  let dragStartY = 0;
  let dragPower = 0;

  canvas.addEventListener('mousemove', (e) => {
    if (game.phase !== 'aim') return;
    const p = toGame(e);
    if (dragging) {
      dragPower = clamp((p.y - dragStartY) / 260, 0, 1);
      game.setAim(game.aiming.angle, Math.max(0.05, dragPower));
      return;
    }
    // Aim from the hack towards the pointer.
    const angle = Math.atan2(p.x - SHEET.centerX, SHEET.hackY - p.y);
    game.setAim(angle, game.aiming.power);
  });

  canvas.addEventListener('mousedown', (e) => {
    sound.ensure();
    if (game.phase === 'title') {
      game.startMatch();
      return;
    }
    if (game.phase === 'aim') {
      const p = toGame(e);
      dragging = true;
      dragStartY = p.y;
      dragPower = game.aiming.power;
      const angle = Math.atan2(p.x - SHEET.centerX, SHEET.hackY - p.y);
      game.setAim(angle, game.aiming.power);
    } else if (game.phase === 'sliding') {
      game.setSweep(true);
    }
  });

  canvas.addEventListener('mouseup', () => {
    if (dragging && game.phase === 'aim') {
      game.setAim(game.aiming.angle, Math.max(0.05, dragPower));
      game.throwCurrent();
    }
    dragging = false;
    game.setSweep(false);
  });

  canvas.addEventListener('mouseleave', () => {
    dragging = false;
    game.setSweep(false);
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key;
    if (k === 'Enter') {
      if (game.phase === 'title') game.startMatch();
      else if (game.phase === 'endSummary') game.nextEnd();
      return;
    }
    if (k === 'r' || k === 'R') {
      game.resetMatch();
      return;
    }
    if (k === 'm' || k === 'M') {
      sound.toggleMute();
      return;
    }
    if (game.phase === 'aim') {
      if (k === 'ArrowLeft') game.setAim(game.aiming.angle - 0.01, game.aiming.power);
      if (k === 'ArrowRight') game.setAim(game.aiming.angle + 0.01, game.aiming.power);
      if (k === 'ArrowUp') game.setAim(game.aiming.angle, game.aiming.power + 0.05);
      if (k === 'ArrowDown') game.setAim(game.aiming.angle, game.aiming.power - 0.05);
      if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') game.toggleTurn();
      if (k === ' ') {
        e.preventDefault();
        game.throwCurrent();
      }
    } else if (game.phase === 'sliding' && k === ' ') {
      e.preventDefault();
      game.setSweep(true);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') game.setSweep(false);
  });
}
