# Backend Bananettes v1.4

API untuk login owner, penjualan, impor data DS, dashboard, prediksi, dan penjelasan AE. Dibuat dengan Express dan PostgreSQL, tanpa ORM atau lapisan repository tambahan. Node.js 22.13+ dan PostgreSQL 15+ diperlukan.

[Kontrak API lengkap v1.4](../docs/aktif/Kontrak_API_v1.4.md) · [Hasil penyederhanaan dan rubrik](../docs/laporan/BACKEND_SEDERHANA_v1.4.md) · [Panduan AE](../docs/panduan/INTEGRASI_AE.md)

[Indeks dokumentasi backend](../docs/README.md) memisahkan acuan aktif, panduan, laporan bertanggal, dan arsip versi lama.

## Mulai dari alur ini

1. Owner login dan memperoleh token.
2. Owner mengisi penjualan harian atau mengunggah CSV/XLSX.
3. Backend memvalidasi dan menyimpan penjualan.
4. Dashboard membaca data tersebut. Prediksi mengirim riwayat ke AE, lalu menyimpan hasil dan penjelasannya.

Baca `src/api/app.js` untuk melihat endpoint, lalu buka file layanan sesuai fitur. Semua SQL berada di layanan terkait sehingga alurnya bisa diikuti langsung.

| File | Tanggung jawab |
|---|---|
| `src/api/app.js` | Route, autentikasi, middleware, respons error |
| `src/api/validation.js` | Validasi input menggunakan Joi |
| `src/api/sales.js` | Tambah, daftar, ubah, hapus penjualan |
| `src/api/imports.js`, `ds-sales.js` | Baca file, validasi, pemetaan DS, simpan sekaligus |
| `src/api/prediction-readiness.js` | Periksa kecukupan riwayat |
| `src/api/predictions.js` | Buat dan baca riwayat prediksi |
| `src/api/ai.js`, `ai-contract.js`, `ai-config.js` | Panggil AE, validasi respons, penjelasan cadangan, konfigurasi timeout |
| `src/api/assistant-context.js` | Snapshot konteks penjualan/prediksi terbatas untuk assistant |
| `src/api/dashboard.js` | Ringkasan, grafik, waste, evaluasi, temuan DS |
| `src/api/config.js`, `core.js`, `xlsx.js` | Konfigurasi dan fungsi pendukung |
| `src/database/pool.js` | Koneksi PostgreSQL |
| `src/server.js`, `index.js` | Entry lokal dan entry Vercel |

## Lima tabel bisnis aktif

| Tabel | Isi |
|---|---|
| `users` | Akun owner |
| `products` | Tiga produk utama dan satuannya |
| `daily_sales` | Satu produk per tanggal, penjualan dan produksi opsional |
| `prediction_runs` | Satu permintaan prediksi, snapshot input, status, penjelasan |
| `prediction_items` | Hasil setiap produk dari permintaan tersebut |

Impor baru tidak membutuhkan tabel log. `import_id` menjadi UUID kelompok unggahan pada penjualan. Impor tetap satu transaksi: semua baris berhasil atau tidak ada yang masuk. Log lama dipertahankan di `backend_archive.sales_imports`; arsip v0.1 tetap di `legacy_v01`. Tabel pencatat migrasi bukan tabel bisnis.

Dua tabel prediksi dipertahankan karena satu permintaan menghasilkan beberapa produk. Riwayat dan evaluasi tetap dapat dibaca tanpa memanggil AE ulang.

## Menjalankan secara lokal

Dari root repository:

```sh
cd backend
npm ci
cp -n .env.example .env
```

`npm ci` memasang dependensi; `cp -n` membuat konfigurasi tanpa menimpa file lama. Isi `DATABASE_URL` dengan database pengembangan, `JWT_SECRET` minimal 32 karakter, akun `SEED_OWNER_*`, `CORS_ORIGIN`, dan alamat AE. Gunakan `TRUST_PROXY_HOPS=0` untuk lokal. Jangan commit `.env`.

```sh
npm run migrate up
npm run seed
npm run dev
```

Migrasi mengubah database yang ditunjuk konfigurasi. Seed membuat/memperbarui owner dan tiga produk; seed ulang mengganti password dan membatalkan token owner lama. Database yang sudah mempunyai akun tidak perlu di-seed ulang. Gunakan ID produk dari `GET /products`.

API lokal: `http://localhost:3000/api/v1`. `GET /health` mengembalikan versi `1.4.0`; `GET /health/ready` memeriksa koneksi database. Readiness tidak membuktikan kelengkapan migrasi atau ketersediaan AE.

