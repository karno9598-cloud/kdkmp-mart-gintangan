# KDKMP Mart

Marketplace & katalog publik ringan (PWA mobile-first) untuk **Koperasi Desa Merah Putih (KDKMP Digital)**. Dirancang khusus agar mudah digunakan masyarakat desa di Android, iOS, maupun Desktop Windows dengan perhitungan ongkir gratis berbasis koordinat GPS (Haversine).

---

## Fitur Utama

- **Tiga Peran Jelas**:
  - **Pembeli**: Belanja langsung tanpa wajib daftar akun.
  - **User (Anggota)**: Simpan profil alamat, daftar favorit, dan riwayat pesanan + pesan ulang (*reorder*).
  - **Admin**: Pengelolaan status pesanan, penyesuaian produk/stok lokal, titik GPS toko, tarif ongkir, dan bagikan tautan toko warga.
- **Kategori Barang & Aturan Ongkir**:
  - **Subsidi** (LPG 3 kg, Minyakita, Beras SPHP 5 kg, Pupuk bersubsidi): bebas minimal belanja & gratis ongkir antar.
  - **Non-Subsidi & UMKM**: layanan antar minimal Rp 100.000 (atau sesuai pengaturan Admin) dengan tarif otomatis sesuai jarak tempuh.
  - **Pesanan Campuran**: mengikuti aturan & ongkir Non-Subsidi/UMKM; **Ambil di Toko** selalu gratis ongkir.
- **Koneksi Ganda ke Internal KDKMP (`tenantId: "demo"`)**:
  - **Direct Bridge** (`/api/public/info`, `/api/public/catalog`, `/api/public/order`).
  - **Google Sheets Gatekeeper v10.0** (`?action=ping`, `?action=getCatalog` cache 10 menit filter `status_tampil !== 'ARSIP'`, dan `POST action=createOrder` ke tab `Order_Marketplace` tanpa token admin).
  - **Auto-Connect Query URL**: mendukung `?bridge=...&tenant=...&gas=...` saat dibuka dan langsung tersimpan ke konfigurasi lokal.
- **Checkout & Nomor `order_id`**:
  - Pilihan pembayaran (Tunai/COD, Transfer, QRIS), ShareLoc otomatis, halaman bukti pesanan berisi nomor `order_id` dari server, dan tombol kirim ringkasan ke WhatsApp toko.

---

## Struktur Proyek

```text
.
├── public/                 # Ikon PWA, favicon, dan logo resmi aplikasi
├── src/
│   ├── assets/images/      # Aset foto produk dan banner hero
│   ├── components/         # Komponen UI modular (keranjang, detail, akun, admin, setup, PWA)
│   ├── config/             # Tipe data, konfigurasi toko, tema, dan parser auto-connect URL
│   ├── hooks/              # React hooks (penguncian scroll responsif lintas OS)
│   ├── lib/                # Layanan API Bridge/GAS, order, geolokasi, peran, dan penyimpanan lokal
│   ├── App.tsx             # Halaman utama katalog, filter, dan orkestrasi peran
│   ├── index.css           # Konfigurasi Tailwind CSS & variabel tema
│   └── main.tsx            # Entry point aplikasi React
├── index.html              # Entry HTML & metadata PWA
├── metadata.json           # Metadata aplikasi
├── package.json            # Dependensi dan skrip build
├── tsconfig.json           # Konfigurasi TypeScript
└── vite.config.ts          # Konfigurasi Vite & VitePWA (Workbox)
```

---

## Menjalankan Secara Lokal

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server pengembangan (port 3000)
npm run dev

# 3. Pemeriksaan tipe TypeScript & build produksi
npm run lint
npm run build
```
