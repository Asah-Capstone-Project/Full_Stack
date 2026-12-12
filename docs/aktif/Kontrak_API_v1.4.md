# Kontrak API Backend Bananettes v1.4

Tim A26-CS048 | Revisi integrasi 8 Desember 2026, tambahan v1.4.1 pada 12 Desember 2026 (bagian 10). Endpoint dan bentuk respons tidak berubah.

Dokumen lengkap ini menggantikan v1.3 untuk integrasi. Base path tetap `/api/v1`. Semua angka/UUID contoh adalah ilustrasi format kecuali rekonsiliasi DS yang disebutkan eksplisit dan ID tiga produk master. Sejak v1.4.1 ID produk baku di semua lingkungan: Banana Strudel `11111111-1111-4111-8111-111111111111`, Banana Nugget `22222222-2222-4222-8222-222222222222`, Banana Cake `33333333-3333-4333-8333-333333333333`. Klien tetap disarankan mengambil daftar produk dari `GET /products`. PDM dan arsitektur: [paket desain v1.4](../desain-v1.4/README.md).

## 1. Aturan umum

- Base URL: `http://localhost:3000/api/v1` (lokal), `https://<domain-backend-vercel>/api/v1` (produksi; gunakan domain deployment tim).
- Semua endpoint kecuali `/health`, `/health/ready`, `/auth/login` wajib `Authorization: Bearer <token>`. Token berlaku 1 jam.
- Nama field snake_case. Tanggal `YYYY-MM-DD` (WITA). Waktu ISO 8601 +08:00. Desimal dikirim sebagai string. Nilai kosong = `null`.
- Pagination: `page` (mulai 1), `limit` (1 sampai 100, default 20); total di `meta`.
- Login dibatasi 5 percobaan gagal per 15 menit per IP (login berhasil tidak dihitung); endpoint lain 300 permintaan per 15 menit per IP.
- Timeout klien: 15 detik cukup untuk endpoint biasa; `POST /predictions` minimal 100 detik dan `POST /assistant/chat` mengikuti anggaran AI. `AI_TIMEOUT` hanya dikirim backend dari kedua endpoint AI itu. Timeout yang terjadi di sisi klien pada endpoint lain berarti server lambat atau tidak terjangkau, bukan layanan prediksi, dan operasi tulis mungkin sudah tersimpan; muat ulang data sebelum mencoba lagi.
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
    "version": "1.4.1",
    "time": "2026-11-21T19:00:00+08:00"
  },
  "meta": {
    "request_id": "req_01JDXK7Q2M"
  }
}
```

- Liveness proses aplikasi, tidak melakukan query database. Deployment saat ini menggunakan Vercel; endpoint ini tidak menjamin kesiapan database atau AE.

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
    "is_inferred_zero": false,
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
    "is_inferred_zero": false,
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


`is_inferred_zero` dan `import_id` hanya baca. Edit valid melalui PATCH menandai baris asumsi sebagai sudah ditinjau (`is_inferred_zero=false`).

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
    "is_inferred_zero": false,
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

Unggah CSV/XLSX melalui multipart field `file`. Akses JWT. Semua hasil valid disimpan dalam satu transaksi; jika ada masalah, tidak ada penjualan baru yang masuk.

| Format | Header wajib |
|---|---|
| Template operasional | tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi |
| Dataset bersih DS | tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga |

CSV UTF-8 mendukung pemisah koma/titik koma. XLSX tidak menerima formula/enkripsi. Batas 4 MiB (4.194.304 byte), 10.000 baris sumber dan maksimal 10.000 baris hasil pemetaan. Angka uang memakai titik desimal, tanpa pemisah ribuan. Template biasa mewajibkan kelima header; nilai produksi boleh kosong.

Format DS dikenali lewat `kategori_order`. Aturan mengikuti baseline AE: kategori `Reguler`, keluarga Strudel/Nugget/Cake; Banana Cake Pcs, pudding, promo/hampers dikecualikan. Nilai kategori yang diterima: `Reguler` atau `Promo/Hampers`. Semua baris sumber tetap divalidasi sebelum penyaringan.

Varian berbeda boleh digabung per keluarga/tanggal. Duplikat sumber tanggal + nama + kategori ditolak. Kombinasi produk/tanggal hasil yang sudah ada di database juga ditolak. Khusus dataset DS lengkap, tiga keluarga dibentuk untuk setiap tanggal yang tercatat di seluruh dataset. Produk tanpa catatan diberi nol asumsi dengan `is_inferred_zero=true`, produksi tetap `null`. Tidak dibuat tanggal baru. Template biasa tidak memakai asumsi tersebut.

Respons 201 berikut berasal dari rekonsiliasi dataset DS Juni-Oktober (ID unggahan contoh):

```json
{
  "success": true,
  "data": {
    "import_id": "c7e1a9f0-3b2d-4c8e-9f10-2a3b4c5d6e7f",
    "file_name": "bananettes_sales_daily_clean.csv",
    "status": "succeeded",
    "total_rows": 487,
    "inserted_rows": 390,
    "date_from": "2026-06-01",
    "date_to": "2026-10-31",
    "format": "ds",
    "mapping_version": "ae-baseline-mean7-v0",
    "source_rows": 487,
    "included_source_rows": 381,
    "excluded_source_rows": 106,
    "inferred_zero_rows": 181,
    "recorded_days": 130,
    "included_quantity": 1057,
    "excluded_quantity": 826,
    "included_amount": "70397722.00",
    "excluded_amount": "25948000.00",
    "excluded_products": [],
    "note": "Cakupan SPK mengikuti baseline AE; produksi tidak diketahui."
  },
  "meta": { "request_id": "req_example" }
}
```

Pada contoh, `excluded_products` disingkat; respons nyata berisi seluruh produk yang dikecualikan dengan `product_name`, `rows`, `quantity_sold`. `note` berisi keterangan pemetaan dan satuan. `total_rows` menghitung sumber; `inserted_rows` menghitung hasil agregasi/panel sehingga tidak harus sama. Respons template memuat field umum, `format: "template"`, `source_rows`, `inferred_zero_rows: 0`; tidak memuat ringkasan pengecualian DS.

Tidak ada tabel log impor aktif. `import_id` adalah UUID kelompok unggahan; log v1.3 berada di arsip. Kegagalan setelah file diterima memuat `meta.import_id`, tetapi error transport/berkas belum diterima tidak menjaminnya. Detail menunjuk baris fisik dan kolom; header = baris 1. Konflik pada nol yang diturunkan tanpa baris sumber menggunakan baris 1 dan `existing_id`.

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 IMPORT_VALIDATION_FAILED`, `400 IMPORT_EMPTY_FILE`, `400 IMPORT_TOO_MANY_ROWS`, `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_FILE_TYPE`. Detail meliputi `MISSING_COLUMN`, `UNEXPECTED_COLUMN`, `DUPLICATE_IN_FILE`, `DUPLICATE_SALE`, dan validasi nilai lainnya.

