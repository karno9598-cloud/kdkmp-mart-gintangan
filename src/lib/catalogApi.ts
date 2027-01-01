import {
  DEMO_PRODUCTS,
  inferProductType,
  isSafeHttpUrl,
  sanitizeHexColor,
  sanitizeLogoUrl,
  type CatalogResult,
  type Product,
  type StoreConfig,
} from '../config/store';
import {readCatalogCache, writeCatalogCache} from './storage';

const REQUEST_TIMEOUT_MS = 8500;

function buildGasUrl(
  baseUrl: string,
  action: 'ping' | 'getCatalog',
  tenantId: string
): string {
  const url = new URL(baseUrl);
  // Strict allowlist: ONLY action=ping or action=getCatalog + tenantId are permitted on this public client
  url.search = '';
  url.searchParams.set('action', action);
  if (tenantId) {
    url.searchParams.set('tenantId', tenantId);
  }
  return url.toString();
}

function buildBridgeUrl(
  bridgeBaseUrl: string,
  path: '/api/public/info' | '/api/public/catalog',
  tenantId: string
): string {
  const cleanBase = bridgeBaseUrl.replace(/\/+$/, '');
  const url = new URL(`${cleanBase}${path}`);
  if (tenantId) {
    url.searchParams.set('tenantId', tenantId);
  }
  return url.toString();
}

function inferIllustrationKey(
  nama: string,
  kategori: string,
  sku: string
): NonNullable<Product['illustrationKey']> {
  const hay = `${nama} ${kategori} ${sku}`.toLowerCase();
  if (hay.includes('lpg') || hay.includes('elpiji') || hay.includes('melon')) return 'lpg';
  if (hay.includes('minyakita')) return 'minyakita';
  if (hay.includes('sphp')) return 'sphp';
  if (hay.includes('pupuk') || hay.includes('urea') || hay.includes('npk') || hay.includes('petroganik')) {
    return 'pupuk';
  }
  if (hay.includes('telur')) return 'telur';
  if (hay.includes('teh')) return 'teh';
  return 'default';
}

function normalizeProduct(raw: unknown, index: number): Product | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  // Filter status_tampil !== 'ARSIP' (required by Code.gs v10.0) & active flags
  const statusTampil = String(
    item.status_tampil ?? item.statusTampil ?? item.display_status ?? ''
  )
    .trim()
    .toUpperCase();
  if (statusTampil === 'ARSIP' || statusTampil === 'ARCHIVED' || statusTampil === 'HIDDEN') {
    return null;
  }

  const aktifRaw = item.aktif ?? item.active ?? item.isActive ?? item.is_active ?? true;
  if (
    aktifRaw === false ||
    String(aktifRaw).toUpperCase() === 'FALSE' ||
    String(aktifRaw) === '0'
  ) {
    return null;
  }

  const nama = String(
    item.nama ?? item.name ?? item.nama_produk ?? item.nama_barang ?? item.title ?? ''
  ).trim();
  if (!nama) return null;

  const id = String(
    item.id ??
      item.productId ??
      item.product_id ??
      item.kode_produk ??
      item.kode_barang ??
      item.sku ??
      `ITEM-${index + 1}`
  ).trim();
  const sku = String(item.sku ?? item.kode_produk ?? item.kode_barang ?? id).trim();
  const kategori =
    String(item.kategori ?? item.category ?? item.sub_kategori ?? 'Umum').trim() || 'Umum';
  const jenisBarang = inferProductType({
    jenis_barang:
      item.jenis_barang ??
      item.productType ??
      item.product_type ??
      item.tipe ??
      item.jenis ??
      item.type ??
      (item.is_subsidi === true || item.subsidi === true ? 'SUBSIDI' : undefined),
    nama,
    kategori,
  });
  const hargaNum = Number(
    item.harga ??
      item.harga_jual ??
      item.harga_eceran ??
      item.harga_satuan ??
      item.price ??
      item.selling_price ??
      0
  );
  const stokNum = Number(
    item.stok_tersedia ??
      item.stok ??
      item.stok_akhir ??
      item.sisa_stok ??
      item.stock ??
      item.available_stock ??
      item.qty ??
      0
  );
  const satuan = String(item.satuan ?? item.unit ?? 'pcs').trim() || 'pcs';
  const deskripsi = String(
    item.deskripsi_singkat ?? item.deskripsi ?? item.keterangan ?? item.description ?? ''
  ).trim();
  const fotoRaw = String(
    item.foto_url ??
      item.gambar_url ??
      item.url_foto ??
      item.foto ??
      item.gambar ??
      item.image_url ??
      item.imageUrl ??
      item.image ??
      ''
  ).trim();
  const fotoUrl =
    fotoRaw.startsWith('https://') || (fotoRaw.startsWith('/') && !fotoRaw.startsWith('//'))
      ? fotoRaw
      : '';

  return {
    id,
    kode_produk: sku,
    sku,
    nama,
    kategori,
    jenis_barang: jenisBarang,
    harga: Number.isFinite(hargaNum) && hargaNum >= 0 ? Math.round(hargaNum) : 0,
    satuan,
    stok_tersedia: Number.isFinite(stokNum) && stokNum >= 0 ? Math.floor(stokNum) : 0,
    deskripsi_singkat: deskripsi,
    foto_url: fotoUrl,
    illustrationKey: fotoUrl ? 'default' : inferIllustrationKey(nama, kategori, sku),
    aktif: true,
  };
}