Untuk upgrade v1.3, simpan backup lalu jalankan migrasi baru sebelum menyalakan kode v1.4. Data penjualan dan prediksi dipertahankan. Jangan mengedit/mengulang SQL baseline lama secara manual. Database v0.1 mengikuti [panduan upgrade](../docs/panduan/UPGRADE_v1.2.md). Migrasi v1.4 tidak menyediakan rollback otomatis karena impor baru tidak mempunyai log model lama.

## Input penjualan dan file DS

Produksi boleh kosong (`null`). Waste dihitung `produksi - terjual` hanya jika produksi diketahui. Nol berarti benar-benar tercatat nol. Tidak ada produksi rekaan dari penjualan maupun pembagian waste bulanan menjadi waste harian.

Unggah multipart field `file` ke `POST /sales/imports`. Batas saat ini **4 MiB dan 10.000 baris**, termasuk jumlah baris hasil pemetaan. CSV UTF-8 mendukung pemisah koma/titik koma; XLSX tidak menerima formula atau enkripsi.

| Format | Header |
|---|---|
| Template operasional | `tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi` |
| Dataset bersih DS | `tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga` |

Template tersedia dari `GET /sales/template?format=csv` atau `format=xlsx`. Gunakan tanggal `YYYY-MM-DD`, uang tanpa pemisah ribuan, dan titik desimal. Kolom produksi wajib ada pada template, tetapi nilainya boleh kosong.

Format DS mengikuti baseline AE yang diserahkan tim: hanya kategori `Reguler`; varian Strudel/Nugget/Cake digabung ke tiga keluarga; `Banana Cake Pcs`, pudding, promo, dan hampers dikecualikan. Respons memuat jumlah baris/nilai yang masuk dan dikecualikan. Jumlah unit mengikuti AE, tanpa konversi half/box yang belum ditetapkan.

Khusus dataset DS lengkap, tanggal yang tercatat di dataset dianggap hari buka sesuai baseline AE. Produk yang tidak tercatat pada tanggal itu menjadi nol dengan `is_inferred_zero=true`. Tidak dibuat tanggal baru. Form/template biasa tidak memakai asumsi ini. Penanda nol asumsi tidak boleh dikirim manual; PATCH yang valid menandai baris sebagai sudah ditinjau. Nol asumsi dikecualikan dari aktual MAE/MAPE dan persentase kelengkapan observasi.

Periksa file DS tanpa koneksi atau perubahan database:

```sh
npm run check:ds -- /path/bananettes_sales_daily_clean.csv
```

Dataset tim menghasilkan 390 baris dari 487 baris sumber: 209 rekap teramati dan 181 nol asumsi. Sebanyak 106 baris sumber dikecualikan sesuai cakupan AE. Impor ulang tanggal/produk yang sudah ada ditolak, bukan ditambahkan dua kali. Angka omzet hanya mencakup tiga keluarga reguler, bukan seluruh transaksi toko.

## Dashboard dan data kosong

- Pilih rentang yang sesuai dengan data, misalnya `date_from=2026-06-01&date_to=2026-10-31` untuk dataset DS. Filter eksplisit tidak diganti diam-diam. Tanpa filter, dashboard tetap menggunakan 30 hari terakhir.
- `GET /dashboard/last-update` menyediakan `available_period`, `total_entries`, dan tanggal data terakhir untuk membantu UI memilih periode.
- Data sintetis dari `seed:sample` tidak tampil pada dashboard/prediksi operasional.
- Produksi/waste yang belum lengkap tetap `null`. `production_completeness_percent` menjelaskan kelengkapan produksi; `observed_entries` dan `inferred_zero_entries` membedakan observasi dan nol asumsi.
- Evaluasi baru ada ketika prediksi historis dapat dipasangkan dengan penjualan aktual yang teramati. Tidak ada angka akurasi tetap dari mockup.
- `data/insights.json` berisi ringkasan historis yang dihitung dari DS sesuai cakupan AE. Temuan tampil hanya jika periode penuh dan produknya cocok. `INSIGHTS_FILE` dapat mengganti file bawaan; file pengganti yang tidak valid menghasilkan daftar kosong.

## Prediksi dan AE

