import {useMemo, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import type {RegisteredUserRecord} from '../lib/accessStore';
import {buildGoogleMapsPinUrl} from '../lib/delivery';
import {copyTextSafely} from '../lib/format';
import {buildUsersCsv, GAS_REGISTER_USER_SNIPPET} from '../lib/userSync';

interface AdminUsersModalProps {
  open: boolean;
  isAdmin: boolean;
  users: RegisteredUserRecord[];
  themeColor: string;
  onClose: () => void;
  onSyncOne: (user: RegisteredUserRecord) => Promise<void>;
  onSyncAll: () => Promise<void>;
  onDeleteUser: (userId: string) => void;
}

export function AdminUsersModal({
  open,
  isAdmin,
  users,
  themeColor,
  onClose,
  onSyncOne,
  onSyncAll,
  onDeleteUser,
}: AdminUsersModalProps) {
  useScrollLock(open && isAdmin);

  const [query, setQuery] = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.address.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q)
    );
  }, [users, query]);

  const syncedCount = useMemo(
    () => users.filter((u) => u.syncStatus === 'synced').length,
    [users]
  );
  const pendingCount = users.length - syncedCount;

  // Strict Admin-only guard
  if (!open || !isAdmin) return null;

  const handleSyncAll = async () => {
    if (syncingAll || users.length === 0) return;
    setSyncingAll(true);
    setActionNotice(null);
    await onSyncAll();
    setSyncingAll(false);
    setActionNotice('Proses sinkronisasi ke database pusat selesai. Cek status tiap user di bawah.');
  };

  const handleSyncOne = async (user: RegisteredUserRecord) => {
    if (syncingId) return;
    setSyncingId(user.userId);
    setActionNotice(null);
    await onSyncOne(user);
    setSyncingId(null);
  };

  const handleDownloadCsv = () => {
    if (users.length === 0) return;
    const csv = buildUsersCsv(users);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-user-kdkmp-mart-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setActionNotice('File CSV berhasil diunduh. Siap diimpor ke tab Data_User di Spreadsheet pusat.');
  };

  const handleCopySnippet = async () => {
    const ok = await copyTextSafely(GAS_REGISTER_USER_SNIPPET);
    if (ok) {
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Data User Terdaftar (Khusus Admin)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{backgroundColor: themeColor}}
            >
              <Users className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Data User Aplikasi</h2>
              <p className="text-xs text-[#556171] tabular-nums">
                Khusus Admin · {users.length} terdaftar · {syncedCount} tersinkron · {pendingCount} menunggu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup data user"
            className="rounded-lg p-2 text-[#556171] hover:bg-slate-100 hover:text-[#132232]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Toolbar */}
        <div className="shrink-0 space-y-2.5 border-b border-[#E2E5EB] bg-[#F8F9FB] px-5 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, nomor WA, atau alamat..."
                className="w-full rounded-xl border border-[#D7DCE5] bg-white py-2 pl-9 pr-3 text-xs text-[#132232] focus:border-[#1B5E20] focus:outline-none sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSyncAll()}
                disabled={syncingAll || users.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                style={{backgroundColor: themeColor}}
              >
                {syncingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Sinkronkan Semua
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={users.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3.5 text-xs font-semibold text-[#132232] transition hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh CSV
              </button>
            </div>
          </div>

          {actionNotice && (
            <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              {actionNotice}
            </p>
          )}
        </div>

        {/* User list */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFD6E0] px-6 py-12 text-center">
              <Users className="mb-3 h-10 w-10 text-[#9AA5B4]" aria-hidden="true" />
              <p className="text-sm font-bold text-[#132232]">
                {users.length === 0 ? 'Belum ada data user tersimpan' : 'User tidak ditemukan'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#556171]">
                {users.length === 0
                  ? 'Saat pelanggan menyimpan profil di tab User, data nama, nomor WA, alamat, dan titik GPS akan otomatis masuk ke daftar khusus Admin ini.'
                  : 'Coba ubah kata kunci pencarian.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredUsers.map((user) => {
                const mapsUrl =
                  user.lat !== null && user.lng !== null
                    ? buildGoogleMapsPinUrl({lat: user.lat, lng: user.lng})
                    : null;
                const waChatUrl = user.phone ? `https://wa.me/${user.phone}` : null;
                const isConfirmingDelete = confirmDeleteId === user.userId;

                return (
                  <li
                    key={user.userId}
                    className="rounded-xl border border-[#E2E5EB] bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#132232]">{user.name}</p>
                        <p className="mt-0.5 text-xs text-[#647080] tabular-nums">
                          <span className="font-mono">{user.userId}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{user.phone || '-'}</span>
                        </p>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          user.syncStatus === 'synced'
                            ? 'bg-emerald-50 text-emerald-800'
                            : user.syncStatus === 'failed'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {user.syncStatus === 'synced' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {user.syncStatus === 'synced'
                          ? `Tersinkron (${user.syncMethod === 'bridge' ? 'Bridge' : 'Pusat'})`
                          : user.syncStatus === 'failed'
                            ? 'Gagal Sinkron'
                            : 'Menunggu Sinkron'}
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-[#405062]">
                      {user.address || 'Alamat belum dilengkapi.'}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#647080]">
                      <span>
                        Diperbarui:{' '}
                        {new Date(user.updatedAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                          style={{color: themeColor}}
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          Titik Maps
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>

                    {user.syncNote && user.syncStatus !== 'synced' && (
                      <p className="mt-2 rounded-lg bg-[#F8F9FB] px-2.5 py-1.5 text-[11px] text-[#556171]">
                        {user.syncNote}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEF1F5] pt-3">
                      {waChatUrl && (
                        <a
                          href={waChatUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Chat WA
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={syncingId === user.userId}
                        onClick={() => void handleSyncOne(user)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D7DCE5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#132232] hover:bg-slate-50 disabled:opacity-50"
                      >
                        {syncingId === user.userId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Sinkronkan
                      </button>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(user.userId)}
                          className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      ) : (
                        <div className="ml-auto flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-[#2D3B4D]"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteUser(user.userId);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white"
                          >
                            Ya, Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Optional minimal GAS helper so central spreadsheet needs zero redesign */}
          <details className="rounded-xl border border-[#E2E5EB] bg-[#F8F9FB] p-3.5 text-xs">
            <summary className="cursor-pointer font-bold text-[#2D3B4D]">
              Pengaturan sinkronisasi otomatis ke database pusat (Opsional — tanpa ubah tab lama)
            </summary>
            <div className="mt-2.5 space-y-2 text-[#405062]">
              <p className="leading-relaxed">
                Tambahkan potongan kode kecil di bawah ke dalam <code>doPost(e)</code> pada <strong>Code.gs</strong> pusat agar setiap user baru otomatis membuat/mengisi tab terpisah <strong>Data_User</strong> tanpa mengubah tabel transaksi atau stok yang sudah ada.
              </p>
              <pre className="overflow-x-auto rounded-lg bg-[#132232] p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                {GAS_REGISTER_USER_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={() => void handleCopySnippet()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DCE5] bg-white px-3 py-1.5 text-xs font-semibold text-[#132232] hover:bg-slate-50"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Kode Tersalin!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Salin Potongan Code.gs
                  </>
                )}
              </button>
            </div>
          </details>
        </div>

        {/* Footer */}
        <footer className="pb-safe flex shrink-0 items-center justify-between gap-2 border-t border-[#E2E5EB] bg-[#F8F9FB] px-5 pt-3">
          <p className="text-[11px] text-[#556171]">
            Data ini hanya terlihat oleh Admin (tanpa NIK, KK, atau password).
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-bold text-white hover:opacity-95"
            style={{backgroundColor: themeColor}}
          >
            Tutup
          </button>
        </footer>
      </div>
    </div>
  );
}