function extractProductsArray(payload: unknown): Product[] {
  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.products)) list = obj.products;
    else if (Array.isArray(obj.data)) list = obj.data;
    else if (Array.isArray(obj.catalog)) list = obj.catalog;
    else if (Array.isArray(obj.katalog)) list = obj.katalog;
    else if (Array.isArray(obj.barang)) list = obj.barang;
    else if (Array.isArray(obj.rows)) list = obj.rows;
    else if (Array.isArray(obj.result)) list = obj.result;
    else if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.items)) list = inner.items;
      else if (Array.isArray(inner.products)) list = inner.products;
      else if (Array.isArray(inner.catalog)) list = inner.catalog;
    }
  }
  return list
    .map((item, idx) => normalizeProduct(item, idx))
    .filter((p): p is Product => p !== null);
}

/**
 * Extracts PUBLIC storefront metadata returned by Direct Bridge (/api/public/info)
 * or GAS Gatekeeper v10.0 (?action=ping / ?action=getCatalog).
 * Never touches secrets or internal tab names.
 */
function extractRemoteStorePatch(payload: unknown): Partial<StoreConfig> | undefined {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return undefined;
  const obj = payload as Record<string, unknown>;

  const nestedCandidates = [
    obj.storeConfig,
    obj.store,
    obj.info,
    obj.profile,
    obj.profil,
    obj.toko,
    obj.profil_toko,
    !Array.isArray(obj.data) && obj.data && typeof obj.data === 'object' ? obj.data : undefined,
  ];
  const mergedRaw: Record<string, unknown> = {...obj};
  for (const cand of nestedCandidates) {
    if (cand && typeof cand === 'object' && !Array.isArray(cand)) {
      Object.assign(mergedRaw, cand as Record<string, unknown>);
    }
  }

  const patch: Partial<StoreConfig> = {};
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const num = (v: unknown) => {
    if (v === null || v === undefined || v === '') return undefined;
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const storeName = str(
    mergedRaw.coopName ??
      mergedRaw.storeName ??
      mergedRaw.nama_koperasi ??
      mergedRaw.nama_toko ??
      mergedRaw.name
  );
  const tagline = str(mergedRaw.coopTagline ?? mergedRaw.tagline);
  const coopAddress = str(
    mergedRaw.coopAddress ??
      mergedRaw.address ??
      mergedRaw.alamat ??
      mergedRaw.alamat_koperasi
  );
  const whatsappAdmin = str(
    mergedRaw.whatsappAdmin ??
      mergedRaw.wa_admin ??
      mergedRaw.no_wa ??
      mergedRaw.whatsapp ??
      mergedRaw.phone
  );
  const logoRaw = str(mergedRaw.logoUrl ?? mergedRaw.logo_url ?? mergedRaw.logo);
  const themeRaw = str(mergedRaw.themeColor ?? mergedRaw.primaryColor ?? mergedRaw.warna_utama);
  const accentRaw = str(mergedRaw.accentColor ?? mergedRaw.secondaryColor ?? mergedRaw.warna_aksen);
  const storeLat = num(mergedRaw.storeLat ?? mergedRaw.lat);
  const storeLng = num(mergedRaw.storeLng ?? mergedRaw.lng);
  const freeDeliveryRadiusKm = num(
    mergedRaw.freeDeliveryRadiusKm ?? mergedRaw.gratis_radius_km
  );
  const shippingBaseFee = num(mergedRaw.shippingBaseFee ?? mergedRaw.ongkir_dasar);
  const shippingPerKm = num(mergedRaw.shippingPerKm ?? mergedRaw.ongkir_per_km);
  const maxDeliveryRadiusKm = num(
    mergedRaw.maxDeliveryRadiusKm ?? mergedRaw.maks_radius_km
  );
  const minDeliveryAmount = num(mergedRaw.minDeliveryAmount ?? mergedRaw.minimal_antar);

  if (storeName) patch.storeName = storeName;
  if (tagline) patch.tagline = tagline;
  if (coopAddress) patch.coopAddress = coopAddress;
  if (whatsappAdmin) patch.whatsappAdmin = whatsappAdmin;
  if (logoRaw) patch.logoUrl = sanitizeLogoUrl(logoRaw);
  if (themeRaw) {
    const clean = sanitizeHexColor(themeRaw, '');
    if (clean) patch.themeColor = clean;
  }
  if (accentRaw) {
    const clean = sanitizeHexColor(accentRaw, '');
    if (clean) patch.accentColor = clean;
  }
  if (storeLat !== undefined) patch.storeLat = storeLat;
  if (storeLng !== undefined) patch.storeLng = storeLng;
  if (freeDeliveryRadiusKm !== undefined) patch.freeDeliveryRadiusKm = freeDeliveryRadiusKm;
  if (shippingBaseFee !== undefined) patch.shippingBaseFee = shippingBaseFee;
  if (shippingPerKm !== undefined) patch.shippingPerKm = shippingPerKm;
  if (maxDeliveryRadiusKm !== undefined) patch.maxDeliveryRadiusKm = maxDeliveryRadiusKm;
  if (minDeliveryAmount !== undefined) patch.minDeliveryAmount = minDeliveryAmount;

  return Object.keys(patch).length > 0 ? patch : undefined;
}

function mergeRemoteStorePatches(
  ...patches: Array<Partial<StoreConfig> | undefined>
): Partial<StoreConfig> | undefined {
  const combined: Partial<StoreConfig> = {};
  for (const p of patches) {
    if (p) Object.assign(combined, p);
  }
  return Object.keys(combined).length > 0 ? combined : undefined;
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
    if (!text.trim()) {
      throw new Error('Empty response');
    }
    if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
      throw new Error('HTML redirect/login response instead of JSON');
    }
    return JSON.parse(text);
  } finally {
    window.clearTimeout(timer);
  }
}

