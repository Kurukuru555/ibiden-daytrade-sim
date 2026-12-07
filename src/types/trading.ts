export interface OHLCVBar {
  datetime_jst: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM:SS or H:MM:SS
  timestampSec: number; // JST-shifted UTC timestamp for Lightweight Charts display
  minuteOfDay: number; // e.g., 9*60 + 11 = 551
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface DayDataset {
  date: string;
  bars: OHLCVBar[];
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  closePrice: number;
  totalVolume: number;
  prevClose?: number;
}

export interface SimulatedTick {
  barIndex: number;
  stepIndex: number; // 0 .. totalSteps-1
  totalSteps: number;
  price: number;
  timestampSec: number;
  displayTime: string; // HH:MM:SS
  minuteOfDay: number;
  formingBar: OHLCVBar;
}

export type Timeframe = '1m' | '3m' | '5m';
export type PlaybackSpeed = 1 | 2 | 5 | 10 | 30;
export type Side = 'BUY' | 'SELL';
export type PositionSide = 'LONG' | 'SHORT';
export type OrderType = 'MARKET' | 'LIMIT' | 'STOP';

export interface PendingOrder {
  id: string;
  side: Side;
  orderType: 'LIMIT' | 'STOP';
  price: number;
  quantity: number;
  createdAtTime: string;
  createdAtSec: number;
  reduceOnly?: boolean;
}

export interface Position {
  side: PositionSide;
  quantity: number;
  avgPrice: number;
  openedAtTime: string;
  openedAtSec: number; // simulated epoch sec for accurate 8-min timer
  openedMinuteOfDay: number;
}

export interface ExecutionRecord {
  id: string;
  time: string;
  timestampSec: number;
  side: Side;
  action: 'OPEN_LONG' | 'ADD_LONG' | 'CLOSE_LONG' | 'OPEN_SHORT' | 'ADD_SHORT' | 'CLOSE_SHORT';
  orderType: OrderType | 'FORCE_CLOSE';
  price: number;
  quantity: number;
  realizedPnl: number | null; // null for open/add
  holdingSeconds: number | null;
  note?: string;
}

export interface ClosedTrade {
  id: string;
  side: PositionSide;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  entryTime: string;
  exitTime: string;
  holdingSeconds: number;
  reason: 'MANUAL' | 'LIMIT' | 'STOP' | 'FORCE_CLOSE';
}

export interface DisciplineSettings {
  enabled: boolean;
  maxDailyLoss: number; // negative value, e.g. -30000
  warnNanpin: boolean;
  eightMinRuleEnabled: boolean;
}

export interface IndicatorVisibility {
  ma5: boolean;
  ma25: boolean;
  ma75: boolean;
  ma200: boolean;
  vwap: boolean;
  volume: boolean;
  rsi: boolean;
  macd: boolean;
  markers: boolean;
}

export interface SessionStats {
  totalPnl: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  evenCount: number;
  winRate: number;
  profitFactor: number | null;
  grossProfit: number;
  grossLoss: number;
  maxDrawdown: number;
  avgHoldingSeconds: number;
  maxWin: number;
  maxLoss: number;
}
