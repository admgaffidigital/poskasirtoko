# Server Master Lisensi Multi-Toko — POS Kasir Toko Bangunan

Server Google Apps Script ringan **khusus Super Admin** untuk mengelola seluruh klien berlangganan (Kode Toko, URL backend tiap klien, masa aktif, masa tenggang 3 hari, suspend, & histori pembayaran langganan).

## Cara Pasang (3 Menit, 1× Saja)
1. Buat **Google Spreadsheet** baru bernama **`Master Lisensi POS Kasir Toko`**.
2. Klik menu **Extensions → Apps Script**.
3. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi file [`Code.gs`](./Code.gs) ini.
4. Klik ikon gerigi **Project Settings** → pastikan **Time zone** = **`Asia/Jakarta`**.
5. Kembali ke Editor → pilih fungsi **`setupMasterLisensi`** di toolbar atas → klik **Run** → izinkan akses.
   - **Catat PIN Super Admin (6 digit)** yang tampil pada dialog / *Execution log*.
6. Klik **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - Klik **Deploy**, lalu salin URL Web App (`https://script.google.com/macros/s/.../exec`).
7. Tempel URL tersebut ke **`LICENSE_SERVER_URL`** di `frontend/js/config.js` (atau langsung tempel di halaman Panel Super Admin **`#/lisensi-admin`** pada aplikasi POS).

## Cara Menambah Klien Langganan Baru (~2 Menit per Klien via 1 Perintah)
1. Buat **Google Spreadsheet** baru untuk klien → klik **Extensions → Apps Script** → klik **Project Settings** → set zona waktu **`Asia/Jakarta`** dan salin **Script ID**.
2. Jalankan 1 perintah di terminal VS Code untuk mengunggah seluruh 11 modul `backend/src/*.gs` & langsung menerbitkan Web App klien (aman — `.clasp.json` Toko Utama otomatis dipulihkan):
   ```bash
   npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID_KLIEN>
   ```
3. Buka editor Apps Script klien → pilih **`setupDatabase`** → klik **Run** (catat PIN Owner 6 digit), lalu **`setupTriggers`** → klik **Run**.
4. Buka **`#/lisensi-admin`** di aplikasi POS → masuk pakai PIN Super Admin → klik **+ Tambah Klien** → tempel **URL Web App Klien** hasil langkah #2.
5. Klik tombol **Link / WA** pada baris klien → kirim langsung link aktivasi (`https://pos-anda.vercel.app/?kode=TB-BERKAH01`) + link katalog online (`https://pos-anda.vercel.app/katalog?kode=TB-BERKAH01`) ke WhatsApp klien!

## Update Massal Backend Semua Klien Sekaligus
Setiap kali Anda memperbarui fitur di `backend/src/*.gs`, cukup jalankan 1 perintah ini untuk memperbarui seluruh klien yang terdaftar tanpa mengubah URL Web App mereka:
```bash
npm run gas:deploy-klien -- --all
```

## Alur Masa Aktif & Masa Tenggang (Default 3 Hari)
- **H-8 ke atas (`aktif`):** Normal tanpa banner.
- **H-7 s/d H-0 (`peringatan`):** Banner kuning pengingat masa aktif di bagian atas aplikasi.
- **H+1 s/d H+3 (`tenggang`):** Kasir tetap bisa bertransaksi normal agar tidak mengganggu pembeli, disertai banner merah pengingat perpanjangan.
- **H+4+ (`expired`) atau `suspend`:** Akses terkunci rapi dengan tombol **Perpanjang via WhatsApp Admin** + **Cek Status Ulang**; seluruh data klien di Google Sheets tetap 100% aman.
