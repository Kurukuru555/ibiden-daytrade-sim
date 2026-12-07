import React, { useMemo } from 'react';
import { AlertTriangle, Clock, Lock, Minus, Plus } from 'lucide-react';
import {
  DisciplineSettings,
  OrderType,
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
  discipline: DisciplineSettings;
  onChangeMaxDailyLoss: (val: number) => void;
  isDailyLossLocked: boolean;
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
  discipline,
  onChangeMaxDailyLoss,
  isDailyLossLocked,
  isEnded,
  mobileActive = false,
}) => {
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

  // 8-minute rule timer state (480s = 8min, 360s = 6min caution)
  const hasPosition = Boolean(position && position.quantity > 0);
  const timerState = !hasPosition
    ? 'idle'
    : holdingSeconds >= 480
    ? 'danger'
    : holdingSeconds >= 360
    ? 'caution'
    : 'active';

  // Loss meter ratio
  const lossLimitAbs = Math.max(1000, Math.abs(discipline.maxDailyLoss));
  const currentLossAbs = totalDayPnl < 0 ? Math.abs(totalDayPnl) : 0;
  const lossRatio = Math.min(100, (currentLossAbs / lossLimitAbs) * 100);

  const handleDomClick = (price: number) => {
    onChangeLimitPrice(price);
    if (orderType === 'MARKET') {
      onChangeOrderType('LIMIT');
    }
  };

  return (
    <aside className={`right-column ${mobileActive ? 'mobile-show-order' : ''}`}>
      {/* Current Price & Clock */}
      <div className="price-ticker-card">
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
          <span>{blindMode ? '練習モード (日付非表示)' : dateLabel}</span>
          <span style={{ fontWeight: 700, color: '#e6edf7', fontSize: 13 }}>{displayTime}</span>
        </div>
      </div>

      {/* 8-Minute Rule Timer */}
      <div className={`timer-card ${timerState === 'danger' ? 'danger' : timerState === 'caution' ? 'caution' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Clock size={14} className={timerState === 'danger' ? 'txt-loss' : timerState === 'caution' ? 'txt-warn' : 'txt-muted'} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 11 }}>
              8分ルールタイマー
              {timerState === 'danger' && (
                <span className="txt-loss" style={{ marginLeft: 5 }}>
                  超過! 決済検討
                </span>
              )}
            </div>
            <div style={{ fontSize: 10, color: '#93a3bc' }}>
              {hasPosition
                ? `${position!.side === 'LONG' ? '買建' : '売建'} ${position!.quantity}株 保有中`
                : '建玉なし (待機中)'}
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
          <span style={{ textAlign: 'center' }}>値段(クリック)</span>
          <span style={{ textAlign: 'left' }}>買気配</span>
        </div>
        <div className="dom-body tabular">
          {orderBook.map((lv) => {
            const askPct = lv.askSize > 0 ? Math.min(100, (lv.askSize / maxDomSize) * 100) : 0;
            const bidPct = lv.bidSize > 0 ? Math.min(100, (lv.bidSize / maxDomSize) * 100) : 0;
            return (
              <div
                key={lv.price}
                className={`dom-row ${lv.isCurrent ? 'current' : ''}`}
                onClick={() => handleDomClick(lv.price)}
                title="クリックして指値/逆指値価格にセット"
              >
                <div className="dom-cell ask">
                  {lv.askSize > 0 && <div className="dom-bar ask" style={{ width: `${askPct}%` }} />}
                  <span style={{ position: 'relative' }}>
                    {lv.askSize > 0 ? lv.askSize.toLocaleString() : ''}
                  </span>
                </div>
                <div className="dom-cell price">{lv.price.toLocaleString()}</div>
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
                onChangeOrderType(t);
                if (t !== 'MARKET' && limitPrice <= 0 && currentPrice > 0) {
                  onChangeLimitPrice(currentPrice);
                }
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
            title="保有中の建玉を成行で全決済"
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
                type="number"
                step={1}
                value={limitPrice || ''}
                onChange={(e) => onChangeLimitPrice(Math.max(1, Math.round(Number(e.target.value) || 0)))}
                className="tabular"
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
            disabled={isEnded}
            onClick={() => onSubmitOrder('BUY')}
          >
            <span>信用 買い建 / 買戻</span>
            <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
              {orderType === 'MARKET'
                ? `成行 @${currentPrice.toLocaleString()}`
                : `${orderType === 'LIMIT' ? '指値' : '逆指'} @${limitPrice.toLocaleString()}`}
            </span>
          </button>
          <button
            className="btn-sell"
            disabled={isEnded}
            onClick={() => onSubmitOrder('SELL')}
          >
            <span>信用 売り建 / 売埋</span>
            <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
              {orderType === 'MARKET'
                ? `成行 @${currentPrice.toLocaleString()}`
                : `${orderType === 'LIMIT' ? '指値' : '逆指'} @${limitPrice.toLocaleString()}`}
            </span>
          </button>
        </div>

        {/* Discipline Guard & Daily Loss Limit */}
        <div className={`discipline-box ${isDailyLossLocked ? 'locked' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
              {isDailyLossLocked ? (
                <>
                  <Lock size={12} /> 新規発注ロック中 (上限到達)
                </>
              ) : (
                <>
                  <AlertTriangle size={11} /> 日次損失上限
                </>
              )}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <input
                type="number"
                step={5000}
                value={discipline.maxDailyLoss}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value) || -30000);
                  onChangeMaxDailyLoss(v > 0 ? -v : v);
                }}
                className="tabular"
                style={{ width: 72, padding: '2px 4px', textAlign: 'right', fontSize: 10 }}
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
            <span>{discipline.enabled ? 'ガード有効' : 'ガードOFF'}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
