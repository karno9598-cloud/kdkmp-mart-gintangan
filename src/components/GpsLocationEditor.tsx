import {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Edit3,
  ExternalLink,
  Home,
  Loader2,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import {
  VILLAGE_DUSUN_PRESETS,
  buildGoogleMapsPinUrl,
  estimateRoadDistanceKm,
  isShortMapsLink,
  parseCoordinatesInput,
  resolveAddressFromCoords,
  type LatLng,
  type VillageDusunPreset,
} from '../lib/delivery';
import {formatDistanceKm} from '../lib/format';

// ~50 meters in degrees near the equator (Gintangan ~ -8.3 deg)
const NUDGE_STEP_DEG = 0.00045;

export interface ApplyLocationPayload {
  coords: LatLng;
  address?: string;
  label?: string;
  distanceKm?: number;
  source: 'manual_edit' | 'paste_link' | 'dusun_preset' | 'home_saved' | 'nudge';
  message: string;
}

interface GpsLocationEditorProps {
  open: boolean;
  coords: LatLng | null;
  coopCoords?: LatLng;
  homeCoords?: LatLng | null;
  homeAddress?: string;
  themeColor: string;
  showDusunPresets?: boolean;
  onClose: () => void;
  onApply: (payload: ApplyLocationPayload) => void;
  onClear?: () => void;
}

export function GpsLocationEditor({
  open,
  coords,
  coopCoords,
  homeCoords,
  homeAddress,
  themeColor,
  showDusunPresets = true,
  onClose,
  onApply,
  onClear,
}: GpsLocationEditorProps) {
  const [linkInput, setLinkInput] = useState('');
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoFillAddress, setAutoFillAddress] = useState(true);

  useEffect(() => {
    if (!open) return;
    setLatInput(coords ? coords.lat.toFixed(6) : '');
    setLngInput(coords ? coords.lng.toFixed(6) : '');
    setLinkInput('');
    setError(null);
  }, [open, coords?.lat, coords?.lng]);

  if (!open) return null;

  const previewLat = Number(latInput.replace(',', '.').trim());
  const previewLng = Number(lngInput.replace(',', '.').trim());
  const hasValidPreview =
    latInput.trim() !== '' &&
    lngInput.trim() !== '' &&
    Number.isFinite(previewLat) &&
    Number.isFinite(previewLng) &&
    previewLat >= -90 &&
    previewLat <= 90 &&
    previewLng >= -180 &&
    previewLng <= 180;

  const previewCoords: LatLng | null = hasValidPreview
    ? {lat: Number(previewLat.toFixed(6)), lng: Number(previewLng.toFixed(6))}
    : null;

  const previewDistanceKm =
    previewCoords && coopCoords ? estimateRoadDistanceKm(coopCoords, previewCoords) : null;

  const homeDiffersFromCurrent =
    Boolean(homeCoords) &&
    (!coords ||
      Math.abs(coords.lat - homeCoords!.lat) > 0.0001 ||
      Math.abs(coords.lng - homeCoords!.lng) > 0.0001);

  const commitCoords = async (
    nextCoords: LatLng,
    source: ApplyLocationPayload['source'],
    customAddress?: string,
    customLabel?: string
  ) => {
    setError(null);
    const distanceKm = coopCoords ? estimateRoadDistanceKm(coopCoords, nextCoords) : undefined;
    let resolvedAddress = customAddress;
    let label = customLabel;

    if (!resolvedAddress && autoFillAddress && source !== 'nudge') {
      setBusy(true);
      const geo = await resolveAddressFromCoords(nextCoords, coopCoords);
      setBusy(false);
      if (geo.address) {
        resolvedAddress = geo.address;
        if (!label) label = geo.address;
      }
    }

    const distNote =
      typeof distanceKm === 'number' ? ` Perkiraan jarak: ${formatDistanceKm(distanceKm)}.` : '';

    const sourceMsg =
      source === 'home_saved'
        ? `Titik rumah tersimpan berhasil dipakai kembali!${distNote}`
        : source === 'dusun_preset'
          ? `Lokasi diubah ke ${customLabel || 'dusun terpilih'}.${distNote} Silakan tambahkan RT/RW & patokan.`
          : source === 'nudge'
            ? `Titik GPS digeser halus.${distNote}`
            : `Titik GPS berhasil diubah!${distNote}${resolvedAddress ? ' Alamat diperbarui otomatis.' : ''}`;

    setLatInput(nextCoords.lat.toFixed(6));
    setLngInput(nextCoords.lng.toFixed(6));

    onApply({
      coords: nextCoords,
      address: resolvedAddress,
      label,
      distanceKm,
      source,
      message: sourceMsg,
    });
  };

  const handleApplyLink = async () => {
    const raw = linkInput.trim();
    if (!raw) {
      setError('Tempel tautan Google Maps atau angka koordinat terlebih dahulu.');
      return;
    }
    if (isShortMapsLink(raw)) {
      setError(
        'Link pendek (maps.app.goo.gl) belum bisa dibaca langsung. Buka dulu di Google Maps, lalu tahan titik rumah & salin angkanya (mis. -8.3142, 114.2321).'
      );
      return;
    }
    const parsed = parseCoordinatesInput(raw);
    if (!parsed) {
      setError(
        'Format lokasi belum dikenali. Gunakan tautan Google Maps lengkap atau angka seperti -8.3142, 114.2321.'
      );
      return;
    }
    setLinkInput('');
    await commitCoords(parsed, 'paste_link');
    onClose();
  };

  const handleApplyManual = async () => {
    if (!previewCoords) {
      setError(
        'Masukkan angka Latitude (-90 s.d. 90) dan Longitude (-180 s.d. 180) yang benar, mis. -8.314210 dan 114.232140.'
      );
      return;
    }
    await commitCoords(previewCoords, 'manual_edit');
    onClose();
  };

  const handleNudge = async (dLat: number, dLng: number) => {
    const base = previewCoords || coords || coopCoords;
    if (!base) {
      setError('Tentukan titik awal dulu (GPS, tautan peta, atau pilih dusun).');
      return;
    }
    const next: LatLng = {
      lat: Number(Math.max(-90, Math.min(90, base.lat + dLat)).toFixed(6)),
      lng: Number(Math.max(-180, Math.min(180, base.lng + dLng)).toFixed(6)),
    };
    await commitCoords(next, 'nudge');
  };

  const handlePickPreset = async (preset: VillageDusunPreset) => {
    await commitCoords({lat: preset.lat, lng: preset.lng}, 'dusun_preset', preset.address, preset.name);
    onClose();
  };

  const handleUseHome = async () => {
    if (!homeCoords) return;
    await commitCoords(homeCoords, 'home_saved', homeAddress || undefined, 'Titik Rumah Tersimpan');
    onClose();
  };

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
            style={{backgroundColor: themeColor}}
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-[#132232]">Ubah / Edit Titik GPS</h4>
            <p className="text-[11px] leading-relaxed text-[#556171]">
              Sedang tidak di rumah? Pilih titik lokasi pengantaran tujuan agar kurir tetap tepat alamat.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup editor GPS"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#556171] hover:bg-white hover:text-[#132232]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Restore saved home pin if different */}
      {homeDiffersFromCurrent && homeCoords && (
        <button
          type="button"
          onClick={() => void handleUseHome()}
          disabled={busy}
          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#1B5E20]/30 bg-white px-3 py-2 text-xs font-bold text-[#1B5E20] shadow-xs transition hover:bg-emerald-50 active:scale-[0.98] disabled:opacity-60"
        >
          <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Pakai Titik Rumah Tersimpan</span>
        </button>
      )}

      {/* Option 1: Paste Google Maps / WhatsApp link */}
      <div className="space-y-1.5 rounded-xl border border-[#E2E5EB] bg-white p-2.5">
        <label htmlFor="edit-gps-link" className="block text-[11px] font-bold text-[#132232]">
          1. Tempel Link Google Maps / Koordinat
        </label>
        <div className="flex gap-1.5">
          <input
            id="edit-gps-link"
            type="text"
            value={linkInput}
            onChange={(e) => {
              setLinkInput(e.target.value);
              setError(null);
            }}
            placeholder="Mis. -8.3142, 114.2321 atau link Maps"
            className="min-w-0 flex-1 rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] px-2.5 py-2 text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleApplyLink()}
            disabled={busy}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
            style={{backgroundColor: themeColor}}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            Pakai
          </button>
        </div>
        <p className="text-[10px] leading-snug text-[#647080]">
          Tip: Di Google Maps HP, tekan &amp; tahan lokasi rumah/tujuan sampai muncul pin merah, lalu ketuk angka koordinatnya untuk menyalin.
        </p>
      </div>

      {/* Option 2: Direct Lat/Lng inputs + Fine Nudge */}
      <div className="space-y-2 rounded-xl border border-[#E2E5EB] bg-white p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#132232]">2. Edit Angka Koordinat Manual</span>
          {previewCoords && (
            <a
              href={buildGoogleMapsPinUrl(previewCoords)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2"
              style={{color: themeColor}}
            >
              Cek di Maps
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="edit-gps-lat" className="mb-0.5 block text-[10px] font-semibold text-[#556171]">
              Lintang (Latitude)
            </label>
            <input
              id="edit-gps-lat"
              type="text"
              inputMode="decimal"
              value={latInput}
              onChange={(e) => {
                setLatInput(e.target.value);
                setError(null);
              }}
              placeholder="-8.314210"
              className="w-full rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] px-2.5 py-1.5 font-mono text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="edit-gps-lng" className="mb-0.5 block text-[10px] font-semibold text-[#556171]">
              Bujur (Longitude)
            </label>
            <input
              id="edit-gps-lng"
              type="text"
              inputMode="decimal"
              value={lngInput}
              onChange={(e) => {
                setLngInput(e.target.value);
                setError(null);
              }}
              placeholder="114.232140"
              className="w-full rounded-lg border border-[#D7DCE5] bg-[#F8F9FB] px-2.5 py-1.5 font-mono text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Fine nudge controls (~50m per tap) */}
        {(previewCoords || coords || coopCoords) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F9FB] px-2.5 py-1.5">
            <span className="text-[10px] font-medium text-[#556171]">
              Geser titik halus (±50 m):
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleNudge(NUDGE_STEP_DEG, 0)}
                title="Geser ke Utara (±50 m)"
                aria-label="Geser titik ke Utara"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7DCE5] bg-white text-[#132232] hover:bg-slate-100 active:scale-95"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleNudge(-NUDGE_STEP_DEG, 0)}
                title="Geser ke Selatan (±50 m)"
                aria-label="Geser titik ke Selatan"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7DCE5] bg-white text-[#132232] hover:bg-slate-100 active:scale-95"
              >
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleNudge(0, -NUDGE_STEP_DEG)}
                title="Geser ke Barat (±50 m)"
                aria-label="Geser titik ke Barat"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7DCE5] bg-white text-[#132232] hover:bg-slate-100 active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleNudge(0, NUDGE_STEP_DEG)}
                title="Geser ke Timur (±50 m)"
                aria-label="Geser titik ke Timur"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D7DCE5] bg-white text-[#132232] hover:bg-slate-100 active:scale-95"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#405062]">
          <input
            type="checkbox"
            checked={autoFillAddress}
            onChange={(e) => setAutoFillAddress(e.target.checked)}
            className="h-4 w-4 rounded border-[#CBD2DC] accent-[#1B5E20]"
          />
          <span>Perbarui nama jalan/dusun otomatis dari titik baru</span>
        </label>

        {previewDistanceKm !== null && (
          <p className="text-[11px] text-emerald-800">
            Perkiraan jarak dari toko: <strong>{formatDistanceKm(previewDistanceKm)}</strong>
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleApplyManual()}
          disabled={busy || !hasValidPreview}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 active:scale-[0.98] disabled:opacity-50"
          style={{backgroundColor: themeColor}}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Simpan Perubahan Titik GPS
        </button>
      </div>

      {/* Option 3: Quick village dusun chips */}
      {showDusunPresets && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-[#405062]">3. Atau pilih area dusun:</p>
          <div className="grid grid-cols-2 gap-1.5">
            {VILLAGE_DUSUN_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => void handlePickPreset(preset)}
                className="flex min-h-[38px] items-center justify-between gap-1 rounded-xl border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#2D3B4D] transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <span className="truncate">{preset.name}</span>
                <span className="shrink-0 text-[10px] font-normal text-[#647080]">
                  ±{formatDistanceKm(preset.distanceKm)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[11px] leading-relaxed text-red-800">
          {error}
        </p>
      )}

      {coords && onClear && (
        <div className="flex items-center justify-between border-t border-emerald-200/70 pt-2">
          <span className="font-mono text-[10px] text-[#556171]">
            Aktif: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
          </span>
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Hapus Titik GPS
          </button>
        </div>
      )}
    </div>
  );
}
