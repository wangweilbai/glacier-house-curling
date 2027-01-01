// Glacier House Curling — sheet, physics and match setup, revised.
// The sheet is viewed from above. The hack is at the bottom, the house at
// the top, and y grows downwards, so every delivery travels towards
// smaller y. All distances are in canvas pixels.

export const SHEET = {
  x: 40, // left edge of the ice
  y: 20, // top edge (just behind the back line)
  w: 520,
  h: 1040,
  centerX: 300,
  hackY: 985, // where a delivered stone starts
  hogY: 755, // near hog line: a stone must travel past it
  farHogY: 295, // far hog line (drawn, not enforced)
  teeY: 148, // centre of the house (the button)
  backY: 94, // back line
  houseR: [74, 50, 27], // 12 ft, 8 ft and 4 ft rings
  stoneR: 16,
};

export const PHYSICS = {
  friction: 64, // px/s^2 on bare ice
  frictionSwept: 30, // px/s^2 while the sweepers work
  curlAccel: 6, // px/s^2 of sideways pull at full speed
  curlSweptFactor: 0.32, // sweeping straightens the run
  restitution: 0.9, // stone-on-stone bounce
  stopSpeed: 6, // slower than this, a stone is at rest
  maxThrowSpeed: 640, // px/s at full power
  guardSpeed: 430,
  drawSpeed: 320, // gentle draw (a floor; distance decides the rest)
  takeoutSpeed: 590,
};

export const MATCH = {
  ends: 8,
  stonesPerTeamPerEnd: 8,
  teams: [
    { id: 0, name: 'Glacier', color: '#0ea5a4', dark: '#065f5e', handle: '#5eead4' },
    { id: 1, name: 'Aurora', color: '#7c3aed', dark: '#4c1d95', handle: '#c4b5fd' },
  ],
};

export const CANVAS = { w: 1000, h: 1080 };

// Fixed scenes for the screenshots (?shot=start|play|end&seed=N).
export const SHOTS = {
  start: { end: 1, score: [0, 0], hammer: 0 },
  play: { end: 6, score: [3, 2], hammer: 1 },
  end: { end: 4, score: [2, 4], hammer: 0 },
};

// How far a stone may be from an enemy stone and still count as a freeze.
export const FREEZE_RANGE = 36;
