import { OHLCVBar, Timeframe } from '../types/trading';

export interface LinePoint {
  time: number;
  value: number;
}

export interface HistogramPoint {
  time: number;
  value: number;
  color: string;
}

export interface IndicatorBundle {
  bars: OHLCVBar[];
  ma5: LinePoint[];
  ma25: LinePoint[];
  ma75: LinePoint[];
  ma200: LinePoint[];
  vwap: LinePoint[];
  volume: HistogramPoint[];
  rsi: LinePoint[];
  macdLine: LinePoint[];
  macdSignal: LinePoint[];
  macdHist: HistogramPoint[];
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

function calcRSI(bars: OHLCVBar[], period: number, startIdx: number): LinePoint[] {
  const out: LinePoint[] = [];
  if (bars.length <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) avgGain += diff;
    else avgLoss += -diff;
  }
  avgGain /= period;
  avgLoss /= period;

  const pushRsi = (idx: number, ag: number, al: number) => {
    if (idx < startIdx) return;
    const rsi = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    out.push({ time: bars[idx].timestampSec, value: Number(rsi.toFixed(2)) });
  };

  pushRsi(period, avgGain, avgLoss);

  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    pushRsi(i, avgGain, avgLoss);
  }

  return out;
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

function calcMACD(
  bars: OHLCVBar[],
  fast: number,
  slow: number,
  signalPeriod: number,
  startIdx: number
): { macdLine: LinePoint[]; macdSignal: LinePoint[]; macdHist: HistogramPoint[] } {
  const closes = bars.map((b) => b.close);
  const emaFast = calcEMAValues(closes, fast);
  const emaSlow = calcEMAValues(closes, slow);

  const macdRaw: (number | null)[] = bars.map((_, i) =>
    emaFast[i] !== null && emaSlow[i] !== null ? emaFast[i]! - emaSlow[i]! : null
  );

  // Build dense array of valid macd values for signal EMA
  const validStart = macdRaw.findIndex((v) => v !== null);
  const macdLine: LinePoint[] = [];
  const macdSignal: LinePoint[] = [];
  const macdHist: HistogramPoint[] = [];

  if (validStart === -1) return { macdLine, macdSignal, macdHist };

  const denseMacd = macdRaw.slice(validStart) as number[];
  const signalDense = calcEMAValues(denseMacd, signalPeriod);

  for (let i = validStart; i < bars.length; i++) {
    const m = macdRaw[i]!;
    const s = signalDense[i - validStart];
    if (i >= startIdx) {
      macdLine.push({ time: bars[i].timestampSec, value: Number(m.toFixed(2)) });
      if (s !== null) {
        const h = m - s;
        macdSignal.push({ time: bars[i].timestampSec, value: Number(s.toFixed(2)) });
        macdHist.push({
          time: bars[i].timestampSec,
          value: Number(h.toFixed(2)),
          color: h >= 0 ? 'rgba(38, 166, 154, 0.75)' : 'rgba(239, 83, 80, 0.75)',
        });
      }
    }
  }

  return { macdLine, macdSignal, macdHist };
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
  const rsi = calcRSI(combined, 14, startIdx);
  const { macdLine, macdSignal, macdHist } = calcMACD(combined, 12, 26, 9, startIdx);

  // Intraday VWAP (resets at day open)
  const vwap: LinePoint[] = [];
  let cumPV = 0;
  let cumVol = 0;
  for (const b of dayAgg) {
    const typical = (b.high + b.low + b.close) / 3;
    cumPV += typical * b.volume;
    cumVol += b.volume;
    const val = cumVol > 0 ? cumPV / cumVol : typical;
    vwap.push({ time: b.timestampSec, value: Number(val.toFixed(2)) });
  }

  // Volume histogram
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
  };
}
