import type {DeliveryDefaults} from '../config/martConfig';

export type DeliveryMode = 'PICKUP' | 'DELIVERY';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface DeliveryCalculation {
  fee: number;
  status: 'pickup' | 'free_min_subtotal' | 'missing_distance' | 'calculated';
  extraKm: number;
  exceedsMaxRadius: boolean;
}

const EARTH_RADIUS_KM = 6371;
const ROAD_FACTOR = 1.2;

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c;
}

/**
 * Estimates road distance in km: Haversine × 1.2, rounded to 1 decimal place.
 */
export function estimateRoadDistanceKm(origin: LatLng, destination: LatLng): number {
  const raw = haversineDistanceKm(origin, destination) * ROAD_FACTOR;
  return Math.max(0.1, Number(raw.toFixed(1)));
}

/**
 * Parses either "lat, lng" coordinates, Android geo: URI, or a Google Maps URL containing coordinates.
 */
export function parseCoordinatesInput(raw: string): LatLng | null {
  const text = (raw || '').trim();
  if (!text) return null;

  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|destination|query|center)=(-?\d{1,2}\.\d+)(?:,|%2C|\s+)(-?\d{1,3}\.\d+)/i,
    /^geo:(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/i,
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/,
    /^\s*(-?\d{1,2}\.\d+)\s+(-?\d{1,3}\.\d+)\s*$/,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return {lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6))};
    }
  }
  return null;
}

export function calculateDeliveryFee(
  mode: DeliveryMode,
  itemsSubtotal: number,
  distanceKm: number,
  rules: DeliveryDefaults
): DeliveryCalculation {
  if (mode === 'PICKUP') {
    return {fee: 0, status: 'pickup', extraKm: 0, exceedsMaxRadius: false};
  }

  if (rules.freeDeliveryMinSubtotal > 0 && itemsSubtotal >= rules.freeDeliveryMinSubtotal) {
    return {
      fee: 0,
      status: 'free_min_subtotal',
      extraKm: 0,
      exceedsMaxRadius: distanceKm > rules.maxDistanceKm,
    };
  }

  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return {fee: 0, status: 'missing_distance', extraKm: 0, exceedsMaxRadius: false};
  }

  const baseKm = Math.max(0, rules.baseKm);
  const baseFee = Math.max(0, rules.baseFee);
  const perKmFee = Math.max(0, rules.perKmFee);
  const roundTo = rules.roundTo > 0 ? rules.roundTo : 500;

  const extraKm = Math.max(0, distanceKm - baseKm);
  const raw = baseFee + extraKm * perKmFee;
  const rounded = raw > 0 ? Math.ceil(raw / roundTo) * roundTo : 0;

  return {
    fee: rounded,
    status: 'calculated',
    extraKm: Number(extraKm.toFixed(1)),
    exceedsMaxRadius: distanceKm > rules.maxDistanceKm,
  };
}

export interface VillageDusunPreset {
  name: string;
  distanceKm: number;
  lat: number;
  lng: number;
  address: string;
}

export const VILLAGE_DUSUN_PRESETS: VillageDusunPreset[] = [
  {
    name: 'Dusun Krajan',
    distanceKm: 0.8,
    lat: -8.3142,
    lng: 114.2321,
    address: 'Dusun Krajan, Desa Gintangan',
  },
  {
    name: 'Dusun Gumuk',
    distanceKm: 1.6,
    lat: -8.3211,
    lng: 114.2289,
    address: 'Dusun Gumuk, Desa Gintangan',
  },
  {
    name: 'Dusun Dasri',
    distanceKm: 2.3,
    lat: -8.3284,
    lng: 114.2381,
    address: 'Dusun Dasri, Desa Gintangan',
  },
  {
    name: 'Dekat Balai Desa',
    distanceKm: 0.5,
    lat: -8.3135,
    lng: 114.2351,
    address: 'Depan Balai Desa Gintangan',
  },
];

export interface GpsResult {
  ok: boolean;
  coords?: LatLng;
  accuracyM?: number;
  message?: string;
  isCached?: boolean;
  permissionDenied?: boolean;
}

