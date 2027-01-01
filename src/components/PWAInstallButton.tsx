import {useState} from 'react';
import {Download, WifiOff} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall';
import {useScrollLock} from '../hooks/useScrollLock';

export function PWAInstallButton({themeColor}: {themeColor: string}) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useScrollLock(showIOSGuide);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        style={{color: themeColor}}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DCE0D8] bg-white px-3.5 text-xs font-semibold transition hover:bg-[#F7F8F5] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          style={{color: themeColor}}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DCE0D8] bg-white px-3.5 text-xs font-semibold transition hover:bg-[#F7F8F5] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Pasang di iPhone</span>
        </button>

        {showIOSGuide ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-base font-bold text-[#141915]">
                Pasang ke Layar Utama
              </h3>
              <ol className="mt-2.5 space-y-1.5 text-sm leading-relaxed text-[#3F4A41]">
                <li>1. Ketuk tombol Bagikan (Share) di bilah bawah Safari.</li>
                <li>2. Pilih menu Tambah ke Layar Utama.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                style={{backgroundColor: themeColor}}
                className="mt-4 h-11 w-full rounded-xl text-sm font-semibold text-white"
              >
                Mengerti
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-[#2C312D] px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Sedang offline · Menampilkan katalog tersimpan</span>
    </div>
  );
}
