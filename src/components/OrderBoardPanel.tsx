import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Lock, Minus, Plus, Repeat2, Trash2 } from 'lucide-react';
import {
  DisciplineSettings,
  OrderType,
  PendingOrder,
  Position,
  Side,
} from '../types/trading';
import { OrderBookLevel } from '../utils/tickEngine';
import { formatDuration, formatYen } from '../utils/tradeEngine';

interface OrderBoardPanelProps {
  currentPrice: number;
  openPrice: number;
  prevClose?: number;
  displayTime: string;
  dateLabel: string;
  blindMode: boolean;
  orderBook: OrderBookLevel[];
  position: Position | null;
  pendingOrders: PendingOrder[];
  holdingSeconds: number;
  unrealizedPnl: number;
  realizedPnl: number;
  orderType: OrderType;
  onChangeOrderType: (t: OrderType) => void;
  quantity: number;
  onChangeQuantity: (q: number) => void;
  limitPrice: number;
  onChangeLimitPrice: (p: number) => void;
  onSubmitOrder: (side: Side) => void;
  onCloseAll: () => void;
  onDoten: () => void;
  onCancelAllOrders: () => void;
  discipline: DisciplineSettings;
  onChangeMaxDailyLoss: (val: number) => void;
  isDailyLossLocked: boolean;
  initialCapital: number;
  onChangeInitialCapital: (val: number) => void;
  currentEquity: number;
  availableBuyingPower: number;
  isEnded: boolean;
  mobileActive?: boolean;
}

