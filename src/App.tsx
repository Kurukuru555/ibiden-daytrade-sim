import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CandlestickChart, Clock, Layers, ListOrdered } from 'lucide-react';
import { BottomTabsPanel } from './components/BottomTabsPanel';
import { ChartPanel } from './components/ChartPanel';
import { DataImportModal } from './components/DataImportModal';
import { HeaderBar } from './components/HeaderBar';
import { NanpinConfirmModal } from './components/NanpinConfirmModal';
import { OrderBoardPanel } from './components/OrderBoardPanel';
import { SummaryModal } from './components/SummaryModal';
import {
  ClosedTrade,
  DayDataset,
  DisciplineSettings,
  ExecutionRecord,
  IndicatorVisibility,
  OHLCVBar,
  OrderType,
  PendingOrder,
  PlaybackSpeed,
  Position,
  Side,
  SimulatedTick,
  Timeframe,
} from './types/trading';
import {
  groupBarsByDay,
  isForceCloseMinute,
  parseCsvToBars,
  parseGasJsonToBars,
} from './utils/csvParser';
import { computeIndicators } from './utils/indicators';
import {
  TICKS_PER_BAR,
  generateSimulatedOrderBook,
  generateTicksForBar,
} from './utils/tickEngine';
import {
  applyFill,
  calcHoldingSeconds,
  calcUnrealizedPnl,
  checkTriggeredOrders,
  computeSessionStats,
  formatDuration,
  formatYen,
  isAdverseNanpin,
  isReducingOrder,
  nextId,
} from './utils/tradeEngine';

interface PendingNanpinRequest {
  side: Side;
  orderType: OrderType;
  quantity: number;
  price: number;
}

