import {
  formatRupiah,
  getProductTypeLabel,
  isSafeHttpUrl,
  normalizeWhatsappNumber,
  type CartItem,
  type FulfillmentMethod,
  type MarketplaceOrderPayload,
  type PaymentMethod,
  type ShareLocation,
  type StoreConfig,
} from '../config/store';
import {
  enqueuePendingOutbox,
  readPendingOutbox,
  removePendingOutboxIds,
} from './storage';

const BRIDGE_POST_TIMEOUT_MS = 5500;
const GAS_POST_TIMEOUT_MS = 6500;

export function generateOrderId(now = new Date(), existingIds?: Set<string>): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  const makeSuffix = () => {
    const bytes = new Uint8Array(4);
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 4; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `ORD-${yyyy}${mm}${dd}-${makeSuffix()}`;
    if (!existingIds || !existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `ORD-${yyyy}${mm}${dd}-${makeSuffix()}`;
}

export interface BuildOrderInput {
  items: CartItem[];
  buyerName: string;
  buyerPhone: string;
  method: FulfillmentMethod;
  paymentMethod?: PaymentMethod;
  addressNote: string;
  shareloc?: ShareLocation;
  distanceKm?: number | null;
  shippingFee?: number;
  ruleLabel?: string;
}

export function buildMarketplaceOrder(input: BuildOrderInput): MarketplaceOrderPayload {
  const orderItems = input.items.map((entry) => ({
    id: entry.product.id,
    sku: entry.product.sku || entry.product.kode_produk || entry.product.id,
    nama: entry.product.nama,
    jenis_barang: entry.product.jenis_barang,
    qty: entry.qty,
    satuan: entry.product.satuan,
    harga: entry.product.harga,
    subtotal: entry.product.harga * entry.qty,
  }));

  const itemsSubtotal = orderItems.reduce((sum, item) => sum + item.subtotal, 0);
  const subsidiSubtotal = orderItems
    .filter((i) => i.jenis_barang === 'SUBSIDI')
    .reduce((sum, i) => sum + i.subtotal, 0);
  const regularSubtotal = itemsSubtotal - subsidiSubtotal;
  const ongkir =
    input.method === 'ANTAR' && input.shippingFee && input.shippingFee > 0
      ? Math.round(input.shippingFee)
      : 0;

  return {
    order_id: generateOrderId(),
    tanggal: new Date().toISOString(),
    nama_pembeli: input.buyerName.trim(),
    no_wa: normalizeWhatsappNumber(input.buyerPhone),
    metode: input.method,
    metode_bayar: input.paymentMethod ?? 'TUNAI',
    alamat_catatan: input.addressNote.trim(),
    ...(input.shareloc
      ? {
          shareloc: input.shareloc,
          maps_url: input.shareloc.maps_url,
        }
      : {}),
    items: orderItems,
    subtotal_barang: itemsSubtotal,
    subtotal_subsidi: subsidiSubtotal,
    subtotal_non_subsidi_umkm: regularSubtotal,
    ...(typeof input.distanceKm === 'number' ? {jarak_km: input.distanceKm} : {}),
    ongkir,
    ...(input.ruleLabel ? {aturan_ongkir: input.ruleLabel} : {}),
    total_harga: itemsSubtotal + ongkir,
    status_order: 'BARU',
    order_source: 'local',
  };
}

function buildCheckoutFields(config: StoreConfig, order: MarketplaceOrderPayload) {
  const customerAddress =
    order.metode === 'ANTAR'
      ? order.alamat_catatan || '-'
      : `Ambil di Toko (${config.storeName})`;

  const noteParts: string[] = [];
  noteParts.push(order.metode === 'ANTAR' ? 'Pengiriman: Antar ke Rumah' : 'Pengiriman: Ambil di Toko');
  if (order.metode === 'AMBIL_TOKO' && order.alamat_catatan) {
    noteParts.push(`Catatan: ${order.alamat_catatan}`);
  }
  if (order.metode === 'ANTAR') {
    if (typeof order.jarak_km === 'number') {
      noteParts.push(`Jarak: ${order.jarak_km.toFixed(1)} km`);
    }
    if ((order.ongkir ?? 0) > 0) {
      noteParts.push(`Ongkir: ${formatRupiah(order.ongkir ?? 0)}`);
    } else if (order.aturan_ongkir) {
      noteParts.push(order.aturan_ongkir);
    }
    if (order.shareloc?.maps_url) {
      noteParts.push(`ShareLoc: ${order.shareloc.maps_url}`);
    }
  }

  return {
    tenantId: config.tenantId,
    customerName: order.nama_pembeli,
    customerPhone: order.no_wa,
    customerAddress,
    paymentMethod: order.metode_bayar ?? 'TUNAI',
    notes: noteParts.join(' | '),
    items: order.items.map((item) => ({
      productId: item.id,
      sku: item.sku || item.id,
      name: item.nama,
      qty: item.qty,
      price: item.harga,
    })),
  };
}

function extractReturnedOrderId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const direct = obj.order_id ?? obj.orderId ?? obj.id ?? obj.no_order;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  if (typeof direct === 'number' && Number.isFinite(direct)) return String(direct);

  const nestedCandidates = [obj.data, obj.order, obj.result];
  for (const cand of nestedCandidates) {
    if (cand && typeof cand === 'object') {
      const inner = cand as Record<string, unknown>;
      const nestedId = inner.order_id ?? inner.orderId ?? inner.id ?? inner.no_order;
      if (typeof nestedId === 'string' && nestedId.trim()) return nestedId.trim();
      if (typeof nestedId === 'number' && Number.isFinite(nestedId)) return String(nestedId);
    }
  }
  return null;
}

