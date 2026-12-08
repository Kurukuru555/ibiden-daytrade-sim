import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CandlestickChart, Clock, Layers, ListOrdered, ShoppingBag } from 'lucide-react';
import { BottomTabsPanel } from './components/BottomTabsPanel';
import { ChartPanel } from './components/ChartPanel';
import { DataImportModal } from './components/DataImportModal';
import { HeaderBar } from './components/HeaderBar';
import { NanpinConfirmModal } from './components/NanpinConfirmModal';
import { OrderBoardPanel } from './components/OrderBoardPanel';
import { SummaryModal } from './components/SummaryModal';
import { TakaraTomyMallPanel } from './components/TakaraTomyMallPanel';
import {
  DEFAULT_MALL_PRODUCTS,
  MALL_TROPHIES,
  MallProduct,
  OwnedMallItem,
} from './data/takaraTomyCatalog';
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
  parseCsvToBarsWithMeta,
  parseGasJsonToBarsWithMeta,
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
  isOppositeDirection,
  isReducingOrder,
  nextId,
} from './utils/tradeEngine';

interface PendingNanpinRequest {
  side: Side;
  orderType: OrderType;
  quantity: number;
  price: number;
  wasPlaying: boolean;
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 5, 10, 30];
const CAPITAL_STORAGE_KEY = 'ibiden_sim_initial_capital';
const MALL_STORAGE_KEY = 'ibiden_sim_takara_mall_v1';
const MARGIN_LEVERAGE = 3.3;

interface PersistedMallState {
  cumulativeProfit: number;
  demoBonus: number;
  ownedItems: OwnedMallItem[];
  customProducts: MallProduct[];
}

const LEGACY_PRODUCT_ID_MAP: Record<string, string> = {
  'tm-gtr': 'tm-01-gtr',
  'pk-pikachu': 'pk-01-starter-pack',
  'tm-prem-skyline': 'tm-07-prem-skyline',
  'tm-unl-rx7': 'tm-09-unl-rx7',
  'bx-01': 'bx-01-dransword',
  'tm-tlv-gtr': 'tm-13-tlv-r32',
  'tm-11-tlv-r32': 'tm-13-tlv-r32',
  'tm-12-slider50': 'tm-16-slider50',
  'tm-slider-50': 'tm-16-slider50',
  'bx-17': 'bx-07-dranbuster',
  'zoids-rmz-001': 'zd-01-rmz-bl',
  '4904810059714': 'pl-08-shinka-black',
  'pl-07-shinka-black': 'pl-08-shinka-black',
  '4904810067122': 'pl-07-rc-e5',
  'pk-moncolle-box': 'pk-04-dx-box',
  'zoids-az-01': 'zd-03-az-bl',
  'zd-04-az-bl': 'zd-03-az-bl',
  '4904810057468': 'pl-10-shinka-tri',
  'pl-08-shinka-tri': 'pl-10-shinka-tri',
  'tf-mp44s': 'tf-05-mp44s',
  'tf-mpg09': 'tf-06-mpg09',
};

function migrateOwnedItems(items: OwnedMallItem[]): OwnedMallItem[] {
  const catalogById = new Map(DEFAULT_MALL_PRODUCTS.map((p) => [p.id, p]));
  const merged = new Map<string, OwnedMallItem>();

  for (const rawItem of items) {
    const mappedId = LEGACY_PRODUCT_ID_MAP[rawItem.productId] ?? rawItem.productId;
    const latest = catalogById.get(mappedId);
    const normalized: OwnedMallItem = latest
      ? {
          ...rawItem,
          productId: latest.id,
          name: latest.name,
          category: latest.category,
          categoryLabel: latest.categoryLabel,
          imageUrl: latest.imageUrl,
          imageFilter: latest.imageFilter,
          productUrl: latest.productUrl,
          accentColor: latest.accentColor,
        }
      : { ...rawItem, productId: mappedId };

    const existing = merged.get(normalized.productId);
    if (existing) {
      merged.set(normalized.productId, {
        ...existing,
        quantity: existing.quantity + normalized.quantity,
      });
    } else {
      merged.set(normalized.productId, normalized);
    }
  }
  return Array.from(merged.values());
}

