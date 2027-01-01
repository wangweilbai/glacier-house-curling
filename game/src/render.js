// All drawing: the sheet from above, stones, brush trail, aim guide and
// the scoreboard panel. Flat colours with soft gradients; no image assets.

import { SHEET, MATCH, CANVAS } from './config.js';
import { clamp } from './util.js';
import { distanceToButton } from './physics.js';

const PANEL_X = 600;
const PANEL_W = CANVAS.w - PANEL_X - 24;

// Pre-rendered ice texture (speckles + sheen) so the sheet is not flat white.
let icePattern = null;
function makeIce(ctx) {
  const off = document.createElement('canvas');
  off.width = SHEET.w;
  off.height = SHEET.h;
  const c = off.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, SHEET.h);
  g.addColorStop(0, '#eef6fb');
  g.addColorStop(0.5, '#e3f0f8');
  g.addColorStop(1, '#dcebf5');
  c.fillStyle = g;
  c.fillRect(0, 0, SHEET.w, SHEET.h);
  // Pebble speckles.
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  c.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    c.beginPath();
    c.arc(x, y, rnd() * 1.6 + 0.4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(120,160,190,0.10)';
  for (let i = 0; i < 900; i++) {
    const x = rnd() * SHEET.w;
    const y = rnd() * SHEET.h;
    c.beginPath();
    c.arc(x, y, rnd() * 1.2 + 0.3, 0, Math.PI * 2);
    c.fill();
  }
  icePattern = ctx.createPattern(off, 'no-repeat');
}

function ring(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function drawSheet(ctx) {
  if (!icePattern) makeIce(ctx);
  // Boards and surround.
  ctx.fillStyle = '#274b63';
  ctx.fillRect(0, 0, SHEET.x + SHEET.w + 16, CANVAS.h);
  ctx.fillStyle = '#1d3a4d';
  ctx.fillRect(SHEET.x + SHEET.w + 8, 0, 8, CANVAS.h);
  // Ice.
  ctx.save();
  ctx.translate(SHEET.x, SHEET.y);
  ctx.fillStyle = icePattern;
  ctx.fillRect(0, 0, SHEET.w, SHEET.h);

  // Painted lines.
  line(ctx, 0, SHEET.teeY - SHEET.y, SHEET.w, SHEET.teeY - SHEET.y, 'rgba(40,90,140,0.55)', 3); // tee line
  line(ctx, 0, SHEET.hogY - SHEET.y, SHEET.w, SHEET.hogY - SHEET.y, 'rgba(200,60,40,0.75)', 5); // near hog
  line(ctx, 0, SHEET.farHogY - SHEET.y, SHEET.w, SHEET.farHogY - SHEET.y, 'rgba(200,60,40,0.75)', 5); // far hog
  line(ctx, 0, SHEET.backY - SHEET.y, SHEET.w, SHEET.backY - SHEET.y, 'rgba(40,90,140,0.55)', 3); // back line
  line(ctx, SHEET.w / 2, 0, SHEET.w / 2, SHEET.h, 'rgba(40,90,140,0.45)', 2); // centre line
  // Hack: two footholds at the bottom.
  ctx.fillStyle = '#22404f';
  ctx.fillRect(SHEET.w / 2 - 34, SHEET.hackY - SHEET.y - 6, 26, 12);
  ctx.fillRect(SHEET.w / 2 + 8, SHEET.hackY - SHEET.y - 6, 26, 12);

  // The house: red, white and blue rings, then the button.
  const hy = SHEET.teeY - SHEET.y;
  const hx = SHEET.w / 2;
  ring(ctx, hx, hy, SHEET.houseR[0], '#c93a2b');
  ring(ctx, hx, hy, SHEET.houseR[1], '#f4f8fb');
  ring(ctx, hx, hy, SHEET.houseR[2], '#2b6fd6');
  ctx.beginPath();
  ctx.arc(hx, hy, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f4f8fb';
  ctx.fill();
  ctx.restore();
}

// Brush trail: fading strokes the sweepers left behind.
export function drawTrail(ctx, stone) {
  for (const p of stone.trail) {
    if (p.a < 0.02) continue;
    ctx.save();
    ctx.globalAlpha = p.a * 0.4;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 14, p.y - 8);
    ctx.lineTo(p.x + 14, p.y + 8);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawStone(ctx, stone, highlight = false) {
  const team = MATCH.teams[stone.team];
  const r = SHEET.stoneR;
  // Soft shadow.
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 4, r, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,40,60,0.22)';
  ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 2, stone.x, stone.y, r);
  g.addColorStop(0, '#8d99a5');
  g.addColorStop(0.55, '#5d6b78');
  g.addColorStop(1, '#3c4750');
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

function drawAim(ctx, game) {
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
  // Curl hint: a curved arrow at the end of the aim line.
  ctx.strokeStyle = turn > 0 ? '#c93a2b' : '#2b6fd6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ex + (turn > 0 ? 26 : -26), ey - 6, 22, Math.PI * (turn > 0 ? 0.9 : 1.1), Math.PI * (turn > 0 ? 1.9 : 0.1), turn < 0);
  ctx.stroke();
  // Power bar under the hack.
  const bw = 180;
  const bx = x0 - bw / 2;
  const by = SHEET.hackY + 34;
  ctx.fillStyle = 'rgba(10,30,45,0.72)';
  ctx.beginPath();
  ctx.roundRect(bx - 6, by - 6, bw + 12, 38, 8);
  ctx.fill();
  ctx.fillStyle = power < 0.6 ? '#58b368' : power < 0.85 ? '#f5b81e' : '#d8442c';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw * clamp(power, 0, 1), 8, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`POWER ${Math.round(power * 100)}%`, x0, by + 26);
  ctx.restore();
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = '#10222f';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.fillStyle = '#f5b81e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 16, y + 24);
}

export function drawHUD(ctx, game) {
  const x = PANEL_X;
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
  ctx.fillText(`END ${game.end} / ${MATCH.ends}`, x + 18, 100);

  // Scoreboard.
  panel(ctx, x, 128, PANEL_W, 150, 'SCOREBOARD');
  MATCH.teams.forEach((team, i) => {
    const y = 168 + i * 52;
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
      ctx.fillText('HAMMER', x + 170, y + 5);
    }
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(game.score[i]), x + PANEL_W - 18, y + 10);
    ctx.textAlign = 'left';
    // Stones left this end.
    ctx.fillStyle = '#9fc3d8';
    ctx.font = '13px system-ui, sans-serif';
    const left = game.stonesLeft[i];
    ctx.fillText(`${left} stone${left === 1 ? '' : 's'} left`, x + 56, y + 24);
    if (isTurn) {
      ctx.fillStyle = '#58b368';
      ctx.fillText('● to throw', x + 200, y + 24);
    }
  });

  // Shot info.
  panel(ctx, x, 294, PANEL_W, 132, 'SHOT');
  ctx.fillStyle = '#dfe9f0';
  ctx.font = '15px system-ui, sans-serif';
  const lines = shotLines(game);
  lines.forEach((ln, i) => ctx.fillText(ln, x + 16, 344 + i * 24));

  // How to play.
  panel(ctx, x, 442, PANEL_W, 190, 'HOW TO PLAY');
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
  help.forEach((ln, i) => ctx.fillText(ln, x + 16, 478 + i * 22));

  // Message log.
  panel(ctx, x, 648, PANEL_W, 150, 'SHEET');
  ctx.fillStyle = '#dfe9f0';
  ctx.font = '14px system-ui, sans-serif';
  game.log.slice(-5).forEach((ln, i) => ctx.fillText(ln, x + 16, 686 + i * 22));

  // Footer.
  ctx.fillStyle = '#7d97a8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Original game · no network · made for make.fun', x + 2, CANVAS.h - 16);
}

