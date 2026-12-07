import React, { useEffect, useRef } from 'react';
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  SeriesMarker,
  Time,
  UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import { LocateFixed } from 'lucide-react';
import {
  ExecutionRecord,
  IndicatorVisibility,
  OHLCVBar,
  PendingOrder,
  Position,
  Timeframe,
} from '../types/trading';
import { IndicatorBundle } from '../utils/indicators';
import { calcUnrealizedPnl, formatYen } from '../utils/tradeEngine';

interface ChartPanelProps {
  bundle: IndicatorBundle;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  visibility: IndicatorVisibility;
  onToggleIndicator: (key: keyof IndicatorVisibility) => void;
  position: Position | null;
  pendingOrders: PendingOrder[];
  executions: ExecutionRecord[];
  latestBar: OHLCVBar | null;
  currentPrice: number;
  barRemainingSec: number;
  resetSignal: number;
  mobileVisible: boolean;
}

function formatUtcAsJstHm(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const ChartPanel: React.FC<ChartPanelProps> = ({
  bundle,
  timeframe,
  onChangeTimeframe,
  visibility,
  onToggleIndicator,
  position,
  pendingOrders,
  executions,
  latestBar,
  currentPrice,
  barRemainingSec,
  resetSignal,
  mobileVisible,
}) => {
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);
  const macdContainerRef = useRef<HTMLDivElement | null>(null);

  const mainChartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);

  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ma5Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ma25Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ma75Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ma200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapRef = useRef<ISeriesApi<'Line'> | null>(null);

  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const priceLinesRef = useRef<IPriceLine[]>([]);
  const syncingRef = useRef(false);
  const pendingScrollResetRef = useRef(false);

  const syncSubchartsToMain = () => {
    const mainRange = mainChartRef.current?.timeScale().getVisibleLogicalRange();
    if (!mainRange) return;
    syncingRef.current = true;
    rsiChartRef.current?.timeScale().setVisibleLogicalRange(mainRange);
    macdChartRef.current?.timeScale().setVisibleLogicalRange(mainRange);
    syncingRef.current = false;
  };

  // Initialize main chart once
  useEffect(() => {
    const el = mainContainerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b0e14' },
        textColor: '#93a3bc',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(37, 46, 64, 0.45)' },
        horzLines: { color: 'rgba(37, 46, 64, 0.45)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(148, 163, 184, 0.45)', style: LineStyle.Dashed },
        horzLine: { color: 'rgba(148, 163, 184, 0.45)', style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: '#252e40',
        scaleMargins: { top: 0.08, bottom: 0.2 },
      },
      timeScale: {
        borderColor: '#252e40',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 8,
        tickMarkFormatter: (time: Time) => formatUtcAsJstHm(Number(time)),
      },
      localization: {
        timeFormatter: (time: Time) => formatUtcAsJstHm(Number(time)),
        priceFormatter: (p: number) => `${Math.round(p).toLocaleString('ja-JP')}`,
      },
    });

    const candle = chart.addCandlestickSeries({
      upColor: '#ef5350',
      downColor: '#3b82f6',
      borderUpColor: '#ef5350',
      borderDownColor: '#3b82f6',
      wickUpColor: '#ef5350',
      wickDownColor: '#3b82f6',
      priceFormat: { type: 'price', precision: 0, minMove: 1 },
    });

    const vol = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const makeLine = (color: string, lineWidth: 1 | 2 = 1, lineStyle = LineStyle.Solid) =>
      chart.addLineSeries({
        color,
        lineWidth,
        lineStyle,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

    ma5Ref.current = makeLine('#f59e0b', 1);
    ma25Ref.current = makeLine('#ec4899', 1);
    ma75Ref.current = makeLine('#a855f7', 1);
    ma200Ref.current = makeLine('#94a3b8', 1);
    vwapRef.current = makeLine('#22d3ee', 2, LineStyle.Dashed);

    mainChartRef.current = chart;
    candleSeriesRef.current = candle;
    volSeriesRef.current = vol;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRef.current || !range) return;
      syncingRef.current = true;
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRef.current = false;
    });

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        chart.resize(el.clientWidth, el.clientHeight);
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      mainChartRef.current = null;
    };
  }, []);

  // Initialize / teardown RSI chart with fixed 0-100 visual range
  useEffect(() => {
    if (!visibility.rsi) {
      rsiChartRef.current?.remove();
      rsiChartRef.current = null;
      rsiSeriesRef.current = null;
      return;
    }
    const el = rsiContainerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b0e14' },
        textColor: '#93a3bc',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(37, 46, 64, 0.35)' },
        horzLines: { color: 'rgba(37, 46, 64, 0.35)' },
      },
      rightPriceScale: {
        borderColor: '#252e40',
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        visible: false,
        borderColor: '#252e40',
      },
    });

    const series = chart.addLineSeries({
      color: '#c084fc',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: true,
      autoscaleInfoProvider: () => ({
        priceRange: { minValue: 10, maxValue: 90 },
      }),
    });
    series.createPriceLine({
      price: 70,
      color: 'rgba(239, 83, 80, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
    });
    series.createPriceLine({
      price: 50,
      color: 'rgba(148, 163, 184, 0.25)',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: false,
    });
    series.createPriceLine({
      price: 30,
      color: 'rgba(59, 130, 246, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
    });

    rsiChartRef.current = chart;
    rsiSeriesRef.current = series;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRef.current || !range) return;
      syncingRef.current = true;
      mainChartRef.current?.timeScale().setVisibleLogicalRange(range);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRef.current = false;
    });

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        chart.resize(el.clientWidth, el.clientHeight);
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      rsiChartRef.current = null;
      rsiSeriesRef.current = null;
    };
  }, [visibility.rsi]);

  // Initialize / teardown MACD chart with zero baseline
  useEffect(() => {
    if (!visibility.macd) {
      macdChartRef.current?.remove();
      macdChartRef.current = null;
      macdLineRef.current = null;
      macdSignalRef.current = null;
      macdHistRef.current = null;
      return;
    }
    const el = macdContainerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b0e14' },
        textColor: '#93a3bc',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(37, 46, 64, 0.35)' },
        horzLines: { color: 'rgba(37, 46, 64, 0.35)' },
      },
      rightPriceScale: {
        borderColor: '#252e40',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        visible: false,
        borderColor: '#252e40',
      },
    });

    const hist = chart.addHistogramSeries({
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdLine = chart.addLineSeries({
      color: '#38bdf8',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    macdLine.createPriceLine({
      price: 0,
      color: 'rgba(148, 163, 184, 0.35)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
    });
    const sigLine = chart.addLineSeries({
      color: '#f97316',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    macdChartRef.current = chart;
    macdHistRef.current = hist;
    macdLineRef.current = macdLine;
    macdSignalRef.current = sigLine;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRef.current || !range) return;
      syncingRef.current = true;
      mainChartRef.current?.timeScale().setVisibleLogicalRange(range);
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRef.current = false;
    });

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        chart.resize(el.clientWidth, el.clientHeight);
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      macdChartRef.current = null;
    };
  }, [visibility.macd]);

  // Mark scroll reset requested on day reset or timeframe switch (applied AFTER setData)
  useEffect(() => {
    pendingScrollResetRef.current = true;
  }, [resetSignal, timeframe]);

  // Re-measure and re-sync charts when returning to chart tab on mobile
  useEffect(() => {
    if (!mobileVisible) return;
    const raf = window.requestAnimationFrame(() => {
      const mEl = mainContainerRef.current;
      if (mEl && mEl.clientWidth > 0 && mEl.clientHeight > 0) {
        mainChartRef.current?.resize(mEl.clientWidth, mEl.clientHeight);
      }
      const rEl = rsiContainerRef.current;
      if (rEl && rEl.clientWidth > 0 && rEl.clientHeight > 0) {
        rsiChartRef.current?.resize(rEl.clientWidth, rEl.clientHeight);
      }
      const mcEl = macdContainerRef.current;
      if (mcEl && mcEl.clientWidth > 0 && mcEl.clientHeight > 0) {
        macdChartRef.current?.resize(mcEl.clientWidth, mcEl.clientHeight);
      }
      syncSubchartsToMain();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [mobileVisible]);

  // Update series data
  useEffect(() => {
    const candle = candleSeriesRef.current;
    if (!candle) return;

    candle.setData(
      bundle.bars.map((b) => ({
        time: b.timestampSec as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    volSeriesRef.current?.setData(
      visibility.volume
        ? bundle.volume.map((v) => ({
            time: v.time as UTCTimestamp,
            value: v.value,
            color: v.color,
          }))
        : []
    );

    ma5Ref.current?.setData(
      visibility.ma5 ? bundle.ma5.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []
    );
    ma25Ref.current?.setData(
      visibility.ma25 ? bundle.ma25.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []
    );
    ma75Ref.current?.setData(
      visibility.ma75 ? bundle.ma75.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []
    );
    ma200Ref.current?.setData(
      visibility.ma200 ? bundle.ma200.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []
    );
    vwapRef.current?.setData(
      visibility.vwap ? bundle.vwap.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []
    );

    if (visibility.rsi && rsiSeriesRef.current) {
      rsiSeriesRef.current.setData(
        bundle.rsi.map((p) =>
          'value' in p
            ? { time: p.time as UTCTimestamp, value: p.value }
            : { time: p.time as UTCTimestamp }
        )
      );
    }

    if (visibility.macd && macdLineRef.current && macdSignalRef.current && macdHistRef.current) {
      macdHistRef.current.setData(
        bundle.macdHist.map((p) =>
          'value' in p
            ? { time: p.time as UTCTimestamp, value: p.value, color: p.color }
            : { time: p.time as UTCTimestamp }
        )
      );
      macdLineRef.current.setData(
        bundle.macdLine.map((p) =>
          'value' in p
            ? { time: p.time as UTCTimestamp, value: p.value }
            : { time: p.time as UTCTimestamp }
        )
      );
      macdSignalRef.current.setData(
        bundle.macdSignal.map((p) =>
          'value' in p
            ? { time: p.time as UTCTimestamp, value: p.value }
            : { time: p.time as UTCTimestamp }
        )
      );
    }

    if (pendingScrollResetRef.current) {
      pendingScrollResetRef.current = false;
      mainChartRef.current?.timeScale().applyOptions({ barSpacing: 8 });
      mainChartRef.current?.timeScale().scrollToRealTime();
    }

    syncSubchartsToMain();
  }, [bundle, visibility]);

  // Update horizontal price lines (avg entry with live PnL, limit, stop)
  useEffect(() => {
    const candle = candleSeriesRef.current;
    if (!candle) return;

    for (const pl of priceLinesRef.current) {
      candle.removePriceLine(pl);
    }
    priceLinesRef.current = [];

    if (position && position.quantity > 0) {
      const uPnl = calcUnrealizedPnl(position, currentPrice);
      const pl = candle.createPriceLine({
        price: position.avgPrice,
        color: position.side === 'LONG' ? '#ef4444' : '#3b82f6',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `${position.side === 'LONG' ? '買建' : '売建'} ${position.quantity} @${Math.round(position.avgPrice)} (${formatYen(uPnl, true)})`,
      });
      priceLinesRef.current.push(pl);
    }

    for (const o of pendingOrders) {
      const isStop = o.orderType === 'STOP';
      const pl = candle.createPriceLine({
        price: o.price,
        color: isStop ? '#f59e0b' : o.side === 'BUY' ? '#f87171' : '#60a5fa',
        lineWidth: 1,
        lineStyle: isStop ? LineStyle.Dotted : LineStyle.Dashed,
        axisLabelVisible: true,
        title: `${isStop ? '逆指値' : '指値'}${o.side === 'BUY' ? '買' : '売'} ${o.quantity}`,
      });
      priceLinesRef.current.push(pl);
    }
  }, [position, pendingOrders, currentPrice]);

  // Update execution markers (aggregated per bar + side to prevent overlapping text)
  const barsCount = bundle.bars.length;
  useEffect(() => {
    const candle = candleSeriesRef.current;
    if (!candle) return;

    if (!visibility.markers || barsCount === 0 || executions.length === 0) {
      candle.setMarkers([]);
      return;
    }

    const barTimes = bundle.bars.map((b) => b.timestampSec);
    const grouped = new Map<
      string,
      { time: number; side: 'BUY' | 'SELL'; qty: number; count: number; pnlSum: number; hasClose: boolean }
    >();

    for (const ex of executions) {
      let matchedTs = barTimes[0];
      for (let i = barTimes.length - 1; i >= 0; i--) {
        if (barTimes[i] <= ex.timestampSec) {
          matchedTs = barTimes[i];
          break;
        }
      }
      const key = `${matchedTs}_${ex.side}`;
      const cur = grouped.get(key) ?? {
        time: matchedTs,
        side: ex.side,
        qty: 0,
        count: 0,
        pnlSum: 0,
        hasClose: false,
      };
      cur.qty += ex.quantity;
      cur.count += 1;
      if (ex.realizedPnl !== null) {
        cur.pnlSum += ex.realizedPnl;
        cur.hasClose = true;
      }
      grouped.set(key, cur);
    }

    const markers: SeriesMarker<Time>[] = Array.from(grouped.values()).map((g) => {
      const isBuy = g.side === 'BUY';
      const countTag = g.count > 1 ? `x${g.count}` : '';
      const pnlTag = g.hasClose ? ` (${g.pnlSum >= 0 ? '+' : ''}${g.pnlSum.toLocaleString()})` : '';
      return {
        time: g.time as UTCTimestamp,
        position: isBuy ? 'belowBar' : 'aboveBar',
        color: g.hasClose
          ? g.pnlSum >= 0
            ? '#22c55e'
            : '#f97316'
          : isBuy
          ? '#ef4444'
          : '#3b82f6',
        shape: isBuy ? 'arrowUp' : 'arrowDown',
        text: `${isBuy ? '買' : '売'}${g.qty}${countTag}${pnlTag}`,
      };
    });

    markers.sort((a, b) => Number(a.time) - Number(b.time));
    candle.setMarkers(markers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [executions, barsCount, timeframe, visibility.markers]);

  const lastVwap = bundle.vwap.length > 0 ? bundle.vwap[bundle.vwap.length - 1].value : null;

  return (
    <div className="chart-section">
      <div className="chart-toolbar">
        <div className="header-group">
          <div className="btn-group">
            {(['1m', '3m', '5m'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                className={timeframe === tf ? 'active' : ''}
                onClick={() => onChangeTimeframe(tf)}
              >
                {tf === '1m' ? '1分' : tf === '3m' ? '3分' : '5分'}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              mainChartRef.current?.timeScale().scrollToRealTime();
              syncSubchartsToMain();
            }}
            title="最新足へスクロール復帰"
          >
            <LocateFixed size={12} />
            最新
          </button>

          <div className="indicator-toggles">
            {(
              [
                ['ma5', '5MA', '#f59e0b'],
                ['ma25', '25MA', '#ec4899'],
                ['ma75', '75MA', '#a855f7'],
                ['ma200', '200MA', '#94a3b8'],
                ['vwap', 'VWAP', '#22d3ee'],
                ['volume', '出来高', '#93a3bc'],
                ['rsi', 'RSI', '#c084fc'],
                ['macd', 'MACD', '#38bdf8'],
                ['markers', '約定', '#22c55e'],
              ] as Array<[keyof IndicatorVisibility, string, string]>
            ).map(([key, label, color]) => (
              <button
                key={key}
                className={`ind-chip ${visibility[key] ? 'on' : ''}`}
                style={visibility[key] ? { borderColor: color, color } : undefined}
                onClick={() => onToggleIndicator(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {latestBar && (
          <div className="ohlc-readout tabular">
            <span>O:{latestBar.open.toLocaleString()}</span>
            <span className="txt-up">H:{latestBar.high.toLocaleString()}</span>
            <span className="txt-down">L:{latestBar.low.toLocaleString()}</span>
            <span>C:{latestBar.close.toLocaleString()}</span>
            <span>V:{latestBar.volume.toLocaleString()}</span>
            {lastVwap !== null && (
              <span style={{ color: '#22d3ee' }}>VWAP:{lastVwap.toFixed(1)}</span>
            )}
            <span style={{ color: '#94a3b8' }}>残{barRemainingSec}s</span>
          </div>
        )}
      </div>

      <div className="charts-stack">
        <div className="chart-pane main" ref={mainContainerRef} />

        {visibility.rsi && (
          <div className="chart-pane sub" ref={rsiContainerRef}>
            <div className="pane-label tabular">
              RSI(14) {bundle.lastRsi !== null ? `: ${bundle.lastRsi.toFixed(1)}` : ''}
            </div>
          </div>
        )}

        {visibility.macd && (
          <div className="chart-pane sub" ref={macdContainerRef}>
            <div className="pane-label tabular">
              MACD(12,26,9)
              {bundle.lastMacd !== null ? ` M:${bundle.lastMacd.toFixed(1)}` : ''}
              {bundle.lastMacdSignal !== null ? ` S:${bundle.lastMacdSignal.toFixed(1)}` : ''}
              {bundle.lastMacdHist !== null ? ` H:${bundle.lastMacdHist.toFixed(1)}` : ''}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
