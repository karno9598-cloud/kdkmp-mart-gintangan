import {
  DEFAULT_BRANDING,
  MAX_ORDER_HISTORY,
  REQUEST_TIMEOUT_MS,
  STORAGE_KEYS,
  cleanWhatsappNumber,
  isSafeHttpUrl,
  sanitizeHexColor,
  type MartSettings,
} from '../config/martConfig';
import type {DeliveryMode} from './delivery';
import {formatDistanceKm, formatRp} from './format';

export interface CoopPublicInfo {
  coopName: string;
  coopTagline: string;
  coopAddress: string;
  themeColor: string;
  accentColor: string;
  logoUrl: string;
  realtimeStream?: boolean;
  supportsDeliveryFee?: boolean;
  bridgeVersion?: string;
  adminWaNumber?: string;
  coopLat?: number | null;
  coopLng?: number | null;
}

export interface MartProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  unit: string;
  description: string;
  photoUrl: string;
  status: string;
}

export interface CartEntry {
  product: MartProduct;
  qty: number;
}

export type PaymentChoice = 'Transfer' | 'QRIS' | 'COD';

export interface SubmitOrderInput {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  paymentMethod: PaymentChoice;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  deliveryFee: number;
  notes: string;
  items: CartEntry[];
}

export interface OrderRecord {
  orderId: string;
  createdAt: string;
  syncedToServer: boolean;
  serverStatus: 'created' | 'server_busy' | 'tenant_mismatch';
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  paymentMethod: PaymentChoice;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  itemsSubtotal: number;
  deliveryFee: number;
  total: number;
  notes: string;
  customerLat?: number | null;
  customerLng?: number | null;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    unit: string;
    qty: number;
    price: number;
    subtotal: number;
  }>;
  waMessage: string;
  waUrl: string | null;
}

export type OrderSubmitResult =
  | {
      kind: 'created';
      orderId: string;
      itemsSubtotal: number;
      deliveryFee: number;
      total: number;
    }
  | {
      kind: 'tenant_mismatch';
      message: string;
    }
  | {
      kind: 'busy_or_error';
      message: string;
      httpStatus?: number;
    };

export interface CatalogFetchResult {
  items: MartProduct[];
  source: 'bridge' | 'gas' | 'cache' | 'empty';
  fetchedAt: number;
  warning?: string;
}

function sanitizePhotoUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('https://')) return s;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return '';
}

function normalizeProduct(raw: unknown, idx: number): MartProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  const statusRaw = String(item.status ?? item.status_tampil ?? 'TAMPIL').trim().toUpperCase();
  if (statusRaw === 'ARSIP' || statusRaw === 'ARCHIVED' || statusRaw === 'HIDDEN') {
    return null;
  }

  const name = String(item.name ?? item.nama ?? item.nama_barang ?? item.nama_produk ?? '').trim();
  if (!name) return null;

  const id = String(
    item.id ?? item.productId ?? item.sku ?? item.kode_produk ?? item.kode_barang ?? `P-${idx + 1}`
  ).trim();
  const sku = String(item.sku ?? item.kode_produk ?? item.kode_barang ?? id).trim();
  const category = String(item.category ?? item.kategori ?? 'Umum').trim() || 'Umum';
  const priceNum = Number(item.price ?? item.harga_jual ?? item.harga ?? item.harga_eceran ?? 0);
  const stockNum = Number(item.stock ?? item.stok ?? item.stok_tersedia ?? item.stok_akhir ?? 0);
  const unit = String(item.unit ?? item.satuan ?? 'pcs').trim() || 'pcs';
  const description = String(item.description ?? item.deskripsi ?? item.deskripsi_singkat ?? '').trim();
  const photoUrl = sanitizePhotoUrl(item.photoUrl ?? item.foto_url ?? item.imageUrl ?? item.image_url);

  return {
    id,
    sku,
    name,
    category,
    price: Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum) : 0,
    stock: Number.isFinite(stockNum) && stockNum >= 0 ? Math.floor(stockNum) : 0,
    unit,
    description,
    photoUrl,
    status: statusRaw,
  };
}

function extractItems(payload: unknown): MartProduct[] {
  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.data)) list = obj.data;
    else if (Array.isArray(obj.products)) list = obj.products;
    else if (Array.isArray(obj.catalog)) list = obj.catalog;
  }
  return list
    .map((entry, idx) => normalizeProduct(entry, idx))
    .filter((p): p is MartProduct => p !== null);
}

