import {useEffect, useState, type FormEvent} from 'react';
import {ShieldCheck, ShoppingBag, User, X} from 'lucide-react';
import type {StoreConfig} from '../config/store';
import {useScrollLock} from '../hooks/useScrollLock';
import {
  hashPin,
  loginMemberAccount,
  readAdminPinHash,
  registerMemberAccount,
  writeAdminPinHash,
  type MemberAccount,
} from '../lib/roleStore';

export type AccountTab = 'user' | 'admin';

interface AccountModalProps {
  isOpen: boolean;
  initialTab?: AccountTab;
  config: StoreConfig;
  reasonMessage?: string;
  onClose: () => void;
  onMemberAuthenticated: (member: MemberAccount) => void;
  onAdminAuthenticated: () => void;
  onContinueAsGuest: () => void;
}

export function AccountModal({
  isOpen,
  initialTab = 'user',
  config,
  reasonMessage,
  onClose,
  onMemberAuthenticated,
  onAdminAuthenticated,
  onContinueAsGuest,
}: AccountModalProps) {
  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [userMode, setUserMode] = useState<'login' | 'register'>('register');

  // Member fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [memberPin, setMemberPin] = useState('');

  // Admin fields
  const [adminPin, setAdminPin] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');
  const [hasAdminPin, setHasAdminPin] = useState(false);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setHasAdminPin(Boolean(readAdminPinHash(config.tenantId)));
    setError('');
    setMemberPin('');
    setAdminPin('');
    setAdminPinConfirm('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, initialTab, config.tenantId, onClose]);

  if (!isOpen) return null;

  const handleMemberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);

    if (userMode === 'register') {
      const res = await registerMemberAccount(config.tenantId, {
        name,
        phone,
        address,
        pin: memberPin,
      });
      setBusy(false);
      if (!res.ok || !res.member) {
        setError(res.error || 'Gagal mendaftar.');
        return;
      }
      onMemberAuthenticated(res.member);
      onClose();
      return;
    }

    const res = await loginMemberAccount(config.tenantId, phone, memberPin);
    setBusy(false);
    if (!res.ok || !res.member) {
      setError(res.error || 'Gagal masuk.');
      return;
    }
    onMemberAuthenticated(res.member);
    onClose();
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPin = adminPin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setError('PIN Admin harus 4–6 digit angka.');
      return;
    }

    setBusy(true);
    const existingHash = readAdminPinHash(config.tenantId);

    if (!existingHash) {
      if (cleanPin !== adminPinConfirm.trim()) {
        setBusy(false);
        setError('Konfirmasi PIN tidak sama.');
        return;
      }
      const nextHash = await hashPin(cleanPin, `${config.tenantId}:admin`);
      writeAdminPinHash(config.tenantId, nextHash);
      setHasAdminPin(true);
      setBusy(false);
      onAdminAuthenticated();
      onClose();
      return;
    }

    const candidateHash = await hashPin(cleanPin, `${config.tenantId}:admin`);
    setBusy(false);
    if (candidateHash !== existingHash) {
      setError('PIN Admin salah.');
      return;
    }
    onAdminAuthenticated();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5">
          <h2 id="account-modal-title" className="font-display text-base font-bold text-[#132232]">
            Akses Peran Toko
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela akun"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#3F4A41] hover:bg-[#F1F3EE]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {reasonMessage ? (
            <p className="mb-3 rounded-xl border border-[#DCE3DA] bg-[#F5F8F4] px-3.5 py-2.5 text-xs font-medium text-[#2A3B2D]">
              {reasonMessage}
            </p>
          ) : null}

          {/* Role tab switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F0F2EC] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('user');
                setError('');
              }}
              style={
                tab === 'user'
                  ? {backgroundColor: '#FFFFFF', color: config.themeColor}
                  : undefined
              }
              className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'user' ? 'shadow-xs' : 'text-[#556171] hover:text-[#132232]'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>User (Member)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setError('');
              }}
              style={
                tab === 'admin'
                  ? {backgroundColor: '#FFFFFF', color: config.themeColor}
                  : undefined
              }
              className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'admin' ? 'shadow-xs' : 'text-[#556171] hover:text-[#132232]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Toko</span>
            </button>
          </div>

          {tab === 'user' ? (
            <form onSubmit={handleMemberSubmit} className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#556171]">
                <span>Simpan favorit, riwayat pesanan &amp; isi otomatis alamat.</span>
                <button
                  type="button"
                  onClick={() => {
                    setUserMode((prev) => (prev === 'login' ? 'register' : 'login'));
                    setError('');
                  }}
                  style={{color: config.themeColor}}
                  className="shrink-0 pl-2 font-semibold underline underline-offset-2 whitespace-nowrap"
                >
                  {userMode === 'register' ? 'Sudah punya akun?' : 'Daftar baru'}
                </button>
              </div>

              {userMode === 'register' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Siti Rahma"
                    className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  No. WhatsApp
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 text-sm tabular-nums text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              {userMode === 'register' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                    Alamat Default (opsional)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Nama jalan, RT/RW, patokan..."
                    className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 text-sm text-[#132232] focus:border-[#C81D25] focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  PIN (4–6 digit angka)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={memberPin}
                  onChange={(e) => setMemberPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 font-mono text-sm tracking-widest text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              {error ? <p className="text-xs font-medium text-[#B3261E]">{error}</p> : null}

              <button
                type="submit"
                disabled={busy}
                style={{backgroundColor: config.themeColor}}
                className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
              >
                {busy
                  ? 'Memproses...'
                  : userMode === 'register'
                    ? 'Daftar sebagai User'
                    : 'Masuk sebagai User'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminSubmit} className="mt-4 space-y-3">
              <p className="text-xs leading-relaxed text-[#556171]">
                {hasAdminPin
                  ? 'Masukkan PIN Admin untuk mengelola status pesanan, stok produk, dan profil toko pada perangkat ini.'
                  : 'Belum ada PIN Admin di perangkat ini. Buat PIN 4–6 digit untuk mengaktifkan panel Admin toko secara gratis.'}
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                  {hasAdminPin ? 'PIN Admin' : 'Buat PIN Admin (4–6 digit)'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 font-mono text-sm tracking-widest text-[#132232] focus:border-[#C81D25] focus:outline-none"
                />
              </div>

              {!hasAdminPin ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#3F4A41]">
                    Ulangi PIN Admin
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={adminPinConfirm}
                    onChange={(e) => setAdminPinConfirm(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="h-11 w-full rounded-xl border border-[#D7DCE5] px-3.5 font-mono text-sm tracking-widest text-[#132232] focus:border-[#C81D25] focus:outline-none"
                  />
                </div>
              ) : null}

              {error ? <p className="text-xs font-medium text-[#B3261E]">{error}</p> : null}

              <button
                type="submit"
                disabled={busy}
                style={{backgroundColor: config.themeColor}}
                className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
              >
                {busy
                  ? 'Memverifikasi...'
                  : hasAdminPin
                    ? 'Masuk Panel Admin'
                    : 'Buat PIN & Masuk Admin'}
              </button>

              <p className="text-[11px] leading-relaxed text-[#6B756C]">
                Catatan: PIN disimpan ter-hash lokal (SHA-256) di perangkat ini tanpa biaya server.
                Akses ini terpisah dari sistem operasional internal.
              </p>
            </form>
          )}

          {/* Guest (Pembeli) option */}
          <div className="mt-5 border-t border-[#EBEDE8] pt-4 pb-safe md:pb-1">
            <button
              type="button"
              onClick={() => {
                onContinueAsGuest();
                onClose();
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] px-4 text-xs font-semibold text-[#132232] transition hover:bg-[#EBEEE8]"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Lanjut sebagai Pembeli (Tanpa Login)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
