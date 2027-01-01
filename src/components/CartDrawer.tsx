import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Crosshair,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  Undo2,
  X,
} from 'lucide-react';
import type {MartSettings} from '../config/martConfig';
import {useScrollLock} from '../hooks/useScrollLock';
import type {BuyerDraft, CartEntry, PaymentChoice} from '../lib/bridgeApi';
import {
  buildGoogleMapsPinUrl,
  calculateDeliveryFee,
  detectAddressFromGps,
  estimateRoadDistanceKm,
  parseCoordinatesInput,
  type DeliveryMode,
} from '../lib/delivery';
import {formatDistanceKm, formatRp} from '../lib/format';

export interface CheckoutFormPayload {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  paymentMethod: PaymentChoice;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  deliveryFee: number;
  notes: string;
  customerLat?: number | null;
  customerLng?: number | null;
}

interface CartDrawerProps {
  open: boolean;
  cart: CartEntry[];
  draft: BuyerDraft;
  settings: MartSettings;
  themeColor: string;
  accentColor: string;
  stockAlerts: string[];
  isSubmitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onRestoreItem?: (entry: CartEntry) => void;
  onClearAlerts: () => void;
  onDraftChange: (patch: Partial<BuyerDraft>) => void;
  onSubmit: (payload: CheckoutFormPayload) => void;
}

const PAYMENT_OPTIONS: Array<{value: PaymentChoice; label: string}> = [
  {value: 'Transfer', label: 'Transfer Bank'},
  {value: 'QRIS', label: 'QRIS'},
  {value: 'COD', label: 'COD / Bayar di Tempat'},
];

