import {useState} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Printer,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import type {OrderRecord} from '../lib/bridgeApi';
import {copyTextSafely, formatDistanceKm, formatRp} from '../lib/format';

interface OrderSummaryModalProps {
  order: OrderRecord | null;
  coopName: string;
  paymentInfo: string[];
  themeColor: string;
  accentColor: string;
  isAdmin?: boolean;
  isRetrying: boolean;
  retryMessage?: string | null;
  onRetryServer: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function OrderSummaryModal({
  order,
  coopName,
  paymentInfo,
  themeColor,
  accentColor,
  isAdmin = false,
  isRetrying,
  retryMessage,
  onRetryServer,
  onOpenSettings,
  onClose,
}: OrderSummaryModalProps) {
  useScrollLock(Boolean(order));
  const [copied, setCopied] = useState(false);

  if (!order) return null;

  const handleCopy = async () => {
    const ok = await copyTextSafely(order.waMessage);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:static print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label="Ringkasan pesanan WhatsApp"
    >
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Header */}
        <header
          className="flex shrink-0 items-start justify-between gap-3 px-5 py-4 text-white print:border-b print:border-slate-300 print:bg-white print:text-slate-900"
          style={{backgroundColor: themeColor}}
        >
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" style={{color: accentColor}} aria-hidden="true" />
              <h2 className="text-base font-extrabold sm:text-lg">
                {order.syncedToServer ? 'Pesanan Tercatat' : 'Siap Dikirim ke WhatsApp'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-white/85 print:text-slate-600">{coopName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup ringkasan"
            className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 print:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable receipt body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Status badge */}
          {!order.syncedToServer && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 print:hidden">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-bold">
                    Antrean server sedang sibuk, pesanan tetap bisa dikirim langsung lewat WhatsApp.
                  </p>
                  <p className="mt-0.5 text-amber-900/90">
                    Kode referensi lokal sementara: <strong className="font-mono">{order.orderId}</strong>
                  </p>
                  {retryMessage && <p className="mt-1 font-medium text-red-700">{retryMessage}</p>}
                  <button
                    type="button"
                    onClick={onRetryServer}
                    disabled={isRetrying}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-amber-950 ring-1 ring-amber-300 transition hover:bg-amber-100 disabled:opacity-60"
                  >
                    {isRetrying ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Coba Kirim ke Server Lagi
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Order metadata */}
          <div className="rounded-xl border border-[#E2E5EB] bg-[#F8F9FB] p-3.5 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EB] pb-2.5">
              <span className="text-[#556171]">Kode Pesanan</span>
              <span className="font-mono text-sm font-extrabold text-[#132232]">
                {order.orderId}
              </span>
            </div>
            <div className="mt-2.5 space-y-1 text-xs text-[#405062]">
              <p>
                <span className="text-[#647080]">Pembeli:</span>{' '}
                <strong className="text-[#132232]">{order.customerName}</strong> ({order.customerPhone})
              </p>
              <p>
                <span className="text-[#647080]">Pengambilan:</span>{' '}
                <strong className="text-[#132232]">
                  {order.deliveryMode === 'DELIVERY'
                    ? `Delivery Order (${order.distanceKm > 0 ? formatDistanceKm(order.distanceKm) : 'jarak dikonfirmasi'})`
                    : 'Ambil di Toko'}
                </strong>
              </p>
              {order.customerAddress && (
                <p>
                  <span className="text-[#647080]">Alamat:</span> {order.customerAddress}
                </p>
              )}
              <p>
                <span className="text-[#647080]">Pembayaran:</span>{' '}
                <strong className="text-[#132232]">{order.paymentMethod}</strong>
              </p>
              {order.notes && (
                <p>
                  <span className="text-[#647080]">Catatan:</span> {order.notes}
                </p>
              )}
            </div>
          </div>

          {/* Items table */}
          <div className="mt-3 rounded-xl border border-[#E2E5EB] bg-white p-3.5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#647080]">
              Rincian Barang
            </h3>
            <ul className="divide-y divide-[#EEF1F5] text-xs sm:text-sm">
              {order.items.map((item, idx) => (
                <li key={`${item.productId}-${idx}`} className="flex justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#132232]">{item.name}</p>
                    <p className="text-[11px] text-[#647080]">
                      {item.qty} × {formatRp(item.price)}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-[#132232]">
                    {formatRp(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-3 space-y-1 border-t border-[#E2E5EB] pt-2.5 text-xs sm:text-sm">
              <div className="flex justify-between text-[#556171]">
                <span>Subtotal Barang</span>
                <span className="font-semibold text-[#132232]">
                  {formatRp(order.itemsSubtotal)}
                </span>
              </div>
              {order.deliveryMode === 'DELIVERY' && (
                <div className="flex justify-between text-[#556171]">
                  <span>Uang Transport (Estimasi)</span>
                  <span className="font-semibold text-[#132232]">
                    {order.distanceKm <= 0 && order.deliveryFee <= 0
                      ? 'Dikonfirmasi via WA'
                      : formatRp(order.deliveryFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#EEF1F5] pt-1.5 text-base font-extrabold text-[#132232]">
                <span>
                  {order.deliveryMode === 'DELIVERY' &&
                  order.distanceKm <= 0 &&
                  order.deliveryFee <= 0
                    ? 'Subtotal Sementara'
                    : 'Total Akhir'}
                </span>
                <span style={{color: themeColor}}>{formatRp(order.total)}</span>
              </div>
              {order.deliveryMode === 'DELIVERY' &&
                order.distanceKm <= 0 &&
                order.deliveryFee <= 0 && (
                  <p className="text-[11px] font-medium text-amber-800">
                    Belum termasuk ongkir. Nominal akhir dikonfirmasi admin lewat WhatsApp.
                  </p>
                )}
            </div>
          </div>

          {/* Payment info */}
          {paymentInfo.length > 0 && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
              <p className="font-bold">Info Pembayaran</p>
              <ul className="mt-1 space-y-0.5">
                {paymentInfo.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-3 text-[11px] leading-relaxed text-[#556171]">
            Struk ini adalah <strong>estimasi pesanan</strong>. Transaksi resmi, pemotongan stok gudang, dan pencatatan Kas Retail dilakukan di <strong>POS KDKMP Desa Gintangan</strong> setelah deal & konfirmasi admin lewat WhatsApp.
          </p>

          {!order.waUrl && (
            <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 print:hidden">
              <div>
                <p className="font-bold">
                  {isAdmin
                    ? 'Nomor WhatsApp Admin belum diatur'
                    : 'Nomor WhatsApp Admin belum terhubung di tautan ini'}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {isAdmin
                    ? 'Atur nomor WA admin (628...) agar tombol kirim langsung ke WhatsApp aktif, lalu bagikan tautan pengaturan ke warga.'
                    : 'Silakan tekan "Salin Pesan WA" di bawah lalu kirim langsung ke nomor WhatsApp resmi KDKMP Desa Gintangan.'}
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-amber-950 ring-1 ring-amber-300"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Atur
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <footer className="pb-safe shrink-0 space-y-2 border-t border-[#E2E5EB] bg-[#F8F9FB] px-5 pt-3 print:hidden">
          {order.waUrl && (
            <a
              href={order.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D]"
            >
              <MessageCircle className="h-4.5 w-4.5" aria-hidden="true" />
              Kirim Pesanan via WhatsApp
              <ExternalLink className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />
            </a>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3 py-2.5 text-xs font-bold text-[#132232] transition hover:bg-slate-50 sm:text-sm"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Salin Pesan WA
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3 py-2.5 text-xs font-bold text-[#132232] transition hover:bg-slate-50 sm:text-sm"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Cetak / Simpan Struk
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl py-2.5 text-xs font-bold text-[#405062] transition hover:bg-slate-200/60 sm:text-sm"
          >
            Selesai & Belanja Lagi
          </button>
        </footer>
      </div>
    </div>
  );
}