export type GpsPermissionState = 'granted' | 'prompt' | 'denied' | 'unknown';

const GPS_CACHE_TTL_MS = 120_000; // 2 minutes for battery & speed efficiency
const GEO_CACHE_MAX_ENTRIES = 25;

let lastGpsResult: {result: GpsResult; timestamp: number} | null = null;
let inFlightGpsPromise: Promise<GpsResult> | null = null;
const reverseGeoCache = new Map<string, {address: string; timestamp: number}>();

function isFreshGpsCache(): boolean {
  return Boolean(
    lastGpsResult &&
      lastGpsResult.result.ok &&
      lastGpsResult.result.coords &&
      Date.now() - lastGpsResult.timestamp < GPS_CACHE_TTL_MS
  );
}

/**
 * Safely checks geolocation permission state without triggering a prompt.
 * Works on Android Chrome, Windows Edge/Chrome, and modern Safari.
 */
export async function queryGpsPermissionState(): Promise<GpsPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'denied';
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'geolocation' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export interface GetCoordsOptions {
  timeoutMs?: number;
  forceFresh?: boolean;
}

/**
 * High-performance, automatic browser GPS getter.
 * - Reuses recent cached fix (2 min) when forceFresh is false for instant, battery-friendly UX.
 * - Deduplicates concurrent GPS requests so hardware isn't spammed.
 * - Tries fast cached/coarse fix (<100ms), fresh high-accuracy GPS, and indoor Wi-Fi/Cell fallback.
 */
export function getCurrentBrowserCoords(
  timeoutMsOrOptions: number | GetCoordsOptions = 7000
): Promise<GpsResult> {
  const options: GetCoordsOptions =
    typeof timeoutMsOrOptions === 'number'
      ? {timeoutMs: timeoutMsOrOptions, forceFresh: false}
      : timeoutMsOrOptions;

  const timeoutMs = options.timeoutMs ?? 7000;
  const forceFresh = options.forceFresh ?? false;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({
      ok: false,
      message: 'Perangkat ini tidak mendukung GPS. Silakan pilih dusun atau isi jarak (km) manual.',
    });
  }

  // Return recent memory cache for instant response when not forcing refresh
  if (!forceFresh && isFreshGpsCache() && lastGpsResult) {
    return Promise.resolve({
      ...lastGpsResult.result,
      isCached: true,
    });
  }

  // Share an existing in-flight request to avoid redundant hardware queries
  if (!forceFresh && inFlightGpsPromise) {
    return inFlightGpsPromise;
  }

  const promise = new Promise<GpsResult>((resolve) => {
    let settled = false;
    let fastTimer: number | null = null;

    const finish = (result: GpsResult) => {
      if (settled) return;
      settled = true;
      if (fastTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fastTimer);
        fastTimer = null;
      }
      if (result.ok && result.coords) {
        lastGpsResult = {result, timestamp: Date.now()};
      }
      resolve(result);
    };

    const normalizePos = (pos: GeolocationPosition, isCached: boolean): GpsResult => ({
      ok: true,
      coords: {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      },
      accuracyM: Math.round(pos.coords.accuracy || 0),
      isCached,
    });

    // 1. If not forcing fresh, race a fast coarse/cached position check (<150ms on mobile)
    if (!forceFresh) {
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            finish(normalizePos(pos, true));
          },
          () => {
            // Silently let fresh high-accuracy fix handle it
          },
          {enableHighAccuracy: false, timeout: 1800, maximumAge: 180_000}
        );
      } catch {
        // Ignore and continue to fresh fix
      }
    }

    // 2. Fresh high-accuracy GPS fix
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          finish(normalizePos(pos, false));
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            finish({
              ok: false,
              permissionDenied: true,
              message:
                'Izin lokasi belum aktif di perangkat Anda. Pilih dusun di tombol cepat atau aktifkan izin lokasi browser.',
            });
            return;
          }

          // 3. Indoor cellular/Wi-Fi positioning fallback (critical for Windows desktop & indoor phones)
          try {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                finish(normalizePos(pos, false));
              },
              () => {
                finish({
                  ok: false,
                  message:
                    'Sinyal GPS belum terbaca. Pastikan lokasi HP aktif atau pilih dusun di tombol cepat di bawah.',
                });
              },
              {enableHighAccuracy: false, timeout: 3500, maximumAge: 600_000}
            );
          } catch {
            finish({
              ok: false,
              message:
                'Sinyal GPS belum terbaca. Silakan pilih dusun Anda di tombol cepat di bawah.',
            });
          }
        },
        {
          enableHighAccuracy: true,
          timeout: timeoutMs,
          maximumAge: forceFresh ? 0 : 30_000,
        }
      );
    } catch {
      finish({
        ok: false,
        message: 'Tidak dapat mengakses layanan lokasi. Silakan pilih dusun di tombol cepat.',
      });
    }

    // Safety hard-cap timeout so UI never hangs indefinitely
    if (typeof window !== 'undefined') {
      fastTimer = window.setTimeout(() => {
        finish({
          ok: false,
          message:
            'Pencarian GPS terlalu lama. Pastikan sinyal stabil atau pilih dusun di tombol cepat di bawah.',
        });
      }, timeoutMs + 4500);
    }
  });

  inFlightGpsPromise = promise.finally(() => {
    if (inFlightGpsPromise === promise) {
      inFlightGpsPromise = null;
    }
  });

  return promise;
}

