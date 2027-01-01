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
 * Parses either "lat, lng" coordinates or a Google Maps URL containing coordinates.
 */
export function parseCoordinatesInput(raw: string): LatLng | null {
  const text = (raw || '').trim();
  if (!text) return null;

  const patterns = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|destination)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/,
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

export interface GpsResult {
  ok: boolean;
  coords?: LatLng;
  accuracyM?: number;
  message?: string;
}

export function getCurrentBrowserCoords(timeoutMs = 8000): Promise<GpsResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        message: 'Perangkat ini tidak mendukung GPS. Silakan isi jarak (km) secara manual.',
      });
      return;
    }

    let settled = false;
    const finish = (result: GpsResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        finish({
          ok: true,
          coords: {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          },
          accuracyM: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          finish({
            ok: false,
            message: 'Izin lokasi ditolak. Silakan isi jarak (km) secara manual.',
          });
          return;
        }
        // Try coarse cell/WiFi fallback for indoor phones
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            finish({
              ok: true,
              coords: {
                lat: Number(pos.coords.latitude.toFixed(6)),
                lng: Number(pos.coords.longitude.toFixed(6)),
              },
              accuracyM: Math.round(pos.coords.accuracy || 0),
            });
          },
          () => {
            finish({
              ok: false,
              message: 'Sinyal GPS belum terbaca. Silakan ketik perkiraan jarak (km) manual.',
            });
          },
          {enableHighAccuracy: false, timeout: 5000, maximumAge: 60_000}
        );
      },
      {enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000}
    );
  });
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
  timeoutMs = 8000
): Promise<ReverseGeocodeResult> {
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
    return {ok: Boolean(formatted), address: formatted};
  } catch {
    return {ok: false, address: ''};
  } finally {
    window.clearTimeout(timer);
  }
}

export interface AutoAddressResult {
  ok: boolean;
  coords?: LatLng;
  address?: string;
  geocoded?: boolean;
  accuracyM?: number;
  message: string;
}

export async function detectAddressFromGps(): Promise<AutoAddressResult> {
  const gps = await getCurrentBrowserCoords();
  if (!gps.ok || !gps.coords) {
    return {
      ok: false,
      message:
        gps.message ||
        'GPS belum terbaca. Pastikan lokasi HP aktif lalu coba lagi, atau ketik alamat manual.',
    };
  }

  const geo = await reverseGeocodeCoords(gps.coords);
  if (geo.ok && geo.address) {
    return {
      ok: true,
      coords: gps.coords,
      address: geo.address,
      geocoded: true,
      accuracyM: gps.accuracyM,
      message: `Alamat ditemukan otomatis! Silakan tambahkan patokan rumah (mis. dekat masjid/pagar hijau).`,
    };
  }

  return {
    ok: true,
    coords: gps.coords,
    address: '',
    geocoded: false,
    accuracyM: gps.accuracyM,
    message:
      'Titik lokasi rumah sudah tersimpan! Nama jalan belum terbaca (sinyal lambat), silakan lengkapi nama Dusun & patokan rumah.',
  };
}