function loadPersistedMall(): PersistedMallState {
  try {
    const raw = window.localStorage.getItem(MALL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedMallState>;
      return {
        cumulativeProfit: Number.isFinite(parsed.cumulativeProfit) ? Number(parsed.cumulativeProfit) : 0,
        demoBonus: Number.isFinite(parsed.demoBonus) ? Number(parsed.demoBonus) : 0,
        ownedItems: Array.isArray(parsed.ownedItems) ? migrateOwnedItems(parsed.ownedItems) : [],
        customProducts: Array.isArray(parsed.customProducts) ? parsed.customProducts : [],
      };
    }
  } catch {
    // ignore
  }
  return { cumulativeProfit: 0, demoBonus: 0, ownedItems: [], customProducts: [] };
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
  const [blindMode, setBlindMode] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);

  // Chart UI state (on mobile start with RSI/MACD collapsed for larger candle area)
  const [timeframe, setTimeframe] = useState<Timeframe>('1m');
  const [mobileTab, setMobileTab] = useState<'chart' | 'order' | 'positions' | 'mall'>('chart');
  const [isMallOpen, setIsMallOpen] = useState(false);

  // Takara Tomy Mall reward wallet & collection (persisted)
  const [mallState, setMallState] = useState<PersistedMallState>(() => loadPersistedMall());

  useEffect(() => {
    try {
      window.localStorage.setItem(MALL_STORAGE_KEY, JSON.stringify(mallState));
    } catch {
      // ignore
    }
  }, [mallState]);

  const addEarnedProfitToMall = useCallback((delta: number) => {
    if (delta > 0) {
      setMallState((prev) => ({
        ...prev,
        cumulativeProfit: prev.cumulativeProfit + Math.round(delta),
      }));
    }
  }, []);

  const allMallProducts = useMemo(
    () => [...mallState.customProducts, ...DEFAULT_MALL_PRODUCTS],
    [mallState.customProducts]
  );

  const mallTotalSpent = useMemo(
    () => mallState.ownedItems.reduce((sum, it) => sum + it.price * it.quantity, 0),
    [mallState.ownedItems]
  );

  const mallWalletBalance = Math.max(
    0,
    mallState.cumulativeProfit + mallState.demoBonus - mallTotalSpent
  );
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
      markers: true,
    };
  });

  // Trading state
  const [position, setPosition] = useState<Position | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([]);
  const [realizedPnl, setRealizedPnl] = useState(0);
  const [intradayMaxDd, setIntradayMaxDd] = useState(0);
  const equityPeakRef = useRef(0);

  // Order input state
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [quantity, setQuantity] = useState(200);
  const [limitPrice, setLimitPrice] = useState(0);

  // Capital state (default 1,000,000 JPY, configurable & persisted)
  const [initialCapital, setInitialCapital] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(CAPITAL_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 100000) return Math.round(saved);
    } catch {
      // ignore
    }
    return 1000000;
  });

  const handleChangeInitialCapital = useCallback((val: number) => {
    const safe = Math.max(100000, Math.round(val));
    setInitialCapital(safe);
    try {
      window.localStorage.setItem(CAPITAL_STORAGE_KEY, String(safe));
    } catch {
      // ignore
    }
  }, []);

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
  const prevPriceRef = useRef<number>(0);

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
    positionRef.current = null;
    pendingOrdersRef.current = [];
    realizedPnlRef.current = 0;
    equityPeakRef.current = 0;
    setPosition(null);
    setPendingOrders([]);
    setExecutions([]);
    setClosedTrades([]);
    setRealizedPnl(0);
    setIntradayMaxDd(0);
    setSummaryOpen(false);
    setNanpinReq(null);
    if (!keepBlind) setBlindMode(false);
    if (targetDay && targetDay.bars.length > 0) {
      setLimitPrice(targetDay.bars[0].open);
      prevPriceRef.current = targetDay.bars[0].open;
    }
    setResetSignal((s) => s + 1);
  }, []);

  const loadSampleCsv = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('./data/ibiden_4062_1m.csv');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const { bars } = parseCsvToBarsWithMeta(text);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) throw new Error('有効な営業日データが見つかりませんでした。');
      setDays(grouped);
      setDataSourceLabel('同梱サンプル (ibiden_4062_1m.csv)');
      const randomIdx = Math.floor(Math.random() * grouped.length);
      setBlindMode(true);
      initDaySession(grouped, randomIdx, true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'サンプルCSVの読込に失敗しました。');
    }
  }, [initDaySession]);

  useEffect(() => {
    void loadSampleCsv();
  }, [loadSampleCsv]);

  const handleImportCsvText = useCallback(
    (csvText: string, sourceLabel: string) => {
      const { bars, skippedRows } = parseCsvToBarsWithMeta(csvText);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) {
        throw new Error('有効な1分足データが見つかりませんでした。');
      }
      setLoadError(null);
      setDays(grouped);
      setDataSourceLabel(sourceLabel);
      const randomIdx = Math.floor(Math.random() * grouped.length);
      setBlindMode(true);
      initDaySession(grouped, randomIdx, true);
      const skipNote = skippedRows > 0 ? `（異常行 ${skippedRows}件スキップ）` : '';
      showToast(`${grouped.length}営業日・${bars.length.toLocaleString()}本の1分足を読込ました${skipNote}`);
    },
    [initDaySession, showToast]
  );

  const handleImportGasUrl = useCallback(
    async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`GAS取得エラー: HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        throw new Error(
          'JSONではなくHTMLが返されました。GAS Webアプリの公開権限が「全員」になっているか確認してください。'
        );
      }
      const json = await res.json();
      const { bars, skippedRows } = parseGasJsonToBarsWithMeta(json);
      const grouped = groupBarsByDay(bars);
      if (grouped.length === 0) throw new Error('GASレスポンスに有効なデータがありません。');
      setLoadError(null);
      setDays(grouped);
      setDataSourceLabel('GAS JSON エンドポイント');
      const randomIdx = Math.floor(Math.random() * grouped.length);
      setBlindMode(true);
      initDaySession(grouped, randomIdx, true);
      const skipNote = skippedRows > 0 ? `（異常行 ${skippedRows}件スキップ）` : '';
      showToast(`GASから${grouped.length}営業日・${bars.length.toLocaleString()}本を読込ました${skipNote}`);
    },
    [initDaySession, showToast]
  );

  // Current day & warmup bars (scaled by timeframe so 200MA works on 3m/5m too)
  const currentDay = days[selectedDayIdx] ?? null;

  const warmupBars1m = useMemo(() => {
    if (selectedDayIdx <= 0 || days.length === 0) return [];
    const maxWarmup = timeframe === '5m' ? 1200 : timeframe === '3m' ? 800 : 400;
    const prev: OHLCVBar[] = [];
    for (let i = Math.max(0, selectedDayIdx - 5); i < selectedDayIdx; i++) {
      prev.push(...days[i].bars);
    }
    return prev.slice(-maxWarmup);
  }, [days, selectedDayIdx, timeframe]);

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

  // Remaining seconds in active timeframe candle
  const barRemainingSec = useMemo(() => {
    const stepMin = timeframe === '1m' ? 1 : timeframe === '3m' ? 3 : 5;
    const secInMin = Math.min(59, Math.floor((stepIndex / TICKS_PER_BAR) * 60));
    const minRemainder = stepMin - 1 - (currentMinuteOfDay % stepMin);
    return Math.max(0, minRemainder * 60 + (60 - secInMin));
  }, [timeframe, stepIndex, currentMinuteOfDay]);

  // Track uptick direction for realistic 1-yen spread DOM
  const isUptick = currentPrice >= prevPriceRef.current;
  useEffect(() => {
    if (currentPrice > 0) prevPriceRef.current = currentPrice;
  }, [currentPrice]);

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
      barIndex * TICKS_PER_BAR + stepIndex,
      isUptick
    );
  }, [currentPrice, currentDay, barIndex, stepIndex, isUptick]);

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
  const currentEquity = initialCapital + totalDayPnl;
  const usedMarginValue = position && position.quantity > 0 ? position.avgPrice * position.quantity : 0;
  const availableBuyingPower = Math.max(0, Math.floor(currentEquity * MARGIN_LEVERAGE - usedMarginValue));

  // Update intraday max drawdown (including open unrealized drawdown)
  useEffect(() => {
    if (totalDayPnl > equityPeakRef.current) {
      equityPeakRef.current = totalDayPnl;
    }
    const dd = equityPeakRef.current - totalDayPnl;
    if (dd > intradayMaxDd) {
      setIntradayMaxDd(dd);
    }
  }, [totalDayPnl, intradayMaxDd]);

  const isDailyLossLocked =
    discipline.enabled &&
    (totalDayPnl <= discipline.maxDailyLoss || realizedPnl <= discipline.maxDailyLoss);

  const sessionStats = useMemo(() => computeSessionStats(closedTrades), [closedTrades]);

  // Process a single simulated tick for order fills & force-close
  const processTickExecutions = useCallback(
    (tick: SimulatedTick, isLastBarOfDay: boolean): boolean => {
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
            const curUnrealized = calcUnrealizedPnl(pos, fillPrice);
            const locked =
              disciplineRef.current.enabled &&
              (rPnl + curUnrealized <= disciplineRef.current.maxDailyLoss ||
                rPnl <= disciplineRef.current.maxDailyLoss);

            let execQty = order.quantity;
            if (locked) {
              if (pos && isOppositeDirection(pos, order.side)) {
                // Clamp to open position quantity so stop-loss/take-profit still closes safely without flipping
                execQty = Math.min(order.quantity, pos.quantity);
              } else {
                showToast('日次損失上限ロック中のため新規指値/逆指値を失効しました');
                continue;
              }
            }

            if (execQty <= 0) continue;

            const res = applyFill({
              position: pos,
              side: order.side,
              quantity: execQty,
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

          const profitGain = newClosed.reduce((s, t) => s + (t.pnl > 0 ? t.pnl : 0), 0);
          if (profitGain > 0) addEarnedProfitToMall(profitGain);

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

      // 2. Force close & end session at 15:25+ or final tick of last bar
      const hitForceMinute = isForceCloseMinute(tick.minuteOfDay);
      const hitFinalTick = isLastBarOfDay && tick.stepIndex === tick.totalSteps - 1;

      if (hitForceMinute || hitFinalTick) {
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
            note: hitForceMinute ? '15:25強制引け決済' : '最終足強制決済',
          });
          positionRef.current = res.nextPosition;
          realizedPnlRef.current += res.realizedDelta;
          if (res.realizedDelta > 0) addEarnedProfitToMall(res.realizedDelta);
          setPosition(res.nextPosition);
          setRealizedPnl(realizedPnlRef.current);
          setExecutions((prev) => [...prev, ...res.executions]);
          setClosedTrades((prev) => [...prev, ...res.closedTrades]);
          showToast(
            `${hitForceMinute ? '15:25大引け' : 'データ最終足'} 強制決済実行 @${tick.price.toLocaleString()}円`
          );
        }

        if (pendingOrdersRef.current.length > 0) {
          pendingOrdersRef.current = [];
          setPendingOrders([]);
        }
        return true; // session ended
      }

      return false;
    },
    [addEarnedProfitToMall, showToast]
  );

  // Keep latest advanceTick in ref so setInterval doesn't tear down & rebuild every tick
  const advanceTickRef = useRef<() => void>(() => {});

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
        const ended = processTickExecutions(tick, isLastBar);
        if (ended) {
          setIsPlaying(false);
          setIsEnded(true);
          setSummaryOpen(true);
        }
      }
      return;
    }

    const nextBarIdx = barIndex + 1;
    if (nextBarIdx >= totalBars) {
      setIsPlaying(false);
      setIsEnded(true);
      setSummaryOpen(true);
      return;
    }

    const prevBar = currentDay.bars[barIndex];
    const nextBar = currentDay.bars[nextBarIdx];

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
      const ended = processTickExecutions(nextTicks[0], isLastBar);
      if (ended) {
        setStepIndex(TICKS_PER_BAR - 1);
        setIsPlaying(false);
        setIsEnded(true);
        setSummaryOpen(true);
      }
    }
  }, [barIndex, currentBarTicks, currentDay, isEnded, processTickExecutions, showToast, stepIndex]);

  useEffect(() => {
    advanceTickRef.current = advanceTick;
  }, [advanceTick]);

  // Step forward by 1 full 1-minute bar
  const handleStepBar = useCallback(() => {
    if (!currentDay || isEnded) return;
    const totalBars = currentDay.bars.length;
    const isLastBar = barIndex >= totalBars - 1;

    for (let s = stepIndex + 1; s < currentBarTicks.length; s++) {
      const ended = processTickExecutions(currentBarTicks[s], isLastBar);
      if (ended) {
        setStepIndex(TICKS_PER_BAR - 1);
        setIsPlaying(false);
        setIsEnded(true);
        setSummaryOpen(true);
        return;
      }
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
    } else if (prevBar.minuteOfDay <= 15 * 60 + 24 && nextBar.minuteOfDay >= 15 * 60 + 25) {
      showToast('大引け足に到達しました（未決済建玉は強制決済）');
    }

    const nextTicks = generateTicksForBar(nextBar, nextBarIdx, TICKS_PER_BAR);
    setBarIndex(nextBarIdx);
    setStepIndex(0);
    if (nextTicks[0]) {
      const nextIsLast = nextBarIdx >= totalBars - 1;
      const ended = processTickExecutions(nextTicks[0], nextIsLast);
      if (ended) {
        setStepIndex(TICKS_PER_BAR - 1);
        setIsPlaying(false);
        setIsEnded(true);
        setSummaryOpen(true);
      }
    }
  }, [barIndex, currentBarTicks, currentDay, isEnded, processTickExecutions, showToast, stepIndex]);

  // Stable replay timer (pauses automatically while nanpin modal or mall is open)
  useEffect(() => {
    if (!isPlaying || isEnded || !currentDay || nanpinReq || isMallOpen) return;
    const intervalMs = Math.max(55, Math.round(60000 / TICKS_PER_BAR / speed));
    const timer = window.setInterval(() => {
      advanceTickRef.current();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, isEnded, currentDay, speed, nanpinReq, isMallOpen]);

  // Execute an order (after passing or confirming discipline checks)
  const commitOrder = useCallback(
    (side: Side, type: OrderType, qty: number, price: number, note?: string) => {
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
          note,
        });
        positionRef.current = res.nextPosition;
        realizedPnlRef.current += res.realizedDelta;
        if (res.realizedDelta > 0) addEarnedProfitToMall(res.realizedDelta);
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

        // Check immediate fill condition against current price
        const { triggered } = checkTriggeredOrders([newOrder], currentPrice);
        if (triggered.length > 0) {
          const fillPrice = triggered[0].fillPrice;
          const res = applyFill({
            position: positionRef.current,
            side,
            quantity: qty,
            price: fillPrice,
            orderType: type,
            displayTime,
            timestampSec: currentTimestampSec,
            minuteOfDay: currentMinuteOfDay,
            note: '即時約定',
          });
          positionRef.current = res.nextPosition;
          realizedPnlRef.current += res.realizedDelta;
          if (res.realizedDelta > 0) addEarnedProfitToMall(res.realizedDelta);
          setPosition(res.nextPosition);
          setRealizedPnl(realizedPnlRef.current);
          setExecutions((prev) => [...prev, ...res.executions]);
          if (res.closedTrades.length > 0) {
            setClosedTrades((prev) => [...prev, ...res.closedTrades]);
          }
          showToast(
            `${type === 'STOP' ? '逆指値' : '指値'}即時約定: ${side === 'BUY' ? '買' : '売'} ${qty.toLocaleString()}株 @${fillPrice.toLocaleString()}円`
          );
          return;
        }

        pendingOrdersRef.current = [...pendingOrdersRef.current, newOrder];
        setPendingOrders(pendingOrdersRef.current);
        showToast(
          `${type === 'STOP' ? '逆指値' : '指値'}発注: ${side === 'BUY' ? '買' : '売'} ${qty.toLocaleString()}株 @${Math.round(price).toLocaleString()}円`
        );
      }
    },
    [addEarnedProfitToMall, currentMinuteOfDay, currentPrice, currentTimestampSec, displayTime, showToast]
  );

  // Order submission entry point with discipline guard checks
  const handleSubmitOrder = useCallback(
    (side: Side, overrideType?: OrderType) => {
      if (isEnded || isForceCloseMinute(currentMinuteOfDay) || currentPrice <= 0) return;

      const effectiveType = overrideType ?? orderType;
      const curPos = positionRef.current;
      let effectiveQty = quantity;

      // 1. Daily max loss lock check: allow closing/reducing (clamp opposite orders to open position size)
      if (isDailyLossLocked) {
        if (curPos && isOppositeDirection(curPos, side)) {
          effectiveQty = Math.min(quantity, curPos.quantity);
          if (effectiveQty < quantity) {
            showToast(`損失上限ロック中のため返済分 ${effectiveQty}株のみ発注します`);
          }
        } else {
          showToast(
            `規律ガード: 日次損失上限 (${discipline.maxDailyLoss.toLocaleString()}円) 到達のため新規発注はロックされています`
          );
          return;
        }
      }

      // 1b. Margin buying power check for new / adding / flip-excess quantity
      const orderPrice = effectiveType === 'MARKET' ? currentPrice : limitPrice;
      const closeQty =
        curPos && isOppositeDirection(curPos, side) ? Math.min(curPos.quantity, effectiveQty) : 0;
      const newOpenQty = effectiveQty - closeQty;
      if (newOpenQty > 0) {
        const requiredValue = orderPrice * newOpenQty;
        const maxPower = Math.max(0, currentEquity * MARGIN_LEVERAGE);
        const remainingPower = Math.max(
          0,
          maxPower - (closeQty > 0 && closeQty === curPos?.quantity ? 0 : usedMarginValue)
        );
        if (requiredValue > remainingPower) {
          showToast(
            `信用建余力不足 (必要: ${Math.round(requiredValue / 10000).toLocaleString()}万円 / 余力: ${Math.floor(remainingPower / 10000).toLocaleString()}万円)`
          );
          return;
        }
      }

      // 2. Adverse nanpin warning check (pause playback while user decides)
      if (
        discipline.enabled &&
        discipline.warnNanpin &&
        isAdverseNanpin(curPos, side, currentPrice)
      ) {
        const wasPlaying = isPlaying;
        if (wasPlaying) setIsPlaying(false);
        setNanpinReq({
          side,
          orderType: effectiveType,
          quantity: effectiveQty,
          price: effectiveType === 'MARKET' ? currentPrice : limitPrice,
          wasPlaying,
        });
        return;
      }

      commitOrder(side, effectiveType, effectiveQty, limitPrice);
    },
    [
      commitOrder,
      currentEquity,
      currentMinuteOfDay,
      currentPrice,
      discipline.enabled,
      discipline.maxDailyLoss,
      discipline.warnNanpin,
      isDailyLossLocked,
      isEnded,
      isPlaying,
      limitPrice,
      orderType,
      quantity,
      showToast,
      usedMarginValue,
    ]
  );

  const handleQuickClose = useCallback(
    (qty: number, cancelPending = false) => {
      const curPos = positionRef.current;
      if (!curPos || curPos.quantity <= 0 || isEnded) return;
      const closeSide: Side = curPos.side === 'LONG' ? 'SELL' : 'BUY';
      const closeQty = Math.min(curPos.quantity, qty);
      commitOrder(closeSide, 'MARKET', closeQty, currentPrice);

      if (cancelPending && pendingOrdersRef.current.length > 0) {
        const count = pendingOrdersRef.current.length;
        pendingOrdersRef.current = [];
        setPendingOrders([]);
        showToast(`全決済完了（未約定注文 ${count}件も自動取消）`);
      }
    },
    [commitOrder, currentPrice, isEnded, showToast]
  );

  const handleDoten = useCallback(() => {
    const curPos = positionRef.current;
    if (!curPos || curPos.quantity <= 0 || isEnded || isForceCloseMinute(currentMinuteOfDay)) return;
    if (isDailyLossLocked) {
      showToast('日次損失上限ロック中のためドテン新規はできません');
      return;
    }
    const requiredForFlip = currentPrice * curPos.quantity;
    if (requiredForFlip > Math.max(0, currentEquity * MARGIN_LEVERAGE)) {
      showToast('信用建余力不足のためドテン反転できません');
      return;
    }
    const oppositeSide: Side = curPos.side === 'LONG' ? 'SELL' : 'BUY';
    commitOrder(oppositeSide, 'MARKET', curPos.quantity * 2, currentPrice, 'ドテン反転');
  }, [commitOrder, currentEquity, currentMinuteOfDay, currentPrice, isDailyLossLocked, isEnded, showToast]);

  const handleCancelOrder = useCallback(
    (id: string) => {
      pendingOrdersRef.current = pendingOrdersRef.current.filter((o) => o.id !== id);
      setPendingOrders(pendingOrdersRef.current);
      showToast('注文を取消しました');
    },
    [showToast]
  );

  const handleCancelAllOrders = useCallback(() => {
    if (pendingOrdersRef.current.length === 0) return;
    const count = pendingOrdersRef.current.length;
    pendingOrdersRef.current = [];
    setPendingOrders([]);
    showToast(`未約定注文 ${count}件を一括取消しました`);
  }, [showToast]);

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

  // Mall handlers
  const handleBuyMallProduct = useCallback(
    (product: MallProduct) => {
      if (mallWalletBalance < product.price) {
        showToast('お買い物残高が不足しています');
        return;
      }
      const nowStr = new Date().toLocaleDateString('ja-JP');
      setMallState((prev) => {
        const existing = prev.ownedItems.find((i) => i.productId === product.id);
        const nextOwned = existing
          ? prev.ownedItems.map((i) =>
              i.productId === product.id
                ? { ...i, quantity: i.quantity + 1, lastPurchasedAt: nowStr }
                : i
            )
          : [
              {
                productId: product.id,
                name: product.name,
                category: product.category,
                categoryLabel: product.categoryLabel,
                price: product.price,
                imageUrl: product.imageUrl,
                imageFilter: product.imageFilter,
                productUrl: product.productUrl,
                accentColor: product.accentColor,
                quantity: 1,
                lastPurchasedAt: nowStr,
              },
              ...prev.ownedItems,
            ];
        return { ...prev, ownedItems: nextOwned };
      });
      const prevTotalSpent = mallTotalSpent;
      const nextTotalSpent = prevTotalSpent + product.price;
      const newlyUnlocked = MALL_TROPHIES.filter(
        (t) => prevTotalSpent < t.threshold && nextTotalSpent >= t.threshold
      );

      if (newlyUnlocked.length > 0) {
        const top = newlyUnlocked[newlyUnlocked.length - 1];
        showToast(
          `${top.emoji} トロフィー獲得！「${top.title}」(${formatYen(top.threshold)}突破)`
        );
      } else {
        showToast(`「${product.name}」をコレクションに追加しました！`);
      }
    },
    [mallTotalSpent, mallWalletBalance, showToast]
  );

  const handleRefundMallItem = useCallback(
    (productId: string) => {
      setMallState((prev) => {
        const target = prev.ownedItems.find((i) => i.productId === productId);
        if (!target) return prev;
        const nextOwned =
          target.quantity > 1
            ? prev.ownedItems.map((i) =>
                i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i
              )
            : prev.ownedItems.filter((i) => i.productId !== productId);
        return { ...prev, ownedItems: nextOwned };
      });
      showToast('コレクションから1個手放して残高に戻しました');
    },
    [showToast]
  );

  const handleAddCustomProduct = useCallback(
    (prod: Omit<MallProduct, 'id' | 'isCustom'>) => {
      const created: MallProduct = {
        ...prod,
        id: nextId('custom_mall'),
        isCustom: true,
      };
      setMallState((prev) => ({
        ...prev,
        customProducts: [created, ...prev.customProducts],
      }));
      showToast(`「${prod.name}」をモールに追加しました`);
    },
    [showToast]
  );

  const handleDeleteCustomProduct = useCallback(
    (id: string) => {
      setMallState((prev) => ({
        ...prev,
        customProducts: prev.customProducts.filter((p) => p.id !== id),
      }));
      showToast('カスタム商品を削除しました');
    },
    [showToast]
  );

  const handleExportSaveData = useCallback(() => {
    const payload = JSON.stringify(mallState);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(payload)
        .then(() => showToast('セーブコードをクリップボードにコピーしました'))
        .catch(() => showToast('コピーに失敗しました'));
    } else {
      showToast('このブラウザでは自動コピーに未対応です');
    }
  }, [mallState, showToast]);

  const handleImportSaveData = useCallback(
    (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<PersistedMallState>;
        if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
        const nextState: PersistedMallState = {
          cumulativeProfit: Number.isFinite(parsed.cumulativeProfit) ? Number(parsed.cumulativeProfit) : 0,
          demoBonus: Number.isFinite(parsed.demoBonus) ? Number(parsed.demoBonus) : 0,
          ownedItems: Array.isArray(parsed.ownedItems) ? migrateOwnedItems(parsed.ownedItems) : [],
          customProducts: Array.isArray(parsed.customProducts) ? parsed.customProducts : [],
        };
        setMallState(nextState);
        showToast('セーブデータを復元しました！');
      } catch {
        showToast('セーブコードの形式が正しくありません');
      }
    },
    [showToast]
  );

  // Scalping keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (importOpen || summaryOpen || nanpinReq || isMallOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!isEnded) setIsPlaying((p) => !p);
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleSubmitOrder('BUY', 'MARKET');
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleSubmitOrder('SELL', 'MARKET');
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (positionRef.current) handleQuickClose(positionRef.current.quantity, true);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleDoten();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleCancelAllOrders();
      } else if (e.key === '[') {
        setSpeed((cur) => {
          const i = SPEEDS.indexOf(cur);
          return i > 0 ? SPEEDS[i - 1] : cur;
        });
      } else if (e.key === ']') {
        setSpeed((cur) => {
          const i = SPEEDS.indexOf(cur);
          return i >= 0 && i < SPEEDS.length - 1 ? SPEEDS[i + 1] : cur;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    importOpen,
    summaryOpen,
    nanpinReq,
    isMallOpen,
    isEnded,
    handleSubmitOrder,
    handleQuickClose,
    handleDoten,
    handleCancelAllOrders,
  ]);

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

  // Market session phase pill (also warns when 5 bars remain before data end)
  const { phaseLabel, phaseTone } = useMemo(() => {
    if (isEnded) return { phaseLabel: '大引け終了', phaseTone: 'ended' as const };
    const remainingBars = currentDay ? currentDay.bars.length - 1 - barIndex : 999;
    if (currentMinuteOfDay >= 15 * 60 + 20 || remainingBars <= 5)
      return { phaseLabel: '引け間近 (強制決済注意)', phaseTone: 'warn' as const };
    if (currentMinuteOfDay >= 12 * 60 + 30)
      return {
        phaseLabel: isPlaying ? '後場 再生中' : '後場 一時停止',
        phaseTone: isPlaying ? ('live' as const) : ('idle' as const),
      };
    return {
      phaseLabel: isPlaying ? '前場 再生中' : '前場 一時停止',
      phaseTone: isPlaying ? ('live' as const) : ('idle' as const),
    };
  }, [barIndex, currentDay, currentMinuteOfDay, isEnded, isPlaying]);

  const latestChartBar =
    indicatorBundle.bars.length > 0
      ? indicatorBundle.bars[indicatorBundle.bars.length - 1]
      : null;

  const refPrice = currentDay?.prevClose ?? currentDay?.openPrice ?? currentPrice;
  const priceDiff = currentPrice - refPrice;
  const hasPosition = Boolean(position && position.quantity > 0);
  const eightMinActive = discipline.enabled && discipline.eightMinRuleEnabled;
  const isOver8Min = hasPosition && eightMinActive && holdingSeconds >= 480;
  const mobileTimerTone = !hasPosition
    ? ''
    : isOver8Min
    ? 'timer-danger'
    : eightMinActive && holdingSeconds >= 360
    ? 'timer-caution'
    : '';

  if (loadError) {
    return (
      <div style={{ padding: 32, color: '#fca5a5' }}>
        <h2>データ読み込みエラー</h2>
        <p style={{ marginTop: 8 }}>{loadError}</p>
        <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
          <button className="primary" onClick={() => setImportOpen(true)}>
            CSV / GAS を手動で読み込む
          </button>
          <button onClick={() => void loadSampleCsv()}>再試行</button>
        </div>
        <DataImportModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          onImportCsvText={handleImportCsvText}
          onImportGasUrl={handleImportGasUrl}
          onResetToSample={loadSampleCsv}
          currentSource={dataSourceLabel}
        />
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${isMallOpen ? 'mall-mode' : ''}`}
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
        isMallOpen={isMallOpen}
        onToggleMall={() => {
          setIsMallOpen((open) => {
            const next = !open;
            setMobileTab(next ? 'mall' : 'chart');
            return next;
          });
        }}
        mallWalletBalance={mallWalletBalance}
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
          <div className="mobile-equity-row">
            <span style={{ color: '#e6edf7', fontWeight: 700, fontSize: 12 }}>
              {formatYen(currentEquity)}
            </span>
            <span
              style={{ fontWeight: 700, fontSize: 11 }}
              className={totalDayPnl > 0 ? 'txt-profit' : totalDayPnl < 0 ? 'txt-loss' : 'txt-muted'}
            >
              ({formatYen(totalDayPnl, true)})
            </span>
          </div>
          {hasPosition && (
            <div className="mobile-pos-row">
              <span className={`badge ${position!.side === 'LONG' ? 'long' : 'short'}`}>
                {position!.side === 'LONG' ? '買' : '売'}
                {position!.quantity}
              </span>
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontWeight: 700 }}
                className={isOver8Min ? 'txt-loss' : eightMinActive && holdingSeconds >= 360 ? 'txt-warn' : ''}
              >
                <Clock size={11} />
                {formatDuration(holdingSeconds)}
                {isOver8Min ? '⚠' : ''}
              </span>
            </div>
          )}
        </div>
      </div>

      {isMallOpen ? (
        <TakaraTomyMallPanel
          products={allMallProducts}
          ownedItems={mallState.ownedItems}
          walletBalance={mallWalletBalance}
          cumulativeProfit={mallState.cumulativeProfit}
          totalSpent={mallTotalSpent}
          onBuyProduct={handleBuyMallProduct}
          onRefundItem={handleRefundMallItem}
          onAddCustomProduct={handleAddCustomProduct}
          onDeleteCustomProduct={handleDeleteCustomProduct}
          onExportSaveData={handleExportSaveData}
          onImportSaveData={handleImportSaveData}
          onBackToTrade={() => {
            setIsMallOpen(false);
            setMobileTab('chart');
          }}
        />
      ) : (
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
            currentPrice={currentPrice}
            barRemainingSec={barRemainingSec}
            resetSignal={resetSignal}
            mobileVisible={mobileTab === 'chart'}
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
                  onClick={() => position && handleQuickClose(position.quantity, true)}
                >
                  全決済
                </button>
              </div>
              <div className="mobile-quick-actions">
                <button
                  className="btn-buy"
                  disabled={isEnded || (isDailyLossLocked && (!hasPosition || position!.side !== 'SHORT'))}
                  onClick={() => handleSubmitOrder('BUY', 'MARKET')}
                >
                  <span>買建 / 買戻 ({quantity})</span>
                  <span className="tabular" style={{ fontSize: 11, opacity: 0.9 }}>
                    成行 @{currentPrice.toLocaleString()}
                  </span>
                </button>
                <button
                  className="btn-sell"
                  disabled={isEnded || (isDailyLossLocked && (!hasPosition || position!.side !== 'LONG'))}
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
            initialCapital={initialCapital}
            currentEquity={currentEquity}
            pendingOrders={pendingOrders}
            executions={executions}
            onCancelOrder={handleCancelOrder}
            onQuickClosePosition={(qty) =>
              handleQuickClose(qty, Boolean(position && qty >= position.quantity))
            }
            isEnded={isEnded}
            eightMinRuleActive={eightMinActive}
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
          pendingOrders={pendingOrders}
          holdingSeconds={holdingSeconds}
          unrealizedPnl={unrealizedPnl}
          realizedPnl={realizedPnl}
          orderType={orderType}
          onChangeOrderType={setOrderType}
          quantity={quantity}
          onChangeQuantity={setQuantity}
          limitPrice={limitPrice}
          onChangeLimitPrice={setLimitPrice}
          onSubmitOrder={(side) => handleSubmitOrder(side)}
          onCloseAll={() => position && handleQuickClose(position.quantity, true)}
          onDoten={handleDoten}
          onCancelAllOrders={handleCancelAllOrders}
          discipline={discipline}
          onChangeMaxDailyLoss={(val) =>
            setDiscipline((d) => ({ ...d, maxDailyLoss: val }))
          }
          isDailyLossLocked={isDailyLossLocked}
          initialCapital={initialCapital}
          onChangeInitialCapital={handleChangeInitialCapital}
          currentEquity={currentEquity}
          availableBuyingPower={availableBuyingPower}
          isEnded={isEnded}
          mobileActive={mobileTab === 'order'}
        />
      </main>
      )}

      {/* Mobile Bottom Navigation (4 tabs including Takara Tomy Mall) */}
      <nav className="mobile-only mobile-bottom-nav">
        <button
          className={`mobile-nav-btn ${!isMallOpen && mobileTab === 'chart' ? 'active' : ''}`}
          onClick={() => {
            setIsMallOpen(false);
            setMobileTab('chart');
          }}
        >
          <CandlestickChart size={18} />
          <span>チャート</span>
        </button>
        <button
          className={`mobile-nav-btn ${!isMallOpen && mobileTab === 'order' ? 'active' : ''}`}
          onClick={() => {
            setIsMallOpen(false);
            setMobileTab('order');
          }}
        >
          <Layers size={18} />
          <span>板・注文</span>
        </button>
        <button
          className={`mobile-nav-btn ${!isMallOpen && mobileTab === 'positions' ? 'active' : ''}`}
          onClick={() => {
            setIsMallOpen(false);
            setMobileTab('positions');
          }}
        >
          <ListOrdered size={18} />
          <span>建玉・履歴</span>
          {(hasPosition || pendingOrders.length > 0) && (
            <span className="mobile-nav-badge">
              {(hasPosition ? 1 : 0) + pendingOrders.length}
            </span>
          )}
        </button>
        <button
          className={`mobile-nav-btn ${isMallOpen ? 'active' : ''}`}
          onClick={() => {
            setIsMallOpen(true);
            setMobileTab('mall');
          }}
        >
          <ShoppingBag size={18} />
          <span>モール</span>
          {mallState.ownedItems.length > 0 && (
            <span className="mobile-nav-badge" style={{ background: '#0284c7' }}>
              {mallState.ownedItems.reduce((s, i) => s + i.quantity, 0)}
            </span>
          )}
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
        blindMode={blindMode}
        isEnded={isEnded}
        stats={sessionStats}
        intradayMaxDd={intradayMaxDd}
        initialCapital={initialCapital}
        executions={executions}
        onReplaySameDay={() => initDaySession(days, selectedDayIdx, blindMode)}
        onNextRandomDay={handleStartRandomBlind}
      />

      <NanpinConfirmModal
        isOpen={Boolean(nanpinReq)}
        sideLabel={nanpinReq?.side === 'BUY' ? '信用買い建' : '信用売り建'}
        position={position}
        unrealizedPnl={unrealizedPnl}
        addQuantity={nanpinReq?.quantity ?? 0}
        price={nanpinReq?.orderType === 'MARKET' ? currentPrice : nanpinReq?.price ?? currentPrice}
        onCancel={() => {
          const resume = nanpinReq?.wasPlaying;
          setNanpinReq(null);
          if (resume && !isEnded) setIsPlaying(true);
        }}
        onStopLossAll={() => {
          const resume = nanpinReq?.wasPlaying;
          setNanpinReq(null);
          if (positionRef.current && !isEnded) {
            handleQuickClose(positionRef.current.quantity, true);
          }
          if (resume && !isEnded) setIsPlaying(true);
        }}
        onConfirm={() => {
          if (nanpinReq) {
            const resume = nanpinReq.wasPlaying;
            // Re-validate before committing
            if (!isEnded && !isForceCloseMinute(currentMinuteOfDay) && !isDailyLossLocked) {
              commitOrder(
                nanpinReq.side,
                nanpinReq.orderType,
                nanpinReq.quantity,
                nanpinReq.orderType === 'MARKET' ? currentPrice : nanpinReq.price
              );
            } else {
              showToast('相場終了または損失上限ロック中のため追加発注を中止しました');
            }
            setNanpinReq(null);
            if (resume && !isEnded) setIsPlaying(true);
          }
        }}
      />
    </div>
  );
}
