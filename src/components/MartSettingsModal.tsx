import {useEffect, useState} from 'react';
import {Check, Crosshair, Link2, Loader2, RotateCcw, Save, Settings, X} from 'lucide-react';
import {
  buildAutoConnectShareUrl,
  cleanWhatsappNumber,
  isSafeHttpUrl,
  type MartSettings,
} from '../config/martConfig';
import {useScrollLock} from '../hooks/useScrollLock';
import {getCurrentBrowserCoords} from '../lib/delivery';
import {copyTextSafely} from '../lib/format';
import {GAS_SETTINGS_IMAGES_SNIPPET} from '../lib/bridgeApi';

interface MartSettingsModalProps {
  open: boolean;
  isAdmin: boolean;
  settings: MartSettings;
  themeColor: string;
  onClose: () => void;
  onSave: (next: MartSettings) => void;
  onReset: () => void;
}

export function MartSettingsModal({
  open,
  isAdmin,
  settings,
  themeColor,
  onClose,
  onSave,
  onReset,
}: MartSettingsModalProps) {
  useScrollLock(open);

  const [adminWaNumber, setAdminWaNumber] = useState(settings.adminWaNumber);
  const [coopLat, setCoopLat] = useState(settings.delivery.coopLat?.toString() ?? '');
  const [coopLng, setCoopLng] = useState(settings.delivery.coopLng?.toString() ?? '');
  const [baseKm, setBaseKm] = useState(settings.delivery.baseKm.toString());
  const [baseFee, setBaseFee] = useState(settings.delivery.baseFee.toString());
  const [perKmFee, setPerKmFee] = useState(settings.delivery.perKmFee.toString());
  const [roundTo, setRoundTo] = useState(settings.delivery.roundTo.toString());
  const [maxDistanceKm, setMaxDistanceKm] = useState(settings.delivery.maxDistanceKm.toString());
  const [freeDeliveryMinSubtotal, setFreeDeliveryMinSubtotal] = useState(
    settings.delivery.freeDeliveryMinSubtotal.toString()
  );
  const [bridgeBaseUrl, setBridgeBaseUrl] = useState(settings.bridgeBaseUrl);
  const [gasFallbackUrl, setGasFallbackUrl] = useState(settings.gasFallbackUrl);
  const [tenantId, setTenantId] = useState(settings.tenantId);
  const [paymentInfoText, setPaymentInfoText] = useState(settings.paymentInfo.join('\n'));
  const [gpsLoading, setGpsLoading] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAdminWaNumber(settings.adminWaNumber);
    setCoopLat(settings.delivery.coopLat?.toString() ?? '');
    setCoopLng(settings.delivery.coopLng?.toString() ?? '');
    setBaseKm(settings.delivery.baseKm.toString());
    setBaseFee(settings.delivery.baseFee.toString());
    setPerKmFee(settings.delivery.perKmFee.toString());
    setRoundTo(settings.delivery.roundTo.toString());
    setMaxDistanceKm(settings.delivery.maxDistanceKm.toString());
    setFreeDeliveryMinSubtotal(settings.delivery.freeDeliveryMinSubtotal.toString());
    setBridgeBaseUrl(settings.bridgeBaseUrl);
    setGasFallbackUrl(settings.gasFallbackUrl);
    setTenantId(settings.tenantId);
    setPaymentInfoText(settings.paymentInfo.join('\n'));
    setFeedback(null);
  }, [open, settings]);

  if (!open || !isAdmin) return null;

  const handleCaptureGps = async () => {
    setGpsLoading(true);
    setFeedback(null);
    const res = await getCurrentBrowserCoords({forceFresh: true});
    setGpsLoading(false);
    if (!res.ok || !res.coords) {
      setFeedback(res.message || 'Gagal membaca lokasi GPS.');
      return;
    }
    setCoopLat(String(res.coords.lat));
    setCoopLng(String(res.coords.lng));
    setFeedback(`Koordinat koperasi terisi (akurasi ±${res.accuracyM || 0} m).`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanedBridge = bridgeBaseUrl.trim();
    const cleanedGas = gasFallbackUrl.trim();
    if (!isSafeHttpUrl(cleanedBridge)) {
      setFeedback('Alamat Server Bridge harus menggunakan URL https:// yang valid.');
      return;
    }
    if (cleanedGas && !isSafeHttpUrl(cleanedGas)) {
      setFeedback('URL GAS cadangan harus berupa URL https:// yang valid (atau kosongkan).');
      return;
    }

    const parsedLat = coopLat.trim() === '' ? null : Number(coopLat.replace(',', '.'));
    const parsedLng = coopLng.trim() === '' ? null : Number(coopLng.replace(',', '.'));

    const nextSettings: MartSettings = {
      bridgeBaseUrl: cleanedBridge,
      gasFallbackUrl: cleanedGas,
      tenantId: tenantId.trim(),
      adminWaNumber: cleanWhatsappNumber(adminWaNumber),
      delivery: {
        coopLat: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
        coopLng: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
        baseKm: Number(baseKm.replace(',', '.')) || 0,
        baseFee: Math.max(0, Number(baseFee) || 0),
        perKmFee: Math.max(0, Number(perKmFee) || 0),
        roundTo: Math.max(1, Number(roundTo) || 500),
        maxDistanceKm: Math.max(1, Number(maxDistanceKm.replace(',', '.')) || 25),
        freeDeliveryMinSubtotal: Math.max(0, Number(freeDeliveryMinSubtotal) || 0),
      },
      paymentInfo: paymentInfoText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };

    onSave(nextSettings);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Ongkir dan WhatsApp"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{backgroundColor: themeColor}}
            >
              <Settings className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Pengaturan Ongkir & WA</h2>
              <p className="text-xs text-[#556171]">
                Disimpan lokal & disinkronkan live ke semua pengguna via server/Spreadsheet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="rounded-xl p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
            {/* WA Number */}
            <div>
              <label htmlFor="cfg-wa" className="mb-1 block text-xs font-bold text-[#2D3B4D]">
                Nomor WhatsApp Admin (format 628...)
              </label>
              <input
                id="cfg-wa"
                type="tel"
                value={adminWaNumber}
                onChange={(e) => setAdminWaNumber(e.target.value)}
                placeholder="Contoh: 6281234567890"
                className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#647080]">
                Spasi, strip, atau awalan 0/+62 akan dirapikan otomatis menjadi 628...
              </p>
            </div>

            {/* Delivery tariff */}
            <div className="rounded-xl border border-[#E2E5EB] bg-[#F8F9FB] p-3.5">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#647080]">
                Tarif Uang Transport Delivery Order
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-base-km" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Jarak awal (km)
                  </label>
                  <input
                    id="cfg-base-km"
                    type="number"
                    step="0.1"
                    min="0"
                    value={baseKm}
                    onChange={(e) => setBaseKm(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-base-fee" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Tarif dasar (Rp)
                  </label>
                  <input
                    id="cfg-base-fee"
                    type="number"
                    min="0"
                    step="500"
                    value={baseFee}
                    onChange={(e) => setBaseFee(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-per-km" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Tarif per km lanjut (Rp)
                  </label>
                  <input
                    id="cfg-per-km"
                    type="number"
                    min="0"
                    step="500"
                    value={perKmFee}
                    onChange={(e) => setPerKmFee(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-round" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Pembulatan atas (Rp)
                  </label>
                  <select
                    id="cfg-round"
                    value={roundTo}
                    onChange={(e) => setRoundTo(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="500">Rp500</option>
                    <option value="1000">Rp1.000</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cfg-max-km" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Batas jarak antar (km)
                  </label>
                  <input
                    id="cfg-max-km"
                    type="number"
                    step="0.5"
                    min="1"
                    value={maxDistanceKm}
                    onChange={(e) => setMaxDistanceKm(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-free-min" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Min. gratis ongkir (Rp, 0=off)
                  </label>
                  <input
                    id="cfg-free-min"
                    type="number"
                    min="0"
                    step="5000"
                    value={freeDeliveryMinSubtotal}
                    onChange={(e) => setFreeDeliveryMinSubtotal(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Coop Coordinates */}
            <div className="rounded-xl border border-[#E2E5EB] bg-[#F8F9FB] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#647080]">
                  Titik Koordinat Koperasi (Opsional)
                </p>
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={gpsLoading}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#132232] ring-1 ring-[#D7DCE5] hover:bg-slate-50 disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Crosshair className="h-3 w-3" style={{color: themeColor}} aria-hidden="true" />
                  )}
                  Ambil GPS Saat Ini
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-lat" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Latitude
                  </label>
                  <input
                    id="cfg-lat"
                    type="text"
                    value={coopLat}
                    onChange={(e) => setCoopLat(e.target.value)}
                    placeholder="-8.312345"
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-lng" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Longitude
                  </label>
                  <input
                    id="cfg-lng"
                    type="text"
                    value={coopLng}
                    onChange={(e) => setCoopLng(e.target.value)}
                    placeholder="114.234567"
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Payment info */}
            <div>
              <label htmlFor="cfg-pay" className="mb-1 block text-xs font-bold text-[#2D3B4D]">
                Info Rekening / QRIS Teks (Opsional, 1 baris per info)
              </label>
              <textarea
                id="cfg-pay"
                rows={2}
                value={paymentInfoText}
                onChange={(e) => setPaymentInfoText(e.target.value)}
                placeholder="Info rekening akan dikirim admin via WA setelah deal."
                className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-xs text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Endpoint settings (collapsible feel, no secrets!) */}
            <details className="rounded-xl border border-[#E2E5EB] bg-[#F8F9FB] p-3">
              <summary className="cursor-pointer text-xs font-bold text-[#405062]">
                Koneksi Server Publik (Lanjutan — tanpa token rahasia)
              </summary>
              <div className="mt-3 space-y-2.5">
                <div>
                  <label htmlFor="cfg-tenant" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    Tenant ID
                  </label>
                  <input
                    id="cfg-tenant"
                    type="text"
                    value={tenantId}
                    onChange={(e) => setTenantId(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-bridge" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    URL Server Bridge Publik
                  </label>
                  <input
                    id="cfg-bridge"
                    type="url"
                    value={bridgeBaseUrl}
                    onChange={(e) => setBridgeBaseUrl(e.target.value)}
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-gas" className="mb-1 block text-[11px] font-semibold text-[#405062]">
                    URL GAS Cadangan Katalog (opsional)
                  </label>
                  <input
                    id="cfg-gas"
                    type="url"
                    value={gasFallbackUrl}
                    onChange={(e) => setGasFallbackUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            </details>

            {/* Shareable auto-connect link for villagers (no PIN/tokens/secrets) */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
              <p className="font-bold">Bagikan ke HP Warga (Sekali Klik)</p>
              <p className="mt-0.5 leading-relaxed text-emerald-900">
                Karena pengaturan ini tersimpan lokal, salin tautan di bawah lalu kirim ke grup WhatsApp agar nomor WA & titik koperasi otomatis aktif di HP pembeli.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const cleanedBridge = bridgeBaseUrl.trim();
                  const cleanedGas = gasFallbackUrl.trim();
                  const parsedLat = coopLat.trim() === '' ? null : Number(coopLat.replace(',', '.'));
                  const parsedLng = coopLng.trim() === '' ? null : Number(coopLng.replace(',', '.'));
                  const previewSettings: MartSettings = {
                    ...settings,
                    bridgeBaseUrl: isSafeHttpUrl(cleanedBridge) ? cleanedBridge : settings.bridgeBaseUrl,
                    gasFallbackUrl: isSafeHttpUrl(cleanedGas) ? cleanedGas : '',
                    tenantId: tenantId.trim() || settings.tenantId,
                    adminWaNumber: cleanWhatsappNumber(adminWaNumber),
                    delivery: {
                      ...settings.delivery,
                      coopLat: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
                      coopLng: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
                    },
                  };
                  const ok = await copyTextSafely(buildAutoConnectShareUrl(previewSettings));
                  if (ok) {
                    setCopiedShareLink(true);
                    setFeedback('Tautan pengaturan warga berhasil disalin! Tanpa PIN atau token rahasia.');
                    window.setTimeout(() => setCopiedShareLink(false), 2400);
                  }
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#132232] ring-1 ring-emerald-300 transition hover:bg-emerald-100/70"
              >
                {copiedShareLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" style={{color: themeColor}} aria-hidden="true" />
                )}
                {copiedShareLink ? 'Tautan Tersalin!' : 'Salin Tautan Pengaturan untuk Warga'}
              </button>
            </div>

            {/* Code.gs snippet for live server sync */}
            <details className="rounded-xl border border-[#E2E5EB] bg-slate-50 p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-[#132232]">
                Potongan Code.gs untuk Sinkronisasi Live (Opsional)
              </summary>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#556171]">
                Tempel fungsi <code className="font-mono">kdkmpMartDoGet_</code> &amp; <code className="font-mono">kdkmpMartDoPost_</code> di <strong>luar</strong> <code className="font-mono">doGet</code>/<code className="font-mono">doPost</code>, lalu panggil 1 baris di bagian paling atas masing-masing fungsi. Tekan <strong>Simpan (Ctrl+S)</strong> sampai tidak ada error merah, kemudian <strong>Deploy → Kelola deployment → Edit → Versi baru → Deploy</strong>. Jangan tekan <em>Run</em> pada <code className="font-mono">doGet</code> sebelum file tersimpan.
              </p>
              <div className="relative mt-2">
                <pre className="max-h-40 overflow-x-auto rounded-lg bg-[#132232] p-2.5 font-mono text-[10px] text-emerald-300">
                  {GAS_SETTINGS_IMAGES_SNIPPET}
                </pre>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafely(GAS_SETTINGS_IMAGES_SNIPPET);
                    if (ok) setFeedback('Potongan Code.gs berhasil disalin!');
                  }}
                  className="absolute right-2 top-2 rounded bg-white/20 px-2 py-1 text-[10px] font-bold text-white hover:bg-white/30"
                >
                  Salin Code.gs
                </button>
              </div>
            </details>

            {feedback && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                {feedback}
              </p>
            )}
          </div>

          <footer className="pb-safe flex shrink-0 items-center justify-between gap-2 border-t border-[#E2E5EB] bg-[#F8F9FB] px-5 pt-3">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#556171] hover:bg-slate-200/70 hover:text-[#132232]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Default
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:opacity-95"
              style={{backgroundColor: themeColor}}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Simpan Pengaturan
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
