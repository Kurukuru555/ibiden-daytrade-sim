import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Position } from '../types/trading';
import { formatYen } from '../utils/tradeEngine';

interface NanpinConfirmModalProps {
  isOpen: boolean;
  sideLabel: string;
  position: Position | null;
  unrealizedPnl: number;
  addQuantity: number;
  price: number;
  onCancel: () => void;
  onStopLossAll: () => void;
  onConfirm: () => void;
}

export const NanpinConfirmModal: React.FC<NanpinConfirmModalProps> = ({
  isOpen,
  sideLabel,
  position,
  unrealizedPnl,
  addQuantity,
  price,
  onCancel,
  onStopLossAll,
  onConfirm,
}) => {
  if (!isOpen) return null;

  const newTotalQty = (position?.quantity ?? 0) + addQuantity;
  const newAvgPrice =
    position && newTotalQty > 0
      ? Math.round((position.avgPrice * position.quantity + price * addQuantity) / newTotalQty)
      : price;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ color: '#fbbf24' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={16} /> 規律ガード警告: 逆行ナンピン確認
          </span>
        </div>
        <div className="modal-body" style={{ fontSize: 12, lineHeight: 1.6 }}>
          <div>
            現在 <strong className="txt-loss tabular">{formatYen(unrealizedPnl, true)}</strong>{' '}
            の含み損が発生している状態で、同方向（<strong>{sideLabel}</strong>）への追加エントリーを行おうとしています（確認中は相場を一時停止中）。
          </div>
          <div
            className="tabular"
            style={{
              padding: '8px 10px',
              background: '#0b0e14',
              border: '1px solid #252e40',
              borderRadius: 4,
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            <div>
              追加発注: {sideLabel} {addQuantity.toLocaleString()}株 @ {price.toLocaleString()}円
            </div>
            <div style={{ color: '#93a3bc' }}>
              約定後試算: 合計 {newTotalQty.toLocaleString()}株 / 新・平均単価 {newAvgPrice.toLocaleString()}円
            </div>
          </div>
          <div style={{ color: '#93a3bc', fontSize: 11 }}>
            計画的な分割エントリーでない場合は、ここで損切りすることを推奨します。
          </div>
        </div>
        <div className="modal-footer">
          <button
            className="close-all"
            onClick={onStopLossAll}
          >
            今すぐ全決済(損切り)
          </button>
          <button
            style={{
              background: 'rgba(239, 68, 68, 0.2)',
              borderColor: '#ef4444',
              color: '#fca5a5',
            }}
            onClick={onConfirm}
          >
            リスク承知で追加発注
          </button>
          <button className="primary" onClick={onCancel}>
            やめる (キャンセル)
          </button>
        </div>
      </div>
    </div>
  );
};
