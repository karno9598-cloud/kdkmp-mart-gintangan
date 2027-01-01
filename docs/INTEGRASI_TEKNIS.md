# Dokumentasi Teknis & Integrasi KDKMP Mart

Dokumen ini menjelaskan arsitektur teknis integrasi antara **KDKMP Mart** (etalase publik) dengan aplikasi internal **KDKMP Digital** melalui dua jalur koneksi resmi (**Direct Bridge** dan **Google Sheets Gatekeeper v10.0**), mekanisme *auto-connect*, perhitungan ongkir lokal, dan perlindungan keamanan.

---

## 1. Alur Kerja Koneksi Ganda (`auto` / `bridge` / `gas`)

Pengaturan mode koneksi berada pada `StoreConfig.connectionMode`:

- **`auto` (bawaan)**:
  1. Jika `staticCatalogJsonUrl` diisi, muat snapshot statis terlebih dahulu untuk menghemat kuota server.
  2. Mencoba **Direct Bridge** (`GET /api/public/info` dan `GET /api/public/catalog` secara paralel).
  3. Apabila Direct Bridge tidak dapat diakses (timeout, CORS, atau halaman redirect login), sistem otomatis beralih ke **Google Sheets Gatekeeper v10.0** (`GET ?action=ping` + `GET ?action=getCatalog`).
- **`bridge`**: Hanya menggunakan server internal Direct Bridge (`/api/public/*`).
- **`gas`**: Hanya menggunakan Google Apps Script Web App (`?action=ping`, `?action=getCatalog`, `createOrder`).

Untuk mencegah lonjakan beban di pagi hari saat ratusan warga membuka aplikasi bersamaan:
- Cache katalog di `localStorage` memakai masa simpan bawaan **10 menit** dengan *jitter* ±15% agar masa kedaluwarsa tidak jatuh di detik yang sama.
- Menggunakan pola *Stale-While-Revalidate (SWR)* serta penggabungan request paralel (*in-flight coalescing*) dan jeda *cooldown* 45 detik bila server sibuk.

---

## 2. Kontrak API Mode Direct Bridge (Server Internal KDKMP)

Base URL bawaan diarahkan ke server internal KDKMP (tanpa trailing slash).

### A. Info Toko
- **Endpoint**: `GET {bridgeBaseUrl}/api/public/info` *(menambahkan `?tenantId=kdkmp-digital` bila dikonfigurasi)*
- **Field yang Disinkronkan Otomatis**:
  - `coopName` / `storeName` / `nama_toko` → Nama toko di header, hero, & pesan WA
  - `coopTagline` / `tagline` → Slogan toko
  - `coopAddress` / `address` → Alamat gerai koperasi
  - `themeColor` & `accentColor` → Warna tema utama & aksen (divalidasi format hex `#RRGGBB`)
  - `whatsappAdmin` / `whatsapp` / `phone` → Nomor WhatsApp tujuan checkout
  - `logoUrl`, `storeLat`, `storeLng`, serta parameter tarif ongkir opsional

### B. Katalog Publik & Stok Live
- **Endpoint**: `GET {bridgeBaseUrl}/api/public/catalog`
- **Normalisasi Item**:
  - Menyaring item agar `status_tampil !== 'ARSIP'` dan status aktif bernilai benar (`aktif !== false`).
  - Memetakan `id` / `productId`, `sku` / `kode_produk`, `name` / `nama`, `price` / `harga_jual` / `harga`, `stock` / `stok_tersedia` / `stok_akhir`, `unit` / `satuan`, `category` / `kategori`, `jenis_barang`, serta `imageUrl` / `foto_url`.

### C. Pengiriman Pesanan Checkout
- **Endpoint**: `POST {bridgeBaseUrl}/api/public/order`
- **Header**: `Content-Type: application/json`
- **Body JSON**:
```json
{
  "tenantId": "kdkmp-digital",
  "customerName": "Nama Pembeli",
  "customerPhone": "6281234567890",
  "customerAddress": "Alamat / Patokan Rumah atau Ambil di Toko",
  "paymentMethod": "TUNAI",
  "notes": "Ringkasan metode ambil/antar, jarak, ongkir & tautan ShareLoc",
  "items": [
    {
      "productId": "PRD-001",
      "sku": "SMB-001",
      "name": "Nama Produk",
      "qty": 2,
      "price": 15000
    }
  ]
}
```
- **Respons yang Dibaca**: Mengambil nomor pesanan dari `order_id` (atau `orderId`, `data.order_id`, `order.order_id`) untuk ditampilkan pada halaman konfirmasi checkout dan dicantumkan pada format pesan WhatsApp.

