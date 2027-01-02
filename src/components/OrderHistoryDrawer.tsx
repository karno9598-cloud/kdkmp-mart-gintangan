import {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Info,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import {buildWhatsappLink, type OrderRecord} from '../lib/bridgeApi';
import {copyTextSafely, formatDistanceKm, formatRp} from '../lib/format';

interface OrderHistoryDrawerProps {
  open: boolean;
  orders: OrderRecord[];
  adminWaNumber: string;
  themeColor: string;
  onClose: () => void;
  onViewOrder: (order: OrderRecord) => void;
  onReorder?: (order: OrderRecord) => void;
  onClearOrders?: () => void;
  onOpenAssistant?: () => void;
}

type FilterMode = 'all' | 'delivery' | 'pickup' | 'week';

export function OrderHistoryDrawer({
  open,
  orders,
  adminWaNumber,
  themeColor,
  onClose,
  onViewOrder,
  onReorder,
  onClearOrders,
  onOpenAssistant,
}: OrderHistoryDrawerProps) {
  useScrollLock(open);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [confirmingClear, setConfirmingClear] = useState(false);

  // Close on Escape key (Desktop Windows / Mac)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmingClear) {
          setConfirmingClear(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, confirmingClear]);

  useEffect(() => {
    if (!open) setConfirmingClear(false);
  }, [open]);

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

    return orders.filter((order) => {
      if (filterMode === 'delivery') return order.deliveryMode === 'DELIVERY';
      if (filterMode === 'pickup') return order.deliveryMode === 'PICKUP';
      if (filterMode === 'week') {
        const orderTime = new Date(order.createdAt).getTime();
        return Number.isFinite(orderTime) && now - orderTime <= SEVEN_DAYS_MS;
      }
      return true;
    });
  }, [orders, filterMode]);

  if (!open) return null;

  const handleCopy = async (order: OrderRecord) => {
    const ok = await copyTextSafely(order.waMessage);
    if (ok) {
      setCopiedId(order.orderId);
      window.setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Pesanan Saya"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-dvh w-full max-w-md flex-col bg-[#F6F7F9] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] bg-white px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
              style={{backgroundColor: themeColor}}
            >
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Riwayat Pesanan</h2>
              <p className="text-xs text-[#556171]">
                Menyimpan hingga 30 pesanan terakhir di perangkat ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat pesanan"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#556171] hover:bg-slate-100 hover:text-[#132232] active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div
          className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5"
          style={{paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 24px))'}}
        >
          {/* Filter Tabs & Clear Control */}
          {orders.length > 0 && (
            <div className="mb-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#647080]">
                  <Filter className="h-3 w-3" aria-hidden="true" />
                  Filter pesanan
                </span>
                {onClearOrders && (
                  <>
                    {!confirmingClear ? (
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(true)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1 text-[11px] font-medium text-[#647080] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Kosongkan
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClearOrders();
                            setConfirmingClear(false);
                          }}
                          className="inline-flex min-h-[32px] items-center rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                        >
                          Yakin Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingClear(false)}
                          className="inline-flex min-h-[32px] items-center rounded-lg border border-[#D7DCE5] bg-white px-2 py-1 text-[11px] font-medium text-[#556171] hover:bg-slate-100"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1 text-xs font-semibold transition ${
                    filterMode === 'all'
                      ? 'bg-[#132232] text-white shadow-xs'
                      : 'border border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                  }`}
                >
                  Semua ({orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('delivery')}
                  className={`min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1 text-xs font-semibold transition ${
                    filterMode === 'delivery'
                      ? 'bg-[#132232] text-white shadow-xs'
                      : 'border border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                  }`}
                >
                  Antar ({orders.filter((o) => o.deliveryMode === 'DELIVERY').length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('pickup')}
                  className={`min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1 text-xs font-semibold transition ${
                    filterMode === 'pickup'
                      ? 'bg-[#132232] text-white shadow-xs'
                      : 'border border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                  }`}
                >
                  Ambil ({orders.filter((o) => o.deliveryMode === 'PICKUP').length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('week')}
                  className={`min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1 text-xs font-semibold transition ${
                    filterMode === 'week'
                      ? 'bg-[#132232] text-white shadow-xs'
                      : 'border border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                  }`}
                >
                  7 Hari
                </button>
              </div>
            </div>
          )}

          {/* Orders List / Empty State */}
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFD6E0] bg-white px-5 py-12 text-center">
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#647080]">
                <Package className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="text-base font-bold text-[#132232]">Belum ada riwayat pesanan</p>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#556171]">
                Pesanan yang Anda kirim melalui WhatsApp akan tersimpan otomatis di sini agar mudah dicek atau dipesan ulang.
              </p>

              {onOpenAssistant && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAssistant();
                  }}
                  className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 active:scale-[0.98]"
                  style={{backgroundColor: themeColor}}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Buka Asisten Belanja AI
                </button>
              )}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CFD6E0] bg-white p-8 text-center">
              <Info className="mx-auto mb-2 h-7 w-7 text-[#9AA5B4]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#132232]">
                Tidak ada pesanan dengan filter ini
              </p>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="mt-3 inline-flex min-h-[36px] items-center rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-1.5 text-xs font-bold text-[#132232] hover:bg-slate-100"
              >
                Tampilkan Semua Pesanan
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredOrders.map((order) => {
                const waUrl = buildWhatsappLink(adminWaNumber, order.waMessage) || order.waUrl;
                const dateObj = new Date(order.createdAt);
                const formattedDate = dateObj.toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                const diffDays = Math.floor(
                  (Date.now() - dateObj.getTime()) / (24 * 60 * 60 * 1000)
                );
                const relativeBadge =
                  diffDays <= 0
                    ? 'Hari ini'
                    : diffDays === 1
                      ? 'Kemarin'
                      : `${diffDays} hari lalu`;

                return (
                  <li
                    key={order.orderId}
                    className="rounded-2xl border border-[#E2E5EB] bg-white p-3.5 shadow-xs transition hover:border-[#CFD6E0]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="font-mono text-sm font-extrabold text-[#132232]">
                            {order.orderId}
                          </p>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#556171]">
                            {relativeBadge}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#647080]">{formattedDate}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          order.syncedToServer
                            ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80'
                            : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                        }`}
                      >
                        {order.syncedToServer ? 'Tercatat Server' : 'Ref. Lokal WA'}
                      </span>
                    </div>

                    {order.customerName && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#132232]">
                        <span className="text-[#556171]">Pemesan:</span>
                        <span>{order.customerName}</span>
                        {order.customerAddress && order.customerAddress !== 'Ambil di Toko KDKMP' && (
                          <span className="flex items-center gap-0.5 truncate text-[11px] font-normal text-[#647080]">
                            <MapPin className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span className="truncate">{order.customerAddress}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#405062]">
                      <span className="inline-flex items-center gap-1 font-medium">
                        {order.deliveryMode === 'DELIVERY' ? (
                          <Truck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Store className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                        )}
                        {order.deliveryMode === 'DELIVERY'
                          ? `Antar ke Rumah${order.distanceKm > 0 ? ` (${formatDistanceKm(order.distanceKm)})` : ''}`
                          : 'Ambil di Toko'}
                      </span>
                      <span>•</span>
                      <span>{order.items.reduce((s, it) => s + it.qty, 0)} barang</span>
                      <span>•</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-[#2d3748]">
                        {order.paymentMethod === 'COD'
                          ? 'Bayar di Tempat (COD)'
                          : order.paymentMethod}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-2 rounded-lg border border-[#EEF1F5] bg-[#F8F9FB] px-2.5 py-1.5 text-xs text-[#405062]">
                      {order.items.map((it) => `${it.name} (${it.qty} ${it.unit || 'item'})`).join(', ')}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#EEF1F5] pt-2 text-xs">
                      <div className="text-[11px] text-[#647080]">
                        {order.deliveryFee > 0 ? (
                          <span>
                            Barang: {formatRp(order.itemsSubtotal)} + Ongkir: {formatRp(order.deliveryFee)}
                          </span>
                        ) : (
                          <span>Tanpa ongkir (Ambil Sendiri)</span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="mr-1.5 text-[11px] text-[#647080]">Total:</span>
                        <span className="text-sm font-extrabold" style={{color: themeColor}}>
                          {formatRp(order.total)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {onReorder && (
                        <button
                          type="button"
                          onClick={() => onReorder(order)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 active:scale-[0.98]"
                          style={{backgroundColor: themeColor}}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pesan Lagi</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewOrder(order)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-xs font-semibold text-[#132232] transition hover:bg-slate-100 active:scale-[0.98]"
                      >
                        Lihat Struk
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(order)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#D7DCE5] bg-white px-2.5 py-2 text-xs font-semibold text-[#132232] transition hover:bg-slate-50 active:scale-[0.98]"
                        title="Salin rincian pesanan ke clipboard"
                      >
                        {copiedId === order.orderId ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            <span className="font-bold text-emerald-700">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15803D] active:scale-[0.98]"
                          title="Buka percakapan pesanan langsung di WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WA</span>
                          <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
