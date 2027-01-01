// Glacier House Curling — sheet and match configuration.
// The sheet is drawn from above: the hack sits at the bottom, the house at
// the top. y grows downwards, so every delivery travels towards smaller y.
// All distances are in canvas pixels.

export const SHEET = {
  x: 40, // left edge of the ice
  y: 20, // top edge (behind the back line)
  w: 520,
  h: 1040,
  centerX: 300,
  hackY: 990, // where a delivered stone starts
  hogY: 760, // near hog line: a stone must get past it
  farHogY: 300, // far hog line (drawn, not enforced)
  teeY: 150, // centre of the house (the button)
  backY: 96, // back line
  houseR: [72, 48, 26], // 12 ft, 8 ft and 4 ft rings
  stoneR: 16,
};

export const PHYSICS = {
  friction: 62, // px/s^2 on bare ice
  frictionSwept: 30, // px/s^2 while the sweepers work
  curlAccel: 5, // px/s^2 of sideways pull at full speed
  curlSweptFactor: 0.35, // sweeping straightens the run
  restitution: 0.92, // stone-on-stone bounce
  stopSpeed: 5, // slower than this, a stone is at rest
  maxThrowSpeed: 640, // px/s at full power
  guardSpeed: 430,
  drawSpeed: 330, // gentle draw (a floor; distance decides the rest)
  takeoutSpeed: 590,
};

export const MATCH = {
  ends: 8,
  stonesPerTeamPerEnd: 8,
  teams: [
    { id: 0, name: 'Ember', color: '#d8442c', dark: '#8f1f10', handle: '#e86a4a' },
    { id: 1, name: 'Frost', color: '#2b6fd6', dark: '#123a7d', handle: '#6ea8f0' },
  ],
};

export const CANVAS = { w: 1000, h: 1080 };

// Fixed scenes for the screenshots (?shot=start|play|end&seed=N).
export const SHOTS = {
  start: { end: 1, score: [0, 0], hammer: 1 },
  play: { end: 5, score: [2, 1], hammer: 0 },
  end: { end: 3, score: [1, 3], hammer: 1 },
};