async function fetchJsonWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    if (!text.trim()) throw new Error('Empty response');
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      throw new Error('Non-JSON response');
    }
    return JSON.parse(text);
  } finally {
    window.clearTimeout(timer);
  }
}

export function readCachedCoopInfo(): CoopPublicInfo {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.coopInfoCache);
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(raw) as Partial<CoopPublicInfo>;
    return {
      coopName: String(parsed.coopName || DEFAULT_BRANDING.coopName).trim(),
      coopTagline: String(parsed.coopTagline || DEFAULT_BRANDING.coopTagline).trim(),
      coopAddress: String(parsed.coopAddress || DEFAULT_BRANDING.coopAddress).trim(),
      themeColor: sanitizeHexColor(parsed.themeColor, DEFAULT_BRANDING.themeColor),
      accentColor: sanitizeHexColor(parsed.accentColor, DEFAULT_BRANDING.accentColor),
      logoUrl: sanitizePhotoUrl(parsed.logoUrl) || DEFAULT_BRANDING.logoUrl,
      realtimeStream: Boolean(parsed.realtimeStream),
      supportsDeliveryFee: Boolean(parsed.supportsDeliveryFee),
      bridgeVersion: typeof parsed.bridgeVersion === 'string' ? parsed.bridgeVersion : undefined,
      adminWaNumber:
        typeof parsed.adminWaNumber === 'string'
          ? cleanWhatsappNumber(parsed.adminWaNumber)
          : undefined,
      coopLat:
        typeof parsed.coopLat === 'number' && Number.isFinite(parsed.coopLat)
          ? parsed.coopLat
          : null,
      coopLng:
        typeof parsed.coopLng === 'number' && Number.isFinite(parsed.coopLng)
          ? parsed.coopLng
          : null,
    };
  } catch {
    return DEFAULT_BRANDING;
  }
}

function writeCachedCoopInfo(info: CoopPublicInfo): void {
  try {
    localStorage.setItem(STORAGE_KEYS.coopInfoCache, JSON.stringify(info));
  } catch {
    // Ignore quota errors
  }
}

export function readCachedCatalog(): {items: MartProduct[]; fetchedAt: number} | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.catalogCache);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {items?: unknown; fetchedAt?: number};
    if (!Array.isArray(parsed.items) || typeof parsed.fetchedAt !== 'number') return null;
    return {
      items: parsed.items as MartProduct[],
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return null;
  }
}

function writeCachedCatalog(items: MartProduct[]): number {
  const fetchedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEYS.catalogCache, JSON.stringify({items, fetchedAt}));
  } catch {
    // Ignore quota errors
  }
  return fetchedAt;
}

function parseOptionalCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Number(n.toFixed(6));
}

function parseInfoPayload(payload: unknown, fallback: CoopPublicInfo): CoopPublicInfo {
  if (!payload || typeof payload !== 'object') return fallback;
  const obj = payload as Record<string, unknown>;
  const coopName = String(obj.coopName ?? obj.storeName ?? fallback.coopName).trim();
  const coopTagline = String(obj.coopTagline ?? obj.tagline ?? fallback.coopTagline).trim();
  const coopAddress = String(obj.coopAddress ?? obj.address ?? fallback.coopAddress).trim();
  const themeColor = sanitizeHexColor(
    typeof obj.themeColor === 'string' ? obj.themeColor : undefined,
    fallback.themeColor
  );
  const accentColor = sanitizeHexColor(
    typeof obj.accentColor === 'string' ? obj.accentColor : undefined,
    fallback.accentColor
  );
  const logoUrl = sanitizePhotoUrl(obj.logoUrl) || fallback.logoUrl;
  const rawWa = obj.adminWaNumber ?? obj.whatsapp ?? obj.waNumber ?? obj.adminWa;
  const adminWaNumber =
    typeof rawWa === 'string' && rawWa.trim()
      ? cleanWhatsappNumber(rawWa)
      : fallback.adminWaNumber;
  const coopLat =
    'coopLat' in obj || 'lat' in obj
      ? parseOptionalCoord(obj.coopLat ?? obj.lat, -90, 90)
      : fallback.coopLat ?? null;
  const coopLng =
    'coopLng' in obj || 'lng' in obj
      ? parseOptionalCoord(obj.coopLng ?? obj.lng, -180, 180)
      : fallback.coopLng ?? null;
  return {
    coopName: coopName || fallback.coopName,
    coopTagline: coopTagline || fallback.coopTagline,
    coopAddress: coopAddress || fallback.coopAddress,
    themeColor,
    accentColor,
    logoUrl,
    realtimeStream: Boolean(obj.realtimeStream),
    supportsDeliveryFee: Boolean(obj.supportsDeliveryFee),
    bridgeVersion: typeof obj.bridgeVersion === 'string' ? obj.bridgeVersion : undefined,
    adminWaNumber: adminWaNumber || undefined,
    coopLat,
    coopLng,
  };
}

