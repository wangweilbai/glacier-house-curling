// Small helpers: a seeded RNG, clamping, vectors and throw maths.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

// Speed needed to travel `distance` px and stop, under steady deceleration.
export function speedForDistance(distance, decel) {
  return Math.sqrt(2 * decel * Math.max(0, distance));
}

// Roughly Gaussian error built from a uniform RNG.
export function gauss(rng, spread) {
  return (rng() + rng() + rng() - 1.5) * (2 * spread) / 1.5;
}

export function fmtScore(score) {
  return `${score[0]} : ${score[1]}`;
}
