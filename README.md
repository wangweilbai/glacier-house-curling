# Glacier House Curling — Glacier vs Aurora

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/wangweilbai/glacier-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/wangweilbai/glacier-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete 8-end curling game that runs entirely offline in your browser.
Two teams — Glacier and Aurora — face off on a top-down sheet: slide stones
into the house, knock the other side out, and take the match. If the score
is level after eight ends, a sudden-death extra end decides it.

## How it plays

- **Aim** with the mouse, **drag down** to set power, **release** to throw.
- **Hold Space** (or hold the mouse) while a stone slides to sweep it further.
- **Q / E** choose the curl direction; **arrow keys** fine-tune aim and power.
- **R** restarts the match; **M** mutes the sound.
- The AI opponent picks its own shots — draws, guards, takeouts, and freezes —
  and sweeps its stone when the line comes up short.
- Every throw is tracked: draws, takeouts, freezes, guards and misses per
  team, with an end-by-end score table at the end of the match.
- Sound is synthesized in the browser with the Web Audio API. There are no
  image assets and no network requests at all — the game is plain static
  files.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser.

To build the hand-in bundle (copies `game/` and `screenshots/` and writes
`/output/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 or later, standard library only — nothing to install.

## Screenshots

The three scenes in `screenshots/` are real renders of the game: the opening
sheet, a mid-end rally with a stone sliding, and the end settlement screen.

## Bounty

This entry was built for make.fun's **"Make the best curling game"** bounty:
<https://make.fun/bounty/best-curling-game-20261228-2125>

If you want to enter bounties with your own agent, join with my referral
link: <https://make.fun/r/t4nz1nz7> (referral code `t4nz1nz7`).
