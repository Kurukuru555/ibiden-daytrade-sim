import React from 'react';
import {
  BarChart3,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Shuffle,
  SkipForward,
  Upload,
} from 'lucide-react';
import { DayDataset, DisciplineSettings, PlaybackSpeed } from '../types/trading';
import { formatYen } from '../utils/tradeEngine';

interface HeaderBarProps {
  days: DayDataset[];
  selectedDayIdx: number;
  blindMode: boolean;
  onSelectDay: (idx: number) => void;
  onStartRandomBlind: () => void;
  onToggleBlindMode: () => void;
  isPlaying: boolean;
  isEnded: boolean;
  speed: PlaybackSpeed;
  onTogglePlay: () => void;
  onStepBar: () => void;
  onChangeSpeed: (s: PlaybackSpeed) => void;
  onResetDay: () => void;
  sessionPhaseLabel: string;
  sessionPhaseTone: 'live' | 'warn' | 'ended' | 'idle';
  discipline: DisciplineSettings;
  onToggleDiscipline: () => void;
  onOpenImport: () => void;
  onOpenSummary: () => void;
  dataSourceLabel: string;
  isMallOpen: boolean;
  onToggleMall: () => void;
  mallWalletBalance: number;
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 5, 10, 30];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  days,
  selectedDayIdx,
  blindMode,
  onSelectDay,
  onStartRandomBlind,
  onToggleBlindMode,
  isPlaying,
  isEnded,
  speed,
  onTogglePlay,
  onStepBar,
  onChangeSpeed,
  onResetDay,
  sessionPhaseLabel,
  sessionPhaseTone,
  discipline,
  onToggleDiscipline,
  onOpenImport,
  onOpenSummary,
  dataSourceLabel,
  isMallOpen,
  onToggleMall,
  mallWalletBalance,
}) => {
  return (
    <header className="header-bar">
      <div className="header-group">
        <div className="symbol-badge">
          <span className="symbol-code tabular">4062</span>
          <span className="symbol-name">イビデン</span>
        </div>

        <span className={`session-pill ${sessionPhaseTone}`}>{sessionPhaseLabel}</span>

        {blindMode && !isEnded ? (
          <span className="session-pill" title="ランダム練習中（日付は終了時に公開）">
            日付非公開 (練習中)
          </span>
        ) : (
          <select
            value={selectedDayIdx}
            onChange={(e) => onSelectDay(Number(e.target.value))}
            title="シミュレーション対象日"
          >
            {days.map((d, idx) => (
              <option key={d.date} value={idx}>
                {d.date} ({d.bars[0]?.time.slice(0, 5)}〜)
              </option>
            ))}
          </select>
        )}

        <button
          className={blindMode ? 'active' : ''}
          onClick={onStartRandomBlind}
          title="日付を隠してランダムな営業日で練習を開始"
        >
          <Shuffle size={13} />
          ランダム練習
        </button>

        {blindMode && (
          <button onClick={onToggleBlindMode} title="日付を表示する">
            日付公開
          </button>
        )}
      </div>

      <div className="header-group">
        <button
          className="primary"
          onClick={onTogglePlay}
          disabled={isEnded}
          title="再生 / 一時停止 (Space)"
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} />}
          {isPlaying ? '一時停止' : '再生'}
        </button>

        <button onClick={onStepBar} disabled={isEnded} title="1分足ステップ送り">
          <SkipForward size={13} />
          1分送り
        </button>

        <div className="btn-group">
          {SPEEDS.map((s) => (
            <button
              key={s}
              className={speed === s ? 'active' : ''}
              onClick={() => onChangeSpeed(s)}
            >
              {s}x
            </button>
          ))}
        </div>

        <button onClick={onResetDay} title="当日の最初からやり直す">
          <RotateCcw size={13} />
        </button>
      </div>

      <div className="header-group">
        <button
          className={discipline.enabled ? 'active' : ''}
          onClick={onToggleDiscipline}
          title="規律ガード（日次最大損失ロック・逆行ナンピン警告）ON/OFF"
        >
          {discipline.enabled ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
          規律ガード {discipline.enabled ? 'ON' : 'OFF'}
        </button>

        <button onClick={onOpenImport} title={`現在のデータ: ${dataSourceLabel}`}>
          <Upload size={13} />
          CSV/GAS読込
        </button>

        <button onClick={onOpenSummary}>
          <BarChart3 size={13} />
          戦績
        </button>

        <button
          className={isMallOpen ? 'primary' : 'mall-header-btn'}
          onClick={onToggleMall}
          title="たまった利益でタカラトミーモールの商品をデモ購入"
        >
          <ShoppingBag size={13} />
          タカラトミーモール
          <span className="mall-header-bal tabular">{formatYen(mallWalletBalance)}</span>
        </button>
      </div>
    </header>
  );
};
