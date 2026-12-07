import { DayDataset, OHLCVBar } from '../types/trading';

export interface ParseResult {
  bars: OHLCVBar[];
  skippedRows: number;
}

/**
 * Parse a single CSV line respecting double quotes and commas inside quotes.
 */
function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parse numeric string stripping thousand separators (commas) and currency symbols.
 */
function parseNumeric(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/[¥円]/g, '');
  if (!cleaned) return NaN;
  return Number(cleaned);
}

/**
 * Convert an ISO-8601 string with timezone (e.g. ...Z or +09:00) into JST YYYY-MM-DD and HH:MM:SS.
 */
function extractJstDateTime(raw: string): { dateStr: string; timeStr: string } | null {
  const s = raw.trim();
  if (!s) return null;

  // ISO-8601 with explicit timezone (Z or ±HH:MM)
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s) && s.includes('T')) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const jst = new Date(d.getTime() + 9 * 3600 * 1000);
      const y = jst.getUTCFullYear();
      const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
      const day = String(jst.getUTCDate()).padStart(2, '0');
      const hh = String(jst.getUTCHours()).padStart(2, '0');
      const mm = String(jst.getUTCMinutes()).padStart(2, '0');
      const ss = String(jst.getUTCSeconds()).padStart(2, '0');
      return { dateStr: `${y}-${m}-${day}`, timeStr: `${hh}:${mm}:${ss}` };
    }
  }

  const parts = s.split(/[ T]/);
  if (parts.length >= 2) {
    return { dateStr: parts[0], timeStr: parts[1] };
  }
  return null;
}

/**
 * Parse YYYY-MM-DD and H:MM:SS / HH:MM:SS into a JST-aligned pseudo-UTC timestamp (seconds)
 * so Lightweight Charts renders JST clock labels directly without browser timezone distortion.
 */
export function parseJstToChartTimestamp(dateStr: string, timeStr: string): {
  timestampSec: number;
  minuteOfDay: number;
  normalizedTime: string;
  normalizedDate: string;
} {
  const dParts = dateStr.trim().split(/[-/]/).map(Number);
  const y = dParts[0];
  const m = dParts[1];
  const d = dParts[2];
  const timeParts = timeStr.trim().split(':').map(Number);
  const hh = timeParts[0] || 0;
  const mm = timeParts[1] || 0;
  const ss = timeParts[2] || 0;

  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return { timestampSec: NaN, minuteOfDay: 0, normalizedTime: '00:00:00', normalizedDate: dateStr };
  }

  const timestampSec = Math.floor(Date.UTC(y, m - 1, d, hh, mm, ss) / 1000);
  const minuteOfDay = hh * 60 + mm;
  const normalizedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  const normalizedDate = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { timestampSec, minuteOfDay, normalizedTime, normalizedDate };
}

function roundYen(v: number): number {
  return Math.round(v);
}

function finalizeBars(bars: OHLCVBar[]): OHLCVBar[] {
  bars.sort((a, b) => a.timestampSec - b.timestampSec);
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
 * Parse CSV text with columns:
 * datetime_jst,date,time,open,high,low,close,volume
 * Handles UTF-8 BOM, quoted values, and thousand-separator commas.
 */
export function parseCsvToBarsWithMeta(csvText: string): ParseResult {
  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanedText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSVデータが空か、ヘッダー行のみです。');
  }

  const header = splitCsvLine(lines[0]).map((h) => h.replace(/^\uFEFF/, '').trim().toLowerCase());
  const idxDatetime = header.indexOf('datetime_jst');
  const idxDatetimeAlt = idxDatetime !== -1 ? idxDatetime : header.indexOf('datetime');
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
  if (idxDatetimeAlt === -1 && (idxDate === -1 || idxTime === -1)) {
    throw new Error('日時カラム (datetime_jst または date, time) が見つかりません。');
  }

  const bars: OHLCVBar[] = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 5) {
      skippedRows += 1;
      continue;
    }

    let dateStr = idxDate !== -1 ? cols[idxDate] ?? '' : '';
    let timeStr = idxTime !== -1 ? cols[idxTime] ?? '' : '';
    const dtStr = idxDatetimeAlt !== -1 ? cols[idxDatetimeAlt] ?? '' : '';

    if (dtStr) {
      const parsedDt = extractJstDateTime(dtStr);
      if (parsedDt) {
        if (!dateStr || /(Z|[+-]\d{2}:?\d{2})$/i.test(dtStr)) dateStr = parsedDt.dateStr;
        if (!timeStr || /(Z|[+-]\d{2}:?\d{2})$/i.test(dtStr)) timeStr = parsedDt.timeStr;
      }
    }

    // Handle ISO date/time strings stored separately by GAS
    if (dateStr && dateStr.includes('T')) {
      const p = extractJstDateTime(dateStr);
      if (p) dateStr = p.dateStr;
    }
    if (timeStr && timeStr.includes('T')) {
      const p = extractJstDateTime(timeStr);
      if (p) timeStr = p.timeStr;
    }

    if (!dateStr || !timeStr) {
      skippedRows += 1;
      continue;
    }

    const open = roundYen(parseNumeric(cols[idxOpen]));
    const high = roundYen(parseNumeric(cols[idxHigh]));
    const low = roundYen(parseNumeric(cols[idxLow]));
    const close = roundYen(parseNumeric(cols[idxClose]));
    const volumeRaw = idxVolume !== -1 ? parseNumeric(cols[idxVolume]) : 0;
    const volume = Number.isFinite(volumeRaw) ? Math.max(0, Math.round(volumeRaw)) : 0;

    if (!Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) {
      skippedRows += 1;
      continue;
    }
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0) {
      skippedRows += 1;
      continue;
    }

    const { timestampSec, minuteOfDay, normalizedTime, normalizedDate } = parseJstToChartTimestamp(
      dateStr,
      timeStr
    );
    if (!Number.isFinite(timestampSec)) {
      skippedRows += 1;
      continue;
    }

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

  return { bars: finalizeBars(bars), skippedRows };
}

