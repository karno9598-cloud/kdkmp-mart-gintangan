import {useEffect, useState, type FormEvent} from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  Settings,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildShareStoreLink,
  formatRupiah,
  getProductTypeLabel,
  type Product,
  type ProductType,
  type StoreConfig,
} from '../config/store';
import {formatDistanceKm} from '../lib/locationService';
import {copyTextSafely} from '../lib/orderService';
import {useScrollLock} from '../hooks/useScrollLock';
import {
  hashPin,
  writeAdminPinHash,
  type OrderStatus,
  type StoredOrderRecord,
} from '../lib/roleStore';

interface AdminPanelDrawerProps {
  isOpen: boolean;
  config: StoreConfig;
  products: Product[];
  orders: StoredOrderRecord[];
  memberCount: number;
  hasOverrides: boolean;
  onClose: () => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onPatchProduct: (productId: string, patch: Partial<Product>) => void;
  onAddProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onResetOverrides: () => void;
  onOpenSetup: () => void;
  onLogout: () => void;
}

type AdminTab = 'orders' | 'products' | 'store';

const STATUS_OPTIONS: Array<{value: OrderStatus; label: string}> = [
  {value: 'BARU', label: 'Baru'},
  {value: 'DIPROSES', label: 'Diproses'},
  {value: 'SELESAI', label: 'Selesai'},
  {value: 'DIBATALKAN', label: 'Batal'},
];

