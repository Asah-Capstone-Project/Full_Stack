# Kontrak API Backend Bananettes v1.3

> Arsip versi sebelumnya. Gunakan [Kontrak API v1.4](../../aktif/Kontrak_API_v1.4.md) untuk kode aktif.

Tim A26-CS048 · 28 November 2026 · Status: implementasi lokal revisi produksi opsional; persetujuan integrasi FE, AE, dan DS belum dicatat.

Dokumen ini adalah acuan implementasi lokal v1.3. Kontrak dan PDF v1.2 dipertahankan sebagai arsip. Base path tetap `/api/v1`; kini tersedia 25 endpoint, termasuk pemeriksaan kesiapan data prediksi. Lihat `REVISI_v1.3_DAN_LANGKAH_SELANJUTNYA.md` untuk sumber keputusan, migrasi, dan pekerjaan berikutnya.

## 1. Aturan umum

- Base URL: `http://localhost:3000/api/v1` (lokal), `https://<domain-backend-vercel>/api/v1` (produksi; gunakan domain deployment tim).
- Semua endpoint kecuali `/health`, `/health/ready`, `/auth/login` wajib `Authorization: Bearer <token>`. Token berlaku 1 jam.
- Nama field snake_case. Tanggal `YYYY-MM-DD` (WITA). Waktu ISO 8601 +08:00. Desimal dikirim sebagai string. Nilai kosong = `null`.
- Pagination: `page` (mulai 1), `limit` (1 sampai 100, default 20); total di `meta`.
- Login dibatasi 5 percobaan per 15 menit per IP; endpoint lain 300 permintaan per 15 menit per IP.
- Setiap respons membawa header `X-Request-Id` yang sama dengan `meta.request_id`.

Respons berhasil:

