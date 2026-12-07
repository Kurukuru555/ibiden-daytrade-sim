import { DayDataset, OHLCVBar } from '../types/trading';

/**
 * Parse YYYY-MM-DD and H:MM:SS / HH:MM:SS into a JST-aligned pseudo-UTC timestamp (seconds)
 * so Lightweight Charts renders JST clock labels directly without browser timezone distortion.
 */
export function parseJstToChartTimestamp(dateStr: string, timeStr: string): {
  timestampSec: number;
  minuteOfDay: number;
  normalizedTime: string;
} {
  const [y, m, d] = dateStr.trim().split(/[-/]/).map(Number);
  const timeParts = timeStr.trim().split(':').map(Number);
  const hh = timeParts[0] || 0;
  const mm = timeParts[1] || 0;
  const ss = timeParts[2] || 0;

  const timestampSec = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1, hh, mm, ss) / 1000);
  const minuteOfDay = hh * 60 + mm;
  const normalizedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  return { timestampSec, minuteOfDay, normalizedTime };
}

function roundYen(v: number): number {
  return Math.round(v);
}

/**
 * Parse CSV text with columns:
 * datetime_jst,date,time,open,high,low,close,volume
 */
export function parseCsvToBars(csvText: string): OHLCVBar[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSVデータが空か、ヘッダー行のみです。');
  }

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idxDatetime = header.indexOf('datetime_jst');
  const idxDate = header.indexOf('date');
  const idxTime = header.indexOf('time');
  const idxOpen = header.indexOf('open');
  const idxHigh = header.indexOf('high');
  const idxLow = header.indexOf('low');
  const idxClose = header.indexOf('close');
  const idxVolume = header.indexOf('volume');

  if (idxOpen === -1 || idxHigh === -1 || idxLow === -1 || idxClose === -1) {
    throw new Error('必須カラム (open, high, low, close) が見つかりません。');
  }
  if (idxDatetime === -1 && (idxDate === -1 || idxTime === -1)) {
    throw new Error('日時カラム (datetime_jst または date, time) が見つかりません。');
  }

  const bars: OHLCVBar[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 5) continue;

    let dateStr = idxDate !== -1 ? cols[idxDate] : '';
    let timeStr = idxTime !== -1 ? cols[idxTime] : '';
    const dtStr = idxDatetime !== -1 ? cols[idxDatetime] : `${dateStr} ${timeStr}`;

    if ((!dateStr || !timeStr) && dtStr) {
      const parts = dtStr.split(/[ T]/);
      dateStr = dateStr || parts[0] || '';
      timeStr = timeStr || parts[1] || '09:00:00';
    }

    if (!dateStr || !timeStr) continue;

    const open = roundYen(Number(cols[idxOpen]));
    const high = roundYen(Number(cols[idxHigh]));
    const low = roundYen(Number(cols[idxLow]));
    const close = roundYen(Number(cols[idxClose]));
    const volume = idxVolume !== -1 ? Math.max(0, Math.round(Number(cols[idxVolume]) || 0)) : 0;

    if (!Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) {
      continue;
    }
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0) continue;

    const { timestampSec, minuteOfDay, normalizedTime } = parseJstToChartTimestamp(dateStr, timeStr);
    if (!Number.isFinite(timestampSec)) continue;

    // Normalize date to YYYY-MM-DD
    const dParts = dateStr.split(/[-/]/);
    const normalizedDate =
      dParts.length === 3
        ? `${dParts[0]}-${dParts[1].padStart(2, '0')}-${dParts[2].padStart(2, '0')}`
        : dateStr;

    bars.push({
      datetime_jst: dtStr || `${normalizedDate} ${normalizedTime}`,
      date: normalizedDate,
      time: normalizedTime,
      timestampSec,
      minuteOfDay,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume,
    });
  }

  bars.sort((a, b) => a.timestampSec - b.timestampSec);

  // Deduplicate identical timestamps (keep last)
  const deduped: OHLCVBar[] = [];
  for (const bar of bars) {
    if (deduped.length > 0 && deduped[deduped.length - 1].timestampSec === bar.timestampSec) {
      deduped[deduped.length - 1] = bar;
    } else {
      deduped.push(bar);
    }
  }

  return deduped;
}

/**
 * Parse GAS JSON payload (supports array of objects, { data: [...] }, { rows: [...] }, or 2D array with header)
 */
export function parseGasJsonToBars(payload: unknown): OHLCVBar[] {
  let rows: unknown[] = [];
  if (Array.isArray(payload)) {
    rows = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) rows = obj.data;
    else if (Array.isArray(obj.rows)) rows = obj.rows;
    else if (Array.isArray(obj.values)) rows = obj.values;
  }

  if (rows.length === 0) {
    throw new Error('JSONデータに有効な行が見つかりません。');
  }

  // Case 1: 2D array (like Sheets API values)
  if (Array.isArray(rows[0])) {
    const csvLines = (rows as unknown[][]).map((r) => r.map((v) => String(v ?? '')).join(','));
    return parseCsvToBars(csvLines.join('\n'));
  }

  // Case 2: Array of objects
  const csvLines = ['datetime_jst,date,time,open,high,low,close,volume'];
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const dt = String(r.datetime_jst ?? r.datetime ?? '');
    const date = String(r.date ?? '');
    const time = String(r.time ?? '');
    const open = r.open ?? '';
    const high = r.high ?? '';
    const low = r.low ?? '';
    const close = r.close ?? '';
    const volume = r.volume ?? 0;
    csvLines.push(`${dt},${date},${time},${open},${high},${low},${close},${volume}`);
  }

  return parseCsvToBars(csvLines.join('\n'));
}

export function groupBarsByDay(bars: OHLCVBar[]): DayDataset[] {
  const map = new Map<string, OHLCVBar[]>();
  for (const bar of bars) {
    const arr = map.get(bar.date) ?? [];
    arr.push(bar);
    map.set(bar.date, arr);
  }

  const dates = Array.from(map.keys()).sort();
  const datasets: DayDataset[] = [];

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const dayBars = map.get(date)!;
    if (dayBars.length === 0) continue;

    let highPrice = -Infinity;
    let lowPrice = Infinity;
    let totalVolume = 0;
    for (const b of dayBars) {
      if (b.high > highPrice) highPrice = b.high;
      if (b.low < lowPrice) lowPrice = b.low;
      totalVolume += b.volume;
    }

    datasets.push({
      date,
      bars: dayBars,
      openPrice: dayBars[0].open,
      highPrice,
      lowPrice,
      closePrice: dayBars[dayBars.length - 1].close,
      totalVolume,
      prevClose: i > 0 ? datasets[i - 1].closePrice : undefined,
    });
  }

  return datasets;
}

/**
 * Determine if bar is at or after 15:25 (force close trigger for TSE closing auction)
 */
export function isForceCloseMinute(minuteOfDay: number): boolean {
  return minuteOfDay >= 15 * 60 + 25;
}
