import React from 'react';
import { Download, RotateCcw, Shuffle, Trophy, X } from 'lucide-react';
import { ExecutionRecord, SessionStats } from '../types/trading';
import { exportExecutionsToCsv, formatDuration, formatYen } from '../utils/tradeEngine';

interface SummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  dateLabel: string;
  isEnded: boolean;
  stats: SessionStats;
  executions: ExecutionRecord[];
  onReplaySameDay: () => void;
  onNextRandomDay: () => void;
}

export const SummaryModal: React.FC<SummaryModalProps> = ({
  isOpen,
  onClose,
  dateLabel,
  isEnded,
  stats,
  executions,
  onReplaySameDay,
  onNextRandomDay,
}) => {
  if (!isOpen) return null;

  const pfLabel =
    stats.profitFactor === null
      ? '-'
      : stats.profitFactor === Infinity
      ? '∞'
      : stats.profitFactor.toFixed(2);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Trophy size={16} color="#f59e0b" />
            {isEnded ? `セッション終了サマリー (${dateLabel})` : `トレード戦績サマリー (${dateLabel})`}
          </span>
          <button onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <div className="stats-grid tabular">
            <div className="stat-box">
              <div className="stat-label">確定純損益</div>
              <div
                className={`stat-value ${
                  stats.totalPnl > 0 ? 'txt-profit' : stats.totalPnl < 0 ? 'txt-loss' : ''
                }`}
              >
                {formatYen(stats.totalPnl, true)}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">勝率 ({stats.winCount}勝 {stats.lossCount}敗)</div>
              <div className="stat-value">{stats.winRate.toFixed(1)}%</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">プロフィットファクター (PF)</div>
              <div className="stat-value">{pfLabel}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">最大ドローダウン</div>
              <div className="stat-value txt-loss">
                {stats.maxDrawdown > 0 ? `-${formatYen(stats.maxDrawdown)}` : '¥0'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">平均保有時間</div>
              <div className="stat-value">{formatDuration(stats.avgHoldingSeconds)}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">決済トレード数</div>
              <div className="stat-value">{stats.tradeCount} 回</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">最大利益トレード</div>
              <div className="stat-value txt-profit">{formatYen(stats.maxWin, true)}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">最大損失トレード</div>
              <div className="stat-value txt-loss">{formatYen(stats.maxLoss, true)}</div>
            </div>
          </div>

          <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid #252e40', borderRadius: 5 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>時刻</th>
                  <th>売買</th>
                  <th>区分</th>
                  <th>種別</th>
                  <th className="num-col">価格</th>
                  <th className="num-col">株数</th>
                  <th className="num-col">確定損益</th>
                  <th className="num-col">保有時間</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {executions.length > 0 ? (
                  executions.map((ex) => (
                    <tr key={ex.id}>
                      <td>{ex.time}</td>
                      <td>
                        <span className={`badge ${ex.side === 'BUY' ? 'long' : 'short'}`}>
                          {ex.side === 'BUY' ? '買' : '売'}
                        </span>
                      </td>
                      <td>{ex.action}</td>
                      <td>{ex.orderType}</td>
                      <td className="num-col">{ex.price.toLocaleString()}</td>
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
                      >
                        {ex.realizedPnl !== null ? formatYen(ex.realizedPnl, true) : '-'}
                      </td>
                      <td className="num-col">
                        {ex.holdingSeconds !== null ? formatDuration(ex.holdingSeconds) : '-'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: '#627189', padding: 20 }}>
                      このセッションでの約定はありません
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal-footer">
          <button onClick={() => exportExecutionsToCsv(dateLabel, executions, stats)}>
            <Download size={13} /> CSVエクスポート
          </button>
          <button
            onClick={() => {
              onClose();
              onReplaySameDay();
            }}
          >
            <RotateCcw size={13} /> 同じ日を再挑戦
          </button>
          <button
            className="primary"
            onClick={() => {
              onClose();
              onNextRandomDay();
            }}
          >
            <Shuffle size={13} /> 次のランダム練習へ
          </button>
        </div>
      </div>
    </div>
  );
};
