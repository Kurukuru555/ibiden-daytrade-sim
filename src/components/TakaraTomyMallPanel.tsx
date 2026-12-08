import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Car,
  ExternalLink,
  Gift,
  Lock,
  Package,
  PlusCircle,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Train,
  Trash2,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_MALL_PRODUCTS,
  MALL_CATEGORIES,
  MALL_TROPHIES,
  MallCategory,
  MallProduct,
  OwnedMallItem,
} from '../data/takaraTomyCatalog';
import { formatYen } from '../utils/tradeEngine';

interface TakaraTomyMallPanelProps {
  products: MallProduct[];
  ownedItems: OwnedMallItem[];
  walletBalance: number;
  cumulativeProfit: number;
  totalSpent: number;
  onBuyProduct: (product: MallProduct) => void;
  onRefundItem: (productId: string) => void;
  onAddCustomProduct: (product: Omit<MallProduct, 'id' | 'isCustom'>) => void;
  onDeleteCustomProduct: (id: string) => void;
  onExportSaveData: () => void;
  onImportSaveData: (rawJson: string) => void;
  onBackToTrade: () => void;
}

type MallViewTab = 'shop' | 'collection' | 'add';
type SortMode = 'default' | 'price_asc' | 'price_desc';

const ProductVisual: React.FC<{
  imageUrl?: string;
  imageFilter?: string;
  name: string;
  category: MallCategory;
  categoryLabel: string;
  accentColor: string;
  badge?: string;
}> = ({ imageUrl, imageFilter, name, category, categoryLabel, accentColor, badge }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const showImg = Boolean(imageUrl && !imgFailed);

  const renderIcon = () => {
    switch (category) {
      case 'tomica':
        return <Car size={36} color={accentColor} />;
      case 'plarail':
        return <Train size={36} color={accentColor} />;
      case 'beyblade':
      case 'tf':
      case 'zoids':
        return <Sparkles size={36} color={accentColor} />;
      default:
        return <Gift size={36} color={accentColor} />;
    }
  };

  return (
    <div
      className="mall-card-visual"
      style={{
        background: showImg
          ? '#ffffff'
          : `radial-gradient(circle at 50% 40%, ${accentColor}30, #0f141e 85%)`,
      }}
    >
      {badge && (
        <span className="mall-card-badge" style={{ background: accentColor }}>
          {badge}
        </span>
      )}
      {showImg ? (
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          style={imageFilter ? { filter: imageFilter } : undefined}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="mall-fallback-visual">
          {renderIcon()}
          <span className="mall-fallback-label" style={{ color: accentColor }}>
            {categoryLabel}
          </span>
        </div>
      )}
    </div>
  );
};

