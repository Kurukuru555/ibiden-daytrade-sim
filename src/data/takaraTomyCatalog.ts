export type MallCategory =
  | 'tomica'
  | 'plarail'
  | 'beyblade'
  | 'tf'
  | 'zoids'
  | 'licca'
  | 'pokemon'
  | 'custom';

export interface MallProduct {
  id: string;
  name: string;
  category: MallCategory;
  categoryLabel: string;
  price: number;
  imageUrl?: string;
  productUrl: string;
  badge?: string;
  accentColor: string;
  isCustom?: boolean;
}

export interface OwnedMallItem {
  productId: string;
  name: string;
  category: MallCategory;
  categoryLabel: string;
  price: number;
  imageUrl?: string;
  productUrl: string;
  accentColor: string;
  quantity: number;
  lastPurchasedAt: string;
}

export interface MallTrophy {
  id: string;
  title: string;
  threshold: number;
  description: string;
  color: string;
  emoji: string;
}

export const MALL_TROPHIES: MallTrophy[] = [
  {
    id: 'bronze',
    title: 'ブロンズコレクター',
    threshold: 50000,
    description: '最初のお買い物！購入総額 ¥50,000 到達',
    color: '#cd7f32',
    emoji: '🥉',
  },
  {
    id: 'silver',
    title: 'シルバーコレクター',
    threshold: 200000,
    description: 'コツコツ利確の証！購入総額 ¥200,000 到達',
    color: '#cbd5e1',
    emoji: '🥈',
  },
  {
    id: 'gold',
    title: 'ゴールドコレクター',
    threshold: 500000,
    description: '凄腕デイトレーダー！購入総額 ¥500,000 到達',
    color: '#facc15',
    emoji: '🥇',
  },
  {
    id: 'platinum',
    title: 'プラチナコレクター',
    threshold: 1000000,
    description: '大台の100万円突破！購入総額 ¥1,000,000 到達',
    color: '#38bdf8',
    emoji: '💎',
  },
  {
    id: 'diamond',
    title: 'ダイヤモンドコレクター',
    threshold: 3000000,
    description: 'ハイエンド制覇圏内！購入総額 ¥3,000,000 到達',
    color: '#a855f7',
    emoji: '💠',
  },
  {
    id: 'legend',
    title: 'イビデン神トレーダー',
    threshold: 5000000,
    description: '4062を極めし者！購入総額 ¥5,000,000 到達',
    color: '#f97316',
    emoji: '👑',
  },
  {
    id: 'emperor',
    title: 'タカラトミーモール覇者',
    threshold: 10000000,
    description: '伝説の1,000万円到達！モール完全制覇',
    color: '#ec4899',
    emoji: '🏆',
  },
];

export const MALL_CATEGORIES: Array<{ key: MallCategory | 'all'; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'tomica', label: 'トミカ' },
  { key: 'plarail', label: 'プラレール' },
  { key: 'beyblade', label: 'ベイブレードX' },
  { key: 'tf', label: 'トランスフォーマー' },
  { key: 'zoids', label: 'ゾイド' },
  { key: 'pokemon', label: 'ポケモン' },
  { key: 'licca', label: 'リカちゃん' },
  { key: 'custom', label: 'カスタム' },
];

