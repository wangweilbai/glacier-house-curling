// All drawing, organised as a Renderer: the sheet from above, stones,
// brush trails, aim guide, side panels and overlays. Flat colours with
// soft gradients; no image assets, nothing loaded from the network.

import { SHEET, MATCH, CANVAS } from './config.js';
import { clampRange, smoothstep } from './util.js';
import { distanceToButton } from './physics.js';

const PANEL_X = 600;
const PANEL_W = CANVAS.w - PANEL_X - 24;

// Pre-rendered ice texture (pebbles, sheen and scrape lines) so the sheet
// is not flat white.
let icePattern = null;
function makeIce(ctx) {
  const off = document.createElement('canvas');
  off.width = SHEET.w;
  off.height = SHEET.h;
  const c = off.getContext('2d');
  const g = c.createLinearGradient(0, 0, SHEET.w, SHEET.h);
  g.addColorStop(0, '#f2f8fc');
  g.addColorStop(0.5, '#e4f1f9');
  g.addColorStop(1, '#d9e9f4');
  c.fillStyle = g;
  c.fillRect(0, 0, SHEET.w, SHEET.h);
  // Pebble speckles.
  let seed = 987654321;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  c.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    c.beginPath();
    c.arc(x, y, rnd() * 1.5 + 0.4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(110,150,180,0.09)';
  for (let i = 0; i < 700; i++) {
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    c.beginPath();
    c.arc(x, y, rnd() * 1.1 + 0.3, 0, Math.PI * 2);
    c.fill();
  }
  // Faint scrape lines running down the sheet, left by old stones.
  c.strokeStyle = 'rgba(90,130,165,0.10)';
  c.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const x = 30 + rnd() * (SHEET.w - 60);
    const y0 = rnd() * SHEET.h * 0.7;
    const len = 60 + rnd() * 180;
    c.beginPath();
    c.moveTo(x, y0);
    c.lineTo(x + (rnd() - 0.5) * 8, y0 + len);
    c.stroke();
  }
  icePattern = ctx.createPattern(off, 'no-repeat');
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function strokeLine(ctx, x1, y1, x2, y2, color, width) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

class Renderer {
  drawSheet(ctx) {
    if (!icePattern) makeIce(ctx);
    // Boards and surround.
    ctx.fillStyle = '#22485e';
    ctx.fillRect(0, 0, SHEET.x + SHEET.w + 16, CANVAS.h);
    ctx.fillStyle = '#18344a';
    ctx.fillRect(SHEET.x + SHEET.w + 8, 0, 8, CANVAS.h);
    // Ice.
    ctx.save();
    ctx.translate(SHEET.x, SHEET.y);
    ctx.fillStyle = icePattern;
    ctx.fillRect(0, 0, SHEET.w, SHEET.h);

    // Painted lines.
    const ty = SHEET.teeY - SHEET.y;
    strokeLine(ctx, 0, ty, SHEET.w, ty, 'rgba(40,90,140,0.55)', 3); // tee line
    strokeLine(ctx, 0, SHEET.hogY - SHEET.y, SHEET.w, SHEET.hogY - SHEET.y, 'rgba(200,60,40,0.75)', 5); // near hog
    strokeLine(ctx, 0, SHEET.farHogY - SHEET.y, SHEET.w, SHEET.farHogY - SHEET.y, 'rgba(200,60,40,0.75)', 5); // far hog
    strokeLine(ctx, 0, SHEET.backY - SHEET.y, SHEET.w, SHEET.backY - SHEET.y, 'rgba(40,90,140,0.55)', 3); // back line
    strokeLine(ctx, SHEET.w / 2, 0, SHEET.w / 2, SHEET.h, 'rgba(40,90,140,0.45)', 2); // centre line
    // Hack: two footholds at the bottom.
    ctx.fillStyle = '#1d3849';
    ctx.fillRect(SHEET.w / 2 - 34, SHEET.hackY - SHEET.y - 6, 26, 12);
    ctx.fillRect(SHEET.w / 2 + 8, SHEET.hackY - SHEET.y - 6, 26, 12);

    // The house: red, white and blue rings with a gold outer edge.
    const hy = SHEET.teeY - SHEET.y;
    const hx = SHEET.w / 2;
    disc(ctx, hx, hy, SHEET.houseR[0] + 3, '#f5b81e');
    disc(ctx, hx, hy, SHEET.houseR[0], '#c93a2b');
    disc(ctx, hx, hy, SHEET.houseR[1], '#f4f8fb');
    disc(ctx, hx, hy, SHEET.houseR[2], '#2b6fd6');
    disc(ctx, hx, hy, 7, '#f4f8fb');
    ctx.restore();
  }

  // Brush trail: fading strokes the sweepers left behind.
  drawTrail(ctx, stone) {
    for (const p of stone.trail) {
      if (p.a < 0.02) continue;
      ctx.save();
      ctx.globalAlpha = p.a * 0.45;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - 16, p.y - 9);
      ctx.lineTo(p.x + 16, p.y + 9);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawStone(ctx, stone, highlight = false) {
    const team = MATCH.teams[stone.team];
    const r = SHEET.stoneR;
    // Speed lines behind a moving stone.
    if (stone.moving) {
      const speed = Math.hypot(stone.vx, stone.vy);
      const nx = speed > 0 ? -stone.vx / speed : 0;
      const ny = speed > 0 ? -stone.vy / speed : 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 9;
        const bx = stone.x + nx * (r + 8) - ny * off;
        const by = stone.y + ny * (r + 8) + nx * off;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + nx * 14, by + ny * 14);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Soft shadow.
    ctx.beginPath();
    ctx.ellipse(stone.x + 3, stone.y + 4, r, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,40,60,0.22)';
    ctx.fill();
    // Granite body.
    const g = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 2, stone.x, stone.y, r);
    g.addColorStop(0, '#96a2ad');
    g.addColorStop(0.55, '#5d6b78');
    g.addColorStop(1, '#39434d');
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    // Running band.
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r - 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Handle, coloured by team, rotated to show the turn.
    ctx.save();
    ctx.translate(stone.x, stone.y);
    ctx.rotate(stone.spin * 0.12);
    ctx.fillStyle = team.handle;
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-4, -r - 2, 8, r + 2, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r + 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.fill();
    ctx.restore();
    // Scoring highlight: a gold ring on stones that count.
    if (highlight) {
      ctx.beginPath();
      ctx.arc(stone.x, stone.y, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5b81e';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  drawStones(ctx, game) {
    const scored = game.lastScore?.stones ?? [];
    // Brush trails under the stones.
    for (const s of game.stones) if (!s.removed) this.drawTrail(ctx, s);
    if (game.currentStone && !game.currentStone.removed) this.drawTrail(ctx, game.currentStone);
    // Resting stones first, then moving ones on top.
    for (const s of game.stones) {
      if (s.removed || s.moving) continue;
      this.drawStone(ctx, s, scored.includes(s));
    }
    for (const s of game.stones) {
      if (s.removed || !s.moving) continue;
      this.drawStone(ctx, s, scored.includes(s));
    }
    if (game.currentStone && !game.currentStone.removed) {
      this.drawStone(ctx, game.currentStone, scored.includes(game.currentStone));
    }
    // The stone waiting on the hack while aiming.
    if (game.phase === 'aim') {
      this.drawStone(ctx, { x: SHEET.centerX, y: SHEET.hackY, team: game.currentTeam, spin: 0, moving: false, vx: 0, vy: 0 });
    }
  }

  drawAim(ctx, game) {
    if (game.phase !== 'aim' || game.aiming == null) return;
    const { angle, power, turn } = game.aiming;
    const x0 = SHEET.centerX;
    const y0 = SHEET.hackY;
    const len = 300 + power * 420;
    const ex = x0 + Math.sin(angle) * len;
    const ey = y0 - Math.cos(angle) * len;
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(20,60,90,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    // Curl chevrons at the end of the aim line.
    ctx.strokeStyle = turn > 0 ? '#c93a2b' : '#2b6fd6';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const cy = ey - 14 - i * 12;
      ctx.beginPath();
      ctx.moveTo(ex - 10, cy + 8);
      ctx.lineTo(ex + (turn > 0 ? 8 : -8), cy);
      ctx.lineTo(ex + 10, cy + 8);
      ctx.stroke();
    }
    // Power bar under the hack, with tick marks.
    const bw = 180;
    const bx = x0 - bw / 2;
    const by = SHEET.hackY + 34;
    ctx.fillStyle = 'rgba(10,30,45,0.72)';
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 6, bw + 12, 38, 8);
    ctx.fill();
    ctx.fillStyle = power < 0.6 ? '#58b368' : power < 0.85 ? '#f5b81e' : '#d8442c';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw * smoothstep(0, 1, clampRange(power, 0, 1)), 8, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const tx = bx + (bw / 4) * i;
      ctx.beginPath();
      ctx.moveTo(tx, by - 2);
      ctx.lineTo(tx, by + 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`POWER ${Math.round(power * 100)}%`, x0, by + 26);
    ctx.restore();
  }

  drawPanel(ctx, x, y, w, h, title) {
    ctx.fillStyle = '#10222f';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.fillStyle = '#f5b81e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 16, y + 24);
  }

  drawHUD(ctx, game) {
    const x = PANEL_X;
    const endLabel = game.end > MATCH.ends ? 'EXTRA END' : `END ${game.end} / ${MATCH.ends}`;
    // Title block.
    ctx.fillStyle = '#10222f';
    ctx.beginPath();
    ctx.roundRect(x, 20, PANEL_W, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('GLACIER HOUSE', x + 18, 52);
    ctx.fillStyle = '#9fc3d8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Curling  ·  8 ends  ·  offline', x + 18, 78);
    ctx.fillStyle = '#f5b81e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(endLabel, x + 18, 100);

    // Scoreboard: one wide card per team, big numeral on the right.
    this.drawPanel(ctx, x, 128, PANEL_W, 168, 'SCOREBOARD');
    MATCH.teams.forEach((team, i) => {
      const y = 168 + i * 58;
      const isHammer = game.hammer === i;
      const isTurn = game.currentTeam === i && game.phase === 'aim';
      ctx.beginPath();
      ctx.arc(x + 34, y, 13, 0, Math.PI * 2);
      ctx.fillStyle = team.color;
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(team.name.toUpperCase(), x + 56, y + 6);
      if (isHammer) {
        ctx.fillStyle = '#f5b81e';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillText('HAMMER', x + 168, y + 5);
      }
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(game.score[i]), x + PANEL_W - 18, y + 10);
      ctx.textAlign = 'left';
      // Stones left this end, plus the team's draw rating.
      ctx.fillStyle = '#9fc3d8';
      ctx.font = '13px system-ui, sans-serif';
      const left = game.stonesLeft[i];
      const rating = game.stats ? game.stats.drawRating(i) : 0;
      ctx.fillText(`${left} stone${left === 1 ? '' : 's'} left  ·  rating ${rating >= 0 ? '+' : ''}${rating}`, x + 56, y + 26);
      if (isTurn) {
        ctx.fillStyle = '#58b368';
        ctx.fillText('● to throw', x + 268, y + 26);
      }
    });

    // Match stats: throws, takeouts, freezes and draws per team.
    this.drawPanel(ctx, x, 312, PANEL_W, 118, 'MATCH STATS');
    ctx.fillStyle = '#dfe9f0';
    ctx.font = '14px system-ui, sans-serif';
    const statLines = this.statLines(game);
    statLines.forEach((ln, i) => ctx.fillText(ln, x + 16, 348 + i * 22));

    // Shot info.
    this.drawPanel(ctx, x, 446, PANEL_W, 132, 'SHOT');
    ctx.fillStyle = '#dfe9f0';
    ctx.font = '15px system-ui, sans-serif';
    const lines = this.shotLines(game);
    lines.forEach((ln, i) => ctx.fillText(ln, x + 16, 496 + i * 24));

    // How to play.
    this.drawPanel(ctx, x, 594, PANEL_W, 150, 'HOW TO PLAY');
    ctx.fillStyle = '#c8d9e4';
    ctx.font = '14px system-ui, sans-serif';
    const help = [
      'Move mouse to aim, drag down',
      'and release to throw.',
      'Hold SPACE (or mouse) while the',
      'stone slides to sweep.',
      'Q / E: change the curl turn.',
      'R: restart match · M: mute',
    ];
    help.forEach((ln, i) => ctx.fillText(ln, x + 16, 630 + i * 22));

    // Message log.
    this.drawPanel(ctx, x, 760, PANEL_W, 150, 'SHEET');
    ctx.fillStyle = '#dfe9f0';
    ctx.font = '14px system-ui, sans-serif';
    game.log.slice(-5).forEach((ln, i) => ctx.fillText(ln, x + 16, 798 + i * 22));

    // Footer.
    ctx.fillStyle = '#7d97a8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Original game · no network · made for make.fun', x + 2, CANVAS.h - 16);
  }

  statLines(game) {
    if (!game.stats) return ['', '', ''];
    const rows = MATCH.teams.map((team, i) => {
      const b = game.stats.perTeam[i];
      return `${team.name}: ${b.throws} throws · ${b.takeouts} takeouts · ${b.freezes} freezes · ${b.draws} draws`;
    });
    const blanks = game.stats.blankEnds;
    return [...rows, `Blank ends: ${blanks}  ·  Ends played: ${game.stats.ends.length}`];
  }

  shotLines(game) {
    const team = MATCH.teams[game.currentTeam];
    if (game.phase === 'title') return ['Press ENTER or click to start', 'the match.', '', 'First to the most points after', '8 ends wins the Glacier Cup.'];
    if (game.phase === 'aim') {
      return [
        `${team.name} to throw — stone ${MATCH.stonesPerTeamPerEnd - game.stonesLeft[game.currentTeam] + 1} of ${MATCH.stonesPerTeamPerEnd}`,
        `Turn: ${game.aiming.turn > 0 ? 'in-turn (curls right)' : 'out-turn (curls left)'}`,
        'Aim with the mouse, drag down',
        'for power, release to throw.',
      ];
    }
    if (game.phase === 'sliding') return ['Stone is sliding…', 'Hold SPACE to sweep!', '', 'Sweeping makes it travel further', 'and straighter.'];
    if (game.phase === 'ai') return [`${team.name} (AI) is lining up`, 'its shot…', '', 'Watch the house.'];
    if (game.phase === 'endSummary') return ['End over — scoring stones', 'are ringed in gold.', '', 'Press ENTER for the next end.'];
    if (game.phase === 'matchOver') {
      const w = game.score[0] === game.score[1] ? null : game.score[0] > game.score[1] ? 0 : 1;
      return w === null ? ['A draw!', 'Nobody takes the Cup.', '', 'Press R to play again.'] : [`${MATCH.teams[w].name} wins the Glacier Cup!`, `${game.score[0]} — ${game.score[1]} after ${game.end} ends.`, '', 'Press R to play again.'];
    }
    return [''];
  }

  drawOverlay(ctx, game) {
    if (game.phase === 'title') {
      ctx.fillStyle = 'rgba(8,24,36,0.72)';
      ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5b81e';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText('GLACIER HOUSE', CANVAS.w / 2, 380);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('C U R L I N G', CANVAS.w / 2, 432);
      ctx.fillStyle = '#c8d9e4';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Eight ends. Sixteen stones. One house.', CANVAS.w / 2, 486);
      ctx.fillText('Draw, guard, freeze, take out — and sweep like you mean it.', CANVAS.w / 2, 518);
      ctx.fillStyle = '#58b368';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('Press ENTER or click to play', CANVAS.w / 2, 600);
      ctx.textAlign = 'left';
    }
    if (game.phase === 'endSummary' && game.lastScore) {
      const { team, points } = game.lastScore;
      ctx.fillStyle = 'rgba(8,24,36,0.45)';
      ctx.fillRect(SHEET.x, SHEET.y, SHEET.w, 220);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      const label = game.extraEnd ? 'EXTRA END' : `END ${game.end}`;
      if (points === 0) ctx.fillText(`${label} — BLANK END`, SHEET.centerX, 130);
      else ctx.fillText(`${label} — ${MATCH.teams[team].name.toUpperCase()} +${points}`, SHEET.centerX, 130);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillStyle = '#c8d9e4';
      ctx.fillText('Press ENTER for the next end', SHEET.centerX, 168);
      ctx.textAlign = 'left';
    }
    if (game.phase === 'matchOver') {
      ctx.fillStyle = 'rgba(8,24,36,0.6)';
      ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
      ctx.textAlign = 'center';
      const w = game.score[0] === game.score[1] ? null : game.score[0] > game.score[1] ? 0 : 1;
      ctx.fillStyle = '#f5b81e';
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.fillText(w === null ? 'A DRAW' : `${MATCH.teams[w].name.toUpperCase()} WINS`, CANVAS.w / 2, 300);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillText(`${game.score[0]} — ${game.score[1]}`, CANVAS.w / 2, 360);
      // End-by-end table, wrapped over two lines so nine ends still fit.
      ctx.fillStyle = '#c8d9e4';
      ctx.font = '18px system-ui, sans-serif';
      const names = MATCH.teams.map((t) => t.name);
      const rows = game.stats ? game.stats.tableRows(names) : [];
      const cells = rows.map((r) => `End ${r.end}: ${r.text}`);
      const half = Math.ceil(cells.length / 2);
      ctx.fillText(cells.slice(0, half).join('   ') || 'No ends recorded', CANVAS.w / 2, 420);
      if (cells.length > half) ctx.fillText(cells.slice(half).join('   '), CANVAS.w / 2, 452);
      ctx.fillStyle = '#c8d9e4';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Press R to play again', CANVAS.w / 2, 480);
      ctx.textAlign = 'left';
    }
  }

  render(ctx, game) {
    ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
    this.drawSheet(ctx);
    this.drawStones(ctx, game);
    this.drawAim(ctx, game);
    this.drawHUD(ctx, game);
    this.drawOverlay(ctx, game);
  }
}

const shared = new Renderer();

export function drawSheet(ctx) {
  shared.drawSheet(ctx);
}

export function drawTrail(ctx, stone) {
  shared.drawTrail(ctx, stone);
}

export function drawStone(ctx, stone, highlight = false) {
  shared.drawStone(ctx, stone, highlight);
}

export function drawHUD(ctx, game) {
  shared.drawHUD(ctx, game);
}

export function drawOverlay(ctx, game) {
  shared.drawOverlay(ctx, game);
}

export function render(ctx, game) {
  shared.render(ctx, game);
}

export { distanceToButton };
