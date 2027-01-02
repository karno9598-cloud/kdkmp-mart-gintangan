import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Lightbulb,
  Loader2,
  Send,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import {useScrollLock} from '../hooks/useScrollLock';
import type {MartProduct} from '../lib/bridgeApi';
import {formatRp} from '../lib/format';

interface SmartShoppingAssistantModalProps {
  open: boolean;
  products: MartProduct[];
  coopName: string;
  themeColor: string;
  accentColor: string;
  onClose: () => void;
  onAddItemsToCart: (items: Array<{product: MartProduct; qty: number}>) => void;
}

interface AssistantResponseItem {
  productId: string;
  qty: number;
  reason: string;
}

interface AssistantResponsePayload {
  title: string;
  summary: string;
  items: AssistantResponseItem[];
  tips: string[];
  missingNotes?: string;
}

const QUICK_PROMPTS: Array<{label: string; prompt: string; budget?: string}> = [
  {
    label: 'Sembako hemat Rp150rb',
    prompt: 'Buatkan paket sembako hemat untuk kebutuhan dapur keluarga selama seminggu.',
    budget: '150000',
  },
  {
    label: 'Masak makan malam',
    prompt: 'Saya ingin masak makan malam sederhana yang enak untuk 4 orang di rumah.',
  },
  {
    label: 'Stok dapur bulanan',
    prompt: 'Susunkan daftar belanja stok dapur bulanan yang paling penting.',
  },
  {
    label: 'Kopi & camilan sore',
    prompt: 'Rekomendasikan kopi, teh, atau camilan santai sore untuk keluarga atau tamu.',
    budget: '50000',
  },
  {
    label: 'Persiapan acara/arisan',
    prompt: 'Saya mau mengadakan arisan / kumpul keluarga di rumah sekitar 15 orang.',
  },
];

const BUDGET_PRESETS = [
  {label: 'Rp50rb', value: '50000'},
  {label: 'Rp100rb', value: '100000'},
  {label: 'Rp150rb', value: '150000'},
  {label: 'Rp250rb', value: '250000'},
];

