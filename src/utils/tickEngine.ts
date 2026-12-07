import { OHLCVBar, SimulatedTick } from '../types/trading';

export const TICKS_PER_BAR = 18;

/**
 * Deterministic PRNG seeded per bar so scrubbing/replaying produces consistent natural ticks
 */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Decompose a 1-minute OHLCV bar into 18 simulated ticks.
 * Bullish (close >= open): Open -> Low -> High -> Close
 * Bearish (close < open):  Open -> High -> Low -> Close
 * Adds 1-yen natural noise while strictly staying within [low, high] and hitting exact O/H/L/C.
 */
export function generateTicksForBar(bar: OHLCVBar, barIndex: number, steps = TICKS_PER_BAR): SimulatedTick[] {
  const rand = seededRandom(bar.timestampSec ^ (barIndex * 2654435761));
  const isBull = bar.close >= bar.open;
  const range = Math.max(0, bar.high - bar.low);

  // Anchor indices along the path: 0 (open) -> p1 -> p2 -> steps-1 (close)
  const p1 = Math.max(2, Math.min(steps - 6, Math.round(steps * (0.24 + rand() * 0.12))));
  const p2 = Math.max(p1 + 3, Math.min(steps - 3, Math.round(steps * (0.64 + rand() * 0.14))));

  const target1 = isBull ? bar.low : bar.high;
  const target2 = isBull ? bar.high : bar.low;

  const prices: number[] = new Array(steps);

  for (let i = 0; i < steps; i++) {
    let base: number;
    if (i === 0) {
      base = bar.open;
    } else if (i === p1) {
      base = target1;
    } else if (i === p2) {
      base = target2;
    } else if (i === steps - 1) {
      base = bar.close;
    } else if (i < p1) {
      const t = i / p1;
      base = bar.open + (target1 - bar.open) * t;
    } else if (i < p2) {
      const t = (i - p1) / (p2 - p1);
      base = target1 + (target2 - target1) * t;
    } else {
      const t = (i - p2) / (steps - 1 - p2);
      base = target2 + (bar.close - target2) * t;
    }

    if (i === 0 || i === p1 || i === p2 || i === steps - 1) {
      prices[i] = Math.round(base);
    } else {
      const noiseAmp = Math.max(1, Math.min(4, Math.round(range * 0.14)));
      const noise = Math.round((rand() - 0.5) * 2 * noiseAmp);
      const noisy = Math.round(base + noise);
      prices[i] = Math.max(bar.low, Math.min(bar.high, noisy));
    }
  }

  // Generate cumulative volume curve
  const volWeights: number[] = [];
  let wSum = 0;
  for (let i = 0; i < steps; i++) {
    const w = 0.5 + rand() * 1.2 + (i === 0 || i === steps - 1 ? 0.5 : 0);
    volWeights.push(w);
    wSum += w;
  }

  const ticks: SimulatedTick[] = [];
  let runningHigh = bar.open;
  let runningLow = bar.open;
  let cumWeight = 0;

  const hh = Math.floor(bar.minuteOfDay / 60);
  const mm = bar.minuteOfDay % 60;

  for (let i = 0; i < steps; i++) {
    const price = prices[i];
    if (price > runningHigh) runningHigh = price;
    if (price < runningLow) runningLow = price;
    cumWeight += volWeights[i];

    const runningVolume =
      i === steps - 1
        ? bar.volume
        : Math.round((bar.volume * (cumWeight / wSum)) / 100) * 100;

    const sec = Math.min(59, Math.floor((i / steps) * 60));
    const displayTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

    ticks.push({
      barIndex,
      stepIndex: i,
      totalSteps: steps,
      price,
      timestampSec: bar.timestampSec + sec,
      displayTime,
      minuteOfDay: bar.minuteOfDay,
      formingBar: {
        ...bar,
        high: runningHigh,
        low: runningLow,
        close: price,
        volume: runningVolume,
      },
    });
  }

  return ticks;
}

export interface OrderBookLevel {
  price: number;
  askSize: number;
  bidSize: number;
  isCurrent: boolean;
}

/**
 * Generate a realistic simulated Japanese stock order book (DOM) around current price (1-yen tick).
 */
export function generateSimulatedOrderBook(
  currentPrice: number,
  barVolume: number,
  seedKey: number,
  levelsEachSide = 7
): OrderBookLevel[] {
  const rand = seededRandom(seedKey);
  const baseLot = Math.max(200, Math.round(Math.max(barVolume, 6000) / 35 / 100) * 100);
  const levels: OrderBookLevel[] = [];

  // Asks (above currentPrice, descending)
  for (let offset = levelsEachSide; offset >= 1; offset--) {
    const price = currentPrice + offset;
    const isRound = price % 10 === 0 ? 1.8 : price % 5 === 0 ? 1.3 : 1.0;
    const askSize = Math.max(100, Math.round((baseLot * (0.4 + rand() * 1.8) * isRound) / 100) * 100);
    levels.push({ price, askSize, bidSize: 0, isCurrent: false });
  }

  // Current price row (shows active touch)
  const askTouch = Math.max(100, Math.round((baseLot * (0.3 + rand() * 0.9)) / 100) * 100);
  const bidTouch = Math.max(100, Math.round((baseLot * (0.3 + rand() * 0.9)) / 100) * 100);
  levels.push({ price: currentPrice, askSize: askTouch, bidSize: bidTouch, isCurrent: true });

  // Bids (below currentPrice, descending)
  for (let offset = 1; offset <= levelsEachSide; offset++) {
    const price = currentPrice - offset;
    const isRound = price % 10 === 0 ? 1.8 : price % 5 === 0 ? 1.3 : 1.0;
    const bidSize = Math.max(100, Math.round((baseLot * (0.4 + rand() * 1.8) * isRound) / 100) * 100);
    levels.push({ price, askSize: 0, bidSize, isCurrent: false });
  }

  return levels;
}