function shotLines(game) {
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
    return w === null ? ['A draw!', 'Nobody takes the Cup.', '', 'Press R to play again.'] : [`${MATCH.teams[w].name} wins the Glacier Cup!`, `${game.score[0]} — ${game.score[1]} after ${MATCH.ends} ends.`, '', 'Press R to play again.'];
  }
  return [''];
}

export function drawOverlay(ctx, game) {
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
    ctx.fillText('Draw, guard, take out — and sweep like you mean it.', CANVAS.w / 2, 518);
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
    if (points === 0) ctx.fillText(`END ${game.end} — BLANK END`, SHEET.centerX, 130);
    else ctx.fillText(`END ${game.end} — ${MATCH.teams[team].name.toUpperCase()} +${points}`, SHEET.centerX, 130);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#c8d9e4';
    ctx.fillText('Press ENTER for the next end', SHEET.centerX, 168);
    ctx.textAlign = 'left';
  }
  if (game.phase === 'matchOver') {
    ctx.fillStyle = 'rgba(8,24,36,0.55)';
    ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
    ctx.textAlign = 'center';
    const w = game.score[0] === game.score[1] ? null : game.score[0] > game.score[1] ? 0 : 1;
    ctx.fillStyle = '#f5b81e';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(w === null ? 'A DRAW' : `${MATCH.teams[w].name.toUpperCase()} WINS`, CANVAS.w / 2, 460);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`${game.score[0]} — ${game.score[1]}`, CANVAS.w / 2, 520);
    ctx.fillStyle = '#c8d9e4';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press R to play again', CANVAS.w / 2, 580);
    ctx.textAlign = 'left';
  }
}

export function render(ctx, game) {
  ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
  drawSheet(ctx);
  // Brush trails under the stones.
  for (const s of game.stones) if (!s.removed) drawTrail(ctx, s);
  if (game.currentStone && !game.currentStone.removed) drawTrail(ctx, game.currentStone);
  // Stones, resting first, then the sliding one on top.
  const scored = game.lastScore?.stones ?? [];
  for (const s of game.stones) {
    if (s.removed || s.moving) continue;
    drawStone(ctx, s, scored.includes(s));
  }
  for (const s of game.stones) {
    if (s.removed || !s.moving) continue;
    drawStone(ctx, s, scored.includes(s));
  }
  if (game.currentStone && !game.currentStone.removed) {
    drawStone(ctx, game.currentStone, scored.includes(game.currentStone));
  }
  // The stone waiting on the hack while aiming.
  if (game.phase === 'aim') {
    drawStone(ctx, { x: SHEET.centerX, y: SHEET.hackY, team: game.currentTeam, spin: 0 });
  }
  drawAim(ctx, game);
  drawHUD(ctx, game);
  drawOverlay(ctx, game);
}

export { distanceToButton };
