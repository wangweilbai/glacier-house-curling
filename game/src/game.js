// Match state machine: ends, turns, throws, AI turns, scoring.
// Phases: title → aim → sliding → aim … → endSummary → aim … → matchOver.
// Team 0 (Ember) and team 1 (Frost) alternate stones; the hammer (last stone)
// goes to the team that did not score the previous end.

import { SHEET, MATCH, PHYSICS } from './config.js';
import { clamp, dist, mulberry32 } from './util.js';
import { makeStone, throwStone, stepStone, resolveCollisions, checkOut, checkHog, distanceToButton, stonesInHouse } from './physics.js';
import { chooseShot, aiWantsSweep } from './ai.js';

export class Game {
  constructor(sound) {
    this.sound = sound;
    this.rng = mulberry32((Math.random() * 1e9) | 0);
    this.resetMatch();
  }

  resetMatch() {
    this.score = [0, 0];
    this.end = 1;
    this.hammer = 1; // Frost throws last in the first end
    this.log = ['Welcome to Glacier House.', 'Ember throws first — Frost holds the hammer.'];
    this.lastScore = null;
    this.phase = 'title';
    this.stones = [];
    this.currentStone = null;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.sweeping = false;
    this.aiShot = null;
    this.aiTimer = 0;
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.stonesLeft = [MATCH.stonesPerTeamPerEnd, MATCH.stonesPerTeamPerEnd];
    // Hammer throws last: with 8 stones each, the hammer team throws second.
    this.currentTeam = 1 - this.hammer;
    this.currentStone = null;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.phase = this.phase === 'title' ? 'title' : 'aim';
    this.log.push(`End ${this.end} — ${MATCH.teams[this.currentTeam].name} to throw.`);
  }

  startMatch() {
    this.phase = 'aim';
    this.log.push('Match on! Good curling.');
  }

  // --- player input -------------------------------------------------------

  setAim(angle, power) {
    if (this.phase !== 'aim') return;
    this.aiming.angle = clamp(angle, -0.22, 0.22);
    this.aiming.power = clamp(power, 0.05, 1);
  }

  toggleTurn() {
    if (this.phase !== 'aim') return;
    this.aiming.turn = -this.aiming.turn;
  }

  throwCurrent() {
    if (this.phase !== 'aim') return false;
    const team = this.currentTeam;
    const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
    const speed = 60 + this.aiming.power * (PHYSICS.maxThrowSpeed - 60);
    throwStone(stone, this.aiming.angle, speed, this.aiming.turn);
    this.currentStone = stone;
    this.stonesLeft[team]--;
    this.phase = 'sliding';
    this.sound.deliver();
    this.log.push(`${MATCH.teams[team].name} delivers — power ${Math.round(this.aiming.power * 100)}%.`);
    return true;
  }

  setSweep(on) {
    this.sweeping = on && this.phase === 'sliding';
    if (this.currentStone) this.currentStone.swept = this.sweeping;
    this.sound.sweep(this.sweeping);
  }

  // --- AI -----------------------------------------------------------------

  beginAiTurn() {
    this.phase = 'ai';
    this.aiTimer = 0.9 + this.rng() * 0.7;
    this.aiShot = chooseShot(this, this.rng);
  }

  // --- per-frame update ---------------------------------------------------

  update(dt) {
    if (this.phase === 'ai') {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        const team = this.currentTeam;
        const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
        throwStone(stone, this.aiShot.angle, this.aiShot.speed, this.aiShot.turn);
        this.currentStone = stone;
        this.stonesLeft[team]--;
        this.phase = 'sliding';
        this.sound.deliver();
        this.log.push(`${MATCH.teams[team].name} (AI) plays a ${this.aiShot.kind}.`);
      }
      return;
    }
    if (this.phase !== 'sliding') return;

    const stone = this.currentStone;
    if (!stone) return;

    // AI sweeps its own stone when the projection says it will come up short.
    let sweeping = this.sweeping;
    if (this.aiShot && this.currentTeam === 1) {
      sweeping = aiWantsSweep(stone, this.aiShot.targetY, this.aiShot.targetX);
    }
    stone.swept = sweeping;

