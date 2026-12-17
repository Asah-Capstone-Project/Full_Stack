# Backend Bananettes

REST API untuk aplikasi Sistem Pendukung Keputusan Produksi Bananettes. Backend menyimpan akun, produk, penjualan harian, dan hasil prediksi di PostgreSQL, lalu meminta prediksi ke layanan AI. Dibuat dengan Node.js, Express 5, dan PostgreSQL tanpa ORM.

Dokumen pendukung:

- [Dokumentasi backend (PDF)](../docs/Dokumentasi_Backend_Bananettes.pdf): penjelasan lengkap fitur, diagram, ERD, PDM, dan kamus data.
- [Kontrak API](../docs/Kontrak_API.md): request dan respons setiap endpoint.
- [Koleksi Postman](../docs/Bananettes_SPK.postman_collection.json): siap diimpor ke Postman.

## Gambaran singkat

| Pertanyaan | Jawaban |
|---|---|
| Apa | API yang menjadi penghubung frontend, database, dan layanan AI |
| Siapa | Dipakai pemilik usaha lewat frontend; dikelola pengelola backend tim A26-CS048 |
| Kapan | Saat pemilik masuk, mencatat penjualan, meminta prediksi, dan membuka dashboard |
| Di mana | Lokal di `http://localhost:3000/api/v1`; staging di `https://bananettes-spk-api-staging.vercel.app/api/v1` |
| Mengapa | Pemilik butuh dasar angka untuk menentukan jumlah produksi besok |
| Bagaimana | Express memeriksa token dan input, menyimpan data di PostgreSQL, dan memanggil layanan AI untuk prediksi |

## Yang perlu disiapkan

- Node.js 22.13 atau lebih baru, beserta npm.
- PostgreSQL 15 atau lebih baru. Bisa dipasang di laptop atau memakai database gratis di Neon.
- Git.

## Mencoba backend di laptop

Langkah berikut memakai layanan AI tiruan, jadi kamu tidak butuh kunci API dari tim AI.

### 1. Ambil kode dan pasang dependensi

```sh
git clone https://github.com/Asah-Capstone-Project/Full_Stack.git
cd Full_Stack/backend
npm ci
```

### 2. Buat database kosong

Contoh dengan PostgreSQL lokal:

```sh
createdb bananettes_dev
```

Bila memakai Neon, buat database baru di dashboard Neon dan salin connection string-nya.

### 3. Isi konfigurasi

```sh
cp -n .env.example .env
```

Buka `.env`, lalu isi minimal variabel ini:

| Variabel | Contoh | Keterangan |
|---|---|---|
| `DATABASE_URL` | `postgresql://user:pass@127.0.0.1:5432/bananettes_dev` | Alamat database dari langkah 2 |
| `JWT_SECRET` | hasil `openssl rand -hex 32` | Minimal 32 karakter acak |
| `CORS_ORIGIN` | `http://localhost:5173` | Alamat frontend yang boleh memanggil API |
| `AE_BASE_URL` | `http://127.0.0.1:8000` | Biarkan bila memakai layanan AI tiruan |
| `SEED_OWNER_NAME` | `Pemilik Lokal` | Nama akun pertama |
| `SEED_OWNER_EMAIL` | `pemilik@contoh.test` | Email untuk login |
| `SEED_OWNER_PASSWORD` | buat sendiri | Kata sandi untuk login |

File `.env` sudah diabaikan Git. Jangan commit file ini.

### 4. Buat tabel dan akun

```sh
npm run migrate up
npm run seed
```

`migrate up` membuat semua tabel. `seed` membuat akun pemilik dan tiga produk: Banana Strudel, Banana Nugget, dan Banana Cake.

### 5. Jalankan layanan AI tiruan dan backend

Terminal pertama:

```sh
npm run mock:ai
```

Terminal kedua:

```sh
npm run dev
```

Buka `http://localhost:3000/api/v1/health` di browser. Respons berisi `"status":"ok"` dan versi `1.5.0`.

### 6. Coba alur utama dengan curl

Jalankan dari folder `backend`. Perintah `read -rs` menyembunyikan kata sandi agar tidak tersimpan di riwayat terminal.