export function SmartShoppingAssistantModal({
  open,
  products,
  coopName,
  themeColor,
  accentColor,
  onClose,
  onAddItemsToCart,
}: SmartShoppingAssistantModalProps) {
  useScrollLock(open);

  const [prompt, setPrompt] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistantResponsePayload | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const readyProducts = useMemo(() => products.filter((p) => p.stock > 0), [products]);

  const resolvedItems = useMemo(() => {
    if (!result) return [];
    return result.items
      .map((item) => {
        const product = productMap.get(item.productId);
        if (!product || product.stock <= 0) return null;
        const qty = Math.max(1, Math.min(item.qty, product.stock));
        return {
          product,
          qty,
          reason: item.reason,
          subtotal: product.price * qty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [result, productMap]);

  const selectedItems = useMemo(
    () => resolvedItems.filter((item) => selectedIds[item.product.id] !== false),
    [resolvedItems, selectedIds]
  );

  const selectedTotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.subtotal, 0),
    [selectedItems]
  );

  const parsedBudget = useMemo(() => {
    const digits = budgetInput.replace(/\D+/g, '');
    if (!digits) return 0;
    const n = Number(digits);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [budgetInput]);

  if (!open) return null;

  const runAssistant = async (overridePrompt?: string, overrideBudget?: string) => {
    const finalPrompt = (overridePrompt ?? prompt).trim();
    const finalBudgetRaw = overrideBudget !== undefined ? overrideBudget : budgetInput;
    const budgetDigits = finalBudgetRaw.replace(/\D+/g, '');
    const budgetNum = budgetDigits ? Number(budgetDigits) : undefined;

    if (finalPrompt.length < 3) {
      setError('Ceritakan dulu kebutuhan belanja atau menu masakan yang Anda inginkan.');
      return;
    }
    if (readyProducts.length === 0) {
      setError('Belum ada produk berstok di katalog saat ini. Coba segarkan stok dulu.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/shopping-assistant', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          prompt: finalPrompt,
          budget: budgetNum && Number.isFinite(budgetNum) ? budgetNum : undefined,
          coopName,
          catalog: readyProducts.slice(0, 120).map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            price: p.price,
            unit: p.unit,
            stock: p.stock,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as Partial<AssistantResponsePayload> & {
        error?: string;
      };

      if (!response.ok) {
        setError(data.error || 'Asisten AI belum dapat menjawab sekarang. Silakan coba lagi.');
        return;
      }

      const payload: AssistantResponsePayload = {
        title: data.title || 'Rekomendasi Belanja untuk Anda',
        summary: data.summary || '',
        items: Array.isArray(data.items) ? data.items : [],
        tips: Array.isArray(data.tips) ? data.tips : [],
        missingNotes: data.missingNotes || '',
      };

      setResult(payload);
      const nextSelected: Record<string, boolean> = {};
      for (const it of payload.items) {
        nextSelected[it.productId] = true;
      }
      setSelectedIds(nextSelected);
    } catch {
      setError('Tidak dapat terhubung ke server AI. Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleItem = (productId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [productId]: prev[productId] === false ? true : false,
    }));
  };

  const handleAddSelectedToCart = () => {
    if (selectedItems.length === 0) return;
    onAddItemsToCart(selectedItems.map((it) => ({product: it.product, qty: it.qty})));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 backdrop-blur-[1px] sm:items-center sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Asisten Belanja AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-[#F6F7F9] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#E2E5EB] bg-white px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
              style={{backgroundColor: themeColor}}
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#132232]">Asisten Belanja AI</h2>
              <p className="text-xs text-[#556171]">
                Bantu susun daftar belanja &amp; resep sesuai stok tersedia
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup asisten belanja"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#556171] hover:bg-slate-100 hover:text-[#132232] active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div
          className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5"
          style={{paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 20px))'}}
        >
          {/* Prompt Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAssistant();
            }}
            className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-3.5 shadow-xs"
          >
            <div>
              <label
                htmlFor="ai-shopping-prompt"
                className="mb-1.5 block text-xs font-bold text-[#132232]"
              >
                Mau belanja atau masak apa hari ini?
              </label>
              <textarea
                ref={textareaRef}
                id="ai-shopping-prompt"
                rows={3}
                maxLength={600}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Contoh: Buatkan paket sembako hemat untuk 4 orang seminggu, atau bahan masak nasi goreng dan telur dadar..."
                className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2.5 text-sm text-[#132232] placeholder:text-[#788496] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Quick suggestion prompts */}
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[#647080]">
                Pilih cepat contoh kebutuhan:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => {
                      setPrompt(chip.prompt);
                      if (chip.budget) setBudgetInput(chip.budget);
                      void runAssistant(chip.prompt, chip.budget ?? budgetInput);
                    }}
                    className="min-h-[34px] rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-[#2D3B4D] transition hover:border-[#1B5E20]/40 hover:bg-emerald-50 hover:text-[#1B5E20] active:scale-[0.98] disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional budget */}
            <div className="space-y-1.5 border-t border-[#EEF1F5] pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ai-budget-input" className="text-[11px] font-semibold text-[#405062]">
                  Batas anggaran <span className="font-normal text-[#788496]">(opsional)</span>
                </label>
                <div className="flex flex-wrap gap-1">
                  {BUDGET_PRESETS.map((bp) => (
                    <button
                      key={bp.value}
                      type="button"
                      onClick={() => setBudgetInput(budgetInput === bp.value ? '' : bp.value)}
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold transition ${
                        budgetInput === bp.value
                          ? 'border-[#1B5E20] bg-[#1B5E20] text-white'
                          : 'border-[#D7DCE5] bg-white text-[#556171] hover:bg-slate-50'
                      }`}
                    >
                      {bp.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="ai-budget-input"
                type="text"
                inputMode="numeric"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value.replace(/\D+/g, ''))}
                placeholder="Mis. 150000"
                className="w-full rounded-xl border border-[#D7DCE5] bg-[#F8F9FB] px-3 py-2 text-sm text-[#132232] focus:border-[#1B5E20] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
              style={{backgroundColor: themeColor}}
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Menyusun rekomendasi dari stok toko...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Buatkan Daftar Belanja
                </>
              )}
            </button>
          </form>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Recommendation Result */}
          {result && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#132232]">{result.title}</h3>
                    {result.summary && (
                      <p className="mt-1 text-xs leading-relaxed text-[#405062]">{result.summary}</p>
                    )}
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold text-[#132232]"
                    style={{backgroundColor: accentColor}}
                  >
                    Stok Live
                  </span>
                </div>

                {resolvedItems.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Belum ada barang yang cocok dari stok tersedia saat ini. Coba tulis kebutuhan dengan kata lain.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {resolvedItems.map((item) => {
                      const isChecked = selectedIds[item.product.id] !== false;
                      return (
                        <li key={item.product.id}>
                          <button
                            type="button"
                            onClick={() => handleToggleItem(item.product.id)}
                            className={`flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition active:scale-[0.99] ${
                              isChecked
                                ? 'border-emerald-300 bg-white shadow-xs'
                                : 'border-[#E2E5EB] bg-[#F8F9FB] opacity-65'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                isChecked
                                  ? 'border-transparent text-white'
                                  : 'border-[#CBD2DC] bg-white'
                              }`}
                              style={isChecked ? {backgroundColor: themeColor} : undefined}
                            >
                              {isChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#132232]">
                                  {item.product.name}
                                </p>
                                <span className="shrink-0 text-xs font-extrabold tabular-nums text-[#132232]">
                                  {formatRp(item.subtotal)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#556171]">
                                {item.qty} {item.product.unit} × {formatRp(item.product.price)} •{' '}
                                <span className="text-emerald-700">Stok {item.product.stock}</span>
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#647080]">{item.reason}</p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {result.missingNotes && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                    <strong>Catatan stok:</strong> {result.missingNotes}
                  </p>
                )}

                {result.tips.length > 0 && (
                  <div className="mt-3 rounded-xl border border-[#EEF1F5] bg-[#F8F9FB] p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#132232]">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      Tips Hemat &amp; Memasak
                    </p>
                    <ul className="space-y-1 text-[11px] leading-relaxed text-[#405062]">
                      {result.tips.map((tip, idx) => (
                        <li key={idx}>• {tip}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {resolvedItems.length > 0 && (
                  <div className="mt-3 border-t border-emerald-100 pt-3">
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="text-[#556171]">
                        Estimasi ({selectedItems.length} jenis barang dipilih)
                      </span>
                      <span
                        className="text-base font-extrabold tabular-nums"
                        style={{color: themeColor}}
                      >
                        {formatRp(selectedTotal)}
                      </span>
                    </div>
                    {parsedBudget > 0 && selectedTotal > parsedBudget && (
                      <p className="mb-2 text-[11px] font-medium text-amber-800">
                        Total melebihi anggaran {formatRp(parsedBudget)}. Anda bisa melepas centang barang yang tidak perlu.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleAddSelectedToCart}
                      disabled={selectedItems.length === 0}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:opacity-95 active:scale-[0.98] disabled:opacity-50"
                      style={{backgroundColor: themeColor}}
                    >
                      <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                      Masukkan ke Keranjang ({selectedItems.length} barang)
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
