export type ConnectionMode = 'auto' | 'bridge' | 'gas';

export type PaymentMethod = 'TUNAI' | 'TRANSFER' | 'QRIS';

export interface StoreConfig {
  tenantId: string;
  storeName: string;
  tagline: string;
  coopAddress: string;
  whatsappAdmin: string;
  logoUrl: string;
  themeColor: string;
  accentColor: string;
  bridgeBaseUrl: string;
  catalogApiUrl: string;
  staticCatalogJsonUrl: string;
  connectionMode: ConnectionMode;
  cacheTtlMinutes: number;
  // Store GPS pin & distance-based delivery rates (100% free Haversine calculation)
  storeLat: number | null;
  storeLng: number | null;
  freeDeliveryRadiusKm: number;
  shippingBaseFee: number;
  shippingPerKm: number;
  maxDeliveryRadiusKm: number;
  minDeliveryAmount: number; // Minimum Non-Subsidi + UMKM subtotal for delivery (default Rp 100.000)
}

export type ProductType = 'NON_SUBSIDI' | 'SUBSIDI' | 'UMKM';

export function getProductTypeLabel(type: ProductType): string {
  if (type === 'SUBSIDI') return 'Subsidi';
  if (type === 'UMKM') return 'UMKM';
  return 'Non-Subsidi';
}

export interface Product {
  id: string;
  kode_produk: string;
  sku?: string;
  nama: string;
  kategori: string;
  jenis_barang: ProductType;
  harga: number;
  satuan: string;
  stok_tersedia: number;
  deskripsi_singkat: string;
  foto_url: string;
  illustrationKey?: 'telur' | 'teh' | 'lpg' | 'minyakita' | 'sphp' | 'pupuk' | 'default';
  aktif?: boolean;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export type FulfillmentMethod = 'AMBIL_TOKO' | 'ANTAR';

export interface ShareLocation {
  lat: number;
  lng: number;
  accuracy_m: number;
  maps_url: string;
  captured_at: string;
}

export interface MarketplaceOrderPayload {
  order_id: string;
  tanggal: string;
  nama_pembeli: string;
  no_wa: string;
  metode: FulfillmentMethod;
  metode_bayar?: PaymentMethod;
  alamat_catatan: string;
  shareloc?: ShareLocation;
  maps_url?: string;
  items: Array<{
    id: string;
    sku?: string;
    nama: string;
    jenis_barang?: ProductType;
    qty: number;
    satuan: string;
    harga: number;
    subtotal: number;
  }>;
  subtotal_barang?: number;
  subtotal_subsidi?: number;
  subtotal_non_subsidi_umkm?: number;
  jarak_km?: number;
  ongkir?: number;
  aturan_ongkir?: string;
  total_harga: number;
  status_order: 'BARU';
  order_source?: 'bridge' | 'gas' | 'local';
}

export type CatalogSource = 'demo' | 'bridge' | 'live' | 'static' | 'cache';

export interface CatalogResult {
  products: Product[];
  source: CatalogSource;
  fetchedAt: number;
  expiresAt: number;
  isStale?: boolean;
  notice?: string;
  remoteStorePatch?: Partial<StoreConfig>;
}

export const STORE_CONFIG_STORAGE_KEY = 'kdkmp_mart:store_config';

export const DEFAULT_LOGOPATH = '/assets/aistudio/icon-512x512_79480863.png';

export const DEFAULT_BRIDGE_BASE_URL =
  'https://ais-dev-uvjb7dg5win7v5iq7xywls-505587705430.asia-east1.run.app';

export const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbybhbKWeol7lrsrqJ9khQ6hkyYz2cpJX8yd6vKFxP7EwzPDlwNGFKlR-zAdrdGgR2KuAg/exec';

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  tenantId: 'kdkmp-digital',
  storeName: 'KDKMP Digital',
  tagline: 'Sistem Operasional Terpadu Koperasi',
  coopAddress: 'Koperasi Desa Merah Putih Digital',
  whatsappAdmin: '',
  logoUrl: DEFAULT_LOGOPATH,
  themeColor: '#1B5E20',
  accentColor: '#D4A017',
  bridgeBaseUrl: DEFAULT_BRIDGE_BASE_URL,
  catalogApiUrl: DEFAULT_GAS_WEBAPP_URL,
  staticCatalogJsonUrl: '',
  connectionMode: 'auto',
  cacheTtlMinutes: 10,
  storeLat: null,
  storeLng: null,
  freeDeliveryRadiusKm: 1,
  shippingBaseFee: 3000,
  shippingPerKm: 2000,
  maxDeliveryRadiusKm: 15,
  minDeliveryAmount: 100000,
};