---

## 3. Kontrak API Mode Google Sheets Gatekeeper (Code.gs v10.0)

Menggunakan 1 Spreadsheet terpadu untuk aplikasi Internal dan KDKMP Mart **tanpa `API_TOKEN` admin** di sisi klien.

### A. Ping & Profil Toko
- **Endpoint**: `GET {gasWebAppUrl}?action=ping&tenantId={tenantId}`
- Mengambil `coopName`, `coopTagline`, `coopAddress`, `themeColor`, dan `accentColor` untuk memperbarui tampilan toko secara dinamis.

### B. Katalog Publik (Cache 10 Menit)
- **Endpoint**: `GET {gasWebAppUrl}?action=getCatalog&tenantId={tenantId}`
- Menyaring baris dengan `status_tampil !== 'ARSIP'` dan membaca stok live terbaru.

### C. Kirim Pesanan ke Tab `Order_Marketplace`
- **Endpoint**: `POST {gasWebAppUrl}`
- **Header**: `Content-Type: text/plain;charset=utf-8` *(mencegah preflight CORS `OPTIONS` pada Google Apps Script Web App)*
- **Body JSON** (tanpa `API_TOKEN`):
```json
{
  "action": "createOrder",
  "targetTab": "Order_Marketplace",
  "tenantId": "kdkmp-digital",
  "customerName": "Nama Pembeli",
  "customerPhone": "6281234567890",
  "customerAddress": "Alamat Pengiriman",
  "paymentMethod": "TUNAI",
  "notes": "Catatan & ShareLoc",
  "items": [
    {
      "productId": "PRD-001",
      "sku": "SMB-001",
      "name": "Nama Produk",
      "qty": 2,
      "price": 15000
    }
  ]
}
```
- Setelah pesanan berhasil tercatat (`synced: true`), cache katalog langsung dibersihkan dan katalog dimuat ulang agar **stok live** di etalase langsung terbarui.
- Bila jaringan pembeli terputus saat submit, payload disimpan aman ke **antrean lokal (`pending_outbox`)** dan otomatis dikirim ulang begitu koneksi `online` kembali.

---

## 4. Mekanisme Auto-Connect URL (`?bridge=&tenant=&gas=`)

Aplikasi dapat dibuka dari aplikasi Internal KDKMP atau tautan undangan menggunakan parameter query:

```text
https://<domain-mart>/?bridge=https://...&tenant=kdkmp-digital&gas=https://script.google.com/macros/s/.../exec
```

Parameter opsional lain yang didukung:
- `storeName` / `coopName` — nama toko/koperasi
- `themeColor` & `accentColor` — warna tema hex
- `wa` — nomor WhatsApp Admin (`628...`)
- `lat` & `lng` — koordinat gerai koperasi
- `mode` — `auto`, `bridge`, atau `gas`

Saat dibuka:
1. Seluruh URL diverifikasi hanya menerima skema aman `https:` (atau `http://localhost` / `127.0.0.1`).
2. Konfigurasi disimpan ke `localStorage` perangkat dan cache katalog lama untuk `tenantId` terkait langsung dibersihkan agar segera menarik data baru.
3. Parameter query dibersihkan dari address bar melalui `window.history.replaceState` agar tampilan URL tetap bersih dan aman dibagikan ulang.

---

## 5. Kalkulasi Jarak Gratis (ShareLoc + Haversine)

- Pengambilan koordinat rumah memanfaatkan `navigator.geolocation` dengan fallback akurasi jaringan bila GPS dalam ruangan mengalami timeout.
- Jarak tempuh dihitung menggunakan rumus Haversine dengan faktor rute jalan desa `1.25×` tanpa memanggil API berbayar:
  - Radius gratis (`jarak <= freeDeliveryRadiusKm`) → Ongkir `Rp 0`
  - Di luar radius gratis → `shippingBaseFee + ceil(max(0, jarak - freeDeliveryRadiusKm)) * shippingPerKm`
- Aturan **Subsidi** (`ongkir = 0` tanpa minimal belanja) dan **Non-Subsidi / UMKM / Campuran** (`minDeliveryAmount`, bawaan `Rp 100.000`) dievaluasi secara konsisten baik di halaman keranjang maupun pada ringkasan struk dan pesan WhatsApp.