```json
{
  "success": true,
  "data": {
    "...": "objek atau array"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Respons gagal:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Data belum lengkap atau formatnya salah. Periksa kolom yang ditandai.",
    "details": [
      {
        "field": "quantity_sold",
        "code": "SOLD_EXCEEDS_PRODUCED",
        "message": "Jumlah terjual tidak boleh melebihi jumlah produksi yang diisi."
      },
      {
        "field": "sale_date",
        "code": "FUTURE_DATE_NOT_ALLOWED",
        "message": "Tanggal penjualan tidak boleh melewati hari ini."
      }
    ]
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Front-end bercabang berdasarkan `error.code`; daftar lengkap ada di `kode_error.json` dan PDF Daftar Kode Error.

## 2. Ringkasan endpoint

| Method | Path | Akses | Prioritas | Fungsi |
|---|---|---|---|---|
| GET | `/api/v1/health` | Publik | M1 | Liveness: server hidup. Tidak menyentuh database. |
| GET | `/api/v1/health/ready` | Publik | M1 | Readiness: memeriksa koneksi database. |
| POST | `/api/v1/auth/login` | Publik | M1 | Masuk dengan email dan kata sandi; mengembalikan token JWT. |
| GET | `/api/v1/auth/me` | JWT | M1 | Profil akun yang sedang login (untuk nama di navbar). |
| GET | `/api/v1/products` | JWT | M1 | Daftar produk untuk pilihan di formulir dan filter dashboard. |
| GET | `/api/v1/products/{id}` | JWT | M2 | Detail satu produk. |
| GET | `/api/v1/sales` | JWT | M2 | Riwayat penjualan harian dengan filter dan pagination. |
| POST | `/api/v1/sales` | JWT | M2 | Input data harian lewat formulir (lima kolom). |
| GET | `/api/v1/sales/{id}` | JWT | M2 | Detail satu catatan penjualan. |
| PATCH | `/api/v1/sales/{id}` | JWT | M2 | Koreksi sebagian kolom; seluruh aturan divalidasi ulang pada data gabungan. |
| DELETE | `/api/v1/sales/{id}` | JWT | M2 | Hapus catatan yang salah input, setelah konfirmasi di UI. |
| GET | `/api/v1/sales/template` | JWT | M2 | Unduh template lima kolom. |
| POST | `/api/v1/sales/imports` | JWT | M2 | Unggah CSV/XLSX; seluruh baris disimpan atau tidak ada sama sekali. |
| POST | `/api/v1/predictions` | JWT | M3 | Minta prediksi untuk besok (WITA) bagi semua produk aktif. |
| GET | `/api/v1/predictions/readiness` | JWT | M3 | Periksa kecukupan riwayat per produk aktif; hanya membaca database, tanpa memanggil AE. |
| GET | `/api/v1/predictions` | JWT | M3 | Riwayat prediksi dari database; tidak memanggil layanan AI. |
| GET | `/api/v1/predictions/{id}` | JWT | M3 | Detail satu run, termasuk penyebab gagal bila status failed. |
| GET | `/api/v1/dashboard/summary` | JWT | M3 | Kartu ringkasan: pendapatan, terjual, produksi, sisa, waste rate, kelengkapan data. |
| GET | `/api/v1/dashboard/sales-trend` | JWT | M3 | Data grafik tren penjualan harian per produk. |
| GET | `/api/v1/dashboard/waste` | JWT | M3 | Data grafik sisa produk harian dan persentasenya. |
| GET | `/api/v1/dashboard/top-products` | JWT | M3 | Peringkat produk berdasarkan jumlah terjual, beserta waste rate. |
| GET | `/api/v1/dashboard/prediction-evaluation` | JWT | M3 | Prediksi versus penjualan aktual, beserta MAE dan MAPE. |
| GET | `/api/v1/dashboard/insights` | JWT | M3 | Temuan tim DS dalam bahasa sederhana, dari insights.json berversi. |
| GET | `/api/v1/dashboard/last-update` | JWT | M3 | Data terakhir yang tercatat dan prediksi terakhir, untuk footer aplikasi. |
| POST | `/api/v1/assistant/chat` | JWT | Tambahan | Smart Navigation: pertanyaan diteruskan ke layanan AE. Stateless, tidak disimpan. |

## 3. Detail endpoint

Kode yang berlaku di semua endpoint: `RATE_LIMITED`, `ROUTE_NOT_FOUND`, `INTERNAL_ERROR`.

### GET `/api/v1/health`

Liveness: server hidup. Tidak menyentuh database. Akses: Publik. Prioritas: M1.

Respons 200: Server berjalan.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "bananettes-api",
    "version": "1.3.0",
    "time": "2026-11-21T19:00:00+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

- Dipakai pemantau uptime agar Render tidak tidur. Aman dipanggil sering karena tidak membangunkan Neon.

### GET `/api/v1/health/ready`

Readiness: memeriksa koneksi database. Akses: Publik. Prioritas: M1.

Respons 200: Server dan database siap.

```json
{
  "success": true,
  "data": {
    "status": "ready",
    "database": "ok"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `503 DB_UNAVAILABLE`

- Jangan dipakai untuk keep-alive karena membangunkan database dan menghabiskan kuota Neon.

### POST `/api/v1/auth/login`

Masuk dengan email dan kata sandi; mengembalikan token JWT. Akses: Publik. Prioritas: M1.

Body:

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| email | string | Ya | Format email, maksimal 254 karakter. |
| password | string | Ya | 8 sampai 72 karakter. |

```json
{
  "email": "pemilik@contoh.id",
  "password": "kata-sandi-contoh"
}
```

Respons 200: Login berhasil.

```json
{
  "success": true,
  "data": {
    "access_token": "<JWT>",
    "token_type": "Bearer",
    "expires_in": 3600,
    "user": {
      "id": "9f1c2b7e-4a10-4c55-9d3e-1a2b3c4d5e6f",
      "full_name": "Pemilik Bananettes",
      "email": "pemilik@contoh.id"
    }
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `400 VALIDATION_FAILED`, `401 INVALID_CREDENTIALS`, `403 ACCOUNT_INACTIVE`, `429 RATE_LIMITED`

- Rate limit 5 percobaan per 15 menit per IP; respons 429 membawa header Retry-After.
- Token berlaku 1 jam dan dikirim di header Authorization: Bearer <token> pada request berikutnya.

### GET `/api/v1/auth/me`

Profil akun yang sedang login (untuk nama di navbar). Akses: JWT. Prioritas: M1.

Respons 200: Profil akun.

```json
{
  "success": true,
  "data": {
    "id": "9f1c2b7e-4a10-4c55-9d3e-1a2b3c4d5e6f",
    "full_name": "Pemilik Bananettes",
    "email": "pemilik@contoh.id",
    "is_active": true
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`


### GET `/api/v1/products`

Daftar produk untuk pilihan di formulir dan filter dashboard. Akses: JWT. Prioritas: M1.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| include_inactive | boolean | Tidak | Default false. true = ikut tampilkan produk arsip. |

Respons 200: Daftar produk.

```json
{
  "success": true,
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333333",
      "name": "Banana Cake",
      "unit_label": "pcs",
      "is_active": true
    },
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Banana Nugget",
      "unit_label": "pcs",
      "is_active": true
    },
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Banana Strudel",
      "unit_label": "pcs",
      "is_active": true
    }
  ],
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Tanpa pagination karena produk hanya tiga. Diurutkan berdasarkan nama.

### GET `/api/v1/products/{id}`

Detail satu produk. Akses: JWT. Prioritas: M2.

Respons 200: Detail produk.

```json
{
  "success": true,
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "name": "Banana Strudel",
    "unit_label": "pcs",
    "is_active": true
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `404 NOT_FOUND`


### GET `/api/v1/sales`

Riwayat penjualan harian dengan filter dan pagination. Akses: JWT. Prioritas: M2.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Filter satu produk. |
| date_from | date | Tidak | YYYY-MM-DD, inklusif. |
| date_to | date | Tidak | YYYY-MM-DD, inklusif. Rentang maksimal 366 hari. |
| page | integer | Tidak | Mulai 1. Default 1. |
| limit | integer | Tidak | 1 sampai 100. Default 20. |

Respons 200: Daftar penjualan; meta berisi page, limit, total.

```json
{
  "success": true,
  "data": [
    {
      "id": "a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
      "product_id": "11111111-1111-4111-8111-111111111111",
      "product_name": "Banana Strudel",
      "unit_label": "pcs",
      "sale_date": "2026-11-21",
      "quantity_sold": 44,
      "total_amount": "660000.00",
      "quantity_produced": 50,
      "waste_quantity": 6,
      "import_id": null,
      "created_at": "2026-11-21T18:05:11+08:00",
      "updated_at": "2026-11-21T18:05:11+08:00"
    }
  ],
  "meta": {
    "request_id": "req_01JDXK7Q2M",
    "page": 1,
    "limit": 20,
    "total": 87
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Urutan tetap: sale_date terbaru dulu, lalu id.

### POST `/api/v1/sales`

Input data harian lewat formulir (lima kolom). Akses: JWT. Prioritas: M2.

Body:

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Ya | Produk aktif yang terdaftar. |
| sale_date | date | Ya | YYYY-MM-DD, tidak boleh melewati hari ini (WITA). |
| quantity_sold | integer | Ya | Bilangan bulat >= 0; <= quantity_produced hanya jika produksi diketahui. |
| total_amount | decimal | Ya | Total nilai penjualan produk pada tanggal itu, >= 0. |
| quantity_produced | integer atau null | Tidak | Tidak dikirim atau null = tidak diketahui. Jika diisi: bilangan bulat >= 0 dan >= quantity_sold. |

```json
{
  "product_id": "11111111-1111-4111-8111-111111111111",
  "sale_date": "2026-11-21",
  "quantity_sold": 44,
  "total_amount": "660000.00",
  "quantity_produced": 50
}
```

Respons 201: Data tersimpan; sisa dihitung bila produksi diketahui, selain itu null.

```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    "product_id": "11111111-1111-4111-8111-111111111111",
    "product_name": "Banana Strudel",
    "unit_label": "pcs",
    "sale_date": "2026-11-21",
    "quantity_sold": 44,
    "total_amount": "660000.00",
    "quantity_produced": 50,
    "waste_quantity": 6,
    "import_id": null,
    "created_at": "2026-11-21T18:05:11+08:00",
    "updated_at": "2026-11-21T18:05:11+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`, `409 DUPLICATE_SALE`

- waste_quantity tidak boleh dikirim; dihitung database dari produksi dikurangi terjual, atau null jika produksi tidak diketahui.
- Jumlah produksi 0 berarti benar-benar tercatat tidak produksi, sehingga quantity_sold harus 0. Nilai kosong tidak dipaksa menjadi nol.
- Model sisa ini tidak menghitung stok bawaan dan tidak membuktikan produk dibuang. Jika penjualan berasal dari stok hari sebelumnya, aturan operasional perlu direvisi bersama tim.
- Empat field lain tetap wajib. Contoh data historis dapat menghilangkan quantity_produced atau mengirim `"quantity_produced": null`; respons memuat produksi dan sisa null.
- total_amount boleh angka atau string desimal, maksimal 2 angka di belakang titik, tanpa pemisah ribuan.

### GET `/api/v1/sales/{id}`

Detail satu catatan penjualan. Akses: JWT. Prioritas: M2.

Respons 200: Objek penjualan, sama seperti respons POST /sales.

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `404 NOT_FOUND`


### PATCH `/api/v1/sales/{id}`

Koreksi sebagian kolom; seluruh aturan divalidasi ulang pada data gabungan. Akses: JWT. Prioritas: M2.

Body:

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Sama seperti POST. |
| sale_date | date | Tidak | Sama seperti POST. |
| quantity_sold | integer | Tidak | Sama seperti POST. |
| total_amount | decimal | Tidak | Sama seperti POST. |
| quantity_produced | integer atau null | Tidak | Tidak dikirim = pertahankan nilai lama; null = hapus angka produksi yang tidak diketahui; angka mengikuti POST. |

```json
{
  "quantity_sold": 46,
  "total_amount": "690000.00"
}
```

Respons 200: Data setelah koreksi.

```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    "product_id": "11111111-1111-4111-8111-111111111111",
    "product_name": "Banana Strudel",
    "unit_label": "pcs",
    "sale_date": "2026-11-21",
    "quantity_sold": 46,
    "total_amount": "690000.00",
    "quantity_produced": 50,
    "waste_quantity": 4,
    "import_id": null,
    "created_at": "2026-11-21T18:05:11+08:00",
    "updated_at": "2026-11-21T20:10:00+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`, `404 NOT_FOUND`, `409 DUPLICATE_SALE`

- Kirim hanya kolom yang diubah. Mengganti produk atau tanggal ke kombinasi yang sudah ada ditolak 409.
- `{"quantity_produced": null}` mengosongkan produksi sekaligus membuat sisa null. PATCH tanpa field ini mempertahankan produksi sebelumnya, termasuk bila sebelumnya null. Produksi dapat dilengkapi kemudian dengan angka aktual.
- Snapshot prediksi lama tidak ikut berubah; angka evaluasi memakai data terbaru.

### DELETE `/api/v1/sales/{id}`

Hapus catatan yang salah input, setelah konfirmasi di UI. Akses: JWT. Prioritas: M2.

Respons 204: Terhapus; tanpa body.

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `404 NOT_FOUND`


### GET `/api/v1/sales/template`

Unduh template lima kolom. Akses: JWT. Prioritas: M2.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| format | string | Tidak | csv (default) atau xlsx. |

Respons 200: File dengan Content-Disposition: attachment; filename="template_penjualan_bananettes.csv".

```csv
tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Front-end mengunduh lewat Axios dengan responseType blob karena butuh header Authorization.
- CSV hanya berisi header. XLSX berisi header dan sheet Petunjuk berisi daftar nama produk dan aturan kolom.
- Kelima header tetap wajib ada. Isi jumlah_produksi boleh kosong. CSV tetap menyertakan pemisah kolom, misalnya `2026-10-01,Banana Strudel,3,180000.00,`. XLSX boleh membiarkan sel produksi kosong.
- Teks `null`, tanda `-`, atau angka rekaan tidak dipakai sebagai pengganti nilai yang belum diketahui.

### POST `/api/v1/sales/imports`

Unggah CSV/XLSX; seluruh baris disimpan atau tidak ada sama sekali. Akses: JWT. Prioritas: M2.

Body:

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| file | file | Ya | .csv atau .xlsx sesuai template; pemisah CSV koma atau titik koma. |

Respons 201: Semua baris valid dan tersimpan.

```json
{
  "success": true,
  "data": {
    "import_id": "c7e1a9f0-3b2d-4c8e-9f10-2a3b4c5d6e7f",
    "file_name": "rekap_november.csv",
    "status": "succeeded",
    "total_rows": 30,
    "inserted_rows": 30,
    "date_from": "2026-11-12",
    "date_to": "2026-11-21"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 IMPORT_VALIDATION_FAILED`, `400 IMPORT_EMPTY_FILE`, `400 IMPORT_TOO_MANY_ROWS`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_FILE_TYPE`

- multipart/form-data dengan field file. Maksimal 4 MB dan 10.000 baris data.
- Nomor baris mengikuti baris fisik file; header = baris 1.
- Bila gagal, log impor tetap dibuat dengan status rejected dan import_id dikirim di meta.
- Satu baris per produk per tanggal. DS mengagregasi jumlah_terjual dan total_harga dari transaksi dengan satuan yang sudah disepakati; backend tetap menolak duplikat, tidak menggabungkannya otomatis.
- Harga satuan bukan kolom keenam template. Total harga per tanggal adalah penjumlahan nilai transaksi; total dibagi terjual hanya harga rata-rata, bukan bukti pricelist tunggal.
- Rekap waste bulanan tidak dibagi rata menjadi produksi/sisa harian aktual. Hari atau produk tanpa catatan tidak otomatis diberi nol.

### GET `/api/v1/predictions/readiness`

Memerlukan JWT owner. Tanpa body atau parameter query. Respons 200 tetap digunakan ketika data belum cukup atau tidak ada produk aktif; kondisi tersebut bukan kegagalan permintaan pemeriksaan.

Pemeriksaan menggunakan snapshot transaksi read-only yang konsisten dan aturan yang sama dengan POST prediksi: hanya penjualan `actual` untuk produk aktif, dari `target_date - PREDICTION_HISTORY_WINDOW_DAYS` sampai hari ini, kedua batas inklusif. Target selalu besok dalam `BUSINESS_TIMEZONE` (WITA). Bawaan jendela 56 hari dan minimum 14 hari tercatat per produk. Hari tidak harus berurutan. Tanggal tanpa baris tidak dihitung; baris dengan penjualan nol tetap dihitung. Produksi `null` tidak menghambat prediksi.

Contoh respons saat hanya satu produk aktif dan riwayatnya belum cukup:

```json
{
  "success": true,
  "data": {
    "data_ready": false,
    "blocking_code": "INSUFFICIENT_HISTORY",
    "target_date": "2026-12-01",
    "timezone": "Asia/Makassar",
    "history_window": {
      "start_date": "2026-10-06",
      "end_date": "2026-11-30",
      "missing_dates": "omitted"
    },
    "required_days": 14,
    "products": [{
      "product_id": "11111111-1111-4111-8111-111111111111",
      "product_name": "Banana Strudel",
      "unit_label": "pcs",
      "data_ready": false,
      "recorded_days": 13,
      "required_days": 14,
      "missing_days": 1,
      "latest_sale_date": "2026-11-30",
      "production_recorded_days": 1,
      "production_missing_days": 12
    }]
  },
  "meta": { "request_id": "req_example" }
}
```

`missing_days` adalah kekurangan terhadap minimum, bukan jumlah tanggal kosong dalam jendela. `latest_sale_date` bernilai `null` jika tidak ada riwayat yang memenuhi filter. Produksi nol termasuk `production_recorded_days`; produksi `null` termasuk `production_missing_days`. Keduanya hanya menghitung baris riwayat yang lolos filter.

Jika semua produk aktif memenuhi minimum, `data_ready: true` dan `blocking_code: null`. Jika tidak ada produk aktif, `data_ready: false`, `blocking_code: "NO_ACTIVE_PRODUCTS"`, dan `products: []`. Endpoint tidak membuat run, tidak mengubah status run lama, dan tidak memanggil AE. Status siap hanya menyatakan kecukupan data menurut aturan backend, bukan ketersediaan AE, kualitas model, atau jaminan prediksi berhasil. POST prediksi memeriksa ulang snapshot terbaru; hasil bisa berubah setelah data atau tanggal usaha berubah.

Error khusus endpoint: `UNAUTHORIZED` (401), `ACCOUNT_INACTIVE` (403), `VALIDATION_FAILED` (400 untuk parameter query). Error umum seperti `RATE_LIMITED` dan `INTERNAL_ERROR` tetap berlaku.

### POST `/api/v1/predictions`

Minta prediksi untuk besok (WITA) bagi semua produk aktif. Akses: JWT. Prioritas: M3.

Respons 201: Prediksi berhasil; angka dan penjelasan tersimpan.

```json
{
  "success": true,
  "data": {
    "id": "5b0d7c1e-2f4a-4e3b-9a61-7c2d9e8f1a30",
    "status": "succeeded",
    "target_date": "2026-11-22",
    "history_start_date": "2026-09-27",
    "history_end_date": "2026-11-21",
    "model_version": "forecast-v1",
    "recommendation_rule_version": "rule-v1",
    "explanation": {
      "text": "Rekomendasi besok: Banana Strudel 50 pcs, Banana Nugget 35 pcs, dan Banana Cake 20 pcs. Angka mengikuti estimasi permintaan dan aturan rekomendasi model. Data produksi belum lengkap, sehingga sisa produk belum dapat dinilai untuk seluruh riwayat.",
      "source": "ai",
      "error_code": null
    },
    "error_code": null,
    "items": [
      {
        "product_id": "11111111-1111-4111-8111-111111111111",
        "product_name": "Banana Strudel",
        "unit_label": "pcs",
        "predicted_demand": "47.600",
        "recommended_quantity": 50,
        "predicted_lower": null,
        "predicted_upper": null
      },
      {
        "product_id": "22222222-2222-4222-8222-222222222222",
        "product_name": "Banana Nugget",
        "unit_label": "pcs",
        "predicted_demand": "33.200",
        "recommended_quantity": 35,
        "predicted_lower": null,
        "predicted_upper": null
      },
      {
        "product_id": "33333333-3333-4333-8333-333333333333",
        "product_name": "Banana Cake",
        "unit_label": "pcs",
        "predicted_demand": "18.900",
        "recommended_quantity": 20,
        "predicted_lower": null,
        "predicted_upper": null
      }
    ],
    "created_at": "2026-11-21T19:30:02+08:00",
    "completed_at": "2026-11-21T19:30:21+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 NO_ACTIVE_PRODUCTS`, `400 INSUFFICIENT_HISTORY`, `409 PREDICTION_IN_PROGRESS`, `502 AI_BAD_RESPONSE`, `503 AI_UNAVAILABLE`, `504 AI_TIMEOUT`

- Tanpa body. Tanggal target dan daftar produk ditentukan back-end, sesuai keputusan tim: tanpa pilihan produk atau tanggal.
- Header Idempotency-Key (UUID) opsional. Key yang sama mengembalikan run tersimpan dengan status 200 tanpa memanggil AI lagi.
- Proses bisa sampai 90 detik. Atur timeout Axios untuk endpoint ini minimal 100 detik dan nonaktifkan tombol selama menunggu.
- Bila penjelasan AI gagal, respons tetap 201 dengan explanation.source = fallback.

### GET `/api/v1/predictions`

Riwayat prediksi dari database; tidak memanggil layanan AI. Akses: JWT. Prioritas: M3.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| status | string | Tidak | processing, succeeded, atau failed. |
| date_from | date | Tidak | Filter target_date, inklusif. |
| date_to | date | Tidak | Filter target_date, inklusif. |
| page | integer | Tidak | Mulai 1. Default 1. |
| limit | integer | Tidak | 1 sampai 100. Default 20. |

Respons 200: Array berisi objek run seperti respons POST /predictions, termasuk run yang failed; meta berisi page, limit, total.

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Urutan: created_at terbaru dulu. Item dan penjelasan ikut dikirim karena produk hanya tiga.

### GET `/api/v1/predictions/{id}`

Detail satu run, termasuk penyebab gagal bila status failed. Akses: JWT. Prioritas: M3.

Respons 200: Detail run. Contoh di bawah adalah run yang gagal; run sukses berbentuk sama dengan respons POST /predictions.

```json
{
  "success": true,
  "data": {
    "id": "8e4a2c90-1d3b-4f7e-a5c6-9b0d1e2f3a4b",
    "status": "failed",
    "target_date": "2026-11-22",
    "history_start_date": "2026-09-27",
    "history_end_date": "2026-11-21",
    "model_version": null,
    "recommendation_rule_version": null,
    "explanation": null,
    "error_code": "AI_TIMEOUT",
    "items": [],
    "created_at": "2026-11-21T19:20:02+08:00",
    "completed_at": "2026-11-21T19:21:32+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `404 NOT_FOUND`


### GET `/api/v1/dashboard/summary`

Kartu ringkasan: pendapatan, terjual, produksi, sisa, waste rate, kelengkapan data. Akses: JWT. Prioritas: M3.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Ringkasan periode.

```json
{
  "success": true,
  "data": {
    "period": {
      "from": "2026-10-23",
      "to": "2026-11-21"
    },
    "total_revenue": "18450000.00",
    "total_sold": 1230,
    "total_produced": 1410,
    "total_waste": 180,
    "waste_rate_percent": "12.77",
    "expected_entries": 90,
    "recorded_entries": 87,
    "completeness_percent": "96.67",
    "production_recorded_entries": 87,
    "production_missing_entries": 0,
    "production_completeness_percent": "100.00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- waste_rate_percent = total sisa / total produksi x 100; null bila total produksi 0, tidak ada catatan, atau produksi belum lengkap.
- total_produced dan total_waste hanya berisi angka jika semua baris penjualan dalam kelompok memiliki produksi. Jika satu saja belum diketahui, keduanya null agar jumlah sebagian tidak dianggap total lengkap.
- production_recorded_entries = jumlah baris dengan produksi terisi (termasuk 0); production_missing_entries = recorded_entries dikurangi production_recorded_entries.
- production_completeness_percent = production_recorded_entries / recorded_entries x 100, null bila tidak ada baris penjualan. Ini berbeda dengan completeness_percent yang membandingkan catatan penjualan terhadap produk × hari.
- Nilai uang dan total_sold tetap dihitung dari seluruh penjualan aktual walau produksi kosong. Frontend menampilkan null sebagai “Belum tersedia”, bukan 0.
- Hari yang belum dicatat tidak dianggap nol; kelengkapan ditunjukkan lewat recorded_entries.

### GET `/api/v1/dashboard/sales-trend`

Data grafik tren penjualan harian per produk. Akses: JWT. Prioritas: M3.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Seri per produk.

```json
{
  "success": true,
  "data": {
    "period": {
      "from": "2026-11-20",
      "to": "2026-11-21"
    },
    "series": [
      {
        "product_id": "11111111-1111-4111-8111-111111111111",
        "product_name": "Banana Strudel",
        "points": [
          {
            "date": "2026-11-20",
            "quantity_sold": 41,
            "quantity_produced": 45
          },
          {
            "date": "2026-11-21",
            "quantity_sold": 44,
            "quantity_produced": 50
          }
        ]
      }
    ]
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Tanggal tanpa catatan dikirim dengan nilai null, bukan 0, agar grafik bisa menampilkan celah.

### GET `/api/v1/dashboard/waste`

Data grafik sisa produk harian dan persentasenya. Akses: JWT. Prioritas: M3.

Setiap titik memuat recorded_entries dan tiga field kelengkapan produksi seperti summary, dihitung per tanggal dengan filter produk yang sama. Total produksi/sisa dan rasionya null bila tidak ada catatan atau produksi sebagian baris belum diketahui. Hari yang tidak tercatat memiliki hitungan entri 0 dan persentase kelengkapan null.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Titik harian.

```json
{
  "success": true,
  "data": {
    "period": {
      "from": "2026-11-20",
      "to": "2026-11-21"
    },
    "points": [
      {
        "date": "2026-11-20",
        "total_produced": 140,
        "total_waste": 16,
        "waste_rate_percent": "11.43",
        "recorded_entries": 3,
        "production_recorded_entries": 3,
        "production_missing_entries": 0,
        "production_completeness_percent": "100.00"
      },
      {
        "date": "2026-11-21",
        "total_produced": 150,
        "total_waste": 18,
        "waste_rate_percent": "12.00",
        "recorded_entries": 3,
        "production_recorded_entries": 3,
        "production_missing_entries": 0,
        "production_completeness_percent": "100.00"
      }
    ]
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`


### GET `/api/v1/dashboard/top-products`

Peringkat produk berdasarkan jumlah terjual, beserta waste rate. Akses: JWT. Prioritas: M3.

Setiap produk juga memuat total_produced, total_waste, recorded_entries, production_recorded_entries, production_missing_entries, dan production_completeness_percent. Aturan null sama seperti summary, dihitung per produk. Peringkat tetap berdasarkan total_sold meski produksi belum lengkap.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Peringkat produk.

```json
{
  "success": true,
  "data": [
    {
      "rank": 1,
      "product_id": "11111111-1111-4111-8111-111111111111",
      "product_name": "Banana Strudel",
      "total_sold": 560,
      "total_revenue": "8400000.00",
      "waste_rate_percent": "9.68",
      "total_produced": 620,
      "total_waste": 60,
      "recorded_entries": 29,
      "production_recorded_entries": 29,
      "production_missing_entries": 0,
      "production_completeness_percent": "100.00"
    },
    {
      "rank": 2,
      "product_id": "22222222-2222-4222-8222-222222222222",
      "product_name": "Banana Nugget",
      "total_sold": 420,
      "total_revenue": "5250000.00",
      "waste_rate_percent": "10.64",
      "total_produced": 470,
      "total_waste": 50,
      "recorded_entries": 29,
      "production_recorded_entries": 29,
      "production_missing_entries": 0,
      "production_completeness_percent": "100.00"
    },
    {
      "rank": 3,
      "product_id": "33333333-3333-4333-8333-333333333333",
      "product_name": "Banana Cake",
      "total_sold": 250,
      "total_revenue": "4800000.00",
      "waste_rate_percent": "21.88",
      "total_produced": 320,
      "total_waste": 70,
      "recorded_entries": 29,
      "production_recorded_entries": 29,
      "production_missing_entries": 0,
      "production_completeness_percent": "100.00"
    }
  ],
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`


### GET `/api/v1/dashboard/prediction-evaluation`

Prediksi versus penjualan aktual, beserta MAE dan MAPE. Akses: JWT. Prioritas: M3.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Metrik dan baris perbandingan.

```json
{
  "success": true,
  "data": {
    "period": {
      "from": "2026-10-23",
      "to": "2026-11-21"
    },
    "metrics": {
      "mae": "2.400",
      "mape_percent": "9.80",
      "mae_sample_count": 12,
      "mape_sample_count": 12,
      "zero_actual_count": 0
    },
    "rows": [
      {
        "target_date": "2026-11-20",
        "product_id": "11111111-1111-4111-8111-111111111111",
        "product_name": "Banana Strudel",
        "predicted_demand": "46.100",
        "recommended_quantity": 48,
        "actual_sold": 44,
        "absolute_error": "2.100",
        "absolute_percentage_error": "4.77"
      }
    ]
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Sumber: view v_prediction_evaluation. Hanya run sukses terbaru yang selesai sebelum tanggal target.
- MAPE hanya dihitung pada baris dengan aktual > 0; metrik null bila tidak ada pasangan.

### GET `/api/v1/dashboard/insights`

Temuan tim DS dalam bahasa sederhana, dari insights.json berversi. Akses: JWT. Prioritas: M3.

Query:

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| product_id | uuid | Tidak | Kosong = semua produk. |
| date_from | date | Tidak | Default: 29 hari sebelum date_to. |
| date_to | date | Tidak | Default: hari ini (WITA). Rentang maksimal 366 hari. |

Respons 200: Temuan DS.

```json
{
  "success": true,
  "data": {
    "dataset_version": "ds-2026-11-20",
    "generated_at": "2026-11-20T10:00:00+08:00",
    "items": [
      {
        "id": "ins-01",
        "title": "Akhir pekan paling ramai",
        "description": "Penjualan Sabtu dan Minggu rata-rata lebih tinggi dari hari kerja untuk ketiga produk.",
        "category": "tren",
        "period_start": "2026-08-01",
        "period_end": "2026-11-15",
        "product_ids": []
      }
    ],
    "note": null
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`

- Hanya temuan yang periode dan produknya cocok dengan filter. Bila tidak ada, items kosong dan note berisi keterangan.

### GET `/api/v1/dashboard/last-update`

Data terakhir yang tercatat dan prediksi terakhir, untuk footer aplikasi. Akses: JWT. Prioritas: M3.

Respons 200: Aktivitas terakhir.

```json
{
  "success": true,
  "data": {
    "last_sale_date": "2026-11-21",
    "last_sale_recorded_at": "2026-11-21T18:05:11+08:00",
    "last_prediction": {
      "id": "5b0d7c1e-2f4a-4e3b-9a61-7c2d9e8f1a30",
      "target_date": "2026-11-22",
      "status": "succeeded",
      "completed_at": "2026-11-21T19:30:21+08:00"
    }
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`

- Baru di v1.2, menggantikan teks statis "Sinkronisasi Terakhir" di mockup. Tidak memanggil layanan AI.

### POST `/api/v1/assistant/chat`

Smart Navigation: pertanyaan diteruskan ke layanan AE. Stateless, tidak disimpan. Akses: JWT. Prioritas: Tambahan.

Body:

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| message | string | Ya | 1 sampai 1.000 karakter. |
| intent | string | Tidak | prediction, sales, system_guide, atau other. |

```json
{
  "message": "Berapa banana strudel yang perlu dibuat besok?",
  "intent": "prediction"
}
```

Respons 200: Jawaban asisten.

```json
{
  "success": true,
  "data": {
    "answer": "Rekomendasi terakhir untuk Minggu, 22 November 2026 adalah 50 pcs Banana Strudel.",
    "intent": "prediction",
    "sources": [
      {
        "title": "Prediksi 22 November 2026",
        "type": "prediksi"
      }
    ],
    "navigation": {
      "route": "/prediksi",
      "label": "Buka halaman Prediksi"
    }
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`, `429 RATE_LIMITED`, `502 AI_BAD_RESPONSE`, `503 AI_UNAVAILABLE`, `504 AI_TIMEOUT`

- Hanya dikerjakan bila layanan chat AE siap. Jawaban penolakan di luar konteks tetap respons 200.

## 4. Endpoint yang ditunda

| Method | Path | Alasan |
|---|---|---|
| POST | /products | Tiga produk dibuat lewat seed; menambah produk butuh halaman FE yang tidak ada di Project Plan. |
| PATCH | /products/{id} | Sama seperti di atas; koreksi nama sementara lewat migrasi data. |
| POST | /auth/logout | Front-end cukup menghapus token. Kolom token_version sudah ada untuk logout semua perangkat kelak. |
| GET | /sales/imports/{id} | Respons POST /sales/imports sudah memuat status, jumlah baris, dan semua error. |

## 5. Kontrak Back-end ke layanan AI (AE)

Header: `X-API-Key: <AE_API_KEY>`, `Content-Type: application/json`, `X-Request-Id`. Error AE: `{"error": {"code", "message"}}`.

### POST /v1/forecast

`history[].quantity_produced` dan `history[].waste_quantity` dapat null. Penjualan aktual tetap dikirim dan dihitung untuk syarat minimum riwayat walau produksi tidak diketahui. Tidak ada imputasi produksi, penyisipan tanggal nol, atau penggunaan produksi dummy. Envelope contract_version tetap `"1"`; AE harus menyepakati schema nullable ini sebelum integrasi v1.3.

`predicted_demand` adalah prediksi penjualan/permintaan; `recommended_quantity` adalah rekomendasi produksi dari aturan AE, disimpan bersama recommendation_rule_version. Rumus stok/pesanan/buffer belum ditetapkan oleh revisi ini. POST /predictions tetap tanpa body; penambahan input operasional memerlukan kontrak berikutnya.

```json
{
  "contract_version": "1",
  "target_date": "2026-11-22",
  "timezone": "Asia/Makassar",
  "products": [
    {
      "product_id": "11111111-1111-4111-8111-111111111111",
      "name": "Banana Strudel",
      "unit_label": "pcs"
    },
    {
      "product_id": "22222222-2222-4222-8222-222222222222",
      "name": "Banana Nugget",
      "unit_label": "pcs"
    },
    {
      "product_id": "33333333-3333-4333-8333-333333333333",
      "name": "Banana Cake",
      "unit_label": "pcs"
    }
  ],
  "history_window": {
    "start_date": "2026-09-27",
    "end_date": "2026-11-21",
    "missing_dates": "omitted"
  },
  "history": [
    {
      "product_id": "11111111-1111-4111-8111-111111111111",
      "sale_date": "2026-11-21",
      "quantity_sold": 44,
      "quantity_produced": null,
      "waste_quantity": null,
      "total_amount": "660000.00"
    }
  ]
}
```

Respons 200:

```json
{
  "contract_version": "1",
  "target_date": "2026-11-22",
  "model_version": "forecast-v1",
  "recommendation_rule_version": "rule-v1",
  "items": [
    {
      "product_id": "11111111-1111-4111-8111-111111111111",
      "predicted_demand": 47.6,
      "recommended_quantity": 50,
      "predicted_lower": null,
      "predicted_upper": null
    },
    {
      "product_id": "22222222-2222-4222-8222-222222222222",
      "predicted_demand": 33.2,
      "recommended_quantity": 35,
      "predicted_lower": null,
      "predicted_upper": null
    },
    {
      "product_id": "33333333-3333-4333-8333-333333333333",
      "predicted_demand": 18.9,
      "recommended_quantity": 20,
      "predicted_lower": null,
      "predicted_upper": null
    }
  ]
}
```

### POST /v1/explanations

`recent_7_days` memuat recorded_days dan production_recorded_days. avg_sold dirata-ratakan atas tanggal tercatat. avg_waste hanya tersedia jika setiap baris tercatat dalam tujuh hari terakhir memiliki produksi; bila parsial/tidak tersedia nilainya null. AE tidak boleh menyimpulkan “sisa nol” atau penurunan waste dari null, dan tidak boleh mengarang alasan dari data produksi yang tidak tersedia. Keduanya null bila tidak ada baris.

```json
{
  "contract_version": "1",
  "language": "id",
  "max_words": 90,
  "target_date": "2026-11-22",
  "items": [
    {
      "product_name": "Banana Strudel",
      "unit_label": "pcs",
      "recommended_quantity": 50,
      "predicted_demand": 47.6
    },
    {
      "product_name": "Banana Nugget",
      "unit_label": "pcs",
      "recommended_quantity": 35,
      "predicted_demand": 33.2
    },
    {
      "product_name": "Banana Cake",
      "unit_label": "pcs",
      "recommended_quantity": 20,
      "predicted_demand": 18.9
    }
  ],
  "context": {
    "history_start_date": "2026-09-27",
    "history_end_date": "2026-11-21",
    "recent_7_days": [
      {
        "product_name": "Banana Strudel",
        "avg_sold": 43.1,
        "avg_waste": null,
        "recorded_days": 7,
        "production_recorded_days": 0
      }
    ]
  }
}
```

Respons 200:

```json
{
  "explanation": "Rekomendasi besok: Banana Strudel 50 pcs, Banana Nugget 35 pcs, dan Banana Cake 20 pcs. Angka mengikuti estimasi permintaan dan aturan rekomendasi model. Data produksi belum lengkap, sehingga sisa produk belum dapat dinilai untuk seluruh riwayat.",
  "generator": "gemini"
}
```

Batas waktu: forecast 30 detik dengan 1 retry, penjelasan 20 detik tanpa retry, total 90 detik. Axios front-end untuk POST /predictions minimal 100 detik.

Batas pembacaan respons sukses AE: **256 KiB (262.144 byte) setelah dekompresi**, berlaku untuk forecast, explanation, dan chat. Backend menghitung byte saat membaca stream, termasuk respons chunked/gzip; `Content-Length` tidak menjadi dasar penerimaan. Respons terlalu besar dibatalkan tanpa retry dan dipetakan ke `AI_BAD_RESPONSE` (forecast/chat) atau `EXPLANATION_BAD_RESPONSE` (explanation, memakai fallback dalam alur prediksi). JSON rusak juga tidak di-retry. Timeout berlaku sampai body selesai dibaca, bukan hanya sampai header diterima. Body error HTTP dibatalkan sebelum retry/fallback, dan isi mentahnya tidak diteruskan ke klien.

| Kejadian | Kode | HTTP |
|---|---|---|
| Tidak menjawab dalam 30 detik (setelah 1 retry) | AI_TIMEOUT | 504 |
| Koneksi gagal, HTTP 5xx | AI_UNAVAILABLE | 503 |
| HTTP 401 atau 403 (kunci API salah) | AI_UNAVAILABLE | 503 |
| HTTP 400 atau 422 (request dianggap salah oleh AE) | AI_BAD_RESPONSE | 502 |
| HTTP 200 tetapi JSON tidak sesuai kontrak atau body melewati 256 KiB setelah dekompresi | AI_BAD_RESPONSE | 502 |

## 6. Kontrak format data dengan DS

```csv
tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi
2026-11-21,Banana Strudel,44,660000.00,50
2026-10-01,Banana Strudel,3,180000.00,
```

Contoh di atas hanya ilustrasi format. Lima header wajib; produksi boleh kosong. DS menyerahkan rekap per produk per tanggal, daftar pemetaan produk/satuan, periode data, dan keterangan tanggal yang tidak tercatat. Master awal tiga produk bukan alasan mengisi seluruh produk dari pricelist dengan nol. Data nyata, estimasi, dan dummy harus dibedakan. Rekap waste bulanan dipakai sebagai analisis pendukung; endpoint waste harian tidak merekonstruksinya.

| Field insights.json | Tipe | Wajib | Aturan |
|---|---|---|---|
| dataset_version | string | Ya | Versi dataset yang dianalisis, misalnya ds-2026-11-20. |
| generated_at | datetime | Ya | ISO 8601 dengan offset. |
| items[].id | string | Ya | Unik dalam file. |
| items[].title | string | Ya | Maksimal 80 karakter, bahasa sehari-hari. |
| items[].description | string | Ya | Maksimal 300 karakter. Tanpa istilah statistik yang sulit. |
| items[].category | string | Ya | tren, sisa, produk, atau lainnya. |
| items[].period_start / period_end | date | Ya | Periode data yang mendasari temuan. |
| items[].product_ids | uuid[] | Ya | Kosong = berlaku untuk semua produk. |

```json
{
  "dataset_version": "ds-2026-11-20",
  "generated_at": "2026-11-20T10:00:00+08:00",
  "items": [
    {
      "id": "ins-01",
      "title": "Akhir pekan paling ramai",
      "description": "Penjualan Sabtu dan Minggu rata-rata lebih tinggi dari hari kerja untuk ketiga produk.",
      "category": "tren",
      "period_start": "2026-08-01",
      "period_end": "2026-11-15",
      "product_ids": []
    },
    {
      "id": "ins-02",
      "title": "Sisa Banana Cake paling tinggi",
      "description": "Banana Cake paling sering tersisa dibanding dua produk lain pada periode yang sama.",
      "category": "sisa",
      "period_start": "2026-08-01",
      "period_end": "2026-11-15",
      "product_ids": [
        "33333333-3333-4333-8333-333333333333"
      ]
    }
  ]
}
```

## 7. Template penjelasan cadangan

```text
Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk {hari_tanggal_target}: {daftar_produk}. Angka dihitung dari data penjualan {tanggal_awal} sampai {tanggal_akhir}.
```

Contoh:

```text
Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk Minggu, 22 November 2026: Banana Strudel 50 pcs, Banana Nugget 35 pcs, dan Banana Cake 20 pcs. Angka dihitung dari data penjualan 27 September sampai 21 November 2026.
```

## 8. Perubahan v1.3 dari v1.2

| Bagian | Perubahan |
|---|---|
| Penjualan | Produksi opsional/nullable; sisa null saat produksi tidak diketahui; PATCH dapat mengosongkan atau melengkapi produksi. |
| Impor | Lima header tetap wajib; produksi kosong didukung di CSV/XLSX. Batas unggahan diselaraskan menjadi 4 MB. |
| Dashboard | Total produksi/sisa null saat belum lengkap; tambahan hitungan kelengkapan produksi. |
| AE | Riwayat menerima produksi/sisa null; rata-rata sisa tidak memasukkan nilai tidak diketahui sebagai nol. |
| Database | Migrasi tambahan melepas NOT NULL produksi/sisa; data lama dan baseline SQL v1.2 dipertahankan. |
| Ruang lingkup | Tidak menambah modul stok/pesanan, tabel waste bulanan, atau rumus rekomendasi yang belum disepakati. |

### Riwayat perubahan v1.2 dari v1.1

| Bagian | Perubahan |
|---|---|
| POST /predictions | Tanpa body; target selalu besok untuk semua produk aktif. INVALID_TARGET_DATE dihapus, NO_ACTIVE_PRODUCTS ditambah. |
| Kode error | Dua tingkat. SOLD_EXCEEDS_PRODUCED, FUTURE_DATE_NOT_ALLOWED, UNKNOWN_PRODUCT, INACTIVE_PRODUCT pindah menjadi kode detail di bawah VALIDATION_FAILED atau IMPORT_VALIDATION_FAILED. |
| Unggah file | Semua masalah baris dilaporkan sebagai IMPORT_VALIDATION_FAILED, termasuk duplikat di file (DUPLICATE_IN_FILE) dan di database (DUPLICATE_SALE). IMPORT_TOO_MANY_ROWS ditambah. |
| GET /dashboard/last-update | Endpoint baru untuk footer. |
| GET /products | Tanpa pagination; parameter include_inactive. |
| Batas waktu AI | 30 detik x (1 + 1 retry) untuk forecast, 20 detik untuk penjelasan, total maksimal 90 detik. |
| Riwayat minimum | Usulan 14 hari dalam 56 hari, diatur lewat env. |
| Kontrak AE | Kalender dan hari libur dihitung AE dari target_date dan timezone; back-end tidak mengirim daftar event. |
| Kontrak DS | Format insights.json dan template CSV dibakukan. |
| Chat | Diputuskan stateless pada MVP. |
| Seed | File Bananettes_Seed_Produk.sql untuk tiga produk. |
| Diagram | Digambar ulang menjadi 8 halaman per topik. |

## 9. Persetujuan

| Learning path | Nama | Tanggal | Catatan |
|---|---|---|---|
| Full-Stack (Back-end) |  |  |  |
| Full-Stack (Front-end) |  |  |  |
| AI Engineer |  |  |  |
| Data Science |  |  |  |