const inFlightCatalogFetches = new Map<string, Promise<CatalogResult>>();
const endpointCooldownUntil = new Map<string, number>();
const MAX_STALE_WINDOW_MS = 24 * 60 * 60 * 1000;
const ENDPOINT_ERROR_COOLDOWN_MS = 45 * 1000;

async function fetchFromDirectBridge(config: StoreConfig): Promise<{
  products: Product[];
  remoteStorePatch?: Partial<StoreConfig>;
} | null> {
  if (!isSafeHttpUrl(config.bridgeBaseUrl)) return null;
  const cooldownKey = `bridge:${config.tenantId}`;
  if (Date.now() < (endpointCooldownUntil.get(cooldownKey) ?? 0)) return null;

  try {
    const infoUrl = buildBridgeUrl(config.bridgeBaseUrl, '/api/public/info', config.tenantId);
    const catalogUrl = buildBridgeUrl(config.bridgeBaseUrl, '/api/public/catalog', config.tenantId);

    const [infoResult, catalogResult] = await Promise.allSettled([
      fetchJsonWithTimeout(infoUrl, 5500),
      fetchJsonWithTimeout(catalogUrl, 6500),
    ]);

    if (catalogResult.status !== 'fulfilled') {
      endpointCooldownUntil.set(cooldownKey, Date.now() + ENDPOINT_ERROR_COOLDOWN_MS);
      return null;
    }

    const catalogPayload = catalogResult.value;
    const products = extractProductsArray(catalogPayload);
    const infoPatch =
      infoResult.status === 'fulfilled' ? extractRemoteStorePatch(infoResult.value) : undefined;
    const catalogPatch = extractRemoteStorePatch(catalogPayload);
    const remoteStorePatch = mergeRemoteStorePatches(catalogPatch, infoPatch);

    endpointCooldownUntil.delete(cooldownKey);
    return {products, remoteStorePatch};
  } catch {
    endpointCooldownUntil.set(cooldownKey, Date.now() + ENDPOINT_ERROR_COOLDOWN_MS);
    return null;
  }
}

