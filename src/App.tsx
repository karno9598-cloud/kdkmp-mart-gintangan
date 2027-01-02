import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Heart,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {AccessModal} from './components/AccessModal';
import {AdminUsersModal} from './components/AdminUsersModal';
import {CartDrawer, type CheckoutFormPayload} from './components/CartDrawer';
import {CatalogSection} from './components/CatalogSection';
import {MartSettingsModal} from './components/MartSettingsModal';
import {OrderHistoryDrawer} from './components/OrderHistoryDrawer';
import {OrderSummaryModal} from './components/OrderSummaryModal';
import {ProductDetailModal} from './components/ProductDetailModal';
import {ProductImageManagerModal} from './components/ProductImageManagerModal';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SmartShoppingAssistantModal} from './components/SmartShoppingAssistantModal';
import {StoreLogo} from './components/StoreLogo';
import {
  FALLBACK_POLL_MS,
  SSE_DEBOUNCE_MS,
  STORAGE_KEYS,
  applyAutoConnectQueryParams,
  isSafeHttpUrl,
  resetMartSettings,
  saveMartSettings,
  type MartSettings,
} from './config/martConfig';
import {
  clearUserProfile,
  lockAdminSession,
  persistRolePreference,
  readFavorites,
  readInitialRole,
  readProductImageOverrides,
  readUiPrefs,
  readUserProfile,
  readUsersDirectory,
  removeUserFromDirectory,
  saveUserProfile,
  updateUserSyncState,
  upsertUserInDirectory,
  writeFavorites,
  writeProductImageOverrides,
  writeUiPrefs,
  type AccessRole,
  type RegisteredUserRecord,
  type UserProfile,
} from './lib/accessStore';
import {syncUserToCentralDb} from './lib/userSync';
import {
  buildWhatsappLink,
  buildWhatsappOrderMessage,
  fetchCatalogLive,
  fetchCoopInfo,
  fetchRemoteImageOverrides,
  prependOrderHistory,
  readBuyerDraft,
  readCachedCatalog,
  readCachedCoopInfo,
  readOrderHistory,
  readStoredCart,
  saveImageOverridesToCentralDb,
  saveSettingsToCentralDb,
  submitOrderToBridge,
  writeBuyerDraft,
  writeStoredCart,
  type BuyerDraft,
  type CartEntry,
  type CoopPublicInfo,
  type MartProduct,
  type OrderRecord,
} from './lib/bridgeApi';
import {HERO_BANNER_IMAGE} from './lib/defaultImages';
import {formatRelativeTime, formatRp, generateTempOrderRef} from './lib/format';

type LiveSyncState = 'live' | 'updating' | 'saved';

const BACKOFF_STEPS_MS = [3_000, 6_000, 12_000, 30_000];

const LIVE_CONFIG_POLL_MS = 15_000;

