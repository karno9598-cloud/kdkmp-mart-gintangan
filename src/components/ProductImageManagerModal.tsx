import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Image as ImageIcon,
  Link2,
  Loader2,
  Package,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import {
  compressImageFileToDataUrl,
  isValidProductImageValue,
} from '../lib/accessStore';
import type {MartSettings} from '../config/martConfig';
import type {MartProduct} from '../lib/bridgeApi';
import {PRODUCT_IMAGE_PRESETS, resolveProductPhoto} from '../lib/defaultImages';
import {formatRp} from '../lib/format';

interface ProductImageManagerModalProps {
  open: boolean;
  products: MartProduct[];
  settings?: MartSettings;
  imageOverrides: Record<string, string>;
  initialProductId?: string | null;
  themeColor: string;
  onClose: () => void;
  onSetOverride: (productId: string, url: string) => boolean | void;
  onRemoveOverride: (productId: string) => void;
  onClearAllOverrides: () => void;
}

const SOURCE_LABELS = {
  admin: 'Foto Kustom Admin',
  server: 'Foto dari Server',
  preset: 'Preset Otomatis',
  none: 'Belum ada foto',
} as const;

export function ProductImageManagerModal({
  open,
  products,
  imageOverrides,
  initialProductId,
  themeColor,
  onClose,
  onSetOverride,
  onRemoveOverride,
  onClearAllOverrides,
}: ProductImageManagerModalProps) {
  useScrollLock(open);

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setUrlDraft('');
    setQuery('');
    if (initialProductId && products.some((p) => p.id === initialProductId)) {
      setSelectedId(initialProductId);
    } else if (products.length > 0) {
      setSelectedId(products[0].id);
    } else {
      setSelectedId(null);
    }
  }, [open, initialProductId, products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, query]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedId) || filteredProducts[0] || null,
    [products, filteredProducts, selectedId]
  );

  useEffect(() => {
    if (!activeProduct) return;
    const currentOverride = imageOverrides[activeProduct.id] || '';
    setUrlDraft(currentOverride.startsWith('https://') ? currentOverride : '');
  }, [activeProduct, imageOverrides]);

  if (!open) return null;

  const overrideCount = Object.keys(imageOverrides).length;

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeProduct) return;

    setUploading(true);
    setFeedback(null);
    const res = await compressImageFileToDataUrl(file);
    setUploading(false);

    if (!res.ok || !res.dataUrl) {
      setFeedback({kind: 'error', text: res.message || 'Gagal mengunggah gambar.'});
      return;
    }

    const saved = onSetOverride(activeProduct.id, res.dataUrl);
    if (saved === false) {
      setFeedback({
        kind: 'error',
        text: 'Penyimpanan browser penuh. Hapus sebagian foto upload lama atau pakai tautan https:// agar hemat memori.',
      });
      return;
    }
    setFeedback({
      kind: 'success',
      text: `Foto "${activeProduct.name}" tersimpan di perangkat ini. Untuk tampil di semua HP pembeli, gunakan tautan https:// atau simpan di server/Google Sheet.`,
    });
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    const clean = urlDraft.trim();
    if (!clean) {
      setFeedback({kind: 'error', text: 'Tempel tautan gambar https:// terlebih dahulu.'});
      return;
    }
    if (!isValidProductImageValue(clean) || !clean.startsWith('https://')) {
      setFeedback({
        kind: 'error',
        text: 'URL gambar harus menggunakan https:// yang valid.',
      });
      return;
    }
    const saved = onSetOverride(activeProduct.id, clean);
    if (saved === false) {
      setFeedback({
        kind: 'error',
        text: 'Penyimpanan browser penuh. Hapus sebagian foto kustom terlebih dahulu.',
      });
      return;
    }
    setFeedback({
      kind: 'success',
      text: `URL foto "${activeProduct.name}" diterapkan.`,
    });
  };

  const resolvedActive = activeProduct
    ? resolveProductPhoto(activeProduct, imageOverrides)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Kelola Gambar Produk (Khusus Admin)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{backgroundColor: themeColor}}
            >
              <ImageIcon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Kelola Gambar Produk</h2>
              <p className="text-xs text-[#556171]">
                Khusus Admin · {overrideCount} foto kustom tersimpan di perangkat ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengelola gambar"
            className="rounded-lg p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Main 2-column editor */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[290px_1fr] md:overflow-hidden">
          {/* Product list sidebar */}
          <aside className="flex flex-col border-b border-[#E2E5EB] bg-[#F8F9FB] md:min-h-0 md:border-b-0 md:border-r">
            <div className="p-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari produk..."
                  className="w-full rounded-lg border border-[#D7DCE5] bg-white py-2 pl-9 pr-3 text-xs text-[#132232] focus:border-[#1B5E20] focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto px-2 pb-2 md:max-h-none md:flex-1">
              {filteredProducts.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-[#647080]">
                  Produk tidak ditemukan.
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredProducts.map((product) => {
                    const resolved = resolveProductPhoto(product, imageOverrides);
                    const isSelected = activeProduct?.id === product.id;
                    return (
                      <li key={product.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(product.id);
                            setFeedback(null);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition ${
                            isSelected
                              ? 'bg-white text-[#132232] ring-1 ring-[#1B5E20]/30 shadow-xs'
                              : 'text-[#405062] hover:bg-white/70'
                          }`}
                        >
                          <div className="h-10 w-12 shrink-0 overflow-hidden rounded-md bg-[#EAECEF]">
                            {resolved.url ? (
                              <img
                                src={resolved.url}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#788496]">
                                <Package className="h-4 w-4" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-[#132232]">
                              {product.name}
                            </p>
                            <p className="truncate text-[11px] text-[#647080]">
                              {resolved.source === 'admin' ? 'Kustom Admin' : product.sku}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* Selected product editor */}
          <section className="flex-1 overflow-y-auto p-5">
            {!activeProduct || !resolvedActive ? (
              <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-[#647080]">
                Pilih produk di sebelah kiri untuk mengatur gambar.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#E2E5EB] bg-[#F1F4F0] sm:w-52 sm:shrink-0">
                    {resolvedActive.url ? (
                      <img
                        src={resolvedActive.url}
                        alt={activeProduct.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[#788496]">
                        <Package className="h-8 w-8" aria-hidden="true" />
                        <span className="text-xs">Belum ada foto</span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs text-[#647080]">
                      {activeProduct.category} · <span className="font-mono">{activeProduct.sku}</span>
                    </p>
                    <h3 className="text-lg font-bold text-[#132232]">{activeProduct.name}</h3>
                    <p className="text-sm font-bold tabular-nums" style={{color: themeColor}}>
                      {formatRp(activeProduct.price)} / {activeProduct.unit}
                    </p>
                    <p className="text-xs text-[#556171]">
                      Sumber foto saat ini:{' '}
                      <strong className="text-[#132232]">
                        {SOURCE_LABELS[resolvedActive.source]}
                      </strong>
                    </p>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadFile(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-60"
                        style={{backgroundColor: themeColor}}
                      >
                        {uploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Unggah Foto dari Perangkat
                      </button>

                      {resolvedActive.source === 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveOverride(activeProduct.id);
                            setFeedback({
                              kind: 'success',
                              text: `Foto "${activeProduct.name}" dikembalikan ke default.`,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#405062] hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset ke Default
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Preset gallery */}
                <div className="border-t border-[#EEF1F5] pt-4">
                  <p className="mb-2.5 text-xs font-bold text-[#2D3B4D]">
                    Atau pilih cepat dari foto studio siap pakai
                  </p>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                    {PRODUCT_IMAGE_PRESETS.map((preset) => {
                      const active = imageOverrides[activeProduct.id] === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            onSetOverride(activeProduct.id, preset.url);
                            setFeedback({
                              kind: 'success',
                              text: `Preset "${preset.label}" diterapkan untuk ${activeProduct.name}.`,
                            });
                          }}
                          className={`group overflow-hidden rounded-lg border text-left transition ${
                            active
                              ? 'border-[#1B5E20] ring-2 ring-[#1B5E20]/25'
                              : 'border-[#E2E5EB] hover:border-[#1B5E20]/50'
                          }`}
                        >
                          <div className="aspect-[4/3] overflow-hidden bg-[#F1F4F0]">
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          </div>
                          <p className="truncate px-1.5 py-1 text-[11px] font-medium text-[#2D3B4D]">
                            {preset.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Paste image URL */}
                <form onSubmit={handleApplyUrl} className="border-t border-[#EEF1F5] pt-4">
                  <label htmlFor="img-url-input" className="mb-1.5 block text-xs font-bold text-[#2D3B4D]">
                    Atau tempel URL gambar eksternal (https://)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Link2
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]"
                        aria-hidden="true"
                      />
                      <input
                        id="img-url-input"
                        type="url"
                        value={urlDraft}
                        onChange={(e) => setUrlDraft(e.target.value)}
                        placeholder="https://contoh.id/foto-produk.jpg"
                        className="w-full rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] py-2 pl-9 pr-3 text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg bg-[#132232] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Terapkan URL
                    </button>
                  </div>
                </form>

                {feedback && (
                  <p
                    role="status"
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      feedback.kind === 'error'
                        ? 'bg-red-50 text-red-800'
                        : 'bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <p className="text-[11px] leading-relaxed text-[#647080]">
                  Foto yang diunggah otomatis dikompres (maks. ~45 KB) agar ringan dan muat di sel Google Sheets. Perubahan langsung disinkronkan ke semua HP pembeli saat <code className="font-mono">updateImages</code>/<code className="font-mono">getImages</code> aktif di <code className="font-mono">Code.gs</code> atau server pusat, tanpa mengubah tabel stok &amp; transaksi utama.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <footer className="pb-safe flex shrink-0 items-center justify-between gap-2 border-t border-[#E2E5EB] bg-[#F8F9FB] px-5 pt-3">
          {overrideCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                onClearAllOverrides();
                setFeedback({
                  kind: 'success',
                  text: 'Semua foto kustom dikembalikan ke default.',
                });
              }}
              className="text-xs font-semibold text-red-700 hover:underline"
            >
              Reset Semua Foto ({overrideCount})
            </button>
          ) : (
            <span className="text-xs text-[#647080]">Siap digunakan</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-bold text-white hover:opacity-95"
            style={{backgroundColor: themeColor}}
          >
            Selesai
          </button>
        </footer>
      </div>
    </div>
  );
}
