# Panduan Lengkap Penggunaan KDKMP Mart

Dokumen ini berisi tutorial langkah demi langkah bagi **Pembeli (Warga)**, **User (Anggota)**, dan **Admin Koperasi** dalam mengoperasikan KDKMP Mart sehari-hari.

---

## 1. Tutorial untuk Pembeli (Tanpa Perlu Daftar Akun)

Pembeli dapat langsung berbelanja begitu membuka tautan toko dari WhatsApp atau browser HP.

### Langkah 1: Memilih Barang
1. Buka aplikasi KDKMP Mart.
2. Gunakan kolom **Cari** atau ketuk filter jenis barang (**Semua Jenis**, **Subsidi**, **Non-Subsidi**, **UMKM**) maupun kategori produk.
3. Ketuk kartu produk untuk melihat deskripsi singkat & sisa stok, atau langsung ketuk tombol **Pesan**.
4. Atur jumlah barang dengan tombol **(+)** dan **(−)**.

### Langkah 2: Membuka Keranjang & Memilih Pengambilan
1. Ketuk tombol **Keranjang** di kanan atas (atau bar hijau di bagian bawah layar HP).
2. Pilih cara terima barang:
   - **Ambil di Toko**: Gratis ongkir untuk semua nominal belanja.
   - **Antar ke Rumah**:
     - Jika keranjang hanya berisi barang **Subsidi**, pesanan langsung bisa diantar dengan **Gratis Ongkir**.
     - Jika berisi **Non-Subsidi / UMKM** atau **Campuran**, pastikan subtotal Non-Subsidi & UMKM mencapai batas minimal antar (bawaan **Rp 100.000**). Jika belum cukup, aplikasi akan menampilkan tombol cepat **Ambil di Toko (Langsung Pesan)** atau **Tambah Barang Lagi**.

### Langkah 3: Menghitung Ongkir & ShareLoc Otomatis
1. Saat memilih **Antar ke Rumah**, aplikasi otomatis mencari titik lokasi rumah dari GPS HP.
2. Anda juga dapat menekan tombol **Cek Jarak** secara manual.
3. Perkiraan jarak (km) dan biaya ongkir langsung tampil transparan sebelum tombol pesan ditekan.
4. Isi **Nama Anda**, **Nomor HP / WhatsApp**, **Alamat / Patokan Rumah**, dan pilih **Cara Bayar** (*Tunai / COD*, *Transfer*, atau *QRIS*).

### Langkah 4: Menyelesaikan Pesanan & Melihat `order_id`
1. Tekan **Buat Pesanan Sekarang**.
2. Aplikasi mengirim pesanan ke sistem koperasi dan menampilkan halaman bukti pesanan berisi **Nomor Pesanan (`order_id`)** resmi dari server beserta tombol **Salin ID**.
3. Tekan tombol **Kirim ke WhatsApp Sekarang** agar ringkasan pesanan dan tautan Google Maps lokasi rumah langsung terkirim ke admin toko.

---

## 2. Tutorial untuk User (Anggota Koperasi)

Peran **User** cocok untuk pelanggan rutin atau anggota koperasi yang ingin menyimpan alamat dan riwayat belanja.

### Cara Daftar & Masuk
1. Ketuk tombol **Akun** di pojok kanan atas.
2. Pada tab **User**, pilih:
   - **Daftar Baru**: Isi nama lengkap, nomor WhatsApp aktif, alamat rumah/patokan, dan buat **PIN 4–6 digit**.
   - **Masuk**: Masukkan nomor WhatsApp dan PIN yang sudah dibuat.

### Fitur Tambahan User
- Ketuk ikon **Hati** di pojok foto produk untuk menyimpan ke **Produk Favorit**.
- Ketuk nama Anda di pojok kanan atas untuk membuka **Panel User**:
  - Melihat dan memperbarui profil serta alamat bawaan saat checkout.
  - Melihat seluruh riwayat pesanan beserta nomor **`order_id`** dan status terbarunya.
  - Menekan **Pesan Lagi** pada riwayat pesanan lama untuk mengisi keranjang secara instan.

