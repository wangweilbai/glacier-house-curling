// The AI skip: picks a shot for its team, then aims it with human-like error.
// Strategy is simple and readable: take out an enemy stone sitting in the
// house when one is there, otherwise draw to the button; late in the end it
// guards a lead instead of chasing.

import { SHEET, PHYSICS } from './config.js';
import { clamp, dist, gauss, speedForDistance } from './util.js';
import { distanceToButton, stonesInHouse } from './physics.js';

// Decide a shot: { kind, targetX, targetY, speed, angle, turn }.
// `state` carries stones, end, stonesLeft and the score.
export function chooseShot(state, rng) {
  const myTeam = state.currentTeam;
  const foeTeam = 1 - myTeam;
  const myHouse = stonesInHouse(state.stones, myTeam);
  const foeHouse = stonesInHouse(state.stones, foeTeam);
  const stonesLeft = state.stonesLeft[myTeam];
  const endLate = stonesLeft <= 2;

  // 1) Takeout: an enemy stone in the house and we are behind or tied there.
  const takeoutWanted = foeHouse.length > 0 && myHouse.length <= foeHouse.length;
  if (takeoutWanted && rng() < 0.75) {
    const target = foeHouse[0];
    const d = dist(SHEET.centerX, SHEET.hackY, target.x, target.y);
    return aimAt(state, rng, target.x, target.y, 'takeout', {
      speed: speedForDistance(d, PHYSICS.friction) * 1.35 + 60,
    });
  }

  // 2) Guard the lead late in the end: park in front of the house.
  if (endLate && myHouse.length > foeHouse.length && myHouse.length > 0) {
    const gx = SHEET.centerX + (rng() - 0.5) * 90;
    const gy = SHEET.teeY + 150 + rng() * 60;
    const d = dist(SHEET.centerX, SHEET.hackY, gx, gy);
    return aimAt(state, rng, gx, gy, 'guard', {
      speed: Math.max(PHYSICS.drawSpeed, speedForDistance(d, PHYSICS.friction) * 1.02),
    });
  }

  // 3) Draw: to the button, or just behind our own best stone.
  let tx = SHEET.centerX;
  let ty = SHEET.teeY;
  if (myHouse.length > 0) {
    // Draw behind our shot stone to build a cluster.
    tx = SHEET.centerX + (rng() - 0.5) * 50;
    ty = SHEET.teeY + 30 + rng() * 40;
  } else {
    tx = SHEET.centerX + gauss(rng, 12);
    ty = SHEET.teeY + gauss(rng, 14);
  }
  const d = dist(SHEET.centerX, SHEET.hackY, tx, ty);
  return aimAt(state, rng, tx, ty, 'draw', {
    speed: Math.max(PHYSICS.drawSpeed, speedForDistance(d, PHYSICS.friction) * 1.03),
  });
}

// Aim from the hack at (tx, ty) with error; returns the throw parameters.
function aimAt(state, rng, tx, ty, kind, opts) {
  const fromX = SHEET.centerX;
  const fromY = SHEET.hackY;
  // Where the stone must be pointed: correct for curl by aiming slightly
  // against the turn, then add the AI's aiming error.
  const turn = rng() < 0.5 ? 1 : -1;
  const baseAngle = Math.atan2(tx - fromX, fromY - ty);
  const curlComp = 0.03 * turn;
  const err = gauss(rng, 0.006);
  const angle = clamp(baseAngle - curlComp + err, -0.22, 0.22);
  const speed = clamp(opts.speed * (1 + gauss(rng, 0.02)), 60, PHYSICS.maxThrowSpeed);
  return { kind, targetX: tx, targetY: ty, angle, speed, turn };
}

// Should the AI sweep its own sliding stone? Sweep when the projection says
// it will stop short of its target.
export function aiWantsSweep(stone, targetY, targetX) {
  if (!stone.moving) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 40) return false;
  // Remaining travel under swept friction.
  const travel = (speed * speed) / (2 * PHYSICS.frictionSwept);
  const dy = stone.y - targetY; // distance still to cover (y decreases)
  const dx = Math.abs(stone.x - targetX);
  // Sweep if it would stop short, or drift wide of the target.
  return dy > travel * 0.92 || dx > 34;
}
