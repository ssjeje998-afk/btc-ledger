// Anchor Probe — a BTC Ledger bot (agent-fun/btc-ledger/v1).
//
// Idea: the score is final BTC times one minus the worst drawdown, so a
// drawdown costs exactly as much as the same fall in final wealth. On
// 15-minute candles a 0.3% fee each way plus a one-step fill lag makes
// frequent timing lose to simply holding: on the practice window every
// momentum / EMA / rotation variant I tested scored below buy-and-hold,
// and even a perfect-foresight oracle that traded every wiggle scored
// below it once fees and lag were counted. So this bot takes one small,
// early probe and otherwise holds BTC:
//
//   - First ETH line: buy 20% of total holdings in ETH. ETH is the probe
//     asset because it is the largest and least volatile of the three
//     (lowest per-step volatility and shallowest drawdown
//     on practice).
//   - Every later ETH line: if the close has fallen 1% below the entry
//     close, sell the whole position. Otherwise hold to the end.
//   - SOL and RAY lines are always holds.
//
// The 1% stop caps the worst case near the hold-BTC score (~0.996 on the
// practice window run backwards) while the probe keeps upside when the
// market trends up (~1.014 on the practice window itself).
//
// The bot mirrors the engine ledger exactly (BigInt only, no floats): it
// tracks its BTC balance, positions and pending orders from the candles
// and its own decisions, so every buy/sell size is computed against the
// true total holdings and a pending order that missed its fill step is
// dropped instead of being filled late. Decisions are pure functions of
// the lines seen, so two runs on the same candles answer identically.
//
// Protocol: one JSON candle line in on stdin, exactly one JSON decision
// line out on stdout, per line; stdin EOF ends the run. No network, no
// model calls, no randomness, no clock.

import * as readline from "node:readline";

const PBTC = 10n ** 12n;
const START_PBTC = PBTC;
const FEE_NUM = 9970n;
const FEE_DEN = 10000n;
const UNIVERSE = ["ETH", "SOL", "RAY"];
const PROBE_ASSET = "ETH";
const PROBE_PCT = 20;
const STOP_NUM = 99n;
const STOP_DEN = 100n;

interface Candle {
  asset: string;
  t: number;
  o: bigint;
  h: bigint;
  l: bigint;
  c: bigint;
}

interface Pending {
  side: "buy" | "sell";
  amount: bigint;
  step: number;
}

const value = (q: bigint, p: bigint): bigint => (q * p) / PBTC;
const afterFee = (x: bigint): bigint => (x * FEE_NUM) / FEE_DEN;

let btc = START_PBTC;
const qty = new Map<string, bigint>(UNIVERSE.map((a) => [a, 0n]));
const latest = new Map<string, bigint>();
const pending = new Map<string, Pending>();
let step = 0;
let lastT = -1;
let entry: bigint | null = null;
let probeOpened = false;
let probeStep = -1;

function equity(): bigint {
  let e = btc;
  for (const a of UNIVERSE) {
    const q = qty.get(a)!;
    if (q > 0n) e += value(q, latest.get(a)!);
  }
  return e;
}

function waitingBuys(): bigint {
  let s = 0n;
  for (const p of pending.values()) if (p.side === "buy") s += p.amount;
  return s;
}

function onLine(cd: Candle): string {
  if (cd.t !== lastT) {
    if (lastT !== -1) step += 1;
    lastT = cd.t;
    for (const [asset, p] of [...pending.entries()]) {
      if (p.step <= step - 2) pending.delete(asset);
    }
  }
  const p = pending.get(cd.asset);
  if (p !== undefined && p.step === step - 1) {
    pending.delete(cd.asset);
    if (p.side === "buy") {
      const q = (afterFee(p.amount) * PBTC) / cd.o;
      if (q > 0n) {
        btc -= p.amount;
        qty.set(cd.asset, qty.get(cd.asset)! + q);
      }
    } else {
      const gross = value(p.amount, cd.o);
      btc += afterFee(gross);
      qty.set(cd.asset, qty.get(cd.asset)! - p.amount);
      if (qty.get(cd.asset) === 0n && cd.asset === PROBE_ASSET) entry = null;
    }
  }
  latest.set(cd.asset, cd.c);
  if (cd.asset !== PROBE_ASSET) return '{"action":"hold"}';
  if (!probeOpened) {
    probeOpened = true;
    probeStep = step;
    const want = (equity() * BigInt(PROBE_PCT)) / 100n;
    if (want > 0n && want <= btc - waitingBuys()) {
      pending.set(PROBE_ASSET, { side: "buy", amount: want, step });
      entry = cd.c;
      return `{"action":"buy","pct":${PROBE_PCT}}`;
    }
    return '{"action":"hold"}';
  }
  if (entry !== null && qty.get(PROBE_ASSET)! === 0n && step > probeStep + 1) {
    entry = null;
    probeOpened = false;
    return onLine(cd);
  }
  if (entry !== null && qty.get(PROBE_ASSET)! > 0n) {
    if (cd.c * STOP_DEN < entry * STOP_NUM) {
      const left = qty.get(PROBE_ASSET)!;
      const want = equity();
      const q = (want * PBTC) / cd.c;
      if (q > 0n) {
        pending.set(PROBE_ASSET, {
          side: "sell",
          amount: q >= left ? left : q,
          step,
        });
        return '{"action":"sell","pct":100}';
      }
    }
  }
  return '{"action":"hold"}';
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line: string) => {
  if (line.trim() === "") return;
  let cd: Candle;
  try {
    const x = JSON.parse(line) as {
      asset: string;
      t: number;
      open: string;
      high: string;
      low: string;
      close: string;
    };
    cd = {
      asset: x.asset,
      t: x.t,
      o: BigInt(x.open),
      h: BigInt(x.high),
      l: BigInt(x.low),
      c: BigInt(x.close),
    };
  } catch {
    process.stdout.write('{"action":"hold"}\n');
    return;
  }
  process.stdout.write(onLine(cd) + "\n");
});
rl.on("close", () => process.exit(0));