interface PostOutcome {
  ok: boolean;
  orderId?: string;
  opaque?: boolean;
  errorMessage?: string;
}

async function postOrderRequest(
  url: string,
  body: string,
  contentType: string,
  timeoutMs: number
): Promise<PostOutcome> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      keepalive: body.length < 60000,
      headers: {
        'Content-Type': contentType,
      },
      body,
    });

    if (res.type === 'opaque') {
      return {ok: true, opaque: true};
    }

    const text = await res.text();
    const trimmed = text.trim();

    if (!res.ok) {
      let errMsg: string | undefined;
      try {
        const parsedErr = JSON.parse(trimmed) as Record<string, unknown>;
        errMsg =
          typeof parsedErr.error === 'string'
            ? parsedErr.error
            : typeof parsedErr.message === 'string'
              ? parsedErr.message
              : undefined;
      } catch {
        // Non-JSON error body
      }
      return {ok: false, errorMessage: errMsg || `HTTP ${res.status}`};
    }

    if (trimmed.startsWith('<')) {
      return {ok: false, errorMessage: 'Redirect/login HTML response'};
    }

    if (!trimmed) {
      return {ok: true};
    }

    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed.ok === false || parsed.success === false) {
        const msg =
          typeof parsed.error === 'string'
            ? parsed.error
            : typeof parsed.message === 'string'
              ? parsed.message
              : 'Server menolak pesanan';
        return {ok: false, errorMessage: msg};
      }
      const returnedId = extractReturnedOrderId(parsed) ?? undefined;
      return {ok: true, orderId: returnedId};
    } catch {
      return {ok: true};
    }
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface OrderSyncResult {
  synced: boolean;
  reason: 'sent' | 'skipped_demo' | 'timeout_or_error';
  orderId: string;
  source: 'bridge' | 'gas' | 'local';
  errorMessage?: string;
}

/**
 * Submits checkout order via Direct Bridge (/api/public/order) and/or GAS Gatekeeper v10.0 (action: "createOrder").
 * Never sends any admin API_TOKEN. Queues offline orders safely in local outbox for automatic retry.
 */
