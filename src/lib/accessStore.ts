import {cleanWhatsappNumber} from '../config/martConfig';

export type AccessRole = 'buyer' | 'user' | 'admin';

export interface UserProfile {
  name: string;
  phone: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  gpsUpdatedAt?: string;
  note?: string;
  updatedAt: string;
}

export type UserSyncStatus = 'synced' | 'pending' | 'failed';

export interface RegisteredUserRecord {
  userId: string;
  name: string;
  phone: string;
  address: string;
  lat: number | null;
  lng: number | null;
  registeredAt: string;
  updatedAt: string;
  syncStatus: UserSyncStatus;
  syncMethod?: 'bridge' | 'gas';
  lastSyncedAt?: string;
  syncNote?: string;
}

interface AdminPinRecord {
  salt: string;
  hash: string;
  algorithm: 'sha256' | 'fnv-fallback';
  updatedAt: string;
}

const ACCESS_KEYS = {
  activeRole: 'kdkmp_mart:active_role_v1',
  userProfile: 'kdkmp_mart:user_profile_v1',
  adminPin: 'kdkmp_mart:admin_pin_v1',
  favorites: 'kdkmp_mart:favorites_v1',
  productImages: 'kdkmp_mart:product_images_v1',
  uiPrefs: 'kdkmp_mart:ui_prefs_v1',
  usersDirectory: 'kdkmp_mart:users_directory_v1',
} as const;

const ADMIN_SESSION_FLAG = 'kdkmp_mart:admin_session_unlocked_v1';

// --- Safe hashing helpers (Web Crypto SHA-256 with salt; no hardcoded secrets) ---

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fnvFallbackHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function hashPin(
  pin: string,
  salt: string,
  algorithm: 'sha256' | 'fnv-fallback' = 'sha256'
): Promise<{hash: string; algorithm: 'sha256' | 'fnv-fallback'}> {
  const payload = `${salt}:${pin}`;
  if (
    algorithm === 'sha256' &&
    typeof globalThis !== 'undefined' &&
    globalThis.crypto?.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    const data = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    return {hash: hex, algorithm: 'sha256'};
  }
  return {hash: fnvFallbackHash(payload), algorithm: 'fnv-fallback'};
}

export function isAdminPinConfigured(): boolean {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.adminPin);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<AdminPinRecord>;
    return Boolean(parsed.salt && parsed.hash);
  } catch {
    return false;
  }
}

export async function setAdminPin(pin: string): Promise<boolean> {
  const clean = pin.trim();
  if (clean.length < 4 || clean.length > 24) return false;
  const salt = generateSalt();
  const {hash, algorithm} = await hashPin(clean, salt, 'sha256');
  const record: AdminPinRecord = {
    salt,
    hash,
    algorithm,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(ACCESS_KEYS.adminPin, JSON.stringify(record));
    sessionStorage.setItem(ADMIN_SESSION_FLAG, '1');
    return true;
  } catch {
    return false;
  }
}

export async function verifyAdminPin(pin: string): Promise<boolean> {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.adminPin);
    if (!raw) return false;
    const record = JSON.parse(raw) as AdminPinRecord;
    if (!record.salt || !record.hash) return false;
    const {hash} = await hashPin(pin.trim(), record.salt, record.algorithm || 'sha256');
    const ok = hash === record.hash;
    if (ok) {
      sessionStorage.setItem(ADMIN_SESSION_FLAG, '1');
    }
    return ok;
  } catch {
    return false;
  }
}

export function lockAdminSession(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_FLAG);
  } catch {
    // ignore
  }
}

export function isAdminSessionUnlocked(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_FLAG) === '1' && isAdminPinConfigured();
  } catch {
    return false;
  }
}

// --- Active role & User profile ---

function parseValidCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Number(n.toFixed(6));
}