async function fetchFromGasGatekeeper(config: StoreConfig): Promise<{
  products: Product[];
  remoteStorePatch?: Partial<StoreConfig>;
} | null> {
  if (!isSafeHttpUrl(config.catalogApiUrl)) return null;
  const cooldownKey = `gas:${config.tenantId}`;
  if (Date.now() < (endpointCooldownUntil.get(cooldownKey) ?? 0)) return null;

  try {
    const pingUrl = buildGasUrl(config.catalogApiUrl, 'ping', config.tenantId);
    const catalogUrl = buildGasUrl(config.catalogApiUrl, 'getCatalog', config.tenantId);

    const [pingResult, catalogResult] = await Promise.allSettled([
      fetchJsonWithTimeout(pingUrl, REQUEST_TIMEOUT_MS),
      fetchJsonWithTimeout(catalogUrl, REQUEST_TIMEOUT_MS),
    ]);

    if (catalogResult.status !== 'fulfilled' && pingResult.status !== 'fulfilled') {
      endpointCooldownUntil.set(cooldownKey, Date.now() + ENDPOINT_ERROR_COOLDOWN_MS);
      return null;
    }

    const catalogPayload = catalogResult.status === 'fulfilled' ? catalogResult.value : null;
    const pingPayload = pingResult.status === 'fulfilled' ? pingResult.value : null;

    if (catalogPayload === null && pingPayload === null) {
      endpointCooldownUntil.set(cooldownKey, Date.now() + ENDPOINT_ERROR_COOLDOWN_MS);
      return null;
    }

    const products = catalogPayload ? extractProductsArray(catalogPayload) : [];
    const pingPatch = pingPayload ? extractRemoteStorePatch(pingPayload) : undefined;
    const catalogPatch = catalogPayload ? extractRemoteStorePatch(catalogPayload) : undefined;
    const remoteStorePatch = mergeRemoteStorePatches(catalogPatch, pingPatch);

    endpointCooldownUntil.delete(cooldownKey);
    return {products, remoteStorePatch};
  } catch {
    endpointCooldownUntil.set(cooldownKey, Date.now() + ENDPOINT_ERROR_COOLDOWN_MS);
    return null;
  }
}