```sh
B=http://localhost:3000/api/v1
printf "Email: "; read -r EMAIL; printf "Kata sandi: "; read -rs PASS; echo

# Login dan simpan token
TOKEN=$(curl -s -X POST $B/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" |
  node -pe 'JSON.parse(require("fs").readFileSync(0)).data.access_token')

# Daftar produk
curl -s $B/products -H "Authorization: Bearer $TOKEN"

# Unggah contoh penjualan 7 hari untuk 3 produk
curl -s -X POST $B/sales/imports -H "Authorization: Bearer $TOKEN" \
  -F file=@data/contoh_penjualan_7_hari.csv

# Cek kesiapan data, lalu minta prediksi
curl -s $B/predictions/readiness -H "Authorization: Bearer $TOKEN"
curl -s -X POST $B/predictions -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')"
```

Prediksi dari layanan AI tiruan hanya rata-rata 7 hari ditambah 10 persen. Angka itu cuma untuk mencoba alur, bukan hasil model sungguhan. Respons prediksi juga akan memberi catatan bahwa data sudah lama, karena contoh data berakhir 7 Desember 2026.

Bila lebih suka Postman, impor koleksi di folder `docs`, isi variabel `base_url`, `email`, dan `password`, lalu jalankan request `POST /auth/login` terlebih dahulu. Token tersimpan otomatis di variabel `access_token`.

## Struktur folder

| Lokasi | Isi |
|---|---|
| `src/api/app.js` | Daftar route, autentikasi, dan penanganan error. Mulai membaca dari sini |
| `src/api/validation.js` | Aturan validasi input dengan Joi |
| `src/api/sales.js` | Tambah, baca, ubah, dan hapus penjualan |
| `src/api/imports.js`, `ds-sales.js`, `xlsx.js` | Baca file CSV atau XLSX dan pemetaan data DS |
| `src/api/prediction-readiness.js` | Pemeriksaan kecukupan riwayat |
| `src/api/predictions.js` | Membuat dan membaca prediksi |
| `src/api/ai.js`, `ai-contract.js`, `ai-config.js` | Panggilan ke layanan AI, pemeriksaan jawaban, batas waktu |
| `src/api/assistant-context.js` | Konteks data untuk asisten AI |
| `src/api/dashboard.js` | Angka ringkasan dan grafik dashboard |
| `src/api/config.js`, `core.js` | Konfigurasi dan fungsi pendukung |
| `src/database/pool.js` | Koneksi PostgreSQL |
| `src/server.js`, `index.js` | Titik masuk lokal dan Vercel |
| `migrations/`, `sql/` | Struktur database |
| `scripts/` | Seed, pemeriksaan data, dan alat data uji |
| `tools/` | Layanan AI tiruan, backup, deploy, dan smoke test |
| `data/insights.json` | Temuan tim DS untuk dashboard |
| `data/contoh_penjualan_7_hari.csv` | Contoh data untuk mencoba backend |
| `tests/`, `e2e/` | Unit test dan tes end-to-end |

## Tabel database

| Tabel | Isi |
|---|---|
| `users` | Akun yang boleh masuk: pemilik dan tim penguji, hak akses sama |
| `products` | Tiga produk Bananettes dengan ID tetap |
| `daily_sales` | Penjualan satu produk per tanggal, produksi boleh kosong |
| `prediction_runs` | Satu permintaan prediksi beserta status, data input, dan penjelasan |
| `prediction_items` | Hasil prediksi per produk, termasuk status laku (`laku` atau `preorder`) dari AE |

View `v_prediction_evaluation` memasangkan prediksi dengan penjualan aktual untuk dashboard. Penjelasan setiap tabel ada di PDF dokumentasi.

## Format file penjualan

Unduh template dari `GET /sales/template?format=xlsx` atau `format=csv`. Untuk Excel, pakai versi XLSX: kolomnya sudah terpisah, tanggal dan angka sudah berformat, kategori dan nama produk punya pilihan, dan sheet Petunjuk berisi contoh. Versi CSV memakai pemisah koma, sehingga di Excel berbahasa Indonesia isinya bisa tampil dalam satu kolom. Header template mengikuti format dataset tim DS:

```text
tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga
```