export function readUserProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.userProfile);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed.name || !String(parsed.name).trim()) return null;
    return {
      name: String(parsed.name).trim(),
      phone: cleanWhatsappNumber(String(parsed.phone || '')),
      address: String(parsed.address || '').trim(),
      lat: parseValidCoord(parsed.lat, -90, 90),
      lng: parseValidCoord(parsed.lng, -180, 180),
      gpsUpdatedAt: parsed.gpsUpdatedAt ? String(parsed.gpsUpdatedAt) : undefined,
      note: parsed.note ? String(parsed.note).trim() : '',
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveUserProfile(profile: Omit<UserProfile, 'updatedAt'>): UserProfile {
  const lat = parseValidCoord(profile.lat, -90, 90);
  const lng = parseValidCoord(profile.lng, -180, 180);
  const normalized: UserProfile = {
    name: profile.name.trim(),
    phone: cleanWhatsappNumber(profile.phone),
    address: profile.address.trim(),
    lat,
    lng,
    gpsUpdatedAt:
      lat !== null && lng !== null
        ? profile.gpsUpdatedAt || new Date().toISOString()
        : undefined,
    note: profile.note?.trim() || '',
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(ACCESS_KEYS.userProfile, JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
  return normalized;
}

export interface UiPrefs {
  activeCategory: string;
  onlyReady: boolean;
}

export function readUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.uiPrefs);
    if (!raw) return {activeCategory: 'Semua', onlyReady: false};
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      activeCategory:
        typeof parsed.activeCategory === 'string' && parsed.activeCategory.trim()
          ? parsed.activeCategory.trim()
          : 'Semua',
      onlyReady: Boolean(parsed.onlyReady),
    };
  } catch {
    return {activeCategory: 'Semua', onlyReady: false};
  }
}

export function writeUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(ACCESS_KEYS.uiPrefs, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

// --- Application User Directory (Admin-only view, synced to central DB) ---

function generateUserId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  return `USR-${code}`;
}

export function readUsersDirectory(): RegisteredUserRecord[] {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.usersDirectory);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item)
      )
      .map((item) => {
        const status = item.syncStatus;
        const syncStatus: UserSyncStatus =
          status === 'synced' || status === 'failed' || status === 'pending'
            ? status
            : 'pending';
        const syncMethod: 'bridge' | 'gas' | undefined =
          item.syncMethod === 'bridge' || item.syncMethod === 'gas'
            ? item.syncMethod
            : undefined;
        return {
          userId: String(item.userId || generateUserId()),
          name: String(item.name || '').trim(),
          phone: cleanWhatsappNumber(String(item.phone || '')),
          address: String(item.address || '').trim(),
          lat: parseValidCoord(item.lat, -90, 90),
          lng: parseValidCoord(item.lng, -180, 180),
          registeredAt: String(item.registeredAt || new Date().toISOString()),
          updatedAt: String(item.updatedAt || new Date().toISOString()),
          syncStatus,
          syncMethod,
          lastSyncedAt:
            typeof item.lastSyncedAt === 'string' ? item.lastSyncedAt : undefined,
          syncNote: typeof item.syncNote === 'string' ? item.syncNote : undefined,
        };
      })
      .filter((u) => Boolean(u.name));
  } catch {
    return [];
  }
}

export function writeUsersDirectory(users: RegisteredUserRecord[]): void {
  try {
    localStorage.setItem(ACCESS_KEYS.usersDirectory, JSON.stringify(users));
  } catch {
    // ignore quota errors
  }
}

export function upsertUserInDirectory(
  profile: UserProfile
): {record: RegisteredUserRecord; list: RegisteredUserRecord[]} {
  const existingList = readUsersDirectory();
  const cleanPhone = cleanWhatsappNumber(profile.phone);
  const now = new Date().toISOString();
  const idx = existingList.findIndex(
    (u) => cleanPhone && u.phone === cleanPhone
  );

  let record: RegisteredUserRecord;
  let nextList: RegisteredUserRecord[];

  if (idx >= 0) {
    const prev = existingList[idx];
    record = {
      ...prev,
      name: profile.name.trim(),
      phone: cleanPhone,
      address: profile.address.trim(),
      lat: profile.lat ?? prev.lat ?? null,
      lng: profile.lng ?? prev.lng ?? null,
      updatedAt: now,
      syncStatus: 'pending',
      syncNote: 'Menunggu sinkronisasi ke database pusat',
    };
    nextList = [...existingList];
    nextList[idx] = record;
  } else {
    record = {
      userId: generateUserId(),
      name: profile.name.trim(),
      phone: cleanPhone,
      address: profile.address.trim(),
      lat: profile.lat ?? null,
      lng: profile.lng ?? null,
      registeredAt: now,
      updatedAt: now,
      syncStatus: 'pending',
      syncNote: 'Menunggu sinkronisasi ke database pusat',
    };
    nextList = [record, ...existingList];
  }

  writeUsersDirectory(nextList);
  return {record, list: nextList};
}

