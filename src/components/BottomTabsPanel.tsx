import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ExecutionRecord, PendingOrder, Position } from '../types/trading';
import { formatDuration, formatYen } from '../utils/tradeEngine';

interface BottomTabsPanelProps {
  position: Position | null;
  currentPrice: number;
  holdingSeconds: number;
  unrealizedPnl: number;
  realizedPnl: number;
  initialCapital: number;
  currentEquity: number;
  pendingOrders: PendingOrder[];
  executions: ExecutionRecord[];
  onCancelOrder: (id: string) => void;
  onQuickClosePosition: (qty: number) => void;
  isEnded: boolean;
  eightMinRuleActive: boolean;
}

type TabKey = 'position' | 'orders' | 'executions';

const ACTION_LABELS: Record<ExecutionRecord['action'], string> = {
  OPEN_LONG: '新規買建',
  ADD_LONG: '追加買建',
  CLOSE_LONG: '買建返済',
  OPEN_SHORT: '新規売建',
  ADD_SHORT: '追加売建',
  CLOSE_SHORT: '売建返済',
};

export const BottomTabsPanel: React.FC<BottomTabsPanelProps> = ({
  position,
  currentPrice,
  holdingSeconds,
  unrealizedPnl,
  realizedPnl,
  initialCapital,
  currentEquity,
  pendingOrders,
  executions,
  onCancelOrder,
  onQuickClosePosition,
  isEnded,
  eightMinRuleActive,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('position');
  const totalPnl = realizedPnl + unrealizedPnl;
  const isOver8Min = Boolean(position && eightMinRuleActive && holdingSeconds >= 480);

  return (
    <section className="bottom-panel">
      <div className="bottom-tabs-bar">
        <div className="tab-buttons">
          <button
            className={`tab-btn ${activeTab === 'position' ? 'active' : ''}`}
            onClick={() => setActiveTab('position')}
          >
            建玉 ({position && position.quantity > 0 ? 1 : 0})
          </button>
          <button
            className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            注文中 ({pendingOrders.length})
          </button>
          <button
            className={`tab-btn ${activeTab === 'executions' ? 'active' : ''}`}
            onClick={() => setActiveTab('executions')}
          >
            約定履歴 ({executions.length})
          </button>
        </div>

        <div className="pnl-strip tabular">
          <span>
            総資産:{' '}
            <strong style={{ color: '#e6edf7' }}>{formatYen(currentEquity)}</strong>{' '}
            <span className={totalPnl > 0 ? 'txt-profit' : totalPnl < 0 ? 'txt-loss' : 'txt-muted'}>
              ({initialCapital > 0 ? `${totalPnl >= 0 ? '+' : ''}${((totalPnl / initialCapital) * 100).toFixed(2)}%` : '0.00%'})
            </span>
          </span>
          <span>
            確定:{' '}
            <strong className={realizedPnl > 0 ? 'txt-profit' : realizedPnl < 0 ? 'txt-loss' : ''}>
              {formatYen(realizedPnl, true)}
            </strong>
          </span>
          <span>
            含み:{' '}
            <strong className={unrealizedPnl > 0 ? 'txt-profit' : unrealizedPnl < 0 ? 'txt-loss' : ''}>
              {formatYen(unrealizedPnl, true)}
            </strong>
          </span>
        </div>
      </div>

      <div className="bottom-content">
        {activeTab === 'position' && (
          <>
            {/* Mobile compact position card so PnL & Close buttons never need horizontal scroll */}
            <div className="mobile-only mobile-pos-card-wrap">
              {position && position.quantity > 0 ? (
                <div className="mobile-pos-card tabular">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={`badge ${position.side === 'LONG' ? 'long' : 'short'}`}>
                      {position.side === 'LONG' ? '信用買建' : '信用売建'} {position.quantity.toLocaleString()}株
                    </span>
                    <span
                      className={isOver8Min ? 'txt-loss' : eightMinRuleActive && holdingSeconds >= 360 ? 'txt-warn' : ''}
                      style={{ fontWeight: 700 }}
                    >
                      保有 {formatDuration(holdingSeconds)} {isOver8Min ? '⚠8分超過' : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ color: '#93a3bc' }}>
                      建値 {position.avgPrice.toLocaleString()} → 現在 {currentPrice.toLocaleString()}
                    </span>
                    <strong
                      className={unrealizedPnl > 0 ? 'txt-profit' : unrealizedPnl < 0 ? 'txt-loss' : ''}
                      style={{ fontSize: 15 }}
                    >
                      {formatYen(unrealizedPnl, true)}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    {position.quantity > 100 && (
                      <button
                        style={{ flex: 1, minHeight: 36 }}
                        disabled={isEnded}
                        onClick={() => onQuickClosePosition(100)}
                      >
                        100株決済
                      </button>
                    )}
                    <button
                      className="close-all"
                      style={{ flex: 1, minHeight: 36 }}
                      disabled={isEnded}
                      onClick={() => onQuickClosePosition(position.quantity)}
                    >
                      全決済 ({position.quantity}株)
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: '#627189', padding: 24, width: '100%' }}>
                  現在保有中の建玉はありません
                </div>
              )}
            </div>

            <table className="data-table desktop-pos-table">
            <thead>
              <tr>
                <th>売買区分</th>
                <th className="num-col">株数</th>
                <th className="num-col">平均建単価</th>
                <th className="num-col">現在値</th>
                <th className="num-col">含み損益</th>
                <th className="num-col">保有時間 (8分ルール)</th>
                <th>建玉時刻</th>
                <th className="num-col">クイック決済</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {position && position.quantity > 0 ? (
                <tr>
                  <td>
                    <span className={`badge ${position.side === 'LONG' ? 'long' : 'short'}`}>
                      {position.side === 'LONG' ? '信用買建' : '信用売建'}
                    </span>
                  </td>
                  <td className="num-col">{position.quantity.toLocaleString()}</td>
                  <td className="num-col">{position.avgPrice.toLocaleString('ja-JP')}</td>
                  <td className="num-col">{currentPrice.toLocaleString('ja-JP')}</td>
                  <td
                    className={`num-col ${
                      unrealizedPnl > 0 ? 'txt-profit' : unrealizedPnl < 0 ? 'txt-loss' : ''
                    }`}
                    style={{ fontWeight: 700 }}
                  >
                    {formatYen(unrealizedPnl, true)}
                  </td>
                  <td
                    className={`num-col ${
                      isOver8Min ? 'txt-loss' : holdingSeconds >= 360 ? 'txt-warn' : ''
                    }`}
                    style={{ fontWeight: 700 }}
                  >
                    {formatDuration(holdingSeconds)} {isOver8Min ? '⚠ 8分超過' : ''}
                  </td>
                  <td>{position.openedAtTime}</td>
                  <td className="num-col">
                    <div style={{ display: 'inline-flex', gap: 4 }}>
                      {position.quantity > 100 && (
                        <button
                          disabled={isEnded}
                          onClick={() => onQuickClosePosition(100)}
                        >
                          100決済
                        </button>
                      )}
                      <button
                        className="close-all"
                        disabled={isEnded}
                        onClick={() => onQuickClosePosition(position.quantity)}
                      >
                        全決済
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: '#627189', padding: 24 }}>
                    現在保有中の建玉はありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </>
        )}

        {activeTab === 'orders' && (
          <table className="data-table">
            <thead>
              <tr>
                <th>発注時刻</th>
                <th>売買</th>
                <th>種別</th>
                <th className="num-col">指定価格</th>
                <th className="num-col">株数</th>
                <th className="num-col">操作</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {pendingOrders.length > 0 ? (
                pendingOrders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.createdAtTime}</td>
                    <td>
                      <span className={`badge ${o.side === 'BUY' ? 'long' : 'short'}`}>
                        {o.side === 'BUY' ? '買' : '売'}
                      </span>
                    </td>
                    <td>{o.orderType === 'STOP' ? '逆指値(損切)' : '指値'}</td>
                    <td className="num-col">{o.price.toLocaleString('ja-JP')} 円</td>
                    <td className="num-col">{o.quantity.toLocaleString()}</td>
                    <td className="num-col">
                      <button onClick={() => onCancelOrder(o.id)}>
                        <X size={11} /> 取消
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: '#627189', padding: 24 }}>
                    未約定の指値・逆指値注文はありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'executions' && (
          <table className="data-table">
            <thead>
              <tr>
                <th>時刻</th>
                <th>区分</th>
                <th>種別</th>
                <th className="num-col">約定価格</th>
                <th className="num-col">株数</th>
                <th className="num-col">確定損益</th>
                <th className="num-col">保有時間</th>
                <th>備考</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {executions.length > 0 ? (
                [...executions].reverse().map((ex) => (
                  <tr key={ex.id}>
                    <td>{ex.time}</td>
                    <td>
                      <span className={`badge ${ex.side === 'BUY' ? 'long' : 'short'}`}>
                        {ACTION_LABELS[ex.action]}
                      </span>
                    </td>
                    <td>
                      {ex.orderType === 'FORCE_CLOSE'
                        ? '強制引け'
                        : ex.orderType === 'STOP'
                        ? '逆指値'
                        : ex.orderType === 'LIMIT'
                        ? '指値'
                        : '成行'}
                    </td>
                    <td className="num-col">{ex.price.toLocaleString('ja-JP')}</td>
                    <td className="num-col">{ex.quantity.toLocaleString()}</td>
                    <td
                      className={`num-col ${
                        ex.realizedPnl !== null
                          ? ex.realizedPnl > 0
                            ? 'txt-profit'
                            : ex.realizedPnl < 0
                            ? 'txt-loss'
                            : ''
                          : 'txt-muted'
                      }`}
                      style={{ fontWeight: ex.realizedPnl !== null ? 700 : 400 }}
                    >
                      {ex.realizedPnl !== null ? formatYen(ex.realizedPnl, true) : '-'}
                    </td>
                    <td className="num-col">
                      {ex.holdingSeconds !== null ? formatDuration(ex.holdingSeconds) : '-'}
                    </td>
                    <td style={{ color: '#93a3bc' }}>{ex.note ?? ''}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: '#627189', padding: 24 }}>
                    約定履歴はまだありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