export function AdminPanelDrawer({
  isOpen,
  config,
  products,
  orders,
  memberCount,
  hasOverrides,
  onClose,
  onUpdateOrderStatus,
  onPatchProduct,
  onAddProduct,
  onDeleteProduct,
  onResetOverrides,
  onOpenSetup,
  onLogout,
}: AdminPanelDrawerProps) {
  const [tab, setTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<'ALL' | OrderStatus>('ALL');

  // New product form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<ProductType>('NON_SUBSIDI');
  const [newCategory, setNewCategory] = useState('Sembako');
  const [newPrice, setNewPrice] = useState('');
  const [newUnit, setNewUnit] = useState('pcs');
  const [newStock, setNewStock] = useState('10');
  const [newDesc, setNewDesc] = useState('');

  // Change PIN form
  const [nextPin, setNextPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setPinMsg('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredOrders =
    orderFilter === 'ALL' ? orders : orders.filter((rec) => rec.status === orderFilter);

  const openOrderCount = orders.filter(
    (rec) => rec.status === 'BARU' || rec.status === 'DIPROSES'
  ).length;

  const handleExportCatalogJson = () => {
    const clean = products.map(({illustrationKey: _ill, ...rest}) => rest);
    const blob = new Blob([JSON.stringify({tenantId: config.tenantId, products: clean}, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalog.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleCreateProduct = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const price = Math.max(0, Math.round(Number(newPrice) || 0));
    const stock = Math.max(0, Math.floor(Number(newStock) || 0));
    if (!cleanName || price <= 0) return;

    const id = `ADM-${Date.now().toString(36).toUpperCase()}`;
    onAddProduct({
      id,
      kode_produk: id.slice(-6),
      nama: cleanName,
      kategori: newCategory.trim() || 'Umum',
      jenis_barang: newType,
      harga: price,
      satuan: newUnit.trim() || 'pcs',
      stok_tersedia: stock,
      deskripsi_singkat: newDesc.trim() || 'Produk lokal pilihan tersedia di toko.',
      foto_url: '',
      illustrationKey: 'default',
      aktif: true,
    });

    setNewName('');
    setNewType('NON_SUBSIDI');
    setNewPrice('');
    setNewStock('10');
    setNewDesc('');
    setShowAddForm(false);
  };

  const handleUpdatePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(nextPin.trim())) {
      setPinMsg('PIN harus 4–6 digit angka.');
      return;
    }
    const nextHash = await hashPin(nextPin.trim(), `${config.tenantId}:admin`);
    writeAdminPinHash(config.tenantId, nextHash);
    setNextPin('');
    setPinMsg('PIN Admin berhasil diperbarui.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
      onClick={onClose}
    >
      <div
        className="flex h-dvh w-full max-w-lg flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5">
          <div>
            <h2 id="admin-panel-title" className="font-display text-base font-bold text-[#132232]">
              Panel Admin Toko
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel admin"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#3F4A41] hover:bg-[#F1F3EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid shrink-0 grid-cols-3 border-b border-[#E2E5EB] bg-[#FAFBF8] px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            style={
              tab === 'orders'
                ? {borderColor: config.themeColor, color: config.themeColor}
                : undefined
            }
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'orders' ? '' : 'border-transparent text-[#556171] hover:text-[#132232]'
            }`}
          >
            Pesanan ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('products')}
            style={
              tab === 'products'
                ? {borderColor: config.themeColor, color: config.themeColor}
                : undefined
            }
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'products' ? '' : 'border-transparent text-[#556171] hover:text-[#132232]'
            }`}
          >
            Produk ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('store')}
            style={
              tab === 'store'
                ? {borderColor: config.themeColor, color: config.themeColor}
                : undefined
            }
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'store' ? '' : 'border-transparent text-[#556171] hover:text-[#132232]'
            }`}
          >
            Toko
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'orders' ? (
            <div>
              {/* Filter strip */}
              <div className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['ALL', 'BARU', 'DIPROSES', 'SELESAI', 'DIBATALKAN'] as const).map((status) => {
                  const active = orderFilter === status;
                  const label = status === 'ALL' ? 'Semua' : STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setOrderFilter(status)}
                      style={
                        active
                          ? {backgroundColor: config.themeColor, borderColor: config.themeColor}
                          : undefined
                      }
                      className={`h-8 shrink-0 rounded-lg border px-3 text-[11px] font-semibold transition whitespace-nowrap ${
                        active
                          ? 'text-white'
                          : 'border-[#D7DCE5] bg-white text-[#556171] hover:text-[#132232]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5EB] bg-[#F8F9F6] px-5 py-12 text-center">
                  <p className="font-display text-sm font-bold text-[#132232]">
                    Belum ada pesanan di daftar ini
                  </p>
                  <p className="mt-1 text-xs text-[#556171]">
                    Pesanan yang masuk dari perangkat ini akan tampil otomatis dengan status dan
                    tautan ShareLoc.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((rec) => {
                    const buyerWaUrl = rec.order.no_wa
                      ? `https://wa.me/${rec.order.no_wa}?text=${encodeURIComponent(
                          `Halo ${rec.order.nama_pembeli}, pesanan ${rec.order.order_id} di ${config.storeName} saat ini berstatus ${rec.status}.`
                        )}`
                      : null;

                    return (
                      <article
                        key={rec.order.order_id}
                        className="rounded-2xl border border-[#E2E5EB] bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold tabular-nums text-[#132232]">
                              {rec.order.order_id}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-[#2A332C]">
                              {rec.order.nama_pembeli} ·{' '}
                              <span className="font-normal text-[#556171]">
                                {rec.role === 'user' ? 'User' : 'Pembeli'}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#616C62] tabular-nums">
                              +{rec.order.no_wa || '-'} ·{' '}
                              {rec.order.metode === 'ANTAR' ? 'Antar' : 'Ambil di Toko'}
                              {rec.syncStatus === 'timeout_or_error' ? (
                                <span className="ml-1.5 font-semibold text-[#9A6700]">
                                  · Menunggu sinyal Sheets
                                </span>
                              ) : null}
                            </p>
                          </div>

                          <select
                            value={rec.status}
                            onChange={(e) =>
                              onUpdateOrderStatus(rec.order.order_id, e.target.value as OrderStatus)
                            }
                            aria-label={`Ubah status ${rec.order.order_id}`}
                            className="h-8 rounded-lg border border-[#D7DCE5] bg-[#F6F7F9] px-2 text-[11px] font-semibold text-[#132232] focus:border-[#C81D25] focus:outline-none"
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {rec.order.alamat_catatan ? (
                          <p className="mt-2 rounded-lg bg-[#F6F7F9] px-3 py-1.5 text-[11px] text-[#3F4A41]">
                            {rec.order.alamat_catatan}
                          </p>
                        ) : null}

                        <ul className="mt-2.5 space-y-1 border-t border-[#EBEDE8] pt-2 text-xs text-[#3F4A41]">
                          {rec.order.items.map((item) => (
                            <li key={item.id} className="flex justify-between gap-2">
                              <span className="truncate">
                                {item.nama} × {item.qty}
                                {item.jenis_barang ? (
                                  <span className="ml-1 text-[10px] text-[#6B756C]">
                                    ({getProductTypeLabel(item.jenis_barang)})
                                  </span>
                                ) : null}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {formatRupiah(item.subtotal)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EBEDE8] pt-2.5">
                          <div>
                            <span
                              className="block font-display text-sm font-bold tabular-nums"
                              style={{color: config.themeColor}}
                            >
                              {formatRupiah(rec.order.total_harga)}
                            </span>
                            {rec.order.metode === 'ANTAR' ? (
                              <span className="block text-[10px] text-[#556171] tabular-nums">
                                {rec.order.aturan_ongkir
                                  ?.toLowerCase()
                                  .includes('khusus barang subsidi') &&
                                (rec.order.ongkir ?? 0) === 0
                                  ? 'Khusus Subsidi · Gratis ongkir antar'
                                  : typeof rec.order.jarak_km === 'number'
                                    ? `Jarak ${formatDistanceKm(rec.order.jarak_km)} · Ongkir ${
                                        rec.order.ongkir && rec.order.ongkir > 0
                                          ? formatRupiah(rec.order.ongkir)
                                          : 'Gratis'
                                      }`
                                    : rec.order.aturan_ongkir || 'Ongkir sesuai jarak'}
                              </span>
                            ) : (
                              <span className="block text-[10px] text-[#556171]">
                                Ambil di toko · Gratis ongkir
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {rec.order.shareloc ? (
                              <a
                                href={rec.order.shareloc.maps_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D7DCE5] px-2.5 text-[11px] font-semibold text-[#132232] hover:bg-[#F6F7F9]"
                              >
                                <MapPin className="h-3 w-3" />
                                <span>ShareLoc</span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                              </a>
                            ) : null}
                            {buyerWaUrl ? (
                              <a
                                href={buyerWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{backgroundColor: config.themeColor}}
                                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white"
                              >
                                <MessageCircle className="h-3 w-3" />
                                <span>Hubungi WA</span>
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === 'products' ? (
            <div>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  style={{backgroundColor: config.themeColor}}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showAddForm ? 'Tutup Form' : 'Tambah Produk'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCatalogJson}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs font-semibold text-[#132232] hover:bg-[#F6F7F9]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor catalog.json</span>
                </button>
                {hasOverrides ? (
                  <button
                    type="button"
                    onClick={onResetOverrides}
                    className="ml-auto inline-flex h-9 items-center gap-1 text-xs font-medium text-[#556171] hover:text-[#132232]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                ) : null}
              </div>

              <p className="mb-3 text-[11px] leading-relaxed text-[#616C62]">
                Perubahan tersimpan langsung di toko lokal ini. Ekspor <strong>catalog.json</strong>{' '}
                lalu unggah ke GitHub/Cloudflare Pages gratis agar tampil untuk semua pembeli tanpa
                membebani kuota GAS.
              </p>

              {showAddForm ? (
                <form
                  onSubmit={handleCreateProduct}
                  className="mb-4 space-y-2.5 rounded-2xl border border-[#D7DCE5] bg-[#F8F9F6] p-4"
                >
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nama produk baru"
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs focus:border-[#C81D25] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as ProductType)}
                      aria-label="Jenis barang"
                      className="h-10 rounded-xl border border-[#D7DCE5] bg-white px-2.5 text-xs font-medium text-[#132232] focus:border-[#C81D25] focus:outline-none"
                    >
                      <option value="NON_SUBSIDI">Non-Subsidi</option>
                      <option value="SUBSIDI">Subsidi (Gratis Antar)</option>
                      <option value="UMKM">UMKM</option>
                    </select>
                    <input
                      type="text"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      placeholder="Kategori"
                      className="h-10 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs focus:border-[#C81D25] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="Satuan (misal: kg, tabung 3kg, liter)"
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs focus:border-[#C81D25] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      required
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      placeholder="Harga (Rp)"
                      className="h-10 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs tabular-nums focus:border-[#C81D25] focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      placeholder="Stok"
                      className="h-10 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs tabular-nums focus:border-[#C81D25] focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Deskripsi singkat produk..."
                    className="w-full rounded-xl border border-[#D7DCE5] bg-white px-3 py-2 text-xs focus:border-[#C81D25] focus:outline-none"
                  />
                  <button
                    type="submit"
                    style={{backgroundColor: config.themeColor}}
                    className="h-10 w-full rounded-xl text-xs font-semibold text-white"
                  >
                    Simpan Produk
                  </button>
                </form>
              ) : null}

              <div className="divide-y divide-[#EBEDE8]">
                {products.map((product) => (
                  <div key={product.id} className="space-y-2 py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#132232]">
                          {product.nama}
                        </p>
                        <p className="text-[11px] text-[#616C62]">
                          {getProductTypeLabel(product.jenis_barang)} · {product.kategori} ·{' '}
                          {product.satuan}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product.id)}
                        aria-label={`Hapus ${product.nama}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#747E75] hover:bg-[#F7F1F0] hover:text-[#B3261E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <label className="text-[10px] text-[#616C62]">
                        Jenis
                        <select
                          value={product.jenis_barang}
                          onChange={(e) =>
                            onPatchProduct(product.id, {
                              jenis_barang: e.target.value as ProductType,
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#D7DCE5] bg-white px-1.5 text-[11px] text-[#132232]"
                        >
                          <option value="NON_SUBSIDI">Non-Subsidi</option>
                          <option value="SUBSIDI">Subsidi</option>
                          <option value="UMKM">UMKM</option>
                        </select>
                      </label>
                      <label className="text-[10px] text-[#616C62]">
                        Harga
                        <input
                          type="number"
                          min={0}
                          value={product.harga}
                          onChange={(e) =>
                            onPatchProduct(product.id, {
                              harga: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#D7DCE5] px-2 text-xs tabular-nums text-[#132232]"
                        />
                      </label>
                      <label className="text-[10px] text-[#616C62]">
                        Stok
                        <input
                          type="number"
                          min={0}
                          value={product.stok_tersedia}
                          onChange={(e) =>
                            onPatchProduct(product.id, {
                              stok_tersedia: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#D7DCE5] px-2 text-xs tabular-nums text-[#132232]"
                        />
                      </label>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() =>
                            onPatchProduct(product.id, {
                              stok_tersedia: product.stok_tersedia > 0 ? 0 : 10,
                            })
                          }
                          className={`h-8 w-full rounded-lg border text-[11px] font-semibold transition ${
                            product.stok_tersedia > 0
                              ? 'border-[#C9DFCA] bg-[#F1F8F1] text-[#1B5E20]'
                              : 'border-[#EBCACA] bg-[#FDF3F3] text-[#B3261E]'
                          }`}
                        >
                          {product.stok_tersedia > 0 ? 'Tersedia' : 'Habis'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Quiet overview metrics */}
              <div className="grid grid-cols-3 divide-x divide-[#E3E6DE] rounded-2xl border border-[#E2E5EB] bg-[#F8F9F6] py-4 text-center">
                <div>
                  <p className="font-display text-lg font-bold tabular-nums text-[#132232]">
                    {products.length}
                  </p>
                  <p className="text-[11px] text-[#556171]">Produk</p>
                </div>
                <div>
                  <p
                    className="font-display text-lg font-bold tabular-nums"
                    style={{color: config.themeColor}}
                  >
                    {openOrderCount}
                  </p>
                  <p className="text-[11px] text-[#556171]">Order Aktif</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold tabular-nums text-[#132232]">
                    {memberCount}
                  </p>
                  <p className="text-[11px] text-[#556171]">Akun User</p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2E5EB] p-4">
                <p className="font-display text-sm font-bold text-[#132232]">
                  Lokasi Marketplace &amp; Tarif Ongkir
                </p>
                <div className="mt-2.5 space-y-1.5 text-xs text-[#3F4A41]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#556171]">Titik Toko (GPS)</span>
                    {config.storeLat !== null && config.storeLng !== null ? (
                      <a
                        href={`https://www.google.com/maps?q=${config.storeLat},${config.storeLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-[#1B5E20] underline underline-offset-2"
                      >
                        <span>
                          {config.storeLat.toFixed(4)}, {config.storeLng.toFixed(4)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="font-medium text-[#9A6700]">Belum diatur</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#556171]">Gratis ongkir</span>
                    <span className="font-semibold tabular-nums">
                      s/d {formatDistanceKm(config.freeDeliveryRadiusKm)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#556171]">Tarif antar</span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(config.shippingBaseFee)} +{' '}
                      {formatRupiah(config.shippingPerKm)}/km
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#556171]">Min. antar Non-Subsidi/UMKM</span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(config.minDeliveryAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#556171]">WhatsApp Admin</span>
                    <span className="font-semibold tabular-nums">
                      {config.whatsappAdmin ? `+${config.whatsappAdmin}` : 'Belum diisi'}
                    </span>
                  </div>
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-[#616C62]">
                  Perhitungan jarak &amp; estimasi ongkir berjalan 100% gratis langsung di aplikasi
                  (GPS + rumus Haversine, tanpa API peta berbayar).
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSetup();
                    }}
                    style={{backgroundColor: config.themeColor}}
                    className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Atur Lokasi, Ongkir &amp; Profil Toko</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const shareUrl = buildShareStoreLink(config);
                      void copyTextSafely(shareUrl).then((ok) => {
                        if (ok) {
                          setCopiedShareLink(true);
                          window.setTimeout(() => setCopiedShareLink(false), 2200);
                        }
                      });
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3.5 text-xs font-semibold text-[#132232] hover:bg-[#F6F7F9]"
                  >
                    {copiedShareLink ? (
                      <Check className="h-3.5 w-3.5 text-[#1B5E20]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedShareLink ? 'Link Toko Disalin' : 'Salin Link Toko Warga'}</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Belanja sembako & produk UMKM ${config.storeName} mudah lewat HP:\n${buildShareStoreLink(config)}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#C9DFCA] bg-[#F1F8F1] px-3.5 text-xs font-semibold text-[#1B5E20] hover:bg-[#E7F3E7]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Kirim ke Grup WA</span>
                  </a>
                </div>
              </div>

              <form onSubmit={handleUpdatePin} className="rounded-2xl border border-[#E2E5EB] p-4">
                <p className="font-display text-sm font-bold text-[#132232]">Ubah PIN Admin</p>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={nextPin}
                    onChange={(e) => setNextPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN baru (4–6 digit)"
                    className="h-10 flex-1 rounded-xl border border-[#D7DCE5] px-3 font-mono text-xs tracking-widest focus:border-[#C81D25] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] px-4 text-xs font-semibold text-[#132232] hover:bg-[#EBEEE8]"
                  >
                    Simpan
                  </button>
                </div>
                {pinMsg ? <p className="mt-2 text-xs font-medium text-[#1B5E20]">{pinMsg}</p> : null}
              </form>
            </div>
          )}
        </div>

        <div className="pb-safe shrink-0 border-t border-[#E3E6DE] bg-white px-5 pt-3">
          <button
            type="button"
            onClick={() => {
              onLogout();
              onClose();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#DCE0D8] bg-[#F5F6F2] text-xs font-semibold text-[#141915] hover:bg-[#EBEEE8]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar ke Mode Pembeli</span>
          </button>
        </div>
      </div>
    </div>
  );
}
