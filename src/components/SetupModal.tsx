import {useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {Check, CheckCircle2, Copy, Download, Loader2, LocateFixed, RotateCcw, Upload, Wifi, X} from 'lucide-react';
import {
  buildShareStoreLink,
  DEFAULT_STORE_CONFIG,
  formatRupiah,
  normalizeStoreConfig,
  type ConnectionMode,
  type StoreConfig,
} from '../config/store';
import {testCatalogConnection, type CatalogTestResult} from '../lib/catalogApi';
import {captureCurrentShareLocation, computeFeeFromDistance} from '../lib/locationService';
import {copyTextSafely} from '../lib/orderService';
import {useScrollLock} from '../hooks/useScrollLock';

interface SetupModalProps {
  isOpen: boolean;
  config: StoreConfig;
  onClose: () => void;
  onSave: (nextConfig: StoreConfig) => void;
  onReset: () => void;
}

export function SetupModal({isOpen, config, onClose, onSave, onReset}: SetupModalProps) {
  const [draft, setDraft] = useState<StoreConfig>(config);
  const [testingTarget, setTestingTarget] = useState<'bridge' | 'gas' | null>(null);
  const [testResult, setTestResult] = useState<CatalogTestResult | null>(null);
  const [importMessage, setImportMessage] = useState<{ok: boolean; text: string} | null>(null);
  const [locatingStore, setLocatingStore] = useState(false);
  const [locStoreMsg, setLocStoreMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(config);
    setTestResult(null);
    setImportMessage(null);
    setLocStoreMsg('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, config, onClose]);

  if (!isOpen) return null;

  const updateField = <K extends keyof StoreConfig>(key: K, value: StoreConfig[K]) => {
    setDraft((prev) => ({...prev, [key]: value}));
  };

  const handleTest = async (mode: 'bridge' | 'gas') => {
    setTestingTarget(mode);
    setTestResult(null);
    const normalized = normalizeStoreConfig(draft);
    const url = mode === 'bridge' ? normalized.bridgeBaseUrl : normalized.catalogApiUrl;
    const result = await testCatalogConnection(url, normalized.tenantId, mode);
    if (result.ok && result.remoteStorePatch) {
      setDraft((prev) => normalizeStoreConfig({...prev, ...result.remoteStorePatch}));
    }
    setTestResult(result);
    setTestingTarget(null);
  };

  const handleUseCurrentStoreLocation = async () => {
    setLocatingStore(true);
    setLocStoreMsg('');
    const res = await captureCurrentShareLocation(8000);
    setLocatingStore(false);
    if (res.ok && res.location) {
      setDraft((prev) => ({
        ...prev,
        storeLat: res.location!.lat,
        storeLng: res.location!.lng,
      }));
      setLocStoreMsg(
        `Titik toko terkunci (${res.location.lat.toFixed(5)}, ${res.location.lng.toFixed(5)}).`
      );
      return;
    }
    setLocStoreMsg(res.message || 'Gagal mengambil koordinat toko.');
  };

  const handleExport = () => {
    const normalized = normalizeStoreConfig(draft);
    const blob = new Blob([JSON.stringify(normalized, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `profil-toko-${normalized.tenantId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<StoreConfig>;
      const normalized = normalizeStoreConfig(parsed);
      setDraft(normalized);
      setImportMessage({ok: true, text: `Profil "${normalized.storeName}" berhasil dimuat. Klik Simpan.`});
    } catch {
      setImportMessage({ok: false, text: 'File JSON tidak valid.'});
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(normalizeStoreConfig(draft));
    onClose();
  };

  const handleReset = () => {
    setDraft(DEFAULT_STORE_CONFIG);
    setTestResult(null);
    setImportMessage({ok: true, text: 'Direset ke profil demo default.'});
    onReset();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7E1] px-5">
          <div>
            <h2 id="setup-modal-title" className="font-display text-base font-bold text-[#132232]">
              Pengaturan White-Label Toko
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#3F4A41] transition hover:bg-[#F1F3EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="rounded-xl border border-[#DCE3DA] bg-[#F5F8F4] p-3.5 text-xs leading-relaxed text-[#2C352E]">
              <p className="font-bold text-[#132232]">Sinkron KDKMP Digital (Bridge &amp; Sheets v10.0)</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#3F4A41]">
                <li>
                  <strong>Direct Bridge:</strong> sambung langsung ke server internal KDKMP
                  (<span className="font-mono">/api/public/info</span>, <span className="font-mono">catalog</span>,{' '}
                  <span className="font-mono">order</span>).
                </li>
                <li>
                  <strong>GAS Gatekeeper v10.0:</strong> sambung ke Google Sheets tanpa API_TOKEN admin
                  (<span className="font-mono">action=ping</span>, <span className="font-mono">getCatalog</span>,{' '}
                  <span className="font-mono">createOrder</span>). Mendukung auto-connect lewat parameter URL{' '}
                  <span className="font-mono">?bridge=...&amp;tenant=...&amp;gas=...</span>.
                </li>
              </ol>
            </div>

            {/* Export / Import / Share Link actions */}
            <div className="flex flex-wrap items-center gap-2 border-y border-[#EBEDE8] py-3">
              <button
                type="button"
                onClick={() => {
                  const link = buildShareStoreLink(normalizeStoreConfig(draft));
                  void copyTextSafely(link).then((ok) => {
                    if (ok) {
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2200);
                    }
                  });
                }}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#C9DFCA] bg-[#F1F8F1] px-3 text-xs font-semibold text-[#1B5E20] hover:bg-[#E7F3E7]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Link Warga Disalin' : 'Salin Link Toko Warga'}</span>
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#D7DCE5] bg-white px-3 text-xs font-medium text-[#132232] hover:bg-[#F7F8F5]"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor File
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#D7DCE5] bg-white px-3 text-xs font-medium text-[#132232] hover:bg-[#F7F8F5]"
              >
                <Upload className="h-3.5 w-3.5" />
                Impor File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleReset}
                className="ml-auto flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#556056] hover:bg-[#F7F8F5] hover:text-[#132232]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo
              </button>
            </div>

            {importMessage ? (
              <p
                className={`text-xs font-medium ${
                  importMessage.ok ? 'text-[#1B5E20]' : 'text-[#B3261E]'
                }`}
              >
                {importMessage.text}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Tenant ID
                </label>
                <input
                  type="text"
                  required
                  value={draft.tenantId}
                  onChange={(e) => updateField('tenantId', e.target.value)}
                  placeholder="misal: kdkmp-cabang-a"
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 font-mono text-xs text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Nama Toko
                </label>
                <input
                  type="text"
                  required
                  value={draft.storeName}
                  onChange={(e) => updateField('storeName', e.target.value)}
                  placeholder="KDKMP Mart"
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3F4A41]">Tagline</label>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                Alamat Gerai Koperasi
              </label>
              <input
                type="text"
                value={draft.coopAddress}
                onChange={(e) => updateField('coopAddress', e.target.value)}
                className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  No. WhatsApp Admin (format 628...)
                </label>
                <input
                  type="tel"
                  value={draft.whatsappAdmin}
                  onChange={(e) => updateField('whatsappAdmin', e.target.value)}
                  placeholder="62812xxxxxxxx"
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm tabular-nums text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Jeda Simpan Harga di HP (menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={draft.cacheTtlMinutes}
                  onChange={(e) => updateField('cacheTtlMinutes', Number(e.target.value) || 10)}
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm tabular-nums text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                URL Logo Toko (opsional)
              </label>
              <input
                type="url"
                value={draft.logoUrl}
                onChange={(e) => updateField('logoUrl', e.target.value)}
                placeholder="https://..."
                className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Warna Utama
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.themeColor}
                    onChange={(e) => updateField('themeColor', e.target.value)}
                    className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#D7DCE5] bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.themeColor}
                    onChange={(e) => updateField('themeColor', e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 font-mono text-xs uppercase text-[#132232]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Warna Aksen
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => updateField('accentColor', e.target.value)}
                    className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#D7DCE5] bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.accentColor}
                    onChange={(e) => updateField('accentColor', e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 font-mono text-xs uppercase text-[#132232]"
                  />
                </div>
              </div>
            </div>

            {/* Store GPS Pin & Distance-Based Shipping Rates */}
            <div className="space-y-3 border-t border-[#EBEDE8] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#132232]">
                    Titik Toko &amp; Tarif Ongkir Sesuai Jarak
                  </p>
                  <p className="text-[11px] text-[#6B756C]">
                    Hitung jarak tempuh gratis langsung dari GPS (tanpa Google Maps API berbayar).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={locatingStore}
                  onClick={() => void handleUseCurrentStoreLocation()}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-[#F5F6F2] px-3 text-[11px] font-semibold text-[#132232] hover:bg-[#EBEEE8] disabled:opacity-60"
                >
                  {locatingStore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="h-3.5 w-3.5" />
                  )}
                  <span>{locatingStore ? 'Mengambil...' : 'Pakai Lokasi Sekarang'}</span>
                </button>
              </div>

              {locStoreMsg ? (
                <p className="text-[11px] font-medium text-[#1B5E20]">{locStoreMsg}</p>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                    Latitude Toko
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={draft.storeLat ?? ''}
                    onChange={(e) =>
                      updateField('storeLat', e.target.value === '' ? null : Number(e.target.value))
                    }
                    placeholder="-8.234567"
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 font-mono text-xs tabular-nums text-[#132232]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                    Longitude Toko
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={draft.storeLng ?? ''}
                    onChange={(e) =>
                      updateField('storeLng', e.target.value === '' ? null : Number(e.target.value))
                    }
                    placeholder="114.345678"
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 font-mono text-xs tabular-nums text-[#132232]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#3F4A41]">
                    Gratis s/d (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={draft.freeDeliveryRadiusKm}
                    onChange={(e) =>
                      updateField('freeDeliveryRadiusKm', Number(e.target.value) || 0)
                    }
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 text-xs tabular-nums text-[#132232]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#3F4A41]">
                    Dasar (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="500"
                    value={draft.shippingBaseFee}
                    onChange={(e) => updateField('shippingBaseFee', Number(e.target.value) || 0)}
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 text-xs tabular-nums text-[#132232]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#3F4A41]">
                    Per km (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="500"
                    value={draft.shippingPerKm}
                    onChange={(e) => updateField('shippingPerKm', Number(e.target.value) || 0)}
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 text-xs tabular-nums text-[#132232]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#3F4A41]">
                    Maks (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={draft.maxDeliveryRadiusKm}
                    onChange={(e) =>
                      updateField('maxDeliveryRadiusKm', Number(e.target.value) || 15)
                    }
                    className="h-10 w-full rounded-xl border border-[#D7DCE5] px-2.5 text-xs tabular-nums text-[#132232]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Min. Antar Non-Subsidi / UMKM (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step="5000"
                  value={draft.minDeliveryAmount}
                  onChange={(e) =>
                    updateField('minDeliveryAmount', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-xs tabular-nums text-[#132232]"
                />
                <p className="mt-1 text-[11px] leading-snug text-[#6B756C]">
                  Khusus barang <strong>Subsidi</strong> bebas minimal belanja &amp; gratis ongkir
                  antar. Pesanan campuran mengikuti aturan &amp; ongkir Non-Subsidi/UMKM.
                </p>
              </div>

              <p className="rounded-xl bg-[#F5F8F4] px-3 py-2 text-[11px] text-[#3F4A41] tabular-nums">
                Contoh ongkir jarak: <strong>0,8 km</strong> ={' '}
                {computeFeeFromDistance(0.8, draft) === 0
                  ? 'Gratis'
                  : formatRupiah(computeFeeFromDistance(0.8, draft))}{' '}
                · <strong>3 km</strong> = {formatRupiah(computeFeeFromDistance(3, draft))} ·{' '}
                <strong>5 km</strong> = {formatRupiah(computeFeeFromDistance(5, draft))}
              </p>
            </div>

            <div className="space-y-3 border-t border-[#EBEDE8] pt-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  Mode Koneksi ke Internal KDKMP
                </label>
                <select
                  value={draft.connectionMode}
                  onChange={(e) => updateField('connectionMode', e.target.value as ConnectionMode)}
                  className="h-10 w-full rounded-xl border border-[#D7DCE5] bg-white px-3 text-xs font-semibold text-[#132232] focus:border-[var(--brand-primary)] focus:outline-none"
                >
                  <option value="auto">Otomatis (Direct Bridge lalu cadangan GAS Gatekeeper)</option>
                  <option value="bridge">Direct Bridge saja (Server Internal KDKMP)</option>
                  <option value="gas">Google Sheets Gatekeeper v10.0 saja (GAS Web App)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  URL Direct Bridge (Server Internal KDKMP)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={draft.bridgeBaseUrl}
                    onChange={(e) => updateField('bridgeBaseUrl', e.target.value)}
                    placeholder="https://...asia-east1.run.app"
                    className="h-10 flex-1 rounded-xl border border-[#D7DCE5] px-3 text-xs text-[#132232] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={testingTarget !== null || !draft.bridgeBaseUrl.trim()}
                    onClick={() => void handleTest('bridge')}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-[#F7F8F5] px-3 text-xs font-semibold text-[#132232] transition hover:bg-[#ECEFE9] disabled:opacity-45"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>{testingTarget === 'bridge' ? 'Menguji...' : 'Tes Bridge'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  URL Web App GAS (Gatekeeper Code.gs v10.0)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={draft.catalogApiUrl}
                    onChange={(e) => updateField('catalogApiUrl', e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="h-10 flex-1 rounded-xl border border-[#D7DCE5] px-3 text-xs text-[#132232] focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={testingTarget !== null || !draft.catalogApiUrl.trim()}
                    onClick={() => void handleTest('gas')}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-[#F7F8F5] px-3 text-xs font-semibold text-[#132232] transition hover:bg-[#ECEFE9] disabled:opacity-45"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>{testingTarget === 'gas' ? 'Menguji...' : 'Tes GAS'}</span>
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-normal text-[#6B756C]">
                  Hanya memanggil <span className="font-mono">action=ping</span>,{' '}
                  <span className="font-mono">getCatalog</span>, dan{' '}
                  <span className="font-mono">createOrder</span> tanpa token admin.
                </p>
              </div>

              {testResult ? (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    testResult.ok
                      ? 'border-[#C9DFCA] bg-[#F1F8F1] text-[#1B5E20]'
                      : 'border-[#EBCACA] bg-[#FDF3F3] text-[#B3261E]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {testResult.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <X className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      <p className="font-medium">{testResult.message}</p>
                      {testResult.categories.length > 0 ? (
                        <p className="mt-0.5 opacity-85">
                          Kategori: {testResult.categories.join(', ')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                URL Snapshot JSON Statis (opsional · hemat kuota gratis)
              </label>
              <input
                type="url"
                value={draft.staticCatalogJsonUrl}
                onChange={(e) => updateField('staticCatalogJsonUrl', e.target.value)}
                placeholder="https://.../catalog.json"
                className="h-10 w-full rounded-xl border border-[#D7DCE5] px-3 text-xs text-[#132232] focus:border-[#C81D25] focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] leading-normal text-[#6B756C]">
                Jika diisi, katalog dimuat dari JSON statis terlebih dahulu (GitHub Pages / Cloudflare
                Pages gratis) agar kuota Google Apps Script tetap awet.
              </p>
            </div>
          </div>

          <div className="pb-safe flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7E1] bg-white px-5 pt-3.5 md:pb-4">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl px-4 text-sm font-medium text-[#556056] hover:bg-[#F3F5F0]"
            >
              Batal
            </button>
            <button
              type="submit"
              style={{backgroundColor: draft.themeColor}}
              className="h-11 rounded-xl px-5 text-sm font-semibold text-white transition hover:opacity-95"
            >
              Simpan Konfigurasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
