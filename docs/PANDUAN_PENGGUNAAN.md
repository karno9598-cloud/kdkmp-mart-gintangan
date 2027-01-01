# Panduan Lengkap Tatacara & Tutorial Setiap Proses — KDKMP Mart

Dokumen ini menjelaskan langkah demi langkah cara menjalankan **setiap proses** di aplikasi **KDKMP Mart** dari tiga sisi pengguna: **Pembeli (Warga)**, **Pengguna / User (Anggota)**, dan **Admin Koperasi**.

> **Penting — Peran KDKMP Mart**: KDKMP Mart berfungsi murni sebagai **etalase dan perantara pemesanan ke WhatsApp**. Seluruh transaksi sebenarnya (konfirmasi akhir, pembayaran, pencatatan keuangan, dan pemotongan stok resmi) tetap diproses melalui aplikasi **KDKMP Desa Gintangan**.

---

## Ringkasan Alur Proses per Peran

| Peran | Proses Utama yang Dijalankan |
| :--- | :--- |
| **1. Pembeli (Tamu)** | Buka link toko → Cari & filter barang → Tambah ke keranjang → Pilih Ambil di Toko / Antar ke Rumah → Cek jarak & ongkir ShareLoc → Pilih cara bayar → Buat pesanan & simpan `order_id` → Kirim ke WhatsApp |
| **2. Pengguna / User** | Daftar / Masuk akun (No. WA + PIN) → Simpan produk favorit → Kelola alamat bawaan → Pantau status & `order_id` di riwayat → Pesan ulang 1 ketuk |
| **3. Admin Koperasi** | Masuk Panel Admin & atur PIN → Atur profil, titik GPS toko & tarif ongkir → Hubungkan & tes Bridge / Google Sheets → Proses pesanan masuk & ShareLoc → Kelola produk/stok & ekspor JSON → Bagikan Link Toko Warga ke Grup WA |

---

## Bagian 1: Tatacara Proses dari Sisi Pembeli (Tanpa Daftar Akun)

Pembeli umum dapat langsung berbelanja tanpa membuat akun atau mengingat kata sandi.

### Proses 1.1: Membuka Toko & Melihat Stok Live
1. Buka tautan toko yang dibagikan Admin di Grup WhatsApp (atau buka alamat aplikasi langsung).
2. Jika dibuka lewat tautan warga atau tautan *auto-connect*, aplikasi otomatis menyinkronkan nama koperasi, warna tema, nomor WhatsApp toko, dan daftar produk beserta **sisa stok live**.
3. Jika ingin memperbarui daftar harga dan stok terbaru secara manual, ketuk tombol **Muat Ulang Harga** di atas katalog *(jeda antar-klik 30 detik untuk menjaga server tetap ringan)*.

### Proses 1.2: Mencari, Memfilter & Melihat Detail Barang
1. **Cari cepat**: Ketik nama barang (misalnya *beras*, *LPG*, *Minyakita*, *kopi*) di kotak pencarian.
2. **Filter Jenis Barang**: Pilih salah satu tab **Semua Jenis**, **Subsidi**, **Non-Subsidi**, atau **UMKM**.
3. **Filter Kategori & Urutkan**: Pilih kategori spesifik di baris kedua atau gunakan menu urutkan (**Harga Paling Murah**, **Harga Paling Mahal**, **Nama A–Z**).
4. **Lihat Detail**: Ketuk foto atau nama produk untuk membuka laci detail (deskripsi, jenis barang, aturan ongkir, dan jumlah stok tersedia), lalu atur jumlah dan ketuk **Masukkan Keranjang**.

### Proses 1.3: Mengatur Jumlah Pesanan di Keranjang
1. Pada kartu produk, ketuk tombol **Pesan** untuk menambahkan 1 unit.
2. Gunakan tombol **(+)** untuk menambah dan **(−)** untuk mengurangi jumlah. Jumlah maksimal otomatis dibatasi sesuai **sisa stok** yang tersedia.
3. Ketuk tombol **Keranjang** di pojok kanan atas (atau bar hijau di bagian bawah layar HP) untuk masuk ke tahap checkout.

### Proses 1.4: Memilih Cara Terima Barang & Cek Aturan Ongkir
Di dalam laci keranjang pada bagian **2. Cara Terima Barang**:
- **Pilihan A — Ambil di Toko**:
  - Berlaku untuk semua nominal belanja tanpa minimal transaksi.
  - Ongkos kirim selalu **Rp 0 (Gratis)**.
