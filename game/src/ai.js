// The AI skip: reads the sheet, picks a shot, then aims it with
// human-like error. The plan depends on the score: trailing late in the
// match it chases the button, leading late it guards, and tied it looks
// for a freeze — parking a stone touching an enemy stone so the enemy
// cannot be taken out without moving its own stone too.
//
// Shot kinds: 'draw' (to the button or behind a friendly stone),
// 'takeout' (remove an enemy stone), 'freeze' (touch an enemy stone),
// 'guard' (park in front of the house).

import { SHEET, PHYSICS, FREEZE_RANGE } from './config.js';
import { clampRange, distance2D, gaussianJitter, speedToStopIn } from './util.js';
import { distanceToButton, stonesInHouse } from './physics.js';

// The AI is not perfect: its aim wobbles and its weight is off. The wobble
// grows when the shot is hard (a freeze is harder than a draw) and shrinks
// slightly when the team is behind — the skip concentrates.
const BASE_ERROR = 0.007;
const ERROR_BY_KIND = { draw: 1.0, guard: 1.1, takeout: 1.4, freeze: 1.7 };

function errorSpread(kind, trailing) {
  const base = BASE_ERROR * (ERROR_BY_KIND[kind] ?? 1);
  return trailing ? base * 0.85 : base;
}

// Decide a shot: { kind, targetX, targetY, speed, angle, turn }.
// `state` carries stones, end, stonesLeft, score and currentTeam.
export function chooseShot(state, rng) {
  const myTeam = state.currentTeam;
  const foeTeam = 1 - myTeam;
  const myHouse = stonesInHouse(state.stones, myTeam);
  const foeHouse = stonesInHouse(state.stones, foeTeam);
  const stonesLeft = state.stonesLeft[myTeam];
  const myScore = state.score[myTeam];
  const foeScore = state.score[foeTeam];
  const trailing = myScore < foeScore;
  const leading = myScore > foeScore;
  const lateEnd = stonesLeft <= 3;
  const lastStone = stonesLeft === 1;
  // Trailing by three or more with the last stone: a freeze cannot score,
  // so forget it and draw dead on the button instead.
  const desperate = trailing && foeScore - myScore >= 3 && lastStone;

  // 1) Freeze: an enemy stone sits on the button and we have a stone to
  // park against it. Only worth it when we are not already lying shot.
  const buttonStone = foeHouse[0];
  const freezeOpen =
    buttonStone &&
    distanceToButton(buttonStone) < 42 &&
    myHouse.length <= foeHouse.length;
  if (freezeOpen && !desperate && rng() < (lastStone ? 0.55 : 0.4)) {
    return freezeOn(state, rng, buttonStone, trailing);
  }

  // 2) Takeout: an enemy stone in the house and we are behind or tied
  // there. A takeout is the fastest way to steal the end.
  const takeoutWanted = foeHouse.length > 0 && myHouse.length <= foeHouse.length;
  if (takeoutWanted && rng() < 0.7) {
    const target = foeHouse[0];
    const d = distance2D(SHEET.centerX, SHEET.hackY, target.x, target.y);
    return sightShot(state, rng, target.x, target.y, 'takeout', {
      speed: speedToStopIn(d, PHYSICS.friction) * 1.38 + 65,
      trailing,
    });
  }

  // 3) Guard a lead late in the end: park in front of the house so the
  // enemy has to go around our stone to reach the button.
  if (lateEnd && leading && myHouse.length > 0 && myHouse.length >= foeHouse.length) {
    const gx = SHEET.centerX + (rng() - 0.5) * 100;
    const gy = SHEET.teeY + 155 + rng() * 55;
    const d = distance2D(SHEET.centerX, SHEET.hackY, gx, gy);
    return sightShot(state, rng, gx, gy, 'guard', {
      speed: Math.max(PHYSICS.drawSpeed, speedToStopIn(d, PHYSICS.friction) * 1.02),
      trailing,
    });
  }

  // 4) Draw: to the button, or just behind our own best stone to build a
  // cluster. Trailing with the last stone, aim dead on the button.
  let tx = SHEET.centerX;
  let ty = SHEET.teeY;
  if (lastStone && trailing) {
    tx = SHEET.centerX + gaussianJitter(rng, 8);
    ty = SHEET.teeY + gaussianJitter(rng, 10);
  } else if (myHouse.length > 0) {
    tx = SHEET.centerX + (rng() - 0.5) * 55;
    ty = SHEET.teeY + 28 + rng() * 42;
  } else {
    tx = SHEET.centerX + gaussianJitter(rng, 12);
    ty = SHEET.teeY + gaussianJitter(rng, 14);
  }
  const d = distance2D(SHEET.centerX, SHEET.hackY, tx, ty);
  return sightShot(state, rng, tx, ty, 'draw', {
    speed: Math.max(PHYSICS.drawSpeed, speedToStopIn(d, PHYSICS.friction) * 1.03),
    trailing,
  });
}

// Park our stone touching `enemy`, on the button side of it, so it cannot
// be removed cleanly. The aim point is just short of the enemy stone,
// offset towards the button by a stone's width.
function freezeOn(state, rng, enemy, trailing) {
  const dx = SHEET.centerX - enemy.x;
  const dy = SHEET.teeY - enemy.y;
  const len = Math.hypot(dx, dy) || 1;
  const gap = SHEET.stoneR * 2 - 3;
  const tx = enemy.x + (dx / len) * gap;
  const ty = enemy.y + (dy / len) * gap;
  const d = distance2D(SHEET.centerX, SHEET.hackY, tx, ty);
  return sightShot(state, rng, tx, ty, 'freeze', {
    speed: Math.max(PHYSICS.drawSpeed, speedToStopIn(d, PHYSICS.friction) * 1.01),
    trailing,
  });
}

// Aim from the hack at (tx, ty) with error; returns the throw parameters.
function sightShot(state, rng, tx, ty, kind, opts) {
  const fromX = SHEET.centerX;
  const fromY = SHEET.hackY;
  // Where the stone must be pointed: correct for curl by aiming slightly
  // against the turn, then add the AI's aiming error.
  const turn = rng() < 0.5 ? 1 : -1;
  const baseAngle = Math.atan2(tx - fromX, fromY - ty);
  const curlComp = 0.032 * turn;
  const err = gaussianJitter(rng, errorSpread(kind, opts.trailing));
  const angle = clampRange(baseAngle - curlComp + err, -0.22, 0.22);
  const speed = clampRange(opts.speed * (1 + gaussianJitter(rng, 0.022)), 60, PHYSICS.maxThrowSpeed);
  return { kind, targetX: tx, targetY: ty, angle, speed, turn };
}

// Should the AI sweep its own sliding stone? Sweep when the projection
// says it will stop short of its target, or drift wide of it.
export function aiWantsSweep(stone, targetY, targetX) {
  if (!stone.moving) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 40) return false;
  // Remaining travel under swept friction.
  const travel = (speed * speed) / (2 * PHYSICS.frictionSwept);
  const dy = stone.y - targetY; // distance still to cover (y decreases)
  const dx = Math.abs(stone.x - targetX);
  // Sweep if it would stop short, or drift wide of the target.
  return dy > travel * 0.9 || dx > 30;
}

// Is `stone` frozen to an enemy stone — close enough that a takeout would
// move both? Used by the match stats to credit a freeze.
export function isFrozenTo(stone, stones) {
  for (const other of stones) {
    if (other === stone || other.removed || other.team === stone.team) continue;
    if (distance2D(stone.x, stone.y, other.x, other.y) <= FREEZE_RANGE) return true;
  }
  return false;
}