    // Step every stone: a resting stone a collision wakes up needs friction
    // too, or its moving flag never clears and the throw never settles.
    const all = [...this.stones, stone];
    for (const s of all) {
      stepStone(s, dt, s === stone && sweeping, (e) => {
        if (e.type === 'stop' && e.stone === stone) { /* settled below */ }
      });
    }
    resolveCollisions(all, (e) => {
      if (e.type === 'collide') this.sound.click(e.strength);
    });

    // Sliding sound follows the fastest stone.
    let top = 0;
    for (const s of [...this.stones, stone]) {
      if (s.moving) top = Math.max(top, Math.hypot(s.vx, s.vy));
    }
    this.sound.slide(top / PHYSICS.maxThrowSpeed);

    // Stones leaving the sheet.
    for (const s of [...this.stones, stone]) {
      if (s.removed) continue;
      const out = checkOut(s);
      if (out) {
        s.removed = true;
        s.out = true;
        this.log.push(`A ${MATCH.teams[s.team].name} stone slides out (${out}).`);
      }
    }

    const stillMoving = [...this.stones, stone].some((s) => s.moving);
    if (!stillMoving) this.finishThrow();
  }

  finishThrow() {
    const stone = this.currentStone;
    this.sound.slide(0);
    this.sound.sweep(false);
    this.sweeping = false;
    if (stone) {
      if (checkHog(stone)) {
        stone.removed = true;
        this.log.push(`${MATCH.teams[stone.team].name} stone stops short of the hog line — removed.`);
      } else if (!stone.removed) {
        this.stones.push(stone);
      }
    }
    this.currentStone = null;
    this.aiShot = null;

    if (this.stonesLeft[0] === 0 && this.stonesLeft[1] === 0) {
      this.finishEnd();
      return;
    }
    // Next thrower: alternate, but the hammer team throws the last stone.
    this.currentTeam = 1 - this.currentTeam;
    // If the next team has no stones left, hand back (cannot happen with
    // equal counts, but keep the guard for safety).
    if (this.stonesLeft[this.currentTeam] === 0) this.currentTeam = 1 - this.currentTeam;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.phase = 'aim';
    // AI plays team 1 (Frost). Team 0 (Ember) is the human.
    if (this.currentTeam === 1) this.beginAiTurn();
  }

  finishEnd() {
    const inHouse0 = stonesInHouse(this.stones, 0);
    const inHouse1 = stonesInHouse(this.stones, 1);
    let team = null;
    let points = 0;
    let scoring = [];
    if (inHouse0.length > 0 && (inHouse1.length === 0 || distanceToButton(inHouse0[0]) < distanceToButton(inHouse1[0]))) {
      team = 0;
      scoring = inHouse0.filter((s) => distanceToButton(s) < (inHouse1.length ? distanceToButton(inHouse1[0]) : Infinity));
      points = scoring.length;
    } else if (inHouse1.length > 0 && (inHouse0.length === 0 || distanceToButton(inHouse1[0]) < distanceToButton(inHouse0[0]))) {
      team = 1;
      scoring = inHouse1.filter((s) => distanceToButton(s) < (inHouse0.length ? distanceToButton(inHouse0[0]) : Infinity));
      points = scoring.length;
    }
    if (team !== null) {
      this.score[team] += points;
      this.hammer = 1 - team; // the scored-against team takes the hammer
      this.log.push(`End ${this.end}: ${MATCH.teams[team].name} scores ${points}.`);
      this.sound.chime();
    } else {
      this.hammer = 1 - this.hammer; // blank end: hammer switches
      this.log.push(`End ${this.end}: blank — no score.`);
    }
    this.lastScore = { team, points, stones: scoring };
    this.phase = 'endSummary';
  }

  nextEnd() {
    if (this.phase !== 'endSummary') return;
    if (this.end >= MATCH.ends) {
      this.phase = 'matchOver';
      const w = this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1;
      this.log.push(w === null ? 'The match is drawn.' : `${MATCH.teams[w].name} wins the Glacier Cup ${this.score[0]}–${this.score[1]}!`);
      return;
    }
    this.end++;
    this.lastScore = null;
    this.startEnd();
    this.phase = 'aim';
    if (this.currentTeam === 1) this.beginAiTurn();
  }

  // Distance of the closest stone of each team, for the HUD/debug.
  closestDistances() {
    return [0, 1].map((t) => {
      const inHouse = stonesInHouse(this.stones, t);
      return inHouse.length ? distanceToButton(inHouse[0]) : Infinity;
    });
  }
}
