import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Camera,
  Heart,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {CartEntry, MartProduct} from '../lib/bridgeApi';
import {resolveProductPhoto} from '../lib/defaultImages';
import {formatRp} from '../lib/format';

export type SortOption = 'default' | 'price_asc' | 'price_desc' | 'name_asc' | 'stock_desc';

interface CatalogSectionProps {
  products: MartProduct[];
  cart: CartEntry[];
  favorites: string[];
  imageOverrides: Record<string, string>;
  isAdmin: boolean;
  activeCategory: string;
  onlyReady: boolean;
  isLoading: boolean;
  warning?: string | null;
  themeColor: string;
  accentColor: string;
  onCategoryChange: (cat: string) => void;
  onOnlyReadyChange: (next: boolean) => void;
  onAdd: (product: MartProduct) => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onToggleFavorite: (productId: string) => void;
  onSelectProduct: (product: MartProduct) => void;
  onEditImage: (productId: string) => void;
  onRefresh: () => void;
}

function ProductThumb({
  photoUrl,
  name,
  category,
}: {
  photoUrl: string;
  name: string;
  category: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#EEF2EC] px-3 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#1B5E20]/75 shadow-xs">
        <Package className="h-5 w-5" aria-hidden="true" />
      </div>
      <span className="line-clamp-1 text-[11px] font-medium text-[#5A6675]">
        {category || 'Produk'}
      </span>
    </div>
  );
}

