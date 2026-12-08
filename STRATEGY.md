# STRATEGY.md — Anchor Probe

## How the bot decides

The bot trades only ETH, the largest and least volatile of the three
assets, and holds everything else in BTC:

1. **Open (first ETH line):** buy 20% of total holdings in ETH.
2. **Every later ETH line:** if the close has fallen 1% below the entry
   close, sell the whole position. Otherwise hold.
3. **SOL and RAY lines:** always hold. No re-entry after an exit.

That is the whole strategy: one small probe, one hard stop, no other
trades.

## Why this shape

The score is `final BTC × (1 − worst drawdown)`, so a drawdown costs
exactly as much as the same fall in final wealth — avoiding drawdowns
is worth as much as chasing gains. On 15-minute candles a 0.3% fee each
way plus fills at the next candle's open makes frequent timing lose:
on the practice window (Dec 1–4, 2026) I tested EMA crossovers,
momentum rotation, fast dip filters and trailing stops, and every one
scored below simple buy-and-hold; even a perfect-foresight oracle that
traded every wiggle scored below buy-and-hold once fees and fill lag
were counted. So the bot does not try to time the market. It takes a
single 20% probe — big enough to matter if the market trends up, small
enough that the 1% stop caps the worst case near the hold-BTC score —
and otherwise stays in BTC, the asset with no drawdown at all.

## Why ETH, why 20%, why 1%

- **ETH** had the lowest per-step volatility (0.31% vs 0.37% SOL,
  0.46% RAY) and the shallowest drawdown (1.81% vs 3.60% SOL, 4.73%
  RAY) on the practice window, and it is the largest and most liquid
  of the
  three.
- **20%** is the minimum trade size the rules allow, which maximises
  the floor: a bigger probe raises the ceiling a little but lowers the
  worst case a lot.
- **1%** is the tightest stop that did not trigger on noise in the
  practice window (ETH never closed 1% below its opening close there),
  while in a falling market it exits after roughly a 1% fall plus one
  step of lag.

## Ledger tracking

The bot mirrors the engine ledger exactly with BigInt arithmetic: BTC
balance, positions, pending orders and latest closes are all tracked
from the candles and its own decisions. A pending order that missed
its fill step (no candle for its asset at the next step) is dropped,
never filled late. Decisions are pure functions of the lines seen —
no randomness, no clock, no network — so two runs on the same candles
answer identically.

## Practice-window results (local exact replay)

- Practice window Dec 1–4: score 1.013743 BTC, final 1.017715 BTC,
  worst drawdown 0.39%, 1 filled trade.
- Same window run backwards (a falling market): score 0.996024 BTC
  with the 1% stop, final 0.999290 BTC, drawdown 0.33%.
- 30 block-bootstrapped synthetic windows: median score 1.0160,
  worst 0.9898, 21 of 30 above 1.0.
- Buy-and-hold ETH for comparison: 1.068868 on practice, 0.814994
  backwards — far higher upside, far deeper worst case.
