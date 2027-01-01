// Small shared helpers: a seeded RNG, clamping, vectors and throw maths.

// SplitMix32: a tiny seeded generator. Feed it any integer seed; the
// function it returns yields uniform numbers in [0, 1).
export function makeSeededRng(seed) {
  let state = seed >>> 0;
  return function () {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  };
}

// Keep `value` inside [low, high].
export function clampRange(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

// Blend from `from` to `to` by `t` (0 gives `from`, 1 gives `to`).
export function mix(from, to, t) {
  return from + (to - from) * t;
}

// Straight-line distance between two points.
export function distance2D(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// Speed that travels `distance` px and stops, under steady deceleration.
export function speedToStopIn(distance, decel) {
  return Math.sqrt(Math.max(0, 2 * decel * distance));
}

// Roughly Gaussian jitter built from a uniform RNG: four draws, centred,
// so most values land near 0 and a few reach about ±2 * spread.
export function gaussianJitter(rng, spread) {
  return (rng() + rng() + rng() + rng() - 2) * spread;
}

// Smoothstep: 0 at or below edge0, 1 at or above edge1, eased in between.
// With equal edges there is no ramp, so it behaves as a plain step.
export function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clampRange((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// A shuffled copy of `items`, driven by `rng` (Fisher-Yates); the input
// array is left untouched.
export function seededShuffle(items, rng) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }
  return shuffled;
}

// A match score as the scoreboard shows it, e.g. "3 : 1".
export function formatScore(score) {
  return score[0] + ' : ' + score[1];
}