export function parseCsvToBars(csvText: string): OHLCVBar[] {
  return parseCsvToBarsWithMeta(csvText).bars;
}

/**
 * Parse GAS JSON payload directly (handles array of objects with case-insensitive keys,
 * { data/rows/values: [...] }, ISO-8601 timestamps, or 2D array with header).
 */
export function parseGasJsonToBarsWithMeta(payload: unknown): ParseResult {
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
    const csvLines = (rows as unknown[][]).map((r) =>
      r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
    );
    return parseCsvToBarsWithMeta(csvLines.join('\n'));
  }

  // Case 2: Array of objects (case-insensitive keys, direct parse without CSV roundtrip)
  const bars: OHLCVBar[] = [];
  let skippedRows = 0;

  for (const item of rows) {
    if (!item || typeof item !== 'object') {
      skippedRows += 1;
      continue;
    }
    const lowerMap: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      lowerMap[k.trim().toLowerCase()] = v;
    }

    const dtRaw = String(lowerMap.datetime_jst ?? lowerMap.datetime ?? '');
    let dateStr = String(lowerMap.date ?? '');
    let timeStr = String(lowerMap.time ?? '');

    if (dtRaw) {
      const p = extractJstDateTime(dtRaw);
      if (p) {
        if (!dateStr || /(Z|[+-]\d{2}:?\d{2})$/i.test(dtRaw)) dateStr = p.dateStr;
        if (!timeStr || /(Z|[+-]\d{2}:?\d{2})$/i.test(dtRaw)) timeStr = p.timeStr;
      }
    }
    if (dateStr.includes('T')) {
      const p = extractJstDateTime(dateStr);
      if (p) dateStr = p.dateStr;
    }
    if (timeStr.includes('T')) {
      const p = extractJstDateTime(timeStr);
      if (p) timeStr = p.timeStr;
    }

    const open = roundYen(parseNumeric(lowerMap.open));
    const high = roundYen(parseNumeric(lowerMap.high));
    const low = roundYen(parseNumeric(lowerMap.low));
    const close = roundYen(parseNumeric(lowerMap.close));
    const volRaw = parseNumeric(lowerMap.volume ?? 0);
    const volume = Number.isFinite(volRaw) ? Math.max(0, Math.round(volRaw)) : 0;

    if (!dateStr || !timeStr || !Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) {
      skippedRows += 1;
      continue;
    }
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0) {
      skippedRows += 1;
      continue;
    }

    const { timestampSec, minuteOfDay, normalizedTime, normalizedDate } = parseJstToChartTimestamp(
      dateStr,
      timeStr
    );
    if (!Number.isFinite(timestampSec)) {
      skippedRows += 1;
      continue;
    }

    bars.push({
      datetime_jst: dtRaw || `${normalizedDate} ${normalizedTime}`,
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

  return { bars: finalizeBars(bars), skippedRows };
}

export function parseGasJsonToBars(payload: unknown): OHLCVBar[] {
  return parseGasJsonToBarsWithMeta(payload).bars;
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
