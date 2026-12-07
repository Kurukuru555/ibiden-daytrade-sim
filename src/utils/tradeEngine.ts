import {
  ClosedTrade,
  ExecutionRecord,
  OrderType,
  PendingOrder,
  Position,
  SessionStats,
  Side,
} from '../types/trading';

let idSeq = 1;
export function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now()}_${idSeq}`;
}

/**
 * Calculate unrealized PnL in JPY for an open position.
 */
export function calcUnrealizedPnl(position: Position | null, currentPrice: number): number {
  if (!position || position.quantity <= 0) return 0;
  const diff =
    position.side === 'LONG'
      ? currentPrice - position.avgPrice
      : position.avgPrice - currentPrice;
  return Math.round(diff * position.quantity);
}

/**
 * Calculate active market holding seconds (accurately excluding overlap with 11:30:00-12:30:00 lunch break).
 */
export function calcHoldingSeconds(
  position: Position | null,
  currentTimestampSec: number,
  _currentMinuteOfDay: number
): number {
  if (!position) return 0;
  const startSec = position.openedAtSec;
  const endSec = Math.max(startSec, currentTimestampSec);
  const elapsed = endSec - startSec;

  // Compute day-start UTC epoch (JST-shifted) to find exact 11:30:00 - 12:30:00 overlap
  const dayStartSec = Math.floor(startSec / 86400) * 86400;
  const lunchStart = dayStartSec + (11 * 60 + 30) * 60;
  const lunchEnd = dayStartSec + (12 * 60 + 30) * 60;
  const overlap = Math.max(0, Math.min(endSec, lunchEnd) - Math.max(startSec, lunchStart));

  return Math.max(0, elapsed - overlap);
}

/**
 * Check if an order would be adding to a losing position in the same direction (逆行ナンピン).
 */
export function isAdverseNanpin(
  position: Position | null,
  side: Side,
  currentPrice: number
): boolean {
  if (!position || position.quantity <= 0) return false;
  const isSameDirection =
    (position.side === 'LONG' && side === 'BUY') ||
    (position.side === 'SHORT' && side === 'SELL');
  if (!isSameDirection) return false;
  return calcUnrealizedPnl(position, currentPrice) < 0;
}

/**
 * Check if an order is opposite direction to the current position.
 */
export function isOppositeDirection(position: Position | null, side: Side): boolean {
  if (!position || position.quantity <= 0) return false;
  return (
    (position.side === 'LONG' && side === 'SELL') ||
    (position.side === 'SHORT' && side === 'BUY')
  );
}

/**
 * Check if an order is purely reducing/closing the current position.
 */
export function isReducingOrder(
  position: Position | null,
  side: Side,
  quantity: number
): boolean {
  if (!position || position.quantity <= 0) return false;
  return isOppositeDirection(position, side) && quantity <= position.quantity;
}

export interface FillResult {
  nextPosition: Position | null;
  executions: ExecutionRecord[];
  closedTrades: ClosedTrade[];
  realizedDelta: number;
}

/**
 * Execute a fill against the current position state.
 */
export function applyFill(params: {
  position: Position | null;
  side: Side;
  quantity: number;
  price: number;
  orderType: OrderType | 'FORCE_CLOSE';
  displayTime: string;
  timestampSec: number;
  minuteOfDay: number;
  note?: string;
}): FillResult {
  const { position, side, quantity, price, orderType, displayTime, timestampSec, minuteOfDay, note } = params;
  const executions: ExecutionRecord[] = [];
  const closedTrades: ClosedTrade[] = [];
  let realizedDelta = 0;

  if (quantity <= 0) {
    return { nextPosition: position, executions, closedTrades, realizedDelta };
  }

  // Case 1: No open position -> open new
  if (!position || position.quantity <= 0) {
    const newSide = side === 'BUY' ? 'LONG' : 'SHORT';
    const nextPosition: Position = {
      side: newSide,
      quantity,
      avgPrice: price,
      openedAtTime: displayTime,
      openedAtSec: timestampSec,
      openedMinuteOfDay: minuteOfDay,
    };
    executions.push({
      id: nextId('exec'),
      time: displayTime,
      timestampSec,
      side,
      action: newSide === 'LONG' ? 'OPEN_LONG' : 'OPEN_SHORT',
      orderType,
      price,
      quantity,
      realizedPnl: null,
      holdingSeconds: null,
      note,
    });
    return { nextPosition, executions, closedTrades, realizedDelta };
  }

  const isSameDirection =
    (position.side === 'LONG' && side === 'BUY') ||
    (position.side === 'SHORT' && side === 'SELL');

  // Case 2: Same direction -> add to position (weighted average price)
  if (isSameDirection) {
    const totalQty = position.quantity + quantity;
    const avgPrice = Number(
      ((position.avgPrice * position.quantity + price * quantity) / totalQty).toFixed(2)
    );
    const nextPosition: Position = {
      ...position,
      quantity: totalQty,
      avgPrice,
    };
    executions.push({
      id: nextId('exec'),
      time: displayTime,
      timestampSec,
      side,
      action: position.side === 'LONG' ? 'ADD_LONG' : 'ADD_SHORT',
      orderType,
      price,
      quantity,
      realizedPnl: null,
      holdingSeconds: null,
      note,
    });
    return { nextPosition, executions, closedTrades, realizedDelta };
  }

  // Case 3: Opposite direction -> close partial/full, and optionally flip (doten)
  const closeQty = Math.min(position.quantity, quantity);
  const remainQty = position.quantity - closeQty;
  const flipQty = quantity - closeQty;
  const holdingSeconds = calcHoldingSeconds(position, timestampSec, minuteOfDay);

  const pnlPerShare =
    position.side === 'LONG' ? price - position.avgPrice : position.avgPrice - price;
  const pnl = Math.round(pnlPerShare * closeQty);
  realizedDelta += pnl;

  executions.push({
    id: nextId('exec'),
    time: displayTime,
    timestampSec,
    side,
    action: position.side === 'LONG' ? 'CLOSE_LONG' : 'CLOSE_SHORT',
    orderType,
    price,
    quantity: closeQty,
    realizedPnl: pnl,
    holdingSeconds,
    note,
  });

  const reason: ClosedTrade['reason'] =
    orderType === 'FORCE_CLOSE'
      ? 'FORCE_CLOSE'
      : orderType === 'STOP'
      ? 'STOP'
      : orderType === 'LIMIT'
      ? 'LIMIT'
      : 'MANUAL';

  closedTrades.push({
    id: nextId('trade'),
    side: position.side,
    entryPrice: position.avgPrice,
    exitPrice: price,
    quantity: closeQty,
    pnl,
    entryTime: position.openedAtTime,
    exitTime: displayTime,
    holdingSeconds,
    reason,
  });

  let nextPosition: Position | null = null;
  if (remainQty > 0) {
    nextPosition = {
      ...position,
      quantity: remainQty,
    };
  } else if (flipQty > 0) {
    const newSide = side === 'BUY' ? 'LONG' : 'SHORT';
    nextPosition = {
      side: newSide,
      quantity: flipQty,
      avgPrice: price,
      openedAtTime: displayTime,
      openedAtSec: timestampSec,
      openedMinuteOfDay: minuteOfDay,
    };
    executions.push({
      id: nextId('exec'),
      time: displayTime,
      timestampSec,
      side,
      action: newSide === 'LONG' ? 'OPEN_LONG' : 'OPEN_SHORT',
      orderType,
      price,
      quantity: flipQty,
      realizedPnl: null,
      holdingSeconds: null,
      note: 'ドテン新規',
    });
  }

  return { nextPosition, executions, closedTrades, realizedDelta };
}

/**
 * Evaluate pending limit / stop orders against the latest tick price.
 */
export function checkTriggeredOrders(
  orders: PendingOrder[],
  tickPrice: number
): { triggered: Array<{ order: PendingOrder; fillPrice: number }>; remaining: PendingOrder[] } {
  const triggered: Array<{ order: PendingOrder; fillPrice: number }> = [];
  const remaining: PendingOrder[] = [];

  for (const order of orders) {
    let hit = false;
    let fillPrice = tickPrice;

    if (order.orderType === 'LIMIT') {
      if (order.side === 'BUY' && tickPrice <= order.price) {
        hit = true;
        fillPrice = Math.min(order.price, tickPrice);
      } else if (order.side === 'SELL' && tickPrice >= order.price) {
        hit = true;
        fillPrice = Math.max(order.price, tickPrice);
      }
    } else if (order.orderType === 'STOP') {
      if (order.side === 'BUY' && tickPrice >= order.price) {
        hit = true;
        fillPrice = tickPrice;
      } else if (order.side === 'SELL' && tickPrice <= order.price) {
        hit = true;
        fillPrice = tickPrice;
      }
    }

    if (hit) {
      triggered.push({ order, fillPrice });
    } else {
      remaining.push(order);
    }
  }

  return { triggered, remaining };
}

/**
 * Compute end-of-session performance statistics.
 */
export function computeSessionStats(closedTrades: ClosedTrade[]): SessionStats {
  let totalPnl = 0;
  let winCount = 0;
  let lossCount = 0;
  let evenCount = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let maxWin = 0;
  let maxLoss = 0;
  let totalHoldingSec = 0;

  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const t of closedTrades) {
    totalPnl += t.pnl;
    totalHoldingSec += t.holdingSeconds;

    if (t.pnl > 0) {
      winCount += 1;
      grossProfit += t.pnl;
      if (t.pnl > maxWin) maxWin = t.pnl;
    } else if (t.pnl < 0) {
      lossCount += 1;
      grossLoss += Math.abs(t.pnl);
      if (t.pnl < maxLoss) maxLoss = t.pnl;
    } else {
      evenCount += 1;
    }

    equity += t.pnl;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  const tradeCount = closedTrades.length;
  const winRate = tradeCount > 0 ? (winCount / tradeCount) * 100 : 0;
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : null;
  const avgHoldingSeconds = tradeCount > 0 ? Math.round(totalHoldingSec / tradeCount) : 0;

  return {
    totalPnl,
    tradeCount,
    winCount,
    lossCount,
    evenCount,
    winRate,
    profitFactor,
    grossProfit,
    grossLoss,
    maxDrawdown,
    avgHoldingSeconds,
    maxWin,
    maxLoss,
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatYen(value: number, showSign = false): string {
  const rounded = Math.round(value);
  const absStr = Math.abs(rounded).toLocaleString('ja-JP');
  if (rounded > 0) return showSign ? `+¥${absStr}` : `¥${absStr}`;
  if (rounded < 0) return `-¥${absStr}`;
  return `¥0`;
}

export function exportExecutionsToCsv(
  dateLabel: string,
  executions: ExecutionRecord[],
  stats: SessionStats,
  initialCapital?: number
): void {
  const header = ['日時', '売買', '区分', '注文種別', '約定単価', '株数', '確定損益(円)', '保有時間(秒)', '備考'];
  const rows = executions.map((e) => [
    `${dateLabel} ${e.time}`,
    e.side === 'BUY' ? '買' : '売',
    e.action,
    e.orderType,
    e.price,
    e.quantity,
    e.realizedPnl ?? '',
    e.holdingSeconds ?? '',
    e.note ?? '',
  ]);

  rows.push([]);
  rows.push(['--- サマリー ---', '値']);
  if (initialCapital && initialCapital > 0) {
    const finalCapital = initialCapital + stats.totalPnl;
    const retPct = ((stats.totalPnl / initialCapital) * 100).toFixed(2);
    rows.push(['初期資金(円)', initialCapital]);
    rows.push(['最終資産(円)', finalCapital]);
    rows.push(['資金増減率(%)', `${retPct}%`]);
  }
  rows.push(['確定純損益(円)', stats.totalPnl]);
  rows.push(['決済トレード数', stats.tradeCount]);
  rows.push(['勝敗(勝/敗/分)', `${stats.winCount}勝 ${stats.lossCount}敗 ${stats.evenCount}分`]);
  rows.push(['勝率(%)', stats.winRate.toFixed(1)]);
  rows.push(['プロフィットファクター(PF)', stats.profitFactor === Infinity ? 'INF' : (stats.profitFactor?.toFixed(2) ?? '-')]);
  rows.push(['最大ドローダウン(確定ベース)', stats.maxDrawdown]);
  rows.push(['平均保有時間(秒)', stats.avgHoldingSeconds]);

  const csvContent =
    '\uFEFF' +
    [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ibiden_4062_trades_${dateLabel.replace(/[^0-9-]/g, '') || 'session'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