export function buildGoogleMapsPinUrl(coords: LatLng): string {
  return `https://www.google.com/maps?q=${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`;
}

interface NominatimAddress {
  road?: string;
  hamlet?: string;
  neighbourhood?: string;
  suburb?: string;
  village?: string;
  town?: string;
  city_district?: string;
  municipality?: string;
  county?: string;
  city?: string;
  state?: string;
}

function formatIndonesianAddress(addr: NominatimAddress | undefined, displayName?: string): string {
  if (!addr) return (displayName || '').trim();
  const street = addr.road?.trim();
  const dusun = (addr.hamlet || addr.neighbourhood || addr.suburb)?.trim();
  const desa = (addr.village || addr.town)?.trim();
  const kec = (addr.city_district || addr.municipality)?.trim();
  const kab = (addr.county || addr.city)?.trim();

  const parts: string[] = [];
  if (street) parts.push(street);
  if (dusun && dusun !== desa) parts.push(dusun);
  if (desa) parts.push(`Desa/Kel. ${desa}`);
  if (kec && kec !== kab) parts.push(`Kec. ${kec}`);
  if (kab) parts.push(kab);

  if (parts.length > 0) return parts.join(', ');
  return (displayName || '').trim();
}

export interface ReverseGeocodeResult {
  ok: boolean;
  address: string;
}

export async function reverseGeocodeCoords(
  coords: LatLng,
  timeoutMs = 2800
): Promise<ReverseGeocodeResult> {
  // Round to ~11m grid for efficient caching and fewer external API calls
  const cacheKey = `${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}`;
  const cached = reverseGeoCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 30 * 60_000) {
    return {ok: true, address: cached.address};
  }

  if (typeof fetch === 'undefined') return {ok: false, address: ''};
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', coords.lat.toFixed(6));
    url.searchParams.set('lon', coords.lng.toFixed(6));
    url.searchParams.set('zoom', '18');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'id');

    const res = await fetch(url.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) return {ok: false, address: ''};
    const data = (await res.json()) as {
      address?: NominatimAddress;
      display_name?: string;
    };
    const formatted = formatIndonesianAddress(data.address, data.display_name);
    if (formatted) {
      if (reverseGeoCache.size >= GEO_CACHE_MAX_ENTRIES) {
        const oldestKey = reverseGeoCache.keys().next().value;
        if (oldestKey) reverseGeoCache.delete(oldestKey);
      }
      reverseGeoCache.set(cacheKey, {address: formatted, timestamp: Date.now()});
    }
    return {ok: Boolean(formatted), address: formatted};
  } catch {
    return {ok: false, address: ''};
  } finally {
    window.clearTimeout(timer);
  }
}

