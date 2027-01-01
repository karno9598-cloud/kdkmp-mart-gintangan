# KDKMP Mart — Marketplace & Katalog Publik KDKMP Digital

**KDKMP Mart** adalah aplikasi web & PWA (*Progressive Web App*) yang ringan, cepat, dan gratis yang berfungsi sebagai **etalase & perantara pemesanan via WhatsApp** bagi masyarakat desa (Android, iOS, maupun Desktop Windows). Tidak ada pembayaran langsung di KDKMP Mart — seluruh transaksi, verifikasi, pembayaran, dan pembukuan sebenarnya tetap diproses melalui aplikasi internal **KDKMP Desa Gintangan**.

---

## Daftar Isi

1. [Tujuan & Keunggulan Aplikasi](#tujuan--keunggulan-aplikasi)
2. [Perbandingan 3 Peran Pengguna](#perbandingan-3-peran-pengguna)
3. [Aturan Jenis Barang & Ongkos Kirim](#aturan-jenis-barang--ongkos-kirim)
4. [Cara Kerja Sistem & Koneksi Ganda](#cara-kerja-sistem--koneksi-ganda)
5. [Struktur Proyek & Penjelasan Berkas](#struktur-proyek--penjelasan-berkas)
6. [Tutorial Lengkap & Dokumentasi](#tutorial-lengkap--dokumentasi)
7. [Menjalankan Secara Lokal](#menjalankan-secara-lokal)

---

## Tujuan & Keunggulan Aplikasi

- **Ramah Masyarakat Awam**: Tampilan bersih dengan tombol besar, langkah checkout sederhana, dan integrasi langsung ke WhatsApp Admin Koperasi.
- **100% Gratis Operasional**: Perhitungan jarak dan estimasi ongkir memakai GPS browser + rumus **Haversine** tanpa API peta berbayar, serta dapat memanfaatkan Google Sheets / Google Apps Script gratis atau snapshot JSON statis.
- **Tahan Sinyal Desa**: Dilengkapi cache lokal pintar (*Stale-While-Revalidate*), proteksi *anti-spam* tombol muat ulang, serta antrean kirim ulang otomatis (*outbox*) bila sinyal pembeli terputus saat checkout.
- **Lintas Perangkat**: Optimal di Android, iPhone/iPad (anti auto-zoom input iOS, tinggi layar dinamis `dvh`, unduhan JSON aman di Safari), dan Desktop Windows (filter membungkus rapi, penguncian scroll tanpa pergeseran layar).

---

## Perbandingan 3 Peran Pengguna

| Peran | Cara Masuk | Hak Akses & Fitur |
| :--- | :--- | :--- |
| **Pembeli (Tamu)** | Langsung pakai tanpa login | Melihat katalog & stok live, mencari/filter produk, checkout **Ambil di Toko** atau **Antar ke Rumah**, melampirkan ShareLoc otomatis, melihat nomor **`order_id`**, dan mengirim pesan ke WhatsApp toko. |
| **User (Anggota)** | Klik tombol **Akun** → Daftar / Masuk dengan No. WA & PIN 4–6 digit | Semua fitur Pembeli + menyimpan produk favorit, menyimpan alamat pengiriman, melihat riwayat pesanan & nomor `order_id`, serta fitur **Pesan Ulang** 1 ketuk. |
| **Admin Toko** | Klik **Panel Admin** di footer (atau ketuk logo toko 5× untuk `/setup`) → masukkan PIN Admin | Mengelola status pesanan (`Baru`, `Diproses`, `Selesai`, `Batal`), melihat ShareLoc pembeli & menghubungi WA pembeli, menyesuaikan harga/stok/jenis barang, ekspor `catalog.json`, mengatur titik koordinat toko & tarif ongkir, mengatur koneksi **Direct Bridge / GAS**, serta membagikan **Link Toko Warga**. |

> **Catatan Keamanan PIN Admin**: PIN Admin awal diatur langsung saat pertama kali masuk sebagai Admin di perangkat pengelola (tidak menggunakan PIN bawaan yang mudah ditebak) dan disimpan dalam bentuk hash SHA-256 terisolasi per `tenantId`.

---

## Aturan Jenis Barang & Ongkos Kirim

1. **Barang Subsidi** *(contoh: LPG 3 kg, Minyakita, Beras SPHP 5 kg, Pupuk bersubsidi)*
   - Boleh diantar tanpa minimal belanja dan **gratis ongkir**.
2. **Barang Non-Subsidi & Produk UMKM**
   - Boleh diantar ke rumah apabila subtotal Non-Subsidi + UMKM memenuhi minimal belanja (bawaan **Rp 100.000**, dapat diubah Admin).
   - Tarif ongkir dihitung otomatis dari jarak rumah pembeli ke titik toko:
     - Gratis di dalam radius gratis ongkir (bawaan `<= 1 km`),
     - Di luar radius gratis: `Tarif Dasar + (Jarak × Tarif per km)`.
3. **Pesanan Campuran (Subsidi + Non-Subsidi/UMKM)**
   - Mengikuti aturan **Non-Subsidi & UMKM** (minimal belanja antar & ongkir sesuai jarak dihitung dari komponen Non-Subsidi/UMKM).
4. **Ambil di Toko**
   - Selalu diperbolehkan untuk semua jumlah belanja dan **gratis ongkir**.

---

## Cara Kerja Sistem & Koneksi Ganda

KDKMP Mart terhubung secara **read-catalog & write-order publik** ke aplikasi internal **KDKMP Digital** (`tenantId: "kdkmp-digital"`, tema `#1B5E20` / `#D4A017`) tanpa menyertakan `API_TOKEN` admin:

1. **Mode Direct Bridge** *(Server Internal KDKMP)*:
   - `GET /api/public/info` — mengambil nama koperasi, warna tema, alamat, dan profil publik toko.
   - `GET /api/public/catalog` — mengambil daftar produk & stok live.
   - `POST /api/public/order` — mencatat pesanan baru dan mengembalikan nomor `order_id`.
2. **Mode Google Sheets Gatekeeper (Code.gs v10.0)**:
   - `GET ?action=ping` — verifikasi koneksi & sinkron profil toko (`coopName`, `themeColor`, `accentColor`).
   - `GET ?action=getCatalog` — mengambil katalog aktif (cache 10 menit, menyaring `status_tampil !== 'ARSIP'`).
   - `POST` dengan `{ action: "createOrder", ... }` — menyimpan pesanan ke tab `Order_Marketplace` dan mengembalikan `order_id`.
3. **Mode Otomatis (`auto`)**:
   - Mencoba **Direct Bridge** terlebih dahulu, lalu beralih otomatis ke **Google Sheets Gatekeeper v10.0** jika Direct Bridge tidak merespons.
4. **Auto-Connect via URL**:
   - Mendukung parameter `?bridge=...&tenant=...&gas=...` (serta link warga `#toko=...`) saat aplikasi dibuka dan otomatis menyimpannya ke konfigurasi lokal.

Penjelasan teknis lengkap tersedia di [`docs/INTEGRASI_TEKNIS.md`](./docs/INTEGRASI_TEKNIS.md).

---

## Struktur Proyek & Penjelasan Berkas

```text
.
├── docs/
│   ├── PANDUAN_PENGGUNAAN.md   # Tutorial langkah demi langkah untuk Pembeli, User & Admin
│   └── INTEGRASI_TEKNIS.md     # Arsitektur Direct Bridge, GAS v10.0, Haversine & skema JSON
├── public/                     # Ikon PWA, favicon, dan logo resmi aplikasi
├── src/
│   ├── assets/images/          # Foto produk bawaan dan gambar banner toko
│   ├── components/
│   │   ├── AccountModal.tsx        # Modal masuk/daftar User dan login PIN Admin
│   │   ├── AdminPanelDrawer.tsx    # Laci kelola pesanan, produk lokal, PIN & bagikan link warga
│   │   ├── CartDrawer.tsx          # Laci keranjang, aturan ongkir, ShareLoc, pembayaran & bukti order_id
│   │   ├── ProductDetailDrawer.tsx # Detail produk, info subsidi/UMKM, stok & tombol tambah favorit
│   │   ├── ProductMedia.tsx        # Penampil foto produk & ilustrasi vektor cadangan
│   │   ├── PWAInstallButton.tsx    # Tombol pasang aplikasi (Android/Desktop) & panduan iOS Safari
│   │   ├── SetupModal.tsx          # Pengaturan profil toko, GPS, tarif ongkir & koneksi Bridge/GAS
│   │   ├── StoreLogo.tsx           # Komponen logo toko dengan fallback aman
│   │   └── UserPanelDrawer.tsx     # Profil User, daftar favorit & riwayat pesanan (Pesan Ulang)
│   ├── config/
│   │   └── store.ts                # Konfigurasi white-label, tipe data & parser auto-connect URL
│   ├── hooks/
│   │   └── useScrollLock.ts        # Pengunci scroll modal lintas OS (anti geser layar di Windows)
│   ├── lib/
│   │   ├── catalogApi.ts           # Pengambilan katalog Direct Bridge & GAS v10.0 + cache SWR
│   │   ├── locationService.ts      # Pembacaan GPS ShareLoc gratis, Haversine & kalkulasi ongkir
│   │   ├── orderService.ts         # Pengiriman order Bridge/GAS, antrean outbox & format WhatsApp
│   │   ├── roleStore.ts            # Penyimpanan lokal aman per-tenant (User, PIN Admin, Order)
│   │   └── storage.ts              # Cache katalog dengan jitter TTL, keranjang & draft pembeli
│   ├── App.tsx                     # Komponen utama etalase, pencarian, filter & koordinasi peran
│   ├── index.css                   # Konfigurasi Tailwind CSS v4, variabel tema & aturan responsif iOS
│   └── main.tsx                    # Titik masuk rendering React
├── index.html                      # Entry HTML, meta tag mobile/iOS & font
├── metadata.json                   # Metadata aplikasi AI Studio
├── package.json                    # Daftar dependensi dan skrip build/lint
├── tsconfig.json                   # Konfigurasi TypeScript
└── vite.config.ts                  # Konfigurasi bundler Vite & PWA (Workbox)
```

---

## Tutorial Lengkap & Dokumentasi

- **Tatacara & Tutorial Lengkap Tiap Proses (Pembeli, Pengguna/User & Admin)**: [`docs/PANDUAN_PENGGUNAAN.md`](./docs/PANDUAN_PENGGUNAAN.md) — mencakup panduan langkah demi langkah mulai dari memilih barang, aturan ongkir subsidi/UMKM, ShareLoc & checkout `order_id`, fitur akun User (*favorit*, *profil*, *pesan lagi*), hingga pengelolaan Admin (*setup lokasi & tarif, Bridge/GAS, proses order, stok & share link warga*).
- **Panduan Teknis & Integrasi (Bridge, GAS v10.0, URL Auto-Connect)**: [`docs/INTEGRASI_TEKNIS.md`](./docs/INTEGRASI_TEKNIS.md) — skema API lengkap, mekanisme fallback otomatis, kalkulasi Haversine gratis, dan pengamanan aplikasi.

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js 20+ (atau Bun)

### Langkah Menjalankan

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server pengembangan di http://localhost:3000
npm run dev

# 3. Periksa tipe TypeScript
npm run lint

# 4. Bangun berkas produksi (output ke folder dist/)
npm run build
```
