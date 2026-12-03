[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/201845076/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/201845076/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)
# token-radar

A token launch radar for the make.fun bounty "Build the best token launch radar". It reads a sealed DefiLlama snapshot, ranks every protocol that records no token by an implied launch value derived from the snapshot's own launched-token comparables, and writes a static dashboard with a farm plan for each protocol.

## Value model (radar-2)

Implied value = TVL × category multiple × growth multiplier × maturity multiplier.

- **Category multiple**: the median market-cap-per-dollar-of-TVL among the snapshot's launched tokens in the same category (categories with fewer than 3 launched tokens use the global median), clamped to 0.05–1.00. A circulating-market-cap multiple, so the estimate is conservative.
- **Growth multiplier**: 1 + (7-day TVL change, clamped to −60…+120%) × 0.5.
- **Maturity multiplier**: 0.60 at launch, rising to 1.00 after three years with no token.

The board covers the whole watchlist (40 protocols) plus every other protocol the same rule keeps — 198 rows in total — and sets aside 144 protocols that record no token but are wrapped, staked or bridged products of tokens that already trade, centralised exchanges, or versioned pools.

## Run

Node 22, standard library only:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

This writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the output directory. The dashboard is a static page with no network: open `dashboard/index.html` with `data.js` beside it.
