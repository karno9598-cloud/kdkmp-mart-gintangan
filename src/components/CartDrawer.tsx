import {useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatRupiah,
  getProductTypeLabel,
  normalizeWhatsappNumber,
  type CartItem,
  type FulfillmentMethod,
  type MarketplaceOrderPayload,
  type PaymentMethod,
  type ShareLocation,
  type StoreConfig,
} from '../config/store';
import {
  captureCurrentShareLocation,
  evaluateCartDeliveryPolicy,
  formatCoordinates,
  formatDistanceKm,
} from '../lib/locationService';
import {
  buildMarketplaceOrder,
  buildShareLocFollowupUrl,
  buildWhatsappMessage,
  buildWhatsappUrl,
  copyTextSafely,
  getPaymentMethodLabel,
  submitOrderNonBlocking,
} from '../lib/orderService';
import {readBuyerDraft, writeBuyerDraft} from '../lib/storage';
import {useScrollLock} from '../hooks/useScrollLock';
import type {MemberAccount} from '../lib/roleStore';
import {ProductMedia} from './ProductMedia';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  config: StoreConfig;
  activeMember?: MemberAccount | null;
  isAdmin?: boolean;
  onClose: () => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOpenSetup: () => void;
  onOrderPlaced?: (
    order: MarketplaceOrderPayload,
    syncStatus: 'sent' | 'skipped_demo' | 'timeout_or_error'
  ) => void;
  onOrderLocationUpdated?: (orderId: string, shareloc: ShareLocation) => void;
  onOrderCompleted?: () => void;
}

interface SubmittedOrderState {
  order: MarketplaceOrderPayload;
  waUrl: string | null;
  messageText: string;
  syncStatus: 'sent' | 'skipped_demo' | 'timeout_or_error';
  orderSource: 'bridge' | 'gas' | 'local';
  lastLocErrorCode?: string;
}