async function fetchNetworkCatalog(config: StoreConfig): Promise<CatalogResult | null> {
  const hasStaticUrl = isSafeHttpUrl(config.staticCatalogJsonUrl);
  const hasBridgeUrl = isSafeHttpUrl(config.bridgeBaseUrl);
  const hasGasUrl = isSafeHttpUrl(config.catalogApiUrl);

  // 1. Optional static JSON snapshot first when configured (zero GAS quota)
  if (hasStaticUrl) {
    try {
      const payload = await fetchJsonWithTimeout(config.staticCatalogJsonUrl);
      const products = extractProductsArray(payload);
      if (products.length > 0) {
        const saved = writeCatalogCache(config.tenantId, products, config.cacheTtlMinutes, 'static');
        return {
          products: saved.products,
          source: 'static',
          fetchedAt: saved.fetchedAt,
          expiresAt: saved.expiresAt,
        };
      }
    } catch {
      // Fall through to Bridge or GAS
    }
  }

  // 2. Direct Bridge (Server Internal KDKMP) when mode is 'bridge' or 'auto'
  let bridgeEmptyResponse: {products: Product[]; remoteStorePatch?: Partial<StoreConfig>} | null =
    null;
  if (hasBridgeUrl && (config.connectionMode === 'bridge' || config.connectionMode === 'auto')) {
    const bridgeData = await fetchFromDirectBridge(config);
    if (bridgeData) {
      if (bridgeData.products.length > 0 || config.connectionMode === 'bridge' || !hasGasUrl) {
        const now = Date.now();
        if (bridgeData.products.length > 0) {
          const saved = writeCatalogCache(
            config.tenantId,
            bridgeData.products,
            config.cacheTtlMinutes,
            'bridge'
          );
          return {
            products: saved.products,
            source: 'bridge',
            fetchedAt: saved.fetchedAt,
            expiresAt: saved.expiresAt,
            ...(bridgeData.remoteStorePatch ? {remoteStorePatch: bridgeData.remoteStorePatch} : {}),
          };
        }
        return {
          products: [],
          source: 'bridge',
          fetchedAt: now,
          expiresAt: now + 30 * 1000,
          ...(bridgeData.remoteStorePatch ? {remoteStorePatch: bridgeData.remoteStorePatch} : {}),
        };
      }
      bridgeEmptyResponse = bridgeData;
    }
  }

  // 3. Google Sheets Gatekeeper v10.0 (?action=ping & ?action=getCatalog)
  if (hasGasUrl && (config.connectionMode === 'gas' || config.connectionMode === 'auto')) {
    const gasData = await fetchFromGasGatekeeper(config);
    if (gasData) {
      const mergedPatch = mergeRemoteStorePatches(
        bridgeEmptyResponse?.remoteStorePatch,
        gasData.remoteStorePatch
      );
      if (gasData.products.length > 0) {
        const saved = writeCatalogCache(
          config.tenantId,
          gasData.products,
          config.cacheTtlMinutes,
          'live'
        );
        return {
          products: saved.products,
          source: 'live',
          fetchedAt: saved.fetchedAt,
          expiresAt: saved.expiresAt,
          ...(mergedPatch ? {remoteStorePatch: mergedPatch} : {}),
        };
      }
      const now = Date.now();
      return {
        products: [],
        source: 'live',
        fetchedAt: now,
        expiresAt: now + 30 * 1000,
        ...(mergedPatch ? {remoteStorePatch: mergedPatch} : {}),
      };
    }
  }

  if (bridgeEmptyResponse) {
    const now = Date.now();
    return {
      products: [],
      source: 'bridge',
      fetchedAt: now,
      expiresAt: now + 30 * 1000,
      ...(bridgeEmptyResponse.remoteStorePatch
        ? {remoteStorePatch: bridgeEmptyResponse.remoteStorePatch}
        : {}),
    };
  }

  return null;
}

