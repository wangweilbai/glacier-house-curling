// Match state machine: ends, turns, throws, AI turns, scoring.
// Phases: title → aim → sliding → aim … → endSummary → aim … → matchOver.
// Team 0 (Glacier) and team 1 (Aurora) alternate stones; the hammer (last
// stone) goes to the team that did not score the previous end. If the
// match is tied after 8 ends, a sudden-death extra end decides it.

import { SHEET, MATCH, PHYSICS } from './config.js';
import { clampRange, makeSeededRng } from './util.js';
import { makeStone, throwStone, stepStone, resolveStoneImpacts, checkOut, checkHog, distanceToButton, stonesInHouse } from './physics.js';
import { chooseShot, aiWantsSweep, isFrozenTo } from './ai.js';
import { MatchStats } from './stats.js';

export class Game {
  constructor(sound) {
    this.sound = sound;
    this.rng = makeSeededRng((Math.random() * 1e9) | 0);
    this.stats = new MatchStats();
    this.resetMatch();
  }

  resetMatch() {
    this.score = [0, 0];
    this.end = 1;
    this.hammer = 1; // Aurora throws last in the first end
    this.endResults = []; // { end, winner, points } per finished end
    this.extraEndPlayed = false;
    this.extraEnd = false;
    this.stats.reset();
    this.log = ['Welcome to Glacier House.', 'Glacier throws first — Aurora holds the hammer.'];
    this.lastScore = null;
    this.phase = 'title';
    this.stones = [];
    this.currentStone = null;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.sweeping = false;
    this.aiShot = null;
    this.aiTimer = 0;
    this.lastThrow = null;
    this.openEnd();
  }

  openEnd() {
    this.stones = [];
    this.stonesLeft = [MATCH.stonesPerTeamPerEnd, MATCH.stonesPerTeamPerEnd];
    // Hammer throws last: with 8 stones each, the hammer team throws second.
    this.currentTeam = 1 - this.hammer;
    this.currentStone = null;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.phase = this.phase === 'title' ? 'title' : 'aim';
    const label = this.extraEnd ? 'Sudden-death extra end' : `End ${this.end}`;
    this.log.push(`${label} — ${MATCH.teams[this.currentTeam].name} to throw.`);
  }

  startMatch() {
    this.phase = 'aim';
    this.log.push('Match on! Good curling.');
  }

  // --- player input -------------------------------------------------------

  setAim(angle, power) {
    if (this.phase !== 'aim') return;
    this.aiming.angle = clampRange(angle, -0.22, 0.22);
    this.aiming.power = clampRange(power, 0.05, 1);
  }

  toggleTurn() {
    if (this.phase !== 'aim') return;
    this.aiming.turn = -this.aiming.turn;
  }

  // How hard the player is throwing, as a shot kind, from the aim power.
  playerKind() {
    return this.aiming.power >= 0.85 ? 'takeout' : 'draw';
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
    const kind = this.playerKind();
    this.lastThrow = { kind, team, foeInHouse: stonesInHouse(this.stones, 1 - team).length };
    this.stats.noteThrow(team, kind);
    this.log.push(`${MATCH.teams[team].name} delivers — power ${Math.round(this.aiming.power * 100)}%.`);
    return true;
  }

  setSweep(on) {
    this.sweeping = on && this.phase === 'sliding';
    if (this.currentStone) this.currentStone.swept = this.sweeping;
    this.sound.sweep(this.sweeping);
  }

  // --- AI -----------------------------------------------------------------

  queueAiTurn() {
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
        this.lastThrow = { kind: this.aiShot.kind, team, foeInHouse: stonesInHouse(this.stones, 1 - team).length };
        this.stats.noteThrow(team, this.aiShot.kind);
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
      stepStone(s, dt, s === stone && sweeping, () => {});
    }
    resolveStoneImpacts(all, (e) => {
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
    if (!stillMoving) this.settleThrow();
  }

  // What the delivered stone actually achieved, once everything stops.
  // A stone that went out itself can still have taken an enemy stone with
  // it, so the takeout check comes before the out-of-play check.
  classifyOutcome(stone) {
    const foeAfter = stonesInHouse(this.stones, 1 - stone.team).length;
    if (this.lastThrow && foeAfter < this.lastThrow.foeInHouse) return 'takeout';
    if (stone.removed || stone.out) return 'miss';
    if (isFrozenTo(stone, this.stones)) return 'freeze';
    if (stonesInHouse(this.stones, stone.team).some((s) => s === stone)) return 'draw';
    return 'miss';
  }

  settleThrow() {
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
      // Credit the throw by what it did, not what it meant to do.
      if (this.lastThrow && this.lastThrow.team === stone.team) {
        const outcome = this.classifyOutcome(stone);
        this.stats.noteOutcome(stone.team, outcome, this.lastThrow.kind);
        if (outcome === 'freeze') {
          this.log.push(`${MATCH.teams[stone.team].name} freezes onto an enemy stone!`);
        } else if (outcome === 'takeout') {
          this.log.push(`${MATCH.teams[stone.team].name} takes an enemy stone out!`);
        }
      }
    }
    this.currentStone = null;
    this.aiShot = null;
    this.lastThrow = null;

    if (this.stonesLeft[0] === 0 && this.stonesLeft[1] === 0) {
      this.tallyEnd();
      return;
    }
    // Next thrower: alternate, but the hammer team throws the last stone.
    this.currentTeam = 1 - this.currentTeam;
    // If the next team has no stones left, hand back (cannot happen with
    // equal counts, but keep the guard for safety).
    if (this.stonesLeft[this.currentTeam] === 0) this.currentTeam = 1 - this.currentTeam;
    this.aiming = { angle: 0, power: 0.45, turn: 1 };
    this.phase = 'aim';
    // AI plays team 1 (Aurora). Team 0 (Glacier) is the human.
    if (this.currentTeam === 1) this.queueAiTurn();
  }

  tallyEnd() {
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
    this.stats.noteEnd(this.end, team, points, [inHouse0.length, inHouse1.length]);
    this.endResults.push({ end: this.end, winner: team, points });
    this.lastScore = { team, points, stones: scoring };
    this.phase = 'endSummary';
  }

  // Kept for the screenshot scenes, which score an end directly.
  finishEnd() {
    this.tallyEnd();
  }

  nextEnd() {
    if (this.phase !== 'endSummary') return;
    if (this.end >= MATCH.ends) {
      // Tied after 8 ends: one sudden-death extra end decides the match.
      if (this.score[0] === this.score[1] && !this.extraEndPlayed) {
        this.extraEndPlayed = true;
        this.extraEnd = true;
        this.end = MATCH.ends + 1;
        this.lastScore = null;
        this.openEnd();
        this.phase = 'aim';
        this.log.push('Sudden death! One extra end decides the Cup.');
        if (this.currentTeam === 1) this.queueAiTurn();
        return;
      }
      this.phase = 'matchOver';
      const w = this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1;
      this.log.push(w === null ? 'The match is drawn.' : `${MATCH.teams[w].name} wins the Glacier Cup ${this.score[0]}–${this.score[1]}!`);
      return;
    }
    this.end++;
    this.lastScore = null;
    this.openEnd();
    this.phase = 'aim';
    if (this.currentTeam === 1) this.queueAiTurn();
  }

  // Distance of the closest stone of each team, for the HUD/debug.
  closestDistances() {
    return [0, 1].map((t) => {
      const inHouse = stonesInHouse(this.stones, t);
      return inHouse.length ? distanceToButton(inHouse[0]) : Infinity;
    });
  }
}