export function CartDrawer({
  isOpen,
  items,
  config,
  activeMember = null,
  isAdmin = false,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOpenSetup,
  onOrderPlaced,
  onOrderLocationUpdated,
  onOrderCompleted,
}: CartDrawerProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<FulfillmentMethod>('ANTAR');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('TUNAI');
  const [addressNote, setAddressNote] = useState('');
  const [formError, setFormError] = useState('');

  // ShareLoc state (automatic location pin for delivery distance & courier navigation)
  const [autoShareLoc, setAutoShareLoc] = useState(true);
  const [shareLoc, setShareLoc] = useState<ShareLocation | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locNotice, setLocNotice] = useState('');

  const [submitPhase, setSubmitPhase] = useState<'idle' | 'locating' | 'sending'>('idle');
  const [submitted, setSubmitted] = useState<SubmittedOrderState | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const autoRetryRanRef = useRef(false);
  const submittingLockRef = useRef(false);
  const autoLocateStartedRef = useRef(false);

  const defaultCartMethod = useMemo<FulfillmentMethod>(() => {
    const summary = evaluateCartDeliveryPolicy('ANTAR', items, null, config);
    if (summary.canDeliver) return 'ANTAR';
    return 'AMBIL_TOKO';
  }, [items, config]);

  useEffect(() => {
    if (!isOpen) {
      autoLocateStartedRef.current = false;
      submittingLockRef.current = false;
      return;
    }
    const draft = readBuyerDraft(config.tenantId);
    setName(activeMember?.name || draft.name);
    setPhone(activeMember?.phone || draft.phone);
    setMethod(draft.method ?? defaultCartMethod);
    setAddressNote(draft.addressNote || activeMember?.address || '');
    setAutoShareLoc(true);
    setFormError('');
    setLocNotice('');
  }, [isOpen, config.tenantId, activeMember, defaultCartMethod]);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    writeBuyerDraft(config.tenantId, {name, phone, method, addressNote});
  }, [isOpen, config.tenantId, name, phone, method, addressNote]);

  // Pre-capture house GPS once when Antar is selected so ShareLoc & ongkir are ready BEFORE submit click
  useEffect(() => {
    if (!isOpen || submitted || method !== 'ANTAR' || shareLoc || autoLocateStartedRef.current) {
      return;
    }
    autoLocateStartedRef.current = true;
    setLocLoading(true);
    void captureCurrentShareLocation(5000).then((res) => {
      setLocLoading(false);
      if (res.ok && res.location) {
        setShareLoc(res.location);
        setLocNotice('');
      }
    });
  }, [isOpen, submitted, method, shareLoc]);

  // Live delivery policy & shipping quote (Subsidi free, Non-Subsidi/UMKM min Rp 100k, mixed follows regular)
  const deliveryPolicy = useMemo(
    () => evaluateCartDeliveryPolicy(method, items, shareLoc, config),
    [method, items, shareLoc, config]
  );
  const deliveryQuote = deliveryPolicy.quote;

  // One automatic background retry on receipt view if order was ANTAR without GPS yet
  useEffect(() => {
    if (!submitted || submitted.order.shareloc || autoRetryRanRef.current) return;
    if (
      submitted.order.metode === 'ANTAR' &&
      autoShareLoc &&
      submitted.lastLocErrorCode !== 'permission_denied' &&
      submitted.lastLocErrorCode !== 'unsupported'
    ) {
      autoRetryRanRef.current = true;
      setLocLoading(true);
      void captureCurrentShareLocation(7000).then((res) => {
        setLocLoading(false);
        if (res.ok && res.location) {
          const captured = res.location;
          setShareLoc(captured);
          setLocNotice('');
          setSubmitted((prev) => {
            if (!prev) return prev;
            const policy = evaluateCartDeliveryPolicy(
              prev.order.metode,
              prev.order.items.map((i) => ({
                product: {harga: i.harga, jenis_barang: i.jenis_barang},
                qty: i.qty,
              })),
              captured,
              config
            );
            const itemsSub =
              prev.order.subtotal_barang ??
              prev.order.items.reduce((sum, i) => sum + i.subtotal, 0);
            const nextOngkir = policy.shippingFee;
            const updatedOrder: MarketplaceOrderPayload = {
              ...prev.order,
              shareloc: captured,
              maps_url: captured.maps_url,
              subtotal_barang: itemsSub,
              ...(policy.quote.distanceKm !== null ? {jarak_km: policy.quote.distanceKm} : {}),
              ongkir: nextOngkir,
              aturan_ongkir: policy.ruleLabel,
              total_harga: itemsSub + nextOngkir,
            };
            onOrderLocationUpdated?.(prev.order.order_id, captured);
            return {
              ...prev,
              order: updatedOrder,
              messageText: buildWhatsappMessage(config, updatedOrder),
              waUrl: buildWhatsappUrl(config, updatedOrder),
            };
          });
        }
      });
    }
  }, [submitted, autoShareLoc, config, onOrderLocationUpdated]);

  if (!isOpen) return null;

  const itemsSubtotal = deliveryPolicy.breakdown.totalSubtotal;
  const totalUnits = items.reduce((sum, entry) => sum + entry.qty, 0);
  const estimatedOngkir = deliveryPolicy.shippingFee;
  const grandTotal = itemsSubtotal + estimatedOngkir;
  const submitting = submitPhase !== 'idle';
  const deliveryBlocked = method === 'ANTAR' && !deliveryPolicy.canDeliver;

  const handleClose = () => {
    if (submitted) {
      setSubmitted(null);
      autoRetryRanRef.current = false;
    }
    setCopied(false);
    setCopiedId(false);
    setFormError('');
    setLocNotice('');
    onClose();
  };

  const handleCaptureLocation = async (alsoAttachToReceipt = false) => {
    setLocLoading(true);
    setLocNotice('');
    const result = await captureCurrentShareLocation(8000);
    setLocLoading(false);

    if (result.ok && result.location) {
      const captured = result.location;
      setShareLoc(captured);
      setLocNotice('');
      if (alsoAttachToReceipt) {
        setSubmitted((prev) => {
          if (!prev) return prev;
          const policy = evaluateCartDeliveryPolicy(
            prev.order.metode,
            prev.order.items.map((i) => ({
              product: {harga: i.harga, jenis_barang: i.jenis_barang},
              qty: i.qty,
            })),
            captured,
            config
          );
          const itemsSub =
            prev.order.subtotal_barang ??
            prev.order.items.reduce((sum, i) => sum + i.subtotal, 0);
          const nextOngkir = policy.shippingFee;
          const updatedOrder: MarketplaceOrderPayload = {
            ...prev.order,
            shareloc: captured,
            maps_url: captured.maps_url,
            subtotal_barang: itemsSub,
            ...(policy.quote.distanceKm !== null ? {jarak_km: policy.quote.distanceKm} : {}),
            ongkir: nextOngkir,
            aturan_ongkir: policy.ruleLabel,
            total_harga: itemsSub + nextOngkir,
          };
          onOrderLocationUpdated?.(prev.order.order_id, captured);
          return {
            ...prev,
            order: updatedOrder,
            messageText: buildWhatsappMessage(config, updatedOrder),
            waUrl: buildWhatsappUrl(config, updatedOrder),
          };
        });
      }
      return captured;
    }

    setLocNotice(result.message || 'Gagal mengambil lokasi. Anda tetap bisa lanjut memesan.');
    return null;
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current) return;
    setFormError('');

    if (items.length === 0) {
      setFormError('Keranjang Anda masih kosong.');
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = normalizeWhatsappNumber(phone);
    if (!cleanName) {
      setFormError('Mohon tulis nama Anda.');
      return;
    }
    if (!cleanPhone || cleanPhone.length < 10 || cleanPhone.length > 15) {
      setFormError('Nomor HP belum lengkap. Contoh yang benar: 081234567890');
      return;
    }
    if (method === 'ANTAR' && !deliveryPolicy.canDeliver) {
      setFormError(
        `Antar barang Non-Subsidi/UMKM minimal ${formatRupiah(config.minDeliveryAmount)}. Tambah belanja ${formatRupiah(deliveryPolicy.shortfallAmount)} lagi atau pilih Ambil di Toko.`
      );
      return;
    }

    if (method === 'ANTAR' && !addressNote.trim()) {
      setFormError('Mohon tulis alamat atau patokan rumah Anda agar kurir tidak bingung.');
      return;
    }

    submittingLockRef.current = true;

    try {
      // 1. Quick ShareLoc capture only if not already pre-captured (capped at 2.5s so browser keeps WA click gesture)
      let finalLocation: ShareLocation | undefined = shareLoc ?? undefined;
      let lastLocErrorCode: string | undefined;
      if (autoShareLoc && !finalLocation) {
        setSubmitPhase('locating');
        const geo = await captureCurrentShareLocation(2500);
        if (geo.ok && geo.location) {
          finalLocation = geo.location;
          setShareLoc(geo.location);
          setLocNotice('');
        } else {
          lastLocErrorCode = geo.errorCode;
          if (geo.message) setLocNotice(geo.message);
        }
      }

      // 2. Evaluate final delivery policy & distance-based fee from captured GPS
      const finalPolicy = evaluateCartDeliveryPolicy(method, items, finalLocation, config);
      setSubmitPhase('sending');
      autoRetryRanRef.current = false;

      const draftOrder = buildMarketplaceOrder({
        items,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        method,
        paymentMethod,
        addressNote,
        shareloc: finalLocation,
        distanceKm: finalPolicy.quote.distanceKm,
        shippingFee: finalPolicy.shippingFee,
        ruleLabel: finalPolicy.ruleLabel,
      });

      // 3. Submit to Direct Bridge (/api/public/order) or GAS Gatekeeper (createOrder) and obtain official order_id
      const syncResult = await submitOrderNonBlocking(config, draftOrder);
      const finalOrder: MarketplaceOrderPayload = {
        ...draftOrder,
        order_id: syncResult.orderId || draftOrder.order_id,
        order_source: syncResult.source,
      };

      const messageText = buildWhatsappMessage(config, finalOrder);
      const waUrl = buildWhatsappUrl(config, finalOrder);

      setSubmitPhase('idle');
      onOrderPlaced?.(finalOrder, syncResult.reason);
      setSubmitted({
        order: finalOrder,
        waUrl,
        messageText,
        syncStatus: syncResult.reason,
        orderSource: syncResult.source,
        lastLocErrorCode,
      });
      onClearCart();
      if (syncResult.synced) {
        onOrderCompleted?.();
      }
    } finally {
      submittingLockRef.current = false;
      setSubmitPhase('idle');
    }
  };

  const handleCopyMessage = async () => {
    if (!submitted) return;
    const ok = await copyTextSafely(submitted.messageText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyOrderId = async () => {
    if (!submitted) return;
    const ok = await copyTextSafely(submitted.order.order_id);
    if (ok) {
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const shareLocFollowupUrl =
    submitted && submitted.order.shareloc
      ? buildShareLocFollowupUrl(
          config,
          submitted.order.order_id,
          submitted.order.nama_pembeli,
          submitted.order.shareloc
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      onClick={handleClose}
    >
      <div
        className="flex h-dvh w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5">
          <div className="flex items-center gap-2">
            <h2 id="cart-drawer-title" className="font-display text-base font-bold text-[#132232]">
              {submitted ? 'Pesanan Siap Dikirim' : 'Keranjang & Pesan'}
            </h2>
            {!submitted && totalUnits > 0 ? (
              <span className="text-xs font-medium text-[#556171] tabular-nums">
                · {totalUnits} barang
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup keranjang"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#3F4A41] transition hover:bg-[#F1F3EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="flex flex-1 flex-col overflow-y-auto p-5">
            {/* Official Order Confirmation Card with returned order_id */}
            <div className="rounded-2xl border border-[#DCE3DA] bg-[#F5F8F4] p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{color: config.themeColor}}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold text-[#132232]">
                    Pesanan Tercatat, {submitted.order.nama_pembeli}!
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#4E5950]">
                    {submitted.orderSource === 'bridge'
                      ? `Pesanan masuk ke server ${config.storeName}. Simpan nomor pesanan Anda di bawah ini.`
                      : submitted.orderSource === 'gas'
                        ? 'Pesanan tersimpan di Google Sheets toko. Simpan nomor pesanan Anda di bawah ini.'
                        : submitted.syncStatus === 'timeout_or_error'
                          ? 'Disimpan aman di HP dan akan otomatis dikirim ke toko saat sinyal lancar.'
                          : 'Ringkasan pesanan siap dikirim ke WhatsApp toko.'}
                  </p>
                </div>
              </div>

              {/* Prominent Order ID Badge */}
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#D4E2D5] bg-white px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#556171]">
                    Nomor Pesanan (Order ID)
                  </span>
                  <span
                    className="block truncate font-mono text-sm font-extrabold tabular-nums"
                    style={{color: config.themeColor}}
                  >
                    {submitted.order.order_id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyOrderId}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D7DCE5] bg-[#F6F7F9] px-2.5 text-xs font-semibold text-[#132232] hover:bg-[#EBEEE8]"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#1B5E20]" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#556171]" />
                      <span>Salin ID</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-[#E1E7DF] pt-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#556171]">Pembayaran</span>
                  <span className="font-semibold text-[#132232]">
                    {getPaymentMethodLabel(submitted.order.metode_bayar)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#556171]">Harga Barang</span>
                  <span className="font-semibold tabular-nums text-[#132232]">
                    {formatRupiah(
                      submitted.order.subtotal_barang ??
                        submitted.order.items.reduce((s, i) => s + i.subtotal, 0)
                    )}
                  </span>
                </div>
                {(submitted.order.subtotal_subsidi ?? 0) > 0 &&
                (submitted.order.subtotal_non_subsidi_umkm ?? 0) > 0 ? (
                  <div className="flex items-center justify-between text-[11px] text-[#6B756C]">
                    <span>Subsidi / Non-Subsidi &amp; UMKM</span>
                    <span className="tabular-nums">
                      {formatRupiah(submitted.order.subtotal_subsidi ?? 0)} /{' '}
                      {formatRupiah(submitted.order.subtotal_non_subsidi_umkm ?? 0)}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-[#556171]">
                    Ongkir
                    {typeof submitted.order.jarak_km === 'number' &&
                    !(
                      submitted.order.aturan_ongkir
                        ?.toLowerCase()
                        .includes('khusus barang subsidi') &&
                      (submitted.order.ongkir ?? 0) === 0
                    )
                      ? ` (${formatDistanceKm(submitted.order.jarak_km)})`
                      : ''}
                  </span>
                  <span className="font-semibold tabular-nums text-[#132232]">
                    {submitted.order.metode === 'AMBIL_TOKO'
                      ? 'Gratis (ambil di toko)'
                      : submitted.order.aturan_ongkir
                            ?.toLowerCase()
                            .includes('khusus barang subsidi') &&
                          (submitted.order.ongkir ?? 0) === 0
                        ? 'Gratis (Subsidi)'
                        : typeof submitted.order.jarak_km === 'number'
                          ? submitted.order.ongkir && submitted.order.ongkir > 0
                            ? formatRupiah(submitted.order.ongkir)
                            : 'Gratis'
                          : 'Dicek admin'}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E1E7DF] pt-2">
                  <span className="text-sm font-semibold text-[#132232]">Perkiraan Total</span>
                  <span
                    className="font-display text-lg font-bold tabular-nums"
                    style={{color: config.themeColor}}
                  >
                    {formatRupiah(submitted.order.total_harga)}
                  </span>
                </div>
              </div>
            </div>

            {/* ShareLoc status box */}
            <div className="mt-4 rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4.5 w-4.5 shrink-0"
                  style={{color: submitted.order.shareloc ? config.themeColor : '#6B756C'}}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-xs font-bold text-[#132232]">
                    Lokasi Rumah (ShareLoc)
                  </p>
                  {locLoading ? (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#556171]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Sedang mencari lokasi rumah Anda...</span>
                    </p>
                  ) : submitted.order.shareloc ? (
                    <div className="mt-0.5 space-y-0.5 text-xs text-[#556171]">
                      <p className="font-mono tabular-nums text-[#2A332C]">
                        {formatCoordinates(
                          submitted.order.shareloc.lat,
                          submitted.order.shareloc.lng
                        )}
                      </p>
                      <p className="text-[#1B5E20]">
                        Peta lokasi sudah ikut masuk ke pesan WhatsApp.
                      </p>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs leading-relaxed text-[#556171]">
                      {locNotice || 'Lokasi belum masuk. Tekan tombol di bawah agar kurir mudah mengantar.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {submitted.order.shareloc ? (
                  <>
                    <a
                      href={submitted.order.shareloc.maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] px-3 text-xs font-semibold text-[#132232] hover:bg-[#EBEEE8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Lihat di Peta</span>
                    </a>
                    {shareLocFollowupUrl ? (
                      <a
                        href={shareLocFollowupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs font-semibold text-[#132232] hover:bg-[#F6F7F9]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Kirim Peta Saja</span>
                      </a>
                    ) : null}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={locLoading}
                    onClick={() => void handleCaptureLocation(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] px-3.5 text-xs font-semibold text-[#132232] hover:bg-[#EBEEE8] disabled:opacity-60"
                  >
                    {locLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="h-3.5 w-3.5" />
                    )}
                    <span>{locLoading ? 'Mencari...' : 'Ambil Lokasi Rumah'}</span>
                  </button>
                )}
              </div>
            </div>

            {!submitted.waUrl ? (
              <div className="mt-4 rounded-xl border border-[#E7D8B1] bg-[#FCF8EC] p-3.5 text-xs leading-relaxed text-[#6E530A]">
                {isAdmin ? (
                  <>
                    Nomor WhatsApp toko belum diisi.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenSetup();
                      }}
                      className="font-semibold underline underline-offset-2"
                    >
                      Atur di Pengaturan Toko
                    </button>{' '}
                    agar tombol langsung membuka WhatsApp penjual.
                  </>
                ) : (
                  'Nomor WhatsApp toko belum diatur oleh Admin. Anda tetap bisa menyalin isi pesanan di bawah ini.'
                )}
              </div>
            ) : null}

            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-[#3F4A41]">Isi Pesan ke Toko</p>
              <pre className="whitespace-pre-wrap rounded-xl border border-[#E2E5EB] bg-[#FAFBF8] p-3.5 font-sans text-xs leading-relaxed text-[#2C352E]">
                {submitted.messageText}
              </pre>
            </div>

            <div className="mt-auto space-y-2.5 pt-5 pb-safe">
              {submitted.waUrl ? (
                <a
                  href={submitted.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{backgroundColor: config.themeColor}}
                  className="flex h-13 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition hover:opacity-95"
                >
                  <MessageCircle className="h-5 w-5" />
                  <span>Kirim ke WhatsApp Sekarang</span>
                </a>
              ) : null}

              <button
                type="button"
                onClick={handleCopyMessage}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D7DCE5] bg-white px-4 text-sm font-medium text-[#132232] transition hover:bg-[#F6F7F9]"
              >
                {copied ? <Check className="h-4 w-4 text-[#1B5E20]" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Pesan disalin' : 'Salin isi pesanan'}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-medium text-[#556171] transition hover:text-[#132232]"
              >
                Belanja lagi
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F2F4EF] text-[#556171]">
              <ShoppingBag className="h-7 w-7" strokeWidth={1.6} />
            </div>
            <p className="mt-4 font-display text-base font-bold text-[#132232]">
              Belum ada barang dipilih
            </p>
            <p className="mt-1 max-w-[28ch] text-sm text-[#556171]">
              Tekan tombol <strong>Pesan</strong> pada barang yang ingin Anda beli.
            </p>
            <button
              type="button"
              onClick={handleClose}
              style={{backgroundColor: config.themeColor}}
              className="mt-5 h-12 rounded-xl px-6 text-sm font-semibold text-white transition hover:opacity-95"
            >
              Pilih Barang
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {/* Step 1: Daftar Barang */}
              <p className="mb-3 font-display text-sm font-bold text-[#132232]">
                1. Barang yang Dipesan
              </p>
              <div className="divide-y divide-[#EBEDE8]">
                {items.map(({product, qty}) => (
                  <div key={product.id} className="flex gap-3 py-3 first:pt-0">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E2E5EB] bg-[#EEF1EC]">
                      <ProductMedia product={product} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-[#132232]">
                          {product.nama}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(product.id)}
                          aria-label={`Hapus ${product.nama}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#747E75] transition hover:bg-[#F7F1F0] hover:text-[#B3261E]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-[#556171] tabular-nums">
                        <span
                          style={
                            product.jenis_barang === 'SUBSIDI'
                              ? {color: config.themeColor}
                              : undefined
                          }
                          className={product.jenis_barang === 'SUBSIDI' ? 'font-semibold' : undefined}
                        >
                          {getProductTypeLabel(product.jenis_barang)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        {formatRupiah(product.harga)} / {product.satuan}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex h-10 items-center rounded-xl border border-[#D7DCE5] bg-[#F6F7F9]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, qty - 1)}
                            aria-label={`Kurangi jumlah ${product.nama}`}
                            className="flex h-10 w-10 items-center justify-center text-[#132232]"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="min-w-[2rem] text-center text-sm font-bold tabular-nums text-[#132232]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={qty >= product.stok_tersedia}
                            onClick={() => onUpdateQty(product.id, qty + 1)}
                            aria-label={`Tambah jumlah ${product.nama}`}
                            className="flex h-10 w-10 items-center justify-center text-[#132232] disabled:opacity-35"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-[#132232]">
                          {formatRupiah(product.harga * qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Step 2: Cara Terima Barang & Data Diri */}
              <div className="mt-5 border-t border-[#E2E5EB] pt-5">
                <p className="font-display text-sm font-bold text-[#132232]">
                  2. Cara Terima Barang
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMethod('AMBIL_TOKO')}
                    style={
                      method === 'AMBIL_TOKO'
                        ? {borderColor: config.themeColor, backgroundColor: '#FDF5F5'}
                        : undefined
                    }
                    className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                      method === 'AMBIL_TOKO'
                        ? 'shadow-xs'
                        : 'border-[#D7DCE5] bg-white hover:bg-[#F6F7F9]'
                    }`}
                  >
                    <Store
                      className="h-5 w-5"
                      style={{color: method === 'AMBIL_TOKO' ? config.themeColor : '#556171'}}
                    />
                    <span className="mt-2 text-xs font-bold text-[#132232]">Ambil di Toko</span>
                    <span className="mt-0.5 text-[11px] font-medium text-[#1B5E20]">
                      Gratis ongkir
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMethod('ANTAR');
                      setAutoShareLoc(true);
                    }}
                    style={
                      method === 'ANTAR'
                        ? {borderColor: config.themeColor, backgroundColor: '#FDF5F5'}
                        : undefined
                    }
                    className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                      method === 'ANTAR'
                        ? 'shadow-xs'
                        : 'border-[#D7DCE5] bg-white hover:bg-[#F6F7F9]'
                    }`}
                  >
                    <Home
                      className="h-5 w-5"
                      style={{color: method === 'ANTAR' ? config.themeColor : '#556171'}}
                    />
                    <span className="mt-2 text-xs font-bold text-[#132232]">Antar ke Rumah</span>
                    <span className="mt-0.5 text-[11px] text-[#556171]">
                      Sesuai jarak tempuh
                    </span>
                  </button>
                </div>

                {/* Policy-aware delivery box */}
                {method === 'ANTAR' ? (
                  deliveryPolicy.ruleCode === 'subsidi_free' ? (
                    <div className="mt-3 rounded-2xl border border-[#C9DFCA] bg-[#F1F8F1] p-3.5">
                      <p className="text-xs font-bold text-[#1B5E20]">
                        Gratis Ongkir (Khusus Barang Subsidi)
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#2F4F32]">
                        Pesanan Anda hanya berisi barang subsidi sehingga bisa langsung diantar ke
                        rumah tanpa minimal belanja dan gratis ongkir.
                      </p>
                    </div>
                  ) : deliveryPolicy.ruleCode === 'regular_below_min' ||
                    deliveryPolicy.ruleCode === 'mixed_below_min' ? (
                    <div className="mt-3 rounded-2xl border border-[#E7D8B1] bg-[#FCF8EC] p-3.5">
                      <p className="text-xs font-bold text-[#6E530A]">
                        Minimal Antar Belum Tercapai
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#6E530A] tabular-nums">
                        {deliveryPolicy.ruleCode === 'mixed_below_min'
                          ? `Pesanan campuran mengikuti aturan Non-Subsidi & UMKM (minimal ${formatRupiah(config.minDeliveryAmount)}). `
                          : `Antar barang Non-Subsidi & UMKM minimal ${formatRupiah(config.minDeliveryAmount)}. `}
                        Saat ini baru{' '}
                        <strong>{formatRupiah(deliveryPolicy.breakdown.regularSubtotal)}</strong>{' '}
                        (kurang{' '}
                        <strong>{formatRupiah(deliveryPolicy.shortfallAmount)}</strong> lagi).
                      </p>
                      {deliveryPolicy.ruleCode === 'mixed_below_min' ? (
                        <p className="mt-1 text-xs text-[#6E530A]">
                          Tip: pesan barang Subsidi saja secara terpisah agar langsung gratis ongkir.
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setMethod('AMBIL_TOKO')}
                          style={{borderColor: '#C59A1C', color: '#5A4304'}}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border bg-white px-3 text-xs font-bold transition hover:bg-[#FAF5E6]"
                        >
                          <Store className="h-3.5 w-3.5" />
                          <span>Ambil di Toko (Langsung Pesan)</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleClose}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs font-semibold text-[#132232] transition hover:bg-[#F6F7F9]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah Barang Lagi</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-[#DCE3DA] bg-[#F5F8F4] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#132232]">
                            Ongkir Mengikuti Jarak Rumah
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4E5950] tabular-nums">
                            {deliveryPolicy.breakdown.isMixed
                              ? 'Campuran: ikut aturan Non-Subsidi & UMKM · '
                              : ''}
                            {config.freeDeliveryRadiusKm > 0
                              ? `Gratis s/d ${formatDistanceKm(config.freeDeliveryRadiusKm)} · `
                              : ''}
                            dasar {formatRupiah(config.shippingBaseFee)} +{' '}
                            {formatRupiah(config.shippingPerKm)}/km
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={locLoading}
                          onClick={() => void handleCaptureLocation(false)}
                          style={{borderColor: config.themeColor, color: config.themeColor}}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border bg-white px-2.5 text-[11px] font-bold transition hover:bg-[#F5F8F4] disabled:opacity-60 whitespace-nowrap"
                        >
                          {locLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <LocateFixed className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {locLoading
                              ? 'Mencari...'
                              : shareLoc
                                ? 'Ubah Lokasi'
                                : 'Cek Jarak'}
                          </span>
                        </button>
                      </div>

                      <div className="mt-2.5 border-t border-[#E1E7DF] pt-2.5 text-xs">
                        {deliveryQuote.status === 'calculated' &&
                        deliveryQuote.distanceKm !== null ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#3F4A41] tabular-nums">
                                Perkiraan jarak:{' '}
                                <strong>{formatDistanceKm(deliveryQuote.distanceKm)}</strong>
                              </span>
                              <span
                                className="font-display font-bold tabular-nums"
                                style={{color: config.themeColor}}
                              >
                                {deliveryQuote.isFree
                                  ? 'Gratis Ongkir'
                                  : formatRupiah(deliveryQuote.shippingFee)}
                              </span>
                            </div>
                            {deliveryQuote.outOfRange ? (
                              <p className="text-[11px] font-medium text-[#9A6700]">
                                Jarak melewati batas antar biasa ({config.maxDeliveryRadiusKm} km).
                                Admin akan konfirmasi ongkir lewat WhatsApp.
                              </p>
                            ) : null}
                          </div>
                        ) : deliveryQuote.status === 'missing_store_pin' ? (
                          <p className="text-[11px] leading-relaxed text-[#4E5950]">
                            {shareLoc
                              ? 'Lokasi rumah sudah terkunci. Ongkir akan dihitung admin sesuai jarak.'
                              : 'Titik lokasi toko belum diatur. Ongkir dikonfirmasi admin sesuai jarak rumah Anda.'}
                          </p>
                        ) : (
                          <p className="text-[11px] leading-relaxed text-[#4E5950]">
                            {locNotice ||
                              'Tekan “Cek Jarak” di atas, atau biarkan otomatis dihitung saat menekan Pesan.'}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                ) : null}

                {/* Simple buyer fields */}
                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="buyer-name"
                      className="mb-1 block text-xs font-semibold text-[#2A332C]"
                    >
                      Nama Anda
                    </label>
                    <input
                      id="buyer-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Pak Budi / Bu Siti"
                      className="h-12 w-full rounded-xl border border-[#D7DCE5] bg-white px-3.5 text-sm text-[#132232] placeholder:text-[#8E978F] focus:border-[#C81D25] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="buyer-phone"
                      className="mb-1 block text-xs font-semibold text-[#2A332C]"
                    >
                      Nomor HP / WhatsApp
                    </label>
                    <input
                      id="buyer-phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Contoh: 081234567890"
                      className="h-12 w-full rounded-xl border border-[#D7DCE5] bg-white px-3.5 text-sm tabular-nums text-[#132232] placeholder:text-[#8E978F] focus:border-[#C81D25] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="buyer-address"
                      className="mb-1 block text-xs font-semibold text-[#2A332C]"
                    >
                      {method === 'ANTAR' ? 'Alamat / Patokan Rumah' : 'Catatan Tambahan (Opsional)'}
                    </label>
                    <textarea
                      id="buyer-address"
                      rows={2}
                      required={method === 'ANTAR'}
                      value={addressNote}
                      onChange={(e) => setAddressNote(e.target.value)}
                      placeholder={
                        method === 'ANTAR'
                          ? 'Contoh: Dusun..., RT 02 RW 01, dekat masjid / rumah pagar hijau'
                          : 'Contoh: diambil sore jam 4'
                      }
                      className="w-full rounded-xl border border-[#D7DCE5] bg-white px-3.5 py-2.5 text-sm text-[#132232] placeholder:text-[#8E978F] focus:border-[#C81D25] focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#2A332C]">
                      Cara Bayar
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {id: 'TUNAI', label: 'Tunai / COD'},
                          {id: 'TRANSFER', label: 'Transfer'},
                          {id: 'QRIS', label: 'QRIS'},
                        ] as const
                      ).map((opt) => {
                        const active = paymentMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPaymentMethod(opt.id)}
                            style={
                              active
                                ? {borderColor: config.themeColor, color: config.themeColor, backgroundColor: '#F3F8F3'}
                                : undefined
                            }
                            className={`h-10 rounded-xl border px-2 text-xs font-semibold transition ${
                              active
                                ? 'shadow-xs'
                                : 'border-[#D7DCE5] bg-white text-[#556171] hover:bg-[#F6F7F9]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-[#3F4A41]">
                    <input
                      type="checkbox"
                      checked={autoShareLoc}
                      onChange={(e) => setAutoShareLoc(e.target.checked)}
                      style={{accentColor: config.themeColor}}
                      className="h-4 w-4 shrink-0 rounded"
                    />
                    <span>Kirim lokasi peta (ShareLoc) otomatis agar mudah dicari</span>
                  </label>
                </div>

                {formError ? (
                  <p className="mt-3 rounded-xl bg-[#FDF3F3] px-3 py-2 text-xs font-semibold text-[#B3261E]">
                    {formError}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Sticky bottom totals & big friendly button */}
            <div className="pb-safe shrink-0 border-t border-[#E2E5EB] bg-white px-5 pt-3.5">
              <div className="mb-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between text-[#556171]">
                  <span>Harga Barang</span>
                  <span className="font-semibold tabular-nums text-[#132232]">
                    {formatRupiah(itemsSubtotal)}
                  </span>
                </div>
                {deliveryPolicy.breakdown.isMixed ? (
                  <>
                    <div className="flex items-center justify-between text-[11px] text-[#6B756C]">
                      <span>· Barang Subsidi</span>
                      <span className="tabular-nums">
                        {formatRupiah(deliveryPolicy.breakdown.subsidiSubtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#6B756C]">
                      <span>· Non-Subsidi &amp; UMKM</span>
                      <span className="tabular-nums">
                        {formatRupiah(deliveryPolicy.breakdown.regularSubtotal)}
                      </span>
                    </div>
                  </>
                ) : null}
                <div className="flex items-center justify-between text-[#556171]">
                  <span>
                    Ongkir
                    {deliveryPolicy.ruleCode !== 'subsidi_free' &&
                    deliveryQuote.status === 'calculated' &&
                    deliveryQuote.distanceKm !== null
                      ? ` (${formatDistanceKm(deliveryQuote.distanceKm)})`
                      : ''}
                  </span>
                  <span className="font-semibold tabular-nums text-[#132232]">
                    {method === 'AMBIL_TOKO'
                      ? 'Gratis'
                      : deliveryPolicy.ruleCode === 'subsidi_free'
                        ? 'Gratis (Subsidi)'
                        : deliveryBlocked
                          ? 'Belum memenuhi min.'
                          : deliveryQuote.status === 'calculated'
                            ? deliveryQuote.isFree
                              ? 'Gratis'
                              : formatRupiah(deliveryQuote.shippingFee)
                            : 'Sesuai jarak'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between border-t border-[#EAEDF2] pt-1.5">
                  <span className="text-sm font-bold text-[#132232]">Total Bayar</span>
                  <span
                    className="font-display text-lg font-extrabold tabular-nums"
                    style={{color: config.themeColor}}
                  >
                    {formatRupiah(grandTotal)}
                  </span>
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || deliveryBlocked}
                style={{
                  backgroundColor: deliveryBlocked ? '#CBD0C8' : config.themeColor,
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80"
              >
                {submitting ? (
                  <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin" />
                ) : (
                  <MessageCircle className="h-4.5 w-4.5 shrink-0" />
                )}
                <span>
                  {deliveryBlocked
                    ? `Minimal Antar ${formatRupiah(config.minDeliveryAmount)}`
                    : submitPhase === 'locating'
                      ? 'Mencari lokasi rumah...'
                      : submitPhase === 'sending'
                        ? 'Mengirim pesanan...'
                        : 'Buat Pesanan Sekarang'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
