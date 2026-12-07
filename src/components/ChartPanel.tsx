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
import {
  ExecutionRecord,
  IndicatorVisibility,
  OHLCVBar,
  PendingOrder,
  Position,
  Timeframe,
} from '../types/trading';
import { IndicatorBundle } from '../utils/indicators';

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
  resetSignal: number;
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
  resetSignal,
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

  // Initialize / teardown RSI chart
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
        scaleMargins: { top: 0.1, bottom: 0.1 },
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
    });
    series.createPriceLine({
      price: 70,
      color: 'rgba(239, 83, 80, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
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

  // Initialize / teardown MACD chart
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

  // Reset visible range when switching day or resetting replay
  useEffect(() => {
    mainChartRef.current?.timeScale().fitContent();
  }, [resetSignal, timeframe]);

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
        bundle.rsi.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }

    if (visibility.macd && macdLineRef.current && macdSignalRef.current && macdHistRef.current) {
      macdHistRef.current.setData(
        bundle.macdHist.map((p) => ({ time: p.time as UTCTimestamp, value: p.value, color: p.color }))
      );
      macdLineRef.current.setData(
        bundle.macdLine.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
      macdSignalRef.current.setData(
        bundle.macdSignal.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }

    // Sync subchart ranges with main chart
    const mainRange = mainChartRef.current?.timeScale().getVisibleLogicalRange();
    if (mainRange) {
      syncingRef.current = true;
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(mainRange);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(mainRange);
      syncingRef.current = false;
    }
  }, [bundle, visibility]);

  // Update execution markers & horizontal price lines (avg entry, limit, stop)
  useEffect(() => {
    const candle = candleSeriesRef.current;
    if (!candle) return;

    // Clear old price lines
    for (const pl of priceLinesRef.current) {
      candle.removePriceLine(pl);
    }
    priceLinesRef.current = [];

    if (position && position.quantity > 0) {
      const pl = candle.createPriceLine({
        price: position.avgPrice,
        color: position.side === 'LONG' ? '#ef4444' : '#3b82f6',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `${position.side === 'LONG' ? '買建' : '売建'} ${position.quantity}株 @${Math.round(position.avgPrice)}`,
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

    // Build markers aligned to current timeframe bars
    if (bundle.bars.length === 0) {
      candle.setMarkers([]);
      return;
    }

    const barTimes = bundle.bars.map((b) => b.timestampSec);
    const markers: SeriesMarker<Time>[] = [];

    for (const ex of executions) {
      // Find latest bar with timestampSec <= ex.timestampSec
      let matchedTs = barTimes[0];
      for (let i = barTimes.length - 1; i >= 0; i--) {
        if (barTimes[i] <= ex.timestampSec) {
          matchedTs = barTimes[i];
          break;
        }
      }

      const isBuy = ex.side === 'BUY';
      const isClose = ex.action === 'CLOSE_LONG' || ex.action === 'CLOSE_SHORT';
      const pnlTag =
        ex.realizedPnl !== null
          ? ` (${ex.realizedPnl >= 0 ? '+' : ''}${ex.realizedPnl.toLocaleString()})`
          : '';

      markers.push({
        time: matchedTs as UTCTimestamp,
        position: isBuy ? 'belowBar' : 'aboveBar',
        color: isClose ? (ex.realizedPnl !== null && ex.realizedPnl >= 0 ? '#22c55e' : '#f97316') : isBuy ? '#ef4444' : '#3b82f6',
        shape: isBuy ? 'arrowUp' : 'arrowDown',
        text: `${isBuy ? '買' : '売'}${ex.quantity}${pnlTag}`,
      });
    }

    markers.sort((a, b) => Number(a.time) - Number(b.time));
    candle.setMarkers(markers);
  }, [position, pendingOrders, executions, bundle.bars]);

  const lastVwap = bundle.vwap.length > 0 ? bundle.vwap[bundle.vwap.length - 1].value : null;
  const lastRsi = bundle.rsi.length > 0 ? bundle.rsi[bundle.rsi.length - 1].value : null;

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
          </div>
        )}
      </div>

      <div className="charts-stack">
        <div className="chart-pane main" ref={mainContainerRef} />

        {visibility.rsi && (
          <div className="chart-pane sub" ref={rsiContainerRef}>
            <div className="pane-label tabular">
              RSI(14) {lastRsi !== null ? `: ${lastRsi.toFixed(1)}` : ''}
            </div>
          </div>
        )}

        {visibility.macd && (
          <div className="chart-pane sub" ref={macdContainerRef}>
            <div className="pane-label tabular">MACD(12, 26, 9)</div>
          </div>
        )}
      </div>
    </div>
  );
};