export async function submitOrderNonBlocking(
  config: StoreConfig,
  order: MarketplaceOrderPayload
): Promise<OrderSyncResult> {
  const canBridge = isSafeHttpUrl(config.bridgeBaseUrl) && config.connectionMode !== 'gas';
  const canGas = isSafeHttpUrl(config.catalogApiUrl) && config.connectionMode !== 'bridge';

  if (!canBridge && !canGas) {
    return {
      synced: false,
      reason: 'skipped_demo',
      orderId: order.order_id,
      source: 'local',
    };
  }

  const checkoutFields = buildCheckoutFields(config, order);
  const bridgeBody = JSON.stringify({
    ...checkoutFields,
    metode: order.metode,
    ongkir: order.ongkir ?? 0,
    jarak_km: order.jarak_km,
    total_harga: order.total_harga,
    shareloc: order.shareloc,
    maps_url: order.maps_url,
  });

  // Strict GAS payload without any admin API_TOKEN
  const gasBody = JSON.stringify({
    action: 'createOrder',
    targetTab: 'Order_Marketplace',
    ...checkoutFields,
    order,
  });

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueuePendingOutbox(config.tenantId, {
      orderId: order.order_id,
      payloadJson: canGas ? gasBody : bridgeBody,
      queuedAt: Date.now(),
      attempts: 1,
    });
    return {
      synced: false,
      reason: 'timeout_or_error',
      orderId: order.order_id,
      source: 'local',
    };
  }

  // 1. Direct Bridge: POST /api/public/order
  if (canBridge) {
    const cleanBase = config.bridgeBaseUrl.replace(/\/+$/, '');
    const bridgeUrl = `${cleanBase}/api/public/order`;
    const bridgeRes = await postOrderRequest(
      bridgeUrl,
      bridgeBody,
      'application/json',
      BRIDGE_POST_TIMEOUT_MS
    );
    if (bridgeRes.ok) {
      return {
        synced: true,
        reason: 'sent',
        orderId: bridgeRes.orderId || order.order_id,
        source: 'bridge',
      };
    }
    if (!canGas) {
      enqueuePendingOutbox(config.tenantId, {
        orderId: order.order_id,
        payloadJson: bridgeBody,
        queuedAt: Date.now(),
        attempts: 1,
      });
      return {
        synced: false,
        reason: 'timeout_or_error',
        orderId: order.order_id,
        source: 'local',
        errorMessage: bridgeRes.errorMessage,
      };
    }
  }

  // 2. Google Sheets Gatekeeper v10.0: POST ?action=createOrder via text/plain (avoids GAS CORS preflight)
  if (canGas) {
    const gasRes = await postOrderRequest(
      config.catalogApiUrl,
      gasBody,
      'text/plain;charset=utf-8',
      GAS_POST_TIMEOUT_MS
    );
    if (gasRes.ok) {
      return {
        synced: true,
        reason: 'sent',
        orderId: gasRes.orderId || order.order_id,
        source: 'gas',
      };
    }
    enqueuePendingOutbox(config.tenantId, {
      orderId: order.order_id,
      payloadJson: gasBody,
      queuedAt: Date.now(),
      attempts: 1,
    });
    return {
      synced: false,
      reason: 'timeout_or_error',
      orderId: order.order_id,
      source: 'local',
      errorMessage: gasRes.errorMessage,
    };
  }

  return {
    synced: false,
    reason: 'skipped_demo',
    orderId: order.order_id,
    source: 'local',
  };
}

let flushingOutbox = false;

export async function flushPendingOrderOutbox(config: StoreConfig): Promise<string[]> {
  const canGas = isSafeHttpUrl(config.catalogApiUrl) && config.connectionMode !== 'bridge';
  const canBridge = isSafeHttpUrl(config.bridgeBaseUrl) && config.connectionMode !== 'gas';
  if (flushingOutbox || (!canGas && !canBridge)) return [];
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

  const pending = readPendingOutbox(config.tenantId);
  if (pending.length === 0) return [];

  flushingOutbox = true;
  const succeededIds: string[] = [];
  try {
    for (const entry of pending.slice(0, 10)) {
      let sent = false;
      if (canBridge) {
        const cleanBase = config.bridgeBaseUrl.replace(/\/+$/, '');
        const res = await postOrderRequest(
          `${cleanBase}/api/public/order`,
          entry.payloadJson,
          'application/json',
          BRIDGE_POST_TIMEOUT_MS
        );
        sent = res.ok;
      }
      if (!sent && canGas) {
        const res = await postOrderRequest(
          config.catalogApiUrl,
          entry.payloadJson,
          'text/plain;charset=utf-8',
          GAS_POST_TIMEOUT_MS
        );
        sent = res.ok;
      }
      if (sent) {
        succeededIds.push(entry.orderId);
      } else {
        break;
      }
    }
    if (succeededIds.length > 0) {
      removePendingOutboxIds(config.tenantId, succeededIds);
    }
  } finally {
    flushingOutbox = false;
  }
  return succeededIds;
}