`GET /predictions/readiness` memeriksa minimum **7 tanggal per produk aktif** dalam 56 hari kalender yang berakhir pada data terbaru. Default mengikuti UI dan baseline AE; konfigurasi lama `PREDICTION_MIN_HISTORY_DAYS=14` harus diganti jika ingin memakai tujuh hari. `data_age_days` dan `note` menunjukkan jika data sudah lama. Tanggal sumber tidak digeser; target prediksi tetap besok dalam WITA. Readiness juga memeriksa kelengkapan panel produk/tanggal. Panel tidak lengkap ditolak dengan INCOMPLETE_HISTORY sebelum AE dipanggil. `data_fresh` memeriksa umur maksimal satu hari per produk; `operational_ready` menggabungkan kesiapan teknis dan kesegaran. Riwayat lama yang lengkap tetap bisa dipakai untuk demo/evaluasi, disertai peringatan tanggal di respons dan teks penjelasan. Kualitas input bukan jaminan akurasi model.

`POST /predictions` memanggil `/v1/forecast`, lalu `/v1/explanations`. Respons forecast divalidasi sebelum disimpan. Forecast gagal menghasilkan status/error yang jelas. Explanation gagal tetap menyimpan rekomendasi dengan teks cadangan. `Idempotency-Key` mencegah permintaan ulang membuat hasil ganda. Timeout dan retry terbatas tetap dipertahankan.

Untuk mencoba alur lokal, jalankan `npm run mock:ai` di terminal lain dan isi `AE_BASE_URL=http://127.0.0.1:8000`. Mock bukan model produksi. Backend di Vercel memerlukan alamat AE publik; localhost laptop tidak dapat dipakai. Paket AE yang diperiksa pada 8 Desember sudah mempunyai forecast LightGBM dengan baseline cadangan, explanation, dan assistant. Backend menyuplai konteks dari database. URL AE di Render dan API key dari tim AE sudah terpasang di staging; hasil uji live ada di [laporan 8 Desember](../docs/laporan/UJI_AE_LIVE_DAN_AUDIT_2026-12-08.md).

## Pengujian

| Perintah | Dampak |
|---|---|
| `npm run lint` | Memeriksa kode |
| `npm test` | Tes logika/kontrak; dua suite PostgreSQL dilewati tanpa URL tes |
| `npm run test:ae:contract` | Sembilan pemeriksaan offline: forecast, explanation, dan assistant |
| `npm run test:e2e` | Membuat database lokal sementara, menjalankan HTTP backend/AE tiruan, lalu membersihkan fixture |
| `npm run test:staging:write -- --check` | Memeriksa konfigurasi staging tanpa koneksi/tulis |
| `npm run test:staging:write` | Menulis fixture staging dan membersihkannya; memerlukan staging v1.4 |

Dua suite database memerlukan `TEST_DATABASE_URL` pada database `_test` dan `TEST_UPGRADE_DATABASE_URL` pada database kosong terpisah `_upgrade_test`. Keduanya dibaca dari environment proses. E2E memerlukan PostgreSQL loopback dengan izin `CREATEDB`; `E2E_ADMIN_DATABASE_URL` dapat mengatur koneksinya. Jangan memakai database operasional untuk tes. Backend CI menyiapkan PostgreSQL dan menjalankan lint, migrasi, unit/integrasi, serta E2E.

Hasil dan keterbatasan pemeriksaan revisi ini dicatat di [laporan v1.4](../docs/laporan/BACKEND_SEDERHANA_v1.4.md). Laporan tes/deploy v1.3 sebelumnya tidak membuktikan migrasi v1.4 sudah lulus.

## Staging dan deployment

Staging tim: `https://bananettes-spk-api-staging.vercel.app/api/v1`, dengan region `sin1` (Singapore) pada `vercel.json`. Berdasarkan log operator tanggal 3 Desember 2026, backup, migrasi v1.4, dan deploy berhasil; smoke test mencatat 22 lulus dan 0 gagal. Pada 4 Desember 2026, hasil impor dan dashboard FE menunjukkan 390 baris untuk Juni–Oktober, 1.057 unit terjual, dan pendapatan Rp70.397.722. Pada 8 Desember 2026, revisi integrasi AE/DS dideploy dengan `--require-ae` dan smoke test kembali mencatat 22 lulus dan 0 gagal. Uji live AE pada hari yang sama: forecast LightGBM lulus setelah satu retry, explanation dijawab HTTP 503 dari sisi AE ([laporan uji AE live](../docs/laporan/UJI_AE_LIVE_DAN_AUDIT_2026-12-08.md)). Produksi harian belum tersedia. Status ini merupakan catatan penerapan pada tanggal tersebut, bukan pemeriksaan otomatis kondisi layanan saat ini.

Project plan menyebut Render untuk BE dan Hugging Face Spaces untuk AE. Yang dipakai sekarang adalah BE di Vercel dan AE di Render; keduanya perlu dicatat sebagai perubahan dari plan dalam dokumentasi penyerahan. Batas unggahan BE dan validasi FE pada `SalesBulkImportCard.jsx` sudah sama-sama 4 MiB.