export const TakaraTomyMallPanel: React.FC<TakaraTomyMallPanelProps> = ({
  products,
  ownedItems,
  walletBalance,
  cumulativeProfit,
  totalSpent,
  onBuyProduct,
  onRefundItem,
  onAddCustomProduct,
  onDeleteCustomProduct,
  onExportSaveData,
  onImportSaveData,
  onBackToTrade,
}) => {
  const [viewTab, setViewTab] = useState<MallViewTab>('shop');
  const [selectedCategory, setSelectedCategory] = useState<MallCategory | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [restoreText, setRestoreText] = useState('');
  const [showBackupBox, setShowBackupBox] = useState(false);

  // Custom product form
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customImgUrl, setCustomImgUrl] = useState('');
  const [customProdUrl, setCustomProdUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const ownedMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of ownedItems) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [ownedItems]);

  const totalOwnedCount = useMemo(
    () => ownedItems.reduce((sum, it) => sum + it.quantity, 0),
    [ownedItems]
  );

  const unlockedTrophies = useMemo(
    () => MALL_TROPHIES.filter((t) => totalSpent >= t.threshold),
    [totalSpent]
  );

  const highestTrophy =
    unlockedTrophies.length > 0 ? unlockedTrophies[unlockedTrophies.length - 1] : null;
  const nextTrophy = MALL_TROPHIES.find((t) => totalSpent < t.threshold) ?? null;

  const uniqueDefaultOwned = useMemo(() => {
    const defaultIds = new Set(DEFAULT_MALL_PRODUCTS.map((p) => p.id));
    return ownedItems.filter((it) => defaultIds.has(it.productId)).length;
  }, [ownedItems]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (affordableOnly && p.price > walletBalance) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    if (sortMode === 'price_asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortMode === 'price_desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, selectedCategory, affordableOnly, walletBalance, sortMode, searchQuery]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = customName.trim();
    const parsedPrice = Math.round(Number(customPrice));
    if (!trimmedName) {
      setFormError('商品名を入力してください。');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('1円以上の正しい価格を入力してください。');
      return;
    }

    onAddCustomProduct({
      name: trimmedName,
      category: 'custom',
      categoryLabel: 'カスタム',
      price: parsedPrice,
      imageUrl: customImgUrl.trim() || undefined,
      productUrl: customProdUrl.trim() || 'https://takaratomymall.jp/',
      badge: 'マイ登録',
      accentColor: '#38bdf8',
    });

    setCustomName('');
    setCustomPrice('');
    setCustomImgUrl('');
    setCustomProdUrl('');
    setViewTab('shop');
    setSelectedCategory('all');
  };

  return (
    <div className="mall-shell">
      {/* Top Banner */}
      <div className="mall-hero">
        <div className="mall-hero-left">
          <button onClick={onBackToTrade} className="desktop-only-inline">
            <ArrowLeft size={13} /> トレードに戻る
          </button>
          <div>
            <div className="mall-title">
              <ShoppingBag size={18} color="#38bdf8" />
              タカラトミーモール
              <span className="mall-demo-tag">デモお買い物</span>
              {highestTrophy && (
                <span
                  className="mall-rank-pill"
                  style={{ borderColor: highestTrophy.color, color: highestTrophy.color }}
                >
                  {highestTrophy.emoji} {highestTrophy.title}
                </span>
              )}
            </div>
            <div className="mall-subtitle">
              デイトレで稼いだ確定利益（たまったお金）で好きな商品をデモ購入してコレクションしよう！
            </div>
          </div>
        </div>

        <div className="mall-wallet-box tabular">
          <div className="mall-wallet-main">
            <Wallet size={15} color="#22c55e" />
            <span style={{ color: '#93a3bc', fontSize: 11 }}>使えるお金</span>
            <strong className="txt-profit" style={{ fontSize: 20 }}>
              {formatYen(walletBalance)}
            </strong>
          </div>
          <div className="mall-wallet-sub">
            <span>累計獲得利益: {formatYen(cumulativeProfit, true)}</span>
            <span>購入済総額: {formatYen(totalSpent)}</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation & Filters */}
      <div className="mall-toolbar">
        <div className="btn-group">
          <button
            className={viewTab === 'shop' ? 'active' : ''}
            onClick={() => setViewTab('shop')}
          >
            <ShoppingBag size={12} /> 商品一覧 ({products.length})
          </button>
          <button
            className={viewTab === 'collection' ? 'active' : ''}
            onClick={() => setViewTab('collection')}
          >
            <Package size={12} /> マイコレクション ({totalOwnedCount}) / 🏆{unlockedTrophies.length}
          </button>
          <button
            className={viewTab === 'add' ? 'active' : ''}
            onClick={() => setViewTab('add')}
          >
            <PlusCircle size={12} /> 商品を追加
          </button>
        </div>

        {viewTab === 'shop' && (
          <div className="mall-filter-controls">
            <input
              type="text"
              placeholder="商品名で検索 (例: GT-R, ゾイド)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: 170 }}
            />
            <button
              className={affordableOnly ? 'active' : ''}
              onClick={() => setAffordableOnly((v) => !v)}
            >
              買える商品のみ
            </button>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
            >
              <option value="default">おすすめ順</option>
              <option value="price_asc">価格が安い順</option>
              <option value="price_desc">価格が高い順</option>
            </select>
            <a
              href="https://takaratomymall.jp/"
              target="_blank"
              rel="noopener noreferrer"
              className="mall-ext-link"
            >
              公式モール <ExternalLink size={11} />
            </a>
          </div>
        )}
      </div>

      {viewTab === 'shop' && (
        <>
          <div className="mall-cat-bar">
            {MALL_CATEGORIES.map((c) => (
              <button
                key={c.key}
                className={`ind-chip ${selectedCategory === c.key ? 'on active' : ''}`}
                onClick={() => setSelectedCategory(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="mall-grid-scroll">
            {filteredProducts.length === 0 ? (
              <div className="mall-empty">
                該当する商品がありません（フィルタを解除するか、デイトレで利益を貯めてみましょう！）
              </div>
            ) : (
              <div className="mall-grid">
                {filteredProducts.map((p) => {
                  const canAfford = walletBalance >= p.price;
                  const shortfall = p.price - walletBalance;
                  const ownedQty = ownedMap.get(p.id) ?? 0;

                  return (
                    <div key={p.id} className="mall-card">
                      <ProductVisual
                        imageUrl={p.imageUrl}
                        imageFilter={p.imageFilter}
                        name={p.name}
                        category={p.category}
                        categoryLabel={p.categoryLabel}
                        accentColor={p.accentColor}
                        badge={p.badge}
                      />
                      <div className="mall-card-body">
                        <div className="mall-card-cat">
                          <span>{p.categoryLabel}</span>
                          {ownedQty > 0 && (
                            <span className="mall-owned-pill">所持: {ownedQty}個</span>
                          )}
                        </div>
                        <div className="mall-card-name" title={p.name}>
                          {p.name}
                        </div>
                        <div className="mall-card-price tabular">
                          {formatYen(p.price)}
                          <span style={{ fontSize: 10, color: '#93a3bc', marginLeft: 3 }}>
                            (税込)
                          </span>
                        </div>

                        <div className="mall-card-actions">
                          <button
                            className={canAfford ? 'primary mall-buy-btn' : 'mall-buy-btn'}
                            disabled={!canAfford}
                            onClick={() => onBuyProduct(p)}
                          >
                            {canAfford
                              ? 'デモ購入する'
                              : `あと ${formatYen(shortfall)} 必要`}
                          </button>
                          <a
                            href={p.productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mall-icon-link"
                            title="タカラトミーモール公式で見る"
                          >
                            <ExternalLink size={13} />
                          </a>
                          {p.isCustom && (
                            <button
                              onClick={() => onDeleteCustomProduct(p.id)}
                              title="カスタム商品を削除"
                              style={{ padding: '4px 6px' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {viewTab === 'collection' && (
        <div className="mall-grid-scroll">
          {/* Trophy Case & Progress */}
          <div className="trophy-case">
            <div className="trophy-case-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                <Trophy size={15} color="#facc15" />
                購入総額トロフィー ({unlockedTrophies.length} / {MALL_TROPHIES.length})
              </div>
              <div className="tabular" style={{ fontSize: 11, color: '#93a3bc' }}>
                購入総額: <strong style={{ color: '#fbbf24' }}>{formatYen(totalSpent)}</strong>
                {' / '}
                図鑑コンプ: <strong style={{ color: '#e6edf7' }}>{uniqueDefaultOwned}/{DEFAULT_MALL_PRODUCTS.length}種</strong>
              </div>
            </div>

            {nextTrophy ? (
              <div className="trophy-progress-wrap tabular">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                  <span>
                    次のトロフィー: <strong style={{ color: nextTrophy.color }}>{nextTrophy.emoji} {nextTrophy.title}</strong>
                  </span>
                  <span>
                    あと <strong>{formatYen(nextTrophy.threshold - totalSpent)}</strong>
                  </span>
                </div>
                <div className="trophy-progress-track">
                  <div
                    className="trophy-progress-fill"
                    style={{
                      width: `${Math.min(100, (totalSpent / nextTrophy.threshold) * 100)}%`,
                      background: nextTrophy.color,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#facc15', fontWeight: 700, marginBottom: 10 }}>
                🎉 全トロフィーコンプリート達成！伝説のタカラトミーモール覇者です！
              </div>
            )}

            <div className="trophy-grid">
              {MALL_TROPHIES.map((t) => {
                const unlocked = totalSpent >= t.threshold;
                return (
                  <div
                    key={t.id}
                    className={`trophy-item ${unlocked ? 'unlocked' : 'locked'}`}
                    style={unlocked ? { borderColor: t.color } : undefined}
                    title={t.description}
                  >
                    <div className="trophy-icon">
                      {unlocked ? (
                        <span style={{ fontSize: 20 }}>{t.emoji}</span>
                      ) : (
                        <Lock size={16} color="#627189" />
                      )}
                    </div>
                    <div className="trophy-info">
                      <div
                        className="trophy-name"
                        style={unlocked ? { color: t.color } : undefined}
                      >
                        {t.title}
                      </div>
                      <div className="trophy-req tabular">
                        {formatYen(t.threshold)}〜
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {ownedItems.length === 0 ? (
            <div className="mall-empty">
              まだ購入した商品はありません。イビデン（4062）のデイトレで利益を稼いで最初の1台を手に入れよう！
            </div>
          ) : (
            <div className="mall-grid">
              {ownedItems.map((item) => (
                <div key={item.productId} className="mall-card">
                  <ProductVisual
                    imageUrl={item.imageUrl}
                    imageFilter={item.imageFilter}
                    name={item.name}
                    category={item.category}
                    categoryLabel={item.categoryLabel}
                    accentColor={item.accentColor}
                    badge={`×${item.quantity}`}
                  />
                  <div className="mall-card-body">
                    <div className="mall-card-cat">
                      <span>{item.categoryLabel}</span>
                      <span className="tabular txt-muted" style={{ fontSize: 10 }}>
                        最終購入: {item.lastPurchasedAt}
                      </span>
                    </div>
                    <div className="mall-card-name">{item.name}</div>
                    <div className="mall-card-price tabular">
                      単価 {formatYen(item.price)} / 計 {formatYen(item.price * item.quantity)}
                    </div>
                    <div className="mall-card-actions">
                      <button
                        style={{ flex: 1 }}
                        onClick={() => onRefundItem(item.productId)}
                      >
                        <RotateCcw size={12} /> 1個手放す (+{formatYen(item.price)})
                      </button>
                      <a
                        href={item.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mall-icon-link"
                        title="タカラトミーモール公式で見る"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Save Data Backup / Restore for version safety & device transfer */}
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #252e40' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11, color: '#93a3bc' }}>
                セーブデータは自動保存されます（VerUPでも維持）
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={onExportSaveData}>セーブコードをコピー</button>
                <button onClick={() => setShowBackupBox((v) => !v)}>
                  {showBackupBox ? '閉じる' : 'セーブコードから復元'}
                </button>
              </div>
            </div>
            {showBackupBox && (
              <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="コピーしたセーブコードを貼り付け"
                  value={restoreText}
                  onChange={(e) => setRestoreText(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  className="primary"
                  onClick={() => {
                    if (!restoreText.trim()) return;
                    onImportSaveData(restoreText.trim());
                    setRestoreText('');
                    setShowBackupBox(false);
                  }}
                >
                  復元する
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {viewTab === 'add' && (
        <div className="mall-grid-scroll">
          <form className="mall-add-form" onSubmit={handleAddSubmit}>
            <h3 style={{ fontSize: 14, marginBottom: 4 }}>
              タカラトミーモールの欲しい商品をマイリストに追加
            </h3>
            <p style={{ fontSize: 11, color: '#93a3bc', marginBottom: 12 }}>
              タカラトミーモール公式サイトで欲しい商品の画像を右クリック →「画像アドレスをコピー」して貼り付けると、実際の商品画像付きでデモ購入できます。
            </p>

            <label className="mall-field">
              <span>商品名 *</span>
              <input
                type="text"
                placeholder="例: トミカ No.78 ホンダ シビック TYPE R"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="mobile-num-input"
              />
            </label>

            <label className="mall-field">
              <span>税込価格 (円) *</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="例: 550"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value.replace(/[^0-9]/g, ''))}
                className="tabular mobile-num-input"
              />
            </label>

            <label className="mall-field">
              <span>商品画像URL (任意・タカラトミーモール画像URL対応)</span>
              <input
                type="text"
                placeholder="https://takaratomymall.jp/img/goods/..."
                value={customImgUrl}
                onChange={(e) => setCustomImgUrl(e.target.value)}
                className="mobile-num-input"
              />
            </label>

            <label className="mall-field">
              <span>商品ページURL (任意)</span>
              <input
                type="text"
                placeholder="https://takaratomymall.jp/shop/g/g..."
                value={customProdUrl}
                onChange={(e) => setCustomProdUrl(e.target.value)}
                className="mobile-num-input"
              />
            </label>

            {formError && (
              <div className="txt-loss" style={{ fontSize: 11, marginBottom: 8 }}>
                {formError}
              </div>
            )}

            <button type="submit" className="primary" style={{ minHeight: 38, width: '100%' }}>
              <PlusCircle size={14} /> モールに追加する
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
