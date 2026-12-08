# BTC Ledger — Anchor Probe

A trading bot for the [BTC Ledger bounty](https://make.fun/c/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
($50, 3 places): it starts with 1 BTC of paper money, trades ETH, SOL
and RAY against BTC on 15-minute candles, pays a 0.3% fee per trade,
and is scored on final BTC times one minus the worst drawdown.

[![Bounty](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/c/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![Rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/ssjeje998-afk/btc-ledger/rank.svg)](https://make.fun/c/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![Reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/ssjeje998-afk/btc-ledger/reward.svg)](https://make.fun/c/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

## Strategy

One small probe, one hard stop, no other trades — see
[STRATEGY.md](STRATEGY.md) for the full reasoning:

1. First ETH line: buy 20% of total holdings in ETH.
2. Later ETH lines: sell the whole position if the close falls 1%
   below the entry close; otherwise hold to the end.
3. SOL and RAY lines: always hold.

The score rewards drawdown avoidance as much as gains, and on
15-minute candles a 0.3% fee plus a one-step fill lag makes frequent
timing lose to holding — so the bot takes a single 20% probe in the
least volatile asset and otherwise stays
in BTC.

## Results (practice window, Dec 1–4, exact local replay)

| | score | final BTC | worst drawdown | trades |
|---|---|---|---|---|
| Anchor Probe | 1.013743 | 1.017715 | 0.39% | 1 |
| Buy-and-hold ETH | 1.068868 | 1.088573 | 1.81% | 1 |
| Hold BTC only | 1.000000 | 1.000000 | 0.00% | 0 |

Same window run backwards (a falling market): Anchor Probe 0.996024,
buy-and-hold ETH 0.814994.

## Run

The entry point is `main.ts` (Node 22, standard library only). It
reads one JSON candle line per line on stdin and writes exactly one
JSON decision line per line on stdout, then exits on EOF:

```sh
node main.ts < candles.ndjson
```

Decisions are pure functions of the lines seen — no randomness, no
clock, no network — so two runs on the same candles answer
identically. The ledger is mirrored exactly with BigInt arithmetic.