AE di Render paket gratis tidur setelah 15 menit tanpa permintaan. Permintaan pertama sesudahnya bisa timeout lalu berhasil pada retry forecast, seperti pada uji live 8 Desember. Sebelum demo atau penilaian, buka `GET /health` milik AE dan tunggu sampai membalas, baru jalankan prediksi.

Skrip `npm run deploy:staging -- --check` memeriksa `.env.staging`. Setelah migrasi pada database staging yang sudah di-backup, `npm run deploy:staging` memasang konfigurasi pada proyek staging lalu deploy dan smoke test. Skrip tidak menjalankan migrasi/seed. Empat variabel AI_FORECAST_TIMEOUT_MS, AI_FORECAST_MAX_RETRIES, AI_EXPLANATION_TIMEOUT_MS, dan AI_TOTAL_TIMEOUT_MS ikut dipasang dari .env.staging. Untuk rilis yang memerlukan AI, gunakan `npm run deploy:staging -- --check --require-ae`: URL HTTPS akhir dan key wajib valid; ini pemeriksaan konfigurasi, bukan koneksi. `DATABASE_URL` langsung dipakai untuk migrasi; `DATABASE_URL_POOLED` dipasang sebagai koneksi runtime. JWT staging harus berbeda dari lingkungan utama. Pastikan minimum riwayat pada `.env.staging` bernilai 7 dan `CORS_ORIGIN` berisi origin FE sebenarnya.

Jalankan `node tools/backup-staging.js` dari folder backend sebelum migrasi. Skrip memvalidasi pemisahan staging, membuat arsip `pg_dump` di `.staging-backups/`, lalu memeriksa daftar isinya dengan `pg_restore --list`. Opsi `--check` hanya memeriksa konfigurasi dan ketersediaan utilitas lokal. Versi `pg_dump` harus sesuai atau lebih baru dari server; gunakan `PG_DUMP_BIN` untuk menentukan executable lain. Pemeriksaan daftar isi belum membuktikan restore penuh. Folder `.staging-backups/` dan `.staging-data/` diabaikan Git dan Vercel karena memuat backup dan data sumber privat.

Urutan penerapan perubahan berikutnya, dari folder `backend`:

```bash
node tools/backup-staging.js &&
env -u DATABASE_URL npm run migrate -- up --envPath .env.staging &&
npm run deploy:staging
```

Rangkaian berhenti jika salah satu langkah gagal. Akun dan produk staging yang sudah tersedia tidak perlu di-seed ulang. Impor data DS dilakukan satu kali melalui `POST /sales/imports`; setelah berhasil, periksa dashboard dengan `date_from=2026-06-01&date_to=2026-10-31`. Dari 487 baris sumber, 381 baris termasuk cakupan dan 106 dikecualikan. Agregasi menghasilkan 209 baris penjualan tercatat, lalu 181 baris nol asumsi ditambahkan dengan penanda, sehingga total 390. Jangan menyamakan nol asumsi dengan observasi penjualan atau produksi yang diketahui.

`npm run test:deployed` secara bawaan memakai deployment utama lama. Untuk staging, atur `SMOKE_BASE_URL` ke alamat staging dan `DOTENV_CONFIG_PATH=.env.staging`; kredensial hanya dipakai pada target yang dipercaya. Gunakan [Postman v1.4](../docs/aktif/Bananettes_SPK_v1.4.postman_collection.json) untuk request terbaru dan filter dataset historis; pilih berkas unggahan sendiri. Koleksi v1.3 tetap menjadi arsip.

Diagram dan PDM yang sesuai migrasi terbaru: [paket desain v1.4](../docs/desain-v1.4/README.md). Catatan alasan hosting: [arsitektur](../docs/aktif/ARSITEKTUR_BACKEND_v1.4.md#keputusan-hosting-yang-dapat-dikonfirmasi).

## Revisi integrasi 8 Desember 2026

Rincian perubahan dan keterbatasan pengujian: [catatan integrasi AE/DS](../docs/laporan/INTEGRASI_AE_DS_2026-12-08.md). Revisi ini tidak memerlukan migrasi, seed ulang, atau impor ulang DS. Hanya backend dan dokumentasinya yang berubah.

Uji AE live, deploy staging, audit tes lokal, dan pembaruan dependensi (joi, multer, serta turunan express) pada hari yang sama: [laporan uji AE live dan audit](../docs/laporan/UJI_AE_LIVE_DAN_AUDIT_2026-12-08.md).
