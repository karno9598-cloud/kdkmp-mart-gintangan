import type {CartItem, Product} from '../config/store';

export const REFRESH_COOLDOWN_SECONDS = 30;

export function getTenantStoragePrefix(tenantId: string): string {
  const safe = (tenantId || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'default';
  return `kdkmp_mart:${safe}:`;
}

function getKey(tenantId: string, name: string): string {
  return `${getTenantStoragePrefix(tenantId)}${name}`;
}

export interface CachedCatalogRecord {
  products: Product[];
  fetchedAt: number;
  expiresAt: number;
  source: 'live' | 'bridge' | 'static';
}

export function readCatalogCache(tenantId: string): CachedCatalogRecord | null {
  try {
    const raw = localStorage.getItem(getKey(tenantId, 'catalog_cache'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCatalogRecord;
    if (!Array.isArray(parsed.products) || typeof parsed.fetchedAt !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeCatalogCache(
  tenantId: string,
  products: Product[],
  ttlMinutes: number,
  source: 'live' | 'bridge' | 'static'
): CachedCatalogRecord {
  const fetchedAt = Date.now();
  const baseMs = Math.max(1, ttlMinutes) * 60 * 1000;
  // ±15% jitter prevents hundreds of concurrent morning villagers from expiring & hammering GAS at the exact same second
  const jitterFactor = 0.85 + Math.random() * 0.3;
  const expiresAt = fetchedAt + Math.round(baseMs * jitterFactor);
  const record: CachedCatalogRecord = {products, fetchedAt, expiresAt, source};
  try {
    localStorage.setItem(getKey(tenantId, 'catalog_cache'), JSON.stringify(record));
  } catch {
    // Attempt cleanup of non-critical cache keys before giving up
    try {
      localStorage.removeItem(getKey(tenantId, 'catalog_cache'));
      localStorage.setItem(getKey(tenantId, 'catalog_cache'), JSON.stringify(record));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }
  return record;
}

export function clearCatalogCache(tenantId: string): void {
  try {
    localStorage.removeItem(getKey(tenantId, 'catalog_cache'));
  } catch {
    // Ignore storage errors
  }
}

export function readLastManualRefresh(tenantId: string): number {
  try {
    const raw = localStorage.getItem(getKey(tenantId, 'last_manual_refresh'));
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  } catch {
    return 0;
  }
}

export function writeLastManualRefresh(tenantId: string, timestamp: number): void {
  try {
    localStorage.setItem(getKey(tenantId, 'last_manual_refresh'), String(timestamp));
  } catch {
    // Ignore storage errors
  }
}

export function getRemainingCooldownSeconds(tenantId: string): number {
  const last = readLastManualRefresh(tenantId);
  if (!last) return 0;
  const elapsedMs = Date.now() - last;
  const remain = Math.ceil((REFRESH_COOLDOWN_SECONDS * 1000 - elapsedMs) / 1000);
  return remain > 0 ? remain : 0;
}

export function readCart(tenantId: string): CartItem[] {
  try {
    const raw = localStorage.getItem(getKey(tenantId, 'cart'));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CartItem =>
        !!entry &&
        typeof entry === 'object' &&
        'product' in entry &&
        'qty' in entry &&
        typeof (entry as CartItem).qty === 'number' &&
        (entry as CartItem).qty > 0
    );
  } catch {
    return [];
  }
}

export function writeCart(tenantId: string, items: CartItem[]): void {
  try {
    localStorage.setItem(getKey(tenantId, 'cart'), JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export interface BuyerDraft {
  name: string;
  phone: string;
  method?: 'AMBIL_TOKO' | 'ANTAR';
  addressNote: string;
}

export function readBuyerDraft(tenantId: string): BuyerDraft {
  try {
    const raw = localStorage.getItem(getKey(tenantId, 'buyer_draft'));
    if (!raw) return {name: '', phone: '', addressNote: ''};
    const parsed = JSON.parse(raw) as Partial<BuyerDraft>;
    return {
      name: String(parsed.name || ''),
      phone: String(parsed.phone || ''),
      method: parsed.method === 'ANTAR' || parsed.method === 'AMBIL_TOKO' ? parsed.method : undefined,
      addressNote: String(parsed.addressNote || ''),
    };
  } catch {
    return {name: '', phone: '', addressNote: ''};
  }
}

export function writeBuyerDraft(tenantId: string, draft: BuyerDraft): void {
  try {
    localStorage.setItem(getKey(tenantId, 'buyer_draft'), JSON.stringify(draft));
  } catch {
    // Ignore storage errors
  }
}

export interface PendingOutboxEntry {
  orderId: string;
  payloadJson: string;
  queuedAt: number;
  attempts: number;
}

export function readPendingOutbox(tenantId: string): PendingOutboxEntry[] {
  try {
    const raw = localStorage.getItem(getKey(tenantId, 'pending_outbox'));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PendingOutboxEntry[]) : [];
  } catch {
    return [];
  }
}

export function writePendingOutbox(tenantId: string, entries: PendingOutboxEntry[]): void {
  try {
    const capped = entries.slice(0, 25);
    if (capped.length === 0) {
      localStorage.removeItem(getKey(tenantId, 'pending_outbox'));
    } else {
      localStorage.setItem(getKey(tenantId, 'pending_outbox'), JSON.stringify(capped));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueuePendingOutbox(tenantId: string, entry: PendingOutboxEntry): void {
  const current = readPendingOutbox(tenantId);
  if (current.some((e) => e.orderId === entry.orderId)) return;
  writePendingOutbox(tenantId, [entry, ...current]);
}

export function removePendingOutboxIds(tenantId: string, orderIds: string[]): void {
  if (orderIds.length === 0) return;
  const done = new Set(orderIds);
  const remaining = readPendingOutbox(tenantId).filter((e) => !done.has(e.orderId));
  writePendingOutbox(tenantId, remaining);
}
