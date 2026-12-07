import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatYen } from '../utils/tradeEngine';

interface NanpinConfirmModalProps {
  isOpen: boolean;
  sideLabel: string;
  unrealizedPnl: number;
  addQuantity: number;
  price: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export const NanpinConfirmModal: React.FC<NanpinConfirmModalProps> = ({
  isOpen,
  sideLabel,
  unrealizedPnl,
  addQuantity,
  price,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ color: '#fbbf24' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={16} /> 規律ガード警告: 逆行ナンピン確認
          </span>
        </div>
        <div className="modal-body" style={{ fontSize: 12, lineHeight: 1.6 }}>
          <div>
            現在 <strong className="txt-loss tabular">{formatYen(unrealizedPnl, true)}</strong>{' '}
            の含み損が発生している状態で、同方向（<strong>{sideLabel}</strong>）への追加エントリーを行おうとしています。
          </div>
          <div
            className="tabular"
            style={{
              padding: '8px 10px',
              background: '#0b0e14',
              border: '1px solid #252e40',
              borderRadius: 4,
            }}
          >
            追加発注: {sideLabel} {addQuantity.toLocaleString()}株 @ {price.toLocaleString()}円
          </div>
          <div style={{ color: '#93a3bc', fontSize: 11 }}>
            本当に追加エントリーを実行しますか？（計画的な分割エントリーでない場合は損切りを推奨します）
          </div>
        </div>
        <div className="modal-footer">
          <button className="primary" onClick={onCancel}>
            やめる (キャンセル)
          </button>
          <button
            style={{
              background: 'rgba(239, 68, 68, 0.2)',
              borderColor: '#ef4444',
              color: '#fca5a5',
            }}
            onClick={onConfirm}
          >
            リスク承知で追加発注する
          </button>
        </div>
      </div>
    </div>
  );
};