### GET `/api/v1/predictions/readiness`

Memerlukan JWT owner. Tanpa body atau parameter query. Respons 200 tetap digunakan ketika data belum cukup atau tidak ada produk aktif; kondisi tersebut bukan kegagalan permintaan pemeriksaan.

Pemeriksaan menggunakan snapshot transaksi read-only yang konsisten dan aturan yang sama dengan POST prediksi: hanya penjualan `actual` untuk produk aktif, dari `latest_sale_date - (PREDICTION_HISTORY_WINDOW_DAYS - 1)` sampai penjualan aktual terbaru (maksimal hari ini), kedua batas inklusif. Target selalu besok dalam `BUSINESS_TIMEZONE` (WITA). Bawaan jendela 56 hari dan minimum 7 hari tercatat per produk. Hari tidak harus berurutan. Tanggal tanpa baris tidak dihitung; baris dengan penjualan nol tetap dihitung. Produksi `null` tidak menghambat prediksi.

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
    "latest_sale_date": "2026-11-30",
    "data_age_days": 0,
    "note": null,
    "required_days": 7,
    "products": [{
      "product_id": "11111111-1111-4111-8111-111111111111",
      "product_name": "Banana Strudel",
      "unit_label": "pcs",
      "data_ready": false,
      "recorded_days": 6,
      "required_days": 7,
      "missing_days": 1,
      "latest_sale_date": "2026-11-30",
      "production_recorded_days": 1,
      "production_missing_days": 5
    }]
  },
  "meta": { "request_id": "req_example" }
}
```

`missing_days` adalah kekurangan terhadap minimum, bukan jumlah tanggal kosong dalam jendela. `latest_sale_date` bernilai `null` jika tidak ada riwayat yang memenuhi filter. Produksi nol termasuk `production_recorded_days`; produksi `null` termasuk `production_missing_days`. Keduanya hanya menghitung baris riwayat yang lolos filter.

Jika semua produk aktif memenuhi minimum dan setiap tanggal tercatat memiliki baris untuk seluruh produk aktif, `data_ready: true` dan `blocking_code: null`. Jika minimum terpenuhi tetapi panel produk/tanggal belum lengkap, `blocking_code: "INCOMPLETE_HISTORY"`; backend tidak mengisi kekosongan dengan nol. Tanggal tanpa catatan untuk semua produk tetap dihilangkan. Jika tidak ada produk aktif, `data_ready: false`, `blocking_code: "NO_ACTIVE_PRODUCTS"`, dan `products: []`. Endpoint tidak membuat run, tidak mengubah status run lama, dan tidak memanggil AE. Status siap hanya menyatakan kecukupan data menurut aturan backend, bukan ketersediaan AE, kualitas model, atau jaminan prediksi berhasil. POST prediksi memeriksa ulang snapshot terbaru; hasil bisa berubah setelah data atau tanggal usaha berubah.

Error khusus endpoint: `UNAUTHORIZED` (401), `ACCOUNT_INACTIVE` (403), `VALIDATION_FAILED` (400 untuk parameter query). Error umum seperti `RATE_LIMITED` dan `INTERNAL_ERROR` tetap berlaku.

Jika belum ada riwayat, window berakhir hari ini dan `latest_sale_date`/`data_age_days` bernilai `null`. Umur data lebih dari satu hari diberi `note` tentang riwayat lama. `data_fresh` bernilai true hanya bila setiap produk mempunyai data terakhir berumur maksimal satu hari; `operational_ready` = `data_ready && data_fresh`. Ini indikator kualitas input, bukan jaminan akurasi atau ketersediaan AE. Data lama yang lengkap tetap dapat diprediksi untuk evaluasi/demo, dengan peringatan tanggal; pengguna perlu data terbaru untuk keputusan produksi. Nol panel DS dihitung untuk kecukupan input model; penanda asumsi tetap tersedia pada penjualan. Tanggal lama tidak digeser dan kecukupan jumlah data tidak menjamin relevansi operasional.

Field tambahan readiness per produk: `data_fresh`, `data_age_days`, `observed_days`, `inferred_zero_days`, dan `missing_product_dates`. `recorded_days` tetap termasuk nol asumsi DS. Pada level utama, `missing_entries_count` memuat jumlah seluruh pasangan yang hilang dan `missing_entries` memuat maksimal 50 `{product_id, product_name, sale_date}` untuk diperbaiki. Kekurangan terhadap minimum (`missing_days`) tetap berbeda dari kekosongan panel (`missing_product_dates`).

### POST `/api/v1/predictions`

Minta prediksi untuk besok (WITA) bagi semua produk aktif. Akses: JWT. Prioritas: M3.

Respons 201: Prediksi berhasil; angka dan penjelasan tersimpan. Field tambahan `data_quality` memuat `data_fresh`, `operational_ready`, `observed_entries`, `inferred_zero_entries`, dan `note` dari snapshot saat request; run lama tanpa metadata ini mengembalikan null. Angka usia/kualitas pada riwayat adalah keadaan saat request, bukan dihitung ulang saat dibaca. Jika data lama, teks explanation juga diawali peringatan tanggal, termasuk ketika penjelasan AE berhasil.

`INCOMPLETE_HISTORY` (400) terjadi sebelum run dibuat atau AE dipanggil; details berisi maksimal 50 pasangan produk/tanggal, jumlah penuh di meta.missing_entries_count. Lengkapi input dengan angka sebenarnya, termasuk nol yang benar-benar tercatat. Produksi tetap boleh null.

```json
{
  "success": true,
  "data": {
    "id": "5b0d7c1e-2f4a-4e3b-9a61-7c2d9e8f1a30",
    "status": "succeeded",
    "target_date": "2026-11-22",
    "history_start_date": "2026-09-27",
    "history_end_date": "2026-11-21",
    "data_age_days": 0,
    "note": null,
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

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 NO_ACTIVE_PRODUCTS`, `400 INSUFFICIENT_HISTORY`, `400 INCOMPLETE_HISTORY`, `409 PREDICTION_IN_PROGRESS`, `502 AI_BAD_RESPONSE`, `503 AI_UNAVAILABLE`, `504 AI_TIMEOUT`

- Tanpa body. Tanggal target dan daftar produk ditentukan back-end, sesuai keputusan tim: tanpa pilihan produk atau tanggal.
- Header Idempotency-Key (UUID) opsional. Key milik owner yang sama dan sudah selesai mengembalikan run tersimpan dengan status 200 tanpa memanggil AI lagi; key/run yang masih processing menghasilkan 409. Run failed juga dapat diputar ulang sebagai data run berstatus failed.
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
    "data_age_days": 0,
    "note": null,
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
    "observed_entries": 87,
    "inferred_zero_entries": 0,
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
- production_completeness_percent = production_recorded_entries / recorded_entries x 100, null bila tidak ada baris penjualan. `completeness_percent = observed_entries / expected_entries x 100`, dengan expected_entries = produk dalam cakupan x hari kalender. `observed_entries = recorded_entries - inferred_zero_entries`; pembagi nol menghasilkan null.
- Nilai uang dan total_sold tetap dihitung dari seluruh penjualan aktual walau produksi kosong. Frontend menampilkan null sebagai “Belum tersedia”, bukan 0.
- Tanggal tanpa catatan tetap kosong. Nol panel DS tetap terlihat sebagai nol dalam tren, tetapi tidak dihitung sebagai observasi pada completeness_percent. `GET /sales` menyediakan is_inferred_zero untuk membedakannya.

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

Nol asumsi DS (`is_inferred_zero=true`) tidak menjadi aktual MAE/MAPE. Penjualan nol yang benar-benar dicatat tetap masuk MAE dan dikecualikan dari MAPE.

### GET `/api/v1/dashboard/insights`

JWT. Query sama dengan dashboard: `date_from`, `date_to`, `product_id` opsional. Tanpa tanggal memakai 30 hari terakhir. Sejak v1.4.1 temuan dikembalikan bila periodenya beririsan dengan filter dan produknya cocok (item tanpa produk berlaku umum). Bila tidak ada yang beririsan, backend mengembalikan temuan terbaru untuk produk tersebut dan `note` menyebut periodenya. Setiap item selalu membawa `period_start` dan `period_end` sendiri; tampilkan periode itu, bukan periode filter.

Respons 200: `data = {dataset_version, generated_at, items, note}`. Setiap item mempunyai `id`, `title`, `description`, `category`, `period_start`, `period_end`, `product_ids`. Category salah satu `tren`, `sisa`, `produk`, `lainnya`.

File bawaan `backend/data/insights.json` berisi ringkasan DS Juni-Oktober 2026 sesuai cakupan AE: Strudel 862, Nugget 91, Cake 104, serta keterangan produksi harian belum tersedia. Filter apa pun yang beririsan dengan Juni s.d. Oktober 2026 menampilkannya tanpa note. Angka tersebut adalah ringkasan dataset historis, bukan angka hasil filter harian saat ini.

`product_names` pada file dihubungkan ke UUID master; respons API tetap memakai `product_ids`. `INSIGHTS_FILE` dapat mengganti sumber. Bila sumber tidak valid/tidak ditemukan: dataset_version dan generated_at null, items kosong, note menjelaskan data belum tersedia. Bila sumber valid tetapi tidak ada temuan untuk produk yang dipilih: metadata sumber tetap ada, items kosong, note terisi.

Kode error: `401 UNAUTHORIZED`, `403 ACCOUNT_INACTIVE`, `400 VALIDATION_FAILED`. Struktur file DS dijelaskan pada bagian 6.

### GET `/api/v1/dashboard/last-update`

Data terakhir yang tercatat dan prediksi terakhir, untuk footer aplikasi. Akses: JWT. Prioritas: M3.

Respons 200: Aktivitas terakhir.

```json
{
  "success": true,
  "data": {
    "first_sale_date": "2026-06-01",
    "last_sale_date": "2026-11-21",
    "total_entries": 400,
    "available_period": { "from": "2026-06-01", "to": "2026-11-21" },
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

- Hanya data actual dihitung. Database tanpa penjualan menghasilkan tanggal null, total_entries 0, available_period dengan from/to null. last_prediction null jika belum ada run. Endpoint juga memulihkan run processing yang melewati batas, tanpa memanggil AE.
- Rentang tersedia membantu UI menawarkan periode data. Filter eksplisit dashboard tidak diganti otomatis.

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

- Paket AE commit `3d736b9` sudah mengimplementasikan assistant berbasis dokumen dan Gemini. Kode tersedia tidak membuktikan deployment atau key sudah berfungsi; integrasi publik masih perlu diuji.
- `other` digunakan untuk pesan ambigu/di luar lingkup SPK Bananettes. Perilaku yang harus dipenuhi AE sebelum diaktifkan: minta klarifikasi atau arahkan ke penjualan, prediksi, dan panduan; jangan menjawab pengetahuan umum bebas atau mengarang data usaha.
- Backend membentuk konteks dari database dalam satu snapshot read-only: prediksi terakhir berstatus succeeded beserta item/satuan snapshot, serta ringkasan 30 hari yang berakhir pada penjualan aktual terakhir (tidak termasuk tanggal masa depan/synthetic). Periode historis selalu disebutkan. Body klien hanya menerima message/intent; context dari klien ditolak. Intent system_guide tidak memerlukan query data bisnis.
- Bila data terkait intent sales/prediction tidak tersedia, backend mengirim context kosong untuk guard AE. Tanpa intent, konteks parsial membawa bagian yang tidak tersedia sebagai null. Jika jawaban AE mengacu ke data sales/prediction yang tidak ada, backend mengembalikan pemberitahuan data belum tersedia tanpa angka atau sumber rekaan.
- Konteks dibatasi utuh maksimal 3.500 karakter menurut JSON berindentasi satu spasi, agar tidak terpotong batas 4.000 karakter AE. Maksimal 20 rincian produk per bagian; products_truncated/items_truncated menandai batas query, omitted_product_entries menandai rincian tambahan yang dilepas untuk ukuran. Total dan periode tidak berubah. Data produksi/waste yang tidak lengkap tetap null.
- Backend memvalidasi answer nonkosong maksimal 10.000 karakter, intent yang diizinkan, maksimal 20 sources (title 1–300 karakter dan type 1–50 karakter), serta navigation null atau route yang diizinkan. Route: /prediksi, /dashboard, /data-penjualan, /riwayat-prediksi, /panduan. label wajib nonkosong maksimal 100 karakter; field tambahan dalam navigation tidak diteruskan. Validasi bentuk respons bukan validasi kebenaran isi jawaban.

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

Contoh array history di bawah dipersingkat untuk memperlihatkan bentuk satu baris. Runtime mengirim seluruh riwayat produk aktif dalam window.

`history[].quantity_produced` dan `history[].waste_quantity` dapat null. Penjualan aktual tetap dikirim dan dihitung untuk syarat minimum riwayat walau produksi tidak diketahui. Tidak ada imputasi produksi, tanggal baru, atau produksi dummy. Panel DS dapat berisi nol asumsi untuk produk yang tidak tercatat pada tanggal yang tersedia, sesuai baseline AE. Envelope contract_version tetap `"1"`; kerangka schema AE yang diserahkan menerima nullable, tetapi integrasi layanan nyata tetap perlu diuji. Payload forecast juga membawa reference_date, latest_sale_date, data_age_days, data_quality, serta history[].is_inferred_zero sebagai metadata snapshot. Skema AE yang diperiksa mengabaikan field tambahan ini; kebijakan kelengkapan/kesegaran ditegakkan atau ditandai di backend. Pemaknaan angka nol tidak diserahkan pada marker tambahan yang belum dibaca model.

`predicted_demand` adalah prediksi penjualan/permintaan; `recommended_quantity` adalah rekomendasi produksi dari aturan AE, disimpan bersama recommendation_rule_version. Paket AE yang diperiksa menggunakan `rule-round-v1` (pembulatan terdekat, 0,5 ke atas); backend menyimpan hasilnya tanpa menghitung ulang buffer. `model_version` dapat menunjukkan LightGBM, baseline cadangan, atau gabungan. Pemeriksaan live dapat mensyaratkan model tertentu lewat AE_EXPECTED_MODEL_VERSION. POST /predictions tetap tanpa body; penambahan input operasional memerlukan kontrak berikutnya.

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

Array recent_7_days pada contoh dipersingkat menjadi satu produk. Runtime memuat setiap produk aktif; konteks tidak memuat data_age_days atau note.

`recent_7_days` memuat recorded_days dan production_recorded_days. avg_sold dirata-ratakan atas tanggal tercatat. avg_waste hanya tersedia jika setiap baris tercatat dalam tujuh hari kalender terakhir yang berakhir di history_window.end_date memiliki produksi; bila parsial/tidak tersedia nilainya null. AE tidak boleh menyimpulkan “sisa nol” atau penurunan waste dari null, dan tidak boleh mengarang alasan dari data produksi yang tidak tersedia. Keduanya null bila tidak ada baris.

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

### POST /v1/assistant/chat (tambahan)

Request backend ke AE, dengan header autentikasi dan request ID yang sama:

```json
{"contract_version":"1","message":"Bagaimana mengunggah penjualan?","intent":"system_guide","context":{}}
```

`intent` opsional. Contoh context kosong di atas khusus panduan. Untuk sales/prediction atau intent yang tidak diberikan, backend membangun latest_prediction dan sales_summary seperti bagian endpoint chat. Tidak ada retry chat; timeout mengikuti forecastTimeout dan total anggaran waktu. Respons AE berupa objek answer, intent, sources, navigation tanpa envelope success/data; backend membungkusnya untuk FE. Lihat batasan dan status kesiapan pada endpoint chat FE di atas.

## 6. Kontrak format data dengan DS

Template operasional:

```csv
tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi
2026-10-01,Banana Strudel,3,210000,
```

Format DS lengkap:

```csv
tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga
2026-10-01,Banana Strudel Choco Cheese,Reguler,3,210000
```

Contoh CSV hanya ilustrasi. Dataset DS asli mempunyai 487 baris, 130 tanggal Juni-Oktober. Pemetaan AE menghasilkan 390 baris (209 rekap teramati + 181 nol asumsi); 106 baris sumber dikecualikan. Nilai unit mengikuti dataset, tanpa konversi half/box. Jangan memakai ekspor parsial sebagai dataset lengkap hari buka. File operasional/rekap lain memakai template biasa agar tidak membentuk nol asumsi.

Waste bulanan menjadi analisis pendukung, tidak diubah menjadi waste harian. Jumlah produksi historis tidak diestimasi dari penjualan. Respons impor menjelaskan jumlah dan nilai yang masuk/dikecualikan; hasilnya bukan seluruh omzet toko.

| Field file insights | Tipe / aturan |
|---|---|
| dataset_version | string wajib |
| generated_at | timestamp ISO wajib |
| items | array, id setiap item unik |
| id | string wajib |
| title / description | string wajib, maksimal 80 / 300 karakter |
| category | tren, sisa, produk, lainnya |
| period_start / period_end | tanggal valid, awal tidak melewati akhir agar item ditampilkan |
| product_ids / product_names | pilih tepat satu; UUID array (boleh kosong = umum), atau nama master array nonkosong |

Contoh satu temuan bawaan yang terverifikasi:

```json
{
  "dataset_version": "ds-jun-oct-2026-ae-baseline-mean7-v0",
  "generated_at": "2026-12-03T06:00:00+08:00",
  "items": [
    {
      "id": "ds-strudel-2026",
      "title": "Strudel paling banyak terjual pada data historis",
      "description": "Juni–Oktober 2026 mencatat 862 unit Strudel reguler sesuai pengelompokan AE. Jumlah mengikuti satuan pada dataset; varian half belum dikonversi menjadi ukuran penuh.",
      "category": "produk",
      "period_start": "2026-06-01",
      "period_end": "2026-10-31",
      "product_names": [
        "Banana Strudel"
      ]
    }
  ]
}
```

Database lama dapat masih memakai UUID acak sampai `npm run data:uji -- --reset-operasional` dijalankan. product_names dipakai untuk file bawaan agar pemetaan tidak bergantung pada UUID; API mengembalikan product_ids yang ditemukan.

## 7. Template penjelasan cadangan

```text
Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk {hari_tanggal_target}: {daftar_produk}. Angka dihitung dari data penjualan {tanggal_awal} sampai {tanggal_akhir}.
```

Contoh:

```text
Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk Minggu, 22 November 2026: Banana Strudel 50 pcs, Banana Nugget 35 pcs, dan Banana Cake 20 pcs. Angka dihitung dari data penjualan 27 September sampai 21 November 2026.
```

## 8. Perubahan v1.4 dan database

- Lima tabel bisnis aktif: users, products, daily_sales, prediction_runs, prediction_items.
- Log lama di backend_archive.sales_imports. import_id tetap UUID kelompok; unggahan baru tidak membuat lifecycle log.
- Produksi nullable tetap dipertahankan. is_inferred_zero membedakan nol asumsi dari observasi; field hanya baca. PATCH valid membuat flag false.
- Default minimum 7 tanggal, window diakhiri data terbaru; umur data dijelaskan. Environment lama dapat mengubah default.
- Insights bawaan dan rentang tanggal tersedia mendukung diagnosis tampilan kosong.
- Evaluasi dan kelengkapan observasi mengecualikan nol asumsi.
- Semua 25 endpoint tetap menggunakan /api/v1. health version 1.4.0 tidak mengganti prefix API.

Kode error lengkap: [kode_error.json](kode_error.json). Postman: [koleksi v1.4](Bananettes_SPK_v1.4.postman_collection.json). Migrasi: backend/migrations/1764633600007_simplify-backend.js. SQL baseline v1.2 tetap diperlukan oleh riwayat migrasi dan tidak diganti manual.

## 9. Status integrasi dan deployment

Dokumen menjadi acuan kode v1.4. Status penerapan dicatat terpisah di [README backend](../../backend/README.md#staging-dan-deployment): log operator 3 Desember 2026 mencatat migrasi/deploy v1.4 berhasil dan 22 smoke test lulus; catatan 4 Desember memuat hasil impor/dashboard. Ini bukti bertanggal, bukan pemeriksaan langsung layanan. Catatan 8 Desember 2026 memuat deploy revisi integrasi (22 smoke test lulus) dan uji AE live: forecast lulus, explanation masih HTTP 503 dari sisi AE. Tanggal, satuan, dan angka contoh UI tidak menjadi data operasional otomatis.

Plan awal memakai Render untuk backend dan Hugging Face Spaces untuk AE. Yang digunakan tim adalah backend di Vercel dan AE di Render. Backend dipindah ke Vercel pada 25 November karena verifikasi kartu akun Render ditolak, lalu di-deploy lewat CLI. Catat ini sebagai perubahan keputusan hosting, bukan klaim Render pasti berbayar.

Batas upload backend 4 MiB, dan validasi FE sudah diselaraskan ke 4 MiB.

## 10. Revisi v1.4.1 (12 Desember 2026)

Tindak lanjut audit akhir backend. Tidak ada endpoint, field respons, atau tabel baru, dan tidak ada migrasi.

- Insights: temuan yang beririsan dengan filter, atau temuan terbaru beserta `note` bila tidak ada yang beririsan (lihat endpoint insights).
- ID tiga produk master baku di semua lingkungan (bagian awal dokumen). Seed baru langsung memakai ID ini; database lama diseragamkan saat data operasional di-reset.
- Login: hanya percobaan gagal yang dihitung batas 5 kali per 15 menit.
- Akun: tabel users boleh berisi dua akun tanpa peran, yaitu pemilik dan tim penguji, dengan hak akses sama. Data yang dibuat akun tim dapat dibersihkan berdasarkan `created_by` dan `requested_by`.
- Backend memanggil `GET /health` milik AE tanpa menunggu saat `GET /dashboard/last-update` atau `GET /predictions/readiness` dipanggil, paling sering sekali per 10 menit per instance, hanya bila `AE_BASE_URL` HTTPS. Respons kedua endpoint tidak berubah.
- `GET /health` mengembalikan versi `1.4.1`.
