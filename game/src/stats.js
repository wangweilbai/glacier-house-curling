// Match statistics: what each team actually did, end by end.
// The game feeds this after every throw and every end; the renderer shows
// the running totals on the side panel and the full end table when the
// match is over. Nothing here touches the sheet — it only counts.

export class MatchStats {
  constructor() {
    this.reset();
  }

  reset() {
    // One bucket per team: every throw is counted once, by its outcome.
    this.perTeam = [
      { throws: 0, draws: 0, takeouts: 0, freezes: 0, guards: 0, misses: 0, inHouse: 0 },
      { throws: 0, draws: 0, takeouts: 0, freezes: 0, guards: 0, misses: 0, inHouse: 0 },
    ];
    // One row per finished end: { end, winner, points }.
    this.ends = [];
    this.blankEnds = 0;
  }

  // A throw has been delivered. `kind` is the shot the thrower meant to
  // play ('draw' | 'takeout' | 'freeze' | 'guard'); the outcome is settled
  // later, once the stone stops, by noteOutcome().
  noteThrow(team, kind) {
    const bucket = this.perTeam[team];
    bucket.throws += 1;
    if (kind === 'draw') bucket.draws += 1;
    else if (kind === 'takeout') bucket.takeouts += 1;
    else if (kind === 'freeze') bucket.freezes += 1;
    else if (kind === 'guard') bucket.guards += 1;
  }

  // The delivered stone has come to rest. Reclassify the throw by what it
  // actually did, so a draw that accidentally froze counts as a freeze
  // and a takeout that missed everything counts as a miss.
  noteOutcome(team, outcome, wasPlanned) {
    const bucket = this.perTeam[team];
    if (outcome === 'freeze' && wasPlanned !== 'freeze') {
      bucket.freezes += 1;
      if (wasPlanned === 'draw') bucket.draws = Math.max(0, bucket.draws - 1);
    } else if (outcome === 'takeout' && wasPlanned !== 'takeout') {
      // A draw-weight throw that knocked an enemy stone out still counts
      // as a takeout — the thrower just did not mean it.
      bucket.takeouts += 1;
      if (wasPlanned === 'draw') bucket.draws = Math.max(0, bucket.draws - 1);
      else if (wasPlanned === 'freeze') bucket.freezes = Math.max(0, bucket.freezes - 1);
    } else if (outcome === 'miss') {
      bucket.misses += 1;
      if (wasPlanned === 'draw') bucket.draws = Math.max(0, bucket.draws - 1);
      else if (wasPlanned === 'takeout') bucket.takeouts = Math.max(0, bucket.takeouts - 1);
      else if (wasPlanned === 'freeze') bucket.freezes = Math.max(0, bucket.freezes - 1);
      else if (wasPlanned === 'guard') bucket.guards = Math.max(0, bucket.guards - 1);
    }
  }

  // An end is finished. `winner` is the team index or null for a blank end,
  // `inHouse` is [team0 stones in house, team1 stones in house] at the end.
  noteEnd(endNo, winner, points, inHouse) {
    this.ends.push({ end: endNo, winner, points });
    if (winner === null) {
      this.blankEnds += 1;
    } else {
      this.perTeam[0].inHouse += inHouse[0];
      this.perTeam[1].inHouse += inHouse[1];
    }
  }

  // End-by-end rows for the final table: 'G 2' means Glacier scored 2 in
  // that end, 'A 1' Aurora scored 1, '—' a blank end.
  tableRows(teamNames) {
    return this.ends.map((row) => ({
      end: row.end,
      text:
        row.winner === null
          ? '—'
          : `${teamNames[row.winner][0]} ${row.points}`,
    }));
  }

  // Which team threw better draws? A draw counts when the stone ends up in
  // the house; freezes count double because they are harder to make.
  drawRating(team) {
    const b = this.perTeam[team];
    return b.draws + b.freezes * 2 - b.misses;
  }

  // A one-line summary for the log after each end.
  endSummary(endNo) {
    const row = this.ends.find((r) => r.end === endNo);
    if (!row) return '';
    return row.winner === null
      ? `End ${endNo}: blank.`
      : `End ${endNo}: ${row.points} point${row.points === 1 ? '' : 's'} scored.`;
  }
}
