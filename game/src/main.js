// Bootstrap: canvas, game loop, deterministic screenshot scenes.
// ?shot=start  — fresh sheet, first stone ready to throw.
// ?shot=play   — mid-end scene: stones from both teams in the house, one
//                stone sliding with a brush trail, score on the board.
// ?shot=end    — end summary: scored stones ringed in gold, overlay shown.
// ?seed=N      — seeds the scene (default 7).

import { CANVAS, SHEET, MATCH, SHOTS } from './config.js';
import { makeSeededRng, clampRange, seededShuffle } from './util.js';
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
  const rng = makeSeededRng(seed * 41 + 11);
  // Shuffle the spot order (seeded, so the scene stays deterministic) and
  // then place a stone on each spot with a small seeded jitter.
  const spots = seededShuffle([
    // [team, x, y] — a believable mid-end position.
    [0, 288, 132], [1, 326, 172], [0, 356, 208], [1, 258, 196],
    [1, 296, 240], [0, 234, 254], [1, 376, 148], [0, 314, 92],
  ], rng);
  for (const [team, x, y] of spots) {
    const s = makeStone(team, x + (rng() - 0.5) * 12, y + (rng() - 0.5) * 12);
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
    const stone = makeStone(0, 288, 560);
    throwStone(stone, -0.02, 300, 1);
    stone.swept = true;
    for (let i = 0; i < 26; i++) {
      stone.trail.push({ x: 288 + (i % 3) * 6 - 6, y: 580 + i * 15, a: 0.5 - i * 0.015 });
    }
    game.currentStone = stone;
    game.phase = 'sliding';
    game.log.push('Glacier stone sliding — sweepers on it!');
  }
  if (shot === 'end') {
    placeSceneStones();
    game.stonesLeft = [0, 0];
    // Score the scene as if the end just finished, then put the intended
    // score back: tallyEnd adds the points to game.score, and the scene's
    // scoreboard should show the SHOTS score, not score + points.
    const sceneScore = [...game.score];
    game.finishEnd();
    game.score = sceneScore;
  }
  return true;
}

const isShot = setupShotScene();

// Freeze the sliding scene for a clean screenshot: keep rendering, but do
// not advance physics in shot mode (the stone hangs mid-slide with its trail).
let last = performance.now();
function frame(now) {
  const dt = clampRange((now - last) / 1000, 0, 0.05);
  last = now;
  if (!isShot) game.update(dt);
  render(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
