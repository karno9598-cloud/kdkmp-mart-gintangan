import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
});

interface CatalogItemInput {
  id: string;
  name: string;
  category?: string;
  price: number;
  unit?: string;
  stock: number;
}

interface AssistantRecommendationItem {
  productId: string;
  qty: number;
  reason: string;
}

interface AssistantApiOutput {
  title: string;
  summary: string;
  items: AssistantRecommendationItem[];
  tips: string[];
  missingNotes?: string;
}

const RECOMMENDATION_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Judul singkat dan ramah dalam bahasa Indonesia untuk rekomendasi belanja ini.',
    },
    summary: {
      type: 'string',
      description:
        'Penjelasan singkat dan hangat dalam bahasa Indonesia yang mudah dipahami warga desa (2-3 kalimat).',
    },
    items: {
      type: 'array',
      description:
        'Daftar produk yang BENAR-BENAR ada di katalog tersedia yang dikirim. Jangan pernah mengarang productId.',
      items: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'Harus persis sama dengan field id dari daftar katalog yang tersedia.',
          },
          qty: {
            type: 'integer',
            description: 'Jumlah barang yang disarankan (>= 1 dan <= stok yang tersedia).',
          },
          reason: {
            type: 'string',
            description: 'Alasan singkat mengapa barang ini disarankan (maksimal 12 kata).',
          },
        },
        required: ['productId', 'qty', 'reason'],
      },
    },
    tips: {
      type: 'array',
      description: '2-3 tips praktis memasak, menyimpan, atau menghemat belanja untuk keluarga.',
      items: {type: 'string'},
    },
    missingNotes: {
      type: 'string',
      description:
        'Opsional: sebutkan bahan/barang yang diminta pelanggan tetapi belum tersedia di katalog saat ini.',
    },
  },
  required: ['title', 'summary', 'items', 'tips'],
} as const;

function sanitizeCatalog(raw: unknown): CatalogItemInput[] {
  if (!Array.isArray(raw)) return [];
  const clean: CatalogItemInput[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const price = Number(item.price);
    const stock = Number(item.stock);
    if (!id || !name || !Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock <= 0) {
      continue;
    }
    clean.push({
      id,
      name: name.slice(0, 120),
      category: typeof item.category === 'string' ? item.category.trim().slice(0, 50) : undefined,
      price: Math.round(price),
      unit: typeof item.unit === 'string' ? item.unit.trim().slice(0, 24) : 'pcs',
      stock: Math.floor(stock),
    });
    if (clean.length >= 120) break;
  }
  return clean;
}

