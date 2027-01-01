import {useEffect, useState, type FormEvent} from 'react';
import {
  ExternalLink,
  Heart,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {formatRupiah, type Product, type StoreConfig} from '../config/store';
import {useScrollLock} from '../hooks/useScrollLock';
import type {MemberAccount, OrderStatus, StoredOrderRecord} from '../lib/roleStore';
import {ProductMedia} from './ProductMedia';

interface UserPanelDrawerProps {
  isOpen: boolean;
  member: MemberAccount | null;
  orders: StoredOrderRecord[];
  products: Product[];
  config: StoreConfig;
  onClose: () => void;
  onUpdateProfile: (patch: {name: string; address: string}) => void;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onReorder: (order: StoredOrderRecord) => void;
  onLogout: () => void;
}

type UserTab = 'orders' | 'favorites' | 'profile';

function getOrderStatusMeta(status: OrderStatus): {label: string; cls: string} {
  if (status === 'DIPROSES') return {label: 'Diproses', cls: 'text-[#9A6700]'};
  if (status === 'SELESAI') return {label: 'Selesai', cls: 'text-[#1B5E20]'};
  if (status === 'DIBATALKAN') return {label: 'Dibatalkan', cls: 'text-[#B3261E]'};
  return {label: 'Menunggu konfirmasi', cls: 'text-[#485349]'};
}

export function UserPanelDrawer({
  isOpen,
  member,
  orders,
  products,
  config,
  onClose,
  onUpdateProfile,
  onToggleFavorite,
  onAddToCart,
  onReorder,
  onLogout,
}: UserPanelDrawerProps) {
  const [tab, setTab] = useState<UserTab>('orders');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useScrollLock(Boolean(isOpen && member));

  useEffect(() => {
    if (!isOpen || !member) return;
    setName(member.name);
    setAddress(member.address);
    setSavedNotice(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, member, onClose]);

  if (!isOpen || !member) return null;

  const memberOrders = orders.filter(
    (rec) => rec.memberId === member.id || rec.order.no_wa === member.phone
  );

  const favoriteProducts = products.filter((p) => member.favorites.includes(p.id));

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdateProfile({name: name.trim(), address: address.trim()});
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-panel-title"
      onClick={onClose}
    >
      <div
        className="flex h-dvh w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5">
          <div className="min-w-0">
            <h2
              id="user-panel-title"
              className="truncate font-display text-base font-bold text-[#132232]"
            >
              Halo, {member.name.split(' ')[0]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel akun"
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
            Pesanan ({memberOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('favorites')}
            style={
              tab === 'favorites'
                ? {borderColor: config.themeColor, color: config.themeColor}
                : undefined
            }
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'favorites' ? '' : 'border-transparent text-[#556171] hover:text-[#132232]'
            }`}
          >
            Favorit ({favoriteProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            style={
              tab === 'profile'
                ? {borderColor: config.themeColor, color: config.themeColor}
                : undefined
            }
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              tab === 'profile' ? '' : 'border-transparent text-[#556171] hover:text-[#132232]'
            }`}
          >
            Profil
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'orders' ? (
            memberOrders.length === 0 ? (
              <div className="py-14 text-center">
                <p className="font-display text-sm font-bold text-[#132232]">
                  Belum ada riwayat pesanan
                </p>
                <p className="mt-1 text-xs text-[#556171]">
                  Setiap pesanan Anda akan tercatat rapi di sini beserta tautan ShareLoc.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {memberOrders.map((rec) => {
                  const statusMeta = getOrderStatusMeta(rec.status);
                  return (
                    <article
                      key={rec.order.order_id}
                      className="rounded-2xl border border-[#E2E5EB] bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-semibold tabular-nums text-[#132232]">
                            {rec.order.order_id}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#616C62] tabular-nums">
                            {new Date(rec.order.tanggal).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {rec.order.metode === 'ANTAR' ? 'Antar' : 'Ambil di Toko'}
                          </p>
                        </div>
                        <span className={`text-[11px] font-semibold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <ul className="mt-3 space-y-1 border-t border-[#EBEDE8] pt-2.5 text-xs text-[#3F4A41]">
                        {rec.order.items.map((item) => (
                          <li key={item.id} className="flex justify-between gap-2">
                            <span className="truncate">
                              {item.nama} × {item.qty}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {formatRupiah(item.subtotal)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EBEDE8] pt-2.5">
                        <span
                          className="font-display text-sm font-bold tabular-nums"
                          style={{color: config.themeColor}}
                        >
                          {formatRupiah(rec.order.total_harga)}
                        </span>
                        <div className="flex items-center gap-2">
                          {rec.order.shareloc ? (
                            <a
                              href={rec.order.shareloc.maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D7DCE5] px-2.5 text-[11px] font-medium text-[#132232] hover:bg-[#F6F7F9]"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>Peta</span>
                              <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onReorder(rec)}
                            style={{backgroundColor: config.themeColor}}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Pesan Lagi</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : tab === 'favorites' ? (
            favoriteProducts.length === 0 ? (
              <div className="py-14 text-center">
                <Heart className="mx-auto h-7 w-7 text-[#9AA39B]" strokeWidth={1.6} />
                <p className="mt-2 font-display text-sm font-bold text-[#132232]">
                  Belum ada produk favorit
                </p>
                <p className="mt-1 text-xs text-[#556171]">
                  Ketuk ikon hati pada produk untuk menyimpannya di daftar belanja cepat Anda.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EBEDE8]">
                {favoriteProducts.map((product) => {
                  const isOut = product.stok_tersedia <= 0;
                  return (
                    <div key={product.id} className="flex items-center gap-3 py-3 first:pt-0">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E2E5EB] bg-[#EEF1EC]">
                        <ProductMedia product={product} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#132232]">
                          {product.nama}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-[#556171]">
                          {formatRupiah(product.harga)} · {product.satuan}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => onAddToCart(product, 1)}
                          aria-label={`Tambah ${product.nama}`}
                          style={isOut ? undefined : {backgroundColor: config.themeColor}}
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-white disabled:bg-[#E1E5DD] disabled:text-[#8E978F]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(product.id)}
                          aria-label={`Hapus ${product.nama} dari favorit`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-[#747E75] hover:bg-[#F7F1F0] hover:text-[#B3261E]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl border border-[#E2E5EB] bg-[#F8F9F6] p-4">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                  style={{backgroundColor: config.themeColor}}
                >
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold text-[#132232]">
                    {member.name}
                  </p>
                  <p className="text-xs tabular-nums text-[#556171]">
                    Akun User · +{member.phone}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Alamat Pengantaran Default
                </label>
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Otomatis terisi saat Anda memilih metode Antar."
                  className="w-full rounded-xl border border-[#D7DCE5] px-3.5 py-2.5 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              {savedNotice ? (
                <p className="text-xs font-medium text-[#1B5E20]">Profil berhasil diperbarui.</p>
              ) : null}

              <button
                type="submit"
                style={{backgroundColor: config.themeColor}}
                className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white transition hover:opacity-95"
              >
                Simpan Profil
              </button>
            </form>
          )}
        </div>

        <div className="pb-safe shrink-0 border-t border-[#E2E5EB] bg-white px-5 pt-3">
          <button
            type="button"
            onClick={() => {
              onLogout();
              onClose();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] text-xs font-semibold text-[#132232] hover:bg-[#EBEEE8]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar ke Mode Pembeli (Tamu)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
