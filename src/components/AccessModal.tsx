import {useCallback, useEffect, useRef, useState} from 'react';
import {
  CheckCircle2,
  Crosshair,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {DEFAULT_COOP_COORDS} from '../config/martConfig';
import {useScrollLock} from '../hooks/useScrollLock';
import {
  isAdminPinConfigured,
  setAdminPin,
  verifyAdminPin,
  type AccessRole,
  type UserProfile,
} from '../lib/accessStore';
import {
  buildGoogleMapsPinUrl,
  detectAddressFromGps,
  queryGpsPermissionState,
} from '../lib/delivery';
import {GpsLocationEditor, type ApplyLocationPayload} from './GpsLocationEditor';

interface AccessModalProps {
  open: boolean;
  initialTab?: AccessRole;
  role: AccessRole;
  userProfile: UserProfile | null;
  themeColor: string;
  accentColor: string;
  notice?: string | null;
  onClose: () => void;
  onSelectBuyer: () => void;
  onSaveUser: (profile: Omit<UserProfile, 'updatedAt'>) => void;
  onClearUser: () => void;
  onAdminUnlocked: () => void;
  onAdminLock: () => void;
  onOpenSettings: () => void;
  onOpenImageManager: () => void;
  onOpenUsersManager: () => void;
  usersCount?: number;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export function AccessModal({
  open,
  initialTab,
  role,
  userProfile,
  themeColor,
  accentColor,
  notice,
  onClose,
  onSelectBuyer,
  onSaveUser,
  onClearUser,
  onAdminUnlocked,
  onAdminLock,
  onOpenSettings,
  onOpenImageManager,
  onOpenUsersManager,
  usersCount,
}: AccessModalProps) {
  useScrollLock(open);

  const [tab, setTab] = useState<AccessRole>(initialTab || role);

  // User profile form state
  const [userName, setUserName] = useState(userProfile?.name || '');
  const [userPhone, setUserPhone] = useState(userProfile?.phone || '');
  const [userAddress, setUserAddress] = useState(userProfile?.address || '');
  const [userLat, setUserLat] = useState<number | null>(userProfile?.lat ?? null);
  const [userLng, setUserLng] = useState<number | null>(userProfile?.lng ?? null);
  const [gpsStatus, setGpsStatus] = useState<{
    kind: 'idle' | 'loading' | 'success' | 'error';
    message?: string;
  }>({kind: 'idle'});
  const [gpsEditorOpen, setGpsEditorOpen] = useState(false);
  const [confirmClearUser, setConfirmClearUser] = useState(false);
  const [userFeedback, setUserFeedback] = useState<string | null>(null);

  // Admin PIN state
  const [pinConfigured, setPinConfigured] = useState<boolean>(() => isAdminPinConfigured());
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);
  const [showChangePin, setShowChangePin] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [busy, setBusy] = useState(false);

  const autoGpsRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      autoGpsRef.current = false;
      return;
    }
    setTab(initialTab || role);
    setUserName(userProfile?.name || '');
    setUserPhone(userProfile?.phone || '');
    setUserAddress(userProfile?.address || '');
    setUserLat(userProfile?.lat ?? null);
    setUserLng(userProfile?.lng ?? null);
    setGpsStatus({kind: 'idle'});
    setGpsEditorOpen(false);
    setConfirmClearUser(false);
    setUserFeedback(null);
    setPinConfigured(isAdminPinConfigured());
    setPinInput('');
    setPinConfirm('');
    setAdminFeedback(null);
    setShowChangePin(false);
  }, [open, initialTab, role, userProfile]);

  useEffect(() => {
    if (lockUntil <= Date.now()) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [lockUntil]);

  const handleAutoDetectAddress = useCallback(
    async (opts?: {auto?: boolean; forceFresh?: boolean}) => {
      const isAuto = Boolean(opts?.auto);
      setGpsStatus({
        kind: 'loading',
        message: isAuto
          ? 'Mendeteksi lokasi rumah otomatis lewat GPS...'
          : 'Mencari alamat rumah lewat GPS HP Anda...',
      });
      const res = await detectAddressFromGps({forceFresh: Boolean(opts?.forceFresh)});
      if (!mountedRef.current) return;
      if (!res.ok || !res.coords) {
        setGpsStatus({kind: 'error', message: res.message});
        return;
      }
      setUserLat(res.coords.lat);
      setUserLng(res.coords.lng);
      if (res.address) {
        setUserAddress((prev) => (isAuto && prev.trim() ? prev : res.address!));
      }
      setGpsStatus({kind: 'success', message: res.message});
    },
    []
  );

  // Auto-run GPS when user opens the User profile tab without saved coordinates
  useEffect(() => {
    if (!open || tab !== 'user') return;
    if (userLat !== null && userLng !== null) return;
    if (autoGpsRef.current) return;
    autoGpsRef.current = true;

    let cancelled = false;
    void (async () => {
      const perm = await queryGpsPermissionState();
      if (cancelled || !mountedRef.current || perm === 'denied') return;
      await handleAutoDetectAddress({auto: true, forceFresh: false});
    })();

    return () => {
      cancelled = true;
    };
  }, [open, tab, userLat, userLng, handleAutoDetectAddress]);

  const handleApplyEditedGps = useCallback((payload: ApplyLocationPayload) => {
    setUserLat(payload.coords.lat);
    setUserLng(payload.coords.lng);
    if (payload.address) {
      setUserAddress(payload.address);
    }
    setGpsStatus({kind: 'success', message: payload.message});
  }, []);

  if (!open) return null;

  const remainingLockSec = Math.max(0, Math.ceil((lockUntil - nowTick) / 1000));

  const handleUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) {
      setUserFeedback('Nama lengkap atau panggilan wajib diisi.');
      return;
    }
    const digits = userPhone.replace(/\D+/g, '');
    if (digits.length < 8) {
      setUserFeedback('Nomor HP / WhatsApp minimal 8 digit.');
      return;
    }
    onSaveUser({
      name: userName.trim(),
      phone: userPhone.trim(),
      address: userAddress.trim(),
      lat: userLat,
      lng: userLng,
    });
    setConfirmClearUser(false);
    setUserFeedback(
      'Profil & alamat GPS tersimpan dan diteruskan ke Admin koperasi. Otomatis terisi saat belanja.'
    );
  };

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (pinInput.trim().length < 4) {
      setAdminFeedback({kind: 'error', text: 'PIN Admin minimal 4 karakter/angka.'});
      return;
    }
    if (pinInput.trim() !== pinConfirm.trim()) {
      setAdminFeedback({kind: 'error', text: 'Konfirmasi PIN tidak sama.'});
      return;
    }
    setBusy(true);
    const ok = await setAdminPin(pinInput);
    setBusy(false);
    if (!ok) {
      setAdminFeedback({kind: 'error', text: 'Gagal menyimpan PIN Admin.'});
      return;
    }
    setPinConfigured(true);
    setPinInput('');
    setPinConfirm('');
    setShowChangePin(false);
    setAdminFeedback({kind: 'success', text: 'PIN Admin berhasil disimpan dan sesi terbuka.'});
    onAdminUnlocked();
  };

  const handleUnlockAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || remainingLockSec > 0) return;
    if (!pinInput.trim()) {
      setAdminFeedback({kind: 'error', text: 'Masukkan PIN Admin.'});
      return;
    }
    setBusy(true);
    const ok = await verifyAdminPin(pinInput);
    setBusy(false);
    if (ok) {
      setFailedAttempts(0);
      setLockUntil(0);
      setPinInput('');
      setAdminFeedback({kind: 'success', text: 'Akses Admin aktif.'});
      onAdminUnlocked();
      return;
    }
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    setPinInput('');
    if (nextAttempts >= MAX_ATTEMPTS) {
      const until = Date.now() + LOCKOUT_SECONDS * 1000;
      setLockUntil(until);
      setNowTick(Date.now());
      setFailedAttempts(0);
      setAdminFeedback({
        kind: 'error',
        text: `Terlalu banyak percobaan. Tunggu ${LOCKOUT_SECONDS} detik.`,
      });
    } else {
      setAdminFeedback({
        kind: 'error',
        text: `PIN Admin salah. Sisa percobaan: ${MAX_ATTEMPTS - nextAttempts}.`,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Akses Pembeli, User, dan Admin"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#132232]">Akses Aplikasi</h2>
            <p className="text-xs text-[#556171]">
              Mode aktif:{' '}
              <strong className="text-[#132232]">
                {role === 'admin' ? 'Admin Pengelola' : role === 'user' ? 'User Terdaftar' : 'Pembeli'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel akses"
            className="rounded-lg p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Segmented role tabs */}
        <div className="shrink-0 border-b border-[#E2E5EB] bg-[#F8F9FB] px-4 py-2.5">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EAECEF] p-1">
            {(
              [
                {id: 'buyer', label: 'Pembeli', icon: ShoppingBag},
                {id: 'user', label: 'User', icon: UserCheck},
                {id: 'admin', label: 'Admin', icon: ShieldCheck},
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setAdminFeedback(null);
                    setUserFeedback(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#132232] shadow-xs'
                      : 'text-[#556171] hover:text-[#132232]'
                  }`}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={active ? {color: themeColor} : undefined}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="pb-safe flex-1 overflow-y-auto px-5 py-4 text-sm">
          {notice && tab === 'admin' && role !== 'admin' && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {tab === 'buyer' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#132232]">Belanja Langsung sebagai Pembeli</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#556171]">
                  Tanpa perlu daftar akun. Anda bisa langsung melihat stok tersedia secara langsung, menyimpan produk favorit, menghitung uang transport, dan memesan via WhatsApp.
                </p>
              </div>
              <ul className="space-y-2 border-t border-[#EEF1F5] pt-3 text-xs text-[#2D3B4D]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Cek katalog stok tersedia & harga terbaru secara realtime</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Hitung estimasi ongkir Delivery Order otomatis</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Riwayat pesanan tersimpan di perangkat (maks. 30 pesanan)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#647080]" aria-hidden="true" />
                  <span className="text-[#556171]">
                    Pengaturan ongkir, WA admin, dan foto produk terkunci khusus Admin
                  </span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => {
                  onSelectBuyer();
                  onClose();
                }}
                className="w-full rounded-xl py-2.5 text-sm font-bold text-white transition hover:opacity-95"
                style={{backgroundColor: themeColor}}
              >
                {role === 'buyer' ? 'Lanjut Belanja' : 'Gunakan Mode Pembeli'}
              </button>
            </div>
          )}

          {tab === 'user' && (
            <form onSubmit={handleUserSubmit} className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-[#132232]">Profil User / Pelanggan Tetap</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#556171]">
                  Simpan nama, nomor WhatsApp, dan alamat pengantaran agar belanja berikutnya jauh lebih cepat. Tidak menyimpan NIK, KK, atau password.
                </p>
              </div>

              <div>
                <label htmlFor="usr-name" className="mb-1 block text-xs font-semibold text-[#2D3B4D]">
                  Nama Lengkap / Panggilan <span className="text-red-600">*</span>
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Contoh: Ibu Siti Aminah"
                  className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="usr-phone" className="mb-1 block text-xs font-semibold text-[#2D3B4D]">
                  No. HP / WhatsApp <span className="text-red-600">*</span>
                </label>
                <input
                  id="usr-phone"
                  type="tel"
                  required
                  inputMode="tel"
                  value={userPhone}
                  onChange={(e) => setUserPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="usr-addr" className="block text-xs font-semibold text-[#2D3B4D]">
                    Alamat Rumah & Patokan <span className="font-normal text-[#788496]">(opsional)</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAutoDetectAddress({forceFresh: true})}
                      disabled={gpsStatus.kind === 'loading'}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#1B5E20]/30 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#1B5E20] transition hover:bg-emerald-100 disabled:opacity-60"
                    >
                      {gpsStatus.kind === 'loading' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {gpsStatus.kind === 'loading' ? 'Mencari GPS...' : 'GPS Otomatis'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGpsEditorOpen((v) => !v)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        gpsEditorOpen
                          ? 'border-[#1B5E20] bg-[#1B5E20] text-white'
                          : 'border-[#D7DCE5] bg-white text-[#132232] hover:bg-slate-50'
                      }`}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {gpsEditorOpen ? 'Tutup Editor' : 'Edit GPS'}
                    </button>
                  </div>
                </div>

                <GpsLocationEditor
                  open={gpsEditorOpen}
                  coords={
                    userLat !== null && userLng !== null
                      ? {lat: userLat, lng: userLng}
                      : null
                  }
                  coopCoords={DEFAULT_COOP_COORDS}
                  themeColor={themeColor}
                  showDusunPresets={true}
                  onClose={() => setGpsEditorOpen(false)}
                  onApply={handleApplyEditedGps}
                  onClear={() => {
                    setUserLat(null);
                    setUserLng(null);
                    setGpsStatus({kind: 'idle'});
                  }}
                />

                {gpsStatus.kind !== 'idle' && gpsStatus.message && (
                  <p
                    role="status"
                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                      gpsStatus.kind === 'error'
                        ? 'bg-red-50 text-red-800'
                        : gpsStatus.kind === 'success'
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'bg-slate-100 text-[#405062]'
                    }`}
                  >
                    {gpsStatus.message}
                  </p>
                )}

                <textarea
                  id="usr-addr"
                  rows={3}
                  value={userAddress}
                  onChange={(e) => setUserAddress(e.target.value)}
                  placeholder="Contoh: Dusun Krajan RT 02/RW 01, rumah pagar hijau dekat masjid"
                  className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                />

                {userLat !== null && userLng !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F9FB] px-3 py-2 text-xs text-[#405062]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-[11px]">
                        {userLat.toFixed(5)}, {userLng.toFixed(5)}
                      </span>
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setGpsEditorOpen(true)}
                        className="inline-flex items-center gap-1 font-semibold text-[#132232] underline underline-offset-2 hover:text-[#1B5E20]"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                      <a
                        href={buildGoogleMapsPinUrl({lat: userLat, lng: userLng})}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                        style={{color: themeColor}}
                      >
                        Lihat Peta
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setUserLat(null);
                          setUserLng(null);
                          setGpsStatus({kind: 'idle'});
                        }}
                        className="font-medium text-[#647080] hover:text-red-700"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-[#556171]">
                Data nama, HP, dan titik GPS tersimpan di browser HP ini dan diteruskan khusus ke Admin koperasi. Gunakan browser yang sama (mis. Chrome) agar data tetap tersimpan.
              </p>

              {userFeedback && (
                <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                  {userFeedback}
                </p>
              )}

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl py-2.5 text-sm font-bold text-white transition hover:opacity-95"
                style={{backgroundColor: themeColor}}
              >
                {userProfile ? 'Simpan Perubahan Profil' : 'Simpan & Aktifkan Mode User'}
              </button>

              {userProfile && !confirmClearUser && (
                <button
                  type="button"
                  onClick={() => setConfirmClearUser(true)}
                  className="w-full rounded-xl py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Hapus Profil User dari HP ini
                </button>
              )}

              {userProfile && confirmClearUser && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <p className="font-semibold">
                    Yakin ingin menghapus data profil & alamat tersimpan di HP ini?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClearUser(false)}
                      className="flex-1 rounded-lg bg-white py-2 font-semibold text-[#132232] ring-1 ring-[#D7DCE5]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearUser();
                        setUserName('');
                        setUserPhone('');
                        setUserAddress('');
                        setUserLat(null);
                        setUserLng(null);
                        setConfirmClearUser(false);
                        setGpsStatus({kind: 'idle'});
                        setUserFeedback('Profil User dihapus. Anda kembali ke mode Pembeli.');
                      }}
                      className="flex-1 rounded-lg bg-red-600 py-2 font-bold text-white"
                    >
                      Ya, Hapus
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {tab === 'admin' && role === 'admin' && !showChangePin && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                <p className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  Akses Admin Aktif
                </p>
                <p className="mt-1 leading-relaxed text-emerald-900">
                  Hanya Admin yang dapat melihat Data User serta mengubah pengaturan ongkir, nomor WA, koneksi server, dan gambar produk.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenUsersManager();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#D7DCE5] bg-white px-4 py-3 text-left text-sm font-bold text-[#132232] transition hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="h-4.5 w-4.5" style={{color: themeColor}} aria-hidden="true" />
                    Data User
                  </span>
                  <span className="text-xs font-medium text-[#647080]">
                    {typeof usersCount === 'number' ? `${usersCount} data` : 'Buka'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenImageManager();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#D7DCE5] bg-white px-4 py-3 text-left text-sm font-bold text-[#132232] transition hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2.5">
                    <ImageIcon className="h-4.5 w-4.5" style={{color: themeColor}} aria-hidden="true" />
                    Kelola Gambar Produk
                  </span>
                  <span className="text-xs font-medium text-[#647080]">Buka</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#D7DCE5] bg-white px-4 py-3 text-left text-sm font-bold text-[#132232] transition hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="h-4.5 w-4.5" style={{color: themeColor}} aria-hidden="true" />
                    Pengaturan Ongkir & WA
                  </span>
                  <span className="text-xs font-medium text-[#647080]">Buka</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPinInput('');
                    setPinConfirm('');
                    setAdminFeedback(null);
                    setShowChangePin(true);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#D7DCE5] bg-white px-4 py-3 text-left text-sm font-semibold text-[#2D3B4D] transition hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2.5">
                    <KeyRound className="h-4 w-4 text-[#647080]" aria-hidden="true" />
                    Ganti PIN Admin
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAdminLock();
                  setTab('buyer');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Kunci & Keluar dari Mode Admin
              </button>
            </div>
          )}

          {tab === 'admin' && (role !== 'admin' || showChangePin) && (
            <form
              onSubmit={
                !pinConfigured || showChangePin ? handleSetupPin : handleUnlockAdmin
              }
              className="space-y-3.5"
            >
              <div>
                <h3 className="text-sm font-bold text-[#132232]">
                  {!pinConfigured
                    ? 'Buat PIN Admin Baru'
                    : showChangePin
                      ? 'Ganti PIN Admin'
                      : 'Masuk sebagai Admin'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#556171]">
                  {!pinConfigured
                    ? 'Belum ada PIN Admin di perangkat ini. Buat PIN rahasia pengelola (minimal 4 angka/karakter) untuk mengunci Pengaturan & Gambar Produk.'
                    : showChangePin
                      ? 'Masukkan PIN Admin baru lalu konfirmasi ulang.'
                      : 'Masukkan PIN Admin untuk membuka Pengaturan Ongkir & WA serta Kelola Gambar Produk.'}
                </p>
              </div>

              <div>
                <label htmlFor="adm-pin" className="mb-1 block text-xs font-semibold text-[#2D3B4D]">
                  {!pinConfigured || showChangePin ? 'PIN Admin Baru' : 'PIN Admin'}
                </label>
                <input
                  id="adm-pin"
                  type="password"
                  autoComplete="off"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Minimal 4 karakter / angka"
                  disabled={remainingLockSec > 0}
                  className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2.5 text-sm tracking-widest text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </div>

              {(!pinConfigured || showChangePin) && (
                <div>
                  <label htmlFor="adm-pin-confirm" className="mb-1 block text-xs font-semibold text-[#2D3B4D]">
                    Ulangi PIN Admin
                  </label>
                  <input
                    id="adm-pin-confirm"
                    type="password"
                    autoComplete="off"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value)}
                    placeholder="Ketik ulang PIN yang sama"
                    className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2.5 text-sm tracking-widest text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {adminFeedback && (
                <p
                  className={`rounded-lg px-3 py-2 text-xs font-medium ${
                    adminFeedback.kind === 'error'
                      ? 'bg-red-50 text-red-800'
                      : 'bg-emerald-50 text-emerald-900'
                  }`}
                >
                  {adminFeedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || remainingLockSec > 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-60"
                style={{backgroundColor: themeColor}}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{backgroundColor: accentColor}}
                  aria-hidden="true"
                />
                {remainingLockSec > 0
                  ? `Tunggu ${remainingLockSec} dtk...`
                  : !pinConfigured
                    ? 'Simpan PIN & Buka Admin'
                    : showChangePin
                      ? 'Simpan PIN Baru'
                      : 'Buka Akses Admin'}
              </button>

              {showChangePin && (
                <button
                  type="button"
                  onClick={() => setShowChangePin(false)}
                  className="w-full rounded-xl py-2 text-xs font-semibold text-[#556171] hover:bg-slate-100"
                >
                  Batal
                </button>
              )}

              <p className="text-[11px] leading-relaxed text-[#647080]">
                PIN disimpan terenkripsi (SHA-256) secara lokal di perangkat ini tanpa mengubah database utama KDKMP Desa Gintangan. Jika lupa PIN, hapus data situs di pengaturan browser lalu buat PIN baru.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
