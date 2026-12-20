# Backend BanaSight

[Kembali ke panduan proyek](../README.md) · [Panduan frontend](../frontend/README.md) · [Kontrak API](../docs/Kontrak_API.md) · [Dokumentasi Backend (PDF)](../docs/Dokumentasi_Backend_Bananettes.pdf) · [Koleksi Postman](../docs/BanaSight.postman_collection.json)

REST API untuk aplikasi Sistem Pendukung Keputusan Produksi Bananettes. Backend menyimpan akun, produk, penjualan harian, dan hasil prediksi di PostgreSQL, menyiapkan angka dashboard, lalu meminta prediksi, penjelasan, dan jawaban asisten ke layanan AI (AE). Dibangun dengan Node.js 22, Express 5, dan PostgreSQL 16 dengan SQL langsung tanpa ORM.

| Lingkungan | Alamat |
|---|---|
| Lokal | `http://localhost:3000/api/v1` |
| Staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` ([cek health](https://bananettes-spk-api-staging.vercel.app/api/v1/health)) |
| Layanan AI | `https://bananettes-ae-us.onrender.com` (dikelola tim AE) |

Versi API: **1.5.0** (status laku dari model klasifikasi AE).

## Daftar isi

1. [Cara kerja singkat](#cara-kerja-singkat)
2. [Mencoba backend di laptop](#mencoba-backend-di-laptop)
3. [Variabel lingkungan](#variabel-lingkungan)
4. [Struktur folder](#struktur-folder)
5. [Daftar endpoint](#daftar-endpoint)
6. [Format respons dan kode error](#format-respons-dan-kode-error)
7. [Autentikasi dan keamanan](#autentikasi-dan-keamanan)
8. [Aturan data penjualan](#aturan-data-penjualan)
9. [Format file penjualan](#format-file-penjualan)
10. [Kesiapan data dan prediksi](#kesiapan-data-dan-prediksi)
11. [Integrasi layanan AI](#integrasi-layanan-ai)
12. [Dashboard](#dashboard)
13. [Database](#database)
14. [Perintah npm](#perintah-npm)
15. [Pengujian](#pengujian)
16. [Akun](#akun)
17. [Pemisahan data per akun](#pemisahan-data-per-akun)
18. [Memeriksa dan membersihkan data](#memeriksa-dan-membersihkan-data)
19. [Staging dan deploy](#staging-dan-deploy)
20. [Cara menambah atau mengubah endpoint](#cara-menambah-atau-mengubah-endpoint)
21. [Masalah yang sering muncul](#masalah-yang-sering-muncul)
22. [Keterbatasan yang diketahui](#keterbatasan-yang-diketahui)

## Cara kerja singkat

```text
Frontend (React, Vercel)
   │  HTTPS + JWT
   ▼
Backend (Express 5, Vercel sin1) ── SQL ──▶ PostgreSQL 16 (Neon, Singapura)
   │  HTTPS + X-API-Key
   ▼
Layanan AI (FastAPI, Render): /v1/forecast, /v1/explanations, /v1/assistant/chat
```

Setiap request melewati urutan berikut di `src/api/app.js`:

1. Diberi `request_id` (`req_<uuid>`) yang dikirim balik di header `X-Request-Id` dan di `meta.request_id`.
2. CORS memeriksa origin terhadap `CORS_ORIGIN`.
3. Body JSON dibaca, maksimal 1 MB.
4. Batas permintaan: 300 request per 15 menit per IP. Login punya batas sendiri.
5. Rute yang tidak terdaftar langsung dijawab `ROUTE_NOT_FOUND` (404) sebelum pemeriksaan token.
6. Semua rute selain `/health`, `/health/ready`, dan `/auth/login` wajib token JWT yang valid.
7. Input divalidasi dengan Joi (`validation.js`), lalu diteruskan ke service (`sales.js`, `imports.js`, `predictions.js`, `dashboard.js`).
8. Semua error diubah menjadi satu format JSON dengan pesan dari katalog `data/error-codes.json`.

Pemilik memakai backend dalam satu alur harian: login, catat atau impor penjualan, cek kesiapan data, minta prediksi besok, lalu lihat dashboard dan riwayat.

## Mencoba backend di laptop

Langkah berikut memakai layanan AI tiruan, jadi tidak butuh kunci API dari tim AE.

**Yang perlu disiapkan**: Node.js 22.13 atau lebih baru beserta npm, PostgreSQL 15 atau lebih baru (lokal atau database gratis di Neon), dan Git.

### 1. Ambil kode dan pasang dependensi

```sh
git clone https://github.com/Asah-Capstone-Project/Full_Stack.git
cd Full_Stack/backend
npm ci
```

### 2. Buat database kosong

```sh
createdb bananettes_dev
```

Bila memakai Neon, buat database baru di dashboard Neon dan salin connection string-nya.

### 3. Isi konfigurasi

```sh
cp -n .env.example .env
```

Isi minimal variabel berikut di `.env` (daftar lengkap di [Variabel lingkungan](#variabel-lingkungan)):

| Variabel | Contoh | Keterangan |
|---|---|---|
| `DATABASE_URL` | `postgresql://user:pass@127.0.0.1:5432/bananettes_dev` | Database dari langkah 2 |
| `JWT_SECRET` | hasil `openssl rand -hex 32` | Minimal 32 karakter acak |
| `CORS_ORIGIN` | `http://localhost:5173` | Alamat frontend yang boleh memanggil API |
| `AE_BASE_URL` | `http://127.0.0.1:8000` | Biarkan bila memakai layanan AI tiruan |
| `SEED_OWNER_NAME` | `Pemilik Lokal` | Nama akun pertama |
| `SEED_OWNER_EMAIL` | `pemilik@contoh.test` | Email untuk login |
| `SEED_OWNER_PASSWORD` | buat sendiri | 8 sampai 72 byte |

`.env` diabaikan Git. Jangan commit berkas ini.

### 4. Buat tabel dan akun

```sh
npm run migrate up
npm run seed
```

`migrate up` menjalankan 9 migrasi. `seed` membuat akun pemilik (dan akun tim bila `SEED_TEAM_*` diisi) serta tiga produk: Banana Strudel, Banana Nugget, dan Banana Cake dengan ID tetap.

### 5. Jalankan layanan AI tiruan dan backend

Terminal pertama:

```sh
npm run mock:ai
```

Terminal kedua:

```sh
npm run dev
```

Buka `http://localhost:3000/api/v1/health`. Respons berisi `"status":"ok"` dan versi `1.5.0`.

### 6. Coba alur utama dengan curl

Jalankan dari folder `backend`. `read -rs` menyembunyikan kata sandi agar tidak tersimpan di riwayat terminal.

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

Layanan AI tiruan hanya menghitung rata-rata 7 hari ditambah 10 persen. Angkanya untuk mencoba alur, bukan hasil model. Respons prediksi juga memberi catatan data lama, karena contoh data berakhir 7 Desember 2026.

Dengan Postman: impor koleksi di folder `docs`, isi variabel `base_url`, `email`, dan `password`, lalu jalankan `POST /auth/login` terlebih dahulu. Token tersimpan otomatis di variabel `access_token`.

## Variabel lingkungan

Dibaca oleh `src/api/config.js`. Server menolak start bila `DATABASE_URL` kosong, `JWT_SECRET` kurang dari 32 karakter, zona waktu tidak dikenal, atau angka di luar batas.

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `NODE_ENV` | `development` | `production` menyalakan log satu baris per request |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Server lokal; tidak dipakai di Vercel |
| `DATABASE_URL` | wajib | Koneksi PostgreSQL. Di Vercel isi koneksi pooled Neon (`-pooler`, `sslmode=require`) |
| `JWT_SECRET` | wajib | Kunci tanda tangan token, minimal 32 karakter, berbeda tiap lingkungan |
| `JWT_EXPIRES_IN` | `1h` | Masa berlaku token |
| `BCRYPT_SALT_ROUNDS` | `10` | 10 sampai 15 |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin frontend, dipisah koma |
| `BUSINESS_TIMEZONE` | `Asia/Makassar` | Zona waktu tanggal usaha (WITA) |
| `TRUST_PROXY_HOPS` | `0` | Jumlah proxy di depan server, agar IP untuk batas login benar |
| `AE_BASE_URL` | `http://localhost:8000` | Root URL layanan AI, tanpa `/docs` atau `/v1` |
| `AE_API_KEY` | kosong | Kunci dari tim AE, dikirim sebagai `X-API-Key` |
| `AI_FORECAST_TIMEOUT_MS` | `30000` | Batas satu percobaan forecast |
| `AI_FORECAST_MAX_RETRIES` | `1` | 0 atau 1 kali ulang forecast |
| `AI_EXPLANATION_TIMEOUT_MS` | `20000` | Batas penjelasan Gemini |
| `AI_TOTAL_TIMEOUT_MS` | `90000` | Batas total satu permintaan prediksi atau chat |
| `PREDICTION_HISTORY_WINDOW_DAYS` | `56` | Panjang riwayat yang dikirim ke AE |
| `PREDICTION_MIN_HISTORY_DAYS` | `7` | Minimal tanggal tercatat per produk |
| `UPLOAD_MAX_BYTES` | `4194304` | Batas berkas impor (4 MiB, maksimal 5 MiB) |
| `UPLOAD_MAX_ROWS` | `10000` | Batas baris impor |
| `INSIGHTS_FILE` | `data/insights.json` | Berkas temuan DS untuk dashboard |
| `SEED_OWNER_*`, `SEED_TEAM_*` | kosong | Hanya untuk `npm run seed`, lihat [Akun](#akun) |
| `SEED_ASSESSOR_*`, `SEED_PUBLIC_*` | kosong | Hanya untuk `npm run akun:tambahan`, lihat [Akun](#akun) |
| `TENANT_DATABASES` | kosong | JSON `{"email":"url"}`: data akun tersebut disimpan di database sendiri, lihat [Pemisahan data per akun](#pemisahan-data-per-akun) |
| `TEST_DATABASE_URL`, `TEST_UPGRADE_DATABASE_URL` | kosong | Hanya untuk pengujian, lihat [Pengujian](#pengujian) |

Berkas lain yang dipakai alat bantu, semuanya diabaikan Git: `.env.staging` (deploy dan pemeriksaan staging) dan `.env.ae` (uji kontrak langsung ke AE, salin dari `ae-contract.env.example`).

## Struktur folder

```text
backend/
├── index.js                 # titik masuk Vercel Function
├── vercel.json              # framework express, region sin1
├── src/
│   ├── server.js            # titik masuk lokal; pemulihan prediksi tertahan tiap 30 detik
│   ├── app.js               # validasi konfigurasi lalu membuat aplikasi
│   ├── database/pool.js     # pool PostgreSQL dan batas waktu query
│   └── api/
│       ├── app.js           # middleware, daftar rute, autentikasi, penanganan error (mulai dari sini)
│       ├── config.js        # pembacaan variabel lingkungan
│       ├── core.js          # ApiError, ok(), transaksi, helper tanggal dan desimal
│       ├── validation.js    # skema Joi, validasi penjualan, filter, validasi jawaban forecast
│       ├── sales.js         # CRUD penjualan
│       ├── imports.js       # baca CSV/XLSX, template, simpan impor
│       ├── ds-sales.js      # pemetaan format DS: varian ke 3 keluarga produk, nol asumsi
│       ├── xlsx.js          # pembaca dan pembuat XLSX tanpa library tambahan
│       ├── prediction-readiness.js  # snapshot riwayat dan penilaian kesiapan
│       ├── predictions.js   # membuat, membaca, dan memulihkan prediksi
│       ├── ai.js            # klien HTTP ke AE, batas waktu, retry, pemanasan, penjelasan cadangan
│       ├── ai-config.js     # pembacaan batas waktu AI
│       ├── ai-contract.js   # payload penjelasan dan validasi jawaban AE
│       ├── assistant-context.js     # data ringkas untuk asisten AI
│       └── dashboard.js     # query ringkasan, grafik, evaluasi, temuan DS
├── migrations/              # 9 migrasi node-pg-migrate
├── sql/                     # SQL skema per versi (rujukan, dijalankan lewat migrasi)
├── data/
│   ├── error-codes.json     # katalog kode error dan pesan
│   ├── insights.json        # temuan DS untuk dashboard
│   └── contoh_penjualan_7_hari.csv
├── scripts/                 # seed, seed data contoh, pemeriksaan data
├── tools/                   # AI tiruan, backup, deploy, smoke test, uji kontrak AE
├── tests/                   # unit dan integrasi (node:test)
└── e2e/                     # tes HTTP end-to-end
```

## Daftar endpoint

Semua di bawah `/api/v1`. Detail request dan respons ada di [Kontrak API bagian 3](../docs/Kontrak_API.md#3-detail-endpoint).

| Metode | Rute | Token | Fungsi |
|---|---|---|---|
| GET | `/health` | tidak | Status aplikasi dan versi |
| GET | `/health/ready` | tidak | Memeriksa koneksi database (`DB_UNAVAILABLE` bila gagal) |
| POST | `/auth/login` | tidak | Login, mengembalikan `access_token` |
| GET | `/auth/me` | ya | Profil pengguna |
| GET | `/products` | ya | Produk aktif; `include_inactive=true` untuk semua |
| GET | `/products/{id}` | ya | Satu produk |
| GET | `/sales` | ya | Daftar penjualan; filter `product_id`, `date_from`, `date_to`, `page`, `limit` |
| POST | `/sales` | ya | Tambah satu catatan penjualan |
| GET | `/sales/template` | ya | Template `format=csv` (bawaan) atau `format=xlsx` |
| POST | `/sales/imports` | ya | Impor CSV/XLSX lewat field `file` (multipart) |
| GET | `/sales/{id}` | ya | Satu catatan penjualan |
| PATCH | `/sales/{id}` | ya | Ubah sebagian field |
| DELETE | `/sales/{id}` | ya | Hapus, menjawab 204 |
| GET | `/predictions/readiness` | ya | Kesiapan data tanpa memanggil AE |
| POST | `/predictions` | ya | Prediksi untuk besok; header `Idempotency-Key` opsional |
| GET | `/predictions` | ya | Riwayat; filter `status`, `date_from`, `date_to` (tanggal target), `page`, `limit` |
| GET | `/predictions/{id}` | ya | Detail satu prediksi |
| GET | `/dashboard/summary` | ya | Pendapatan, terjual, produksi, sisa |
| GET | `/dashboard/sales-trend` | ya | Tren harian per produk |
| GET | `/dashboard/waste` | ya | Sisa produksi harian |
| GET | `/dashboard/top-products` | ya | Peringkat produk |
| GET | `/dashboard/prediction-evaluation` | ya | Prediksi vs aktual, MAE, MAPE |
| GET | `/dashboard/insights` | ya | Temuan DS sesuai filter |
| GET | `/dashboard/last-update` | ya | Tanggal data pertama dan terakhir, waktu input terakhir |
| POST | `/assistant/chat` | ya | Tanya jawab lewat AE |

Total 25 endpoint. Pagination memakai `page` (mulai 1) dan `limit` (1 sampai 100, bawaan 20). Endpoint dashboard memakai `date_from`, `date_to`, dan `product_id`; tanpa tanggal, rentangnya 30 hari yang berakhir hari ini (WITA). Rentang maksimal 366 hari.

## Format respons dan kode error

Sukses:

```json
{ "success": true, "data": { }, "meta": { "request_id": "req_..." } }
```

Gagal:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Data belum lengkap atau formatnya salah.",
    "details": [{ "field": "quantity_sold", "code": "NEGATIVE_VALUE", "message": "..." }]
  },
  "meta": { "request_id": "req_..." }
}
```

Konvensi data: nama field `snake_case`, tanggal `YYYY-MM-DD` dalam WITA, waktu ISO 8601 `+08:00`, uang dan desimal dikirim sebagai **string** agar tidak kehilangan presisi, nilai kosong `null`. Daftar berhalaman membawa `meta.page`, `meta.limit`, dan `meta.total`.

Pesan error tidak ditulis di kode, tetapi diambil dari `data/error-codes.json` (salinannya untuk tim lain: [docs/data/kode_error.json](../docs/data/kode_error.json)). Katalog berisi 22 kode utama dan 17 kode detail:

| Kelompok | Kode utama (HTTP) |
|---|---|
| Input | `VALIDATION_FAILED` (400), `DUPLICATE_SALE` (409), `NOT_FOUND` (404), `ROUTE_NOT_FOUND` (404) |
| Impor | `IMPORT_VALIDATION_FAILED` (400), `IMPORT_EMPTY_FILE` (400), `IMPORT_TOO_MANY_ROWS` (400), `FILE_TOO_LARGE` (413), `UNSUPPORTED_FILE_TYPE` (415) |
| Akun | `INVALID_CREDENTIALS` (401), `UNAUTHORIZED` (401), `ACCOUNT_INACTIVE` (403), `RATE_LIMITED` (429) |
| Prediksi | `NO_ACTIVE_PRODUCTS` (400), `INSUFFICIENT_HISTORY` (400), `INCOMPLETE_HISTORY` (400), `PREDICTION_IN_PROGRESS` (409) |
| Layanan AI | `AI_BAD_RESPONSE` (502), `AI_UNAVAILABLE` (503), `AI_TIMEOUT` (504) |
| Server | `INTERNAL_ERROR` (500), `DB_UNAVAILABLE` (503) |

Kode detail di `details[].code`: `REQUIRED`, `INVALID_FORMAT`, `INVALID_DATE`, `NOT_INTEGER`, `INVALID_DECIMAL`, `NEGATIVE_VALUE`, `OUT_OF_RANGE`, `SOLD_EXCEEDS_PRODUCED`, `FUTURE_DATE_NOT_ALLOWED`, `UNKNOWN_PRODUCT`, `INACTIVE_PRODUCT`, `READ_ONLY_FIELD`, `UNKNOWN_FIELD`, `DUPLICATE_IN_FILE`, `DUPLICATE_SALE`, `MISSING_COLUMN`, `UNEXPECTED_COLUMN`. Error impor menyertakan `row` dan `column`; error duplikat menyertakan `existing_id`.

Kode yang disimpan di riwayat prediksi (bukan respons HTTP langsung): `PROCESSING_TIMEOUT` untuk run yang tertahan, serta `EXPLANATION_TIMEOUT`, `EXPLANATION_QUOTA_EXCEEDED`, `EXPLANATION_BAD_RESPONSE`, dan `EXPLANATION_UNAVAILABLE` untuk penjelasan yang diganti cadangan.

Error yang tidak dikenal dicatat ke log hanya dengan `request_id` dan nama error, lalu dijawab `INTERNAL_ERROR` tanpa detail teknis.

## Autentikasi dan keamanan

- **Login**: email dicocokkan tanpa membedakan huruf besar dan spasi tepi; kata sandi 8 sampai 72 byte dibandingkan dengan hash bcrypt.
- **Token**: JWT HS256, berisi `sub` (ID pengguna) dan `token_version`, berlaku 1 jam. Tidak ada refresh token.
- **Pencabutan token**: setiap request memeriksa `token_version` di database. Menjalankan `npm run seed` ulang untuk suatu akun menaikkan nilainya, sehingga semua token lama akun itu langsung tidak berlaku.
- **Akun nonaktif**: dijawab `ACCOUNT_INACTIVE` walau tokennya masih berlaku.
- **Batas permintaan**: login 5 kali gagal per 15 menit per IP (login berhasil tidak dihitung); endpoint lain 300 request per 15 menit per IP. Respons `RATE_LIMITED` membawa header `Retry-After`.
- **CORS**: hanya origin di `CORS_ORIGIN`. Header `X-Request-Id`, `Content-Disposition`, dan `Retry-After` dibuka untuk frontend.
- **Input**: Joi menolak field yang tidak dikenal (`UNKNOWN_FIELD`) dan field hasil hitungan sistem seperti `waste_quantity` atau `id` (`READ_ONLY_FIELD`).
- **Rahasia**: kunci AE, `JWT_SECRET`, dan koneksi database hanya ada di environment server. Log tidak memuat body, query, token, atau kunci.
- **Database**: setiap query dibatasi 10 detik (`statement_timeout`), koneksi baru 5 detik.

## Aturan data penjualan

- Satu catatan = satu produk pada satu tanggal (WITA). Pasangan produk dan tanggal unik; duplikat dijawab `DUPLICATE_SALE` (409) dengan `existing_id`.
- `sale_date` tidak boleh setelah hari ini.
- `quantity_sold` dan `quantity_produced` bilangan bulat ≥ 0. `total_amount` desimal ≥ 0, maksimal 2 angka di belakang koma.
- `quantity_produced` boleh `null` (tidak diketahui). `0` berarti benar-benar tidak produksi. Bila diisi, terjual tidak boleh melebihi produksi (`SOLD_EXCEEDS_PRODUCED`).
- `waste_quantity` dihitung database (produksi dikurangi terjual) dan `null` bila produksi tidak diketahui.
- PATCH hanya mengubah field yang dikirim. Field produksi yang tidak dikirim tetap; `null` mengosongkannya. Mengubah baris nol asumsi menjadikannya catatan biasa (`is_inferred_zero=false`).
- Kolom `data_origin` membedakan data `actual` dan `synthetic`. API, prediksi, dan dashboard hanya membaca `actual`. Data `synthetic` hanya dibuat `npm run seed:sample` di database berakhiran `_test` atau `_demo`.

## Format file penjualan

Unduh template dari `GET /sales/template?format=xlsx` atau `format=csv`. Untuk Excel, pakai XLSX: kolom sudah terpisah, tanggal dan angka berformat, kategori dan nama produk punya pilihan, dan sheet Petunjuk berisi contoh. CSV memakai pemisah koma (pemisah titik koma juga dikenali saat impor), sehingga di Excel berbahasa Indonesia isinya bisa tampil dalam satu kolom.

Header template mengikuti dataset tim DS:

```text
tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga
```

- Tanggal `YYYY-MM-DD` dan tidak boleh melewati hari ini.
- `nama_produk` boleh nama varian, misalnya `Banana Strudel Choco Cheese`. Backend menjumlahkan semua varian yang diawali Banana Strudel, Banana Nugget, dan Banana Cake per tanggal.
- `kategori_order` diisi `Reguler` atau `Promo/Hampers`. Baris Promo/Hampers, Banana Cake Pcs, dan produk di luar tiga keluarga itu tidak disimpan, tetapi tercantum di `excluded_products` pada respons.
- Total harga tanpa titik ribuan, misalnya `660000`.
- **Nol asumsi**: untuk setiap tanggal yang ada di file, produk yang tidak muncul disimpan sebagai 0 terjual dengan `is_inferred_zero=true`. Aturan ini mengikuti cara tim AE menyusun data latih. Setelah itu, produk pada tanggal tersebut hanya bisa diubah lewat Ubah data, bukan ditambah lagi.
- Template tidak memuat jumlah produksi. Isi produksi lewat formulir atau Ubah data agar sisa produksi bisa dihitung.
- Berkas maksimal 4 MiB dan 10.000 baris, CSV harus UTF-8. Impor bersifat semua atau tidak sama sekali: satu baris salah atau satu pasangan produk dan tanggal yang sudah ada membatalkan seluruh berkas, dan respons menyebut baris serta kolomnya.

Format lama dengan kolom produksi (`tanggal_transaksi, nama_produk, jumlah_terjual, total_harga, jumlah_produksi`) tetap diterima. Format DS dikenali dari kolom `kategori_order`. Periksa berkas DS tanpa menyentuh database dengan `npm run check:ds -- path/ke/file.csv`.

Respons impor sukses (201) memuat antara lain `format`, `file_name`, `total_rows`, `inserted_rows`, `date_from`, `date_to`, `inferred_zero_rows`, `excluded_products`, dan `note`.

## Kesiapan data dan prediksi

### Kesiapan (`GET /predictions/readiness`)

Backend mengambil snapshot riwayat dalam transaksi read-only:

- Tanggal target selalu **besok** menurut WITA.
- Jendela riwayat 56 hari yang berakhir di tanggal penjualan terakhir (bukan hari ini), sehingga data DS Juni sampai Oktober tetap bisa dipakai.
- Hanya produk aktif dan data `actual`.

Aturan penilaian, diperiksa berurutan:

| Kondisi | Hasil |
|---|---|
| Tidak ada produk aktif | `NO_ACTIVE_PRODUCTS` |
| Ada produk dengan kurang dari 7 tanggal tercatat di jendela | `INSUFFICIENT_HISTORY` |
| Ada tanggal yang hanya berisi sebagian produk | `INCOMPLETE_HISTORY` (maksimal 50 pasangan contoh di `missing_entries`, jumlahnya di `missing_entries_count`) |
| Semua terpenuhi | `data_ready: true` |

Selain itu `data_fresh` bernilai `true` bila data terakhir setiap produk paling lama kemarin, dan `operational_ready` = siap dan segar. Data lama tetap boleh diprediksi, tetapi respons dan penjelasan diberi catatan bahwa rekomendasi memakai data lama. Per produk juga dilaporkan `recorded_days`, `observed_days`, `inferred_zero_days`, `production_recorded_days`, dan `data_age_days`.

### Membuat prediksi (`POST /predictions`)

1. Run yang tertahan `processing` lebih dari 120 detik ditandai `failed` dengan `PROCESSING_TIMEOUT`.
2. **Idempotency**: bila `Idempotency-Key` (UUID) sudah pernah dipakai pengguna yang sama, backend mengembalikan run lama (200), atau `PREDICTION_IN_PROGRESS` bila masih berjalan. Kunci milik pengguna lain dijawab `NOT_FOUND`. Tanpa header, backend membuat kunci sendiri.
3. Kesiapan dinilai ulang dengan aturan di atas; bila belum siap, request ditolak tanpa memanggil AE.
4. Run baru disimpan berstatus `processing` beserta seluruh input (`input_snapshot`). Indeks unik parsial menjamin hanya ada satu run `processing` per tanggal target; request kedua mendapat `PREDICTION_IN_PROGRESS` (409) dengan `prediction_run_id`.
5. Backend memanggil `/v1/forecast` lalu memvalidasi jawabannya dengan ketat (lihat bagian berikut).
6. Backend memanggil `/v1/explanations`. Bila gagal, penjelasan diganti teks cadangan dari angka prediksi (`explanation.source: "fallback"`) dan kode errornya disimpan; prediksi tetap berhasil.
7. Item per produk dan status `succeeded` disimpan dalam satu transaksi, lalu dijawab 201.
8. Bila forecast gagal, run disimpan `failed` dengan kode errornya, dan respons error membawa `meta.prediction_run_id`.

Siklus status: `processing` → `succeeded` atau `failed`. Server lokal menjalankan pemulihan run tertahan saat start dan setiap 30 detik; di Vercel pemulihan dijalankan saat membuat, membaca daftar, membaca detail prediksi, dan membuka `last-update`.

Isi satu item prediksi: `product_id`, `product_name`, `unit_label`, `predicted_demand`, `recommended_quantity`, `predicted_lower`, `predicted_upper`, `peluang_laku` (0 sampai 1), dan `status_laku` (`laku` atau `preorder`). Dua field terakhir `null` untuk run sebelum v1.5.0.

## Integrasi layanan AI

Rincian payload ada di [Kontrak API bagian 5](../docs/Kontrak_API.md#5-kontrak-back-end-ke-layanan-ai-ae).

| Panggilan AE | Dipakai oleh | Batas waktu | Ulang |
|---|---|---|---|
| `POST /v1/forecast` | `POST /predictions` | 30 detik per percobaan | 1 kali, hanya untuk 5xx, 429, timeout, atau gagal koneksi |
| `POST /v1/explanations` | `POST /predictions` | 20 detik | tidak; gagal = penjelasan cadangan |
| `POST /v1/assistant/chat` | `POST /assistant/chat` | sisa anggaran total | tidak |
| `GET /health` | pemanasan | 70 detik, tanpa ditunggu | tidak |

Total satu permintaan prediksi atau chat dibatasi 90 detik. Pemetaan kegagalan AE:

| Kejadian | Kode |
|---|---|
| AE menjawab 400 atau 422 | `AI_BAD_RESPONSE` (502) |
| AE menjawab 5xx atau 429, atau tidak terjangkau | `AI_UNAVAILABLE` (503) |
| Melewati batas waktu | `AI_TIMEOUT` (504) |
| Jawaban tidak sesuai kontrak, lebih dari 256 KB, atau bukan JSON | `AI_BAD_RESPONSE` (502) |
| Penjelasan gagal | Prediksi tetap sukses dengan penjelasan cadangan; kode `EXPLANATION_*` disimpan |

Jawaban forecast ditolak bila `contract_version` bukan `"1"`, `target_date` berbeda, jumlah item tidak sama dengan jumlah produk aktif, ada produk ganda atau asing, angka negatif atau lebih dari 3 desimal, atau `model_version` kosong. Backend tidak pernah membuat angka prediksi sendiri bila AE gagal.

Keamanan panggilan: kunci dikirim lewat header `X-API-Key`, `X-Request-Id` diteruskan agar log kedua sisi bisa dicocokkan, dan redirect dari AE tidak diikuti.

**Pemanasan**: layanan AE di Render tidur setelah 15 menit tanpa request. Saat `GET /predictions/readiness` atau `GET /dashboard/last-update` dibuka, backend memanggil `/health` AE di latar belakang paling sering sekali per 10 menit, sehingga AE sudah bangun saat pemilik menekan tombol prediksi. Pemanasan hanya aktif bila `AE_BASE_URL` memakai HTTPS.

**Asisten AI**: backend menerima `{ message, intent? }` (pesan 1 sampai 1.000 karakter, intent `prediction`, `sales`, `system_guide`, atau `other`), lalu menyusun `context` dari database: prediksi sukses terakhir dan ringkasan penjualan. Untuk `system_guide` konteks dikosongkan karena jawabannya berasal dari dokumen. Konteks dibatasi sekitar 3.500 karakter agar tidak terpotong di sisi AE. Jawaban AE divalidasi sebelum dikirim ke frontend. Percakapan tidak disimpan.

## Dashboard

| Endpoint | Isi | Catatan perhitungan |
|---|---|---|
| `summary` | Total pendapatan, terjual, produksi, sisa, jumlah catatan | `total_produced` dan `total_waste` hanya dari catatan yang produksinya diisi; `production_recorded_entries` dan `inferred_zero_entries` ikut dilaporkan |
| `sales-trend` | Terjual dan produksi per tanggal per produk | Tanggal tanpa catatan bernilai `null`, bukan 0 |
| `waste` | Produksi dan sisa per tanggal | Kosong bila produksi tidak pernah diisi |
| `top-products` | Peringkat produk menurut jumlah terjual | |
| `prediction-evaluation` | Prediksi vs aktual per tanggal target, MAE, MAPE | Dari view `v_prediction_evaluation`: hanya prediksi sukses terbaru per produk dan tanggal yang selesai sebelum tanggal target, dipasangkan dengan penjualan aktual yang bukan nol asumsi. MAPE tidak dihitung bila aktual 0 |
| `insights` | Temuan DS yang periodenya beririsan dengan filter | Dibaca dari `data/insights.json` |
| `last-update` | Tanggal data pertama dan terakhir, waktu input terakhir, jumlah catatan | Dipakai footer frontend |

Memperbarui temuan DS: ubah `data/insights.json` (contoh format di [docs/data/contoh_insights.json](../docs/data/contoh_insights.json)), atau arahkan `INSIGHTS_FILE` ke berkas lain, lalu deploy ulang.

## Database

Lima tabel bisnis dan satu view, dibuat oleh 9 migrasi. ERD dan PDM lengkap ada di [diagram](../docs/diagram/) dan [Dokumentasi Backend](../docs/Dokumentasi_Backend_Bananettes.pdf).

| Tabel | Isi | Aturan penting |
|---|---|---|
| `users` | Akun yang boleh masuk | Email unik tanpa membedakan huruf; `token_version` untuk mencabut token; `is_active` |
| `products` | Tiga produk dengan ID tetap | Nama unik; `unit_label` bawaan `pcs`; `is_active` |
| `daily_sales` | Penjualan satu produk per tanggal | Unik per produk dan tanggal; `quantity_produced` boleh `null`; `waste_quantity` kolom hitungan; `is_inferred_zero`; `data_origin` |
| `prediction_runs` | Satu permintaan prediksi | `request_key` unik (idempotency); satu `processing` per tanggal target; `input_snapshot` JSONB; penjelasan dan sumbernya; `error_code` |
| `prediction_items` | Hasil per produk | `predicted_demand`, `recommended_quantity`, rentang, `peluang_laku` dan `status_laku` (keduanya terisi atau keduanya kosong) |
| `v_prediction_evaluation` (view) | Prediksi vs aktual | Dipakai endpoint evaluasi dashboard |

ID produk baku:

| Produk | ID |
|---|---|
| Banana Strudel | `11111111-1111-4111-8111-111111111111` |
| Banana Nugget | `22222222-2222-4222-8222-222222222222` |
| Banana Cake | `33333333-3333-4333-8333-333333333333` |

Riwayat migrasi:

| Berkas | Perubahan |
|---|---|
| `1763200000000` sampai `…004` | Tabel awal: users, products, sales, predictions, insights |
| `1763800000005_contract-v12` | Penyesuaian Kontrak v1.2, ID produk baku |
| `1764374400006_optional-production` | Produksi boleh kosong (v1.3) |
| `1764633600007_simplify-backend` | Penyederhanaan v1.4: tabel log impor diarsipkan ke skema `backend_archive`, kolom `is_inferred_zero`, view evaluasi baru |
| `1765843200008_status-laku` | Kolom `peluang_laku` dan `status_laku` (v1.5) |

Folder `sql/` berisi SQL yang sama per versi sebagai rujukan. Perubahan struktur selalu lewat migrasi baru, jangan mengubah migrasi lama.

## Perintah npm

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server lokal dengan reload otomatis |
| `npm start` | Server tanpa reload |
| `npm run migrate up` | Menjalankan migrasi yang belum dijalankan |
| `npm run migrate create nama-perubahan` | Membuat berkas migrasi baru |
| `npm run seed` | Membuat atau memperbarui akun dan tiga produk |
| `npm run seed:sample` | Data contoh 56 hari (`synthetic`), hanya untuk database `*_test` atau `*_demo` |
| `npm run mock:ai` | Layanan AI tiruan di `127.0.0.1:8000` |
| `npm run data:uji` | Memeriksa kondisi data tanpa mengubah apa pun |
| `npm run akun:tambahan -- --jenis=asesor\|publik --konfirmasi=<db>` | Membuat akun asesor atau demo publik dalam keadaan nonaktif; `--aktifkan` setelah databasenya terpisah |
| `npm run siapkan:tenant -- --akun=<email> --konfirmasi=<db> [--data=dummy]` | Mengisi database akun terpisah dengan salinan DS saja, atau data fiktif untuk akun publik |
| `npm run check:ds -- <file>` | Memeriksa berkas DS tanpa database |
| `npm run lint` | ESLint |
| `npm test` | Unit dan integrasi |
| `npm run test:e2e` | Tes HTTP end-to-end dengan database sementara |
| `npm run test:ae:contract` | Kontrak AE dengan data tiruan; `-- --check` memeriksa konfigurasi, `-- --live` memanggil AE asli |
| `npm run test:deployed` | Smoke test read-only ke backend yang sudah dideploy |
| `npm run test:staging:write` | Uji tulis di staging dengan data sementara yang dibersihkan lagi; `-- --check` atau `-- --cleanup <run-id>` |
| `npm run deploy:staging` | Deploy ke Vercel staging; `-- --check --require-ae` hanya memeriksa konfigurasi |

## Pengujian

### Menyiapkan database tes

Tes memakai database terpisah dari data operasional. Contoh dengan PostgreSQL lokal:

```sh
createdb bananettes_test
createdb bananettes_upgrade_test
```

Lalu atur variabel sebelum menjalankan tes (sama dengan CI):

```sh
export TEST_DATABASE_URL=postgres://user:pass@localhost:5432/bananettes_test
export TEST_UPGRADE_DATABASE_URL=postgres://user:pass@localhost:5432/bananettes_upgrade_test
export E2E_ADMIN_DATABASE_URL=postgres://user:pass@localhost:5432/postgres
```

| Variabel | Syarat |
|---|---|
| `TEST_DATABASE_URL` | Nama database berakhiran `_test`; dipakai suite integrasi |
| `TEST_UPGRADE_DATABASE_URL` | Database kosong berakhiran `_upgrade_test`; dipakai uji upgrade skema |
| `E2E_ADMIN_DATABASE_URL` | Pengguna dengan izin `CREATEDB`; tes end-to-end membuat dan menghapus database sementara |

Tanpa dua variabel pertama, tiga suite integrasi dilewati. Jangan pernah mengarahkan variabel ini ke database staging atau produksi.

```sh
npm run lint
npm test
npm run test:e2e
npm run test:ae:contract
```

### Cakupan

| Suite | Lokasi | Isi |
|---|---|---|
| Unit dan integrasi | `tests/` | Validasi, impor CSV/XLSX, pemetaan DS, kesiapan, kontrak AE, konteks asisten, database, upgrade skema, alat data uji |
| End-to-end | `e2e/` | Proses backend asli lewat HTTP dengan PostgreSQL dan AI tiruan: login sampai dashboard, impor, kesiapan, respons AI rusak, redirect AE |
| Kontrak AE | `tools/test-ae-contract.js` | 2 forecast, 2 penjelasan, 5 asisten |
| Smoke test | `tools/smoke-deployed.js` | Health, database, penolakan token, 404, CORS, login, profil, produk, penjualan, kesiapan, validasi filter; tidak menulis data dan tidak memanggil AE |

GitHub Actions ([Backend CI](../.github/workflows/backend-ci.yml)) menjalankan lint, migrasi, unit test, dan tes end-to-end dengan PostgreSQL 16 pada setiap pull request ke `main` dan push ke `main` yang mengubah folder `backend`.

### Hasil pengujian terakhir

Hasil pada backend v1.5.0:

| Pengujian | Perintah | Hasil |
|---|---|---|
| Lint | `npm run lint` | Lulus |
| Unit dan integrasi | `npm test` | 135/135 |
| End-to-end | `npm run test:e2e` | 40/40 |
| Kontrak AE, layanan tiruan | `npm run test:ae:contract` | 9/9 |
| Kontrak AE, layanan AE asli | `npm run test:ae:contract -- --live` | 9/9 (17 Desember 2026) |
| Smoke test staging | `npm run test:deployed` | 22/22 |

Lint, unit, end-to-end, dan kontrak tiruan diperiksa ulang pada 20 Desember 2026 dengan PostgreSQL 16 lokal setelah pemisahan data per akun (PR #50); unit dan integrasi bertambah 6 tes menjadi 135/135, hasil lain sama. Uji kontrak langsung mencakup dua skenario forecast (`lightgbm-v1`), dua skenario penjelasan Gemini, dan lima skenario AI Assistant. Forecast pertama sempat melewati batas waktu karena layanan AE di Render baru aktif dari mode tidur, lalu lulus pada percobaan ulang. Mode `--live` membutuhkan `backend/.env.ae` yang berisi alamat dan kunci AE; jangan masukkan berkas itu ke Git.

Unit test dan tes end-to-end memakai layanan AI tiruan. Smoke test staging tidak memanggil layanan AI, sehingga layanan AI diuji terpisah lewat uji kontrak langsung. Rincian setiap suite ada di [Dokumentasi Backend bab 11](../docs/Dokumentasi_Backend_Bananettes.pdf).

## Akun

Aplikasi tidak punya peran admin dan tidak punya registrasi publik. Tabel `users` berisi paling banyak empat akun dengan hak akses sama:

| Akun | Variabel | Dipakai untuk |
|---|---|---|
| Pemilik | `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD` | Pemakaian sehari-hari dan impor data DS |
| Tim penguji | `SEED_TEAM_NAME`, `SEED_TEAM_EMAIL`, `SEED_TEAM_PASSWORD`, `SEED_TEAM_ACTIVE` | Demo dan pengujian; datanya bisa dibersihkan terpisah |
| Penguji asesor | `SEED_ASSESSOR_NAME`, `SEED_ASSESSOR_EMAIL`, `SEED_ASSESSOR_PASSWORD` | Penilaian capstone; salinan data DS; kredensial pribadi |
| Demo publik | `SEED_PUBLIC_NAME`, `SEED_PUBLIC_EMAIL`, `SEED_PUBLIC_PASSWORD` | Dicoba siapa saja; data fiktif; kredensial dicantumkan di README utama |

Isi ketiga variabel `SEED_TEAM_*` atau kosongkan semuanya. Menjalankan `npm run seed` ulang mengganti kata sandi dan membatalkan token lama. Ubah `SEED_TEAM_ACTIVE=false` lalu jalankan seed untuk menonaktifkan akun tim. Kredensial staging dibagikan lewat kanal internal tim, tidak pernah di repository.

`npm run seed` hanya mengurus akun pemilik dan tim. Akun asesor dan demo publik dibuat dengan `npm run akun:tambahan`, yang hanya menambah satu baris baru dalam keadaan nonaktif dan tidak pernah mengubah akun lain. Akun tersebut baru bisa diaktifkan (`-- --aktifkan`) bila emailnya sudah terdaftar di `TENANT_DATABASES`.

## Pemisahan data per akun

Login semua akun tetap memakai tabel `users` di database utama. Setelah login, akun yang emailnya ada di `TENANT_DATABASES` membaca dan menulis penjualan, prediksi, dashboard, dan konteks asisten ke database miliknya sendiri. Akun lain, yaitu pemilik, tetap memakai database utama. Frontend dan alamat API tidak berubah.

Pengaman yang berlaku:

- Setiap database di `TENANT_DATABASES` wajib berbeda dari `DATABASE_URL` dan berbeda satu sama lain. Bila tidak, backend menolak start.
- `siapkan:tenant` selalu menolak database utama. Mode bawaan menyisakan data DS saja dan membatalkan seluruh perubahan bila sisanya tidak sama dengan 390 baris dengan 181 nol asumsi. Mode `--data=dummy` mengganti semua penjualan dengan data fiktif 60 hari sampai kemarin.
- Database akun dibuat sebagai branch Neon dari staging, sehingga skema, produk, dan akun ikut tersalin. Penjualan dan prediksi merujuk `users(id)`, jadi branch harus dibuat **setelah** akun asesor dan publik ada.

| Akun | Database | Isi |
|---|---|---|
| Pemilik | Utama | Data operasional asli |
| Tim penguji | Branch sendiri | Salinan data DS |
| Penguji asesor | Branch sendiri | Salinan data DS |
| Demo publik | Branch sendiri | Data fiktif (`--data=dummy`) |

Urutan penyiapan untuk staging, dari folder `backend`:

```sh
node tools/backup-staging.js
# 1. Isi SEED_ASSESSOR_* dan SEED_PUBLIC_* di .env.staging, lalu buat kedua akun (nonaktif)
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run akun:tambahan -- --jenis=asesor --konfirmasi=<nama database>
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run akun:tambahan -- --jenis=publik --konfirmasi=<nama database>
# 2. Di Neon console, buat tiga branch dari branch utama staging: tim, asesor, publik
# 3. Isi TENANT_DATABASES (koneksi langsung) dan TENANT_DATABASES_POOLED (koneksi -pooler) di .env.staging
# 4. Isi tiap branch: salinan DS untuk tim dan asesor, data fiktif untuk publik
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run siapkan:tenant -- --akun=<email tim> --konfirmasi=<nama database>
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run siapkan:tenant -- --akun=<email asesor> --konfirmasi=<nama database>
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run siapkan:tenant -- --akun=<email publik> --konfirmasi=<nama database> --data=dummy
# 5. Deploy, periksa dengan akun tim, lalu aktifkan akun asesor dan publik
npm run deploy:staging
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run akun:tambahan -- --jenis=asesor --konfirmasi=<nama database> --aktifkan
env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run akun:tambahan -- --jenis=publik --konfirmasi=<nama database> --aktifkan
```

Sebelum mengaktifkan akun asesor dan publik, login dengan akun tim dan pastikan Data Penjualan hanya berisi 390 baris data DS. Itu tanda pemisahan sudah aktif di backend yang terdeploy. Pastikan juga data pemilik tidak berubah. Smoke test deploy hanya memakai akun pemilik. Untuk mereset akun publik, jalankan lagi perintah `--data=dummy`.

Migrasi baru harus dijalankan juga ke setiap database akun dengan koneksi langsungnya. Temuan DS (`data/insights.json`) dan layanan AI tetap dipakai bersama. Data uji lama milik akun tim yang sudah ada di database utama tidak ikut pindah; bersihkan dengan `--hapus-data-tim` di bawah bila perlu.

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

Backend staging berjalan sebagai Vercel Function (titik masuk `index.js`, region Singapura `sin1`). Database staging memakai Neon PostgreSQL 16. Layanan AI tim berjalan di Render (Oregon).

Deploy backend **manual** dari laptop pengelola backend, karena proyek Vercel backend belum tersambung ke repository organisasi. Konfigurasi disimpan di `.env.staging` (diabaikan Git): `DATABASE_URL` berisi koneksi langsung untuk migrasi, dan `DATABASE_URL_POOLED` berisi koneksi pooled untuk Vercel.

Urutan deploy dari folder `backend`:

```sh
node tools/backup-staging.js &&
env -u DATABASE_URL npm run migrate -- up --envPath .env.staging &&
npm run deploy:staging
```

Rangkaian berhenti bila salah satu langkah gagal:

1. `backup-staging.js` membuat arsip `pg_dump` di `.staging-backups/`. Versi `pg_dump` harus sama atau lebih baru dari server; `PG_DUMP_BIN` bisa menunjuk ke versi lain.
2. Migrasi dijalankan dengan koneksi langsung.
3. `deploy:staging` memeriksa bahwa `.env.staging` diabaikan Git, variabel wajib terisi, dan koneksi pooled memakai database yang sama dengan SSL, memasang variabel runtime ke proyek Vercel lewat stdin, men-deploy dengan Vercel CLI, lalu langsung menjalankan smoke test ke URL hasil deploy. `-- --check --require-ae` hanya memeriksa konfigurasi tanpa koneksi jaringan.

Smoke test juga bisa dijalankan terpisah kapan saja dengan akun tim penguji:

```sh
printf "Email: "; read -r SMOKE_EMAIL; printf "Kata sandi: "; read -rs SMOKE_PASSWORD; echo
SMOKE_BASE_URL=https://bananettes-spk-api-staging.vercel.app/api/v1 \
SMOKE_EMAIL=$SMOKE_EMAIL SMOKE_PASSWORD=$SMOKE_PASSWORD npm run test:deployed
```

Di produksi, log Vercel menulis satu baris per request: `API <method> <path> <status> <ms> <request_id>`. Cocokkan `request_id` dengan header `X-Request-Id` di browser untuk melacak request yang lambat atau gagal.

## Cara menambah atau mengubah endpoint

1. Sepakati perubahan dengan tim yang terdampak (FE, AE, atau DS) dan perbarui [Kontrak API](../docs/Kontrak_API.md) lebih dulu.
2. Tambahkan pasangan metode dan rute ke array `ROUTES` di `src/api/app.js`. Rute yang tidak ada di array ini selalu dijawab `ROUTE_NOT_FOUND`.
3. Tambahkan skema Joi di `validation.js`. Gunakan `validate()` agar error otomatis berformat `VALIDATION_FAILED` dengan kode detail.
4. Tulis logika di service yang sesuai, kembalikan data lewat `ok(res, data, meta, status)`, dan lempar `new ApiError('KODE', status, details)` untuk kegagalan.
5. Kode error baru wajib ditambahkan ke `data/error-codes.json` dan `docs/data/kode_error.json`, karena pesan diambil dari katalog.
6. Perubahan tabel: `npm run migrate create nama-perubahan`, tulis migrasi naik dan turun, lalu perbarui ERD/PDM di `docs/diagram`.
7. Tambahkan tes di `tests/` dan, untuk alur lewat HTTP, di `e2e/`. Jalankan `npm run lint`, `npm test`, dan `npm run test:e2e` sebelum pull request.
8. Bila versi API berubah, perbarui `version` di `package.json`, respons `/health`, dan pemeriksaan versi di `tools/smoke-deployed.js`.

## Masalah yang sering muncul

| Gejala | Penyebab dan solusi |
|---|---|
| Server berhenti dengan "DATABASE_URL dan JWT_SECRET (minimal 32 karakter) wajib diisi" | Isi kedua variabel di `.env` |
| "Gagal menjalankan server di port 3000: EADDRINUSE" | Port dipakai proses lain. Hentikan proses itu atau ubah `PORT` |
| Browser menampilkan error CORS | Origin frontend belum ada di `CORS_ORIGIN`. Tambahkan, lalu jalankan ulang server |
| Login berhasil, request berikutnya `UNAUTHORIZED` | Token kedaluwarsa (1 jam), seed dijalankan ulang, atau `JWT_SECRET` berubah. Login lagi |
| `RATE_LIMITED` saat login | 5 kali gagal dalam 15 menit dari IP yang sama. Tunggu sesuai `Retry-After` |
| `INSUFFICIENT_HISTORY` saat prediksi | Setiap produk butuh minimal 7 tanggal di jendela 56 hari. Tambahkan data |
| `INCOMPLETE_HISTORY` saat prediksi | Ada tanggal yang terisi untuk sebagian produk saja. Lengkapi pasangan di `details` |
| `AI_UNAVAILABLE` saat lokal | Layanan AI tiruan belum berjalan. Jalankan `npm run mock:ai` |
| `AI_TIMEOUT` di staging | Layanan AI di Render sedang tidur. Buka `/predictions/readiness` atau `/health` AE, tunggu sekitar 1 menit, lalu coba lagi |
| `IMPORT_VALIDATION_FAILED` dengan kode `DUPLICATE_SALE` | Pasangan produk dan tanggal di berkas sudah ada di database. Hapus barisnya dari berkas atau ubah data lama |
| Dashboard kosong | Filter tanggal tidak mencakup data. Coba `date_from=2026-06-01&date_to=2026-10-31` untuk data DS |
| Tes integrasi "skipped" | `TEST_DATABASE_URL` atau `TEST_UPGRADE_DATABASE_URL` belum diatur |
| `pg_dump` gagal karena versi | Pasang PostgreSQL client yang lebih baru dan isi `PG_DUMP_BIN` |

## Keterbatasan yang diketahui

- Deploy backend masih manual lewat Vercel CLI; belum ada deploy otomatis dari `main`.
- Tidak ada refresh token dan endpoint logout; logout cukup menghapus token di frontend.
- Batas permintaan disimpan di memori tiap instance, sehingga di Vercel bisa berbeda antar-instance.
- Jumlah produksi historis tidak tersedia, jadi grafik sisa dan evaluasi produksi hanya terisi untuk data yang diinput setelahnya.
- Temuan DS berupa berkas statis dan perlu diperbarui manual.
- Percakapan asisten tidak disimpan.
- Database akun terpisah adalah salinan saat branch dibuat; perubahan data pemilik sesudahnya tidak ikut tersalin.
- `render.yaml` di root repository adalah konfigurasi lama saat backend direncanakan di Render; tidak dipakai deploy saat ini.
