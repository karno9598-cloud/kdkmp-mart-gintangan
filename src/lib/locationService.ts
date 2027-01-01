import type {ShareLocation} from '../config/store';

export interface GeolocationOutcome {
  ok: boolean;
  location?: ShareLocation;
  errorCode?: 'unsupported' | 'permission_denied' | 'unavailable' | 'timeout' | 'unknown';
  message?: string;
}

export function buildMapsShareUrl(lat: number, lng: number): string {
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return `https://www.google.com/maps?q=${latStr},${lngStr}`;
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function querySinglePosition(
  highAccuracy: boolean,
  timeoutMs: number,
  maximumAgeMs: number
): Promise<GeolocationOutcome> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome: GeolocationOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(hardTimer);
      resolve(outcome);
    };

    const hardTimer = window.setTimeout(() => {
      finish({
        ok: false,
        errorCode: 'timeout',
        message: 'Waktu ambil lokasi habis. Pastikan GPS aktif atau coba lagi.',
      });
    }, timeoutMs + 350);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : 0;
          finish({
            ok: true,
            location: {
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
              accuracy_m: accuracy,
              maps_url: buildMapsShareUrl(lat, lng),
              captured_at: new Date().toISOString(),
            },
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            finish({
              ok: false,
              errorCode: 'permission_denied',
              message:
                'Izin lokasi HP belum diizinkan. Aktifkan izin lokasi di browser agar ShareLoc otomatis bekerja.',
            });
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            finish({
              ok: false,
              errorCode: 'unavailable',
              message: 'Sinyal GPS sedang lemah di dalam ruangan. Anda tetap bisa lanjut memesan.',
            });
          } else if (err.code === err.TIMEOUT) {
            finish({
              ok: false,
              errorCode: 'timeout',
              message: 'Waktu tunggu lokasi habis. Anda tetap bisa lanjut memesan lewat WhatsApp.',
            });
          } else {
            finish({
              ok: false,
              errorCode: 'unknown',
              message: 'Gagal mengambil lokasi. Silakan kirim titik lokasi manual di WhatsApp.',
            });
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: timeoutMs,
          maximumAge: maximumAgeMs,
        }
      );
    } catch {
      finish({
        ok: false,
        errorCode: 'unknown',
        message: 'Browser membatasi akses lokasi otomatis.',
      });
    }
  });
}

/**
 * Lightweight browser GPS capture used to attach automatic ShareLoc links
 * when a buyer submits an order. Uses fast high-accuracy GPS first, then falls back
 * to cell/WiFi triangulation so budget Android phones indoors still succeed reliably.
 */
export async function captureCurrentShareLocation(timeoutMs = 5500): Promise<GeolocationOutcome> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return {
      ok: false,
      errorCode: 'unsupported',
      message: 'HP atau browser ini belum mendukung lokasi otomatis.',
    };
  }

  const primaryTimeout = Math.max(1800, Math.round(timeoutMs * 0.6));
  const primary = await querySinglePosition(true, primaryTimeout, 60 * 1000);
  if (primary.ok || primary.errorCode === 'permission_denied') {
    return primary;
  }

  // Fallback to network/cell tower location (crucial indoors inside village homes)
  const fallbackTimeout = Math.max(1600, timeoutMs - primaryTimeout);
  const secondary = await querySinglePosition(false, fallbackTimeout, 3 * 60 * 1000);
  return secondary.ok ? secondary : primary;
}