export async function fetchPublicCatalog(
  config: StoreConfig,
  options: {
    forceRefresh?: boolean;
    onBackgroundUpdate?: (result: CatalogResult) => void;
  } = {}
): Promise<CatalogResult> {
  const hasBridgeUrl = isSafeHttpUrl(config.bridgeBaseUrl) && config.connectionMode !== 'gas';
  const hasLiveUrl = isSafeHttpUrl(config.catalogApiUrl) && config.connectionMode !== 'bridge';
  const hasStaticUrl = isSafeHttpUrl(config.staticCatalogJsonUrl);

  // Automatic demo mode when no live, bridge, or static catalog endpoint is configured
  if (!hasBridgeUrl && !hasLiveUrl && !hasStaticUrl) {
    const now = Date.now();
    return {
      products: DEMO_PRODUCTS,
      source: 'demo',
      fetchedAt: now,
      expiresAt: now + config.cacheTtlMinutes * 60 * 1000,
    };
  }

  if (options.forceRefresh) {
    endpointCooldownUntil.delete(`bridge:${config.tenantId}`);
    endpointCooldownUntil.delete(`gas:${config.tenantId}`);
  }

  const now = Date.now();
  const cached = readCatalogCache(config.tenantId);

  // 1. Fresh cache hit -> instant zero-quota load (respects 10 min cache)
  if (!options.forceRefresh && cached && cached.expiresAt > now && cached.products.length > 0) {
    return {
      products: cached.products,
      source: 'cache',
      fetchedAt: cached.fetchedAt,
      expiresAt: cached.expiresAt,
    };
  }

  // 2. Stale-While-Revalidate (SWR)
  if (
    !options.forceRefresh &&
    cached &&
    cached.products.length > 0 &&
    now - cached.fetchedAt < MAX_STALE_WINDOW_MS
  ) {
    if (!inFlightCatalogFetches.has(config.tenantId)) {
      const bgPromise = fetchNetworkCatalog(config)
        .then((fresh) => {
          if (fresh) options.onBackgroundUpdate?.(fresh);
          return (
            fresh ?? {
              products: cached.products,
              source: 'cache' as const,
              fetchedAt: cached.fetchedAt,
              expiresAt: cached.expiresAt,
              isStale: true,
            }
          );
        })
        .finally(() => {
          inFlightCatalogFetches.delete(config.tenantId);
        });
      inFlightCatalogFetches.set(config.tenantId, bgPromise);
    }

    return {
      products: cached.products,
      source: 'cache',
      fetchedAt: cached.fetchedAt,
      expiresAt: cached.expiresAt,
      isStale: true,
    };
  }

  // 3. Coalesce concurrent cold fetches on the same device
  const existingFlight = inFlightCatalogFetches.get(config.tenantId);
  if (existingFlight) {
    return existingFlight;
  }

  const requestPromise = (async (): Promise<CatalogResult> => {
    const fresh = await fetchNetworkCatalog(config);
    if (fresh) return fresh;

    if (cached && cached.products.length > 0) {
      return {
        products: cached.products,
        source: 'cache',
        fetchedAt: cached.fetchedAt,
        expiresAt: cached.expiresAt,
        isStale: true,
        notice: 'Menampilkan daftar barang tersimpan sementara jaringan atau server sedang sibuk.',
      };
    }

    const fallbackNow = Date.now();
    return {
      products: DEMO_PRODUCTS,
      source: 'demo',
      fetchedAt: fallbackNow,
      expiresAt: fallbackNow + 60 * 1000,
      notice:
        'Belum bisa menjangkau server toko atau Google Sheets. Menampilkan contoh barang sementara — ketuk Muat Ulang saat sinyal lancar.',
    };
  })().finally(() => {
    inFlightCatalogFetches.delete(config.tenantId);
  });

  inFlightCatalogFetches.set(config.tenantId, requestPromise);
  return requestPromise;
}

export interface CatalogTestResult {
  ok: boolean;
  count: number;
  latencyMs: number;
  categories: string[];
  message: string;
  remoteStorePatch?: Partial<StoreConfig>;
}

