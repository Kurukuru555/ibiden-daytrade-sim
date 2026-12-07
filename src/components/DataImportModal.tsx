import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Globe, RotateCcw, Upload, X } from 'lucide-react';

interface DataImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportCsvText: (csvText: string, sourceLabel: string) => void;
  onImportGasUrl: (url: string) => Promise<void>;
  onResetToSample: () => Promise<void>;
  currentSource: string;
}

const GAS_URL_STORAGE_KEY = 'ibiden_sim_gas_url';

export const DataImportModal: React.FC<DataImportModalProps> = ({
  isOpen,
  onClose,
  onImportCsvText,
  onImportGasUrl,
  onResetToSample,
  currentSource,
}) => {
  const [dragging, setDragging] = useState(false);
  const [gasUrl, setGasUrl] = useState(() => {
    try {
      return window.localStorage.getItem(GAS_URL_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      onImportCsvText(text, `CSV: ${file.name}`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'CSVの読み込みに失敗しました。');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleFetchGas = async () => {
    if (!gasUrl.trim()) {
      setError('GASエンドポイントURLを入力してください。');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      try {
        window.localStorage.setItem(GAS_URL_STORAGE_KEY, gasUrl.trim());
      } catch {
        // ignore storage errors
      }
      await onImportGasUrl(gasUrl.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'GASデータの取得に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileSpreadsheet size={16} /> 1分足データの読み込み (CSV / GAS JSON)
          </span>
          <button onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ fontSize: 11, color: '#93a3bc' }}>
            現在のデータソース: <strong style={{ color: '#e6edf7' }}>{currentSource}</strong>
            <br />
            対応カラム: <code>datetime_jst,date,time,open,high,low,close,volume</code>
          </div>

          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={24} style={{ marginBottom: 6, color: '#38bdf8' }} />
            <div style={{ fontWeight: 700, fontSize: 13 }}>
              ここに ibiden_4062_1m.csv をドラッグ＆ドロップ
            </div>
            <div style={{ fontSize: 11, color: '#93a3bc', marginTop: 4 }}>
              またはクリックしてCSVファイルを選択（複数営業日データ対応）
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />
          </div>

          <div style={{ borderTop: '1px solid #252e40', paddingTop: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Globe size={14} /> GAS Webアプリ JSONエンドポイントから読込
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="https://script.google.com/macros/s/.../exec"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="primary" disabled={loading} onClick={handleFetchGas}>
                {loading ? '取得中...' : '取得して読込'}
              </button>
            </div>
            <div style={{ fontSize: 10, color: '#627189', marginTop: 4 }}>
              ※ オブジェクト配列、<code>{'{ data: [...] }'}</code>、またはヘッダー付き2次元配列JSONに対応しています。
            </div>
          </div>

          {error && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 4,
                background: 'rgba(239, 68, 68, 0.16)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: '#fca5a5',
              }}
            >
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            onClick={async () => {
              await onResetToSample();
              onClose();
            }}
          >
            <RotateCcw size={13} /> 同梱サンプルCSVに戻す
          </button>
          <button onClick={onClose}>閉じる</button>
        </div>
      </div>
    </div>
  );
};