/**
 * Reliable clipboard copy for older Android WebViews & WhatsApp in-app browser
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function getPaymentMethodLabel(method?: PaymentMethod): string {
  if (method === 'TRANSFER') return 'Transfer Bank';
  if (method === 'QRIS') return 'QRIS';
  return 'Bayar Tunai / COD';
}

export function buildWhatsappMessage(config: StoreConfig, order: MarketplaceOrderPayload): string {
  const methodLabel = order.metode === 'ANTAR' ? 'Antar ke Alamat' : 'Ambil di Toko';
  const lines: string[] = [
    `Halo ${config.storeName}, saya ingin mengajukan pesanan lewat WhatsApp:`,
    '',
    `No. Referensi: ${order.order_id}`,
    `Nama: ${order.nama_pembeli}`,
    `No. WA: ${order.no_wa || '-'}`,
    `Metode: ${methodLabel}`,
    `Rencana Bayar: ${getPaymentMethodLabel(order.metode_bayar)}`,
  ];

  if (order.alamat_catatan) {
    lines.push(`${order.metode === 'ANTAR' ? 'Alamat/Catatan' : 'Catatan'}: ${order.alamat_catatan}`);
  }

  if (order.shareloc) {
    lines.push(
      `Lokasi ShareLoc: ${order.shareloc.maps_url}${
        order.shareloc.accuracy_m ? ` (±${order.shareloc.accuracy_m}m)` : ''
      }`
    );
  }

  lines.push('', 'Daftar Pesanan:');
  order.items.forEach((item, idx) => {
    const typeTag = item.jenis_barang ? ` [${getProductTypeLabel(item.jenis_barang)}]` : '';
    lines.push(
      `${idx + 1}. ${item.nama}${typeTag} (${item.qty} x ${item.satuan}) — ${formatRupiah(item.subtotal)}`
    );
  });

  const subtotal = order.subtotal_barang ?? order.items.reduce((sum, i) => sum + i.subtotal, 0);
  lines.push('', `Harga Barang: ${formatRupiah(subtotal)}`);

  if ((order.subtotal_subsidi ?? 0) > 0 && (order.subtotal_non_subsidi_umkm ?? 0) > 0) {
    lines.push(`- Barang Subsidi: ${formatRupiah(order.subtotal_subsidi ?? 0)}`);
    lines.push(`- Barang Non-Subsidi & UMKM: ${formatRupiah(order.subtotal_non_subsidi_umkm ?? 0)}`);
  }

  if (order.metode === 'ANTAR') {
    if (order.aturan_ongkir) {
      lines.push(`Aturan Ongkir: ${order.aturan_ongkir}`);
    }
    if (
      order.aturan_ongkir?.toLowerCase().includes('khusus barang subsidi') &&
      (order.ongkir ?? 0) === 0
    ) {
      lines.push('Ongkir: Gratis (khusus barang subsidi)');
    } else if (typeof order.jarak_km === 'number') {
      const jarakText = order.jarak_km.toFixed(1).replace('.', ',');
      const ongkirText =
        order.ongkir && order.ongkir > 0 ? formatRupiah(order.ongkir) : 'Gratis';
      lines.push(`Perkiraan Ongkir (${jarakText} km): ${ongkirText}`);
    } else if (order.ongkir && order.ongkir > 0) {
      lines.push(`Ongkir: ${formatRupiah(order.ongkir)}`);
    } else {
      lines.push('Ongkir: Menunggu konfirmasi admin sesuai jarak');
    }
  } else {
    lines.push('Ongkir: Gratis (ambil di toko)');
  }

  lines.push(`Perkiraan Total: ${formatRupiah(order.total_harga)}`);
  lines.push(
    '',
    'Diteruskan melalui KDKMP Mart (perantara pemesanan). Mohon verifikasi stok dan proses transaksi sebenarnya melalui aplikasi KDKMP Desa Gintangan. Terima kasih.'
  );

  return lines.join('\n');
}

export function buildWhatsappUrl(config: StoreConfig, order: MarketplaceOrderPayload): string | null {
  const adminWa = normalizeWhatsappNumber(config.whatsappAdmin);
  if (!adminWa) return null;
  const text = encodeURIComponent(buildWhatsappMessage(config, order));
  return `https://wa.me/${adminWa}?text=${text}`;
}

export function buildShareLocFollowupUrl(
  config: StoreConfig,
  orderId: string,
  buyerName: string,
  location: ShareLocation
): string | null {
  const adminWa = normalizeWhatsappNumber(config.whatsappAdmin);
  if (!adminWa) return null;
  const msg = [
    `Halo ${config.storeName}, berikut titik lokasi (ShareLoc) untuk pesanan saya:`,
    `No. Pesanan: ${orderId}`,
    `Nama: ${buyerName}`,
    `Google Maps: ${location.maps_url}${location.accuracy_m ? ` (±${location.accuracy_m}m)` : ''}`,
    `Koordinat: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`,
  ].join('\n');
  return `https://wa.me/${adminWa}?text=${encodeURIComponent(msg)}`;
}