- **Pilihan B — Antar ke Rumah**:
  1. **Jika hanya berisi barang Subsidi**: Langsung bisa diantar tanpa minimal belanja dan **Gratis Ongkir**.
  2. **Jika berisi Non-Subsidi / UMKM saja, atau Campuran**: Subtotal barang Non-Subsidi & UMKM harus mencapai batas minimal antar (bawaan **Rp 100.000**).
  3. **Jika minimal antar belum tercapai**: Tombol antar terkunci dan muncul kotak bantuan dengan dua jalan cepat:
     - Ketuk **Ambil di Toko (Langsung Pesan)** agar bisa langsung checkout gratis ongkir, atau
     - Ketuk **Tambah Barang Lagi** untuk menambah belanjaan.

### Proses 1.5: Menghitung Jarak Otomatis & Mengambil ShareLoc
1. Saat memilih **Antar ke Rumah**, aplikasi otomatis mencoba membaca lokasi GPS HP Anda (centang **Kirim lokasi peta (ShareLoc) otomatis** aktif secara bawaan).
2. Anda juga dapat menekan tombol **Cek Jarak** (atau **Ubah Lokasi**) di kotak *Ongkir Mengikuti Jarak Rumah*.
3. Bila browser meminta izin lokasi, pilih **Izinkan / Allow**.
4. Jarak tempuh (km) dan perkiraan ongkir langsung dihitung otomatis dan ditambahkan ke **Total Bayar**.
5. *Jika GPS tidak merespons di dalam ruangan*: Pembeli tetap bisa melanjutkan pesanan; kurir akan melihat alamat patokan atau pembeli bisa mengirim titik peta susulan di halaman struk.

### Proses 1.6: Mengisi Data Pembeli, Cara Bayar & Checkout
1. Isi **Nama Anda** (misalnya: *Pak Budi* / *Bu Siti*).
2. Isi **Nomor HP / WhatsApp** aktif (contoh: `081234567890`).
3. Isi **Alamat / Patokan Rumah** (wajib jika memilih Antar ke Rumah, misalnya: *Dusun Krajan RT 02 RW 01, dekat masjid*) atau catatan pengambilan jika Ambil di Toko.
4. Pilih **Cara Bayar**: **Tunai / COD**, **Transfer**, atau **QRIS**.
5. Ketuk tombol **Buat Pesanan Sekarang**.

### Proses 1.7: Halaman Bukti Pesanan (`order_id`) & Kirim ke WhatsApp
1. Setelah menekan **Buat Pesanan Sekarang**, sistem mencatat pesanan ke server internal / Google Sheets dan menampilkan halaman **Pesanan Tercatat**.
2. Pada halaman bukti tersebut tampil:
   - **Nomor Pesanan (`order_id`)** resmi dari server beserta tombol **Salin ID**.
   - Rincian metode pembayaran, harga barang, ongkir, total bayar, dan status tautan peta ShareLoc.
   - Jika belum memiliki ShareLoc, tersedia tombol **Ambil Lokasi Rumah** dan **Kirim Peta Saja**.
3. Ketuk tombol utama **Kirim ke WhatsApp Sekarang** untuk langsung membuka chat WhatsApp Admin toko dengan format pesan pesanan yang sudah terisi lengkap (atau tekan **Salin isi pesanan** jika ingin menempel manual).

---

## Bagian 2: Tatacara Proses dari Sisi Pengguna / User (Anggota)

Peran **User** ditujukan bagi warga atau anggota koperasi yang rutin berbelanja agar data alamat, barang langganan, dan riwayat order tersimpan rapi.

### Proses 2.1: Mendaftar Akun User Baru
1. Ketuk tombol **Akun** di pojok kanan atas layar.
2. Pastikan berada di tab **User** lalu pilih mode **Daftar**.
3. Isi **Nama Lengkap**, **Nomor WhatsApp**, **Alamat Rumah / Patokan**, dan buat **PIN 4–6 digit angka**.
4. Ketuk **Daftar & Masuk**. Akun langsung aktif pada perangkat tersebut.

### Proses 2.2: Masuk & Keluar Akun User
- **Masuk**: Ketuk **Akun** → tab **User** → mode **Masuk** → masukkan Nomor WhatsApp dan PIN 4–6 digit → ketuk **Masuk sebagai User**.
- **Keluar**: Ketuk nama Anda di pojok kanan atas untuk membuka **Panel User**, lalu ketuk **Keluar ke Mode Pembeli**.

