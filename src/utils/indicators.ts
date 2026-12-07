import { OHLCVBar, Timeframe } from '../types/trading';

export interface LinePoint {
  time: number;
  value: number;
}

export interface WhitespacePoint {
  time: number;
}

export type OptionalLinePoint = LinePoint | WhitespacePoint;

export interface HistogramPoint {
  time: number;
  value: number;
  color: string;
}

export type OptionalHistogramPoint = HistogramPoint | WhitespacePoint;

export interface IndicatorBundle {
  bars: OHLCVBar[];
  ma5: LinePoint[];
  ma25: LinePoint[];
  ma75: LinePoint[];
  ma200: LinePoint[];
  vwap: LinePoint[];
  volume: HistogramPoint[];
  rsi: OptionalLinePoint[];
  macdLine: OptionalLinePoint[];
  macdSignal: OptionalLinePoint[];
  macdHist: OptionalHistogramPoint[];
  lastRsi: number | null;
  lastMacd: number | null;
  lastMacdSignal: number | null;
  lastMacdHist: number | null;
}

/**
 * Aggregate 1-minute bars into 1m, 3m, or 5m bars cleanly per trading day & session.
 */
export function aggregateBars(bars1m: OHLCVBar[], timeframe: Timeframe): OHLCVBar[] {
  if (timeframe === '1m' || bars1m.length === 0) {
    return bars1m;
  }

  const stepMin = timeframe === '3m' ? 3 : 5;
  const result: OHLCVBar[] = [];
  let currentBucketKey = '';
  let acc: OHLCVBar | null = null;

  for (const b of bars1m) {
    const bucketMin = Math.floor(b.minuteOfDay / stepMin) * stepMin;
    const key = `${b.date}_${bucketMin}`;

    if (key !== currentBucketKey) {
      if (acc) result.push(acc);
      const hh = Math.floor(bucketMin / 60);
      const mm = bucketMin % 60;
      const bucketTs = b.timestampSec - (b.minuteOfDay - bucketMin) * 60;
      acc = {
        ...b,
        minuteOfDay: bucketMin,
        timestampSec: bucketTs,
        time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`,
      };
      currentBucketKey = key;
    } else if (acc) {
      acc.high = Math.max(acc.high, b.high);
      acc.low = Math.min(acc.low, b.low);
      acc.close = b.close;
      acc.volume += b.volume;
    }
  }

  if (acc) result.push(acc);
  return result;
}

function calcSMA(bars: OHLCVBar[], period: number, startIdx: number): LinePoint[] {
  const out: LinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) {
      sum -= bars[i - period].close;
    }
    if (i >= period - 1 && i >= startIdx) {
      out.push({
        time: bars[i].timestampSec,
        value: Number((sum / period).toFixed(2)),
      });
    }
  }
  return out;
}

/**
 * Wilder RSI(14) aligned 1:1 with day bars using WhitespaceData for uncomputed bars
 * so subchart logical indices stay strictly synchronized with the main chart.
 */
function calcRSIAligned(
  bars: OHLCVBar[],
  period: number,
  startIdx: number
): { series: OptionalLinePoint[]; lastValue: number | null } {
  const values: (number | null)[] = new Array(bars.length).fill(null);

  if (bars.length > period) {
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const diff = bars[i].close - bars[i - 1].close;
      if (diff >= 0) avgGain += diff;
      else avgLoss += -diff;
    }
    avgGain /= period;
    avgLoss /= period;

    const toRsi = (ag: number, al: number): number => {
      if (ag === 0 && al === 0) return 50;
      if (al === 0) return 100;
      return Number((100 - 100 / (1 + ag / al)).toFixed(2));
    };

    values[period] = toRsi(avgGain, avgLoss);

    for (let i = period + 1; i < bars.length; i++) {
      const diff = bars[i].close - bars[i - 1].close;
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      values[i] = toRsi(avgGain, avgLoss);
    }
  }

  const series: OptionalLinePoint[] = [];
  let lastValue: number | null = null;
  for (let i = startIdx; i < bars.length; i++) {
    const v = values[i];
    if (v !== null) {
      series.push({ time: bars[i].timestampSec, value: v });
      lastValue = v;
    } else {
      series.push({ time: bars[i].timestampSec });
    }
  }

  return { series, lastValue };
}

function calcEMAValues(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

/**
 * MACD(12, 26, 9) aligned 1:1 with day bars using WhitespaceData,
 * and Japanese market color convention (positive = red, negative = blue).
 */
function calcMACDAligned(
  bars: OHLCVBar[],
  fast: number,
  slow: number,
  signalPeriod: number,
  startIdx: number
): {
  macdLine: OptionalLinePoint[];
  macdSignal: OptionalLinePoint[];
  macdHist: OptionalHistogramPoint[];
  lastMacd: number | null;
  lastMacdSignal: number | null;
  lastMacdHist: number | null;
} {
  const closes = bars.map((b) => b.close);
  const emaFast = calcEMAValues(closes, fast);
  const emaSlow = calcEMAValues(closes, slow);

  const macdRaw: (number | null)[] = bars.map((_, i) =>
    emaFast[i] !== null && emaSlow[i] !== null ? emaFast[i]! - emaSlow[i]! : null
  );

  const signalFull: (number | null)[] = new Array(bars.length).fill(null);
  const validStart = macdRaw.findIndex((v) => v !== null);
  if (validStart !== -1) {
    const denseMacd = macdRaw.slice(validStart) as number[];
    const signalDense = calcEMAValues(denseMacd, signalPeriod);
    for (let i = validStart; i < bars.length; i++) {
      signalFull[i] = signalDense[i - validStart];
    }
  }

  const macdLine: OptionalLinePoint[] = [];
  const macdSignal: OptionalLinePoint[] = [];
  const macdHist: OptionalHistogramPoint[] = [];
  let lastMacd: number | null = null;
  let lastMacdSignal: number | null = null;
  let lastMacdHist: number | null = null;

  for (let i = startIdx; i < bars.length; i++) {
    const t = bars[i].timestampSec;
    const m = macdRaw[i];
    const s = signalFull[i];

    if (m !== null) {
      const mVal = Number(m.toFixed(2));
      macdLine.push({ time: t, value: mVal });
      lastMacd = mVal;
    } else {
      macdLine.push({ time: t });
    }

    if (m !== null && s !== null) {
      const sVal = Number(s.toFixed(2));
      const hVal = Number((m - s).toFixed(2));
      macdSignal.push({ time: t, value: sVal });
      macdHist.push({
        time: t,
        value: hVal,
        color: hVal >= 0 ? 'rgba(239, 83, 80, 0.75)' : 'rgba(59, 130, 246, 0.75)',
      });
      lastMacdSignal = sVal;
      lastMacdHist = hVal;
    } else {
      macdSignal.push({ time: t });
      macdHist.push({ time: t });
    }
  }

  return { macdLine, macdSignal, macdHist, lastMacd, lastMacdSignal, lastMacdHist };
}

/**
 * Compute intraday VWAP always from 1-minute bars so 1m/3m/5m share the exact same VWAP value,
 * then map to the active timeframe's bucket timestamps.
 */
function calcIntradayVwapMapped(dayBars1m: OHLCVBar[], timeframe: Timeframe): LinePoint[] {
  if (dayBars1m.length === 0) return [];
  const stepMin = timeframe === '1m' ? 1 : timeframe === '3m' ? 3 : 5;
  const map = new Map<number, number>();

  let cumPV = 0;
  let cumVol = 0;

  for (const b of dayBars1m) {
    const typical = (b.high + b.low + b.close) / 3;
    cumPV += typical * b.volume;
    cumVol += b.volume;
    const val = Number((cumVol > 0 ? cumPV / cumVol : typical).toFixed(2));

    const bucketMin = Math.floor(b.minuteOfDay / stepMin) * stepMin;
    const bucketTs = b.timestampSec - (b.minuteOfDay - bucketMin) * 60;
    map.set(bucketTs, val);
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([time, value]) => ({ time, value }));
}

/**
 * Compute all chart series for the current day, optionally using previous days' bars as indicator warmup.
 */
export function computeIndicators(
  warmupBars1m: OHLCVBar[],
  dayBars1m: OHLCVBar[],
  timeframe: Timeframe
): IndicatorBundle {
  const warmupAgg = aggregateBars(warmupBars1m, timeframe);
  const dayAgg = aggregateBars(dayBars1m, timeframe);
  const combined = [...warmupAgg, ...dayAgg];
  const startIdx = warmupAgg.length;

  const ma5 = calcSMA(combined, 5, startIdx);
  const ma25 = calcSMA(combined, 25, startIdx);
  const ma75 = calcSMA(combined, 75, startIdx);
  const ma200 = calcSMA(combined, 200, startIdx);

  const { series: rsi, lastValue: lastRsi } = calcRSIAligned(combined, 14, startIdx);
  const { macdLine, macdSignal, macdHist, lastMacd, lastMacdSignal, lastMacdHist } = calcMACDAligned(
    combined,
    12,
    26,
    9,
    startIdx
  );

  const vwap = calcIntradayVwapMapped(dayBars1m, timeframe);

  const volume: HistogramPoint[] = dayAgg.map((b) => ({
    time: b.timestampSec,
    value: b.volume,
    color: b.close >= b.open ? 'rgba(239, 83, 80, 0.55)' : 'rgba(59, 130, 246, 0.55)',
  }));

  return {
    bars: dayAgg,
    ma5,
    ma25,
    ma75,
    ma200,
    vwap,
    volume,
    rsi,
    macdLine,
    macdSignal,
    macdHist,
    lastRsi,
    lastMacd,
    lastMacdSignal,
    lastMacdHist,
  };
}
