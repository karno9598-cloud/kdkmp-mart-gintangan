import {useState} from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  Package,
  RotateCcw,
  Store,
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
}

export function OrderHistoryDrawer({
  open,
  orders,
  adminWaNumber,
  themeColor,
  onClose,
  onViewOrder,
  onReorder,
}: OrderHistoryDrawerProps) {
  useScrollLock(open);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{backgroundColor: themeColor}}
            >
              <Clock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Pesanan Saya</h2>
              <p className="text-xs text-[#556171]">
                Menyimpan hingga 30 pesanan terakhir di perangkat ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat pesanan"
            className="rounded-xl p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="pb-safe flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFD6E0] bg-white px-6 py-14 text-center">
              <Package className="mb-3 h-10 w-10 text-[#9AA5B4]" aria-hidden="true" />
              <p className="text-base font-bold text-[#132232]">Belum ada riwayat pesanan</p>
              <p className="mt-1 text-sm text-[#556171]">
                Pesanan yang Anda kirim lewat WhatsApp akan tampil di sini agar mudah dicek atau dikirim ulang.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {orders.map((order) => {
                const waUrl = buildWhatsappLink(adminWaNumber, order.waMessage) || order.waUrl;
                const formattedDate = new Date(order.createdAt).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <li
                    key={order.orderId}
                    className="rounded-2xl border border-[#E2E5EB] bg-white p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-extrabold text-[#132232]">
                          {order.orderId}
                        </p>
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

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#405062]">
                      <span className="inline-flex items-center gap-1 font-medium">
                        {order.deliveryMode === 'DELIVERY' ? (
                          <Truck className="h-3.5 w-3.5 text-[#556171]" aria-hidden="true" />
                        ) : (
                          <Store className="h-3.5 w-3.5 text-[#556171]" aria-hidden="true" />
                        )}
                        {order.deliveryMode === 'DELIVERY'
                          ? `Delivery${order.distanceKm > 0 ? ` (${formatDistanceKm(order.distanceKm)})` : ''}`
                          : 'Ambil di Toko'}
                      </span>
                      <span>•</span>
                      <span>{order.items.reduce((s, it) => s + it.qty, 0)} barang</span>
                      <span>•</span>
                      <span>{order.paymentMethod}</span>
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-xs text-[#556171]">
                      {order.items.map((it) => `${it.name} x${it.qty}`).join(', ')}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#EEF1F5] pt-2.5">
                      <span className="text-xs text-[#647080]">Total</span>
                      <span className="text-sm font-extrabold" style={{color: themeColor}}>
                        {formatRp(order.total)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {onReorder && (
                        <button
                          type="button"
                          onClick={() => onReorder(order)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition hover:opacity-95"
                          style={{backgroundColor: themeColor}}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Pesan Lagi
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewOrder(order)}
                        className="flex-1 rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-semibold text-[#132232] hover:bg-slate-100"
                      >
                        Lihat Struk
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(order)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#132232] hover:bg-slate-50"
                      >
                        {copiedId === order.orderId ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Salin
                          </>
                        )}
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          WA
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