### Proses 2.3: Menyimpan & Membeli dari Produk Favorit
1. Ketuk ikon **Hati** di pojok kanan atas kartu produk (atau tombol simpan di detail produk).
2. Jika belum masuk sebagai User, modal login User akan muncul terlebih dahulu.
3. Buka **Panel User** → tab **Favorit** untuk melihat seluruh produk kesukaan dan menambahkannya ke keranjang dengan 1 ketukan tombol **(+)**.

### Proses 2.4: Mengelola Profil & Alamat Pengiriman Bawaan
1. Buka **Panel User** → tab **Profil**.
2. Ubah **Nama** atau **Alamat / Patokan Bawaan**, lalu ketuk **Simpan Profil**.
3. Setiap kali Anda membuka keranjang untuk checkout, Nama, Nomor WA, dan Alamat sudah terisi otomatis sehingga tidak perlu mengetik ulang.

### Proses 2.5: Memantau Riwayat Pesanan & Pesan Ulang (*Reorder*)
1. Buka **Panel User** → tab **Pesanan**.
2. Anda dapat melihat daftar riwayat transaksi lengkap dengan **`order_id`**, tanggal, rincian barang, status sinkronisasi, dan status proses (**Baru**, **Diproses**, **Selesai**, atau **Batal**).
3. Ketuk tombol **Pesan Lagi** pada transaksi lama untuk langsung memasukkan kembali barang-barang tersebut ke keranjang sesuai ketersediaan stok terbaru.

---

## Bagian 3: Tatacara Proses dari Sisi Admin Koperasi

Peran **Admin** memiliki kendali penuh atas lokasi gerai, tarif ongkir, pesanan masuk, katalog lokal, dan koneksi sinkronisasi.

### Proses 3.1: Masuk ke Mode Admin & Mengatur PIN Admin
1. **Cara membuka halaman login Admin** (pilih salah satu):
   - Gulir ke bagian paling bawah halaman lalu ketuk **Panel Admin**, **atau**
   - Ketuk **logo toko** di pojok kiri atas sebanyak **5 kali berturut-turut**, **atau**
   - Buka URL dengan akhiran `/setup` atau `#admin`.
2. **Pemakaian Pertama Kali**: Sistem meminta Anda membuat **PIN Admin (4–6 digit)** baru. PIN disimpan dalam bentuk hash aman di perangkat Anda.
3. **Mengubah PIN di Kemudian Hari**: Buka **Panel Admin** → tab **Toko** → bagian **Ubah PIN Admin** → masukkan PIN baru 4–6 digit → ketuk **Simpan**.

### Proses 3.2: Mengatur Profil Toko, Lokasi GPS & Tarif Ongkir (`/setup`)
1. Buka **Panel Admin** → tab **Toko** → ketuk **Atur Lokasi, Ongkir & Profil Toko** (atau ketuk menu **Pengaturan Toko** di footer saat mode Admin aktif).
2. **Profil & Identitas Toko**:
   - Isi `Tenant ID` (misal: `kdkmp-digital`), **Nama Toko**, **Tagline**, dan **Alamat Gerai Koperasi**.
   - Isi **No. WhatsApp Admin** (awalan `628...` atau `08...` otomatis dinormalisasi ke `628...`) agar tombol WhatsApp pembeli mengarah ke nomor admin yang benar.
   - Atur **URL Logo Toko** (opsional), **Warna Utama** (contoh `#1B5E20`), dan **Warna Aksen** (contoh `#D4A017`).
3. **Titik Toko & Tarif Ongkir Sesuai Jarak**:
   - Saat berada di lokasi toko/koperasi, tekan **Pakai Lokasi Sekarang** agar koordinat **Latitude Toko** dan **Longitude Toko** terkunci otomatis (atau ketik angka koordinat secara manual).
   - Atur **Gratis s/d (km)** (jarak terdekat bebas ongkir), **Dasar (Rp)**, **Per km (Rp)**, **Maks (km)**, dan **Min. Antar Non-Subsidi / UMKM (Rp)**.
   - Periksa **Contoh ongkir jarak** di bawah formulir untuk memastikan hitungan otomatis sesuai kebijakan koperasi.
4. Ketuk **Simpan Konfigurasi**.

### Proses 3.3: Menghubungkan & Menguji Koneksi Internal KDKMP
Di dalam jendela **Pengaturan White-Label Toko**:
1. Pilih **Mode Koneksi ke Internal KDKMP**:
   - **Otomatis**: Mencoba **Direct Bridge** terlebih dahulu, lalu otomatis memakai **Google Sheets Gatekeeper v10.0** bila Direct Bridge tidak terjangkau.
   - **Direct Bridge saja**: Hanya ke server internal (`/api/public/info`, `/api/public/catalog`, `/api/public/order`).
   - **Google Sheets Gatekeeper v10.0 saja**: Hanya ke Web App GAS (`?action=ping`, `?action=getCatalog`, `createOrder`).