- Tanggal memakai format `YYYY-MM-DD` dan tidak boleh melewati hari ini.
- `nama_produk` boleh nama varian, misalnya `Banana Strudel Choco Cheese`. Backend menjumlahkan semua varian Banana Strudel, Banana Nugget, dan Banana Cake per tanggal.
- `kategori_order` diisi `Reguler` atau `Promo/Hampers`. Baris Promo/Hampers, Banana Cake Pcs, dan produk di luar tiga keluarga itu tidak disimpan, tetapi tercantum di ringkasan respons.
- Total harga ditulis tanpa titik ribuan, misalnya `660000`.
- Produk yang tidak ditulis pada tanggal yang ada di file disimpan sebagai 0 terjual (nol asumsi). Setelah itu, produk tersebut pada tanggal itu hanya bisa diubah lewat Ubah data, bukan ditambah lagi.
- Template tidak memuat jumlah produksi. Isi produksi lewat formulir atau Ubah data agar sisa produksi bisa dihitung.
- File maksimal 4 MiB dan 10.000 baris. Satu baris salah membatalkan seluruh file.

Format lama dengan kolom produksi (`tanggal_transaksi, nama_produk, jumlah_terjual, total_harga, jumlah_produksi`) tetap diterima. Backend mengenali format DS dari kolom `kategori_order`. Periksa file DS tanpa menyentuh database dengan `npm run check:ds -- path/ke/file.csv`.

## Perintah npm

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server lokal dengan reload otomatis |
| `npm start` | Menjalankan server tanpa reload |
| `npm run migrate up` | Membuat atau memperbarui tabel |
| `npm run seed` | Membuat akun dan tiga produk |
| `npm run mock:ai` | Menjalankan layanan AI tiruan di port 8000 |
| `npm run data:uji` | Memeriksa kondisi data tanpa mengubah apa pun |
| `npm run check:ds -- <file>` | Memeriksa file DS tanpa database |
| `npm run lint` | Memeriksa gaya kode |
| `npm test` | Unit test |
| `npm run test:e2e` | Tes end-to-end dengan database sementara |
| `npm run test:ae:contract` | Pemeriksaan kontrak layanan AI dengan data tiruan |
| `npm run test:deployed` | Smoke test ke backend yang sudah dideploy |

## Pengujian

```sh
npm run lint
npm test
npm run test:e2e
```

Tiga suite di `npm test` butuh database khusus tes lewat `TEST_DATABASE_URL` (nama database berakhiran `_test`) dan `TEST_UPGRADE_DATABASE_URL` (database kosong berakhiran `_upgrade_test`). Tanpa variabel itu, suite tersebut dilewati. Tes end-to-end butuh PostgreSQL lokal dengan izin `CREATEDB`; atur koneksinya lewat `E2E_ADMIN_DATABASE_URL` bila perlu. Jangan memakai database operasional untuk tes.

GitHub Actions menjalankan lint, migrasi, unit test, dan tes end-to-end pada setiap pull request ke `main` dan push ke `main` yang mengubah folder `backend`.

### Hasil pengujian terakhir

Hasil pada backend v1.5.0:

| Pengujian | Perintah | Hasil |
|---|---|---|
| Lint | `npm run lint` | Lulus |
| Unit dan integrasi | `npm test` | 129/129 |
| End-to-end | `npm run test:e2e` | 40/40 |
| Kontrak AE, layanan tiruan | `npm run test:ae:contract` | 9/9 |
| Kontrak AE, layanan AE asli | `npm run test:ae:contract -- --live` | 9/9 (17 Desember 2026) |
| Smoke test staging | `npm run test:deployed` | 22/22 |

Uji kontrak langsung mencakup dua skenario forecast (`lightgbm-v1`), dua skenario penjelasan Gemini, dan lima skenario AI Assistant. Forecast pertama sempat melewati batas waktu karena layanan AE di Render baru aktif dari mode tidur, lalu lulus pada percobaan ulang. Mode `--live` membutuhkan `backend/.env.ae` (salin dari `ae-contract.env.example`) yang berisi alamat dan kunci layanan AE; jangan masukkan berkas itu ke Git.

Unit test dan tes end-to-end memakai PostgreSQL lokal dan layanan AI tiruan. Smoke test staging tidak memanggil layanan AI, sehingga layanan AI diuji terpisah lewat uji kontrak langsung. Rincian setiap suite ada di [Dokumentasi Backend bab 11](../docs/Dokumentasi_Backend_Bananettes.pdf).

## Akun

Aplikasi tidak punya peran admin. Tabel `users` berisi paling banyak dua akun dengan hak akses sama:

