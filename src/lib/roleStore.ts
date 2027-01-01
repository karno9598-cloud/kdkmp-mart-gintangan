import {
  normalizeWhatsappNumber,
  type MarketplaceOrderPayload,
  type Product,
} from '../config/store';
import {getTenantStoragePrefix} from './storage';

export type UserRole = 'pembeli' | 'user' | 'admin';

export type OrderStatus = 'BARU' | 'DIPROSES' | 'SELESAI' | 'DIBATALKAN';

export interface MemberAccount {
  id: string;
  name: string;
  phone: string; // normalized 628...
  address: string;
  pinHash: string;
  favorites: string[]; // product IDs
  createdAt: string;
}

export interface RoleSession {
  role: UserRole;
  memberId?: string;
}

export interface StoredOrderRecord {
  order: MarketplaceOrderPayload;
  status: OrderStatus;
  role: UserRole;
  memberId?: string;
  syncStatus: 'sent' | 'skipped_demo' | 'timeout_or_error';
  updatedAt: string;
}

export interface ProductOverrides {
  patched: Record<string, Partial<Product>>;
  added: Product[];
  deletedIds: string[];
}

function keyFor(tenantId: string, suffix: string): string {
  return `${getTenantStoragePrefix(tenantId)}${suffix}`;
}

/**
 * Lightweight client-side SHA-256 PIN hashing using native Web Crypto API (zero deps, zero server cost).
 * Falls back gracefully to a deterministic hash if accessed over non-secure http:// contexts.
 */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const material = `kdkmp-mart:${salt}:${pin.trim()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(material);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple fallback for insecure dev origins
  let h = 2166136261;
  for (let i = 0; i < material.length; i++) {
    h ^= material.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb-${(h >>> 0).toString(16)}`;
}

// --- Session ---
export function readRoleSession(tenantId: string): RoleSession {
  try {
    const raw = localStorage.getItem(keyFor(tenantId, 'session'));
    if (!raw) return {role: 'pembeli'};
    const parsed = JSON.parse(raw) as Partial<RoleSession>;
    if (parsed.role === 'admin') return {role: 'admin'};
    if (parsed.role === 'user' && parsed.memberId) {
      return {role: 'user', memberId: String(parsed.memberId)};
    }
    return {role: 'pembeli'};
  } catch {
    return {role: 'pembeli'};
  }
}

export function writeRoleSession(tenantId: string, session: RoleSession): void {
  try {
    localStorage.setItem(keyFor(tenantId, 'session'), JSON.stringify(session));
  } catch {
    // Ignore quota issues
  }
}