function areImageMapsEqual(
  a: Record<string, string>,
  b: Record<string, string>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

export default function App() {
  const [settings, setSettings] = useState<MartSettings>(
    () => applyAutoConnectQueryParams().settings
  );
  const [coopInfo, setCoopInfo] = useState<CoopPublicInfo>(() => readCachedCoopInfo());

  // Role & access state (Pembeli / User / Admin)
  const [role, setRole] = useState<AccessRole>(() => readInitialRole());
  const isAdmin = role === 'admin';
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => readUserProfile());
  const [usersDirectory, setUsersDirectory] = useState<RegisteredUserRecord[]>(() =>
    readUsersDirectory()
  );
  const [favorites, setFavorites] = useState<string[]>(() => readFavorites());
  const [imageOverrides, setImageOverrides] = useState<Record<string, string>>(() =>
    readProductImageOverrides()
  );

  const pendingLocalSettingsRef = useRef(false);
  const pendingLocalImagesRef = useRef(false);

  // Merge live central settings (WA number, coop coords, delivery tariffs, payment info)
  const effectiveSettings = useMemo<MartSettings>(() => {
    const preferRemote =
      !pendingLocalSettingsRef.current && (!isAdmin || Boolean(coopInfo.settingsUpdatedAt));

    if (!preferRemote) {
      const mergedWa = settings.adminWaNumber || coopInfo.adminWaNumber || '';
      const mergedLat = settings.delivery.coopLat ?? coopInfo.coopLat ?? -8.3135;
      const mergedLng = settings.delivery.coopLng ?? coopInfo.coopLng ?? 114.2351;
      return {
        ...settings,
        adminWaNumber: mergedWa,
        delivery: {
          ...settings.delivery,
          coopLat: mergedLat,
          coopLng: mergedLng,
        },
      };
    }

    const mergedWa = coopInfo.adminWaNumber || settings.adminWaNumber || '';
    const mergedLat = coopInfo.coopLat ?? settings.delivery.coopLat ?? -8.3135;
    const mergedLng = coopInfo.coopLng ?? settings.delivery.coopLng ?? 114.2351;

    const mergedDelivery = {
      ...settings.delivery,
      ...(coopInfo.delivery || {}),
      coopLat: mergedLat,
      coopLng: mergedLng,
    };

    const mergedPayment =
      coopInfo.paymentInfo && coopInfo.paymentInfo.length > 0
        ? coopInfo.paymentInfo
        : settings.paymentInfo;

    return {
      ...settings,
      adminWaNumber: mergedWa,
      delivery: mergedDelivery,
      paymentInfo: mergedPayment,
    };
  }, [settings, coopInfo, isAdmin]);

  const initialCache = useMemo(() => readCachedCatalog(), []);
  const [products, setProducts] = useState<MartProduct[]>(() => initialCache?.items ?? []);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(
    () => initialCache?.fetchedAt ?? null
  );
  const [catalogWarning, setCatalogWarning] = useState<string | null>(null);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(
    () => (initialCache?.items.length ?? 0) === 0
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [dataSource, setDataSource] = useState<'bridge' | 'gas' | 'cache' | 'empty'>(
    initialCache?.items.length ? 'cache' : 'empty'
  );

  const initialUiPrefs = useMemo(() => readUiPrefs(), []);
  const [activeCategory, setActiveCategory] = useState(() => initialUiPrefs.activeCategory);
  const [onlyReady, setOnlyReady] = useState(() => initialUiPrefs.onlyReady);

  const [cart, setCart] = useState<CartEntry[]>(() => readStoredCart());
  const [stockAlerts, setStockAlerts] = useState<string[]>([]);
  const [draft, setDraft] = useState<BuyerDraft>(() => readBuyerDraft());
  const [orders, setOrders] = useState<OrderRecord[]>(() => readOrderHistory());

  const [cartOpen, setCartOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [accessInitialTab, setAccessInitialTab] = useState<AccessRole | undefined>(undefined);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [imageManagerOpen, setImageManagerOpen] = useState(false);
  const [imageManagerProductId, setImageManagerProductId] = useState<string | null>(null);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<MartProduct | null>(null);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isRetryingOrder, setIsRetryingOrder] = useState(false);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [lastSubmittedItems, setLastSubmittedItems] = useState<CartEntry[] | null>(null);
  const [adminSyncBanner, setAdminSyncBanner] = useState<{
    kind: 'success' | 'warning';
    text: string;
  } | null>(null);

  const sseConnectedRef = useRef(false);
  const refreshInFlightRef = useRef(false);
  const configSyncInFlightRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const submitLockRef = useRef(false);

  // Sync theme variables, document title, and theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', coopInfo.themeColor);
    root.style.setProperty('--brand-accent', coopInfo.accentColor);
    document.title = `${coopInfo.coopName} — Etalase Stok Tersedia & Pesan WA`;

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', coopInfo.themeColor);
    }
  }, [coopInfo.themeColor, coopInfo.accentColor, coopInfo.coopName]);

  // Persist cart, buyer draft, favorites & image overrides
  useEffect(() => {
    writeStoredCart(cart);
  }, [cart]);

  useEffect(() => {
    writeBuyerDraft(draft);
  }, [draft]);

  useEffect(() => {
    writeFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    writeProductImageOverrides(imageOverrides);
  }, [imageOverrides]);

  useEffect(() => {
    writeUiPrefs({activeCategory, onlyReady});
  }, [activeCategory, onlyReady]);

  // Extra safeguard: flush latest cart, draft, and favorites when mobile browser backgrounds/closes tab
  const latestStateRef = useRef({cart, draft, favorites, activeCategory, onlyReady});
  useEffect(() => {
    latestStateRef.current = {cart, draft, favorites, activeCategory, onlyReady};
  }, [cart, draft, favorites, activeCategory, onlyReady]);

  useEffect(() => {
    const flushNow = () => {
      const snap = latestStateRef.current;
      writeStoredCart(snap.cart);
      writeBuyerDraft(snap.draft);
      writeFavorites(snap.favorites);
      writeUiPrefs({activeCategory: snap.activeCategory, onlyReady: snap.onlyReady});
    };
    window.addEventListener('pagehide', flushNow);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Reconcile cart stock & prices whenever catalog updates live
  useEffect(() => {
    if (products.length === 0) return;
    const productMap = new Map(products.map((p) => [p.id, p]));

    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const alerts: string[] = [];
      const next: CartEntry[] = [];

      for (const entry of prev) {
        const latest = productMap.get(entry.product.id);
        if (!latest || latest.stock <= 0) {
          changed = true;
          alerts.push(`${entry.product.name} sudah habis dan dihapus dari keranjang.`);
          continue;
        }
        let qty = entry.qty;
        if (qty > latest.stock) {
          qty = latest.stock;
          changed = true;
          alerts.push(
            `Stok ${latest.name} tersisa ${latest.stock}; jumlah di keranjang disesuaikan otomatis.`
          );
        }
        if (latest.price !== entry.product.price) {
          changed = true;
          alerts.push(
            `Harga ${latest.name} diperbarui menjadi ${formatRp(latest.price)}.`
          );
        }
        if (
          latest.stock !== entry.product.stock ||
          latest.price !== entry.product.price ||
          latest.name !== entry.product.name ||
          qty !== entry.qty
        ) {
          changed = true;
          next.push({product: latest, qty});
        } else {
          next.push(entry);
        }
      }

      if (alerts.length > 0) {
        setStockAlerts((old) => [...alerts, ...old].slice(0, 6));
      }
      return changed ? next : prev;
    });
  }, [products]);

  const syncRemoteConfigAndImages = useCallback(async () => {
    if (configSyncInFlightRef.current) return;
    configSyncInFlightRef.current = true;
    try {
      const [infoRes, imagesRes] = await Promise.allSettled([
        fetchCoopInfo(settings),
        fetchRemoteImageOverrides(settings),
      ]);

      if (infoRes.status === 'fulfilled' && infoRes.value) {
        if (!isAdmin || !pendingLocalSettingsRef.current) {
          setCoopInfo(infoRes.value);
        }
      }

      if (imagesRes.status === 'fulfilled' && imagesRes.value !== null) {
        const remoteMap = imagesRes.value;
        if (!isAdmin || !pendingLocalImagesRef.current) {
          setImageOverrides((prev) => {
            if (areImageMapsEqual(prev, remoteMap)) return prev;
            writeProductImageOverrides(remoteMap);
            return remoteMap;
          });
        }
      }
    } finally {
      configSyncInFlightRef.current = false;
    }
  }, [settings, isAdmin]);

  const refreshCatalog = useCallback(
    async (opts?: {silent?: boolean}) => {
      if (refreshInFlightRef.current) return;
      refreshInFlightRef.current = true;
      if (!opts?.silent) setIsRefreshing(true);

      try {
        const [catalogOutcome] = await Promise.allSettled([
          fetchCatalogLive(settings),
          syncRemoteConfigAndImages(),
        ]);
        if (catalogOutcome.status === 'fulfilled') {
          const result = catalogOutcome.value;
          setProducts(result.items);
          setDataSource(result.source);
          setLastFetchedAt(result.fetchedAt);
          setCatalogWarning(result.warning || null);
        }
      } finally {
        refreshInFlightRef.current = false;
        setIsLoadingCatalog(false);
        setIsRefreshing(false);
      }
    },
    [settings, syncRemoteConfigAndImages]
  );

  const scheduleDebouncedRefresh = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void refreshCatalog({silent: true});
    }, SSE_DEBOUNCE_MS);
  }, [refreshCatalog]);

  // Initial info, remote images & catalog fetch on mount or settings change
  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // SSE realtime stream with exponential backoff (3s -> 6s -> 12s -> max 30s)
  useEffect(() => {
    if (!isSafeHttpUrl(settings.bridgeBaseUrl) || typeof EventSource === 'undefined') {
      sseConnectedRef.current = false;
      setSseConnected(false);
      return;
    }

    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;
    let closed = false;

    const cleanupSource = () => {
      if (source) {
        source.close();
        source = null;
      }
    };

    const connect = () => {
      if (closed) return;
      cleanupSource();

      try {
        source = new EventSource(`${settings.bridgeBaseUrl}/api/public/stream`);
      } catch {
        sseConnectedRef.current = false;
        setSseConnected(false);
        return;
      }

      const markLive = () => {
        attempt = 0;
        sseConnectedRef.current = true;
        setSseConnected(true);
      };

      source.addEventListener('open', markLive);
      source.addEventListener('catalog-ready', () => {
        markLive();
        scheduleDebouncedRefresh();
      });
      source.addEventListener('catalog-updated', () => {
        markLive();
        scheduleDebouncedRefresh();
      });

      source.onerror = () => {
        cleanupSource();
        sseConnectedRef.current = false;
        setSseConnected(false);
        if (closed) return;
        const delay = BACKOFF_STEPS_MS[Math.min(attempt, BACKOFF_STEPS_MS.length - 1)];
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closed = true;
      cleanupSource();
      sseConnectedRef.current = false;
      setSseConnected(false);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [settings.bridgeBaseUrl, scheduleDebouncedRefresh]);

  // Fallback catalog polling every 30s ONLY when SSE is disconnected & tab is visible
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!sseConnectedRef.current && document.visibilityState === 'visible') {
        void refreshCatalog({silent: true});
      }
    }, FALLBACK_POLL_MS);

    return () => window.clearInterval(interval);
  }, [refreshCatalog]);

  // Live background sync (15s) for Admin settings, coordinates, rules & product images even when SSE is live
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncRemoteConfigAndImages();
      }
    }, LIVE_CONFIG_POLL_MS);

    return () => window.clearInterval(interval);
  }, [syncRemoteConfigAndImages]);

  // Refresh once when returning to tab or regaining connectivity
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshCatalog({silent: true});
      }
    };
    const onOnline = () => {
      void refreshCatalog();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [refreshCatalog]);

  // --- Role & Admin-gated actions ---
  const openAccessModal = useCallback((tab?: AccessRole, notice?: string) => {
    setAccessInitialTab(tab);
    setAccessNotice(notice || null);
    setAccessOpen(true);
  }, []);

  const requestOpenSettings = useCallback(() => {
    if (!isAdmin) {
      openAccessModal(
        'admin',
        'Hanya Admin yang dapat mengubah Pengaturan Ongkir, WA, dan koneksi aplikasi.'
      );
      return;
    }
    setSettingsOpen(true);
  }, [isAdmin, openAccessModal]);

  const requestOpenImageManager = useCallback(
    (productId?: string) => {
      if (!isAdmin) {
        openAccessModal(
          'admin',
          'Hanya Admin yang dapat menambah atau mengganti gambar produk.'
        );
        return;
      }
      setImageManagerProductId(productId || null);
      setImageManagerOpen(true);
    },
    [isAdmin, openAccessModal]
  );

  const requestOpenUsersManager = useCallback(() => {
    if (!isAdmin) {
      openAccessModal('admin', 'Hanya Admin yang dapat melihat Data User aplikasi.');
      return;
    }
    setUsersModalOpen(true);
  }, [isAdmin, openAccessModal]);

  const handleSyncUserOne = useCallback(
    async (user: RegisteredUserRecord) => {
      if (!isAdmin) return;
      const result = await syncUserToCentralDb(settings, user);
      const updated = updateUserSyncState(user.userId, {
        syncStatus: result.ok ? 'synced' : 'pending',
        syncMethod: result.method ?? user.syncMethod,
        lastSyncedAt: result.ok ? result.syncedAt || new Date().toISOString() : user.lastSyncedAt,
        syncNote: result.message,
      });
      setUsersDirectory(updated);
    },
    [isAdmin, settings]
  );

  const handleSyncAllUsers = useCallback(async () => {
    if (!isAdmin) return;
    const current = readUsersDirectory();
    for (const user of current) {
      const result = await syncUserToCentralDb(settings, user);
      const updated = updateUserSyncState(user.userId, {
        syncStatus: result.ok ? 'synced' : 'pending',
        syncMethod: result.method ?? user.syncMethod,
        lastSyncedAt: result.ok ? result.syncedAt || new Date().toISOString() : user.lastSyncedAt,
        syncNote: result.message,
      });
      setUsersDirectory(updated);
    }
  }, [isAdmin, settings]);

  const handleDeleteDirectoryUser = useCallback(
    (userId: string) => {
      if (!isAdmin) return;
      setUsersDirectory(removeUserFromDirectory(userId));
    },
    [isAdmin]
  );

  const handleSelectBuyer = useCallback(() => {
    lockAdminSession();
    setUsersModalOpen(false);
    setRole('buyer');
    persistRolePreference('buyer');
  }, []);

  const handleSaveUser = useCallback(
    (profileInput: Omit<UserProfile, 'updatedAt'>) => {
      const saved = saveUserProfile(profileInput);
      const {record, list} = upsertUserInDirectory(saved);
      setUsersDirectory(list);
      lockAdminSession();
      setUsersModalOpen(false);
      setUserProfile(saved);
      setRole('user');
      persistRolePreference('user');
      setDraft((prev) => ({
        ...prev,
        customerName: saved.name,
        customerPhone: saved.phone,
        customerAddress: saved.address || prev.customerAddress,
        customerLat: saved.lat ?? prev.customerLat,
        customerLng: saved.lng ?? prev.customerLng,
      }));
      // Background sync to central DB (Bridge /api/public/user -> GAS registerUser)
      void syncUserToCentralDb(settings, record).then((result) => {
        const updated = updateUserSyncState(record.userId, {
          syncStatus: result.ok ? 'synced' : 'pending',
          syncMethod: result.method ?? record.syncMethod,
          lastSyncedAt: result.ok
            ? result.syncedAt || new Date().toISOString()
            : record.lastSyncedAt,
          syncNote: result.message,
        });
        setUsersDirectory(updated);
      });
    },
    [settings]
  );

  const handleClearUser = useCallback(() => {
    clearUserProfile();
    setUserProfile(null);
    setRole('buyer');
    persistRolePreference('buyer');
  }, []);

  const handleAdminUnlocked = useCallback(() => {
    setRole('admin');
    setAccessNotice(null);
  }, []);

  const handleAdminLock = useCallback(() => {
    lockAdminSession();
    setSettingsOpen(false);
    setImageManagerOpen(false);
    setUsersModalOpen(false);
    setRole(userProfile ? 'user' : 'buyer');
  }, [userProfile]);

  const handleSetImageOverride = useCallback(
    (productId: string, url: string): boolean => {
      if (!isAdmin) return false;
      const next = {...imageOverrides, [productId]: url};
      const ok = writeProductImageOverrides(next);
      if (!ok) return false;
      setImageOverrides(next);
      pendingLocalImagesRef.current = true;
      void saveImageOverridesToCentralDb(effectiveSettings, next).then((res) => {
        pendingLocalImagesRef.current = !res.ok;
        setAdminSyncBanner({
          kind: res.ok ? 'success' : 'warning',
          text: res.ok
            ? res.message
            : 'Gambar tersimpan di perangkat ini. Pastikan kdkmpMartDoPost_ sudah aktif di Code.gs agar sinkron ke semua HP.',
        });
      });
      return true;
    },
    [isAdmin, imageOverrides, effectiveSettings]
  );

  const handleRemoveImageOverride = useCallback(
    (productId: string) => {
      if (!isAdmin) return;
      setImageOverrides((prev) => {
        const next = {...prev};
        delete next[productId];
        writeProductImageOverrides(next);
        pendingLocalImagesRef.current = true;
        void saveImageOverridesToCentralDb(effectiveSettings, next).then((res) => {
          pendingLocalImagesRef.current = !res.ok;
          setAdminSyncBanner({
            kind: res.ok ? 'success' : 'warning',
            text: res.ok
              ? res.message
              : 'Reset gambar tersimpan lokal. Pastikan Code.gs sudah diperbarui agar sinkron ke semua HP.',
          });
        });
        return next;
      });
    },
    [isAdmin, effectiveSettings]
  );

  const handleClearAllImageOverrides = useCallback(() => {
    if (!isAdmin) return;
    setImageOverrides({});
    writeProductImageOverrides({});
    pendingLocalImagesRef.current = true;
    void saveImageOverridesToCentralDb(effectiveSettings, {}).then((res) => {
      pendingLocalImagesRef.current = !res.ok;
      setAdminSyncBanner({
        kind: res.ok ? 'success' : 'warning',
        text: res.ok
          ? res.message
          : 'Reset semua gambar tersimpan lokal. Pastikan Code.gs sudah diperbarui agar sinkron ke semua HP.',
      });
    });
  }, [isAdmin, effectiveSettings]);

  // --- Storefront & Cart handlers ---
  const handleToggleFavorite = useCallback((productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [productId, ...prev]
    );
  }, []);

  const handleAddToCart = useCallback((product: MartProduct) => {
    if (product.stock <= 0) return;
    setSubmitError(null);
    setCart((prev) => {
      const existing = prev.find((e) => e.product.id === product.id);
      if (!existing) return [...prev, {product, qty: 1}];
      if (existing.qty >= product.stock) return prev;
      return prev.map((e) =>
        e.product.id === product.id ? {product, qty: e.qty + 1} : e
      );
    });
  }, []);

  const handleUpdateCartQty = useCallback((productId: string, nextQty: number) => {
    setSubmitError(null);
    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((e) => e.product.id !== productId);
      return prev.map((e) => {
        if (e.product.id !== productId) return e;
        const clamped = Math.min(e.product.stock, nextQty);
        return {...e, qty: clamped};
      });
    });
  }, []);

  const handleRemoveCartItem = useCallback((productId: string) => {
    setCart((prev) => prev.filter((e) => e.product.id !== productId));
  }, []);

  const handleRestoreCartItem = useCallback((entry: CartEntry) => {
    setCart((prev) => {
      const existing = prev.find((e) => e.product.id === entry.product.id);
      if (existing) return prev;
      return [...prev, entry];
    });
  }, []);

  const handleReorder = useCallback(
    (order: OrderRecord) => {
      const productMap = new Map(products.map((p) => [p.id, p]));
      const alerts: string[] = [];
      const rebuilt: CartEntry[] = [];

      for (const item of order.items) {
        const live = productMap.get(item.productId);
        if (!live || live.stock <= 0) {
          alerts.push(`${item.name} sedang habis dan tidak ditambahkan.`);
          continue;
        }
        const qty = Math.min(item.qty, live.stock);
        if (qty < item.qty) {
          alerts.push(`Stok ${live.name} tersisa ${live.stock}; jumlah disesuaikan.`);
        }
        rebuilt.push({product: live, qty});
      }

      if (rebuilt.length > 0) {
        setCart(rebuilt);
      }
      if (alerts.length > 0) {
        setStockAlerts(alerts.slice(0, 6));
      }
      setHistoryOpen(false);
      setCartOpen(true);
    },
    [products]
  );

  const handleAddAssistantItems = useCallback(
    (items: Array<{product: MartProduct; qty: number}>) => {
      if (items.length === 0) return;
      setCart((prev) => {
        const next = [...prev];
        for (const incoming of items) {
          const idx = next.findIndex((e) => e.product.id === incoming.product.id);
          if (idx >= 0) {
            const combined = Math.min(next[idx].qty + incoming.qty, incoming.product.stock);
            next[idx] = {product: incoming.product, qty: Math.max(1, combined)};
          } else {
            next.push({
              product: incoming.product,
              qty: Math.max(1, Math.min(incoming.qty, incoming.product.stock)),
            });
          }
        }
        return next;
      });
      setCartOpen(true);
    },
    []
  );

  const handleClearOrders = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.ordersHistory);
    } catch {
      // Ignore quota errors
    }
    setOrders([]);
  }, []);

  const handleDraftChange = useCallback((patch: Partial<BuyerDraft>) => {
    setDraft((prev) => ({...prev, ...patch}));
  }, []);

  const buildOrderRecordFromInput = useCallback(
    (
      orderId: string,
      syncedToServer: boolean,
      serverStatus: OrderRecord['serverStatus'],
      payload: CheckoutFormPayload,
      items: CartEntry[],
      totals: {itemsSubtotal: number; deliveryFee: number; total: number}
    ): OrderRecord => {
      const mappedItems = items.map((entry) => ({
        productId: entry.product.id,
        sku: entry.product.sku,
        name: entry.product.name,
        unit: entry.product.unit,
        qty: entry.qty,
        price: entry.product.price,
        subtotal: entry.product.price * entry.qty,
      }));

      const draftOrder = {
        orderId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerAddress: payload.customerAddress,
        paymentMethod: payload.paymentMethod,
        deliveryMode: payload.deliveryMode,
        distanceKm: payload.distanceKm,
        itemsSubtotal: totals.itemsSubtotal,
        deliveryFee: totals.deliveryFee,
        total: totals.total,
        notes: payload.notes,
        customerLat: payload.customerLat ?? null,
        customerLng: payload.customerLng ?? null,
        items: mappedItems,
      };

      const waMessage = buildWhatsappOrderMessage(coopInfo.coopName, draftOrder);
      const waUrl = buildWhatsappLink(effectiveSettings.adminWaNumber, waMessage);

      return {
        ...draftOrder,
        createdAt: new Date().toISOString(),
        syncedToServer,
        serverStatus,
        waMessage,
        waUrl,
      };
    },
    [coopInfo.coopName, effectiveSettings.adminWaNumber]
  );

  const handleSubmitCheckout = useCallback(
    async (payload: CheckoutFormPayload) => {
      if (submitLockRef.current || cart.length === 0) return;
      submitLockRef.current = true;
      setIsSubmittingOrder(true);
      setSubmitError(null);
      setRetryMessage(null);

      const snapshotItems = [...cart];
      const localSubtotal = snapshotItems.reduce(
        (sum, entry) => sum + entry.product.price * entry.qty,
        0
      );
      const localDeliveryFee =
        payload.deliveryMode === 'DELIVERY' ? Math.round(payload.deliveryFee) : 0;

      try {
        const res = await submitOrderToBridge(effectiveSettings, {
          ...payload,
          items: snapshotItems,
        });

        if (res.kind === 'tenant_mismatch') {
          setSubmitError(res.message);
          return;
        }

        if (res.kind === 'created') {
          const record = buildOrderRecordFromInput(
            res.orderId,
            true,
            'created',
            payload,
            snapshotItems,
            {
              itemsSubtotal: res.itemsSubtotal,
              deliveryFee: res.deliveryFee,
              total: res.total,
            }
          );
          setOrders(prependOrderHistory(record));
          setActiveOrder(record);
          setLastSubmittedItems(null);
          setCart([]);
          setDraft((prev) => ({...prev, notes: ''}));
          setStockAlerts([]);
          setCartOpen(false);
          void refreshCatalog({silent: true});
          return;
        }

        // HTTP 429 / network error / timeout -> keep cart, generate WA-TMP-XXXX
        const tempId = generateTempOrderRef();
        const fallbackRecord = buildOrderRecordFromInput(
          tempId,
          false,
          'server_busy',
          payload,
          snapshotItems,
          {
            itemsSubtotal: localSubtotal,
            deliveryFee: localDeliveryFee,
            total: localSubtotal + localDeliveryFee,
          }
        );
        setLastSubmittedItems(snapshotItems);
        setOrders(prependOrderHistory(fallbackRecord));
        setActiveOrder(fallbackRecord);
        setCartOpen(false);
      } finally {
        submitLockRef.current = false;
        setIsSubmittingOrder(false);
      }
    },
    [cart, settings, buildOrderRecordFromInput, refreshCatalog]
  );

  const handleRetryServerSubmit = useCallback(async () => {
    if (!activeOrder || activeOrder.syncedToServer || isRetryingOrder) return;
    setIsRetryingOrder(true);
    setRetryMessage(null);

    const retryItems: CartEntry[] =
      lastSubmittedItems && lastSubmittedItems.length > 0
        ? lastSubmittedItems
        : activeOrder.items.map((it) => ({
            product: {
              id: it.productId,
              sku: it.sku,
              name: it.name,
              category: '',
              price: it.price,
              stock: it.qty,
              unit: it.unit,
              description: '',
              photoUrl: '',
              status: 'TAMPIL',
            },
            qty: it.qty,
          }));

    try {
      const payload: CheckoutFormPayload = {
        customerName: activeOrder.customerName,
        customerPhone: activeOrder.customerPhone,
        customerAddress: activeOrder.customerAddress,
        paymentMethod: activeOrder.paymentMethod,
        deliveryMode: activeOrder.deliveryMode,
        distanceKm: activeOrder.distanceKm,
        deliveryFee: activeOrder.deliveryFee,
        notes: activeOrder.notes,
        customerLat: activeOrder.customerLat ?? null,
        customerLng: activeOrder.customerLng ?? null,
      };

      const res = await submitOrderToBridge(effectiveSettings, {
        ...payload,
        items: retryItems,
      });

      if (res.kind === 'created') {
        const updated = buildOrderRecordFromInput(
          res.orderId,
          true,
          'created',
          payload,
          retryItems,
          {
            itemsSubtotal: res.itemsSubtotal,
            deliveryFee: res.deliveryFee,
            total: res.total,
          }
        );
        setOrders(prependOrderHistory(updated));
        setActiveOrder(updated);
        setLastSubmittedItems(null);
        setCart([]);
        setStockAlerts([]);
        void refreshCatalog({silent: true});
      } else {
        setRetryMessage(res.message);
      }
    } finally {
      setIsRetryingOrder(false);
    }
  }, [activeOrder, isRetryingOrder, lastSubmittedItems, settings, buildOrderRecordFromInput, refreshCatalog]);

  const handleSaveSettings = useCallback(
    (next: MartSettings) => {
      if (!isAdmin) return;
      const saved = saveMartSettings(next);
      setSettings(saved);
      pendingLocalSettingsRef.current = true;
      setCoopInfo((prev) => ({
        ...prev,
        adminWaNumber: saved.adminWaNumber,
        coopLat: saved.delivery.coopLat,
        coopLng: saved.delivery.coopLng,
        delivery: saved.delivery,
        paymentInfo: saved.paymentInfo,
        settingsUpdatedAt: new Date().toISOString(),
      }));
      void saveSettingsToCentralDb(saved).then((res) => {
        pendingLocalSettingsRef.current = !res.ok;
        setAdminSyncBanner({
          kind: res.ok ? 'success' : 'warning',
          text: res.message,
        });
      });
    },
    [isAdmin]
  );

  const handleResetSettings = useCallback(() => {
    if (!isAdmin) return;
    const restored = resetMartSettings();
    setSettings(restored);
    pendingLocalSettingsRef.current = true;
    setCoopInfo((prev) => ({
      ...prev,
      adminWaNumber: restored.adminWaNumber,
      coopLat: restored.delivery.coopLat,
      coopLng: restored.delivery.coopLng,
      delivery: restored.delivery,
      paymentInfo: restored.paymentInfo,
      settingsUpdatedAt: new Date().toISOString(),
    }));
    void saveSettingsToCentralDb(restored).then((res) => {
      pendingLocalSettingsRef.current = !res.ok;
      setAdminSyncBanner({
        kind: res.ok ? 'success' : 'warning',
        text: res.message,
      });
    });
    setSettingsOpen(false);
  }, [isAdmin]);

  const jumpToCatalog = useCallback((category?: string) => {
    if (category) setActiveCategory(category);
    const el = document.getElementById('katalog');
    if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
  }, []);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.qty, 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.product.price * entry.qty, 0),
    [cart]
  );

  const syncState: LiveSyncState = isRefreshing
    ? 'updating'
    : sseConnected || dataSource === 'bridge' || dataSource === 'gas'
      ? 'live'
      : 'saved';

  const syncLabel =
    syncState === 'updating'
      ? 'Memperbarui...'
      : syncState === 'live'
        ? 'Stok Live'
        : 'Mode Tersimpan';

  const roleShortLabel =
    role === 'admin'
      ? 'Admin'
      : role === 'user'
        ? userProfile?.name.split(' ')[0] || 'User'
        : 'Pembeli';

  const detailQty = detailProduct
    ? cart.find((e) => e.product.id === detailProduct.id)?.qty || 0
    : 0;

  return (
    <div className="min-h-dvh bg-[#F6F7F9] text-[#132232]">
      {/* Clean 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E5EB] bg-white/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand mark */}
          <a
            href="#katalog"
            onClick={(e) => {
              e.preventDefault();
              jumpToCatalog('Semua');
            }}
            className="flex min-w-0 items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <StoreLogo
              logoUrl={coopInfo.logoUrl}
              coopName={coopInfo.coopName}
              themeColor={coopInfo.themeColor}
              accentColor={coopInfo.accentColor}
              size="sm"
            />
            <span className="truncate text-base font-bold tracking-tight text-[#132232]">
              {coopInfo.coopName}
            </span>
          </a>

          {/* Zone 2: Clean single-line text navigation */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 text-sm font-medium text-[#4A5665] md:flex"
          >
            <button
              type="button"
              onClick={() => jumpToCatalog('Semua')}
              className="whitespace-nowrap shrink-0 transition hover:text-[#132232]"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('Favorit')}
              className="whitespace-nowrap shrink-0 transition hover:text-[#132232]"
            >
              Favorit{favorites.length > 0 ? ` (${favorites.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="whitespace-nowrap shrink-0 transition hover:text-[#132232]"
            >
              Pesanan{orders.length > 0 ? ` (${orders.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => openAccessModal()}
              className="whitespace-nowrap shrink-0 transition hover:text-[#132232]"
            >
              {roleShortLabel}
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Buka keranjang (${totalCartItems} barang)`}
              className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white transition hover:opacity-95 whitespace-nowrap shrink-0 sm:text-sm"
              style={{backgroundColor: coopInfo.themeColor}}
            >
              <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Keranjang</span>
              {totalCartItems > 0 && (
                <span className="tabular-nums opacity-95">({totalCartItems})</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pb-28 pt-4 sm:space-y-8 sm:px-6 sm:pb-16 sm:pt-6 print:hidden">
        {/* Inviting Storefront Hero with Studio Photo & Measured Scrim */}
        <section
          aria-label="Profil koperasi"
          className="relative overflow-hidden rounded-2xl bg-[#16341A] shadow-sm"
        >
          <img
            src={HERO_BANNER_IMAGE}
            alt="Suasana etalase modern KDKMP Desa Gintangan"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0F2412]/90 via-[#112A14]/72 to-[#112A14]/35"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:min-h-[280px] lg:flex-row lg:items-end lg:p-10">
            <div className="max-w-2xl space-y-3 text-white">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      syncState === 'live'
                        ? 'bg-emerald-400'
                        : syncState === 'updating'
                          ? 'bg-amber-300'
                          : 'bg-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                  {syncLabel}
                </span>
                {lastFetchedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Diperbarui {formatRelativeTime(lastFetchedAt)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{coopInfo.coopAddress}</span>
              </p>

              <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl">
                {coopInfo.coopName}
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
                {coopInfo.coopTagline} Cek stok tersedia secara langsung, hitung ongkir Delivery Order, dan lanjutkan pesanan nyaman melalui WhatsApp.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => jumpToCatalog('Semua')}
                  className="inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-bold text-[#132232] transition hover:brightness-95 whitespace-nowrap active:scale-[0.98]"
                  style={{backgroundColor: coopInfo.accentColor}}
                >
                  Belanja Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => void refreshCatalog()}
                  disabled={isRefreshing}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 disabled:opacity-60 whitespace-nowrap active:scale-[0.98]"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Segarkan Stok
                </button>
                <button
                  type="button"
                  onClick={() => setAssistantOpen(true)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/20 px-4 text-sm font-semibold text-amber-100 backdrop-blur-xs transition hover:bg-amber-400/30 whitespace-nowrap active:scale-[0.98]"
                  title="Bantu susun daftar belanja dan resep masakan sesuai stok tersedia"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Asisten Belanja AI</span>
                </button>
              </div>
            </div>

            <p className="max-w-xs text-xs leading-relaxed text-white/80">
              Perantara pesanan & kalkulator ongkir. Transaksi resmi, pemotongan stok gudang, & Kas Retail tetap diproses di POS KDKMP Desa Gintangan.
            </p>
          </div>
        </section>

        {/* Simple 3-step guide for first-time / village buyers */}
        <section
          aria-label="Cara belanja mudah"
          className="grid grid-cols-1 gap-3 border-b border-[#E2E5EB] pb-5 sm:grid-cols-3 sm:gap-6"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{backgroundColor: coopInfo.themeColor}}
            >
              1
            </span>
            <div>
              <p className="text-sm font-bold text-[#132232]">Pilih Barang</p>
              <p className="text-xs leading-relaxed text-[#556171]">
                Ketuk tombol <strong>Tambah</strong> pada barang yang ingin dibeli.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{backgroundColor: coopInfo.themeColor}}
            >
              2
            </span>
            <div>
              <p className="text-sm font-bold text-[#132232]">Isi Alamat via GPS</p>
              <p className="text-xs leading-relaxed text-[#556171]">
                Buka <strong>Keranjang</strong>, tekan <strong>GPS</strong> agar alamat & ongkir otomatis terisi.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{backgroundColor: coopInfo.themeColor}}
            >
              3
            </span>
            <div>
              <p className="text-sm font-bold text-[#132232]">Kirim ke WhatsApp</p>
              <p className="text-xs leading-relaxed text-[#556171]">
                Tunggu balasan admin untuk konfirmasi stok & total sebelum bayar.
              </p>
            </div>
          </div>
        </section>

        {/* Quiet access & convenience row */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[#E2E5EB] pb-4 text-xs text-[#4A5665] sm:text-sm">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span>Stok tersedia terhubung otomatis</span>
            <span aria-hidden="true" className="hidden text-[#CBD2DC] sm:inline">·</span>
            <span>Estimasi ongkir transparan</span>
            <span aria-hidden="true" className="hidden text-[#CBD2DC] sm:inline">·</span>
            <span>Konfirmasi ramah via WhatsApp</span>
          </div>

          <button
            type="button"
            onClick={() => openAccessModal()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#132232] underline decoration-[#CBD2DC] underline-offset-4 transition hover:decoration-[#1B5E20] whitespace-nowrap"
          >
            {isAdmin ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : role === 'user' ? (
              <UserCheck className="h-4 w-4 text-[#1B5E20]" aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-[#647080]" aria-hidden="true" />
            )}
            <span>
              {isAdmin
                ? 'Mode Admin Aktif'
                : role === 'user'
                  ? `Halo, ${roleShortLabel}`
                  : 'Masuk User / Admin'}
            </span>
          </button>
        </div>

        {/* Admin-only quick management bar */}
        {isAdmin && (
          <section
            aria-label="Aksi cepat Admin"
            className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950 sm:text-sm">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>Akses Admin aktif — Data User, pengaturan, & foto produk khusus Admin.</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={requestOpenUsersManager}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#132232] ring-1 ring-emerald-200 transition hover:bg-emerald-100/50 whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5" style={{color: coopInfo.themeColor}} aria-hidden="true" />
                Data User ({usersDirectory.length})
              </button>
              <button
                type="button"
                onClick={() => requestOpenImageManager()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#132232] ring-1 ring-emerald-200 transition hover:bg-emerald-100/50 whitespace-nowrap"
              >
                <ImageIcon className="h-3.5 w-3.5" style={{color: coopInfo.themeColor}} aria-hidden="true" />
                Kelola Gambar Produk
              </button>
              <button
                type="button"
                onClick={requestOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#132232] ring-1 ring-emerald-200 transition hover:bg-emerald-100/50 whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" style={{color: coopInfo.themeColor}} aria-hidden="true" />
                Pengaturan Ongkir & WA
              </button>
              <button
                type="button"
                onClick={handleAdminLock}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100/70 whitespace-nowrap"
              >
                Kunci Admin
              </button>
            </div>
          </section>
        )}

        {isAdmin && adminSyncBanner && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs sm:text-sm ${
              adminSyncBanner.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2">
              {adminSyncBanner.kind === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              )}
              <span>{adminSyncBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdminSyncBanner(null)}
              aria-label="Tutup status sinkronisasi"
              className="shrink-0 rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Cart adjusted toast when drawer is closed */}
        {!cartOpen && stockAlerts.length > 0 && (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:text-sm"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{stockAlerts[0]}</span>
            </div>
            <button
              type="button"
              onClick={() => setStockAlerts([])}
              className="shrink-0 font-bold underline underline-offset-2"
            >
              OK
            </button>
          </div>
        )}

        {/* Storefront catalog */}
        <CatalogSection
          products={products}
          cart={cart}
          favorites={favorites}
          imageOverrides={imageOverrides}
          isAdmin={isAdmin}
          activeCategory={activeCategory}
          onlyReady={onlyReady}
          isLoading={isLoadingCatalog}
          warning={catalogWarning}
          themeColor={coopInfo.themeColor}
          accentColor={coopInfo.accentColor}
          onCategoryChange={setActiveCategory}
          onOnlyReadyChange={setOnlyReady}
          onAdd={handleAddToCart}
          onUpdateQty={handleUpdateCartQty}
          onToggleFavorite={handleToggleFavorite}
          onSelectProduct={(prod) => setDetailProduct(prod)}
          onEditImage={(id) => requestOpenImageManager(id)}
          onRefresh={() => void refreshCatalog()}
        />
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#E2E5EB] bg-white pb-24 pt-8 sm:pb-10 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-6 sm:text-left">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#132232]">{coopInfo.coopName}</p>
            <p className="max-w-lg text-xs text-[#556171]">
              Etalase stok tersedia & perantara pesanan WhatsApp. Pembayaran resmi, pemotongan stok gudang, dan pencatatan Kas Retail diproses di POS KDKMP Desa Gintangan.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <PWAInstallButton themeColor={coopInfo.themeColor} />
            <button
              type="button"
              onClick={requestOpenSettings}
              aria-label="Pengaturan Ongkir & WA (Khusus Admin)"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-4 text-xs font-semibold text-[#2D3B4D] transition hover:bg-slate-50 whitespace-nowrap"
            >
              {isAdmin ? (
                <Settings className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-[#647080]" aria-hidden="true" />
              )}
              <span>{isAdmin ? 'Pengaturan Ongkir & WA' : 'Pengaturan (Admin)'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile sticky thumb navigation + optional compact cart trigger */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E5EB] bg-white/95 backdrop-blur-sm md:hidden print:hidden">
        {totalCartItems > 0 && !cartOpen && !activeOrder && (
          <div className="border-b border-[#EEF1F5] px-3 py-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-white shadow-xs"
              style={{backgroundColor: coopInfo.themeColor}}
            >
              <span className="truncate text-xs font-semibold">
                {totalCartItems} barang · <span className="tabular-nums">{formatRp(cartSubtotal)}</span>
              </span>
              <span className="shrink-0 text-xs font-bold whitespace-nowrap">
                Lihat Keranjang & Ongkir
              </span>
            </button>
          </div>
        )}

        <nav
          aria-label="Navigasi bawah mobile"
          className="grid grid-cols-4 px-2 py-1.5 text-[11px] font-medium text-[#556171]"
        >
          <button
            type="button"
            onClick={() => jumpToCatalog('Semua')}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 ${
              activeCategory !== 'Favorit' ? 'font-semibold text-[#132232]' : ''
            }`}
          >
            <Store className="h-4 w-4" aria-hidden="true" />
            <span>Katalog</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToCatalog('Favorit')}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 ${
              activeCategory === 'Favorit' ? 'font-semibold text-[#132232]' : ''
            }`}
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            <span>Favorit{favorites.length > 0 ? ` (${favorites.length})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>Pesanan</span>
          </button>
          <button
            type="button"
            onClick={() => openAccessModal()}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1"
          >
            {isAdmin ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="truncate max-w-full px-1">{roleShortLabel}</span>
          </button>
        </nav>
      </div>

      {/* Drawers & Modals */}
      <CartDrawer
        open={cartOpen}
        cart={cart}
        draft={draft}
        userProfile={userProfile}
        settings={effectiveSettings}
        themeColor={coopInfo.themeColor}
        accentColor={coopInfo.accentColor}
        stockAlerts={stockAlerts}
        isSubmitting={isSubmittingOrder}
        submitError={submitError}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onRestoreItem={handleRestoreCartItem}
        onClearAlerts={() => setStockAlerts([])}
        onDraftChange={handleDraftChange}
        onSubmit={(payload) => void handleSubmitCheckout(payload)}
      />

      <ProductDetailModal
        product={detailProduct}
        qtyInCart={detailQty}
        isFavorite={detailProduct ? favorites.includes(detailProduct.id) : false}
        isAdmin={isAdmin}
        imageOverrides={imageOverrides}
        themeColor={coopInfo.themeColor}
        onClose={() => setDetailProduct(null)}
        onAdd={handleAddToCart}
        onUpdateQty={handleUpdateCartQty}
        onToggleFavorite={handleToggleFavorite}
        onEditImage={(id) => requestOpenImageManager(id)}
      />

      <OrderSummaryModal
        order={activeOrder}
        coopName={coopInfo.coopName}
        paymentInfo={effectiveSettings.paymentInfo}
        themeColor={coopInfo.themeColor}
        accentColor={coopInfo.accentColor}
        isAdmin={isAdmin}
        isRetrying={isRetryingOrder}
        retryMessage={retryMessage}
        onRetryServer={() => void handleRetryServerSubmit()}
        onOpenSettings={requestOpenSettings}
        onClose={() => {
          setActiveOrder(null);
          setRetryMessage(null);
        }}
      />

      <OrderHistoryDrawer
        open={historyOpen}
        orders={orders}
        adminWaNumber={effectiveSettings.adminWaNumber}
        themeColor={coopInfo.themeColor}
        onClose={() => setHistoryOpen(false)}
        onViewOrder={(ord) => {
          setHistoryOpen(false);
          setActiveOrder(ord);
        }}
        onReorder={handleReorder}
        onClearOrders={handleClearOrders}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      <SmartShoppingAssistantModal
        open={assistantOpen}
        products={products}
        coopName={coopInfo.coopName}
        themeColor={coopInfo.themeColor}
        accentColor={coopInfo.accentColor}
        onClose={() => setAssistantOpen(false)}
        onAddItemsToCart={handleAddAssistantItems}
      />

      <AccessModal
        open={accessOpen}
        initialTab={accessInitialTab}
        role={role}
        userProfile={userProfile}
        themeColor={coopInfo.themeColor}
        accentColor={coopInfo.accentColor}
        notice={accessNotice}
        onClose={() => {
          setAccessOpen(false);
          setAccessNotice(null);
        }}
        onSelectBuyer={handleSelectBuyer}
        onSaveUser={handleSaveUser}
        onClearUser={handleClearUser}
        onAdminUnlocked={handleAdminUnlocked}
        onAdminLock={handleAdminLock}
        onOpenSettings={requestOpenSettings}
        onOpenImageManager={() => requestOpenImageManager()}
        onOpenUsersManager={requestOpenUsersManager}
        usersCount={isAdmin ? usersDirectory.length : undefined}
      />

      <AdminUsersModal
        open={usersModalOpen && isAdmin}
        isAdmin={isAdmin}
        users={usersDirectory}
        themeColor={coopInfo.themeColor}
        onClose={() => setUsersModalOpen(false)}
        onSyncOne={handleSyncUserOne}
        onSyncAll={handleSyncAllUsers}
        onDeleteUser={handleDeleteDirectoryUser}
      />

      <ProductImageManagerModal
        open={imageManagerOpen && isAdmin}
        products={products}
        settings={effectiveSettings}
        imageOverrides={imageOverrides}
        initialProductId={imageManagerProductId}
        themeColor={coopInfo.themeColor}
        onClose={() => setImageManagerOpen(false)}
        onSetOverride={handleSetImageOverride}
        onRemoveOverride={handleRemoveImageOverride}
        onClearAllOverrides={handleClearAllImageOverrides}
      />

      <MartSettingsModal
        open={settingsOpen && isAdmin}
        isAdmin={isAdmin}
        settings={effectiveSettings}
        themeColor={coopInfo.themeColor}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onReset={handleResetSettings}
      />

      <OfflineIndicator />
    </div>
  );
}
