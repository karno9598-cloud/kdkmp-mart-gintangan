import {
  REQUEST_TIMEOUT_MS,
  isSafeHttpUrl,
  type MartSettings,
} from '../config/martConfig';
import type {RegisteredUserRecord} from './accessStore';
import {buildGoogleMapsPinUrl} from './delivery';

export interface UserSyncResult {
  ok: boolean;
  method?: 'bridge' | 'gas';
  message: string;
  syncedAt?: string;
}

function buildPayload(settings: MartSettings, user: RegisteredUserRecord) {
  const hasPin = user.lat !== null && user.lng !== null;
  return {
    tenantId: settings.tenantId,
    userId: user.userId,
    name: user.name,
    phone: user.phone,
    address: user.address,
    ...(hasPin
      ? {
          lat: user.lat,
          lng: user.lng,
          mapsUrl: buildGoogleMapsPinUrl({lat: user.lat!, lng: user.lng!}),
        }
      : {}),
    registeredAt: user.registeredAt,
    updatedAt: user.updatedAt,
  };
}

async function postJsonSafe(
  url: string,
  body: string,
  contentType: string
): Promise<{ok: boolean; parsed?: Record<string, unknown>; status?: number}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {'Content-Type': contentType, Accept: 'application/json'},
      body,
    });
    const text = (await res.text()).trim();
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || ct.includes('text/html') || text.startsWith('<') || !text) {
      return {ok: false, status: res.status};
    }
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.ok === true) {
      return {ok: true, parsed, status: res.status};
    }
    return {ok: false, parsed, status: res.status};
  } catch {
    return {ok: false};
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Syncs a registered user record to the central KDKMP Desa Gintangan database
 * without modifying core transaction tables or requiring secret tokens in the browser.
 * Tries:
 * 1) Bridge public endpoint: POST /api/public/user
 * 2) GAS Gatekeeper optional action: POST ?exec { action: "registerUser", ... }
 */
export async function syncUserToCentralDb(
  settings: MartSettings,
  user: RegisteredUserRecord
): Promise<UserSyncResult> {
  const payload = buildPayload(settings, user);

  // 1. Try Bridge Server public user endpoint (if enabled)
  if (isSafeHttpUrl(settings.bridgeBaseUrl)) {
    const res = await postJsonSafe(
      `${settings.bridgeBaseUrl}/api/public/user`,
      JSON.stringify(payload),
      'application/json'
    );
    if (res.ok) {
      return {
        ok: true,
        method: 'bridge',
        syncedAt: new Date().toISOString(),
        message: 'Tersinkron ke Server Bridge pusat.',
      };
    }
  }

  // 2. Try Google Sheets Gatekeeper (Code.gs optional registerUser action -> tab Data_User)
  if (isSafeHttpUrl(settings.gasFallbackUrl)) {
    const res = await postJsonSafe(
      settings.gasFallbackUrl,
      JSON.stringify({action: 'registerUser', ...payload}),
      // text/plain avoids CORS preflight issues on Apps Script Web Apps
      'text/plain;charset=utf-8'
    );
    if (res.ok) {
      return {
        ok: true,
        method: 'gas',
        syncedAt: new Date().toISOString(),
        message: 'Tersinkron ke tab Data_User di Spreadsheet pusat.',
      };
    }
  }

  return {
    ok: false,
    message:
      'Tersimpan aman di aplikasi. Aktifkan aksi registerUser di Code.gs atau /api/public/user di Server Bridge untuk sinkronisasi otomatis.',
  };
}

/**
 * Formula-injection-safe CSV cell escaping for Excel & Google Sheets.
 */
function escapeCsvCell(raw: string): string {
  const value = String(raw ?? '');
  const trimmedLeading = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = trimmedLeading.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildUsersCsv(users: RegisteredUserRecord[]): string {
  const headers = [
    'ID_User',
    'Nama',
    'No_WA',
    'Alamat',
    'Latitude',
    'Longitude',
    'Link_Maps',
    'Tanggal_Daftar',
    'Terakhir_Diubah',
    'Status_Sinkron',
  ];
  const rows = users.map((u) => {
    const mapsUrl =
      u.lat !== null && u.lng !== null
        ? buildGoogleMapsPinUrl({lat: u.lat, lng: u.lng})
        : '';
    return [
      escapeCsvCell(u.userId),
      escapeCsvCell(u.name),
      escapeCsvCell(u.phone),
      escapeCsvCell(u.address),
      escapeCsvCell(u.lat !== null ? String(u.lat) : ''),
      escapeCsvCell(u.lng !== null ? String(u.lng) : ''),
      escapeCsvCell(mapsUrl),
      escapeCsvCell(u.registeredAt),
      escapeCsvCell(u.updatedAt),
      escapeCsvCell(u.syncStatus),
    ].join(',');
  });
  // Add UTF-8 BOM so Indonesian characters open neatly in Excel
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}

export const GAS_REGISTER_USER_SNIPPET = `// Tambahkan ke doPost(e) pada Code.gs v10.1 (membuat tab Data_User otomatis, tanpa mengubah tab lama)
if (body.action === 'registerUser') {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Data_User') || ss.insertSheet('Data_User');
  if (sh.getLastRow() === 0) {
    sh.appendRow(['user_id','tenant_id','nama','no_wa','alamat','lat','lng','maps_url','registered_at','updated_at']);
  }
  var data = sh.getDataRange().getValues();
  var rowIdx = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(body.userId) || (body.phone && String(data[i][3]) === String(body.phone))) {
      rowIdx = i + 1; break;
    }
  }
  var row = [
    body.userId || '', body.tenantId || '', body.name || '', body.phone || '',
    body.address || '', body.lat || '', body.lng || '', body.mapsUrl || '',
    body.registeredAt || new Date().toISOString(), body.updatedAt || new Date().toISOString()
  ];
  if (rowIdx > 0) sh.getRange(rowIdx, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
  return ContentService.createTextOutput(JSON.stringify({ ok: true, userId: body.userId }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