export function updateUserSyncState(
  userId: string,
  patch: Pick<
    RegisteredUserRecord,
    'syncStatus' | 'syncMethod' | 'lastSyncedAt' | 'syncNote'
  >
): RegisteredUserRecord[] {
  const current = readUsersDirectory();
  const next = current.map((u) => (u.userId === userId ? {...u, ...patch} : u));
  writeUsersDirectory(next);
  return next;
}

export function removeUserFromDirectory(userId: string): RegisteredUserRecord[] {
  const next = readUsersDirectory().filter((u) => u.userId !== userId);
  writeUsersDirectory(next);
  return next;
}

export function clearUserProfile(): void {
  try {
    localStorage.removeItem(ACCESS_KEYS.userProfile);
  } catch {
    // ignore
  }
}

export function readInitialRole(): AccessRole {
  if (isAdminSessionUnlocked()) return 'admin';
  try {
    const saved = localStorage.getItem(ACCESS_KEYS.activeRole);
    if (saved === 'user' && readUserProfile()) return 'user';
  } catch {
    // ignore
  }
  return 'buyer';
}

export function persistRolePreference(role: AccessRole): void {
  try {
    if (role === 'admin') {
      // Admin privilege only persists per unlocked session for safety
      return;
    }
    localStorage.setItem(ACCESS_KEYS.activeRole, role);
  } catch {
    // ignore
  }
}

// --- Favorites (Wishlist) ---

export function readFavorites(): string[] {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.favorites);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeFavorites(ids: string[]): void {
  try {
    localStorage.setItem(ACCESS_KEYS.favorites, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore quota errors
  }
}

// --- Admin Product Image Overrides ---

export function isValidProductImageValue(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 450_000;
  }
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function readProductImageOverrides(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ACCESS_KEYS.productImages);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && isValidProductImageValue(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function writeProductImageOverrides(overrides: Record<string, string>): boolean {
  try {
    localStorage.setItem(ACCESS_KEYS.productImages, JSON.stringify(overrides));
    return true;
  } catch {
    return false;
  }
}

/**
 * Resizes and compresses a user-selected image file into a lightweight JPEG data URL
 * so Admin can upload real product photos without bloating localStorage.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxWidth = 480,
  quality = 0.74
): Promise<{ok: boolean; dataUrl?: string; message?: string}> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve({ok: false, message: 'Pilih file gambar (JPG, PNG, atau WebP).'});
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      resolve({ok: false, message: 'Ukuran gambar terlalu besar (maks. 10 MB sebelum dikompres).'});
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => resolve({ok: false, message: 'Gagal membaca file gambar.'});
    reader.onload = () => {
      const result = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve({ok: false, message: 'File gambar tidak dapat diproses.'});
      img.onload = () => {
        const renderAt = (wLimit: number, q: number): string | null => {
          const scale = img.width > wLimit ? wLimit / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          return canvas.toDataURL('image/jpeg', q);
        };

        let dataUrl = renderAt(maxWidth, quality);
        if (!dataUrl) {
          resolve({ok: false, message: 'Browser tidak mendukung pemrosesan gambar.'});
          return;
        }
        // Keep <= 45,000 chars so it safely fits in a single Google Sheets cell (limit 50,000 chars)
        if (dataUrl.length > 45_000) {
          dataUrl = renderAt(400, 0.58) || dataUrl;
        }
        if (dataUrl.length > 45_000) {
          dataUrl = renderAt(320, 0.48) || dataUrl;
        }
        if (dataUrl.length > 48_000) {
          resolve({
            ok: false,
            message:
              'Gambar masih terlalu besar setelah dikompres. Gunakan foto lebih kecil atau tempel URL https://.',
          });
          return;
        }
        resolve({ok: true, dataUrl});
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
