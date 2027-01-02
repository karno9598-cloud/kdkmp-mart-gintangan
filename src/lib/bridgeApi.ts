import {
  DEFAULT_BRANDING,
  MAX_ORDER_HISTORY,
  REQUEST_TIMEOUT_MS,
  STORAGE_KEYS,
  cleanWhatsappNumber,
  isSafeHttpUrl,
  sanitizeHexColor,
  type DeliveryDefaults,
  type MartSettings,
} from '../config/martConfig';
import {isValidProductImageValue} from './accessStore';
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
  delivery?: Partial<DeliveryDefaults>;
  paymentInfo?: string[];
  settingsUpdatedAt?: string;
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
      delivery:
        parsed.delivery && typeof parsed.delivery === 'object'
          ? parsed.delivery
          : undefined,
      paymentInfo: Array.isArray(parsed.paymentInfo)
        ? parsed.paymentInfo.map((l) => String(l || '').trim()).filter(Boolean)
        : undefined,
      settingsUpdatedAt:
        typeof parsed.settingsUpdatedAt === 'string' ? parsed.settingsUpdatedAt : undefined,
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
    delivery: fallback.delivery,
    paymentInfo: fallback.paymentInfo,
    settingsUpdatedAt: fallback.settingsUpdatedAt,
  };
}

function applyRemoteSettingsObject(
  target: CoopPublicInfo,
  obj: Record<string, unknown>
): boolean {
  let hasAny = false;
  const rawWa = obj.adminWaNumber ?? obj.admin_wa ?? obj.whatsapp ?? obj.waNumber ?? obj.adminWa;
  if (typeof rawWa === 'string' && rawWa.trim()) {
    const cleaned = cleanWhatsappNumber(rawWa);
    if (cleaned) {
      target.adminWaNumber = cleaned;
      hasAny = true;
    }
  }

  let deliveryObj: Record<string, unknown> | null = null;
  if (obj.delivery && typeof obj.delivery === 'object' && !Array.isArray(obj.delivery)) {
    deliveryObj = obj.delivery as Record<string, unknown>;
  } else if (typeof obj.delivery_json === 'string' && obj.delivery_json.trim()) {
    try {
      const parsed = JSON.parse(obj.delivery_json) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        deliveryObj = parsed as Record<string, unknown>;
      }
    } catch {
      // ignore invalid JSON
    }
  }

  const latVal = parseOptionalCoord(
    obj.coopLat ?? obj.coop_lat ?? obj.lat ?? deliveryObj?.coopLat,
    -90,
    90
  );
  const lngVal = parseOptionalCoord(
    obj.coopLng ?? obj.coop_lng ?? obj.lng ?? deliveryObj?.coopLng,
    -180,
    180
  );
  if (latVal !== null) {
    target.coopLat = latVal;
    hasAny = true;
  } else if ('coopLat' in obj && obj.coopLat === null) {
    target.coopLat = null;
  }
  if (lngVal !== null) {
    target.coopLng = lngVal;
    hasAny = true;
  } else if ('coopLng' in obj && obj.coopLng === null) {
    target.coopLng = null;
  }

  if (deliveryObj) {
    const nextDelivery: Partial<DeliveryDefaults> = {...(target.delivery || {})};
    if (latVal !== null) nextDelivery.coopLat = latVal;
    if (lngVal !== null) nextDelivery.coopLng = lngVal;
    const numField = (k: keyof DeliveryDefaults) => {
      const v = Number(deliveryObj?.[k]);
      return Number.isFinite(v) ? v : undefined;
    };
    const baseKm = numField('baseKm');
    const baseFee = numField('baseFee');
    const perKmFee = numField('perKmFee');
    const roundTo = numField('roundTo');
    const maxDistanceKm = numField('maxDistanceKm');
    const freeDeliveryMinSubtotal = numField('freeDeliveryMinSubtotal');
    if (baseKm !== undefined && baseKm >= 0) nextDelivery.baseKm = baseKm;
    if (baseFee !== undefined && baseFee >= 0) nextDelivery.baseFee = baseFee;
    if (perKmFee !== undefined && perKmFee >= 0) nextDelivery.perKmFee = perKmFee;
    if (roundTo !== undefined && roundTo > 0) nextDelivery.roundTo = roundTo;
    if (maxDistanceKm !== undefined && maxDistanceKm >= 1) nextDelivery.maxDistanceKm = maxDistanceKm;
    if (freeDeliveryMinSubtotal !== undefined && freeDeliveryMinSubtotal >= 0) {
      nextDelivery.freeDeliveryMinSubtotal = freeDeliveryMinSubtotal;
    }
    target.delivery = nextDelivery;
    hasAny = true;
  }

  let payList: string[] | null = null;
  if (Array.isArray(obj.paymentInfo)) {
    payList = obj.paymentInfo.map((l) => String(l || '').trim()).filter(Boolean);
  } else if (typeof obj.payment_json === 'string' && obj.payment_json.trim()) {
    try {
      const parsed = JSON.parse(obj.payment_json) as unknown;
      if (Array.isArray(parsed)) {
        payList = parsed.map((l) => String(l || '').trim()).filter(Boolean);
      }
    } catch {
      // ignore invalid JSON
    }
  }
  if (payList && payList.length > 0) {
    target.paymentInfo = payList;
    hasAny = true;
  }

  const updated = obj.updatedAt ?? obj.updated_at;
  if (typeof updated === 'string' && updated.trim()) {
    target.settingsUpdatedAt = updated.trim();
  }

  return hasAny;
}