// --- Admin PIN ---
export function readAdminPinHash(tenantId: string): string | null {
  try {
    const raw = localStorage.getItem(keyFor(tenantId, 'admin_pin_hash'));
    return raw ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function writeAdminPinHash(tenantId: string, pinHash: string): void {
  try {
    localStorage.setItem(keyFor(tenantId, 'admin_pin_hash'), pinHash);
  } catch {
    // Ignore quota issues
  }
}

// --- Member (User) Accounts ---
export function readMembers(tenantId: string): MemberAccount[] {
  try {
    const raw = localStorage.getItem(keyFor(tenantId, 'members'));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MemberAccount[]) : [];
  } catch {
    return [];
  }
}

export function writeMembers(tenantId: string, members: MemberAccount[]): void {
  try {
    localStorage.setItem(keyFor(tenantId, 'members'), JSON.stringify(members));
  } catch {
    // Ignore quota issues
  }
}

export async function registerMemberAccount(
  tenantId: string,
  input: {name: string; phone: string; address: string; pin: string}
): Promise<{ok: boolean; member?: MemberAccount; error?: string}> {
  const cleanName = input.name.trim();
  const cleanPhone = normalizeWhatsappNumber(input.phone);
  const cleanPin = input.pin.trim();

  if (!cleanName) return {ok: false, error: 'Nama wajib diisi.'};
  if (cleanPhone.length < 9) return {ok: false, error: 'Nomor WhatsApp belum valid.'};
  if (!/^\d{4,6}$/.test(cleanPin)) return {ok: false, error: 'PIN harus 4–6 digit angka.'};

  const members = readMembers(tenantId);
  if (members.some((m) => m.phone === cleanPhone)) {
    return {ok: false, error: 'Nomor WhatsApp ini sudah terdaftar. Silakan tab Masuk.'};
  }

  const member: MemberAccount = {
    id: `USR-${Date.now().toString(36).toUpperCase()}`,
    name: cleanName,
    phone: cleanPhone,
    address: input.address.trim(),
    pinHash: await hashPin(cleanPin, `${tenantId}:${cleanPhone}`),
    favorites: [],
    createdAt: new Date().toISOString(),
  };

  writeMembers(tenantId, [member, ...members]);
  return {ok: true, member};
}

export async function loginMemberAccount(
  tenantId: string,
  phone: string,
  pin: string
): Promise<{ok: boolean; member?: MemberAccount; error?: string}> {
  const cleanPhone = normalizeWhatsappNumber(phone);
  const cleanPin = pin.trim();
  if (cleanPhone.length < 9) return {ok: false, error: 'Nomor WhatsApp belum valid.'};

  const members = readMembers(tenantId);
  const found = members.find((m) => m.phone === cleanPhone);
  if (!found) {
    return {ok: false, error: 'Akun belum terdaftar di perangkat ini. Silakan pilih Daftar.'};
  }

  const candidateHash = await hashPin(cleanPin, `${tenantId}:${cleanPhone}`);
  if (candidateHash !== found.pinHash) {
    return {ok: false, error: 'PIN salah. Periksa kembali PIN Anda.'};
  }

  return {ok: true, member: found};
}

export function updateMemberProfile(
  tenantId: string,
  memberId: string,
  patch: Partial<Pick<MemberAccount, 'name' | 'address' | 'favorites'>>
): MemberAccount[] {
  const next = readMembers(tenantId).map((m) => (m.id === memberId ? {...m, ...patch} : m));
  writeMembers(tenantId, next);
  return next;
}

// --- Orders (shared locally between Member history & Admin dashboard) ---
const MAX_STORED_ORDERS = 400;

function compactOrdersForRetention(records: StoredOrderRecord[], limit: number): StoredOrderRecord[] {
  if (records.length <= limit) return records;
  const active = records.filter((r) => r.status === 'BARU' || r.status === 'DIPROSES');
  const closed = records.filter((r) => r.status !== 'BARU' && r.status !== 'DIPROSES');
  if (active.length >= limit) {
    return active.slice(0, limit);
  }
  const combined = [...active, ...closed.slice(0, limit - active.length)];
  return combined.sort((a, b) => (b.order.tanggal > a.order.tanggal ? 1 : -1));
}

export function readOrderRecords(tenantId: string): StoredOrderRecord[] {
  try {
    const raw = localStorage.getItem(keyFor(tenantId, 'orders'));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredOrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeOrderRecords(tenantId: string, records: StoredOrderRecord[]): void {
  const storageKey = keyFor(tenantId, 'orders');
  for (const limit of [MAX_STORED_ORDERS, 200, 80]) {
    try {
      const pruned = compactOrdersForRetention(records, limit);
      localStorage.setItem(storageKey, JSON.stringify(pruned));
      return;
    } catch {
      // Try progressively tighter retention on QuotaExceededError
    }
  }
}

export function appendOrderRecord(tenantId: string, record: StoredOrderRecord): StoredOrderRecord[] {
  const existing = readOrderRecords(tenantId);
  const next = [record, ...existing];
  writeOrderRecords(tenantId, next);
  return next;
}

export function updateOrderRecordStatus(
  tenantId: string,
  orderId: string,
  status: OrderStatus
): StoredOrderRecord[] {
  const next = readOrderRecords(tenantId).map((rec) =>
    rec.order.order_id === orderId
      ? {...rec, status, updatedAt: new Date().toISOString()}
      : rec
  );
  writeOrderRecords(tenantId, next);
  return next;
}

export function markOrderSynced(tenantId: string, syncedIds: string[]): StoredOrderRecord[] {
  if (syncedIds.length === 0) return readOrderRecords(tenantId);
  const set = new Set(syncedIds);
  const next = readOrderRecords(tenantId).map((rec) =>
    set.has(rec.order.order_id) ? {...rec, syncStatus: 'sent' as const} : rec
  );
  writeOrderRecords(tenantId, next);
  return next;
}

// --- Local Admin Product Overrides (for zero-cost instant storefront management & JSON export) ---
const EMPTY_OVERRIDES: ProductOverrides = {patched: {}, added: [], deletedIds: []};

export function readProductOverrides(tenantId: string): ProductOverrides {
  try {
    const raw = localStorage.getItem(keyFor(tenantId, 'product_overrides'));
    if (!raw) return EMPTY_OVERRIDES;
    const parsed = JSON.parse(raw) as Partial<ProductOverrides>;
    return {
      patched: parsed.patched && typeof parsed.patched === 'object' ? parsed.patched : {},
      added: Array.isArray(parsed.added) ? parsed.added : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    };
  } catch {
    return EMPTY_OVERRIDES;
  }
}

export function writeProductOverrides(tenantId: string, overrides: ProductOverrides): void {
  try {
    localStorage.setItem(keyFor(tenantId, 'product_overrides'), JSON.stringify(overrides));
  } catch {
    // Ignore quota issues
  }
}

export function clearProductOverrides(tenantId: string): void {
  try {
    localStorage.removeItem(keyFor(tenantId, 'product_overrides'));
  } catch {
    // Ignore quota issues
  }
}

export function mergeCatalogWithOverrides(
  baseProducts: Product[],
  overrides: ProductOverrides
): Product[] {
  const deleted = new Set(overrides.deletedIds);
  const mergedBase = baseProducts
    .filter((p) => !deleted.has(p.id))
    .map((p) => {
      const patch = overrides.patched[p.id];
      return patch ? {...p, ...patch, id: p.id} : p;
    });
  const addedClean = overrides.added.filter((p) => !deleted.has(p.id));
  return [...addedClean, ...mergedBase];
}