function getUpstreamErrorDetails(err: unknown): {status: number; message: string} {
  const errObj = err as {status?: number; code?: number; message?: string} | null;
  const statusCode = Number(errObj?.status || errObj?.code || 500);
  const rawMessage = String(errObj?.message || '');

  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return {
      status: 429,
      message:
        'Kuota asisten AI sedang penuh untuk sementara. Silakan tunggu sebentar lalu coba lagi.',
    };
  }
  if (statusCode === 400 || statusCode === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 503,
      message:
        'Layanan AI belum dapat terhubung. Pastikan kunci API Gemini telah aktif pada menu Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: 'Asisten AI sedang mengalami kendala jaringan. Silakan coba lagi beberapa saat.',
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.post('/api/ai/shopping-assistant', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'Layanan AI belum siap digunakan. Silakan aktifkan GEMINI_API_KEY di panel Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      prompt?: unknown;
      budget?: unknown;
      coopName?: unknown;
      catalog?: unknown;
    };

    const userPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!userPrompt || userPrompt.length < 3) {
      res.status(400).json({
        error: 'Tuliskan kebutuhan belanja atau menu masakan Anda terlebih dahulu.',
      });
      return;
    }
    if (userPrompt.length > 600) {
      res.status(400).json({
        error: 'Permintaan terlalu panjang. Ringkas maksimal 600 karakter ya.',
      });
      return;
    }

    const budgetNum = Number(body.budget);
    const hasBudget = Number.isFinite(budgetNum) && budgetNum >= 10000 && budgetNum <= 50_000_000;
    const coopName =
      typeof body.coopName === 'string' && body.coopName.trim()
        ? body.coopName.trim().slice(0, 80)
        : 'KDKMP Mart Desa Gintangan';

    const catalog = sanitizeCatalog(body.catalog);
    if (catalog.length === 0) {
      res.status(400).json({
        error: 'Katalog produk yang tersedia sedang kosong. Muat ulang katalog terlebih dahulu.',
      });
      return;
    }

    const catalogIndex = new Map(catalog.map((it) => [it.id, it]));
    const compactCatalogText = catalog
      .map(
        (it) =>
          `- id="${it.id}" | ${it.name} (${it.category || 'Umum'}) | Rp${it.price}/${it.unit} | stok=${it.stock}`
      )
      .join('\n');

    const systemInstruction = [
      `Kamu adalah Asisten Belanja Pintar untuk ${coopName}, koperasi desa yang ramah bagi warga setempat dan orang awam.`,
      'Tugasmu: membantu pelanggan menyusun daftar belanja sembako, kebutuhan harian, atau bahan masakan HANYA dari daftar produk yang tersedia di katalog.',
      'Aturan ketat:',
      '1. Gunakan bahasa Indonesia yang sopan, sederhana, hangat, dan mudah dipahami.',
      '2. Setiap item dalam `items` WAJIB memakai `productId` yang PERSIS ada di daftar katalog.',
      '3. `qty` harus bilangan bulat >= 1 dan tidak boleh melebihi `stok` produk tersebut.',
      hasBudget
        ? `4. Pelanggan menetapkan anggaran sekitar Rp${Math.round(budgetNum).toLocaleString('id-ID')}. Usahakan total belanja tidak melebihi anggaran tersebut.`
        : '4. Jika pelanggan menyebutkan anggaran di teks, usahakan total harga tetap hemat dan sesuai anggaran.',
      '5. Jika ada bahan yang diminta tetapi tidak ada di katalog, tuliskan secara jujur di `missingNotes` dan jangan mengarang produk.',
      '6. Berikan 2 sampai 3 tips praktis memasak, menyimpan bahan, atau menghemat uang belanja di `tips`.',
      '7. Jangan membuat rekomendasi kosong jika masih ada produk relevan di katalog.',
    ].join('\n');

    const inputText = [
      `Permintaan pelanggan: "${userPrompt}"`,
      hasBudget ? `Batas anggaran: Rp${Math.round(budgetNum).toLocaleString('id-ID')}` : '',
      '',
      'Daftar produk yang TERSEDIA saat ini:',
      compactCatalogText,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputText,
        system_instruction: systemInstruction,
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMENDATION_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as Partial<AssistantApiOutput>;

      // Ground and clamp every returned item against the live catalog
      const validatedItems: Array<{
        productId: string;
        qty: number;
        reason: string;
      }> = [];
      const seen = new Set<string>();
      for (const item of Array.isArray(parsed.items) ? parsed.items : []) {
        if (!item || typeof item.productId !== 'string') continue;
        const catalogItem = catalogIndex.get(item.productId);
        if (!catalogItem || seen.has(catalogItem.id)) continue;
        const rawQty = Math.floor(Number(item.qty) || 1);
        const qty = Math.max(1, Math.min(rawQty, catalogItem.stock));
        seen.add(catalogItem.id);
        validatedItems.push({
          productId: catalogItem.id,
          qty,
          reason:
            typeof item.reason === 'string' && item.reason.trim()
              ? item.reason.trim().slice(0, 120)
              : 'Cocok untuk kebutuhan Anda.',
        });
      }

      res.json({
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim()
            : 'Rekomendasi Belanja untuk Anda',
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : 'Berikut daftar barang yang paling pas dari stok tersedia saat ini.',
        items: validatedItems,
        tips: Array.isArray(parsed.tips)
          ? parsed.tips
              .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
              .slice(0, 4)
          : [],
        missingNotes:
          typeof parsed.missingNotes === 'string' && parsed.missingNotes.trim()
            ? parsed.missingNotes.trim()
            : '',
      });
    } catch (err) {
      const details = getUpstreamErrorDetails(err);
      console.error('[AI Shopping Assistant Error]', err);
      res.status(details.status).json({error: details.message});
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KDKMP Mart server berjalan di http://localhost:${PORT}`);
  });
}

void createServer();
