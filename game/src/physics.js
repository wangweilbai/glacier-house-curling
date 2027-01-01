// Stone physics: friction, curl, collisions and going out of play.
// A stone is { x, y, vx, vy, team, turn, moving, out, swept, trail }.
// Units are sheet pixels and seconds; a delivery travels towards smaller y.

import { SHEET, PHYSICS } from './config.js';
import { clamp, dist } from './util.js';

export function makeStone(team, x, y) {
  return {
    x, y, vx: 0, vy: 0,
    team, turn: 1, // +1 curls right, -1 curls left
    moving: false, out: false, removed: false,
    swept: false, // sweepers are working this stone right now
    trail: [], // brush-trail points {x, y, a}
    spin: 0,
  };
}

// Launch a stone from the hack. `angle` is radians off straight up
// (negative aims left), `speed` in px/s, `turn` +1 or -1.
export function throwStone(stone, angle, speed, turn) {
  stone.vx = Math.sin(angle) * speed;
  stone.vy = -Math.cos(angle) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.spin = turn * 2.2;
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step. `sweeping` is true while a sweeper works this stone.
// Returns nothing; `onCollide` hears stops and hits for sound.
export function stepStone(stone, dt, sweeping, onCollide) {
  if (!stone.moving) return;
  const speed = speedOf(stone);
  if (speed <= 0) {
    stone.moving = false;
    return;
  }

  // Friction is lower while sweeping. Once friction has worn the stone down
  // to a crawl it stops outright — curl must not revive it.
  const decel = sweeping ? PHYSICS.frictionSwept : PHYSICS.friction;
  const ns = Math.max(0, speed - decel * dt);
  if (ns <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    if (onCollide) onCollide({ type: 'stop', stone });
    return;
  }
  stone.vx *= ns / speed;
  stone.vy *= ns / speed;

  // Curl: sideways acceleration, stronger at speed, eased by sweeping.
  const curlFactor = sweeping ? PHYSICS.curlSweptFactor : 1;
  const curl = PHYSICS.curlAccel * curlFactor * (ns / PHYSICS.maxThrowSpeed);
  // Perpendicular to travel: for upward motion, +curl turns right.
  const px = -stone.vy / ns;
  const py = stone.vx / ns;
  stone.vx += px * curl * stone.turn * dt;
  stone.vy += py * curl * stone.turn * dt;

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.spin += stone.turn * dt * 2;

  // Brush trail: swept spots just ahead of the stone.
  if (sweeping) {
    stone.trail.push({ x: stone.x, y: stone.y + 26, a: 0.4 });
    if (stone.trail.length > 90) stone.trail.shift();
  }
  for (const p of stone.trail) p.a *= Math.pow(0.4, dt);
}

// Circle collisions between every pair of stones.
// A stone knocked off the sheet is flagged `out` by checkOut, not here.
export function resolveCollisions(stones, onHit) {
  const r = SHEET.stoneR;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.removed || b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = r * 2;
      if (d >= min || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      // Push the overlap apart.
      const overlap = (min - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // Impulse along the normal (equal mass, restitution e).
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) continue; // already moving apart
      const impulse = (-(1 + PHYSICS.restitution) * vn) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      const strength = clamp(Math.abs(vn) / PHYSICS.maxThrowSpeed, 0, 1);
      if (strength > 0.08) {
        // Wake a stone only when the hit leaves it with real speed; a tap
        // that dies below stopSpeed leaves it at rest.
        if (Math.hypot(a.vx, a.vy) > PHYSICS.stopSpeed) a.moving = true;
        if (Math.hypot(b.vx, b.vy) > PHYSICS.stopSpeed) b.moving = true;
        if (onHit) onHit({ type: 'collide', strength, a, b });
      }
    }
  }
}

// Out-of-play checks: the stone's centre has clearly crossed the line.
// A stone that far out cannot come back (there are no walls), so the caller
// removes it at once, moving or stopped.
export function checkOut(stone) {
  if (stone.x < SHEET.x - 4 || stone.x > SHEET.x + SHEET.w + 4) return 'side';
  if (stone.y < SHEET.backY - 4) return 'back';
  return null;
}

// Hog-line rule: a stone that stops short of the near hog line is removed.
export function checkHog(stone) {
  return !stone.moving && stone.y > SHEET.hogY;
}

export function distanceToButton(stone) {
  return dist(stone.x, stone.y, SHEET.centerX, SHEET.teeY);
}

// Stones of `team` sitting in the house, nearest first.
// The house counts as within the outer ring.
export function stonesInHouse(stones, team) {
  return stones
    .filter((s) => !s.removed && !s.out && s.team === team && distanceToButton(s) <= SHEET.houseR[0] + SHEET.stoneR)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}