export async function fetchCoopInfo(settings: MartSettings): Promise<CoopPublicInfo | null> {
  const cached = readCachedCoopInfo();
  let baseInfo: CoopPublicInfo | null = null;
  let remoteSettingsLoaded = false;

  // 1. Try Bridge Server info & settings
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const payload = await fetchJsonWithTimeout(`${settings.bridgeBaseUrl}/api/public/info`);
      baseInfo = parseInfoPayload(payload, cached);
    } catch {
      // ignore
    }

    try {
      const settingsPayload = await fetchJsonWithTimeout(
        `${settings.bridgeBaseUrl}/api/public/settings?_t=${Date.now()}`
      );
      if (settingsPayload && typeof settingsPayload === 'object') {
        const obj = settingsPayload as Record<string, unknown>;
        if (obj.ok !== false) {
          const target = baseInfo ?? {...cached};
          if (applyRemoteSettingsObject(target, obj)) {
            baseInfo = target;
            remoteSettingsLoaded = true;
          }
        }
      }
    } catch {
      // Bridge doesn't have /api/public/settings -> fall through to GAS getSettings!
    }
  }

  // 2. Try Google Sheets Gatekeeper (ALWAYS try getSettings if Bridge didn't provide settings!)
  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    if (!baseInfo) {
      try {
        const url = new URL(settings.gasFallbackUrl);
        url.search = '';
        url.searchParams.set('action', 'ping');
        url.searchParams.set('tenantId', settings.tenantId);
        const payload = await fetchJsonWithTimeout(url.toString());
        baseInfo = parseInfoPayload(payload, cached);
      } catch {
        // ignore
      }
    }

    if (!remoteSettingsLoaded) {
      // 2a. Try custom action getSettings
      try {
        const url = new URL(settings.gasFallbackUrl);
        url.search = '';
        url.searchParams.set('action', 'getSettings');
        url.searchParams.set('tenantId', settings.tenantId);
        url.searchParams.set('_t', String(Date.now()));
        const payload = await fetchJsonWithTimeout(url.toString());
        if (payload && typeof payload === 'object') {
          const obj = payload as Record<string, unknown>;
          if (obj.ok === true) {
            const target = baseInfo ?? {...cached};
            if (applyRemoteSettingsObject(target, obj)) {
              baseInfo = target;
              remoteSettingsLoaded = true;
            }
          }
        }
      } catch {
        // ignore
      }

      // 2b. Native v10.1 fallback: pull sheet Config_Mart (guaranteed supported)
      if (!remoteSettingsLoaded) {
        try {
          const url = new URL(settings.gasFallbackUrl);
          url.search = '';
          url.searchParams.set('action', 'pull');
          url.searchParams.set('sheet', 'Config_Mart');
          url.searchParams.set('tenantId', settings.tenantId);
          url.searchParams.set('_t', String(Date.now()));
          const payload = await fetchJsonWithTimeout(url.toString());
          if (payload && typeof payload === 'object') {
            const obj = payload as Record<string, unknown>;
            if (obj.ok === true && Array.isArray(obj.rows) && obj.rows.length > 0) {
              const mappedCfg: Record<string, unknown> = {};
              for (const r of obj.rows) {
                if (r && typeof r === 'object' && 'key' in r) {
                  mappedCfg[String((r as {key: unknown}).key)] = (r as {value: unknown}).value;
                }
              }
              const target = baseInfo ?? {...cached};
              if (applyRemoteSettingsObject(target, mappedCfg)) {
                baseInfo = target;
                remoteSettingsLoaded = true;
              }
            }
          }
        } catch {
          // ignore
        }
      }
    }
  }

  if (baseInfo) {
    writeCachedCoopInfo(baseInfo);
    return baseInfo;
  }

  return null;
}

function sanitizeImageOverridesMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && isValidProductImageValue(v)) {
      clean[String(k)] = v;
    }
  }
  return clean;
}