export function CatalogSection({
  products,
  cart,
  favorites,
  imageOverrides,
  isAdmin,
  activeCategory,
  onlyReady,
  isLoading,
  warning,
  themeColor,
  accentColor,
  onCategoryChange,
  onOnlyReadyChange,
  onAdd,
  onUpdateQty,
  onToggleFavorite,
  onSelectProduct,
  onEditImage,
  onRefresh,
}: CatalogSectionProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.product.id, entry.qty);
    }
    return map;
  }, [cart]);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const p of products) {
      if (p.category) unique.add(p.category);
    }
    return ['Semua', ...Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'))];
  }, [products]);

  useEffect(() => {
    if (
      activeCategory !== 'Semua' &&
      activeCategory !== 'Favorit' &&
      !categories.includes(activeCategory)
    ) {
      onCategoryChange('Semua');
    }
  }, [categories, activeCategory, onCategoryChange]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((item) => {
      if (activeCategory === 'Favorit' && !favoriteSet.has(item.id)) return false;
      if (
        activeCategory !== 'Semua' &&
        activeCategory !== 'Favorit' &&
        item.category !== activeCategory
      ) {
        return false;
      }
      if (onlyReady && item.stock <= 0) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    } else if (sortBy === 'stock_desc') {
      sorted.sort((a, b) => b.stock - a.stock);
    } else {
      sorted.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
    }
    return sorted;
  }, [products, query, activeCategory, onlyReady, sortBy, favoriteSet]);

  const readyCount = useMemo(
    () => products.filter((p) => p.stock > 0).length,
    [products]
  );

  const resetFilters = () => {
    setQuery('');
    onCategoryChange('Semua');
    onOnlyReadyChange(false);
    setSortBy('default');
  };

  return (
    <section id="katalog" aria-label="Katalog produk stok tersedia" className="space-y-5">
      {warning && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:text-sm"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{warning}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 transition hover:bg-amber-100 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Coba Lagi
          </button>
        </div>
      )}

      {/* Clean search, filter & sort toolbar */}
      <div className="space-y-3 border-b border-[#E2E5EB] pb-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#132232] sm:text-xl">
              {activeCategory === 'Favorit' ? 'Produk Favorit Anda' : 'Etalase Stok Tersedia'}
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6675] tabular-nums">
              {filteredProducts.length} dari {products.length} produk
              <span className="mx-1.5" aria-hidden="true">·</span>
              {readyCount} siap dipesan
            </p>
          </div>

          <div className="flex flex-1 flex-col gap-2 sm:max-w-xl sm:flex-row sm:items-center sm:justify-end">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari beras, minyak, SKU..."
                aria-label="Cari produk"
                className="w-full rounded-xl border border-[#D7DCE5] bg-white py-2.5 pl-9 pr-9 text-sm text-[#132232] placeholder:text-[#788496] focus:border-[#1B5E20] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#647080] hover:bg-slate-100 hover:text-[#132232]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <label className="relative inline-flex items-center sm:w-44 sm:shrink-0">
              <SlidersHorizontal
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#647080]"
                aria-hidden="true"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Urutkan produk"
                className="w-full appearance-none rounded-xl border border-[#D7DCE5] bg-white py-2.5 pl-9 pr-7 text-sm font-medium text-[#132232] focus:border-[#1B5E20] focus:outline-none"
              >
                <option value="default">Stok Tersedia</option>
                <option value="price_asc">Harga Termurah</option>
                <option value="price_desc">Harga Termahal</option>
                <option value="name_asc">Nama A–Z</option>
                <option value="stock_desc">Stok Terbanyak</option>
              </select>
            </label>
          </div>
        </div>

        {/* Category segmented controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EAECEF] p-1">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#132232] shadow-xs'
                      : 'text-[#556171] hover:text-[#132232]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onCategoryChange('Favorit')}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                activeCategory === 'Favorit'
                  ? 'bg-white text-[#132232] shadow-xs'
                  : 'text-[#556171] hover:text-[#132232]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${activeCategory === 'Favorit' || favorites.length > 0 ? 'text-red-500' : ''}`}
                aria-hidden="true"
              />
              Favorit{favorites.length > 0 ? ` (${favorites.length})` : ''}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#2D3B4D] whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyReady}
                onChange={(e) => onOnlyReadyChange(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD2DC] accent-[#1B5E20]"
              />
              <span>Hanya yang Tersedia</span>
            </label>

            {(query || activeCategory !== 'Semua' || onlyReady || sortBy !== 'default') && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#556171] underline underline-offset-2 hover:text-[#132232] whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Loading skeletons */}
      {isLoading && products.length === 0 ? (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {Array.from({length: 8}).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-2xl bg-white p-3 shadow-xs">
              <div className="aspect-[4/3] animate-pulse rounded-xl bg-slate-200" />
              <div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-5 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-10 w-full animate-pulse rounded-xl bg-slate-200" />
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-white px-6 py-14 text-center shadow-xs">
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
            style={{backgroundColor: `${accentColor}22`, color: themeColor}}
          >
            {activeCategory === 'Favorit' ? (
              <Heart className="h-6 w-6" aria-hidden="true" />
            ) : (
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <h3 className="text-base font-bold text-[#132232]">
            {activeCategory === 'Favorit'
              ? 'Belum ada produk favorit'
              : products.length === 0
                ? 'Katalog belum tersedia'
                : 'Produk tidak ditemukan'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-[#556171]">
            {activeCategory === 'Favorit'
              ? 'Ketuk ikon hati pada produk yang sering Anda beli agar mudah ditemukan kapan saja.'
              : products.length === 0
                ? 'Tekan Segarkan untuk memuat stok tersedia terbaru dari KDKMP Desa Gintangan.'
                : 'Coba ubah kata kunci pencarian, kategori, atau matikan filter Hanya yang Tersedia.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {(products.length > 0 || activeCategory === 'Favorit') && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-[#D7DCE5] bg-white px-4 py-2 text-sm font-semibold text-[#132232] hover:bg-slate-50"
              >
                Lihat Semua Produk
              </button>
            )}
            {activeCategory !== 'Favorit' && (
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition hover:opacity-95"
                style={{backgroundColor: themeColor}}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Segarkan Stok
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {filteredProducts.map((product) => {
            const qtyInCart = cartQtyMap.get(product.id) || 0;
            const outOfStock = product.stock <= 0;
            const reachedMax = qtyInCart >= product.stock;
            const isFav = favoriteSet.has(product.id);
            const resolved = resolveProductPhoto(product, imageOverrides);

            const stockText =
              product.stock <= 0
                ? 'Habis'
                : product.stock <= 5
                  ? `Sisa ${product.stock}`
                  : `Tersedia · ${product.stock}`;

            return (
              <article
                key={product.id}
                className={`group flex flex-col overflow-hidden rounded-2xl bg-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  outOfStock ? 'opacity-80' : ''
                }`}
              >
                {/* Studio product photo (clickable for detail modal) */}
                <div className="relative aspect-[4/3] overflow-hidden bg-[#F1F4F0]">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    aria-label={`Lihat detail ${product.name}`}
                    className="block h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <ProductThumb
                      photoUrl={resolved.url}
                      name={product.name}
                      category={product.category}
                    />
                  </button>

                  {/* Favorite toggle */}
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-pressed={isFav}
                    aria-label={isFav ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
                    className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-xs transition ${
                      isFav
                        ? 'bg-white text-red-600'
                        : 'bg-white/85 text-[#556171] hover:bg-white hover:text-red-500'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {/* Admin-only quick edit image shortcut */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onEditImage(product.id)}
                      aria-label={`Ubah foto ${product.name}`}
                      title="Ubah foto produk (Admin)"
                      className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-[#132232]/80 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition hover:bg-[#132232]"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Foto</span>
                    </button>
                  )}
                </div>

                {/* Clean card body with unboxed metadata */}
                <div className="flex flex-1 flex-col p-3 sm:p-4">
                  <p className="truncate text-[11px] text-[#647080]">
                    {product.category}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        product.stock <= 0
                          ? 'text-red-700'
                          : product.stock <= 5
                            ? 'text-amber-800'
                            : 'text-emerald-800'
                      }`}
                    >
                      {stockText}
                    </span>
                  </p>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="mt-1 line-clamp-2 min-h-[2.5rem] text-left text-sm font-semibold leading-snug text-[#132232] transition hover:text-[#1B5E20] sm:text-[15px]"
                  >
                    {product.name}
                  </button>

                  <div className="mt-auto pt-3">
                    <div className="flex items-baseline justify-between gap-1">
                      <p
                        className="text-base font-bold tabular-nums tracking-tight sm:text-[17px]"
                        style={{color: themeColor}}
                      >
                        {formatRp(product.price)}
                      </p>
                      <span className="text-[11px] text-[#647080]">/ {product.unit}</span>
                    </div>

                    <div className="mt-3">
                      {qtyInCart > 0 ? (
                        <div className="flex items-center justify-between gap-1 rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] p-1">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, qtyInCart - 1)}
                            aria-label={`Kurangi ${product.name}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#132232] shadow-xs transition hover:bg-slate-100"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span
                            className="min-w-[2rem] text-center text-sm font-bold tabular-nums text-[#132232]"
                            aria-label={`Jumlah ${qtyInCart}`}
                          >
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            disabled={reachedMax}
                            onClick={() => onUpdateQty(product.id, qtyInCart + 1)}
                            aria-label={`Tambah ${product.name}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                            style={{backgroundColor: themeColor}}
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onAdd(product)}
                          className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition sm:text-sm whitespace-nowrap ${
                            outOfStock
                              ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                              : 'text-white hover:opacity-95 active:scale-[0.99]'
                          }`}
                          style={outOfStock ? undefined : {backgroundColor: themeColor}}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          {outOfStock ? 'Stok Habis' : 'Tambah'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
