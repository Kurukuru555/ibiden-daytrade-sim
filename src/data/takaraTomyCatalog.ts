export type MallCategory =
  | 'tomica'
  | 'plarail'
  | 'beyblade'
  | 'tf'
  | 'zoids'
  | 'pokemon'
  | 'licca'
  | 'game'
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
  { key: 'game', label: 'ゲーム・その他' },
  { key: 'custom', label: 'カスタム' },
];

export const DEFAULT_MALL_PRODUCTS: MallProduct[] = [
  {
    "id": "tm-01-gtr",
    "name": "トミカ No.23 日産 NISSAN GT-R",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-01-gtr.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "定番",
    "accentColor": "#ef4444"
  },
  {
    "id": "tm-02-supra",
    "name": "トミカ No.117 トヨタ GR スープラ",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-02-supra.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "定番",
    "accentColor": "#ef4444"
  },
  {
    "id": "tm-03-crown",
    "name": "トミカ No.110 トヨタ クラウン パトロールカー",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-03-crown.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "はたらく車",
    "accentColor": "#ef4444"
  },
  {
    "id": "tm-04-firetruck",
    "name": "トミカ No.108 日野はしご付消防車 (モリタ・スーパージャイロラダー)",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-04-firetruck.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "はたらく車",
    "accentColor": "#ef4444"
  },
  {
    "id": "tm-05-civic",
    "name": "トミカ No.78 ホンダ シビック TYPE R",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-05-civic.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "人気",
    "accentColor": "#ef4444"
  },
  {
    "id": "tm-06-lamborghini",
    "name": "トミカ No.70 ランボルギーニ アヴェンタドール SVJ",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 55000,
    "imageUrl": "./images/mall/tm-06-lamborghini.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "スーパーカー",
    "accentColor": "#f59e0b"
  },
  {
    "id": "tm-07-prem-skyline",
    "name": "トミカプレミアム 01 トミカ スカイライン ターボ スーパーシルエット",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 99000,
    "imageUrl": "./images/mall/tm-07-prem-skyline.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "プレミアム",
    "accentColor": "#dc2626"
  },
  {
    "id": "tm-08-prem-nsx",
    "name": "トミカプレミアム 36 ホンダ NSX-R",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 99000,
    "imageUrl": "./images/mall/tm-08-prem-nsx.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "プレミアム",
    "accentColor": "#dc2626"
  },
  {
    "id": "tm-09-unl-rx7",
    "name": "トミカプレミアムunlimited 01 ワイルド・スピード RX-7",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 132000,
    "imageUrl": "./images/mall/tm-09-unl-rx7.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "unlimited",
    "accentColor": "#f97316"
  },
  {
    "id": "tm-10-unl-ae86",
    "name": "トミカプレミアムunlimited 04 頭文字D AE86 トレノ",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 132000,
    "imageUrl": "./images/mall/tm-10-unl-ae86.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "unlimited",
    "accentColor": "#64748b"
  },
  {
    "id": "tm-11-tlv-r32",
    "name": "トミカリミテッドヴィンテージ NEO 日産 スカイライン GT-R (R32)",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 352000,
    "imageUrl": "./images/mall/tm-11-tlv-r32.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "TLV-NEO",
    "accentColor": "#b91c1c"
  },
  {
    "id": "tm-12-slider50",
    "name": "トミカ スライダーパーキング50",
    "category": "tomica",
    "categoryLabel": "トミカ",
    "price": 935000,
    "imageUrl": "./images/mall/tm-12-slider50.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTomica/",
    "badge": "大型セット",
    "accentColor": "#ef4444"
  },
  {
    "id": "pl-01-e5",
    "name": "プラレール S-03 E5系新幹線はやぶさ (連結仕様)",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 264000,
    "imageUrl": "./images/mall/pl-01-e5.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPlarail/",
    "badge": "定番",
    "accentColor": "#10b981"
  },
  {
    "id": "pl-02-e6",
    "name": "プラレール S-14 E6系新幹線こまち (連結仕様)",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 264000,
    "imageUrl": "./images/mall/pl-02-e6.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPlarail/",
    "badge": "定番",
    "accentColor": "#ef4444"
  },
  {
    "id": "pl-03-dr-yellow",
    "name": "プラレール S-07 ライト付923形 ドクターイエロー T4編成",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 264000,
    "imageUrl": "./images/mall/pl-03-dr-yellow.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPlarail/",
    "badge": "人気",
    "accentColor": "#eab308"
  },
  {
    "id": "pl-04-n700s",
    "name": "プラレール S-01 ライト付N700系新幹線みずほ・さくら",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 264000,
    "imageUrl": "./images/mall/pl-04-n700s.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPlarail/",
    "accentColor": "#0284c7"
  },
  {
    "id": "pl-05-rc-205",
    "name": "プラレール リアルクラス 205系通勤電車 (山手線)",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 770000,
    "imageUrl": "./images/mall/pl-05-rc-205.svg",
    "productUrl": "https://takaratomymall.jp/shop/g/g4904810067122/",
    "badge": "リアルクラス",
    "accentColor": "#22c55e"
  },
  {
    "id": "pl-06-rc-185",
    "name": "プラレール リアルクラス 185系特急電車 (踊り子・緑ストライプ)",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 770000,
    "imageUrl": "./images/mall/pl-06-rc-185.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPlarail/",
    "badge": "リアルクラス",
    "accentColor": "#16a34a"
  },
  {
    "id": "pl-07-shinka-black",
    "name": "新幹線変形ロボ シンカリオン SGX12 ブラックシンカリオン紅",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 693000,
    "imageUrl": "./images/mall/pl-07-shinka-black.svg",
    "productUrl": "https://takaratomymall.jp/shop/g/g4904810059714/",
    "badge": "シンカリオン",
    "accentColor": "#dc2626"
  },
  {
    "id": "pl-08-shinka-tri",
    "name": "新幹線変形ロボ シンカリオン SGX トリニティ 3両合体セット",
    "category": "plarail",
    "categoryLabel": "プラレール",
    "price": 1210000,
    "imageUrl": "./images/mall/pl-08-shinka-tri.svg",
    "productUrl": "https://takaratomymall.jp/shop/g/g4904810057468/",
    "badge": "3両合体",
    "accentColor": "#0284c7"
  },
  {
    "id": "bx-01-dransword",
    "name": "BEYBLADE X BX-01 スターター ドランソード 3-60F",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 198000,
    "imageUrl": "./images/mall/bx-01-dransword.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "スターター",
    "accentColor": "#3b82f6"
  },
  {
    "id": "bx-02-hellsscythe",
    "name": "BEYBLADE X BX-02 スターター ヘルズサイズ 4-60T",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 198000,
    "imageUrl": "./images/mall/bx-02-hellsscythe.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "スターター",
    "accentColor": "#ef4444"
  },
  {
    "id": "bx-03-wizardarrow",
    "name": "BEYBLADE X BX-03 スターター ウィザードアロー 4-80B",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 198000,
    "imageUrl": "./images/mall/bx-03-wizardarrow.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "accentColor": "#eab308"
  },
  {
    "id": "bx-04-phoenix",
    "name": "BEYBLADE X BX-23 スターター フェニックスウイング 9-60GF",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 242000,
    "imageUrl": "./images/mall/bx-04-phoenix.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "超人気",
    "accentColor": "#e11d48"
  },
  {
    "id": "bx-05-cobalt",
    "name": "BEYBLADE X BX-34 スターター コバルトドラグーン 2-60C",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 242000,
    "imageUrl": "./images/mall/bx-05-cobalt.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "左回転",
    "accentColor": "#06b6d4"
  },
  {
    "id": "bx-06-entry17",
    "name": "BEYBLADE X BX-17 バトルエントリーセット",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 605000,
    "imageUrl": "./images/mall/bx-06-entry17.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "スタジアム付",
    "accentColor": "#2563eb"
  },
  {
    "id": "bx-07-ux04",
    "name": "BEYBLADE X UX-04 バトルエントリーセットU",
    "category": "beyblade",
    "categoryLabel": "ベイブレードX",
    "price": 660000,
    "imageUrl": "./images/mall/bx-07-ux04.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cBey/",
    "badge": "UXセット",
    "accentColor": "#7c3aed"
  },
  {
    "id": "tf-01-bumblebee",
    "name": "トランスフォーマー スタジオシリーズ SS-117 バンブルビー",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 385000,
    "imageUrl": "./images/mall/tf-01-bumblebee.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "スタジオ",
    "accentColor": "#eab308"
  },
  {
    "id": "tf-02-grimlock",
    "name": "トランスフォーマー スタジオシリーズ SS-64 グリムロック",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 880000,
    "imageUrl": "./images/mall/tf-02-grimlock.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "リーダー",
    "accentColor": "#f59e0b"
  },
  {
    "id": "tf-03-ml-convoy",
    "name": "トランスフォーマー ミッシングリンク C-01 コンボイ",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 1738000,
    "imageUrl": "./images/mall/tf-03-ml-convoy.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "ミッシングリンク",
    "accentColor": "#dc2626"
  },
  {
    "id": "tf-04-mp-megatron",
    "name": "トランスフォーマー マスターピース MP-36 メガトロン",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 2530000,
    "imageUrl": "./images/mall/tf-04-mp-megatron.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "MP",
    "accentColor": "#94a3b8"
  },
  {
    "id": "tf-05-mp44s",
    "name": "トランスフォーマー マスターピース MP-44S オプティマスプライム",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 3300000,
    "imageUrl": "./images/mall/tf-05-mp44s.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "MP",
    "accentColor": "#a855f7"
  },
  {
    "id": "tf-06-mpg09",
    "name": "トランスフォーマー MPG-09 スーパージンライ",
    "category": "tf",
    "categoryLabel": "トランスフォーマー",
    "price": 4620000,
    "imageUrl": "./images/mall/tf-06-mpg09.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTF/",
    "badge": "最高峰",
    "accentColor": "#9333ea"
  },
  {
    "id": "zd-01-rmz-bl",
    "name": "T-SPARK ゾイド リアライズモデル RMZ-001 ブレードライガー",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 660000,
    "imageUrl": "./images/mall/zd-01-rmz-bl.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "RMZ",
    "accentColor": "#3b82f6"
  },
  {
    "id": "zd-02-rmz-gs",
    "name": "T-SPARK ゾイド リアライズモデル RMZ-002 ジェノザウラー",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 660000,
    "imageUrl": "./images/mall/zd-02-rmz-gs.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "RMZ",
    "accentColor": "#a855f7"
  },
  {
    "id": "zd-03-rmz-cw",
    "name": "T-SPARK ゾイド リアライズモデル RMZ-003 コマンドウルフ",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 495000,
    "imageUrl": "./images/mall/zd-03-rmz-cw.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "RMZ",
    "accentColor": "#94a3b8"
  },
  {
    "id": "zd-04-az-bl",
    "name": "ゾイド AZ-01 ブレードライガー (40周年記念モデル)",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 1100000,
    "imageUrl": "./images/mall/zd-04-az-bl.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "40周年AZ",
    "accentColor": "#f59e0b"
  },
  {
    "id": "zd-05-az-lz",
    "name": "ゾイド AZ-02 ライガーゼロ",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 1430000,
    "imageUrl": "./images/mall/zd-05-az-lz.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "AZ",
    "accentColor": "#e2e8f0"
  },
  {
    "id": "zd-06-az-ds",
    "name": "ゾイド AZ-07 デスザウラー",
    "category": "zoids",
    "categoryLabel": "ゾイド",
    "price": 3300000,
    "imageUrl": "./images/mall/zd-06-az-ds.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cTSPARK/",
    "badge": "超大型AZ",
    "accentColor": "#dc2626"
  },
  {
    "id": "pk-01-pikachu",
    "name": "ポケットモンスター モンコレ MS-01 ピカチュウ",
    "category": "pokemon",
    "categoryLabel": "ポケモン",
    "price": 66000,
    "imageUrl": "./images/mall/pk-01-pikachu.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPokemon/",
    "badge": "定番",
    "accentColor": "#eab308"
  },
  {
    "id": "pk-02-charizard",
    "name": "ポケットモンスター モンコレ ML-09 リザードン",
    "category": "pokemon",
    "categoryLabel": "ポケモン",
    "price": 165000,
    "imageUrl": "./images/mall/pk-02-charizard.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPokemon/",
    "badge": "MLサイズ",
    "accentColor": "#f97316"
  },
  {
    "id": "pk-03-rayquaza",
    "name": "ポケットモンスター モンコレ ML-12 レックウザ",
    "category": "pokemon",
    "categoryLabel": "ポケモン",
    "price": 165000,
    "imageUrl": "./images/mall/pk-03-rayquaza.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPokemon/",
    "badge": "伝説",
    "accentColor": "#10b981"
  },
  {
    "id": "pk-04-zukan",
    "name": "ポケットモンスター ポケモン図鑑 スマホロトムPad",
    "category": "pokemon",
    "categoryLabel": "ポケモン",
    "price": 1210000,
    "imageUrl": "./images/mall/pk-04-zukan.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPokemon/",
    "badge": "DXトイ",
    "accentColor": "#ef4444"
  },
  {
    "id": "pk-05-moncolle-set",
    "name": "ポケットモンスター モンコレ 旅立ちのパートナーセット",
    "category": "pokemon",
    "categoryLabel": "ポケモン",
    "price": 880000,
    "imageUrl": "./images/mall/pk-05-moncolle-set.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cPokemon/",
    "badge": "セット",
    "accentColor": "#facc15"
  },
  {
    "id": "lc-01-purple",
    "name": "リカちゃん LD-12 パープルロングヘアリカちゃん",
    "category": "licca",
    "categoryLabel": "リカちゃん",
    "price": 440000,
    "imageUrl": "./images/mall/lc-01-purple.svg",
    "productUrl": "https://takaratomymall.jp/shop/g/g4904810070801/",
    "badge": "定番",
    "accentColor": "#ec4899"
  },
  {
    "id": "lc-02-donut",
    "name": "リカちゃん ミスタードーナツへようこそ!",
    "category": "licca",
    "categoryLabel": "リカちゃん",
    "price": 660000,
    "imageUrl": "./images/mall/lc-02-donut.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cLicca/",
    "badge": "お店やさん",
    "accentColor": "#f472b6"
  },
  {
    "id": "lc-03-dreamhouse",
    "name": "リカちゃん チャイムでピンポーン♪ かぞくでゆったりさん",
    "category": "licca",
    "categoryLabel": "リカちゃん",
    "price": 880000,
    "imageUrl": "./images/mall/lc-03-dreamhouse.svg",
    "productUrl": "https://takaratomymall.jp/shop/c/cLicca/",
    "badge": "ハウス",
    "accentColor": "#ec4899"
  },
  {
    "id": "gm-01-kurohige",
    "name": "黒ひげ危機一発 (NEWパッケージ版)",
    "category": "game",
    "categoryLabel": "ゲーム・その他",
    "price": 275000,
    "imageUrl": "./images/mall/gm-01-kurohige.svg",
    "productUrl": "https://takaratomymall.jp/",
    "badge": "名作",
    "accentColor": "#f97316"
  },
  {
    "id": "gm-02-jinsei",
    "name": "人生ゲーム (2023年発売 8代目スタンダード版)",
    "category": "game",
    "categoryLabel": "ゲーム・その他",
    "price": 550000,
    "imageUrl": "./images/mall/gm-02-jinsei.svg",
    "productUrl": "https://takaratomymall.jp/",
    "badge": "定番ボード",
    "accentColor": "#22c55e"
  },
  {
    "id": "gm-03-punirunes",
    "name": "ぷにるんず ぷにともつーしん",
    "category": "game",
    "categoryLabel": "ゲーム・その他",
    "price": 715000,
    "imageUrl": "./images/mall/gm-03-punirunes.svg",
    "productUrl": "https://takaratomymall.jp/",
    "badge": "液晶トイ",
    "accentColor": "#f472b6"
  }
];
