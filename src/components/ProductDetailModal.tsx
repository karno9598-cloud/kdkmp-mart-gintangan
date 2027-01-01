import {useEffect, useState} from 'react';
import {
  Camera,
  Heart,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import type {MartProduct} from '../lib/bridgeApi';
import {resolveProductPhoto} from '../lib/defaultImages';
import {formatRp} from '../lib/format';

interface ProductDetailModalProps {
  product: MartProduct | null;
  qtyInCart: number;
  isFavorite: boolean;
  isAdmin: boolean;
  imageOverrides: Record<string, string>;
  themeColor: string;
  onClose: () => void;
  onAdd: (product: MartProduct) => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onToggleFavorite: (productId: string) => void;
  onEditImage: (productId: string) => void;
}

export function ProductDetailModal({
  product,
  qtyInCart,
  isFavorite,
  isAdmin,
  imageOverrides,
  themeColor,
  onClose,
  onAdd,
  onUpdateQty,
  onToggleFavorite,
  onEditImage,
}: ProductDetailModalProps) {
  useScrollLock(Boolean(product));
  const [imgFailed, setImgFailed] = useState(false);

  const resolved = product ? resolveProductPhoto(product, imageOverrides) : null;

  useEffect(() => {
    setImgFailed(false);
  }, [resolved?.url]);

  if (!product || !resolved) return null;

  const outOfStock = product.stock <= 0;
  const reachedMax = qtyInCart >= product.stock;

  const stockLabel =
    product.stock <= 0
      ? 'Habis'
      : product.stock <= 5
        ? `Sisa ${product.stock} ${product.unit}`
        : `Tersedia (${product.stock} ${product.unit})`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${product.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:grid sm:grid-cols-[1fr_1fr] sm:rounded-2xl">
        {/* Image area */}
        <div className="relative aspect-[4/3] w-full bg-[#F1F4F0] sm:aspect-auto sm:min-h-[340px]">
          {resolved.url && !imgFailed ? (
            <img
              src={resolved.url}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#647080]">
              <Package className="h-10 w-10" aria-hidden="true" />
              <span className="text-xs font-medium">{product.category}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail produk"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#132232] shadow-sm transition hover:bg-white sm:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditImage(product.id);
              }}
              className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-[#132232]/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-[#132232]"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Ganti Foto
            </button>
          )}
        </div>

        {/* Info & purchase module */}
        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#647080]">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail produk"
                className="hidden rounded-lg p-1 text-[#556171] hover:bg-slate-100 hover:text-[#132232] sm:block"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <h2 className="mt-2 text-xl font-bold leading-snug text-[#132232] text-balance">
              {product.name}
            </h2>

            <p
              className="mt-2 text-2xl font-extrabold tabular-nums"
              style={{color: themeColor}}
            >
              {formatRp(product.price)}
              <span className="ml-1 text-xs font-normal text-[#647080]">
                / {product.unit}
              </span>
            </p>

            <p
              className={`mt-2 text-xs font-semibold ${
                product.stock <= 0
                  ? 'text-red-700'
                  : product.stock <= 5
                    ? 'text-amber-800'
                    : 'text-emerald-800'
              }`}
            >
              Status stok: {stockLabel}
            </p>

            <div className="mt-4 border-t border-[#EEF1F5] pt-3.5 text-sm leading-relaxed text-[#405062]">
              {product.description ? (
                <p>{product.description}</p>
              ) : (
                <p>
                  Produk kebutuhan warga tersedia di stok live KDKMP Desa Gintangan. Pesanan dikonfirmasi melalui WhatsApp sebelum pembayaran.
                </p>
              )}
            </div>
          </div>

          <div className="pb-safe mt-6 space-y-2.5 sm:pb-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-pressed={isFavorite}
                aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                  isFavorite
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : 'border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                }`}
              >
                <Heart
                  className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {qtyInCart > 0 ? (
                <div className="flex h-11 flex-1 items-center justify-between gap-2 rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(product.id, qtyInCart - 1)}
                    aria-label={`Kurangi ${product.name}`}
                    className="flex h-8 w-9 items-center justify-center rounded-lg bg-white text-[#132232] ring-1 ring-[#E2E5EB]"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="text-sm font-bold tabular-nums text-[#132232]">
                    {qtyInCart} di keranjang
                  </span>
                  <button
                    type="button"
                    disabled={reachedMax}
                    onClick={() => onUpdateQty(product.id, qtyInCart + 1)}
                    aria-label={`Tambah ${product.name}`}
                    className="flex h-8 w-9 items-center justify-center rounded-lg text-white disabled:opacity-40"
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
                  className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                    outOfStock
                      ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                      : 'text-white hover:opacity-95'
                  }`}
                  style={outOfStock ? undefined : {backgroundColor: themeColor}}
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  {outOfStock ? 'Stok Habis' : 'Tambah ke Keranjang'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
