// Bootstrap: canvas, game loop, deterministic screenshot scenes.
// ?shot=start  — fresh sheet, first stone ready to throw.
// ?shot=play   — mid-end scene: stones from both teams in the house, one
//                stone sliding with a brush trail, score on the board.
// ?shot=end    — end summary: scored stones ringed in gold, overlay shown.
// ?seed=N      — seeds the scene (default 7).

import { CANVAS, SHEET, MATCH, SHOTS } from './config.js';
import { mulberry32, clamp } from './util.js';
import { SoundBank } from './audio.js';
import { Game } from './game.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { makeStone, throwStone } from './physics.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

const canvas = document.getElementById('game');
canvas.width = CANVAS.w;
canvas.height = CANVAS.h;
const ctx = canvas.getContext('2d');

const sound = new SoundBank();
const game = new Game(sound);
attachInput(canvas, game, sound);

function placeSceneStones() {
  const rng = mulberry32(seed * 31 + 5);
  const spots = [
    // [team, x, y] — a believable mid-end position.
    [0, 292, 138], [1, 322, 168], [0, 352, 205], [1, 262, 200],
    [1, 300, 236], [0, 238, 258], [1, 372, 152], [0, 318, 96],
  ];
  for (const [team, x, y] of spots) {
    const s = makeStone(team, x + (rng() - 0.5) * 10, y + (rng() - 0.5) * 10);
    game.stones.push(s);
  }
  game.stonesLeft = [3, 3];
}

function setupShotScene() {
  if (!shot || !SHOTS[shot]) return false;
  const cfg = SHOTS[shot];
  game.resetMatch();
  game.score = [...cfg.score];
  game.end = cfg.end;
  game.hammer = cfg.hammer;
  game.phase = 'aim';
  game.currentTeam = 1 - game.hammer;
  if (shot === 'play') {
    placeSceneStones();
    // A live stone mid-slide with a brush trail behind it.
    const stone = makeStone(0, 292, 560);
    throwStone(stone, -0.02, 300, 1);
    stone.swept = true;
    for (let i = 0; i < 26; i++) {
      stone.trail.push({ x: 292 + (i % 3) * 6 - 6, y: 580 + i * 15, a: 0.5 - i * 0.015 });
    }
    game.currentStone = stone;
    game.phase = 'sliding';
    game.log.push('Ember stone sliding — sweepers on it!');
  }
  if (shot === 'end') {
    placeSceneStones();
    game.stonesLeft = [0, 0];
    // Score the scene as if the end just finished.
    game.finishEnd();
  }
  return true;
}

const isShot = setupShotScene();

// Freeze the sliding scene for a clean screenshot: keep rendering, but do
// not advance physics in shot mode (the stone hangs mid-slide with its trail).
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!isShot) game.update(dt);
  render(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
