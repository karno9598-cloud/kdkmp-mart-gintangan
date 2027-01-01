import {useEffect, useState} from 'react';
import {Heart, Minus, Plus, ShoppingBag, X} from 'lucide-react';
import {formatRupiah, getProductTypeLabel, type Product} from '../config/store';
import {useScrollLock} from '../hooks/useScrollLock';
import {ProductMedia} from './ProductMedia';

interface ProductDetailDrawerProps {
  product: Product | null;
  qtyInCart: number;
  themeColor: string;
  minDeliveryAmount?: number;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number) => void;
}

export function ProductDetailDrawer({
  product,
  qtyInCart,
  themeColor,
  minDeliveryAmount = 100000,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onAddToCart,
}: ProductDetailDrawerProps) {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

  useScrollLock(Boolean(product));

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [product, onClose]);

  if (!product) return null;

  const remainingStock = Math.max(0, product.stok_tersedia - qtyInCart);
  const isOutOfStock = product.stok_tersedia <= 0;
  const maxReached = !isOutOfStock && remainingStock === 0;

  const handleConfirm = () => {
    if (remainingStock <= 0) return;
    onAddToCart(product, Math.min(qty, remainingStock));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-drawer-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:max-w-lg md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle on mobile */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#D8DCD4] md:hidden" />

        {onToggleFavorite ? (
          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className="absolute left-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#132232] shadow-sm backdrop-blur-sm transition hover:bg-white"
          >
            <Heart
              className={`h-5 w-5 ${isFavorite ? 'fill-[#C62828] text-[#C62828]' : ''}`}
            />
          </button>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail produk"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#132232] shadow-sm backdrop-blur-sm transition hover:bg-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="overflow-y-auto">
          <div className="aspect-[4/3] w-full overflow-hidden bg-[#EEF1EC]">
            <ProductMedia product={product} eager />
          </div>

          <div className="p-5 pb-6 md:p-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#556171]">
              <span
                style={product.jenis_barang === 'SUBSIDI' ? {color: '#1B5E20'} : undefined}
                className={product.jenis_barang === 'SUBSIDI' ? 'font-semibold' : undefined}
              >
                {getProductTypeLabel(product.jenis_barang)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.kategori}</span>
              <span aria-hidden="true">·</span>
              <span>Satuan {product.satuan}</span>
              {product.kode_produk ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{product.kode_produk}</span>
                </>
              ) : null}
            </div>

            <h2
              id="detail-drawer-title"
              className="mt-1.5 font-display text-xl font-bold leading-snug text-[#132232]"
            >
              {product.nama}
            </h2>

            <div className="mt-2 flex items-baseline justify-between gap-4 border-b border-[#E2E5EB] pb-4">
              <p
                className="font-display text-2xl font-bold tabular-nums"
                style={{color: themeColor}}
              >
                {formatRupiah(product.harga)}
              </p>
              <span
                className={`text-sm font-medium tabular-nums ${
                  isOutOfStock
                    ? 'text-[#B3261E]'
                    : product.stok_tersedia <= 5
                      ? 'text-[#9A6700]'
                      : 'text-[#3C4B3E]'
                }`}
              >
                {isOutOfStock ? 'Stok habis' : `Stok tersedia: ${product.stok_tersedia}`}
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#3C4A5C]">
              {product.deskripsi_singkat || 'Produk tersedia di toko koperasi untuk pemesanan langsung via WhatsApp.'}
            </p>

            <p className="mt-3 rounded-xl border border-[#E2E5EB] bg-[#F6F7F9] px-3.5 py-2.5 text-xs leading-relaxed text-[#3C4A5C]">
              {product.jenis_barang === 'SUBSIDI'
                ? 'Khusus barang subsidi: bisa diantar dengan gratis ongkir tanpa minimal belanja.'
                : `Pengantaran ke rumah minimal ${formatRupiah(minDeliveryAmount)} (gabungan Non-Subsidi & UMKM), ongkir mengikuti jarak tempuh.`}
            </p>

            {qtyInCart > 0 && !isOutOfStock ? (
              <p className="mt-3 text-xs font-medium text-[#556171] tabular-nums">
                Sudah ada {qtyInCart} di keranjang (sisa yang bisa ditambah: {remainingStock}).
              </p>
            ) : null}
          </div>
        </div>

        <div className="pb-safe flex items-center gap-3 border-t border-[#E2E5EB] bg-white px-5 pt-3.5 md:px-6 md:pb-4">
          <div className="flex h-12 shrink-0 items-center rounded-xl border border-[#DCE0D8] bg-[#F7F8F5]">
            <button
              type="button"
              disabled={remainingStock <= 0 || qty <= 1}
              onClick={() => setQty((prev) => Math.max(1, prev - 1))}
              aria-label="Kurangi jumlah"
              className="flex h-12 w-11 items-center justify-center text-[#132232] disabled:opacity-35"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[2.25rem] text-center text-sm font-semibold tabular-nums text-[#132232]">
              {remainingStock > 0 ? qty : 0}
            </span>
            <button
              type="button"
              disabled={remainingStock <= 0 || qty >= remainingStock}
              onClick={() => setQty((prev) => Math.min(remainingStock, prev + 1))}
              aria-label="Tambah jumlah"
              className="flex h-12 w-11 items-center justify-center text-[#132232] disabled:opacity-35"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={isOutOfStock || maxReached}
            onClick={handleConfirm}
            style={{backgroundColor: isOutOfStock || maxReached ? '#CBD0C8' : themeColor}}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition active:scale-[0.99] disabled:cursor-not-allowed"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {isOutOfStock
                ? 'Stok Habis'
                : maxReached
                  ? 'Batas Stok Tercapai'
                  : `Tambah · ${formatRupiah(product.harga * qty)}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