export async function fetchCoopInfo(settings: MartSettings): Promise<CoopPublicInfo | null> {
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const payload = await fetchJsonWithTimeout(`${settings.bridgeBaseUrl}/api/public/info`);
      const next = parseInfoPayload(payload, readCachedCoopInfo());
      writeCachedCoopInfo(next);
      return next;
    } catch {
      // Fallback to GAS ping when available
    }
  }

  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    try {
      const url = new URL(settings.gasFallbackUrl);
      url.search = '';
      url.searchParams.set('action', 'ping');
      url.searchParams.set('tenantId', settings.tenantId);
      const payload = await fetchJsonWithTimeout(url.toString());
      const next = parseInfoPayload(payload, readCachedCoopInfo());
      writeCachedCoopInfo(next);
      return next;
    } catch {
      return null;
    }
  }

  return null;
}

export async function fetchCatalogLive(settings: MartSettings): Promise<CatalogFetchResult> {
  // 1. Primary: Server Bridge KDKMP Desa Gintangan
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const url = `${settings.bridgeBaseUrl}/api/public/catalog?refresh=1`;
      const payload = await fetchJsonWithTimeout(url);
      const items = extractItems(payload);
      if (items.length > 0 || !isSafeHttpUrl(settings.gasFallbackUrl)) {
        const fetchedAt = writeCachedCatalog(items);
        return {items, source: 'bridge', fetchedAt};
      }
    } catch {
      // Proceed to GAS fallback when configured
    }
  }

  // 2. Optional Fallback: Google Apps Script Gatekeeper
  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    try {
      const url = new URL(settings.gasFallbackUrl);
      url.search = '';
      url.searchParams.set('action', 'getCatalog');
      url.searchParams.set('tenantId', settings.tenantId);
      const payload = await fetchJsonWithTimeout(url.toString());
      const items = extractItems(payload);
      const fetchedAt = writeCachedCatalog(items);
      return {items, source: 'gas', fetchedAt};
    } catch {
      // Proceed to localStorage snapshot
    }
  }

  // 3. Offline / Error fallback: cached snapshot
  const cached = readCachedCatalog();
  if (cached && cached.items.length > 0) {
    return {
      items: cached.items,
      source: 'cache',
      fetchedAt: cached.fetchedAt,
      warning: 'Menampilkan stok tersimpan sementara server belum dapat dijangkau.',
    };
  }

  return {
    items: [],
    source: 'empty',
    fetchedAt: Date.now(),
    warning: 'Belum dapat memuat katalog stok tersedia. Periksa koneksi internet lalu tekan Segarkan.',
  };
}