2. Masukkan URL **Direct Bridge** dan/atau URL **Web App GAS**.
3. Ketuk **Tes Bridge** atau **Tes GAS** untuk memverifikasi respons server, jumlah produk aktif, serta sinkronisasi nama koperasi dan warna tema.
4. *(Opsional)* Isi **URL Snapshot JSON Statis** bila toko menggunakan file `catalog.json` di hosting statis gratis untuk menghemat kuota Google Apps Script.
5. Ketuk **Simpan Konfigurasi**.

### Proses 3.4: Memproses Pesanan Masuk
1. Buka **Panel Admin** → tab **Pesanan**.
2. Gunakan filter status di bagian atas (**Semua**, **Baru**, **Diproses**, **Selesai**, **Batal**).
3. Untuk setiap kartu pesanan yang masuk:
   - Periksa nomor **`order_id`**, nama pembeli, metode (*Antar* / *Ambil di Toko*), daftar barang, dan total harga termasuk ongkir.
   - Bila pesanan perlu diantar dan pembeli melampirkan ShareLoc, ketuk tombol **ShareLoc** untuk langsung membuka titik rumah pembeli di Google Maps.
   - Ketuk **Hubungi WA** untuk mengirim konfirmasi ke WhatsApp pembeli (isi pesan status sudah dibuat otomatis).
   - Ubah dropdown status pesanan dari **Baru** → **Diproses** → **Selesai** (atau **Batal**).

### Proses 3.5: Mengelola Produk, Harga, Stok & Ekspor `catalog.json`
1. Buka **Panel Admin** → tab **Produk**.
2. **Menambah Produk Baru**: Ketuk **Tambah Produk**, isi nama, jenis (**Non-Subsidi**, **Subsidi**, atau **UMKM**), kategori, satuan, harga, stok, dan deskripsi, lalu klik **Simpan Produk**.
3. **Mengedit Cepat**: Pada tiap baris produk, Admin dapat langsung mengubah dropdown **Jenis**, angka **Harga**, angka **Stok**, atau menekan tombol status cepat **Tersedia / Habis**.
4. **Reset**: Jika ingin mengembalikan daftar barang persis seperti sumber server/Sheets, ketuk **Reset** di kanan atas.
5. **Ekspor Katalog Statis**: Ketuk **Ekspor `catalog.json`** untuk mengunduh berkas katalog siap unggah ke GitHub Pages atau Cloudflare Pages gratis.

### Proses 3.6: Membagikan Toko ke Warga & Backup Pengaturan
- **Membagikan ke Warga (1 Ketuk Terkoneksi)**:
  1. Buka **Panel Admin** → tab **Toko**.
  2. Ketuk **Salin Link Toko Warga** atau **Kirim ke Grup WA**.
  3. Tautan ini menyematkan konfigurasi toko publik (tanpa PIN Admin) sehingga HP warga langsung memakai titik koordinat toko, tarif ongkir, WhatsApp Admin, dan koneksi server yang benar.
- **Backup / Pindah Perangkat Admin**:
  - Di dalam **Pengaturan Toko**, gunakan **Ekspor File** untuk mengunduh berkas `.json` konfigurasi toko, dan **Impor File** untuk memulihkannya di HP atau komputer admin lain.

---

## Bagian 4: Penanganan Situasi Lapangan

- **Sinyal terputus saat pembeli menekan Buat Pesanan**: Pesanan tetap mendapat nomor referensi lokal dan masuk ke antrean pengiriman latar belakang (*outbox*). Begitu sinyal internet HP kembali normal, aplikasi otomatis mengirim ulang pesanan ke server/Google Sheets.
- **Pembeli lupa menyalakan GPS saat checkout**: Pesanan tetap berhasil tercatat dan tampil di struk. Pembeli dapat menyalakan GPS lalu menekan **Ambil Lokasi Rumah** dan **Kirim Peta Saja** langsung dari halaman struk.
- **Server/Spreadsheet sudah terhubung namun produk masih 0**: Pastikan kolom `status_tampil` barang di sistem internal/Google Sheets tidak bernilai `ARSIP`. Admin/penguji juga dapat menekan **Lihat Contoh Produk (Uji Coba)** di layar katalog kosong untuk mencoba simulasi keranjang & checkout.
