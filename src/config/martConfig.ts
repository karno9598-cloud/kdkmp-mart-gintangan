export interface DeliveryDefaults {
  coopLat: number | null;
  coopLng: number | null;
  baseKm: number;
  baseFee: number;
  perKmFee: number;
  roundTo: number;
  maxDistanceKm: number;
  freeDeliveryMinSubtotal: number;
}

export interface MartSettings {
  bridgeBaseUrl: string;
  tenantId: string;
  adminWaNumber: string;
  gasFallbackUrl: string;
  delivery: DeliveryDefaults;
  paymentInfo: string[];
}

export const BRIDGE_BASE_URL =
  'https://ais-pre-uvjb7dg5win7v5iq7xywls-505587705430.asia-east1.run.app';

export const TENANT_ID = 'kdkmp-digital';

/**
 * Nomor WA admin format 628... (kosongkan jika akan diatur lewat tombol gir "Pengaturan Ongkir & WA").
 * Spasi, strip, dan tanda + akan dibersihkan otomatis.
 */
export const ADMIN_WA_NUMBER = '';

/**
 * Opsional: URL Web App Google Apps Script (/exec) untuk cadangan baca katalog
 * saat Server Bridge sedang tidak terjangkau (mis. di jaringan publik / pratinjau terisolasi).
 */
export const GAS_FALLBACK_URL =
  'https://script.google.com/macros/s/AKfycbybhbKWeol7lrsrqJ9khQ6hkyYz2cpJX8yd6vKFxP7EwzPDlwNGFKlR-zAdrdGgR2KuAg/exec';

export const DEFAULT_COOP_COORDS = {
  lat: -8.3135,
  lng: 114.2351,
};

export const DELIVERY_DEFAULTS: DeliveryDefaults = {
  coopLat: -8.3135,
  coopLng: 114.2351,
  baseKm: 1,
  baseFee: 5000,
  perKmFee: 2000,
  roundTo: 500,
  maxDistanceKm: 25,
  freeDeliveryMinSubtotal: 0,
};

export const PAYMENT_INFO: string[] = [
  'Info rekening bank atau QRIS resmi akan dikirim/dikonfirmasi admin lewat WhatsApp setelah deal.',
];

export const DEFAULT_BRANDING = {
  coopName: 'KDKMP Desa Gintangan',
  coopTagline: 'Etalase stok tersedia realtime & perantara pesanan WhatsApp.',
  coopAddress: 'Koperasi Desa Merah Putih Desa Gintangan',
  themeColor: '#1B5E20',
  accentColor: '#D4A017',
  logoUrl: '/assets/aistudio/icon-512x512_79480863.png',
};

export const STORAGE_KEYS = {
  settingsOverride: 'kdkmp_mart:settings_override_v2',
  coopInfoCache: 'kdkmp_mart:coop_info_v2',
  catalogCache: 'kdkmp_mart:catalog_cache_v2',
  cart: 'kdkmp_mart:cart_v2',
  buyerDraft: 'kdkmp_mart:buyer_draft_v2',
  ordersHistory: 'kdkmp_mart:my_orders_v2',
} as const;

export const REQUEST_TIMEOUT_MS = 10_000;
export const SSE_DEBOUNCE_MS = 500;
export const FALLBACK_POLL_MS = 30_000;
export const MAX_ORDER_HISTORY = 30;

export function cleanWhatsappNumber(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!isSafeHttpUrl(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname
      .replace(/\/api\/public\/?(?:info|catalog|stream|order)?\/?$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return '';
  }
}

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function toFiniteOr(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function toNullableCoord(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Number(n.toFixed(6));
}

export function getDefaultMartSettings(): MartSettings {
  return {
    bridgeBaseUrl: normalizeBaseUrl(BRIDGE_BASE_URL),
    tenantId: TENANT_ID,
    adminWaNumber: cleanWhatsappNumber(ADMIN_WA_NUMBER),
    gasFallbackUrl: isSafeHttpUrl(GAS_FALLBACK_URL) ? GAS_FALLBACK_URL.trim() : '',
    delivery: {...DELIVERY_DEFAULTS},
    paymentInfo: [...PAYMENT_INFO],
  };
}

export function normalizeMartSettings(raw?: Partial<MartSettings> | null): MartSettings {
  const base = getDefaultMartSettings();
  if (!raw || typeof raw !== 'object') return base;

  const rawDelivery = (raw.delivery || {}) as Partial<DeliveryDefaults>;
  const rawBridge =
    typeof raw.bridgeBaseUrl === 'string' ? normalizeBaseUrl(raw.bridgeBaseUrl) : base.bridgeBaseUrl;
  const rawGas =
    typeof raw.gasFallbackUrl === 'string'
      ? isSafeHttpUrl(raw.gasFallbackUrl)
        ? raw.gasFallbackUrl.trim()
        : raw.gasFallbackUrl.trim() === ''
          ? ''
          : base.gasFallbackUrl
      : base.gasFallbackUrl;
  const cleanTenant =
    String(raw.tenantId || base.tenantId)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-') || base.tenantId;

  const roundCandidate = Math.round(toFiniteOr(rawDelivery.roundTo, base.delivery.roundTo, 1, 10000));

  const paymentLines = Array.isArray(raw.paymentInfo)
    ? raw.paymentInfo.map((line) => String(line || '').trim()).filter(Boolean).slice(0, 6)
    : base.paymentInfo;

  return {
    bridgeBaseUrl: rawBridge || base.bridgeBaseUrl,
    tenantId: cleanTenant,
    adminWaNumber:
      typeof raw.adminWaNumber === 'string'
        ? cleanWhatsappNumber(raw.adminWaNumber)
        : base.adminWaNumber,
    gasFallbackUrl: rawGas,
    delivery: {
      coopLat:
        'coopLat' in rawDelivery
          ? toNullableCoord(rawDelivery.coopLat, -90, 90)
          : base.delivery.coopLat,
      coopLng:
        'coopLng' in rawDelivery
          ? toNullableCoord(rawDelivery.coopLng, -180, 180)
          : base.delivery.coopLng,
      baseKm: Number(toFiniteOr(rawDelivery.baseKm, base.delivery.baseKm, 0, 50).toFixed(1)),
      baseFee: Math.round(toFiniteOr(rawDelivery.baseFee, base.delivery.baseFee, 0, 500_000)),
      perKmFee: Math.round(toFiniteOr(rawDelivery.perKmFee, base.delivery.perKmFee, 0, 200_000)),
      roundTo: roundCandidate > 0 ? roundCandidate : 500,
      maxDistanceKm: Number(
        toFiniteOr(rawDelivery.maxDistanceKm, base.delivery.maxDistanceKm, 1, 200).toFixed(1)
      ),
      freeDeliveryMinSubtotal: Math.round(
        toFiniteOr(
          rawDelivery.freeDeliveryMinSubtotal,
          base.delivery.freeDeliveryMinSubtotal,
          0,
          50_000_000
        )
      ),
    },
    paymentInfo: paymentLines.length > 0 ? paymentLines : base.paymentInfo,
  };
}

export function loadMartSettings(): MartSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settingsOverride);
    if (!raw) return getDefaultMartSettings();
    return normalizeMartSettings(JSON.parse(raw) as Partial<MartSettings>);
  } catch {
    return getDefaultMartSettings();
  }
}