export const DEMO_PRODUCTS: Product[] = [
  {
    id: 'PRD-SUB-001',
    kode_produk: 'SUB-001',
    nama: 'LPG 3 kg Bersubsidi',
    kategori: 'Subsidi',
    jenis_barang: 'SUBSIDI',
    harga: 18000,
    satuan: 'tabung',
    stok_tersedia: 20,
    deskripsi_singkat:
      'Gas LPG 3 kg bersubsidi sesuai harga eceran tertinggi. Khusus pembelian rumah tangga dan usaha mikro berhak.',
    foto_url: '',
    illustrationKey: 'lpg',
    aktif: true,
  },
  {
    id: 'PRD-SUB-002',
    kode_produk: 'SUB-002',
    nama: 'Minyakita 1 Liter',
    kategori: 'Subsidi',
    jenis_barang: 'SUBSIDI',
    harga: 15700,
    satuan: '1 liter',
    stok_tersedia: 36,
    deskripsi_singkat:
      'Minyak goreng rakyat Minyakita kemasan 1 liter bersubsidi untuk kebutuhan dapur keluarga sehari-hari.',
    foto_url: '',
    illustrationKey: 'minyakita',
    aktif: true,
  },
  {
    id: 'PRD-SUB-003',
    kode_produk: 'SUB-003',
    nama: 'Beras SPHP 5 kg',
    kategori: 'Subsidi',
    jenis_barang: 'SUBSIDI',
    harga: 62500,
    satuan: '5 kg',
    stok_tersedia: 25,
    deskripsi_singkat:
      'Beras Stabilisasi Pasokan dan Harga Pangan (SPHP) kemasan 5 kg. Pulen, bersih, dan bebas ongkir bila diantar terpisah.',
    foto_url: '',
    illustrationKey: 'sphp',
    aktif: true,
  },
  {
    id: 'PRD-SUB-004',
    kode_produk: 'SUB-004',
    nama: 'Pupuk Bersubsidi Urea',
    kategori: 'Subsidi',
    jenis_barang: 'SUBSIDI',
    harga: 112500,
    satuan: '50 kg',
    stok_tersedia: 14,
    deskripsi_singkat:
      'Pupuk Urea bersubsidi untuk petani terdaftar. Bisa diantar langsung tanpa biaya ongkir untuk pembelian khusus barang subsidi.',
    foto_url: '',
    illustrationKey: 'pupuk',
    aktif: true,
  },
  {
    id: 'PRD-001',
    kode_produk: 'SMB-001',
    nama: 'Beras Pandan Wangi Premium',
    kategori: 'Sembako',
    jenis_barang: 'NON_SUBSIDI',
    harga: 74500,
    satuan: '5 kg',
    stok_tersedia: 24,
    deskripsi_singkat:
      'Beras pulen alami wangi pandan tanpa pemutih, langsung dari penggilingan mitra petani lokal. Cocok untuk kebutuhan harian keluarga.',
    foto_url: '/src/assets/images/beras_pandan_wangi_1798777887942.jpg',
    aktif: true,
  },
  {
    id: 'PRD-002',
    kode_produk: 'SMB-002',
    nama: 'Minyak Goreng Sawit Murni',
    kategori: 'Sembako',
    jenis_barang: 'NON_SUBSIDI',
    harga: 35000,
    satuan: '2 liter',
    stok_tersedia: 18,
    deskripsi_singkat:
      'Minyak goreng jernih dua kali penyaringan, tahan panas dan tidak cepat menghitam saat digunakan menggoreng.',
    foto_url: '/src/assets/images/minyak_goreng_botol_1798777888586.jpg',
    aktif: true,
  },
  {
    id: 'PRD-003',
    kode_produk: 'SMB-003',
    nama: 'Gula Pasir Tebu Kuning',
    kategori: 'Sembako',
    jenis_barang: 'NON_SUBSIDI',
    harga: 17500,
    satuan: '1 kg',
    stok_tersedia: 32,
    deskripsi_singkat:
      'Gula kristal tebu murni dengan manis alami dan warna keemasan ringan. Dikemas higienis dalam pouch kedap udara.',
    foto_url: '/src/assets/images/gula_pasir_tebu_1798777888142.jpg',
    aktif: true,
  },
  {
    id: 'PRD-004',
    kode_produk: 'MIN-001',
    nama: 'Kopi Bubuk Robusta Sangrai',
    kategori: 'Minuman',
    jenis_barang: 'UMKM',
    harga: 28000,
    satuan: '250 g',
    stok_tersedia: 12,
    deskripsi_singkat:
      'Biji kopi robusta pilihan disangrai medium-dark oleh kelompok tani UMKM. Aroma kuat dengan jejak cokelat pahit lembut.',
    foto_url: '/src/assets/images/kopi_bubuk_robusta_1798777889480.jpg',
    aktif: true,
  },
  {
    id: 'PRD-005',
    kode_produk: 'HRB-001',
    nama: 'Madu Hutan Murni Raw',
    kategori: 'Herbal & Madu',
    jenis_barang: 'UMKM',
    harga: 85000,
    satuan: '500 ml',
    stok_tersedia: 6,
    deskripsi_singkat:
      'Madu multiflora murni tanpa campuran pemanis atau pemanasan berlebih, dikemas dalam toples kaca kedap untuk menjaga khasiatnya.',
    foto_url: '/src/assets/images/madu_hutan_murni_1798777889342.jpg',
    aktif: true,
  },
  {
    id: 'PRD-006',
    kode_produk: 'SNK-001',
    nama: 'Keripik Pisang Renyah UMKM',
    kategori: 'Camilan UMKM',
    jenis_barang: 'UMKM',
    harga: 15000,
    satuan: '200 g',
    stok_tersedia: 15,
    deskripsi_singkat:
      'Irisan tipis pisang kepok matang pohon digoreng renyah dengan sedikit garam laut. Camilan rumahan bebas pengawet.',
    foto_url: '/src/assets/images/keripik_pisang_umkm_1798777891458.jpg',
    aktif: true,
  },
  {
    id: 'PRD-007',
    kode_produk: 'SGR-001',
    nama: 'Telur Ayam Kampung Segar',
    kategori: 'Segar & Harian',
    jenis_barang: 'NON_SUBSIDI',
    harga: 32000,
    satuan: '10 butir',
    stok_tersedia: 4,
    deskripsi_singkat:
      'Telur ayam kampung segar harian dari peternak rakyat sekitar. Kuning telur pekat dan cangkang bersih siap diolah.',
    foto_url: '',
    illustrationKey: 'telur',
    aktif: true,
  },
  {
    id: 'PRD-008',
    kode_produk: 'MIN-002',
    nama: 'Teh Seduh Melati Asli',
    kategori: 'Minuman',
    jenis_barang: 'UMKM',
    harga: 14000,
    satuan: '100 g',
    stok_tersedia: 0,
    deskripsi_singkat:
      'Daun teh hijau pilihan yang disangrai bersama kuncup melati harum. Menghasilkan seduhan wangi menenangkan untuk sore hari.',
    foto_url: '',
    illustrationKey: 'teh',
    aktif: true,
  },
];

