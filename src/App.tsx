import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Heart,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import {
  DEMO_PRODUCTS,
  extractShareConfigFromLocation,
  formatRupiah,
  getProductTypeLabel,
  loadStoreConfig,
  resetStoreConfig,
  saveStoreConfig,
  type CartItem,
  type CatalogSource,
  type MarketplaceOrderPayload,
  type Product,
  type ProductType,
  type ShareLocation,
  type StoreConfig,
} from './config/store';
import {fetchPublicCatalog} from './lib/catalogApi';
import {flushPendingOrderOutbox} from './lib/orderService';
import {
  appendOrderRecord,
  clearProductOverrides,
  markOrderSynced,
  mergeCatalogWithOverrides,
  readMembers,
  readOrderRecords,
  readProductOverrides,
  readRoleSession,
  updateMemberProfile,
  updateOrderRecordStatus,
  writeOrderRecords,
  writeProductOverrides,
  writeRoleSession,
  type MemberAccount,
  type OrderStatus,
  type ProductOverrides,
  type RoleSession,
  type StoredOrderRecord,
} from './lib/roleStore';
import {
  clearCatalogCache,
  getRemainingCooldownSeconds,
  readCart,
  REFRESH_COOLDOWN_SECONDS,
  writeCart,
  writeLastManualRefresh,
} from './lib/storage';
import {AccountModal, type AccountTab} from './components/AccountModal';
import {AdminPanelDrawer} from './components/AdminPanelDrawer';
import {CartDrawer} from './components/CartDrawer';
import {ProductDetailDrawer} from './components/ProductDetailDrawer';
import {ProductMedia} from './components/ProductMedia';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SetupModal} from './components/SetupModal';
import {StoreLogo} from './components/StoreLogo';
import {UserPanelDrawer} from './components/UserPanelDrawer';

const ALL_CATEGORY = 'Semua';
const HERO_IMAGE_URL = '/src/assets/images/hero_kdkmp_market_1798783139990.jpg';

type SortOption = 'default' | 'price_asc' | 'price_desc' | 'name_asc';

function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 1) return 'baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} jam lalu`;
}

function getSourceLabel(source: CatalogSource, isStale?: boolean): string {
  if (source === 'demo') return 'Contoh barang';
  if (source === 'bridge') return 'Katalog Live (Internal)';
  if (source === 'static') return 'Daftar harga terbaru';
  if (source === 'cache') return isStale ? 'Tersimpan di HP (memuat ulang...)' : 'Tersimpan di HP';
  return 'Katalog Live (Sheets)';
}