export default function App() {
  // Dataset state
  const [days, setDays] = useState<DayDataset[]>([]);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [dataSourceLabel, setDataSourceLabel] = useState('同梱サンプル (ibiden_4062_1m.csv)');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Replay state
  const [barIndex, setBarIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(5);
  const [blindMode, setBlindMode] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  // Chart UI state (on mobile start with RSI/MACD collapsed for larger candle area)
  const [timeframe, setTimeframe] = useState<Timeframe>('1m');
  const [mobileTab, setMobileTab] = useState<'chart' | 'order' | 'positions'>('chart');
  const [visibility, setVisibility] = useState<IndicatorVisibility>(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 820;
    return {
      ma5: true,
      ma25: true,
      ma75: true,
      ma200: false,
      vwap: true,
      volume: true,
      rsi: !isMobile,
      macd: !isMobile,
    };
  });

  // Trading state
  const [position, setPosition] = useState<Position | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([]);
  const [realizedPnl, setRealizedPnl] = useState(0);

  // Order input state
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [quantity, setQuantity] = useState(200);
  const [limitPrice, setLimitPrice] = useState(0);

  // Discipline guard state
  const [discipline, setDiscipline] = useState<DisciplineSettings>({
    enabled: true,
    maxDailyLoss: -30000,
    warnNanpin: true,
    eightMinRuleEnabled: true,
  });

  // Modals & toast
  const [importOpen, setImportOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [nanpinReq, setNanpinReq] = useState<PendingNanpinRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Refs for synchronous access inside replay timer
  const positionRef = useRef<Position | null>(position);
  const pendingOrdersRef = useRef<PendingOrder[]>(pendingOrders);
  const realizedPnlRef = useRef<number>(realizedPnl);
  const disciplineRef = useRef<DisciplineSettings>(discipline);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);
  useEffect(() => {
    pendingOrdersRef.current = pendingOrders;
  }, [pendingOrders]);
  useEffect(() => {
    realizedPnlRef.current = realizedPnl;
  }, [realizedPnl]);
  useEffect(() => {
    disciplineRef.current = discipline;
  }, [discipline]);

  // Reset trading & replay state for a selected day
  const initDaySession = useCallback((dayList: DayDataset[], idx: number, keepBlind = false) => {
    const safeIdx = Math.max(0, Math.min(dayList.length - 1, idx));
    const targetDay = dayList[safeIdx];
    setSelectedDayIdx(safeIdx);
    setBarIndex(0);
    setStepIndex(0);
    setIsPlaying(false);
    setIsEnded(false);
    setPosition(null);
    setPendingOrders([]);
    setExecutions([]);
    setClosedTrades([]);
    setRealizedPnl(0);
    setSummaryOpen(false);
    setNanpinReq(null);
    if (!keepBlind) setBlindMode(false);
    if (targetDay && targetDay.bars.length > 0) {
      setLimitPrice(targetDay.bars[0].open);
    }
    setResetSignal((s) => s + 1);
  }, []);

  const loadSampleCsv = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('./data/ibiden_4062_1m.csv');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const bars = parseCsvToBars(text);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) throw new Error('有効な営業日データが見つかりませんでした。');
      setDays(grouped);
      setDataSourceLabel('同梱サンプル (ibiden_4062_1m.csv)');
      initDaySession(grouped, 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'サンプルCSVの読込に失敗しました。');
    }
  }, [initDaySession]);

  useEffect(() => {
    void loadSampleCsv();
  }, [loadSampleCsv]);

  const handleImportCsvText = useCallback(
    (csvText: string, sourceLabel: string) => {
      const bars = parseCsvToBars(csvText);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) {
        throw new Error('有効な1分足データが見つかりませんでした。');
      }
      setDays(grouped);
      setDataSourceLabel(sourceLabel);
      initDaySession(grouped, 0);
      showToast(`${grouped.length}営業日・${bars.length.toLocaleString()}本の1分足を読込ました`);
    },
    [initDaySession, showToast]
  );

  const handleImportGasUrl = useCallback(
    async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`GAS取得エラー: HTTP ${res.status}`);
      const json = await res.json();
      const bars = parseGasJsonToBars(json);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) throw new Error('GASレスポンスに有効なデータがありません。');
      setDays(grouped);
      setDataSourceLabel('GAS JSON エンドポイント');
      initDaySession(grouped, 0);
      showToast(`GASから${grouped.length}営業日・${bars.length.toLocaleString()}本を読込ました`);
    },
    [initDaySession, showToast]
  );

  // Current day & warmup bars (previous days' 1m bars for MA warmup)
  const currentDay = days[selectedDayIdx] ?? null;

  const warmupBars1m = useMemo(() => {
    if (selectedDayIdx <= 0 || days.length === 0) return [];
    const prev: OHLCVBar[] = [];
    for (let i = Math.max(0, selectedDayIdx - 2); i < selectedDayIdx; i++) {
      prev.push(...days[i].bars);
    }
    return prev.slice(-400);
  }, [days, selectedDayIdx]);

  // Precompute ticks for current bar
  const currentBarTicks = useMemo<SimulatedTick[]>(() => {
    if (!currentDay || !currentDay.bars[barIndex]) return [];
    return generateTicksForBar(currentDay.bars[barIndex], barIndex, TICKS_PER_BAR);
  }, [currentDay, barIndex]);

  const currentTick: SimulatedTick | null =
    currentBarTicks[Math.min(stepIndex, Math.max(0, currentBarTicks.length - 1))] ?? null;

  const currentPrice = currentTick?.price ?? currentDay?.openPrice ?? 0;
  const displayTime = currentTick?.displayTime ?? currentDay?.bars[0]?.time ?? '09:00:00';
  const currentTimestampSec = currentTick?.timestampSec ?? currentDay?.bars[0]?.timestampSec ?? 0;
  const currentMinuteOfDay = currentTick?.minuteOfDay ?? currentDay?.bars[0]?.minuteOfDay ?? 540;

  // Build visible 1m bars up to current forming bar
  const visibleBars1m = useMemo<OHLCVBar[]>(() => {
    if (!currentDay || currentDay.bars.length === 0) return [];
    const completed = currentDay.bars.slice(0, barIndex);
    if (currentTick) {
      return [...completed, currentTick.formingBar];
    }
    return completed;
  }, [currentDay, barIndex, currentTick]);

  // Compute indicators bundle
  const indicatorBundle = useMemo(
    () => computeIndicators(warmupBars1m, visibleBars1m, timeframe),
    [warmupBars1m, visibleBars1m, timeframe]
  );

  // Simulated order book (DOM)
  const orderBook = useMemo(() => {
    if (currentPrice <= 0) return [];
    const barVol = currentDay?.bars[barIndex]?.volume ?? 10000;
    return generateSimulatedOrderBook(
      currentPrice,
      barVol,
      currentTimestampSec + stepIndex * 31
    );
  }, [currentPrice, currentDay, barIndex, currentTimestampSec, stepIndex]);

  // Derived PnL, holding time, discipline lock
  const unrealizedPnl = useMemo(
    () => calcUnrealizedPnl(position, currentPrice),
    [position, currentPrice]
  );
  const holdingSeconds = useMemo(
    () => calcHoldingSeconds(position, currentTimestampSec, currentMinuteOfDay),
    [position, currentTimestampSec, currentMinuteOfDay]
  );
  const totalDayPnl = realizedPnl + unrealizedPnl;
  const isDailyLossLocked =
    discipline.enabled && (totalDayPnl <= discipline.maxDailyLoss || realizedPnl <= discipline.maxDailyLoss);

  const sessionStats = useMemo(() => computeSessionStats(closedTrades), [closedTrades]);

  // Process a single simulated tick for order fills & force-close
  const processTickExecutions = useCallback(
    (tick: SimulatedTick, isLastBarOfDay: boolean) => {
      // 1. Check pending LIMIT / STOP orders
      const orders = pendingOrdersRef.current;
      if (orders.length > 0) {
        const { triggered, remaining } = checkTriggeredOrders(orders, tick.price);
        if (triggered.length > 0) {
          let pos = positionRef.current;
          let rPnl = realizedPnlRef.current;
          const newExecs: ExecutionRecord[] = [];
          const newClosed: ClosedTrade[] = [];

          for (const { order, fillPrice } of triggered) {
            const reducing = isReducingOrder(pos, order.side, order.quantity);
            const curUnrealized = calcUnrealizedPnl(pos, fillPrice);
            const locked =
              disciplineRef.current.enabled &&
              (rPnl + curUnrealized <= disciplineRef.current.maxDailyLoss ||
                rPnl <= disciplineRef.current.maxDailyLoss);

            if (locked && !reducing) {
              showToast('日次損失上限ロック中のため新規指値/逆指値を失効しました');
              continue;
            }

            const res = applyFill({
              position: pos,
              side: order.side,
              quantity: order.quantity,
              price: fillPrice,
              orderType: order.orderType,
              displayTime: tick.displayTime,
              timestampSec: tick.timestampSec,
              minuteOfDay: tick.minuteOfDay,
            });
            pos = res.nextPosition;
            rPnl += res.realizedDelta;
            newExecs.push(...res.executions);
            newClosed.push(...res.closedTrades);
          }

          positionRef.current = pos;
          realizedPnlRef.current = rPnl;
          pendingOrdersRef.current = remaining;

          setPosition(pos);
          setPendingOrders(remaining);
          setRealizedPnl(rPnl);
          if (newExecs.length > 0) {
            setExecutions((prev) => [...prev, ...newExecs]);
            const lastEx = newExecs[newExecs.length - 1];
            showToast(
              `${lastEx.orderType === 'STOP' ? '逆指値' : '指値'}約定: ${lastEx.side === 'BUY' ? '買' : '売'} ${lastEx.quantity}株 @${lastEx.price.toLocaleString()}円`
            );
          }
          if (newClosed.length > 0) {
            setClosedTrades((prev) => [...prev, ...newClosed]);
          }
        }
      }

      // 2. Force close at 15:25+ or final tick of the last bar
      const shouldForceClose =
        isForceCloseMinute(tick.minuteOfDay) ||
        (isLastBarOfDay && tick.stepIndex === tick.totalSteps - 1);

      if (shouldForceClose) {
        const pos = positionRef.current;
        if (pos && pos.quantity > 0) {
          const closeSide: Side = pos.side === 'LONG' ? 'SELL' : 'BUY';
          const res = applyFill({
            position: pos,
            side: closeSide,
            quantity: pos.quantity,
            price: tick.price,
            orderType: 'FORCE_CLOSE',
            displayTime: tick.displayTime,
            timestampSec: tick.timestampSec,
            minuteOfDay: tick.minuteOfDay,
            note: '大引け強制決済',
          });
          positionRef.current = res.nextPosition;
          realizedPnlRef.current += res.realizedDelta;
          setPosition(res.nextPosition);
          setRealizedPnl(realizedPnlRef.current);
          setExecutions((prev) => [...prev, ...res.executions]);
          setClosedTrades((prev) => [...prev, ...res.closedTrades]);
          showToast(`15:25/大引け 強制決済実行 @${tick.price.toLocaleString()}円`);
        }

        if (pendingOrdersRef.current.length > 0) {
          pendingOrdersRef.current = [];
          setPendingOrders([]);
        }
      }
    },
    [showToast]
  );

  // Advance by 1 simulated tick
  const advanceTick = useCallback(() => {
    if (!currentDay || isEnded) return;
    const totalBars = currentDay.bars.length;
    if (totalBars === 0) return;

    const nextStep = stepIndex + 1;
    if (nextStep < TICKS_PER_BAR) {
      const tick = currentBarTicks[nextStep];
      setStepIndex(nextStep);
      if (tick) {
        const isLastBar = barIndex >= totalBars - 1;
        processTickExecutions(tick, isLastBar);
        if (isLastBar && nextStep === TICKS_PER_BAR - 1) {
          setIsPlaying(false);
          setIsEnded(true);
          setSummaryOpen(true);
        }
      }
      return;
    }

    // Move to next 1-minute bar
    const nextBarIdx = barIndex + 1;
    if (nextBarIdx >= totalBars) {
      setIsPlaying(false);
      setIsEnded(true);
      setSummaryOpen(true);
      return;
    }

    const prevBar = currentDay.bars[barIndex];
    const nextBar = currentDay.bars[nextBarIdx];

    // Notify on lunch break skip or closing auction gap
    if (prevBar.minuteOfDay <= 11 * 60 + 30 && nextBar.minuteOfDay >= 12 * 60 + 30) {
      showToast('昼休みギャップ (11:30→12:30) をスキップして後場開始');
    } else if (prevBar.minuteOfDay <= 15 * 60 + 24 && nextBar.minuteOfDay >= 15 * 60 + 25) {
      showToast('大引け足に到達しました（未決済建玉は強制決済）');
    }

    const nextTicks = generateTicksForBar(nextBar, nextBarIdx, TICKS_PER_BAR);
    setBarIndex(nextBarIdx);
    setStepIndex(0);
    if (nextTicks[0]) {
      const isLastBar = nextBarIdx >= totalBars - 1;
      processTickExecutions(nextTicks[0], isLastBar);
      if (isForceCloseMinute(nextBar.minuteOfDay) && isLastBar) {
        // Fast-forward final bar close
        setStepIndex(TICKS_PER_BAR - 1);
        setIsPlaying(false);
        setIsEnded(true);
        setSummaryOpen(true);
      }
    }
  }, [barIndex, currentBarTicks, currentDay, isEnded, processTickExecutions, showToast, stepIndex]);

  // Step forward by 1 full 1-minute bar
  const handleStepBar = useCallback(() => {
    if (!currentDay || isEnded) return;
    const totalBars = currentDay.bars.length;
    const isLastBar = barIndex >= totalBars - 1;

    // Evaluate remaining ticks in current bar so limit/stop orders don't get skipped
    for (let s = stepIndex + 1; s < currentBarTicks.length; s++) {
      processTickExecutions(currentBarTicks[s], isLastBar);
    }

    const nextBarIdx = barIndex + 1;
    if (nextBarIdx >= totalBars) {
      setStepIndex(TICKS_PER_BAR - 1);
      setIsPlaying(false);
      setIsEnded(true);
      setSummaryOpen(true);
      return;
    }

    const prevBar = currentDay.bars[barIndex];
    const nextBar = currentDay.bars[nextBarIdx];
    if (prevBar.minuteOfDay <= 11 * 60 + 30 && nextBar.minuteOfDay >= 12 * 60 + 30) {
      showToast('昼休みギャップ (11:30→12:30) をスキップして後場開始');
    }

    const nextTicks = generateTicksForBar(nextBar, nextBarIdx, TICKS_PER_BAR);
    setBarIndex(nextBarIdx);
    setStepIndex(0);
    if (nextTicks[0]) {
      const nextIsLast = nextBarIdx >= totalBars - 1;
      processTickExecutions(nextTicks[0], nextIsLast);
      if (isForceCloseMinute(nextBar.minuteOfDay) && nextIsLast) {
        setStepIndex(TICKS_PER_BAR - 1);
        setIsPlaying(false);
        setIsEnded(true);
        setSummaryOpen(true);
      }
    }
  }, [barIndex, currentBarTicks, currentDay, isEnded, processTickExecutions, showToast, stepIndex]);

  // Replay timer effect
  useEffect(() => {
    if (!isPlaying || isEnded || !currentDay) return;
    const intervalMs = Math.max(55, Math.round(60000 / TICKS_PER_BAR / speed));
    const timer = window.setInterval(() => {
      advanceTick();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, isEnded, currentDay, speed, advanceTick]);

  // Keyboard shortcut: Space to toggle Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (importOpen || summaryOpen || nanpinReq) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!isEnded) setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importOpen, summaryOpen, nanpinReq, isEnded]);

  // Execute an order (after passing or confirming discipline checks)
  const commitOrder = useCallback(
    (side: Side, type: OrderType, qty: number, price: number) => {
      if (qty <= 0 || qty % 100 !== 0) {
        showToast('株数は100株単位で指定してください');
        return;
      }

      if (type === 'MARKET') {
        const res = applyFill({
          position: positionRef.current,
          side,
          quantity: qty,
          price: currentPrice,
          orderType: 'MARKET',
          displayTime,
          timestampSec: currentTimestampSec,
          minuteOfDay: currentMinuteOfDay,
        });
        positionRef.current = res.nextPosition;
        realizedPnlRef.current += res.realizedDelta;
        setPosition(res.nextPosition);
        setRealizedPnl(realizedPnlRef.current);
        setExecutions((prev) => [...prev, ...res.executions]);
        if (res.closedTrades.length > 0) {
          setClosedTrades((prev) => [...prev, ...res.closedTrades]);
        }
        showToast(
          `成行約定: ${side === 'BUY' ? '買' : '売'} ${qty.toLocaleString()}株 @${currentPrice.toLocaleString()}円`
        );
      } else {
        if (price <= 0) {
          showToast('有効な価格を指定してください');
          return;
        }
        const newOrder: PendingOrder = {
          id: nextId('ord'),
          side,
          orderType: type,
          price: Math.round(price),
          quantity: qty,
          createdAtTime: displayTime,
          createdAtSec: currentTimestampSec,
        };
        pendingOrdersRef.current = [...pendingOrdersRef.current, newOrder];
        setPendingOrders(pendingOrdersRef.current);
        showToast(
          `${type === 'STOP' ? '逆指値' : '指値'}発注: ${side === 'BUY' ? '買' : '売'} ${qty.toLocaleString()}株 @${Math.round(price).toLocaleString()}円`
        );
      }
    },
    [currentMinuteOfDay, currentPrice, currentTimestampSec, displayTime, showToast]
  );

  // Order submission entry point with discipline guard checks
  const handleSubmitOrder = useCallback(
    (side: Side, overrideType?: OrderType) => {
      if (isEnded || currentPrice <= 0) return;

      const effectiveType = overrideType ?? orderType;
      const reducing = isReducingOrder(position, side, quantity);

      // 1. Daily max loss lock check (always allow closing/reducing)
      if (isDailyLossLocked && !reducing) {
        showToast(
          `規律ガード: 日次損失上限 (${discipline.maxDailyLoss.toLocaleString()}円) 到達のため新規発注はロックされています`
        );
        return;
      }

      // 2. Adverse nanpin warning check
      if (
        discipline.enabled &&
        discipline.warnNanpin &&
        isAdverseNanpin(position, side, currentPrice)
      ) {
        setNanpinReq({
          side,
          orderType: effectiveType,
          quantity,
          price: effectiveType === 'MARKET' ? currentPrice : limitPrice,
        });
        return;
      }

      commitOrder(side, effectiveType, quantity, limitPrice);
    },
    [
      commitOrder,
      currentPrice,
      discipline.enabled,
      discipline.maxDailyLoss,
      discipline.warnNanpin,
      isDailyLossLocked,
      isEnded,
      limitPrice,
      orderType,
      position,
      quantity,
      showToast,
    ]
  );

  const handleQuickClose = useCallback(
    (qty: number) => {
      if (!position || position.quantity <= 0 || isEnded) return;
      const closeSide: Side = position.side === 'LONG' ? 'SELL' : 'BUY';
      const closeQty = Math.min(position.quantity, qty);
      commitOrder(closeSide, 'MARKET', closeQty, currentPrice);
    },
    [commitOrder, currentPrice, isEnded, position]
  );

  const handleCancelOrder = useCallback(
    (id: string) => {
      pendingOrdersRef.current = pendingOrdersRef.current.filter((o) => o.id !== id);
      setPendingOrders(pendingOrdersRef.current);
      showToast('注文を取消しました');
    },
    [showToast]
  );

  const handleStartRandomBlind = useCallback(() => {
    if (days.length === 0) return;
    let nextIdx = Math.floor(Math.random() * days.length);
    if (days.length > 1 && nextIdx === selectedDayIdx) {
      nextIdx = (nextIdx + 1) % days.length;
    }
    setBlindMode(true);
    initDaySession(days, nextIdx, true);
    showToast('ランダム練習モード開始（日付を隠しています）');
  }, [days, initDaySession, selectedDayIdx, showToast]);

  // Global CSV drag & drop on window
  const handleGlobalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.csv')) {
      file.text().then((text) => {
        try {
          handleImportCsvText(text, `CSV: ${file.name}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'CSV読込エラー');
        }
      });
    }
  };

  // Market session phase pill
  const { phaseLabel, phaseTone } = useMemo(() => {
    if (isEnded) return { phaseLabel: '大引け終了', phaseTone: 'ended' as const };
    if (currentMinuteOfDay >= 15 * 60 + 20)
      return { phaseLabel: '引け間近 (15:25強制決済)', phaseTone: 'warn' as const };
    if (currentMinuteOfDay >= 12 * 60 + 30)
      return { phaseLabel: isPlaying ? '後場 再生中' : '後場 一時停止', phaseTone: isPlaying ? ('live' as const) : ('idle' as const) };
    return { phaseLabel: isPlaying ? '前場 再生中' : '前場 一時停止', phaseTone: isPlaying ? ('live' as const) : ('idle' as const) };
  }, [currentMinuteOfDay, isEnded, isPlaying]);

  const latestChartBar =
    indicatorBundle.bars.length > 0
      ? indicatorBundle.bars[indicatorBundle.bars.length - 1]
      : null;

  const refPrice = currentDay?.prevClose ?? currentDay?.openPrice ?? currentPrice;
  const priceDiff = currentPrice - refPrice;
  const hasPosition = Boolean(position && position.quantity > 0);
  const mobileTimerTone = !hasPosition
    ? ''
    : holdingSeconds >= 480
    ? 'timer-danger'
    : holdingSeconds >= 360
    ? 'timer-caution'
    : '';

  if (loadError) {
    return (
      <div style={{ padding: 32, color: '#fca5a5' }}>
        <h2>データ読み込みエラー</h2>
        <p style={{ marginTop: 8 }}>{loadError}</p>
        <button style={{ marginTop: 12 }} onClick={() => setImportOpen(true)}>
          CSVを手動で読み込む
        </button>
      </div>
    );
  }

  return (
    <div
      className="app-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleGlobalDrop}
    >
      {toast && <div className="toast-banner">{toast}</div>}

      <HeaderBar
        days={days}
        selectedDayIdx={selectedDayIdx}
        blindMode={blindMode}
        onSelectDay={(idx) => initDaySession(days, idx, false)}
        onStartRandomBlind={handleStartRandomBlind}
        onToggleBlindMode={() => setBlindMode((b) => !b)}
        isPlaying={isPlaying}
        isEnded={isEnded}
        speed={speed}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStepBar={handleStepBar}
        onChangeSpeed={setSpeed}
        onResetDay={() => initDaySession(days, selectedDayIdx, blindMode)}
        sessionPhaseLabel={phaseLabel}
        sessionPhaseTone={phaseTone}
        discipline={discipline}
        onToggleDiscipline={() =>
          setDiscipline((d) => ({ ...d, enabled: !d.enabled }))
        }
        onOpenImport={() => setImportOpen(true)}
        onOpenSummary={() => setSummaryOpen(true)}
        dataSourceLabel={dataSourceLabel}
      />

      {/* Mobile Persistent Status Strip */}
      <div className={`mobile-only mobile-status-strip ${mobileTimerTone}`}>
        <div className="mobile-price-block tabular">
          <span className={`mobile-price-main ${priceDiff > 0 ? 'txt-up' : priceDiff < 0 ? 'txt-down' : ''}`}>
            {currentPrice > 0 ? currentPrice.toLocaleString('ja-JP') : '---'}
          </span>
          <span
            style={{ fontSize: 11, fontWeight: 600 }}
            className={priceDiff > 0 ? 'txt-up' : priceDiff < 0 ? 'txt-down' : 'txt-muted'}
          >
            {priceDiff > 0 ? '+' : ''}
            {priceDiff.toLocaleString('ja-JP')}
          </span>
          <span style={{ fontSize: 11, color: '#93a3bc' }}>{displayTime.slice(0, 5)}</span>
        </div>

        <div className="mobile-meta-block tabular">
          {hasPosition && (
            <span
              style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700 }}
              className={holdingSeconds >= 480 ? 'txt-loss' : holdingSeconds >= 360 ? 'txt-warn' : ''}
            >
              <Clock size={12} />
              {formatDuration(holdingSeconds)}
            </span>
          )}
          <span
            style={{ fontWeight: 700 }}
            className={totalDayPnl > 0 ? 'txt-profit' : totalDayPnl < 0 ? 'txt-loss' : ''}
          >
            {formatYen(totalDayPnl, true)}
          </span>
        </div>
      </div>

      <main className="workspace-grid">
        <div
          className={`left-column ${
            mobileTab === 'chart'
              ? 'mobile-show-chart'
              : mobileTab === 'positions'
              ? 'mobile-show-positions'
              : ''
          }`}
        >
          <ChartPanel
            bundle={indicatorBundle}
            timeframe={timeframe}
            onChangeTimeframe={setTimeframe}
            visibility={visibility}
            onToggleIndicator={(k) =>
              setVisibility((v) => ({ ...v, [k]: !v[k] }))
            }
            position={position}
            pendingOrders={pendingOrders}
            executions={executions}
            latestBar={latestChartBar}
            resetSignal={resetSignal}
          />

          {/* Mobile Quick Trade Dock directly beneath chart */}
          {mobileTab === 'chart' && (
            <div className="mobile-only mobile-quick-dock">
              <div className="mobile-quick-row">
                {[100, 200, 500].map((q) => (
                  <button
                    key={q}
                    className={quantity === q ? 'active' : ''}
                    onClick={() => setQuantity(q)}
                  >
                    {q}株
                  </button>
                ))}
                <button
                  className="close-all"
                  disabled={!hasPosition || isEnded}
                  onClick={() => position && handleQuickClose(position.quantity)}
                >
                  全決済
                </button>
              </div>
              <div className="mobile-quick-actions">
                <button
                  className="btn-buy"
                  disabled={isEnded}
                  onClick={() => handleSubmitOrder('BUY', 'MARKET')}
                >
                  <span>買建 / 買戻 ({quantity})</span>
                  <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
                    成行 @{currentPrice.toLocaleString()}
                  </span>
                </button>
                <button
                  className="btn-sell"
                  disabled={isEnded}
                  onClick={() => handleSubmitOrder('SELL', 'MARKET')}
                >
                  <span>売建 / 売埋 ({quantity})</span>
                  <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
                    成行 @{currentPrice.toLocaleString()}
                  </span>
                </button>
              </div>
            </div>
          )}

          <BottomTabsPanel
            position={position}
            currentPrice={currentPrice}
            holdingSeconds={holdingSeconds}
            unrealizedPnl={unrealizedPnl}
            realizedPnl={realizedPnl}
            pendingOrders={pendingOrders}
            executions={executions}
            onCancelOrder={handleCancelOrder}
            onQuickClosePosition={handleQuickClose}
            isEnded={isEnded}
          />
        </div>

        <OrderBoardPanel
          currentPrice={currentPrice}
          openPrice={currentDay?.openPrice ?? currentPrice}
          prevClose={currentDay?.prevClose}
          displayTime={displayTime}
          dateLabel={currentDay?.date ?? ''}
          blindMode={blindMode}
          orderBook={orderBook}
          position={position}
          holdingSeconds={holdingSeconds}
          unrealizedPnl={unrealizedPnl}
          realizedPnl={realizedPnl}
          orderType={orderType}
          onChangeOrderType={setOrderType}
          quantity={quantity}
          onChangeQuantity={setQuantity}
          limitPrice={limitPrice}
          onChangeLimitPrice={setLimitPrice}
          onSubmitOrder={handleSubmitOrder}
          onCloseAll={() => position && handleQuickClose(position.quantity)}
          discipline={discipline}
          onChangeMaxDailyLoss={(val) =>
            setDiscipline((d) => ({ ...d, maxDailyLoss: val }))
          }
          isDailyLossLocked={isDailyLossLocked}
          isEnded={isEnded}
          mobileActive={mobileTab === 'order'}
        />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-only mobile-bottom-nav">
        <button
          className={`mobile-nav-btn ${mobileTab === 'chart' ? 'active' : ''}`}
          onClick={() => setMobileTab('chart')}
        >
          <CandlestickChart size={18} />
          <span>チャート</span>
        </button>
        <button
          className={`mobile-nav-btn ${mobileTab === 'order' ? 'active' : ''}`}
          onClick={() => setMobileTab('order')}
        >
          <Layers size={18} />
          <span>板・詳細注文</span>
          {pendingOrders.length > 0 && (
            <span className="mobile-nav-badge">{pendingOrders.length}</span>
          )}
        </button>
        <button
          className={`mobile-nav-btn ${mobileTab === 'positions' ? 'active' : ''}`}
          onClick={() => setMobileTab('positions')}
        >
          <ListOrdered size={18} />
          <span>建玉・履歴</span>
          {hasPosition && <span className="mobile-nav-badge">1</span>}
        </button>
      </nav>

      <DataImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImportCsvText={handleImportCsvText}
        onImportGasUrl={handleImportGasUrl}
        onResetToSample={loadSampleCsv}
        currentSource={dataSourceLabel}
      />

      <SummaryModal
        isOpen={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        dateLabel={currentDay?.date ?? ''}
        isEnded={isEnded}
        stats={sessionStats}
        executions={executions}
        onReplaySameDay={() => initDaySession(days, selectedDayIdx, blindMode)}
        onNextRandomDay={handleStartRandomBlind}
      />

      <NanpinConfirmModal
        isOpen={Boolean(nanpinReq)}
        sideLabel={nanpinReq?.side === 'BUY' ? '信用買い建' : '信用売り建'}
        unrealizedPnl={unrealizedPnl}
        addQuantity={nanpinReq?.quantity ?? 0}
        price={nanpinReq?.price ?? currentPrice}
        onCancel={() => setNanpinReq(null)}
        onConfirm={() => {
          if (nanpinReq) {
            commitOrder(nanpinReq.side, nanpinReq.orderType, nanpinReq.quantity, nanpinReq.price);
          }
          setNanpinReq(null);
        }}
      />
    </div>
  );
}