export async function submitOrderToGasFallback(
  settings: MartSettings,
  orderPayload: Record<string, unknown>,
  localSubtotal: number,
  localDeliveryFee: number
): Promise<OrderSubmitResult | null> {
  if (!isSafeHttpUrl(settings.gasFallbackUrl)) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(settings.gasFallbackUrl, {
      method: 'POST',
      signal: controller.signal,
      // text/plain avoids CORS preflight on Google Apps Script Web Apps
      headers: {'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json'},
      body: JSON.stringify({action: 'createOrder', ...orderPayload}),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = (await res.text()).trim();
    if (!res.ok || contentType.includes('text/html') || text.startsWith('<') || !text) {
      return null;
    }
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.ok !== true) return null;

    const orderId = String(parsed.order_id ?? parsed.orderId ?? '').trim();
    const serverSubtotal = Number(parsed.items_subtotal ?? parsed.itemsSubtotal);
    const serverDeliveryFee = Number(parsed.delivery_fee ?? parsed.deliveryFee);
    const serverTotal = Number(parsed.total);
    const itemsSubtotal = Number.isFinite(serverSubtotal) ? Math.round(serverSubtotal) : localSubtotal;
    const deliveryFee = Number.isFinite(serverDeliveryFee)
      ? Math.round(serverDeliveryFee)
      : localDeliveryFee;
    const total = Number.isFinite(serverTotal) ? Math.round(serverTotal) : itemsSubtotal + deliveryFee;

    return {
      kind: 'created',
      orderId: orderId || `ORD-${Date.now().toString(36).toUpperCase()}`,
      itemsSubtotal,
      deliveryFee,
      total,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitOrderToBridge(
  settings: MartSettings,
  input: SubmitOrderInput
): Promise<OrderSubmitResult> {
  const localSubtotal = input.items.reduce((sum, it) => sum + it.product.price * it.qty, 0);
  const localDeliveryFee = input.deliveryMode === 'DELIVERY' ? Math.round(input.deliveryFee) : 0;

  const payloadObj: Record<string, unknown> = {
    tenantId: settings.tenantId,
    customerName: input.customerName.trim(),
    customerPhone: cleanWhatsappNumber(input.customerPhone),
    customerAddress:
      input.deliveryMode === 'DELIVERY'
        ? input.customerAddress.trim()
        : input.customerAddress.trim() || 'Ambil di Toko',
    paymentMethod: input.paymentMethod,
    deliveryMode: input.deliveryMode,
    ...(input.deliveryMode === 'DELIVERY' && input.distanceKm > 0
      ? {distanceKm: Number(input.distanceKm.toFixed(1))}
      : {}),
    deliveryFee: localDeliveryFee,
    notes: input.notes.trim(),
    items: input.items.map((it) => ({
      productId: it.product.id,
      sku: it.product.sku,
      name: it.product.name,
      qty: it.qty,
      price: it.product.price,
    })),
  };

  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(`${settings.bridgeBaseUrl}/api/public/order`, {
        method: 'POST',
        signal: controller.signal,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payloadObj),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const text = await res.text();
      const trimmed = text.trim();

      if (res.status === 409) {
        let errCode = '';
        try {
          const parsed = JSON.parse(trimmed) as Record<string, unknown>;
          errCode = String(parsed.error || parsed.code || '');
        } catch {
          // ignore parse error
        }
        return {
          kind: 'tenant_mismatch',
          message:
            errCode === 'TENANT_MISMATCH' || !errCode
              ? 'Konfigurasi Tenant ID toko tidak cocok dengan Server Bridge. Hubungi pengelola untuk memeriksa Pengaturan Ongkir & WA.'
              : errCode,
        };
      }

      if (res.ok && !contentType.includes('text/html') && !trimmed.startsWith('<') && trimmed) {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (parsed.ok === false) {
          if (parsed.error === 'TENANT_MISMATCH' || parsed.code === 'TENANT_MISMATCH') {
            return {
              kind: 'tenant_mismatch',
              message: 'Konfigurasi toko (Tenant ID) tidak cocok dengan server.',
            };
          }
        } else {
          const orderId = String(parsed.order_id ?? parsed.orderId ?? '').trim();
          const serverSubtotal = Number(parsed.items_subtotal);
          const serverDeliveryFee = Number(parsed.delivery_fee);
          const serverTotal = Number(parsed.total);

          const itemsSubtotal = Number.isFinite(serverSubtotal)
            ? Math.round(serverSubtotal)
            : localSubtotal;
          const deliveryFee = Number.isFinite(serverDeliveryFee)
            ? Math.round(serverDeliveryFee)
            : localDeliveryFee;
          const total = Number.isFinite(serverTotal)
            ? Math.round(serverTotal)
            : itemsSubtotal + deliveryFee;

          return {
            kind: 'created',
            orderId: orderId || `ORD-${Date.now().toString(36).toUpperCase()}`,
            itemsSubtotal,
            deliveryFee,
            total,
          };
        }
      }
    } catch {
      // Fall through to Google Sheets Gatekeeper fallback
    } finally {
      window.clearTimeout(timer);
    }
  }

  // Fallback to Google Sheets Gatekeeper (action: "createOrder" -> tab Order_Marketplace)
  const gasCreated = await submitOrderToGasFallback(
    settings,
    payloadObj,
    localSubtotal,
    localDeliveryFee
  );
  if (gasCreated) {
    return gasCreated;
  }

  return {
    kind: 'busy_or_error',
    message:
      'Antrean server sedang sibuk atau waktu tunggu habis, pesanan tetap bisa dikirim langsung lewat WhatsApp.',
  };
}

export function buildWhatsappOrderMessage(
  coopName: string,
  order: Pick<
    OrderRecord,
    | 'orderId'
    | 'customerName'
    | 'customerPhone'
    | 'deliveryMode'
    | 'distanceKm'
    | 'customerAddress'
    | 'paymentMethod'
    | 'items'
    | 'itemsSubtotal'
    | 'deliveryFee'
    | 'total'
    | 'notes'
    | 'customerLat'
    | 'customerLng'
  >
): string {
  const pickupLabel =
    order.deliveryMode === 'DELIVERY'
      ? `Delivery Order (${order.distanceKm > 0 ? formatDistanceKm(order.distanceKm) : 'jarak dikonfirmasi'})`
      : 'Ambil di Toko';

  const hasPin =
    typeof order.customerLat === 'number' &&
    typeof order.customerLng === 'number' &&
    Number.isFinite(order.customerLat) &&
    Number.isFinite(order.customerLng);

  const lines: string[] = [
    `Halo Admin ${coopName}, saya ingin pesan:`,
    '',
    `Kode Pesanan: ${order.orderId}`,
    `Nama: ${order.customerName}`,
    `No. HP: ${order.customerPhone}`,
    `Pengambilan: ${pickupLabel}`,
    `Alamat: ${order.customerAddress || '-'}`,
    ...(hasPin && order.deliveryMode === 'DELIVERY'
      ? [
          `Titik Lokasi Maps: https://www.google.com/maps?q=${order.customerLat!.toFixed(6)},${order.customerLng!.toFixed(6)}`,
        ]
      : []),
    `Pembayaran: ${order.paymentMethod}`,
    '',
    'Daftar Barang:',
  ];

  order.items.forEach((it, idx) => {
    lines.push(`${idx + 1}. ${it.name} x${it.qty} @ ${formatRp(it.price)} = ${formatRp(it.subtotal)}`);
  });

  const unconfirmedDelivery =
    order.deliveryMode === 'DELIVERY' && order.distanceKm <= 0 && order.deliveryFee <= 0;

  lines.push('', `Subtotal Barang: ${formatRp(order.itemsSubtotal)}`);
  if (order.deliveryMode === 'DELIVERY') {
    lines.push(
      unconfirmedDelivery
        ? 'Uang Transport: Dikonfirmasi admin via WA'
        : `Uang Transport: ${formatRp(order.deliveryFee)}`
    );
  }
  lines.push(
    unconfirmedDelivery
      ? `*Subtotal Sementara (belum termasuk ongkir): ${formatRp(order.itemsSubtotal)}*`
      : `*Total Pembayaran: ${formatRp(order.total)}*`
  );
  lines.push('', `Catatan: ${order.notes || '-'}`);
  lines.push(
    '',
    'Mohon konfirmasi stok & nominal akhir sebelum saya melakukan pembayaran/transfer. Pesanan akan diproses resmi di POS KDKMP Desa Gintangan setelah deal. Terima kasih!'
  );

  return lines.join('\n');
}

export function buildWhatsappLink(adminWaNumber: string, message: string): string | null {
  const cleaned = cleanWhatsappNumber(adminWaNumber);
  if (!cleaned) return null;
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`;
}

// --- Local persistence helpers (cart, buyer draft, max 10 order history) ---

export function readStoredCart(): CartEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.cart);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CartEntry =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        'product' in entry &&
        'qty' in entry &&
        typeof (entry as CartEntry).qty === 'number' &&
        (entry as CartEntry).qty > 0
    );
  } catch {
    return [];
  }
}

export function writeStoredCart(cart: CartEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
  } catch {
    // Ignore quota errors
  }
}

export interface BuyerDraft {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  paymentMethod: PaymentChoice;
  deliveryMode: DeliveryMode;
  distanceInput: string;
  notes: string;
  customerLat: number | null;
  customerLng: number | null;
  gpsLabel: string;
}

const EMPTY_BUYER_DRAFT: BuyerDraft = {
  customerName: '',
  customerPhone: '',
  customerAddress: '',
  paymentMethod: 'Transfer',
  deliveryMode: 'PICKUP',
  distanceInput: '',
  notes: '',
  customerLat: null,
  customerLng: null,
  gpsLabel: '',
};

function parseDraftCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Number(n.toFixed(6));
}

export function readBuyerDraft(): BuyerDraft {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.buyerDraft);
    if (!raw) return {...EMPTY_BUYER_DRAFT};
    const parsed = JSON.parse(raw) as Partial<BuyerDraft>;
    const pay = parsed.paymentMethod;
    return {
      customerName: String(parsed.customerName || ''),
      customerPhone: String(parsed.customerPhone || ''),
      customerAddress: String(parsed.customerAddress || ''),
      paymentMethod: pay === 'QRIS' || pay === 'COD' || pay === 'Transfer' ? pay : 'Transfer',
      deliveryMode: parsed.deliveryMode === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
      distanceInput: String(parsed.distanceInput || ''),
      notes: String(parsed.notes || ''),
      customerLat: parseDraftCoord(parsed.customerLat, -90, 90),
      customerLng: parseDraftCoord(parsed.customerLng, -180, 180),
      gpsLabel: String(parsed.gpsLabel || ''),
    };
  } catch {
    return {...EMPTY_BUYER_DRAFT};
  }
}

export function writeBuyerDraft(draft: BuyerDraft): void {
  try {
    localStorage.setItem(STORAGE_KEYS.buyerDraft, JSON.stringify(draft));
  } catch {
    // Ignore quota errors
  }
}

export function readOrderHistory(): OrderRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ordersHistory);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderRecord[]).slice(0, MAX_ORDER_HISTORY) : [];
  } catch {
    return [];
  }
}

export function prependOrderHistory(record: OrderRecord): OrderRecord[] {
  const existing = readOrderHistory().filter((item) => item.orderId !== record.orderId);
  const next = [record, ...existing].slice(0, MAX_ORDER_HISTORY);
  try {
    localStorage.setItem(STORAGE_KEYS.ordersHistory, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export async function saveSettingsToCentralDb(
  settings: MartSettings
): Promise<{ok: boolean; message: string}> {
  const payload = {
    tenantId: settings.tenantId,
    adminWaNumber: settings.adminWaNumber,
    coopLat: settings.delivery.coopLat,
    coopLng: settings.delivery.coopLng,
    delivery: settings.delivery,
    paymentInfo: settings.paymentInfo,
    updatedAt: new Date().toISOString(),
  };

  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(`${settings.bridgeBaseUrl}/api/public/settings`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        return {ok: true, message: 'Pengaturan berhasil disinkronkan ke Server Bridge.'};
      }
    } catch {
      // fallback
    }
  }

  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(settings.gasFallbackUrl, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json'},
        body: JSON.stringify({action: 'updateSettings', ...payload}),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      const text = (await res.text()).trim();
      if (res.ok && text) {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed.ok === true) {
          return {ok: true, message: 'Pengaturan tersinkron ke Spreadsheet pusat.'};
        }
      }
    } catch {
      // fallback
    }
  }

  return {
    ok: false,
    message:
      'Pengaturan tersimpan lokal. Aktifkan /api/public/settings atau action updateSettings di Code.gs untuk sinkronisasi live.',
  };
}

export async function saveImageOverridesToCentralDb(
  settings: MartSettings,
  overrides: Record<string, string>
): Promise<{ok: boolean; message: string}> {
  const payload = {
    tenantId: settings.tenantId,
    overrides,
    updatedAt: new Date().toISOString(),
  };

  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(`${settings.bridgeBaseUrl}/api/public/images`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) return {ok: true, message: 'Gambar produk tersinkron ke server.'};
    } catch {
      // fallback
    }
  }

  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(settings.gasFallbackUrl, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json'},
        body: JSON.stringify({action: 'updateImages', ...payload}),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      const text = (await res.text()).trim();
      if (res.ok && text) {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed.ok === true) return {ok: true, message: 'Gambar produk tersinkron ke Spreadsheet.'};
      }
    } catch {
      // fallback
    }
  }

  return {ok: false, message: 'Gambar tersimpan lokal.'};
}

export const GAS_SETTINGS_IMAGES_SNIPPET = `// Tambahkan ke doPost(e) pada Code.gs v10.1 untuk sinkronisasi live Pengaturan & Gambar Produk
if (body.action === 'updateSettings') {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Config_Mart') || ss.insertSheet('Config_Mart');
  sh.clear();
  sh.appendRow(['key', 'value']);
  sh.appendRow(['tenant_id', body.tenantId || '']);
  sh.appendRow(['admin_wa', body.adminWaNumber || '']);
  sh.appendRow(['coop_lat', body.delivery ? body.delivery.coopLat : '']);
  sh.appendRow(['coop_lng', body.delivery ? body.delivery.coopLng : '']);
  sh.appendRow(['updated_at', body.updatedAt || new Date().toISOString()]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
if (body.action === 'updateImages') {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Product_Images') || ss.insertSheet('Product_Images');
  sh.clear();
  sh.appendRow(['product_id', 'photo_url', 'updated_at']);
  var map = body.overrides || {};
  for (var id in map) {
    sh.appendRow([id, map[id], body.updatedAt || new Date().toISOString()]);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}`;