// Multiplier converting straight-line GPS distance to realistic village road distance (100% free, zero API cost)
const ROAD_DISTANCE_FACTOR = 1.25;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateEstimatedRoadDistanceKm(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = toRadians(toLat - fromLat);
  const dLng = toRadians(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(fromLat)) *
      Math.cos(toRadians(toLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadKm = R * c * ROAD_DISTANCE_FACTOR;
  return Math.max(0.1, Number(roadKm.toFixed(1)));
}

export interface DeliveryFeeConfig {
  storeLat: number | null;
  storeLng: number | null;
  freeDeliveryRadiusKm: number;
  shippingBaseFee: number;
  shippingPerKm: number;
  maxDeliveryRadiusKm: number;
}

export interface DeliveryQuote {
  status: 'pickup' | 'calculated' | 'missing_store_pin' | 'missing_buyer_loc';
  distanceKm: number | null;
  shippingFee: number;
  isFree: boolean;
  outOfRange: boolean;
}

export function computeFeeFromDistance(distanceKm: number, cfg: DeliveryFeeConfig): number {
  if (distanceKm <= cfg.freeDeliveryRadiusKm) return 0;
  const extraKm = Math.max(0, distanceKm - cfg.freeDeliveryRadiusKm);
  const raw = cfg.shippingBaseFee + extraKm * cfg.shippingPerKm;
  // Round neatly up to nearest Rp 500 for easy cash payment in villages
  return Math.ceil(raw / 500) * 500;
}

export function calculateDeliveryQuote(
  method: 'AMBIL_TOKO' | 'ANTAR',
  buyerLoc: ShareLocation | null | undefined,
  cfg: DeliveryFeeConfig
): DeliveryQuote {
  if (method === 'AMBIL_TOKO') {
    return {
      status: 'pickup',
      distanceKm: null,
      shippingFee: 0,
      isFree: true,
      outOfRange: false,
    };
  }

  if (cfg.storeLat === null || cfg.storeLng === null) {
    return {
      status: 'missing_store_pin',
      distanceKm: null,
      shippingFee: 0,
      isFree: false,
      outOfRange: false,
    };
  }

  if (!buyerLoc) {
    return {
      status: 'missing_buyer_loc',
      distanceKm: null,
      shippingFee: 0,
      isFree: false,
      outOfRange: false,
    };
  }

  const distanceKm = calculateEstimatedRoadDistanceKm(
    cfg.storeLat,
    cfg.storeLng,
    buyerLoc.lat,
    buyerLoc.lng
  );
  const shippingFee = computeFeeFromDistance(distanceKm, cfg);
  return {
    status: 'calculated',
    distanceKm,
    shippingFee,
    isFree: shippingFee === 0,
    outOfRange: distanceKm > cfg.maxDeliveryRadiusKm,
  };
}

export function formatDistanceKm(distanceKm: number): string {
  return `${distanceKm.toFixed(1).replace('.', ',')} km`;
}

export interface CartTypeBreakdown {
  subsidiSubtotal: number;
  nonSubsidiSubtotal: number;
  umkmSubtotal: number;
  regularSubtotal: number; // Non-Subsidi + UMKM
  totalSubtotal: number;
  hasSubsidi: boolean;
  hasRegular: boolean;
  isMixed: boolean;
}

export function summarizeCartByType(
  items: Array<{product: {harga: number; jenis_barang?: 'NON_SUBSIDI' | 'SUBSIDI' | 'UMKM'}; qty: number}>
): CartTypeBreakdown {
  let subsidiSubtotal = 0;
  let nonSubsidiSubtotal = 0;
  let umkmSubtotal = 0;
  let hasSubsidi = false;
  let hasRegular = false;

  for (const entry of items) {
    const line = entry.product.harga * entry.qty;
    const jenis = entry.product.jenis_barang || 'NON_SUBSIDI';
    if (jenis === 'SUBSIDI') {
      subsidiSubtotal += line;
      hasSubsidi = true;
    } else if (jenis === 'UMKM') {
      umkmSubtotal += line;
      hasRegular = true;
    } else {
      nonSubsidiSubtotal += line;
      hasRegular = true;
    }
  }

  const regularSubtotal = nonSubsidiSubtotal + umkmSubtotal;
  return {
    subsidiSubtotal,
    nonSubsidiSubtotal,
    umkmSubtotal,
    regularSubtotal,
    totalSubtotal: subsidiSubtotal + regularSubtotal,
    hasSubsidi,
    hasRegular,
    isMixed: hasSubsidi && hasRegular,
  };
}

export interface CartDeliveryPolicyResult {
  breakdown: CartTypeBreakdown;
  canDeliver: boolean;
  shortfallAmount: number;
  ruleCode:
    | 'pickup'
    | 'subsidi_free'
    | 'regular_below_min'
    | 'mixed_below_min'
    | 'regular_distance_fee'
    | 'mixed_distance_fee';
  quote: DeliveryQuote;
  shippingFee: number;
  isFreeShipping: boolean;
  ruleLabel: string;
}

/**
 * Business rule:
 * - Ambil di toko (AMBIL_TOKO): always allowed & free shipping.
 * - Khusus barang SUBSIDI saja: boleh diantar & GRATIS ONGKIR tanpa minimal belanja.
 * - Barang NON_SUBSIDI dan/atau UMKM: boleh diantar jika total NON_SUBSIDI + UMKM >= minDeliveryAmount (default Rp 100.000), ongkir mengikuti jarak tempuh.
 * - Campuran (SUBSIDI + NON_SUBSIDI/UMKM): aturan & ongkir mengikuti barang NON_SUBSIDI dan UMKM.
 */
export function evaluateCartDeliveryPolicy(
  method: 'AMBIL_TOKO' | 'ANTAR',
  items: Array<{product: {harga: number; jenis_barang?: 'NON_SUBSIDI' | 'SUBSIDI' | 'UMKM'}; qty: number}>,
  buyerLoc: ShareLocation | null | undefined,
  cfg: DeliveryFeeConfig & {minDeliveryAmount: number}
): CartDeliveryPolicyResult {
  const breakdown = summarizeCartByType(items);
  const minAmount = Math.max(0, cfg.minDeliveryAmount);

  if (method === 'AMBIL_TOKO') {
    const pickupQuote: DeliveryQuote = {
      status: 'pickup',
      distanceKm: null,
      shippingFee: 0,
      isFree: true,
      outOfRange: false,
    };
    return {
      breakdown,
      canDeliver: true,
      shortfallAmount: 0,
      ruleCode: 'pickup',
      quote: pickupQuote,
      shippingFee: 0,
      isFreeShipping: true,
      ruleLabel: 'Ambil di toko (gratis ongkir)',
    };
  }

  // Case 1: Only Subsidi items -> always deliverable & free shipping!
  if (breakdown.hasSubsidi && !breakdown.hasRegular) {
    const freeQuote: DeliveryQuote = {
      status: 'calculated',
      distanceKm:
        cfg.storeLat !== null && cfg.storeLng !== null && buyerLoc
          ? calculateEstimatedRoadDistanceKm(cfg.storeLat, cfg.storeLng, buyerLoc.lat, buyerLoc.lng)
          : null,
      shippingFee: 0,
      isFree: true,
      outOfRange: false,
    };
    return {
      breakdown,
      canDeliver: true,
      shortfallAmount: 0,
      ruleCode: 'subsidi_free',
      quote: freeQuote,
      shippingFee: 0,
      isFreeShipping: true,
      ruleLabel: 'Khusus barang subsidi (gratis ongkir)',
    };
  }

  // Case 2 & 3: Regular only OR Mixed -> rule follows Non-Subsidi + UMKM subtotal & distance fee
  const shortfall = Math.max(0, minAmount - breakdown.regularSubtotal);
  if (shortfall > 0) {
    return {
      breakdown,
      canDeliver: false,
      shortfallAmount: shortfall,
      ruleCode: breakdown.isMixed ? 'mixed_below_min' : 'regular_below_min',
      quote: {
        status: 'missing_buyer_loc',
        distanceKm: null,
        shippingFee: 0,
        isFree: false,
        outOfRange: false,
      },
      shippingFee: 0,
      isFreeShipping: false,
      ruleLabel: breakdown.isMixed
        ? 'Campuran: ikut minimal Non-Subsidi & UMKM'
        : 'Minimal antar Non-Subsidi & UMKM belum tercapai',
    };
  }

  const distQuote = calculateDeliveryQuote('ANTAR', buyerLoc, cfg);
  return {
    breakdown,
    canDeliver: true,
    shortfallAmount: 0,
    ruleCode: breakdown.isMixed ? 'mixed_distance_fee' : 'regular_distance_fee',
    quote: distQuote,
    shippingFee: distQuote.status === 'calculated' ? distQuote.shippingFee : 0,
    isFreeShipping: distQuote.status === 'calculated' && distQuote.isFree,
    ruleLabel: breakdown.isMixed
      ? 'Campuran: ongkir ikut aturan Non-Subsidi & UMKM'
      : 'Non-Subsidi & UMKM: ongkir sesuai jarak',
  };
}