export default function App() {
  const autoConnectedNameRef = useRef<string>('');
  const [config, setConfig] = useState<StoreConfig>(() => {
    const shared = extractShareConfigFromLocation();
    if (shared) {
      const saved = saveStoreConfig(shared.config);
      clearCatalogCache(saved.tenantId);
      autoConnectedNameRef.current = saved.storeName;
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', shared.cleanedUrl);
      }
      return saved;
    }
    return loadStoreConfig();
  });
  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [catalogSource, setCatalogSource] = useState<CatalogSource>('demo');
  const [lastFetchedAt, setLastFetchedAt] = useState<number>(Date.now());
  const [catalogNotice, setCatalogNotice] = useState<string>('');
  const [isStale, setIsStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState<number>(() =>
    getRemainingCooldownSeconds(loadStoreConfig().tenantId)
  );

  // Role state (Pembeli = default guest, User = member, Admin = store owner)
  const [roleSession, setRoleSession] = useState<RoleSession>(() =>
    readRoleSession(loadStoreConfig().tenantId)
  );
  const [members, setMembers] = useState<MemberAccount[]>(() =>
    readMembers(loadStoreConfig().tenantId)
  );
  const [orders, setOrders] = useState<StoredOrderRecord[]>(() =>
    readOrderRecords(loadStoreConfig().tenantId)
  );
  const [overrides, setOverrides] = useState<ProductOverrides>(() =>
    readProductOverrides(loadStoreConfig().tenantId)
  );

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountInitialTab, setAccountInitialTab] = useState<AccountTab>('user');
  const [accountReason, setAccountReason] = useState('');
  const [pendingAdminTarget, setPendingAdminTarget] = useState<'panel' | 'setup'>('panel');
  const [userPanelOpen, setUserPanelOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'ALL' | ProductType>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => readCart(loadStoreConfig().tenantId));
  const [toast, setToast] = useState<string>('');
  const [heroImgError, setHeroImgError] = useState(false);

  const logoTapRef = useRef<{count: number; resetTimer: number | null}>({
    count: 0,
    resetTimer: null,
  });

  // Effective product list combining live/static/demo feed with local Admin overrides
  const products = useMemo(
    () => mergeCatalogWithOverrides(rawProducts, overrides),
    [rawProducts, overrides]
  );

  const hasOverrides =
    Object.keys(overrides.patched).length > 0 ||
    overrides.added.length > 0 ||
    overrides.deletedIds.length > 0;

  const activeMember = useMemo(() => {
    if (roleSession.role !== 'user' || !roleSession.memberId) return null;
    return members.find((m) => m.id === roleSession.memberId) ?? null;
  }, [roleSession, members]);

  // Sync dynamic white-label CSS variables & document metadata
  useEffect(() => {
    document.documentElement.style.setProperty('--brand-primary', config.themeColor);
    document.documentElement.style.setProperty('--brand-accent', config.accentColor);
    document.title = config.storeName;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', config.themeColor);
  }, [config.themeColor, config.accentColor, config.storeName]);

  const requireAdminFor = useCallback(
    (target: 'panel' | 'setup', reason = '') => {
      if (roleSession.role === 'admin') {
        if (target === 'setup') setSetupOpen(true);
        else setAdminPanelOpen(true);
        return;
      }
      setPendingAdminTarget(target);
      setAccountInitialTab('admin');
      setAccountReason(
        reason ||
          (target === 'setup'
            ? 'Masuk sebagai Admin untuk mengatur lokasi marketplace, ongkir, dan profil toko.'
            : 'Masuk sebagai Admin untuk mengelola pesanan, harga barang, dan toko.')
      );
      setAccountModalOpen(true);
    },
    [roleSession.role]
  );

  // Support /setup, #setup, /admin, #admin — always gated by Admin role
  useEffect(() => {
    const checkRoute = () => {
      if (window.location.pathname === '/setup' || window.location.hash === '#setup') {
        requireAdminFor('setup');
      } else if (window.location.pathname === '/admin' || window.location.hash === '#admin') {
        requireAdminFor('panel');
      }
    };
    checkRoute();
    window.addEventListener('hashchange', checkRoute);
    window.addEventListener('popstate', checkRoute);
    return () => {
      window.removeEventListener('hashchange', checkRoute);
      window.removeEventListener('popstate', checkRoute);
    };
  }, [requireAdminFor]);

  // Load isolated per-tenant data whenever tenantId changes
  useEffect(() => {
    setCart(readCart(config.tenantId));
    setCooldownLeft(getRemainingCooldownSeconds(config.tenantId));
    setRoleSession(readRoleSession(config.tenantId));
    setMembers(readMembers(config.tenantId));
    setOrders(readOrderRecords(config.tenantId));
    setOverrides(readProductOverrides(config.tenantId));
  }, [config.tenantId]);

  useEffect(() => {
    writeCart(config.tenantId, cart);
  }, [config.tenantId, cart]);

  useEffect(() => {
    writeRoleSession(config.tenantId, roleSession);
  }, [config.tenantId, roleSession]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft(getRemainingCooldownSeconds(config.tenantId));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft, config.tenantId]);

  const applyRemoteStorePatch = useCallback(
    (activeConfig: StoreConfig, patch?: Partial<StoreConfig>) => {
      if (!patch) return;
      const candidate = saveStoreConfig({...activeConfig, ...patch});
      if (JSON.stringify(candidate) !== JSON.stringify(activeConfig)) {
        setConfig(candidate);
      }
    },
    []
  );

  const loadCatalog = useCallback(
    async (activeConfig: StoreConfig, forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);

      const result = await fetchPublicCatalog(activeConfig, {
        forceRefresh,
        onBackgroundUpdate: (fresh) => {
          setRawProducts(fresh.products);
          setCatalogSource(fresh.source);
          setLastFetchedAt(fresh.fetchedAt);
          setIsStale(Boolean(fresh.isStale));
          setCatalogNotice(fresh.notice || '');
          applyRemoteStorePatch(activeConfig, fresh.remoteStorePatch);
        },
      });
      setRawProducts(result.products);
      setCatalogSource(result.source);
      setLastFetchedAt(result.fetchedAt);
      setIsStale(Boolean(result.isStale));
      setCatalogNotice(result.notice || '');
      applyRemoteStorePatch(activeConfig, result.remoteStorePatch);

      setLoading(false);
      setRefreshing(false);
    },
    [applyRemoteStorePatch]
  );

  useEffect(() => {
    void loadCatalog(config, false);
  }, [config, loadCatalog]);

  // Automatically flush any queued village orders that couldn't sync while signal was weak/offline
  useEffect(() => {
    const syncOutbox = () => {
      void flushPendingOrderOutbox(config).then((syncedIds) => {
        if (syncedIds.length > 0) {
          setOrders(markOrderSynced(config.tenantId, syncedIds));
        }
      });
    };
    syncOutbox();
    window.addEventListener('online', syncOutbox);
    return () => window.removeEventListener('online', syncOutbox);
  }, [config]);

  // Keep cart stock bounds synced with effective products list (including Admin edits)
  useEffect(() => {
    if (products.length === 0) return;
    setCart((prev) => {
      const next = prev
        .map((item) => {
          const latest = products.find((p) => p.id === item.product.id);
          if (!latest || latest.stok_tersedia <= 0) return null;
          return {
            product: latest,
            qty: Math.min(item.qty, latest.stok_tersedia),
          };
        })
        .filter((entry): entry is CartItem => entry !== null);
      if (
        next.length === prev.length &&
        next.every(
          (entry, i) =>
            entry.product.id === prev[i].product.id &&
            entry.qty === prev[i].qty &&
            entry.product.harga === prev[i].product.harga
        )
      ) {
        return prev;
      }
      return next;
    });
  }, [products]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? '' : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    if (autoConnectedNameRef.current) {
      const connectedName = autoConnectedNameRef.current;
      autoConnectedNameRef.current = '';
      showToast(`Terhubung ke ${connectedName}`);
    }
  }, [showToast]);

  const handleManualRefresh = async () => {
    const remaining = getRemainingCooldownSeconds(config.tenantId);
    if (remaining > 0 || refreshing) {
      setCooldownLeft(remaining);
      return;
    }
    writeLastManualRefresh(config.tenantId, Date.now());
    setCooldownLeft(REFRESH_COOLDOWN_SECONDS);
    await loadCatalog(config, true);
    showToast('Katalog diperbarui');
  };

  const handleLogoClick = () => {
    const state = logoTapRef.current;
    state.count += 1;
    if (state.resetTimer) window.clearTimeout(state.resetTimer);
    if (state.count >= 5) {
      state.count = 0;
      requireAdminFor('setup');
      return;
    }
    state.resetTimer = window.setTimeout(() => {
      state.count = 0;
    }, 2200);
  };

  const handleSaveConfig = (nextConfig: StoreConfig) => {
    const saved = saveStoreConfig(nextConfig);
    clearCatalogCache(saved.tenantId);
    setSelectedType('ALL');
    setSelectedCategory(ALL_CATEGORY);
    setConfig(saved);
    showToast('Profil toko disimpan');
  };

  const handleResetConfig = () => {
    const fallback = resetStoreConfig();
    clearCatalogCache(config.tenantId);
    setSelectedType('ALL');
    setSelectedCategory(ALL_CATEGORY);
    setConfig(fallback);
    showToast('Kembali ke mode demo');
  };

  const handleAddToCart = (product: Product, qty = 1) => {
    if (product.stok_tersedia <= 0) return;
    setCart((prev) => {
      const existing = prev.find((entry) => entry.product.id === product.id);
      if (!existing) {
        return [...prev, {product, qty: Math.min(qty, product.stok_tersedia)}];
      }
      const nextQty = Math.min(existing.qty + qty, product.stok_tersedia);
      return prev.map((entry) =>
        entry.product.id === product.id ? {product, qty: nextQty} : entry
      );
    });
    showToast(`${product.nama} ditambahkan`);
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((entry) => entry.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((entry) =>
        entry.product.id === productId
          ? {...entry, qty: Math.min(nextQty, entry.product.stok_tersedia)}
          : entry
      )
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((entry) => entry.product.id !== productId));
  };

  const handleClearCart = () => setCart([]);

  // --- Role handlers ---
  const handleRoleButtonClick = () => {
    if (roleSession.role === 'admin') {
      setAdminPanelOpen(true);
      return;
    }
    if (roleSession.role === 'user' && activeMember) {
      setUserPanelOpen(true);
      return;
    }
    setAccountInitialTab('user');
    setAccountReason('');
    setAccountModalOpen(true);
  };

  const handleMemberAuthenticated = (member: MemberAccount) => {
    setMembers(readMembers(config.tenantId));
    setRoleSession({role: 'user', memberId: member.id});
    showToast(`Masuk sebagai ${member.name.split(' ')[0]}`);
  };

  const handleAdminAuthenticated = () => {
    setRoleSession({role: 'admin'});
    if (pendingAdminTarget === 'setup') {
      setSetupOpen(true);
    } else {
      setAdminPanelOpen(true);
    }
    setPendingAdminTarget('panel');
    showToast('Mode Admin aktif');
  };

  const handleLogoutToGuest = () => {
    setRoleSession({role: 'pembeli'});
    showToast('Kembali ke mode Pembeli');
  };

  const handleToggleFavorite = (productId: string) => {
    if (roleSession.role !== 'user' || !activeMember) {
      setAccountInitialTab('user');
      setAccountReason('Masuk atau daftar sebagai User untuk menyimpan produk favorit.');
      setAccountModalOpen(true);
      return;
    }
    const exists = activeMember.favorites.includes(productId);
    const nextFavs = exists
      ? activeMember.favorites.filter((id) => id !== productId)
      : [...activeMember.favorites, productId];
    const updatedMembers = updateMemberProfile(config.tenantId, activeMember.id, {
      favorites: nextFavs,
    });
    setMembers(updatedMembers);
    showToast(exists ? 'Dihapus dari favorit' : 'Disimpan ke favorit');
  };

  const handleUpdateMemberProfile = (patch: {name: string; address: string}) => {
    if (!activeMember) return;
    const updated = updateMemberProfile(config.tenantId, activeMember.id, patch);
    setMembers(updated);
  };

  const handleOrderPlaced = useCallback(
    (
      order: MarketplaceOrderPayload,
      syncStatus: 'sent' | 'skipped_demo' | 'timeout_or_error'
    ) => {
      const next = appendOrderRecord(config.tenantId, {
        order,
        status: 'BARU',
        role: roleSession.role === 'user' ? 'user' : 'pembeli',
        memberId: roleSession.role === 'user' ? roleSession.memberId : undefined,
        syncStatus,
        updatedAt: new Date().toISOString(),
      });
      setOrders(next);
    },
    [config.tenantId, roleSession]
  );

  const handleOrderLocationUpdated = useCallback(
    (orderId: string, shareloc: ShareLocation) => {
      setOrders((prev) => {
        const next = prev.map((rec) =>
          rec.order.order_id === orderId
            ? {
                ...rec,
                order: {...rec.order, shareloc, maps_url: shareloc.maps_url},
                updatedAt: new Date().toISOString(),
              }
            : rec
        );
        writeOrderRecords(config.tenantId, next);
        return next;
      });
    },
    [config.tenantId]
  );

  const handleReorder = (rec: StoredOrderRecord) => {
    const restocked: CartItem[] = [];
    for (const item of rec.order.items) {
      const product = products.find((p) => p.id === item.id);
      if (product && product.stok_tersedia > 0) {
        restocked.push({product, qty: Math.min(item.qty, product.stok_tersedia)});
      }
    }
    if (restocked.length === 0) {
      showToast('Produk di pesanan ini sedang habis');
      return;
    }
    setCart(restocked);
    setUserPanelOpen(false);
    setCartOpen(true);
  };

  // --- Admin handlers ---
  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders(updateOrderRecordStatus(config.tenantId, orderId, status));
  };

  const handlePatchProduct = (productId: string, patch: Partial<Product>) => {
    setOverrides((prev) => {
      const isAdded = prev.added.some((p) => p.id === productId);
      const next: ProductOverrides = isAdded
        ? {
            ...prev,
            added: prev.added.map((p) => (p.id === productId ? {...p, ...patch} : p)),
          }
        : {
            ...prev,
            patched: {
              ...prev.patched,
              [productId]: {...prev.patched[productId], ...patch},
            },
          };
      writeProductOverrides(config.tenantId, next);
      return next;
    });
  };

  const handleAddProduct = (product: Product) => {
    setOverrides((prev) => {
      const next: ProductOverrides = {
        ...prev,
        added: [product, ...prev.added],
      };
      writeProductOverrides(config.tenantId, next);
      return next;
    });
    showToast(`${product.nama} ditambahkan`);
  };

  const handleDeleteProduct = (productId: string) => {
    setOverrides((prev) => {
      const next: ProductOverrides = {
        patched: prev.patched,
        added: prev.added.filter((p) => p.id !== productId),
        deletedIds: Array.from(new Set([...prev.deletedIds, productId])),
      };
      writeProductOverrides(config.tenantId, next);
      return next;
    });
    showToast('Produk dihapus dari tampilan lokal');
  };

  const handleResetOverrides = () => {
    clearProductOverrides(config.tenantId);
    setOverrides({patched: {}, added: [], deletedIds: []});
    showToast('Produk kembali sesuai sumber katalog');
  };

  const typeCounts = useMemo(() => {
    let subsidi = 0;
    let nonSubsidi = 0;
    let umkm = 0;
    for (const item of products) {
      if (item.jenis_barang === 'SUBSIDI') subsidi += 1;
      else if (item.jenis_barang === 'UMKM') umkm += 1;
      else nonSubsidi += 1;
    }
    return [
      {key: 'ALL' as const, label: 'Semua Jenis', count: products.length},
      {key: 'SUBSIDI' as const, label: 'Subsidi', count: subsidi},
      {key: 'NON_SUBSIDI' as const, label: 'Non-Subsidi', count: nonSubsidi},
      {key: 'UMKM' as const, label: 'UMKM', count: umkm},
    ];
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set(ALL_CATEGORY, products.length);
    for (const item of products) {
      const cat = item.kategori || 'Umum';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((item) => {
      const matchType = selectedType === 'ALL' || item.jenis_barang === selectedType;
      if (!matchType) return false;
      const matchCategory = selectedCategory === ALL_CATEGORY || item.kategori === selectedCategory;
      if (!matchCategory) return false;
      if (!q) return true;
      return (
        item.nama.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        getProductTypeLabel(item.jenis_barang).toLowerCase().includes(q) ||
        item.kode_produk.toLowerCase().includes(q) ||
        item.deskripsi_singkat.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.harga - b.harga);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.harga - a.harga);
    if (sortBy === 'name_asc') return [...list].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    return list;
  }, [products, searchQuery, selectedType, selectedCategory, sortBy]);

  const cartCount = useMemo(() => cart.reduce((sum, entry) => sum + entry.qty, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.product.harga * entry.qty, 0),
    [cart]
  );

  const getQtyInCart = (productId: string): number =>
    cart.find((entry) => entry.product.id === productId)?.qty ?? 0;

  const isFavorite = (productId: string): boolean =>
    Boolean(activeMember?.favorites.includes(productId));

  const roleButtonLabel =
    roleSession.role === 'admin'
      ? 'Admin'
      : activeMember
        ? activeMember.name.split(' ')[0]
        : 'Masuk';

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F7F9] text-[#132232]">
      {/* Slim sticky single-bar header (~56px) with subtle Merah Putih top hairline */}
      <header className="pt-safe sticky top-0 z-30 border-b border-[#E2E5EB] bg-white/95 backdrop-blur-md">
        <div
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, ${config.themeColor} 0%, ${config.themeColor} 68%, ${config.accentColor} 100%)`,
          }}
        />
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
          {/* Brand zone: logo clickable 5x to open /setup */}
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex min-w-0 shrink-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
            title={config.storeName}
          >
            <StoreLogo config={config} size="sm" />
            <span className="truncate font-display text-base font-bold tracking-tight text-[#132232] sm:text-lg whitespace-nowrap">
              {config.storeName}
            </span>
          </button>

          {/* Desktop inline search */}
          <div className="hidden max-w-md flex-1 md:block">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari beras, LPG 3kg, Minyakita, kopi, camilan..."
                className="h-10 w-full rounded-xl border border-[#D7DCE5] bg-[#F6F7F9] pl-10 pr-9 text-sm text-[#132232] placeholder:text-[#7B8694] transition focus:border-[var(--brand-primary)] focus:bg-white focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#647080] hover:text-[#132232]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>
          </div>

          {/* Right actions: Role/Account + Cart (labeled clearly on mobile for older villagers) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleRoleButtonClick}
              aria-label={`Akun saat ini: ${roleButtonLabel}`}
              style={
                roleSession.role === 'admin'
                  ? {borderColor: config.themeColor, color: config.themeColor}
                  : undefined
              }
              className="flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-2.5 text-xs font-semibold text-[#132232] transition hover:bg-[#F6F7F9] active:scale-[0.98] sm:h-11 sm:px-3 whitespace-nowrap shrink-0"
            >
              {roleSession.role === 'admin' ? (
                <ShieldCheck className="h-4 w-4 shrink-0" />
              ) : (
                <User className="h-4 w-4 shrink-0 text-[#556171]" />
              )}
              <span className="max-w-[74px] truncate">
                {roleSession.role === 'admin'
                  ? 'Admin'
                  : activeMember
                    ? activeMember.name.split(' ')[0]
                    : 'Akun'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Buka keranjang (${cartCount} barang)`}
              className="relative flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-2.5 text-xs font-semibold text-[#132232] transition hover:bg-[#F6F7F9] active:scale-[0.98] sm:h-11 sm:px-3.5 sm:text-sm"
            >
              <ShoppingBag className="h-4.5 w-4.5 shrink-0" style={{color: config.themeColor}} />
              <span className="whitespace-nowrap">Keranjang</span>
              {cartCount > 0 ? (
                <span
                  style={{backgroundColor: config.themeColor}}
                  className="flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none text-white tabular-nums"
                >
                  {cartCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-4 sm:px-6 sm:pt-6 ${
          cartCount > 0 ? 'pb-28 md:pb-16' : 'pb-16'
        }`}
      >
        {/* Merah Putih Editorial Split Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white shadow-xs sm:rounded-3xl">
          <div
            className="h-1 w-full"
            style={{
              background: `linear-gradient(90deg, ${config.themeColor} 0%, ${config.themeColor} 58%, ${config.accentColor} 100%)`,
            }}
          />
          <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
            <div className="flex flex-col justify-center p-5 sm:p-8 md:col-span-7 md:py-9 lg:p-10">
              <div className="flex items-center gap-3.5">
                <StoreLogo
                  config={config}
                  size="lg"
                  className="ring-2 ring-[#C9971C]/45"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#132232] sm:text-base">
                    {config.storeName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#556171]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" style={{color: config.themeColor}} />
                    <span className="truncate">{config.coopAddress}</span>
                  </p>
                </div>
              </div>

              <h1 className="text-balance mt-4 font-display text-[1.65rem] font-extrabold leading-[1.16] tracking-tight text-[#132232] sm:text-3xl lg:text-[2.4rem]">
                Pesan sembako &amp; barang harian jadi mudah.
              </h1>

              <p className="mt-2.5 max-w-[48ch] text-sm leading-relaxed text-[#475466] sm:text-[15px]">
                Etalase perantara untuk pesan lewat WhatsApp — tidak perlu daftar akun. Transaksi
                dan pembayaran sebenarnya tetap diproses melalui aplikasi{' '}
                <strong>KDKMP Desa Gintangan</strong>.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a
                  href="#katalog"
                  style={{backgroundColor: config.themeColor}}
                  className="inline-flex h-12 items-center gap-2 rounded-xl px-6 text-sm font-bold text-white transition hover:opacity-95 active:scale-[0.98] whitespace-nowrap"
                >
                  <span>Mulai Pilih Barang</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#cara-pesan"
                  className="inline-flex h-12 items-center px-3 text-sm font-semibold text-[#3C4A5C] underline-offset-4 transition hover:text-[#132232] hover:underline whitespace-nowrap"
                >
                  Cara Pesan
                </a>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#EAEDF2] pt-4 text-xs text-[#556171]">
                <span>Subsidi gratis ongkir antar</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Non-Subsidi &amp; UMKM min. {formatRupiah(config.minDeliveryAmount)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Pesan lewat WhatsApp</span>
              </div>
            </div>

            <div className="relative h-48 overflow-hidden bg-[#ECEFF4] sm:h-60 md:col-span-5 md:h-auto">
              {!heroImgError ? (
                <>
                  <img
                    src={HERO_IMAGE_URL}
                    alt={`Display produk ${config.storeName}`}
                    loading="eager"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover object-[72%_center]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#132232]/20 via-transparent to-[#C9971C]/10" />
                </>
              ) : (
                <div
                  className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center text-white"
                  style={{
                    background: `linear-gradient(135deg, ${config.themeColor}, #132232)`,
                  }}
                >
                  <StoreLogo config={config} size="lg" />
                  <span className="font-display text-xl font-bold">{config.storeName}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Catalog Section */}
        <section id="katalog" className="scroll-mt-20 pt-8 sm:pt-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#132232] sm:text-2xl">
                Katalog Produk
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#556171]">
                <span>{getSourceLabel(catalogSource, isStale)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Diperbarui {formatRelativeTime(lastFetchedAt)}</span>
                {hasOverrides ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Disesuaikan Admin</span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative inline-flex items-center">
                <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#556171]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Urutkan barang"
                  className="h-10 cursor-pointer appearance-none rounded-xl border border-[#D7DCE5] bg-white pl-8 pr-7 text-xs font-semibold text-[#132232] transition hover:border-[#BFC7D4] focus:border-[#C81D25] focus:outline-none"
                >
                  <option value="default">Urutan Biasa</option>
                  <option value="price_asc">Harga Paling Murah</option>
                  <option value="price_desc">Harga Paling Mahal</option>
                  <option value="name_asc">Nama A–Z</option>
                </select>
              </label>

              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing || cooldownLeft > 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D7DCE5] bg-white px-3.5 text-xs font-semibold text-[#132232] transition hover:bg-[#EFF1F5] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 tabular-nums"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>
                  {refreshing
                    ? 'Memuat...'
                    : cooldownLeft > 0
                      ? `Muat Ulang (${cooldownLeft}d)`
                      : 'Muat Ulang Harga'}
                </span>
              </button>
            </div>
          </div>

          {/* Mobile search bar */}
          <div className="mt-4 md:hidden">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647080]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk sembako atau UMKM..."
                className="h-11 w-full rounded-xl border border-[#D7DCE5] bg-white pl-10 pr-10 text-sm text-[#132232] placeholder:text-[#7B8694] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#647080]"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </label>
          </div>

          {catalogNotice ? (
            <div className="mt-4 rounded-xl border border-[#E7D8B1] bg-[#FCF8EC] px-4 py-2.5 text-xs font-medium text-[#6E530A]">
              {catalogNotice}
            </div>
          ) : null}

          {/* Horizontal product type filter buttons (Subsidi / Non-Subsidi / UMKM), wraps on desktop mice */}
          <nav
            aria-label="Filter jenis barang"
            className="no-scrollbar touch-pan-x -mx-4 mt-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap md:overflow-visible"
          >
            {typeCounts.map((entry) => {
              const active = selectedType === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setSelectedType(entry.key)}
                  style={
                    active
                      ? {backgroundColor: config.themeColor, borderColor: config.themeColor}
                      : undefined
                  }
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'text-white shadow-xs'
                      : 'border-[#D7DCE5] bg-white text-[#132232] hover:border-[#BFC7D4]'
                  }`}
                >
                  <span>{entry.label}</span>
                  <span
                    className={`tabular-nums text-[11px] font-medium ${
                      active ? 'text-white/80' : 'text-[#7B8694]'
                    }`}
                  >
                    {entry.count}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Horizontal scrollable category filter buttons on touch, wraps neatly on desktop Windows */}
          <nav
            aria-label="Filter kategori"
            className="no-scrollbar touch-pan-x -mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 md:flex-wrap md:overflow-visible"
          >
            {categoryCounts.map(([cat, count]) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition whitespace-nowrap ${
                    active
                      ? 'border-[#132232] bg-[#132232] text-white'
                      : 'border-[#E2E5EB] bg-white text-[#556171] hover:border-[#BFC7D4] hover:text-[#132232]'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`tabular-nums text-[10px] font-medium ${
                      active ? 'text-white/75' : 'text-[#8994A2]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>

          {searchQuery || selectedCategory !== ALL_CATEGORY || selectedType !== 'ALL' ? (
            <div className="mt-3 flex items-center justify-between text-xs text-[#556171]">
              <span className="tabular-nums">
                Menampilkan {filteredProducts.length} produk
                {selectedType !== 'ALL' ? ` (${getProductTypeLabel(selectedType)})` : ''}
                {selectedCategory !== ALL_CATEGORY ? ` di ${selectedCategory}` : ''}
                {searchQuery ? ` untuk “${searchQuery}”` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('ALL');
                  setSelectedCategory(ALL_CATEGORY);
                }}
                className="font-semibold text-[#132232] underline underline-offset-2"
              >
                Reset
              </button>
            </div>
          ) : null}

          {/* Product Grid */}
          {loading ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {Array.from({length: 8}).map((_, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white"
                >
                  <div className="aspect-[4/3] animate-pulse bg-[#EAECEF]" />
                  <div className="space-y-2 p-3 sm:p-4">
                    <div className="h-3 w-16 animate-pulse rounded bg-[#EAECEF]" />
                    <div className="h-4 w-full animate-pulse rounded bg-[#EAECEF]" />
                    <div className="h-5 w-24 animate-pulse rounded bg-[#EAECEF]" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-[#E2E5EB] bg-white px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-[#132232]">
                {products.length === 0
                  ? `Katalog ${config.storeName} masih kosong`
                  : 'Produk tidak ditemukan'}
              </p>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-sm text-[#556171]">
                {products.length === 0
                  ? 'Terhubung ke server toko, namun belum ada barang aktif yang diterbitkan (status bukan ARSIP).'
                  : 'Coba kata kunci lain atau pilih kategori “Semua”.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {products.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      disabled={refreshing || cooldownLeft > 0}
                      style={{backgroundColor: config.themeColor}}
                      className="h-10 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {refreshing
                        ? 'Memuat...'
                        : cooldownLeft > 0
                          ? `Muat Ulang (${cooldownLeft}d)`
                          : 'Muat Ulang Katalog'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRawProducts(DEMO_PRODUCTS);
                        setCatalogSource('demo');
                        setCatalogNotice('Menampilkan contoh barang lokal untuk simulasi belanja.');
                      }}
                      className="h-10 rounded-xl border border-[#D7DCE5] bg-white px-4 text-xs font-semibold text-[#132232] hover:bg-[#F6F7F9]"
                    >
                      Lihat Contoh Produk (Uji Coba)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedType('ALL');
                      setSelectedCategory(ALL_CATEGORY);
                    }}
                    style={{backgroundColor: config.themeColor}}
                    className="h-10 rounded-xl px-4 text-xs font-semibold text-white"
                  >
                    Tampilkan Semua Produk
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {filteredProducts.map((product, index) => {
                const isOut = product.stok_tersedia <= 0;
                const inCart = getQtyInCart(product.id);
                const maxInCart = !isOut && inCart >= product.stok_tersedia;
                const fav = isFavorite(product.id);

                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EEF0F4]">
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="h-full w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                      >
                        <ProductMedia
                          product={product}
                          eager={index < 4}
                          className={`${
                            isOut ? 'opacity-55 grayscale-[35%]' : 'group-hover:scale-[1.03]'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(product.id)}
                        aria-label={
                          fav
                            ? `Hapus ${product.nama} dari favorit`
                            : `Simpan ${product.nama} ke favorit`
                        }
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#3C4A5C] shadow-xs backdrop-blur-xs transition hover:bg-white active:scale-95"
                      >
                        <Heart
                          className={`h-4 w-4 ${fav ? 'fill-[#C81D25] text-[#C81D25]' : ''}`}
                        />
                      </button>

                      {isOut ? (
                        <span className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-[#132232]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                          Habis
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col p-3 sm:p-4">
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#556171]">
                        <span
                          style={
                            product.jenis_barang === 'SUBSIDI'
                              ? {color: '#1B5E20'}
                              : product.jenis_barang === 'UMKM'
                                ? {color: '#9A6700'}
                                : undefined
                          }
                          className={`shrink-0 ${
                            product.jenis_barang === 'SUBSIDI' || product.jenis_barang === 'UMKM'
                              ? 'font-semibold'
                              : ''
                          }`}
                        >
                          {product.jenis_barang === 'SUBSIDI'
                            ? 'Subsidi · Gratis antar'
                            : product.jenis_barang === 'UMKM'
                              ? 'Produk UMKM'
                              : 'Umum'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{product.satuan}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="mt-1 line-clamp-2 min-h-[2.45rem] text-left font-display text-[13.5px] font-bold leading-snug text-[#132232] hover:underline sm:text-[15px]"
                      >
                        {product.nama}
                      </button>

                      <div className="mt-auto pt-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <p
                            className="truncate font-display text-[15px] font-bold tabular-nums sm:text-base"
                            style={{color: isOut ? '#7B8694' : config.themeColor}}
                          >
                            {formatRupiah(product.harga)}
                          </p>
                          <p
                            className={`shrink-0 text-[11.5px] font-medium tabular-nums ${
                              isOut
                                ? 'text-[#B3261E]'
                                : product.stok_tersedia <= 5
                                  ? 'text-[#9A6700]'
                                  : 'text-[#556171]'
                            }`}
                          >
                            {isOut ? 'Habis' : `Sisa ${product.stok_tersedia}`}
                          </p>
                        </div>

                        <div className="mt-2.5">
                          {isOut ? (
                            <button
                              type="button"
                              disabled
                              className="flex h-10 w-full items-center justify-center rounded-xl bg-[#EEF0F4] text-xs font-semibold text-[#8994A2]"
                            >
                              Stok Habis
                            </button>
                          ) : inCart > 0 ? (
                            <div
                              className="flex h-10 w-full items-center justify-between rounded-xl border px-1"
                              style={{
                                borderColor: config.themeColor,
                                backgroundColor: '#FDF5F5',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(product.id, inCart - 1)}
                                aria-label={`Kurangi ${product.nama}`}
                                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg text-[#132232] transition hover:bg-white active:scale-95"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <span
                                className="truncate px-1 text-xs font-bold tabular-nums"
                                style={{color: config.themeColor}}
                              >
                                {inCart} dipesan
                              </span>
                              <button
                                type="button"
                                disabled={maxInCart}
                                onClick={() => handleUpdateQty(product.id, inCart + 1)}
                                aria-label={`Tambah ${product.nama}`}
                                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg text-[#132232] transition hover:bg-white active:scale-95 disabled:opacity-35"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddToCart(product, 1)}
                              style={{backgroundColor: config.themeColor}}
                              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white transition hover:opacity-95 active:scale-[0.98]"
                            >
                              <Plus className="h-4 w-4" strokeWidth={2.5} />
                              <span>Pesan</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Clean "Cara Pesan & Peran" Editorial Strip */}
        <section
          id="cara-pesan"
          className="mt-14 scroll-mt-20 border-t border-[#E2E5EB] pt-10"
        >
          <div className="max-w-lg">
            <h2 className="font-display text-lg font-bold text-[#132232] sm:text-xl">
              Cara Memesan
            </h2>
            <p className="mt-1 text-sm text-[#556171]">
              Bisa langsung belanja sebagai Pembeli, atau daftar gratis sebagai User untuk menyimpan
              favorit &amp; riwayat pesanan.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
            <div className="border-t border-[#E2E5EB] pt-4">
              <p
                className="font-display text-sm font-bold tabular-nums"
                style={{color: config.themeColor}}
              >
                01. Tekan tombol Pesan
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475466]">
                Pilih barang kebutuhan sehari-hari, lalu atur jumlahnya pakai tombol tambah (+) atau
                kurang (−).
              </p>
            </div>
            <div className="border-t border-[#E2E5EB] pt-4">
              <p
                className="font-display text-sm font-bold tabular-nums"
                style={{color: config.themeColor}}
              >
                02. Tulis nama &amp; cek ongkir
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475466] tabular-nums">
                Khusus barang <strong>Subsidi</strong> gratis ongkir antar tanpa minimal belanja.{' '}
                <strong>Non-Subsidi &amp; UMKM</strong> antar minimal{' '}
                {formatRupiah(config.minDeliveryAmount)} (ongkir sesuai jarak). Pesanan campuran
                mengikuti aturan Non-Subsidi &amp; UMKM.
              </p>
            </div>
            <div className="border-t border-[#E2E5EB] pt-4">
              <p
                className="font-display text-sm font-bold tabular-nums"
                style={{color: config.themeColor}}
              >
                03. Teruskan lewat WhatsApp
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475466]">
                Ringkasan pesanan &amp; peta rumah diteruskan ke WhatsApp admin. Verifikasi stok,
                pembayaran, dan transaksi sebenarnya diproses melalui aplikasi{' '}
                <strong>KDKMP Desa Gintangan</strong>.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet, clean footer with Merah Putih crest */}
      <footer className="border-t border-[#E2E5EB] bg-white">
        <div
          className={`mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${
            cartCount > 0 ? 'pb-24 md:pb-6' : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <StoreLogo config={config} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#132232]">{config.storeName}</p>
              <p className="mt-0.5 truncate text-xs text-[#556171]">{config.coopAddress}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <PWAInstallButton themeColor={config.themeColor} />
            <button
              type="button"
              onClick={() => requireAdminFor('panel')}
              className="text-xs font-medium text-[#5D675E] underline-offset-4 transition hover:text-[#141915] hover:underline whitespace-nowrap"
            >
              Panel Admin
            </button>
            {roleSession.role === 'admin' ? (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="text-xs font-medium text-[#5D675E] underline-offset-4 transition hover:text-[#141915] hover:underline whitespace-nowrap"
              >
                Pengaturan Toko
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      {/* Floating mobile thumb-zone cart bar */}
      {cartCount > 0 && !cartOpen ? (
        <div className="pb-safe fixed bottom-0 left-0 right-0 z-30 px-4 pt-2 md:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            style={{backgroundColor: config.themeColor}}
            className="flex h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 text-sm font-semibold text-white shadow-lg transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2 tabular-nums">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>{cartCount} Barang · Pesan Sekarang</span>
            </span>
            <span className="flex items-center gap-1.5 font-display font-bold tabular-nums">
              <span>{formatRupiah(cartSubtotal)}</span>
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className={`fixed left-1/2 z-40 -translate-x-1/2 rounded-xl bg-[#141915] px-4 py-2.5 text-xs font-medium text-white shadow-lg whitespace-nowrap ${
            cartCount > 0 ? 'bottom-20 md:bottom-6' : 'bottom-6'
          }`}
        >
          {toast}
        </div>
      ) : null}

      <OfflineIndicator />

      <ProductDetailDrawer
        product={selectedProduct}
        qtyInCart={selectedProduct ? getQtyInCart(selectedProduct.id) : 0}
        themeColor={config.themeColor}
        minDeliveryAmount={config.minDeliveryAmount}
        isFavorite={selectedProduct ? isFavorite(selectedProduct.id) : false}
        onToggleFavorite={handleToggleFavorite}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        config={config}
        activeMember={activeMember}
        isAdmin={roleSession.role === 'admin'}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onOpenSetup={() => requireAdminFor('setup')}
        onOrderPlaced={handleOrderPlaced}
        onOrderLocationUpdated={handleOrderLocationUpdated}
        onOrderCompleted={() => {
          clearCatalogCache(config.tenantId);
          void loadCatalog(config, true);
        }}
      />

      <AccountModal
        isOpen={accountModalOpen}
        initialTab={accountInitialTab}
        config={config}
        reasonMessage={accountReason}
        onClose={() => {
          setAccountModalOpen(false);
          setAccountReason('');
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onMemberAuthenticated={handleMemberAuthenticated}
        onAdminAuthenticated={handleAdminAuthenticated}
        onContinueAsGuest={handleLogoutToGuest}
      />

      <UserPanelDrawer
        isOpen={userPanelOpen}
        member={activeMember}
        orders={orders}
        products={products}
        config={config}
        onClose={() => setUserPanelOpen(false)}
        onUpdateProfile={handleUpdateMemberProfile}
        onToggleFavorite={handleToggleFavorite}
        onAddToCart={handleAddToCart}
        onReorder={handleReorder}
        onLogout={handleLogoutToGuest}
      />

      <AdminPanelDrawer
        isOpen={adminPanelOpen}
        config={config}
        products={products}
        orders={orders}
        memberCount={members.length}
        hasOverrides={hasOverrides}
        onClose={() => {
          setAdminPanelOpen(false);
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onPatchProduct={handlePatchProduct}
        onAddProduct={handleAddProduct}
        onDeleteProduct={handleDeleteProduct}
        onResetOverrides={handleResetOverrides}
        onOpenSetup={() => setSetupOpen(true)}
        onLogout={handleLogoutToGuest}
      />

      <SetupModal
        isOpen={setupOpen && roleSession.role === 'admin'}
        config={config}
        onClose={() => {
          setSetupOpen(false);
          if (window.location.hash === '#setup') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          } else if (window.location.pathname === '/setup') {
            window.history.replaceState(null, '', '/');
          }
        }}
        onSave={handleSaveConfig}
        onReset={handleResetConfig}
      />
    </div>
  );
}