export const OrderBoardPanel: React.FC<OrderBoardPanelProps> = ({
  currentPrice,
  openPrice,
  prevClose,
  displayTime,
  dateLabel,
  blindMode,
  orderBook,
  position,
  pendingOrders,
  holdingSeconds,
  unrealizedPnl,
  realizedPnl,
  orderType,
  onChangeOrderType,
  quantity,
  onChangeQuantity,
  limitPrice,
  onChangeLimitPrice,
  onSubmitOrder,
  onCloseAll,
  onDoten,
  onCancelAllOrders,
  discipline,
  onChangeMaxDailyLoss,
  isDailyLossLocked,
  initialCapital,
  onChangeInitialCapital,
  currentEquity,
  availableBuyingPower,
  isEnded,
  mobileActive = false,
}) => {
  // String inputs so mobile/PC users can backspace freely and commit on blur
  const [limitPriceText, setLimitPriceText] = useState(String(limitPrice || ''));
  const [maxLossText, setMaxLossText] = useState(String(discipline.maxDailyLoss));
  const [capitalText, setCapitalText] = useState(String(Math.round(initialCapital / 10000)));

  useEffect(() => {
    setLimitPriceText(limitPrice > 0 ? String(limitPrice) : '');
  }, [limitPrice]);

  useEffect(() => {
    setMaxLossText(String(discipline.maxDailyLoss));
  }, [discipline.maxDailyLoss]);

  useEffect(() => {
    setCapitalText(String(Math.round(initialCapital / 10000)));
  }, [initialCapital]);

  const refPrice = prevClose ?? openPrice;
  const diff = currentPrice - refPrice;
  const diffPct = refPrice > 0 ? (diff / refPrice) * 100 : 0;
  const totalDayPnl = realizedPnl + unrealizedPnl;

  const maxDomSize = useMemo(() => {
    let m = 100;
    for (const lv of orderBook) {
      if (lv.askSize > m) m = lv.askSize;
      if (lv.bidSize > m) m = lv.bidSize;
    }
    return m;
  }, [orderBook]);

  // Map pending orders by price for DOM badges
  const ordersByPrice = useMemo(() => {
    const map = new Map<number, PendingOrder[]>();
    for (const o of pendingOrders) {
      const arr = map.get(o.price) ?? [];
      arr.push(o);
      map.set(o.price, arr);
    }
    return map;
  }, [pendingOrders]);

  const hasPosition = Boolean(position && position.quantity > 0);
  const eightMinActive = discipline.enabled && discipline.eightMinRuleEnabled;
  const timerState = !hasPosition
    ? 'idle'
    : eightMinActive && holdingSeconds >= 480
    ? 'danger'
    : eightMinActive && holdingSeconds >= 360
    ? 'caution'
    : 'active';

  const lossLimitAbs = Math.max(1000, Math.abs(discipline.maxDailyLoss));
  const currentLossAbs = totalDayPnl < 0 ? Math.abs(totalDayPnl) : 0;
  const lossRatio = Math.min(100, (currentLossAbs / lossLimitAbs) * 100);

  // Determine button disabled states under daily loss lock
  const buyBlockedByLock = isDailyLossLocked && (!hasPosition || position!.side !== 'SHORT');
  const sellBlockedByLock = isDailyLossLocked && (!hasPosition || position!.side !== 'LONG');

  const avgPriceRounded = hasPosition ? Math.round(position!.avgPrice) : null;
  const tickDiff = hasPosition
    ? position!.side === 'LONG'
      ? Math.round(currentPrice - position!.avgPrice)
      : Math.round(position!.avgPrice - currentPrice)
    : 0;

  const handleDomClick = (price: number) => {
    onChangeLimitPrice(price);
    if (orderType === 'MARKET') {
      onChangeOrderType('LIMIT');
    }
  };

  const commitLimitPriceText = () => {
    const parsed = Math.round(Number(limitPriceText));
    if (Number.isFinite(parsed) && parsed > 0) {
      onChangeLimitPrice(parsed);
    } else {
      onChangeLimitPrice(currentPrice > 0 ? currentPrice : 1);
    }
  };

  const commitMaxLossText = () => {
    const parsed = Math.round(Number(maxLossText));
    if (Number.isFinite(parsed) && parsed !== 0) {
      onChangeMaxDailyLoss(parsed > 0 ? -parsed : parsed);
    } else {
      setMaxLossText(String(discipline.maxDailyLoss));
    }
  };

  const commitCapitalText = () => {
    const parsedMan = Math.round(Number(capitalText));
    if (Number.isFinite(parsedMan) && parsedMan >= 10) {
      onChangeInitialCapital(parsedMan * 10000);
    } else {
      setCapitalText(String(Math.round(initialCapital / 10000)));
    }
  };

  const returnPct = initialCapital > 0 ? ((currentEquity - initialCapital) / initialCapital) * 100 : 0;

  return (
    <aside className={`right-column ${mobileActive ? 'mobile-show-order' : ''}`}>
      {/* Current Price & Clock (hidden on mobile because mobile-status-strip shows it) */}
      <div className="price-ticker-card desktop-only-card">
        <div className="price-top-row">
          <div className={`current-price tabular ${diff > 0 ? 'txt-up' : diff < 0 ? 'txt-down' : ''}`}>
            {currentPrice > 0 ? currentPrice.toLocaleString('ja-JP') : '---'}
            <span style={{ fontSize: 11, fontWeight: 400, marginLeft: 3, color: '#93a3bc' }}>円</span>
          </div>
          <div className={`price-diff tabular ${diff > 0 ? 'txt-up' : diff < 0 ? 'txt-down' : 'txt-muted'}`}>
            {diff > 0 ? '+' : ''}
            {diff.toLocaleString('ja-JP')} ({diff >= 0 ? '+' : ''}
            {diffPct.toFixed(2)}%)
          </div>
        </div>
        <div className="clock-row tabular">
          <span>{blindMode && !isEnded ? '練習モード (日付非表示)' : dateLabel}</span>
          <span style={{ fontWeight: 700, color: '#e6edf7', fontSize: 13 }}>{displayTime}</span>
        </div>
      </div>

      {/* 8-Minute Rule Timer & Active Position Quick Summary */}
      <div
        className={`timer-card desktop-only-card ${
          timerState === 'danger' ? 'danger' : timerState === 'caution' ? 'caution' : ''
        }`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Clock
            size={14}
            className={
              timerState === 'danger'
                ? 'txt-loss'
                : timerState === 'caution'
                ? 'txt-warn'
                : 'txt-muted'
            }
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: 11 }}>
              8分ルールタイマー
              {timerState === 'danger' && (
                <span className="txt-loss" style={{ marginLeft: 5 }}>
                  超過! 決済検討
                </span>
              )}
              {!eightMinActive && (
                <span className="txt-muted" style={{ marginLeft: 4, fontWeight: 400 }}>
                  (OFF)
                </span>
              )}
            </div>
            <div className="tabular" style={{ fontSize: 10, color: '#93a3bc' }}>
              {hasPosition ? (
                <>
                  <span className={position!.side === 'LONG' ? 'txt-up' : 'txt-down'} style={{ fontWeight: 700 }}>
                    {position!.side === 'LONG' ? '買' : '売'}
                    {position!.quantity}
                  </span>{' '}
                  @{Math.round(position!.avgPrice).toLocaleString()} (
                  <span className={unrealizedPnl > 0 ? 'txt-profit' : unrealizedPnl < 0 ? 'txt-loss' : ''}>
                    {formatYen(unrealizedPnl, true)} / {tickDiff >= 0 ? '+' : ''}
                    {tickDiff}円
                  </span>
                  )
                </>
              ) : (
                '建玉なし (待機中)'
              )}
            </div>
          </div>
        </div>
        <div
          className={`timer-value tabular ${
            timerState === 'danger' ? 'txt-loss' : timerState === 'caution' ? 'txt-warn' : ''
          }`}
        >
          {hasPosition ? formatDuration(holdingSeconds) : '00:00'}
        </div>
      </div>

      {/* Simulated Order Book (DOM) */}
      <div className="dom-section">
        <div className="dom-header">
          <span style={{ textAlign: 'right' }}>売気配</span>
          <span style={{ textAlign: 'center' }}>値段(タップ)</span>
          <span style={{ textAlign: 'left' }}>買気配</span>
        </div>
        <div className="dom-body tabular">
          {orderBook.map((lv) => {
            const askPct = lv.askSize > 0 ? Math.min(100, (lv.askSize / maxDomSize) * 100) : 0;
            const bidPct = lv.bidSize > 0 ? Math.min(100, (lv.bidSize / maxDomSize) * 100) : 0;
            const isAvgPrice = avgPriceRounded === lv.price;
            const levelOrders = ordersByPrice.get(lv.price);

            return (
              <div
                key={lv.price}
                className={`dom-row ${lv.isCurrent ? 'current' : ''} ${isAvgPrice ? 'avg-line' : ''}`}
                onClick={() => handleDomClick(lv.price)}
                title="クリックして指値/逆指値価格にセット"
              >
                <div className="dom-cell ask">
                  {lv.askSize > 0 && <div className="dom-bar ask" style={{ width: `${askPct}%` }} />}
                  <span style={{ position: 'relative' }}>
                    {lv.askSize > 0 ? lv.askSize.toLocaleString() : ''}
                  </span>
                </div>
                <div className="dom-cell price">
                  <span>{lv.price.toLocaleString()}</span>
                  {levelOrders && levelOrders.length > 0 && (
                    <span className="dom-order-dot" title="未約定注文あり">
                      ●
                    </span>
                  )}
                </div>
                <div className="dom-cell bid">
                  {lv.bidSize > 0 && <div className="dom-bar bid" style={{ width: `${bidPct}%` }} />}
                  <span style={{ position: 'relative' }}>
                    {lv.bidSize > 0 ? lv.bidSize.toLocaleString() : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Credit Speed Order Panel */}
      <div className="order-panel">
        {/* Order Type Tabs */}
        <div className="btn-group" style={{ width: '100%' }}>
          {(
            [
              ['MARKET', '成行'],
              ['LIMIT', '指値'],
              ['STOP', '逆指値(損切)'],
            ] as Array<[OrderType, string]>
          ).map(([t, label]) => (
            <button
              key={t}
              style={{ flex: 1 }}
              className={orderType === t ? 'active' : ''}
              onClick={() => {
                if (orderType === 'MARKET' && t !== 'MARKET' && currentPrice > 0) {
                  onChangeLimitPrice(currentPrice);
                }
                onChangeOrderType(t);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Quantity selector */}
        <div className="order-row">
          <span style={{ color: '#93a3bc', fontSize: 11 }}>株数 (100株単位)</span>
          <span className="tabular" style={{ fontWeight: 700, fontSize: 12 }}>
            {quantity.toLocaleString()} 株
          </span>
        </div>
        <div className="qty-buttons">
          {[100, 200, 500].map((q) => (
            <button
              key={q}
              className={quantity === q ? 'active' : ''}
              onClick={() => onChangeQuantity(q)}
            >
              {q}
            </button>
          ))}
          <button
            className="close-all"
            disabled={!hasPosition || isEnded}
            onClick={onCloseAll}
            title="保有建玉を成行全決済＋未約定注文を全取消 (F)"
          >
            全決済
          </button>
        </div>

        {/* Limit / Stop Price Input */}
        {orderType !== 'MARKET' && (
          <div className="order-row">
            <span style={{ color: '#93a3bc', fontSize: 11 }}>
              {orderType === 'LIMIT' ? '指値価格' : '逆指値トリガー'}
            </span>
            <div className="price-input-wrap">
              <button
                onClick={() => onChangeLimitPrice(Math.max(1, limitPrice - 1))}
                title="-1円"
              >
                <Minus size={11} />
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={limitPriceText}
                onChange={(e) => setLimitPriceText(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={commitLimitPriceText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitLimitPriceText();
                }}
                className="tabular mobile-num-input"
              />
              <button onClick={() => onChangeLimitPrice(limitPrice + 1)} title="+1円">
                <Plus size={11} />
              </button>
              <button onClick={() => onChangeLimitPrice(currentPrice)} title="現在値をセット">
                現在
              </button>
            </div>
          </div>
        )}

        {/* Buy / Sell Action Buttons */}
        <div className="action-buttons">
          <button
            className="btn-buy"
            disabled={isEnded || buyBlockedByLock}
            onClick={() => onSubmitOrder('BUY')}
            title="信用買い建 / 買戻 (B)"
          >
            <span>
              {buyBlockedByLock
                ? '新規ロック中'
                : hasPosition && position!.side === 'SHORT' && isDailyLossLocked
                ? '返済専用 買戻'
                : '信用 買い建 / 買戻'}
            </span>
            <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
              {orderType === 'MARKET'
                ? `成行 @${currentPrice.toLocaleString()}`
                : `${orderType === 'LIMIT' ? '指値' : '逆指'} @${limitPrice.toLocaleString()}`}
            </span>
          </button>
          <button
            className="btn-sell"
            disabled={isEnded || sellBlockedByLock}
            onClick={() => onSubmitOrder('SELL')}
            title="信用売り建 / 売埋 (S)"
          >
            <span>
              {sellBlockedByLock
                ? '新規ロック中'
                : hasPosition && position!.side === 'LONG' && isDailyLossLocked
                ? '返済専用 売埋'
                : '信用 売り建 / 売埋'}
            </span>
            <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
              {orderType === 'MARKET'
                ? `成行 @${currentPrice.toLocaleString()}`
                : `${orderType === 'LIMIT' ? '指値' : '逆指'} @${limitPrice.toLocaleString()}`}
            </span>
          </button>
        </div>

        {/* Speed utility row: Doten & Cancel All */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
          <button
            disabled={!hasPosition || isEnded || isDailyLossLocked}
            onClick={onDoten}
            title="同株数で即ドテン反転 (R)"
          >
            <Repeat2 size={12} /> ドテン反転
          </button>
          <button
            disabled={pendingOrders.length === 0}
            onClick={onCancelAllOrders}
            title="未約定の指値・逆指値を一括取消 (C)"
          >
            <Trash2 size={12} /> 全注文取消 ({pendingOrders.length})
          </button>
        </div>

        {/* Capital & Margin Buying Power Box */}
        <div className="discipline-box">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontWeight: 600 }}>初期資金</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <input
                type="text"
                inputMode="numeric"
                value={capitalText}
                onChange={(e) => setCapitalText(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={commitCapitalText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitCapitalText();
                }}
                className="tabular mobile-num-input"
                style={{ width: 58, padding: '2px 4px', textAlign: 'right', fontSize: 11 }}
              />
              <span>万円</span>
            </div>
          </div>
          <div
            className="tabular"
            style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 10 }}
          >
            <span>
              資産:{' '}
              <strong style={{ color: '#e6edf7' }}>{formatYen(currentEquity)}</strong>{' '}
              <span className={returnPct > 0 ? 'txt-profit' : returnPct < 0 ? 'txt-loss' : 'txt-muted'}>
                ({returnPct >= 0 ? '+' : ''}
                {returnPct.toFixed(2)}%)
              </span>
            </span>
            <span>余力: {Math.floor(availableBuyingPower / 10000).toLocaleString()}万</span>
          </div>
        </div>

        {/* Discipline Guard & Daily Loss Limit */}
        <div className={`discipline-box ${isDailyLossLocked ? 'locked' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
              {isDailyLossLocked ? (
                <>
                  <Lock size={12} /> 新規ロック中
                </>
              ) : (
                <>
                  <AlertTriangle size={11} /> 日次損失上限
                </>
              )}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <input
                type="text"
                inputMode="numeric"
                value={maxLossText}
                onChange={(e) => setMaxLossText(e.target.value.replace(/[^0-9-]/g, ''))}
                onBlur={commitMaxLossText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitMaxLossText();
                }}
                className="tabular mobile-num-input"
                style={{ width: 76, padding: '2px 4px', textAlign: 'right', fontSize: 11 }}
              />
              <span>円</span>
            </div>
          </div>
          <div className="loss-meter-track">
            <div
              className="loss-meter-fill"
              style={{
                width: `${lossRatio}%`,
                background: lossRatio >= 100 ? '#ef4444' : lossRatio >= 70 ? '#f59e0b' : '#22c55e',
              }}
            />
          </div>
          <div
            className="tabular"
            style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3, fontSize: 10 }}
          >
            <span>本日合計: {formatYen(totalDayPnl, true)}</span>
            <span className="txt-muted">キー: Space/B/S/F/R/C</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