export function detectVillageDusunByCoords(
  coords: LatLng,
  coopCoords: LatLng = {lat: -8.3135, lng: 114.2351}
): {
  dusunName: string;
  approxDistanceKm: number;
} | null {
  const distToCoop = haversineDistanceKm(coopCoords, coords);
  if (distToCoop > 20) return null;

  let closest = VILLAGE_DUSUN_PRESETS[0];
  let minD = Number.POSITIVE_INFINITY;
  for (const p of VILLAGE_DUSUN_PRESETS) {
    const d = haversineDistanceKm({lat: p.lat, lng: p.lng}, coords);
    if (d < minD) {
      minD = d;
      closest = p;
    }
  }

  return {
    dusunName: closest.address,
    approxDistanceKm: Math.max(0.3, Number((distToCoop * ROAD_FACTOR).toFixed(1))),
  };
}

export interface AutoAddressResult {
  ok: boolean;
  coords?: LatLng;
  address?: string;
  geocoded?: boolean;
  accuracyM?: number;
  isCached?: boolean;
  permissionDenied?: boolean;
  message: string;
}

export interface DetectAddressOptions {
  forceFresh?: boolean;
  coopCoords?: LatLng;
}

export async function detectAddressFromGps(
  options: DetectAddressOptions = {}
): Promise<AutoAddressResult> {
  const gps = await getCurrentBrowserCoords({
    timeoutMs: 7000,
    forceFresh: options.forceFresh ?? false,
  });

  if (!gps.ok || !gps.coords) {
    return {
      ok: false,
      permissionDenied: gps.permissionDenied,
      message:
        gps.message ||
        'GPS belum terbaca. Pastikan lokasi HP aktif lalu coba lagi, atau pilih dusun di bawah.',
    };
  }

  // Fast reverse-geocode with 2.8s cap + local cache so the UI stays super responsive
  const geo = await reverseGeocodeCoords(gps.coords, 2800).catch(() => ({
    ok: false,
    address: '',
  }));

  if (geo.ok && geo.address) {
    return {
      ok: true,
      coords: gps.coords,
      address: geo.address,
      geocoded: true,
      accuracyM: gps.accuracyM,
      isCached: gps.isCached,
      message: 'Lokasi rumah berhasil ditemukan otomatis via GPS!',
    };
  }

  const localDusun = detectVillageDusunByCoords(gps.coords, options.coopCoords);
  const fallbackAddress = localDusun ? localDusun.dusunName : '';

  return {
    ok: true,
    coords: gps.coords,
    address: fallbackAddress,
    geocoded: false,
    accuracyM: gps.accuracyM,
    isCached: gps.isCached,
    message: fallbackAddress
      ? 'Titik GPS tersimpan! Area terdeteksi otomatis, silakan tambahkan patokan rumah.'
      : 'Titik koordinat GPS berhasil disimpan otomatis! Silakan lengkapi nama dusun & patokan rumah.',
  };
}

/**
 * Checks whether the pasted text is a shortened Google Maps link (which cannot be expanded directly in browser).
 */
export function isShortMapsLink(raw: string): boolean {
  return /(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test((raw || '').trim());
}

/**
 * Resolves a human-readable Indonesian address from edited/pasted coordinates,
 * using cached reverse-geocoding first and village dusun proximity as fallback.
 */
export async function resolveAddressFromCoords(
  coords: LatLng,
  coopCoords?: LatLng
): Promise<{address: string; geocoded: boolean}> {
  const geo = await reverseGeocodeCoords(coords, 2800).catch(() => ({
    ok: false,
    address: '',
  }));
  if (geo.ok && geo.address) {
    return {address: geo.address, geocoded: true};
  }
  const localDusun = detectVillageDusunByCoords(coords, coopCoords);
  return {
    address: localDusun ? localDusun.dusunName : '',
    geocoded: false,
  };
}