| Akun | Variabel | Dipakai untuk |
|---|---|---|
| Pemilik | `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD` | Pemakaian sehari-hari dan impor data DS |
| Tim penguji | `SEED_TEAM_NAME`, `SEED_TEAM_EMAIL`, `SEED_TEAM_PASSWORD`, `SEED_TEAM_ACTIVE` | Demo dan pengujian; datanya bisa dibersihkan terpisah |

Isi ketiga variabel `SEED_TEAM_*` atau kosongkan semuanya. Menjalankan `npm run seed` ulang mengganti kata sandi dan membatalkan token lama. Ubah `SEED_TEAM_ACTIVE=false` lalu jalankan seed untuk menonaktifkan akun tim.

## Memeriksa dan membersihkan data

```sh
npm run data:uji
```

Tanpa opsi, perintah ini hanya membaca: akun, ID produk, jumlah baris data DS, ringkasan prediksi, dan kesiapan prediksi. Dua opsi mengubah data dan wajib `--konfirmasi=<nama database>` serta backup `.staging-backups/*.dump` yang berumur kurang dari 2 jam (`--tanpa-backup` khusus database lokal):

| Opsi | Dampak |
|---|---|
| `--hapus-data-tim` | Menghapus penjualan dan prediksi buatan akun tim penguji |
| `--reset-operasional` | Menghapus semua penjualan dan prediksi, lalu menyeragamkan ID produk. Akun dan produk tetap ada |

Untuk staging, jalankan `env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run data:uji`.

## Staging dan deploy

Backend staging berjalan di Vercel region Singapura (`sin1`): `https://bananettes-spk-api-staging.vercel.app/api/v1`. Database staging memakai Neon. Layanan AI tim berjalan di Render.

Konfigurasi staging disimpan di `.env.staging` (diabaikan Git). `DATABASE_URL` berisi koneksi langsung untuk migrasi, dan `DATABASE_URL_POOLED` berisi koneksi pooled untuk Vercel.

Urutan deploy dari folder `backend`:

```sh
node tools/backup-staging.js &&
env -u DATABASE_URL npm run migrate -- up --envPath .env.staging &&
npm run deploy:staging
```

Rangkaian berhenti bila salah satu langkah gagal. `backup-staging.js` membuat arsip `pg_dump` di `.staging-backups/`; versi `pg_dump` harus sama atau lebih baru dari server, dan `PG_DUMP_BIN` bisa menunjuk ke versi lain. `deploy:staging -- --check --require-ae` memeriksa konfigurasi tanpa deploy.

Setelah deploy, jalankan smoke test dengan akun tim penguji:

```sh
printf "Email: "; read -r SMOKE_EMAIL; printf "Kata sandi: "; read -rs SMOKE_PASSWORD; echo
SMOKE_BASE_URL=https://bananettes-spk-api-staging.vercel.app/api/v1 \
SMOKE_EMAIL=$SMOKE_EMAIL SMOKE_PASSWORD=$SMOKE_PASSWORD npm run test:deployed
```

Di produksi, log Vercel menulis satu baris per request: `API <method> <path> <status> <ms> <request_id>`. Cocokkan `request_id` dengan header `X-Request-Id` di browser untuk melacak request yang lambat.

## Masalah yang sering muncul

| Gejala | Penyebab dan solusi |
|---|---|
| Browser menampilkan error CORS | Origin frontend belum ada di `CORS_ORIGIN`. Tambahkan, lalu jalankan ulang server |
| Login berhasil, request berikutnya `UNAUTHORIZED` | Token kedaluwarsa (1 jam) atau seed dijalankan ulang. Login lagi |
| `INSUFFICIENT_HISTORY` saat prediksi | Setiap produk butuh minimal 7 tanggal penjualan. Tambahkan data |
| `INCOMPLETE_HISTORY` saat prediksi | Ada tanggal yang terisi untuk sebagian produk saja. Lengkapi pasangan produk dan tanggal di `details` |
| `AI_UNAVAILABLE` saat lokal | Layanan AI tiruan belum berjalan. Jalankan `npm run mock:ai` |
| `AI_TIMEOUT` di staging | Layanan AI di Render sedang tidur. Tunggu sebentar, lalu coba lagi |
| Dashboard kosong | Filter tanggal tidak mencakup data. Coba `date_from=2026-06-01&date_to=2026-10-31` untuk data DS |
| `pg_dump` gagal karena versi | Pasang PostgreSQL client yang lebih baru dan isi `PG_DUMP_BIN` |