export function saveMartSettings(next: MartSettings): MartSettings {
  const normalized = normalizeMartSettings(next);
  try {
    localStorage.setItem(STORAGE_KEYS.settingsOverride, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function resetMartSettings(): MartSettings {
  try {
    localStorage.removeItem(STORAGE_KEYS.settingsOverride);
  } catch {
    // Ignore storage errors
  }
  return getDefaultMartSettings();
}

/**
 * Safely reads optional auto-connect query parameters (?bridge=&tenant=&gas=&wa=&lat=&lng=),
 * persists validated overrides to localStorage, and cleans the URL bar.
 * Never reads tokens, secrets, or PINs from the URL.
 */
export function applyAutoConnectQueryParams(): {applied: boolean; settings: MartSettings} {
  const current = loadMartSettings();
  if (typeof window === 'undefined' || !window.location?.search) {
    return {applied: false, settings: current};
  }

  const params = new URLSearchParams(window.location.search);
  const keys = ['bridge', 'tenant', 'gas', 'wa', 'lat', 'lng'] as const;
  if (!keys.some((k) => params.has(k))) {
    return {applied: false, settings: current};
  }

  const patch: MartSettings = {
    ...current,
    delivery: {...current.delivery},
  };
  let changed = false;

  const rawBridge = params.get('bridge');
  if (rawBridge !== null && isSafeHttpUrl(rawBridge)) {
    const clean = normalizeBaseUrl(rawBridge);
    if (clean) {
      patch.bridgeBaseUrl = clean;
      changed = true;
    }
  }

  const rawGas = params.get('gas');
  if (rawGas !== null && isSafeHttpUrl(rawGas)) {
    patch.gasFallbackUrl = rawGas.trim();
    changed = true;
  }

  const rawTenant = params.get('tenant');
  if (rawTenant && rawTenant.trim()) {
    patch.tenantId = rawTenant.trim();
    changed = true;
  }

  const rawWa = params.get('wa');
  if (rawWa && rawWa.trim()) {
    const cleanedWa = cleanWhatsappNumber(rawWa);
    if (cleanedWa.length >= 8) {
      patch.adminWaNumber = cleanedWa;
      changed = true;
    }
  }

  const rawLat = params.get('lat');
  const rawLng = params.get('lng');
  if (rawLat !== null && rawLng !== null && rawLat.trim() !== '' && rawLng.trim() !== '') {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      patch.delivery = {
        ...patch.delivery,
        coopLat: Number(lat.toFixed(6)),
        coopLng: Number(lng.toFixed(6)),
      };
      changed = true;
    }
  }

  const saved = changed ? saveMartSettings(normalizeMartSettings(patch)) : current;

  try {
    keys.forEach((k) => params.delete(k));
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch {
    // ignore history errors
  }

  return {applied: changed, settings: saved};
}

/**
 * Generates a safe shareable link (no secrets/PIN/tokens) so Admin can distribute
 * official WA number, server URLs, and cooperative coordinates to villagers in 1 tap.
 */
export function buildAutoConnectShareUrl(settings: MartSettings): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://kdkmp-mart.app/';
  const url = new URL(origin);
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    url.searchParams.set('bridge', settings.bridgeBaseUrl);
  }
  if (settings.tenantId) {
    url.searchParams.set('tenant', settings.tenantId);
  }
  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    url.searchParams.set('gas', settings.gasFallbackUrl);
  }
  if (settings.adminWaNumber) {
    url.searchParams.set('wa', cleanWhatsappNumber(settings.adminWaNumber));
  }
  if (settings.delivery.coopLat !== null && settings.delivery.coopLng !== null) {
    url.searchParams.set('lat', String(settings.delivery.coopLat));
    url.searchParams.set('lng', String(settings.delivery.coopLng));
  }
  return url.toString();
}