export function CartDrawer({
  open,
  cart,
  draft,
  settings,
  themeColor,
  accentColor,
  stockAlerts,
  isSubmitting,
  submitError,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onRestoreItem,
  onClearAlerts,
  onDraftChange,
  onSubmit,
}: CartDrawerProps) {
  useScrollLock(open);

  const [coordPaste, setCoordPaste] = useState('');
  const [lastRemoved, setLastRemoved] = useState<CartEntry | null>(null);
  const [gpsStatus, setGpsStatus] = useState<{
    kind: 'idle' | 'loading' | 'success' | 'error';
    message?: string;
  }>({kind: 'idle'});
  const [validationError, setValidationError] = useState<string | null>(null);

  const itemsSubtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.product.price * entry.qty, 0),
    [cart]
  );

  const parsedDistanceKm = useMemo(() => {
    const cleaned = draft.distanceInput.replace(',', '.').trim();
    if (!cleaned) return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(1)) : 0;
  }, [draft.distanceInput]);

  const deliveryCalc = useMemo(
    () =>
      calculateDeliveryFee(
        draft.deliveryMode,
        itemsSubtotal,
        parsedDistanceKm,
        settings.delivery
      ),
    [draft.deliveryMode, itemsSubtotal, parsedDistanceKm, settings.delivery]
  );

  const estimatedTotal = itemsSubtotal + deliveryCalc.fee;
  const hasCoopCoords =
    settings.delivery.coopLat !== null && settings.delivery.coopLng !== null;

  const handleUseGps = async () => {
    setGpsStatus({
      kind: 'loading',
      message: 'Mencari alamat rumah & jarak lewat GPS HP Anda...',
    });
    const res = await detectAddressFromGps();
    if (!res.ok || !res.coords) {
      setGpsStatus({
        kind: 'error',
        message: res.message || 'Gagal membaca lokasi GPS.',
      });
      return;
    }

    const patch: Partial<BuyerDraft> = {
      customerLat: res.coords.lat,
      customerLng: res.coords.lng,
      gpsLabel: res.address || '',
    };

    if (res.address) {
      patch.customerAddress = res.address;
    }

    let extraDistanceNote = '';
    if (hasCoopCoords) {
      const estKm = estimateRoadDistanceKm(
        {lat: settings.delivery.coopLat!, lng: settings.delivery.coopLng!},
        res.coords
      );
      patch.distanceInput = String(estKm);
      extraDistanceNote = ` Jarak otomatis: ${formatDistanceKm(estKm)}.`;
    }

    onDraftChange(patch);
    setValidationError(null);
    setGpsStatus({
      kind: 'success',
      message: `${res.message}${extraDistanceNote}`,
    });
  };

  const handleApplyCoordPaste = () => {
    const parsed = parseCoordinatesInput(coordPaste);
    if (!parsed) {
      setGpsStatus({
        kind: 'error',
        message: 'Format belum dikenali. Tempel tautan Google Maps atau angka koordinat seperti -8.1234, 114.5678.',
      });
      return;
    }
    const patch: Partial<BuyerDraft> = {
      customerLat: parsed.lat,
      customerLng: parsed.lng,
    };
    let msg = 'Titik lokasi dari peta sudah tersimpan.';
    if (hasCoopCoords) {
      const estKm = estimateRoadDistanceKm(
        {lat: settings.delivery.coopLat!, lng: settings.delivery.coopLng!},
        parsed
      );
      patch.distanceInput = String(estKm);
      msg = `Titik lokasi tersimpan! Perkiraan jarak: ${formatDistanceKm(estKm)}.`;
    }
    onDraftChange(patch);
    setCoordPaste('');
    setValidationError(null);
    setGpsStatus({kind: 'success', message: msg});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (cart.length === 0) {
      setValidationError('Keranjang masih kosong. Tambahkan barang terlebih dahulu.');
      return;
    }
    if (!draft.customerName.trim()) {
      setValidationError('Nama pembeli wajib diisi.');
      return;
    }
    const phoneDigits = draft.customerPhone.replace(/\D+/g, '');
    if (phoneDigits.length < 8) {
      setValidationError('Nomor HP/WhatsApp tidak valid (minimal 8 angka).');
      return;
    }
    if (draft.deliveryMode === 'DELIVERY' && !draft.customerAddress.trim()) {
      setValidationError(
        'Alamat atau patokan rumah wajib diisi agar kurir mudah mengantar. Anda bisa menekan tombol GPS otomatis.'
      );
      return;
    }

    setValidationError(null);
    onSubmit({
      customerName: draft.customerName.trim(),
      customerPhone: draft.customerPhone.trim(),
      customerAddress: draft.customerAddress.trim(),
      paymentMethod: draft.paymentMethod,
      deliveryMode: draft.deliveryMode,
      distanceKm: draft.deliveryMode === 'DELIVERY' ? parsedDistanceKm : 0,
      deliveryFee: draft.deliveryMode === 'DELIVERY' ? deliveryCalc.fee : 0,
      notes: draft.notes.trim(),
      customerLat: draft.customerLat,
      customerLng: draft.customerLng,
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang dan kalkulator ongkir"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-dvh w-full max-w-lg flex-col bg-[#F6F7F9] shadow-2xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] bg-white px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{backgroundColor: themeColor}}
            >
              <ShoppingCart className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Keranjang & Ongkir</h2>
              <p className="text-xs text-[#556171]">
                {cart.reduce((s, e) => s + e.qty, 0)} barang dipilih
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="rounded-xl p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {lastRemoved && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#D7DCE5] bg-white px-3.5 py-2.5 text-xs text-[#132232]">
              <span className="truncate">
                <strong>{lastRemoved.product.name}</strong> dihapus.
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {onRestoreItem && (
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreItem(lastRemoved);
                      setLastRemoved(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-[#1B5E20] hover:bg-emerald-100"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Kembalikan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLastRemoved(null)}
                  aria-label="Tutup pemberitahuan"
                  className="text-[#647080] hover:text-[#132232]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {stockAlerts.length > 0 && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Info perubahan stok / harga</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {stockAlerts.map((msg, i) => (
                        <li key={i}>{msg}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearAlerts}
                  aria-label="Tutup peringatan stok"
                  className="rounded p-0.5 text-amber-800 hover:bg-amber-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFD6E0] bg-white px-6 py-14 text-center">
              <ShoppingCart className="mb-3 h-10 w-10 text-[#9AA5B4]" aria-hidden="true" />
              <p className="text-base font-bold text-[#132232]">Keranjang masih kosong</p>
              <p className="mt-1 text-sm text-[#556171]">
                Pilih produk stok tersedia dari etalase untuk mulai menghitung ongkir dan pesan via WhatsApp.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
                style={{backgroundColor: themeColor}}
              >
                Lihat Etalase
              </button>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Cart items */}
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-3 sm:p-4">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#647080]">
                  Daftar Belanja
                </h3>
                <ul className="divide-y divide-[#EEF1F5]">
                  {cart.map((entry) => {
                    const maxReached = entry.qty >= entry.product.stock;
                    return (
                      <li key={entry.product.id} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold leading-snug text-[#132232]">
                            {entry.product.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#647080]">
                            {formatRp(entry.product.price)} / {entry.product.unit} • Stok{' '}
                            <span className="font-semibold text-[#2D3B4D]">{entry.product.stock}</span>
                          </p>
                          <p className="mt-1 text-xs font-bold" style={{color: themeColor}}>
                            {formatRp(entry.product.price * entry.qty)}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <div className="flex items-center gap-1 rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] p-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(entry.product.id, entry.qty - 1)}
                              aria-label={`Kurangi ${entry.product.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#132232] ring-1 ring-[#E2E5EB]"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[1.5rem] text-center text-xs font-bold">
                              {entry.qty}
                            </span>
                            <button
                              type="button"
                              disabled={maxReached}
                              onClick={() => onUpdateQty(entry.product.id, entry.qty + 1)}
                              aria-label={`Tambah ${entry.product.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-white disabled:opacity-40"
                              style={{backgroundColor: themeColor}}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLastRemoved(entry);
                              onRemoveItem(entry.product.id);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Hapus
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Delivery mode & calculator */}
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-3 sm:p-4">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#647080]">
                  Pengambilan & Kalkulator Ongkir
                </h3>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDraftChange({deliveryMode: 'PICKUP'});
                      setValidationError(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
                      draft.deliveryMode === 'PICKUP'
                        ? 'border-transparent text-white shadow-xs'
                        : 'border-[#D7DCE5] bg-[#F8F9FB] text-[#2D3B4D] hover:bg-slate-100'
                    }`}
                    style={
                      draft.deliveryMode === 'PICKUP'
                        ? {backgroundColor: themeColor}
                        : undefined
                    }
                  >
                    <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Ambil di Toko
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDraftChange({deliveryMode: 'DELIVERY'});
                      setValidationError(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
                      draft.deliveryMode === 'DELIVERY'
                        ? 'border-transparent text-white shadow-xs'
                        : 'border-[#D7DCE5] bg-[#F8F9FB] text-[#2D3B4D] hover:bg-slate-100'
                    }`}
                    style={
                      draft.deliveryMode === 'DELIVERY'
                        ? {backgroundColor: themeColor}
                        : undefined
                    }
                  >
                    <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Delivery Order
                  </button>
                </div>

                {draft.deliveryMode === 'PICKUP' ? (
                  <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <strong>Gratis ongkir (Rp0)</strong> — ambil langsung di toko koperasi setelah admin mengonfirmasi pesanan via WhatsApp.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div>
                      <label
                        htmlFor="distance-km-input"
                        className="mb-1 block text-xs font-semibold text-[#2D3B4D]"
                      >
                        Jarak Pengantaran (km)
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="distance-km-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="0"
                          max="200"
                          value={draft.distanceInput}
                          onChange={(e) => {
                            onDraftChange({distanceInput: e.target.value});
                            setGpsStatus({kind: 'idle'});
                          }}
                          placeholder="Mis. 2.5"
                          className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none sm:w-32"
                        />
                        <button
                          type="button"
                          onClick={() => void handleUseGps()}
                          disabled={gpsStatus.kind === 'loading'}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1B5E20]/30 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#1B5E20] transition hover:bg-emerald-100 disabled:opacity-60"
                        >
                          {gpsStatus.kind === 'loading' ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Crosshair className="h-4 w-4" aria-hidden="true" />
                          )}
                          {gpsStatus.kind === 'loading'
                            ? 'Mencari GPS...'
                            : 'Ambil Alamat & Jarak (GPS)'}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={coordPaste}
                        onChange={(e) => setCoordPaste(e.target.value)}
                        placeholder="Atau tempel link Google Maps"
                        aria-label="Tempel link Google Maps atau koordinat"
                        className="flex-1 rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoordPaste}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        Pakai
                      </button>
                    </div>

                    {gpsStatus.kind !== 'idle' && gpsStatus.message && (
                      <p
                        className={`rounded-xl px-3 py-2 text-xs ${
                          gpsStatus.kind === 'error'
                            ? 'bg-red-50 text-red-800'
                            : gpsStatus.kind === 'success'
                              ? 'bg-emerald-50 text-emerald-900'
                              : 'bg-slate-100 text-[#405062]'
                        }`}
                      >
                        {gpsStatus.message}
                      </p>
                    )}

                    {deliveryCalc.exceedsMaxRadius && (
                      <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>
                          Jarak melebihi batas antar standar ({settings.delivery.maxDistanceKm} km). Ongkir akhir wajib dikonfirmasi admin lewat WhatsApp.
                        </span>
                      </p>
                    )}

                    {deliveryCalc.status === 'free_min_subtotal' ? (
                      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                        Gratis ongkir! Belanja Anda memenuhi minimal{' '}
                        {formatRp(settings.delivery.freeDeliveryMinSubtotal)}.
                      </p>
                    ) : (
                      <div className="rounded-xl bg-[#F8F9FB] px-3 py-2.5 text-xs text-[#405062]">
                        <p className="font-semibold text-[#132232]">Rincian tarif transport:</p>
                        <p className="mt-0.5">
                          0–{settings.delivery.baseKm} km pertama:{' '}
                          <strong>{formatRp(settings.delivery.baseFee)}</strong>
                        </p>
                        <p>
                          Setiap km berikutnya:{' '}
                          <strong>{formatRp(settings.delivery.perKmFee)}/km</strong> (pembulatan ke atas kelipatan{' '}
                          {formatRp(settings.delivery.roundTo)})
                        </p>
                        {deliveryCalc.status === 'calculated' && deliveryCalc.extraKm > 0 && (
                          <p className="mt-1 text-[#132232]">
                            Tambahan jarak {formatDistanceKm(deliveryCalc.extraKm)} ×{' '}
                            {formatRp(settings.delivery.perKmFee)} → dibulatkan menjadi{' '}
                            <strong>{formatRp(deliveryCalc.fee)}</strong>
                          </p>
                        )}
                        {deliveryCalc.status === 'missing_distance' && (
                          <p className="mt-1 text-amber-800">
                            Isi jarak (km) agar estimasi ongkir tampil otomatis, atau kirim dulu untuk dikonfirmasi admin.
                          </p>
                        )}
                      </div>
                    )}

                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#556171]">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Uang transport adalah <strong>estimasi</strong> dan wajib dikonfirmasi ulang oleh admin via WhatsApp sebelum transfer.
                      </span>
                    </p>
                  </div>
                )}
              </div>

              {/* Buyer form */}
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-3 sm:p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#647080]">
                  Data Pembeli
                </h3>
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="buyer-name"
                      className="mb-1 block text-xs font-semibold text-[#2D3B4D]"
                    >
                      Nama Pembeli <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="buyer-name"
                      type="text"
                      required
                      value={draft.customerName}
                      onChange={(e) => onDraftChange({customerName: e.target.value})}
                      placeholder="Contoh: Ibu Siti"
                      className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="buyer-phone"
                      className="mb-1 block text-xs font-semibold text-[#2D3B4D]"
                    >
                      No. HP / WhatsApp <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="buyer-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      value={draft.customerPhone}
                      onChange={(e) => onDraftChange({customerPhone: e.target.value})}
                      placeholder="Contoh: 081234567890"
                      className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="buyer-payment"
                      className="mb-1 block text-xs font-semibold text-[#2D3B4D]"
                    >
                      Metode Pembayaran
                    </label>
                    <select
                      id="buyer-payment"
                      value={draft.paymentMethod}
                      onChange={(e) =>
                        onDraftChange({paymentMethod: e.target.value as PaymentChoice})
                      }
                      className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                    >
                      {PAYMENT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="buyer-address"
                        className="block text-xs font-semibold text-[#2D3B4D]"
                      >
                        Alamat & Patokan Rumah{' '}
                        {draft.deliveryMode === 'DELIVERY' ? (
                          <span className="text-red-600">*</span>
                        ) : (
                          <span className="font-normal text-[#788496]">(opsional)</span>
                        )}
                      </label>
                      {draft.deliveryMode === 'PICKUP' && (
                        <button
                          type="button"
                          onClick={() => void handleUseGps()}
                          disabled={gpsStatus.kind === 'loading'}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#1B5E20]/30 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#1B5E20] hover:bg-emerald-100 disabled:opacity-60"
                        >
                          {gpsStatus.kind === 'loading' ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Crosshair className="h-3 w-3" aria-hidden="true" />
                          )}
                          Ambil Alamat GPS
                        </button>
                      )}
                    </div>
                    <textarea
                      id="buyer-address"
                      rows={3}
                      required={draft.deliveryMode === 'DELIVERY'}
                      value={draft.customerAddress}
                      onChange={(e) => onDraftChange({customerAddress: e.target.value})}
                      placeholder={
                        draft.deliveryMode === 'DELIVERY'
                          ? 'Contoh: Dusun Krajan RT 02/RW 01, rumah pagar hijau dekat masjid'
                          : 'Boleh dikosongkan bila ambil sendiri di toko'
                      }
                      className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                    />
                    {draft.customerLat !== null && draft.customerLng !== null && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F9FB] px-3 py-1.5 text-[11px] text-[#405062]">
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Titik rumah ikut dikirim ke admin
                        </span>
                        <a
                          href={buildGoogleMapsPinUrl({
                            lat: draft.customerLat,
                            lng: draft.customerLng,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                          style={{color: themeColor}}
                        >
                          Cek Peta
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="buyer-notes"
                      className="mb-1 block text-xs font-semibold text-[#2D3B4D]"
                    >
                      Catatan Pesanan <span className="font-normal text-[#788496]">(opsional)</span>
                    </label>
                    <input
                      id="buyer-notes"
                      type="text"
                      value={draft.notes}
                      onChange={(e) => onDraftChange({notes: e.target.value})}
                      placeholder="Mis. diantar sore jam 16.00"
                      className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <p className="rounded-lg bg-[#F8F9FB] px-3 py-2 text-[11px] leading-relaxed text-[#556171]">
                    Tenang, belanjaan, alamat, GPS, dan catatan otomatis tersimpan di HP ini. Aman walau aplikasi ditutup.
                  </p>
                </div>
              </div>

              {(validationError || submitError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{validationError || submitError}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Sticky footer summary */}
        {cart.length > 0 && (
          <footer className="pb-safe shrink-0 border-t border-[#E2E5EB] bg-white px-4 pt-3 sm:px-5">
            <div className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between text-[#556171]">
                <span>Subtotal Barang</span>
                <span className="font-semibold text-[#132232]">{formatRp(itemsSubtotal)}</span>
              </div>
              {draft.deliveryMode === 'DELIVERY' && (
                <div className="flex justify-between text-[#556171]">
                  <span>
                    Uang Transport{' '}
                    {parsedDistanceKm > 0 ? `(${formatDistanceKm(parsedDistanceKm)})` : ''}
                  </span>
                  <span className="font-semibold text-[#132232]">
                    {deliveryCalc.status === 'missing_distance'
                      ? 'Dikonfirmasi WA'
                      : formatRp(deliveryCalc.fee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#EEF1F5] pt-1.5 text-base font-extrabold text-[#132232]">
                <span>
                  {draft.deliveryMode === 'DELIVERY' && deliveryCalc.status === 'missing_distance'
                    ? 'Subtotal Sementara'
                    : 'Estimasi Total'}
                </span>
                <span style={{color: themeColor}}>{formatRp(estimatedTotal)}</span>
              </div>
              {draft.deliveryMode === 'DELIVERY' && deliveryCalc.status === 'missing_distance' && (
                <p className="text-[11px] font-medium text-amber-800">
                  Belum termasuk ongkir. Biaya antar akan dikonfirmasi admin lewat WhatsApp.
                </p>
              )}
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              style={{backgroundColor: themeColor}}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                  Menyiapkan Pesanan...
                </>
              ) : (
                <>
                  <span>Buat Pesanan & Lanjut ke WhatsApp</span>
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{backgroundColor: accentColor}}
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