export async function fetchRemoteImageOverrides(
  settings: MartSettings
): Promise<Record<string, string> | null> {
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    try {
      const payload = await fetchJsonWithTimeout(
        `${settings.bridgeBaseUrl}/api/public/images?_t=${Date.now()}`
      );
      if (payload && typeof payload === 'object') {
        const obj = payload as Record<string, unknown>;
        if (obj.ok === true && obj.overrides && typeof obj.overrides === 'object') {
          return sanitizeImageOverridesMap(obj.overrides);
        }
      }
    } catch {
      // Fall through to GAS
    }
  }

  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    // 1. Try action getImages
    try {
      const url = new URL(settings.gasFallbackUrl);
      url.search = '';
      url.searchParams.set('action', 'getImages');
      url.searchParams.set('tenantId', settings.tenantId);
      url.searchParams.set('_t', String(Date.now()));
      const payload = await fetchJsonWithTimeout(url.toString());
      if (payload && typeof payload === 'object') {
        const obj = payload as Record<string, unknown>;
        if (obj.ok === true && obj.overrides && typeof obj.overrides === 'object') {
          return sanitizeImageOverridesMap(obj.overrides);
        }
      }
    } catch {
      // ignore
    }

    // 2. Native v10.1 fallback: pull sheet Product_Images (guaranteed supported)
    try {
      const url = new URL(settings.gasFallbackUrl);
      url.search = '';
      url.searchParams.set('action', 'pull');
      url.searchParams.set('sheet', 'Product_Images');
      url.searchParams.set('tenantId', settings.tenantId);
      url.searchParams.set('_t', String(Date.now()));
      const payload = await fetchJsonWithTimeout(url.toString());
      if (payload && typeof payload === 'object') {
        const obj = payload as Record<string, unknown>;
        if (obj.ok === true && Array.isArray(obj.rows) && obj.rows.length > 0) {
          const clean: Record<string, string> = {};
          for (const r of obj.rows) {
            if (r && typeof r === 'object') {
              const rowObj = r as Record<string, unknown>;
              const pid = String(rowObj.product_id || rowObj.productId || rowObj.id || '').trim();
              const photo = String(rowObj.photo_url || rowObj.photoUrl || rowObj.url || '').trim();
              if (pid && photo && isValidProductImageValue(photo)) {
                clean[pid] = photo;
              }
            }
          }
          if (Object.keys(clean).length > 0) {
            return clean;
          }
        }
      }
    } catch {
      // ignore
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
    if (!Array.isArray(parsed)) return [];
    const realOrders = (parsed as OrderRecord[])
      .filter((item) => item && typeof item.orderId === 'string' && !item.orderId.startsWith('ORD-SIM-'))
      .slice(0, MAX_ORDER_HISTORY);
    if (realOrders.length !== parsed.length) {
      try {
        localStorage.setItem(STORAGE_KEYS.ordersHistory, JSON.stringify(realOrders));
      } catch {
        // Ignore quota errors
      }
    }
    return realOrders;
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

  // 1. Try Bridge Server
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

  // 2. Try Google Sheets Gatekeeper
  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    // Strategy A: Native v10.1 upsertBatch to sheet Config_Mart (instant live support)
    try {
      const configRows = [
        {key: 'tenant_id', value: settings.tenantId},
        {key: 'admin_wa', value: settings.adminWaNumber},
        {
          key: 'coop_lat',
          value: settings.delivery.coopLat !== null ? settings.delivery.coopLat : '',
        },
        {
          key: 'coop_lng',
          value: settings.delivery.coopLng !== null ? settings.delivery.coopLng : '',
        },
        {key: 'delivery_json', value: JSON.stringify(settings.delivery || {})},
        {key: 'payment_json', value: JSON.stringify(settings.paymentInfo || [])},
        {key: 'updated_at', value: new Date().toISOString()},
      ];
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(settings.gasFallbackUrl, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json'},
        body: JSON.stringify({
          action: 'upsertBatch',
          tenantId: settings.tenantId,
          sheet: 'Config_Mart',
          keyField: 'key',
          rows: configRows,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      const text = (await res.text()).trim();
      if (res.ok && text) {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed.ok === true) {
          return {ok: true, message: 'Pengaturan tersinkron ke Spreadsheet pusat & live ke semua pengguna.'};
        }
      }
    } catch {
      // fallback to updateSettings
    }

    // Strategy B: Custom action updateSettings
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
    message: 'Pengaturan tersimpan lokal. Periksa koneksi internet ke Google Sheets.',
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
    // Strategy A: Native v10.1 upsertBatch to sheet Product_Images (instant live support)
    try {
      const rows = Object.entries(overrides).map(([productId, photoUrl]) => ({
        product_id: productId,
        photo_url: photoUrl,
        updated_at: new Date().toISOString(),
      }));
      if (rows.length > 0) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        const res = await fetch(settings.gasFallbackUrl, {
          method: 'POST',
          headers: {'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json'},
          body: JSON.stringify({
            action: 'upsertBatch',
            tenantId: settings.tenantId,
            sheet: 'Product_Images',
            keyField: 'product_id',
            rows,
          }),
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        const text = (await res.text()).trim();
        if (res.ok && text) {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          if (parsed.ok === true) {
            return {ok: true, message: 'Gambar produk tersinkron ke Spreadsheet pusat & live ke semua pengguna.'};
          }
        }
      }
    } catch {
      // fallback to updateImages
    }

    // Strategy B: Custom action updateImages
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

export const GAS_SETTINGS_IMAGES_SNIPPET = `// =========================================================================
// 1) TEMPEL 1 BARIS INI DI PALING ATAS DALAM function doGet(e) {
//    var martGetRes = kdkmpMartDoGet_(e); if (martGetRes) return martGetRes;
//
// 2) TEMPEL 1 BARIS INI DI PALING ATAS DALAM function doPost(e) {
//    var martPostRes = kdkmpMartDoPost_(e); if (martPostRes) return martPostRes;
//
// 3) TEMPEL KEDUA FUNGSI DI BAWAH INI DI PALING BAWAH FILE Code.gs (LUAR doGet/doPost)
// =========================================================================

function kdkmpMartDoGet_(e) {
  var p = (e && e.parameter) || {};
  var action = String(p.action || '');
  if (action !== 'getSettings' && action !== 'getImages') return null;

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'getSettings') {
    var sh = ss.getSheetByName('Config_Mart');
    var cfg = {};
    if (sh) {
      var rows = sh.getDataRange().getValues();
      for (var i = 1; i < rows.length; i++) {
        cfg[String(rows[i][0])] = rows[i][1];
      }
    }
    var deliveryObj = null;
    var paymentArr = null;
    try { if (cfg.delivery_json) deliveryObj = JSON.parse(cfg.delivery_json); } catch (err) {}
    try { if (cfg.payment_json) paymentArr = JSON.parse(cfg.payment_json); } catch (err) {}
    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      tenantId: cfg.tenant_id || '',
      adminWaNumber: cfg.admin_wa || '',
      coopLat: cfg.coop_lat !== '' && cfg.coop_lat !== undefined ? Number(cfg.coop_lat) : null,
      coopLng: cfg.coop_lng !== '' && cfg.coop_lng !== undefined ? Number(cfg.coop_lng) : null,
      delivery: deliveryObj,
      paymentInfo: paymentArr,
      updatedAt: cfg.updated_at || ''
    })).setMimeType(ContentService.MimeType.JSON);
  }

  var imgSh = ss.getSheetByName('Product_Images');
  var overrides = {};
  if (imgSh) {
    var imgRows = imgSh.getDataRange().getValues();
    for (var j = 1; j < imgRows.length; j++) {
      var pid = String(imgRows[j][0] || '').trim();
      var url = String(imgRows[j][1] || '').trim();
      if (pid && url) overrides[pid] = url;
    }
  }
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    overrides: overrides
  })).setMimeType(ContentService.MimeType.JSON);
}

function kdkmpMartDoPost_(e) {
  if (!e || !e.postData || !e.postData.contents) return null;
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return null;
  }
  if (!body || (body.action !== 'updateSettings' && body.action !== 'updateImages')) {
    return null;
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (body.action === 'updateSettings') {
    var sh = ss.getSheetByName('Config_Mart') || ss.insertSheet('Config_Mart');
    sh.clear();
    sh.appendRow(['key', 'value']);
    sh.appendRow(['tenant_id', body.tenantId || '']);
    sh.appendRow(['admin_wa', body.adminWaNumber || '']);
    var latVal = body.delivery && body.delivery.coopLat !== null && body.delivery.coopLat !== undefined ? body.delivery.coopLat : '';
    var lngVal = body.delivery && body.delivery.coopLng !== null && body.delivery.coopLng !== undefined ? body.delivery.coopLng : '';
    sh.appendRow(['coop_lat', latVal]);
    sh.appendRow(['coop_lng', lngVal]);
    sh.appendRow(['delivery_json', JSON.stringify(body.delivery || {})]);
    sh.appendRow(['payment_json', JSON.stringify(body.paymentInfo || [])]);
    sh.appendRow(['updated_at', body.updatedAt || new Date().toISOString()]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  }

  var imgSh = ss.getSheetByName('Product_Images') || ss.insertSheet('Product_Images');
  imgSh.clear();
  imgSh.appendRow(['product_id', 'photo_url', 'updated_at']);
  var map = body.overrides || {};
  for (var id in map) {
    if (Object.prototype.hasOwnProperty.call(map, id)) {
      imgSh.appendRow([id, map[id], body.updatedAt || new Date().toISOString()]);
    }
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}`;