export const DEFAULT_MALL_PRODUCTS: MallProduct[] = [
  {
    id: 'tm-gtr',
    name: 'トミカ No.23 日産 NISSAN GT-R',
    category: 'tomica',
    categoryLabel: 'トミカ',
    price: 55000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTomica/',
    badge: '定番',
    accentColor: '#ef4444',
  },
  {
    id: 'pk-pikachu',
    name: 'ポケットモンスター モンコレ MS-01 ピカチュウ',
    category: 'pokemon',
    categoryLabel: 'ポケモン',
    price: 66000,
    productUrl: 'https://takaratomymall.jp/shop/c/cPokemon/',
    badge: '人気',
    accentColor: '#eab308',
  },
  {
    id: 'tm-prem-skyline',
    name: 'トミカプレミアム 01 トミカ スカイライン ターボ スーパーシルエット',
    category: 'tomica',
    categoryLabel: 'トミカ',
    price: 99000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTomica/',
    badge: '大人向け',
    accentColor: '#dc2626',
  },
  {
    id: 'tm-unl-rx7',
    name: 'トミカプレミアムunlimited 01 ワイルド・スピード RX-7',
    category: 'tomica',
    categoryLabel: 'トミカ',
    price: 132000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTomica/',
    accentColor: '#f97316',
  },
  {
    id: 'bx-01',
    name: 'BEYBLADE X BX-01 スターター ドランソード 3-60F',
    category: 'beyblade',
    categoryLabel: 'ベイブレードX',
    price: 198000,
    productUrl: 'https://takaratomymall.jp/shop/c/cBey/',
    badge: '売れ筋',
    accentColor: '#3b82f6',
  },
  {
    id: 'tm-tlv-gtr',
    name: 'トミカリミテッドヴィンテージ NEO 日産 スカイライン GT-R (R32)',
    category: 'tomica',
    categoryLabel: 'トミカ',
    price: 352000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTomica/',
    badge: 'TLV-NEO',
    accentColor: '#b91c1c',
  },
  {
    id: '4904810070801',
    name: 'リカちゃん LD-12 パープルロングヘアリカちゃん',
    category: 'licca',
    categoryLabel: 'リカちゃん',
    price: 440000,
    imageUrl: 'https://takaratomymall.jp/img/goods/6/4904810070801_32ryb5e6j.jpg',
    productUrl: 'https://takaratomymall.jp/shop/g/g4904810070801/',
    accentColor: '#ec4899',
  },
  {
    id: 'bx-17',
    name: 'BEYBLADE X BX-17 バトルエントリーセット',
    category: 'beyblade',
    categoryLabel: 'ベイブレードX',
    price: 605000,
    productUrl: 'https://takaratomymall.jp/shop/c/cBey/',
    badge: 'セット',
    accentColor: '#2563eb',
  },
  {
    id: 'zoids-rmz-001',
    name: 'T-SPARK ゾイド リアライズモデル RMZ-001 ブレードライガー',
    category: 'zoids',
    categoryLabel: 'ゾイド',
    price: 660000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTSPARK/',
    badge: 'T-SPARK',
    accentColor: '#f59e0b',
  },
  {
    id: '4904810059714',
    name: '新幹線変形ロボ シンカリオン SGX12 ブラックシンカリオン紅',
    category: 'plarail',
    categoryLabel: 'プラレール',
    price: 693000,
    imageUrl: 'https://takaratomymall.jp/img/goods/6/4904810059714_sbeivkphn.jpg',
    productUrl: 'https://takaratomymall.jp/shop/g/g4904810059714/',
    badge: '公式画像',
    accentColor: '#0ea5e9',
  },
  {
    id: '4904810067122',
    name: 'プラレール リアルクラス 205系通勤電車(山手線)',
    category: 'plarail',
    categoryLabel: 'プラレール',
    price: 770000,
    imageUrl: 'https://takaratomymall.jp/img/goods/6/4904810067122_tmkoagjzg.jpg',
    productUrl: 'https://takaratomymall.jp/shop/g/g4904810067122/',
    badge: 'リアルクラス',
    accentColor: '#10b981',
  },
  {
    id: 'pk-moncolle-box',
    name: 'ポケットモンスター モンコレ 旅立ちのパートナーセット',
    category: 'pokemon',
    categoryLabel: 'ポケモン',
    price: 880000,
    productUrl: 'https://takaratomymall.jp/shop/c/cPokemon/',
    accentColor: '#facc15',
  },
  {
    id: 'tm-slider-50',
    name: 'トミカ スライダーパーキング50',
    category: 'tomica',
    categoryLabel: 'トミカ',
    price: 935000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTomica/',
    badge: '大型',
    accentColor: '#ef4444',
  },
  {
    id: 'zoids-az-01',
    name: 'ゾイド AZ-01 ブレードライガー (40周年記念モデル)',
    category: 'zoids',
    categoryLabel: 'ゾイド',
    price: 1100000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTSPARK/',
    badge: '40周年',
    accentColor: '#d97706',
  },
  {
    id: '4904810057468',
    name: '新幹線変形ロボ シンカリオン SGX トリニティ 3両合体セット',
    category: 'plarail',
    categoryLabel: 'プラレール',
    price: 1210000,
    imageUrl: 'https://takaratomymall.jp/img/goods/6/4904810057468_4rp14wchj.jpg',
    productUrl: 'https://takaratomymall.jp/shop/g/g4904810057468/',
    badge: '3両合体',
    accentColor: '#0284c7',
  },
  {
    id: 'tf-mp44s',
    name: 'トランスフォーマー マスターピース MP-44S オプティマスプライム',
    category: 'tf',
    categoryLabel: 'トランスフォーマー',
    price: 3300000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTF/',
    badge: 'MP',
    accentColor: '#a855f7',
  },
  {
    id: 'tf-mpg09',
    name: 'トランスフォーマー MPG-09 スーパージンライ',
    category: 'tf',
    categoryLabel: 'トランスフォーマー',
    price: 4620000,
    productUrl: 'https://takaratomymall.jp/shop/c/cTF/',
    badge: '最高峰',
    accentColor: '#9333ea',
  },
];