export async function testCatalogConnection(
  rawUrl: string,
  tenantId: string,
  mode: 'gas' | 'bridge' = 'gas'
): Promise<CatalogTestResult> {
  const started = performance.now();
  if (!isSafeHttpUrl(rawUrl)) {
    return {
      ok: false,
      count: 0,
      latencyMs: 0,
      categories: [],
      message: 'URL harus diawali https:// (atau http://localhost untuk uji lokal).',
    };
  }

  try {
    let products: Product[] = [];
    let remoteStorePatch: Partial<StoreConfig> | undefined;

    if (mode === 'bridge') {
      const cleanBase = rawUrl
        .trim()
        .replace(/\/api\/public\/?(?:info|catalog|order)?\/?$/i, '')
        .replace(/\/+$/, '');
      const infoUrl = buildBridgeUrl(cleanBase, '/api/public/info', tenantId);
      const catalogUrl = buildBridgeUrl(cleanBase, '/api/public/catalog', tenantId);
      const [infoRes, catRes] = await Promise.allSettled([
        fetchJsonWithTimeout(infoUrl, 7000),
        fetchJsonWithTimeout(catalogUrl, 8000),
      ]);
      if (catRes.status !== 'fulfilled') {
        throw catRes.reason;
      }
      products = extractProductsArray(catRes.value);
      remoteStorePatch = mergeRemoteStorePatches(
        extractRemoteStorePatch(catRes.value),
        infoRes.status === 'fulfilled' ? extractRemoteStorePatch(infoRes.value) : undefined
      );
    } else {
      const pingUrl = buildGasUrl(rawUrl, 'ping', tenantId);
      const catalogUrl = buildGasUrl(rawUrl, 'getCatalog', tenantId);
      const [pingRes, catRes] = await Promise.allSettled([
        fetchJsonWithTimeout(pingUrl, 10000),
        fetchJsonWithTimeout(catalogUrl, 10000),
      ]);
      if (catRes.status !== 'fulfilled' && pingRes.status !== 'fulfilled') {
        throw catRes.reason;
      }
      if (catRes.status === 'fulfilled') {
        products = extractProductsArray(catRes.value);
      }
      remoteStorePatch = mergeRemoteStorePatches(
        catRes.status === 'fulfilled' ? extractRemoteStorePatch(catRes.value) : undefined,
        pingRes.status === 'fulfilled' ? extractRemoteStorePatch(pingRes.value) : undefined
      );
    }

    const categories = Array.from(new Set(products.map((p) => p.kategori))).slice(0, 6);
    const latencyMs = Math.round(performance.now() - started);
    const coopLabel = remoteStorePatch?.storeName ? ` · "${remoteStorePatch.storeName}"` : '';

    return {
      ok: true,
      count: products.length,
      latencyMs,
      categories,
      ...(remoteStorePatch ? {remoteStorePatch} : {}),
      message:
        products.length > 0
          ? `Terhubung${coopLabel} (${latencyMs} ms). Ditemukan ${products.length} produk aktif.`
          : `Terhubung${coopLabel} (${latencyMs} ms), namun katalog masih 0 produk aktif (status_tampil ≠ ARSIP).`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const detail =
      err instanceof Error && err.name === 'AbortError'
        ? 'waktu tunggu habis'
        : err instanceof Error && err.message.includes('HTML')
          ? 'butuh sesi login / izin akses publik'
          : 'respons tidak dapat dibaca';
    return {
      ok: false,
      count: 0,
      latencyMs,
      categories: [],
      message:
        mode === 'bridge'
          ? `Direct Bridge tidak merespons JSON (${detail}). Mode Otomatis akan memakai Google Sheets Gatekeeper sebagai cadangan.`
          : `Gagal terhubung ke GAS (${detail}). Pastikan Web App dapat diakses publik dan mendukung action=ping / action=getCatalog.`,
    };
  }
}