export function inferProductType(raw: {
  jenis_barang?: unknown;
  nama?: string;
  kategori?: string;
}): ProductType {
  const explicit = String(raw.jenis_barang || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (explicit === 'SUBSIDI' || explicit === 'BARANG_SUBSIDI') return 'SUBSIDI';
  if (explicit === 'UMKM' || explicit === 'BARANG_UMKM') return 'UMKM';
  if (explicit === 'NON_SUBSIDI' || explicit === 'NONSUBSIDI' || explicit === 'BARANG_NON_SUBSIDI') {
    return 'NON_SUBSIDI';
  }

  const hay = `${raw.nama || ''} ${raw.kategori || ''}`.toLowerCase();
  if (
    hay.includes('subsidi') ||
    hay.includes('lpg') ||
    hay.includes('elpiji') ||
    hay.includes('minyakita') ||
    hay.includes('sphp') ||
    hay.includes('pupuk')
  ) {
    return 'SUBSIDI';
  }
  if (hay.includes('umkm') || hay.includes('camilan') || hay.includes('keripik')) {
    return 'UMKM';
  }
  return 'NON_SUBSIDI';
}

export function sanitizeHexColor(value: string, fallback: string): string {
  const trimmed = (value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) return trimmed;
  return fallback;
}

export function normalizeWhatsappNumber(value: string): string {
  const digits = (value || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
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

export function sanitizeEndpointUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

export function sanitizeBridgeBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (!isSafeHttpUrl(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname
      .replace(/\/api\/public\/?(?:info|catalog|order)?\/?$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return '';
  }
}

export function sanitizeLogoUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return DEFAULT_LOGOPATH;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (isSafeHttpUrl(trimmed)) return trimmed;
  return DEFAULT_LOGOPATH;
}

export function normalizeStoreConfig(raw: Partial<StoreConfig> | null | undefined): StoreConfig {
  const merged = {...DEFAULT_STORE_CONFIG, ...(raw || {})};
  const cleanTenant =
    String(merged.tenantId || DEFAULT_STORE_CONFIG.tenantId)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-') || DEFAULT_STORE_CONFIG.tenantId;

  const ttlNum = Number(merged.cacheTtlMinutes);
  const safeTtl = Number.isFinite(ttlNum) && ttlNum >= 1 && ttlNum <= 1440 ? Math.round(ttlNum) : 10;

  const parsedLat = merged.storeLat === null || merged.storeLat === undefined || String(merged.storeLat) === ''
    ? null
    : Number(merged.storeLat);
  const parsedLng = merged.storeLng === null || merged.storeLng === undefined || String(merged.storeLng) === ''
    ? null
    : Number(merged.storeLng);
  const validLat = parsedLat !== null && Number.isFinite(parsedLat) && parsedLat >= -90 && parsedLat <= 90 ? Number(parsedLat.toFixed(6)) : null;
  const validLng = parsedLng !== null && Number.isFinite(parsedLng) && parsedLng >= -180 && parsedLng <= 180 ? Number(parsedLng.toFixed(6)) : null;

  const freeRadius = Number(merged.freeDeliveryRadiusKm);
  const baseFee = Number(merged.shippingBaseFee);
  const perKm = Number(merged.shippingPerKm);
  const maxRadius = Number(merged.maxDeliveryRadiusKm);
  const minDelivery = Number(merged.minDeliveryAmount);

  const rawMode = String(merged.connectionMode || 'auto').toLowerCase();
  const connectionMode: ConnectionMode =
    rawMode === 'bridge' || rawMode === 'gas' || rawMode === 'auto' ? rawMode : 'auto';

  return {
    tenantId: cleanTenant,
    storeName: String(merged.storeName || DEFAULT_STORE_CONFIG.storeName).trim(),
    tagline: String(merged.tagline || DEFAULT_STORE_CONFIG.tagline).trim(),
    coopAddress: String(merged.coopAddress || DEFAULT_STORE_CONFIG.coopAddress).trim(),
    whatsappAdmin: normalizeWhatsappNumber(String(merged.whatsappAdmin || '')),
    logoUrl: sanitizeLogoUrl(String(merged.logoUrl || DEFAULT_LOGOPATH)),
    themeColor: sanitizeHexColor(String(merged.themeColor || ''), DEFAULT_STORE_CONFIG.themeColor),
    accentColor: sanitizeHexColor(String(merged.accentColor || ''), DEFAULT_STORE_CONFIG.accentColor),
    bridgeBaseUrl: sanitizeBridgeBaseUrl(String(merged.bridgeBaseUrl ?? '')),
    catalogApiUrl: sanitizeEndpointUrl(String(merged.catalogApiUrl ?? '')),
    staticCatalogJsonUrl: sanitizeEndpointUrl(String(merged.staticCatalogJsonUrl ?? '')),
    connectionMode,
    cacheTtlMinutes: safeTtl,
    storeLat: validLat,
    storeLng: validLng,
    freeDeliveryRadiusKm: Number.isFinite(freeRadius) && freeRadius >= 0 && freeRadius <= 50 ? Number(freeRadius.toFixed(1)) : 1,
    shippingBaseFee: Number.isFinite(baseFee) && baseFee >= 0 ? Math.round(baseFee) : 3000,
    shippingPerKm: Number.isFinite(perKm) && perKm >= 0 ? Math.round(perKm) : 2000,
    maxDeliveryRadiusKm: Number.isFinite(maxRadius) && maxRadius >= 1 && maxRadius <= 200 ? Number(maxRadius.toFixed(1)) : 15,
    minDeliveryAmount: Number.isFinite(minDelivery) && minDelivery >= 0 ? Math.round(minDelivery) : 100000,
  };
}

export function loadStoreConfig(): StoreConfig {
  try {
    const raw = localStorage.getItem(STORE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_STORE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StoreConfig>;
    // Upgrade unmodified legacy default demo profile to the live KDKMP Digital (kdkmp-digital) profile
    const isLegacyGasDefault =
      typeof parsed.catalogApiUrl === 'string' &&
      parsed.catalogApiUrl.includes('AKfycbyhMep5BrA86izrJoGqaqkabpIBPwuj3yunzqqCbNgvExZ24wnCEXrrCX9S_2LpZwuIcQ');
    if (
      (!parsed.catalogApiUrl && !parsed.bridgeBaseUrl && !parsed.staticCatalogJsonUrl &&
        (parsed.tenantId === 'demo-kdkmp' || !parsed.tenantId)) ||
      (parsed.tenantId === 'demo' && isLegacyGasDefault)
    ) {
      return DEFAULT_STORE_CONFIG;
    }
    return normalizeStoreConfig(parsed);
  } catch {
    return DEFAULT_STORE_CONFIG;
  }
}

export function saveStoreConfig(config: StoreConfig): StoreConfig {
  const normalized = normalizeStoreConfig(config);
  try {
    localStorage.setItem(STORE_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota issues
  }
  return normalized;
}

export function resetStoreConfig(): StoreConfig {
  try {
    localStorage.removeItem(STORE_CONFIG_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_STORE_CONFIG;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

const SHARE_HASH_PREFIX = '#toko=';
const SHARE_QUERY_KEY = 'toko';

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64UrlUtf8(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes ONLY public storefront configuration (never admin PINs or secret tokens)
 * into a shareable URL that villagers can tap from a WhatsApp group to connect automatically.
 */
export function buildShareStoreLink(config: StoreConfig, baseHref?: string): string {
  const normalized = normalizeStoreConfig(config);
  const compact: Record<string, unknown> = {
    t: normalized.tenantId,
    n: normalized.storeName,
    g: normalized.tagline,
    a: normalized.coopAddress,
    w: normalized.whatsappAdmin,
    c: normalized.themeColor,
    ac: normalized.accentColor,
    br: normalized.bridgeBaseUrl,
    api: normalized.catalogApiUrl,
    st: normalized.staticCatalogJsonUrl,
    cm: normalized.connectionMode,
    ttl: normalized.cacheTtlMinutes,
    lat: normalized.storeLat,
    lng: normalized.storeLng,
    fr: normalized.freeDeliveryRadiusKm,
    bf: normalized.shippingBaseFee,
    pk: normalized.shippingPerKm,
    mr: normalized.maxDeliveryRadiusKm,
    md: normalized.minDeliveryAmount,
  };
  if (normalized.logoUrl && normalized.logoUrl !== DEFAULT_LOGOPATH) {
    compact.l = normalized.logoUrl;
  }

  const originPath =
    baseHref ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://kdkmp-mart.app/');
  return `${originPath}${SHARE_HASH_PREFIX}${encodeBase64UrlUtf8(JSON.stringify(compact))}`;
}

export function extractShareConfigFromLocation(): {
  config: StoreConfig;
  cleanedUrl: string;
  isAutoConnect?: boolean;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    let rawToken = '';
    const hash = window.location.hash || '';
    const searchParams = new URLSearchParams(window.location.search);

    if (hash.startsWith(SHARE_HASH_PREFIX)) {
      rawToken = hash.slice(SHARE_HASH_PREFIX.length);
    } else if (searchParams.has(SHARE_QUERY_KEY)) {
      rawToken = searchParams.get(SHARE_QUERY_KEY) || '';
    }

    if (rawToken) {
      const json = decodeBase64UrlUtf8(rawToken);
      const data = JSON.parse(json) as Record<string, unknown>;
      if (!data || typeof data !== 'object') return null;

      const mapped: Partial<StoreConfig> = {
        tenantId: typeof data.t === 'string' ? data.t : typeof data.tenantId === 'string' ? data.tenantId : undefined,
        storeName: typeof data.n === 'string' ? data.n : typeof data.storeName === 'string' ? data.storeName : undefined,
        tagline: typeof data.g === 'string' ? data.g : typeof data.tagline === 'string' ? data.tagline : undefined,
        coopAddress: typeof data.a === 'string' ? data.a : typeof data.coopAddress === 'string' ? data.coopAddress : undefined,
        whatsappAdmin: typeof data.w === 'string' ? data.w : typeof data.whatsappAdmin === 'string' ? data.whatsappAdmin : undefined,
        logoUrl: typeof data.l === 'string' ? data.l : typeof data.logoUrl === 'string' ? data.logoUrl : DEFAULT_LOGOPATH,
        themeColor: typeof data.c === 'string' ? data.c : typeof data.themeColor === 'string' ? data.themeColor : undefined,
        accentColor: typeof data.ac === 'string' ? data.ac : typeof data.accentColor === 'string' ? data.accentColor : undefined,
        bridgeBaseUrl: typeof data.br === 'string' ? data.br : typeof data.bridgeBaseUrl === 'string' ? data.bridgeBaseUrl : undefined,
        catalogApiUrl: typeof data.api === 'string' ? data.api : typeof data.catalogApiUrl === 'string' ? data.catalogApiUrl : undefined,
        staticCatalogJsonUrl:
          typeof data.st === 'string' ? data.st : typeof data.staticCatalogJsonUrl === 'string' ? data.staticCatalogJsonUrl : undefined,
        connectionMode:
          data.cm === 'auto' || data.cm === 'bridge' || data.cm === 'gas'
            ? data.cm
            : undefined,
        cacheTtlMinutes: typeof data.ttl === 'number' ? data.ttl : typeof data.cacheTtlMinutes === 'number' ? data.cacheTtlMinutes : undefined,
        storeLat: typeof data.lat === 'number' ? data.lat : null,
        storeLng: typeof data.lng === 'number' ? data.lng : null,
        freeDeliveryRadiusKm: typeof data.fr === 'number' ? data.fr : undefined,
        shippingBaseFee: typeof data.bf === 'number' ? data.bf : undefined,
        shippingPerKm: typeof data.pk === 'number' ? data.pk : undefined,
        maxDeliveryRadiusKm: typeof data.mr === 'number' ? data.mr : undefined,
        minDeliveryAmount: typeof data.md === 'number' ? data.md : undefined,
      };

      const config = normalizeStoreConfig(mapped);
      searchParams.delete(SHARE_QUERY_KEY);
      const remainingSearch = searchParams.toString();
      const cleanedUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}`;
      return {config, cleanedUrl, isAutoConnect: true};
    }

    // Auto-connect query handshake (?bridge=...&tenant=...&gas=...) and legacy aliases
    const bridgeParam = sanitizeBridgeBaseUrl(
      searchParams.get('bridge') || searchParams.get('bridgeBaseUrl') || ''
    );
    const gasParam = sanitizeEndpointUrl(
      searchParams.get('gas') || searchParams.get('api') || searchParams.get('catalogApiUrl') || ''
    );
    const staticParam = sanitizeEndpointUrl(
      searchParams.get('staticCatalogJsonUrl') || searchParams.get('static') || ''
    );
    const tenantParam = (searchParams.get('tenant') || searchParams.get('tenantId') || '').trim();
    const waParam = searchParams.get('wa') || searchParams.get('whatsappAdmin') || '';
    const nameParam = searchParams.get('storeName') || searchParams.get('namaToko') || searchParams.get('coopName') || '';
    const themeParam = searchParams.get('themeColor') || '';
    const accentParam = searchParams.get('accentColor') || '';
    const modeParam = (searchParams.get('mode') || searchParams.get('connectionMode') || '').trim().toLowerCase();

    if (!bridgeParam && !gasParam && !staticParam && !tenantParam && !waParam && !nameParam) {
      return null;
    }

    const current = loadStoreConfig();
    let inferredMode: ConnectionMode = current.connectionMode;
    if (modeParam === 'auto' || modeParam === 'bridge' || modeParam === 'gas') {
      inferredMode = modeParam;
    } else if (bridgeParam && gasParam) {
      inferredMode = 'auto';
    } else if (bridgeParam && !gasParam) {
      inferredMode = 'bridge';
    } else if (gasParam && !bridgeParam) {
      inferredMode = 'gas';
    }

    const directPatch: Partial<StoreConfig> = {
      ...current,
      ...(tenantParam ? {tenantId: tenantParam} : {}),
      ...(nameParam ? {storeName: nameParam} : {}),
      ...(waParam ? {whatsappAdmin: waParam} : {}),
      ...(themeParam ? {themeColor: themeParam} : {}),
      ...(accentParam ? {accentColor: accentParam} : {}),
      ...(bridgeParam ? {bridgeBaseUrl: bridgeParam} : {}),
      ...(gasParam ? {catalogApiUrl: gasParam} : {}),
      ...(staticParam ? {staticCatalogJsonUrl: staticParam} : {}),
      connectionMode: inferredMode,
    };
    const latParam = Number(searchParams.get('lat'));
    const lngParam = Number(searchParams.get('lng'));
    if (searchParams.has('lat') && Number.isFinite(latParam)) directPatch.storeLat = latParam;
    if (searchParams.has('lng') && Number.isFinite(lngParam)) directPatch.storeLng = lngParam;

    const config = normalizeStoreConfig(directPatch);
    for (const key of [
      'bridge',
      'bridgeBaseUrl',
      'gas',
      'api',
      'catalogApiUrl',
      'staticCatalogJsonUrl',
      'static',
      'tenantId',
      'tenant',
      'wa',
      'whatsappAdmin',
      'storeName',
      'namaToko',
      'coopName',
      'themeColor',
      'accentColor',
      'mode',
      'connectionMode',
      'lat',
      'lng',
    ]) {
      searchParams.delete(key);
    }
    const remainingSearch = searchParams.toString();
    const cleanedUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}`;
    return {config, cleanedUrl, isAutoConnect: true};
  } catch {
    return null;
  }
}
