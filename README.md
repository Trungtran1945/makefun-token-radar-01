# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Trungtran1945/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Trungtran1945/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token-launch radar: it reads one sealed DefiLlama snapshot, decides which protocols still record no
token, ranks them by the value a launch could imply, and serves a static dashboard with a detail view
and a farm plan for every protocol.

## What it does

1. `lib/model.ts` scores each pre-token protocol from the snapshot's own figures: TVL, seven-day
   growth and the time listed without a token. One function scores every row; no name is special-cased.
2. `main.ts` writes `board.json` (watchlist coverage plus the early rows below the floor), `data.js`
   for the page, copies `dashboard/` and `screenshots/`, then writes `dossier.json`.
3. `dashboard/` is plain HTML, CSS and JavaScript. It reads `data.js`, filters by category, searches by
   name, chain or category, and opens a drawer per protocol with the model's inputs and the plan.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json
```

Then open `out/dashboard/index.html` in a browser. The page needs no server and no network.

## Layout

- `main.ts` — entry point (Node 22, standard library only)
- `lib/model.ts` — the ranking model and the board gate
- `dashboard/` — the static dashboard
- `vendor/makefun-board.ts` — the kit's dossier writer, unchanged
- `screenshots/` — the board, a protocol's detail view, and a filtered view

---

<sub>Entered on [make.fun](https://make.fun/?ref=tran-huu-trung&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