---

## 3. Tutorial untuk Admin Koperasi

### Cara Masuk ke Mode Admin
1. Gulir ke bagian paling bawah halaman dan ketuk **Panel Admin** (atau ketuk logo toko 5 kali berturut-turut untuk langsung menuju pengaturan, atau akses URL `/setup` / `#admin`).
2. **Pertama Kali Masuk**: Buat **PIN Admin (4–6 digit)** Anda sendiri pada perangkat tersebut.
3. **Kunjungan Berikutnya**: Masukkan PIN Admin yang telah dibuat.

### A. Mengatur Lokasi Toko, Ongkir & Koneksi Server (`/setup`)
Di dalam **Panel Admin** → tab **Toko** → klik **Atur Lokasi, Ongkir & Profil Toko**:
1. **Profil Toko**: Atur `Tenant ID` (misal: `demo`), Nama Toko, Tagline, Alamat Gerai, Nomor WhatsApp Admin (format `628...`), URL Logo, serta Warna Utama & Warna Aksen.
2. **Titik GPS Toko & Tarif Ongkir**:
   - Berdiri di toko/gerai koperasi lalu tekan **Pakai Lokasi Sekarang** agar koordinat Latitude & Longitude terisi otomatis, atau isi manual.
   - Tentukan **Gratis s/d (km)**, **Tarif Dasar (Rp)**, **Per km (Rp)**, **Maks Radius (km)**, dan **Min. Antar Non-Subsidi / UMKM (Rp)**.
   - Lihat simulasi tarif ongkir otomatis di bagian bawah kotak pengaturan untuk memastikan tarif sudah sesuai.
3. **Mode Koneksi ke Internal KDKMP**:
   - Pilih **Otomatis** (coba Direct Bridge terlebih dahulu, cadangan GAS Gatekeeper v10.0), **Direct Bridge saja**, atau **Google Sheets Gatekeeper v10.0 saja**.
   - Tempel URL Direct Bridge dan/atau URL Web App GAS, lalu gunakan tombol **Tes Bridge** atau **Tes GAS** untuk memeriksa status koneksi dan menyinkronkan profil koperasi otomatis.
4. Klik **Simpan Konfigurasi**.

### B. Mengelola Pesanan & Produk
- **Tab Pesanan**: Filter pesanan (`Baru`, `Diproses`, `Selesai`, `Batal`), ubah status pesanan, buka tautan **ShareLoc** pembeli di Google Maps, dan hubungi pembeli lewat tombol **Hubungi WA**.
- **Tab Produk**: Tambah produk baru, ubah harga, ubah jenis (`Subsidi`, `Non-Subsidi`, `UMKM`), perbarui stok cepat (`Tersedia` / `Habis`), atau tekan **Ekspor `catalog.json`** untuk diunggah sebagai cadangan katalog statis gratis.

### C. Membagikan Toko ke Grup WhatsApp Warga
Di tab **Toko** pada **Panel Admin** (atau di bagian atas Pengaturan Toko):
- Klik **Salin Link Toko Warga** atau **Kirim ke Grup WA**.
- Tautan tersebut membawa konfigurasi publik toko (tanpa PIN Admin) sehingga warga yang membuka tautan langsung terhubung ke toko koperasi dengan tarif ongkir dan nomor WhatsApp admin yang benar.

---

## 4. Memasang Aplikasi di HP & Komputer (PWA)

- **Android (Chrome)**: Ketuk tombol **Pasang Aplikasi** di bagian bawah halaman, lalu pilih *Install / Pasang*.
- **iPhone / iPad (Safari)**: Ketuk tombol **Pasang Aplikasi** di footer untuk melihat panduan cepat (*ikon Bagikan / Share → Add to Home Screen / Tambah ke Layar Utama*).
- **Desktop Windows (Chrome / Edge)**: Klik ikon *Install* di sisi kanan bilah alamat browser atau tombol **Pasang Aplikasi** di bagian footer.
