# Frontend Bananettes

[Kembali ke panduan proyek](../README.md) · [Panduan backend](../backend/README.md) · [Kontrak API](../docs/Kontrak_API.md) · [Panduan Penggunaan (PDF)](../docs/Panduan_Penggunaan_Bananettes.pdf)

Antarmuka pemilik usaha untuk sistem pendukung keputusan produksi Bananettes. Pemilik mencatat penjualan, melihat dashboard, meminta prediksi jumlah produksi besok, membuka riwayat prediksi, dan bertanya ke Asisten AI. Semua data diambil dari backend REST API; frontend tidak pernah memanggil layanan AI secara langsung.

Aplikasi online: **https://bananettes-spk.vercel.app** (akun demo diberikan melalui kanal terbatas).

## Daftar isi

1. [Status implementasi](#status-implementasi)
2. [Teknologi](#teknologi)
3. [Menjalankan frontend lokal](#menjalankan-frontend-lokal)
4. [Struktur folder](#struktur-folder)
5. [Routing dan proteksi halaman](#routing-dan-proteksi-halaman)
6. [Login dan sesi](#login-dan-sesi)
7. [Pemanggilan API dan penanganan error](#pemanggilan-api-dan-penanganan-error)
8. [Rincian setiap halaman](#rincian-setiap-halaman)
9. [Gaya tampilan](#gaya-tampilan)
10. [Tanggal, zona waktu, dan format angka](#tanggal-zona-waktu-dan-format-angka)
11. [Cara mengubah atau menambah fitur](#cara-mengubah-atau-menambah-fitur)
12. [Uji manual sebelum membuat pull request](#uji-manual-sebelum-membuat-pull-request)
13. [Deployment dan CI](#deployment-dan-ci)
14. [Masalah yang sering muncul](#masalah-yang-sering-muncul)
15. [Keterbatasan yang diketahui](#keterbatasan-yang-diketahui)

## Status implementasi

Seluruh halaman utama sudah terhubung ke backend staging v1.5.0 dan berjalan di Vercel.

| Halaman | Rute | Fungsi utama | Endpoint backend |
|---|---|---|---|
| Login | `/login` | Masuk dengan email dan kata sandi | `POST /auth/login`, `GET /auth/me` |
| Dashboard | `/` | Ringkasan, tren penjualan, produk terlaris, sisa produksi, evaluasi prediksi vs aktual, temuan DS | `GET /products`, `GET /dashboard/*` (7 endpoint) |
| Data Penjualan | `/data-penjualan` | Input harian (Mode Cepat), ubah, hapus, unduh template, impor CSV/XLSX | `GET /products`, `GET/POST /sales`, `PATCH/DELETE /sales/{id}`, `GET /sales/template`, `POST /sales/imports` |
| Prediksi | `/prediksi` | Cek kesiapan data, minta prediksi besok, rekomendasi 3 produk, status laku, penjelasan | `GET /predictions/readiness`, `POST /predictions`, `GET /predictions`, `GET /predictions/{id}` |
| Riwayat | `/riwayat` | Daftar dan detail prediksi lama dari database | `GET /predictions`, `GET /predictions/{id}` |
| Asisten AI | `/asisten-ai` | Tanya jawab, chip sumber, tombol navigasi | `POST /assistant/chat` |

Pemeriksaan terakhir (17 Desember 2026, commit `1db5b54`): `npm run lint` tanpa error dan `npm run build` berhasil. Pengujian fungsi dilakukan manual di browser laptop dan lebar ponsel 390px terhadap backend staging; ringkasan skenarionya ada di Project Brief bagian 5. Belum ada tes otomatis frontend.

## Teknologi

| Bagian | Library | Versi di `package.json` |
|---|---|---|
| UI | React, React DOM | ^19.3 |
| Bundler dan dev server | Vite, `@vitejs/plugin-react` | ^8.3 |
| Routing | React Router (`react-router-dom`) | ^7.18 |
| HTTP | Axios | 1.21.1 (dikunci) |
| Gaya | Tailwind CSS v4 lewat `@tailwindcss/vite` | ^4.3 |
| Grafik | Recharts | ^3.11 |
| Ikon | Lucide React | ^1.78 |
| Pemeriksa kode | ESLint 10 dengan aturan React Hooks dan React Refresh | ^10.14 |

Font Epilogue (judul dan angka) serta Plus Jakarta Sans (teks) dimuat dari Google Fonts di `index.html`.

## Menjalankan frontend lokal

Gunakan Node.js **22.13+** agar sama dengan backend. Dari root repository:

```sh
cd frontend
npm ci
cp -n .env.example .env
npm run dev
```

`cp -n` untuk macOS/Linux dan tidak menimpa `.env` yang sudah ada. Di Windows, salin berkas lewat editor. Buka alamat yang dicetak Vite, biasanya `http://localhost:5173`.

### Variabel lingkungan

| Variabel | Contoh | Fungsi |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:3000/api/v1` | Alamat REST API. Bila kosong, memakai `http://localhost:3000/api/v1` |
| `VITE_ENABLE_AI_ASSISTANT` | `true` | Isi `false` untuk menyembunyikan menu dan rute Asisten AI. Nilai lain menampilkannya |

Pilihan tujuan API:

| Tujuan | `VITE_API_BASE_URL` | Kapan dipakai |
|---|---|---|
| Backend lokal | `http://localhost:3000/api/v1` | Mengubah backend juga. Ikuti [cara menjalankan backend](../backend/README.md#mencoba-backend-di-laptop) |
| Backend staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` | Hanya mengerjakan frontend. Data staging dipakai bersama, jadi hindari menghapus data milik akun pemilik |

Catatan penting:

- Restart `npm run dev` setiap kali `.env` berubah; Vite membaca variabel hanya saat start.
- Bila Vite memakai port lain (misalnya 5174), tambahkan alamat itu ke `CORS_ORIGIN` backend, dipisah koma.
- Variabel berawalan `VITE_` ikut terbundel dan bisa dibaca siapa pun. Jangan menaruh database URL, JWT secret, atau API key layanan AI di frontend.

### Perintah

Jalankan dari folder `frontend`:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server Vite dengan hot reload |
| `npm run lint` | ESLint untuk seluruh berkas `.js` dan `.jsx` (folder `dist` diabaikan) |
| `npm run build` | Bundle produksi ke `dist/` |
| `npm run preview` | Menjalankan hasil `dist/` secara lokal, untuk memeriksa build sebelum deploy |

Saat build muncul peringatan "Some chunks are larger than 500 kB". Itu peringatan ukuran bundle (sekitar 1 MB JavaScript sebelum gzip, terutama dari Recharts), bukan error.

## Struktur folder

```text
frontend/
├── index.html              # judul halaman, favicon, font Google
├── vite.config.js          # plugin React dan Tailwind
├── eslint.config.js
├── vercel.json             # semua rute diarahkan ke index.html (SPA)
├── .env.example
├── public/                 # favicon.svg, icons.svg
└── src/
    ├── main.jsx            # titik masuk, StrictMode
    ├── App.jsx             # daftar rute
    ├── index.css           # token warna, font, kelas tipografi
    ├── assets/             # logo Bananettes
    ├── context/
    │   └── AuthContext.jsx       # AuthProvider, useAuth, ProtectedRoute
    ├── services/                 # satu berkas per kelompok endpoint
    │   ├── axiosClient.js        # instance Axios, token, normalisasi error
    │   ├── authService.js        # login, profil
    │   ├── productService.js     # daftar produk
    │   ├── salesService.js       # CRUD penjualan, template, impor
    │   ├── dashboardService.js   # 7 endpoint dashboard
    │   ├── predictionService.js  # kesiapan, buat, daftar, detail prediksi
    │   └── assistantService.js   # chat asisten
    ├── constants/
    │   ├── products.js           # 3 produk cadangan (UUID tetap dari backend)
    │   ├── productColors.js      # warna dan urutan tampil produk
    │   └── errorCodes.js         # kode error dan pesan bahasa Indonesia
    ├── utils/
    │   ├── formatters.js         # tanggal WITA, rupiah, angka, preset periode
    │   ├── predictionFormat.js   # label dan warna status laku, persen peluang
    │   ├── predictionEvents.js   # event browser "prediksi diperbarui"
    │   └── assistantNavigation.js # peta rute dari asisten ke rute aplikasi
    ├── pages/                    # satu berkas per halaman
    └── components/
        ├── layout/       # MainLayout (header, menu, footer), LogoutConfirmModal
        ├── dashboard/    # hero, filter, grafik tren, sisa, evaluasi, produk terlaris, temuan DS
        ├── sales/        # form Mode Cepat, kartu impor, tabel riwayat, modal ubah dan hapus, validasi
        ├── prediction/   # kartu kesiapan dan tombol, hasil prediksi, banner error
        ├── history/      # kartu ringkasan, daftar riwayat, panel detail
        └── assistant/    # gelembung pesan, kotak input, contoh pertanyaan
```

Aturan pembagian kode:

- **Halaman** (`pages/`) memegang state dan memanggil service. Komponen menerima data lewat props dan mengirim aksi lewat callback (`onCreated`, `onImported`, `onSelectProduct`, dan sejenisnya).
- **Service** (`services/`) satu-satunya tempat memanggil API. Komponen tidak mengimpor `axiosClient` langsung, kecuali `MainLayout` untuk footer.
- **Teks error** diambil dari `constants/errorCodes.js`, jangan ditulis ulang di komponen.

## Routing dan proteksi halaman

Rute ada di `src/App.jsx`:

- `/login` bisa dibuka tanpa login. Bila pengguna sudah login, halaman ini langsung mengarahkan ke tujuan sebelumnya.
- Rute lain dibungkus `ProtectedRoute` lalu `MainLayout`. Tanpa token, pengguna diarahkan ke `/login` dan alamat asal disimpan di `location.state.from`.
- Alamat yang tidak dikenal diarahkan ke `/`.
- Rute `/asisten-ai` hanya didaftarkan bila `VITE_ENABLE_AI_ASSISTANT` bukan `false`; menu di `MainLayout` mengikuti aturan yang sama.

Setelah login, `LoginPage` mengarahkan ke parameter `redirect` atau `state.from`. Hanya path internal yang diterima (harus diawali `/` dan bukan `//`), sehingga tautan login tidak bisa dipakai untuk mengalihkan ke situs lain.

`vercel.json` mengarahkan semua alamat ke `index.html`, sehingga rute seperti `/prediksi` tetap terbuka saat di-refresh di Vercel.

## Login dan sesi

Alur di `LoginPage.jsx` dan `context/AuthContext.jsx`:

1. Pengguna mengisi email dan kata sandi. `POST /auth/login` mengembalikan `access_token` dan data pengguna.
2. `login()` menyimpan token di `localStorage` dengan kunci `bananettes_token`, dan profil (`id`, `full_name`, `email`, `is_active`) di `bananettes_user`.
3. Saat aplikasi dibuka ulang dan token masih ada, `AuthProvider` memanggil `GET /auth/me` untuk menyegarkan profil. Bila jawabannya `UNAUTHORIZED` atau `ACCOUNT_INACTIVE`, sesi dihapus. Bila gagal karena jaringan, sesi lokal dipertahankan.
4. Token berlaku 1 jam dan tidak ada refresh token. Respons `UNAUTHORIZED` dari endpoint mana pun menghapus token dan membuka `/login?reason=expired&redirect=<halaman asal>`. `ACCOUNT_INACTIVE` membuka `/login?reason=inactive`. Halaman login menampilkan pesan sesuai `reason`.
5. Login gagal berulang dibatasi backend (5 kali per 15 menit). Respons `RATE_LIMITED` membawa `Retry-After`, dan tombol masuk dikunci dengan hitung mundur.
6. Logout memakai modal konfirmasi (`LogoutConfirmModal`, bisa ditutup dengan Esc). Backend tidak punya endpoint logout, jadi logout cukup menghapus token di browser.

Pakai `useAuth()` untuk membaca `user`, `isAuthenticated`, `login`, dan `logout`. Jangan membaca `localStorage` langsung di komponen.

## Pemanggilan API dan penanganan error

### axiosClient

`services/axiosClient.js` membuat satu instance Axios:

- `baseURL` dari `VITE_API_BASE_URL`, batas waktu bawaan 15 detik.
- Interceptor request menambahkan `Authorization: Bearer <token>` bila token ada.
- Interceptor response mengubah semua error menjadi satu bentuk objek, sehingga komponen tidak perlu membaca struktur Axios:

```js
{
  status,          // HTTP status, null bila tidak ada respons
  code,            // misalnya 'VALIDATION_FAILED', 'NETWORK_ERROR'
  message,         // pesan backend, atau pesan dari errorCodes.js
  details,         // array detail per kolom/baris dari backend
  meta,            // meta respons backend
  retryAfter,      // detik, khusus RATE_LIMITED
  requestId,       // dari meta.request_id atau header X-Request-Id
  predictionRunId, // khusus error prediksi
  importId,        // khusus error impor
  raw,             // error Axios asli, untuk debugging
}
```

Tanpa respons server, `code` menjadi `NETWORK_ERROR`, atau `AI_TIMEOUT` bila request melewati batas waktu. Respons tanpa kode menjadi `INTERNAL_ERROR`.

Batas waktu khusus:

| Request | Batas waktu | Alasan |
|---|---|---|
| Umum | 15 detik | Bawaan `axiosClient` |
| `POST /predictions` | 105 detik | Backend paling lama 90 detik (forecast 30 detik dan 1 kali ulang, penjelasan 20 detik); layanan AI di Render bisa butuh sekitar 1 menit untuk bangun dari mode tidur |
| `POST /assistant/chat` | 100 detik | Alasan yang sama |

### Format respons backend

Respons sukses berbentuk `{ success: true, data, meta }`, gagal berbentuk `{ success: false, error: { code, message, details }, meta }`. Service mengembalikan `response.data.data`; untuk daftar berhalaman, service mengembalikan `{ items, meta }` dengan `meta.page`, `meta.limit`, dan `meta.total`.

Field uang dan desimal dari backend berupa string (misalnya `"660000.00"`), jadi ubah dengan `toSafeNumber()` sebelum dihitung. Detail lengkap ada di [Kontrak API](../docs/Kontrak_API.md).

### Kode error yang ditangani khusus di UI

| Kode | Muncul di | Perilaku UI |
|---|---|---|
| `UNAUTHORIZED` | Semua endpoint terproteksi | Token dihapus, pindah ke login dengan `reason=expired` |
| `ACCOUNT_INACTIVE` | Login, `/auth/me` | Token dihapus, pindah ke login dengan `reason=inactive` |
| `INVALID_CREDENTIALS` | Login | Pesan di form login |
| `RATE_LIMITED` | Login | Tombol dikunci sesuai `Retry-After` |
| `VALIDATION_FAILED` | Form penjualan, filter tanggal | Pesan per kolom dari `details[].field` |
| `DUPLICATE_SALE` | Tambah atau ubah penjualan | Tombol "Ubah Data yang Sudah Ada" memakai `details[0].existing_id` |
| `IMPORT_VALIDATION_FAILED`, `IMPORT_EMPTY_FILE`, `IMPORT_TOO_MANY_ROWS`, `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE` | Impor | Kotak "File belum dapat diunggah" berisi daftar baris dan kolom bermasalah |
| `INSUFFICIENT_HISTORY`, `INCOMPLETE_HISTORY`, `NO_ACTIVE_PRODUCTS` | Prediksi | Banner berisi produk dan tanggal yang perlu dilengkapi |
| `PREDICTION_IN_PROGRESS` | Prediksi | Mulai polling status run setiap 5 detik |
| `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_BAD_RESPONSE` | Prediksi, asisten | Pesan gagal dan tombol coba lagi; tidak ada angka buatan |
| `EXPLANATION_*` | Hasil prediksi | Angka tetap tampil, penjelasan diganti "Penjelasan Otomatis" |
| `NETWORK_ERROR` | Semua | Dashboard menampilkan banner "Koneksi ke server terputus" dan tombol muat ulang |

Daftar lengkap kode dan pesannya ada di `constants/errorCodes.js`, dan daftar resmi backend di [kode_error.json](../docs/data/kode_error.json). Saat backend menambah kode baru, tambahkan juga di `errorCodes.js` agar pesannya berbahasa Indonesia.

Selain validasi backend, service memeriksa rentang tanggal sebelum request: tanggal awal tidak boleh setelah tanggal akhir dan rentang maksimal 366 hari. Pelanggaran dilempar sebagai `VALIDATION_FAILED` tanpa memanggil API.

## Rincian setiap halaman

### Layout utama (`components/layout/MainLayout.jsx`)

- Header dengan logo, nama pengguna, menu, dan tombol keluar. Di ponsel, menu pindah ke navigasi bawah.
- Footer menampilkan waktu data terakhir dan prediksi terakhir dari `GET /dashboard/last-update`, dimuat ulang setiap pindah halaman.
- Footer juga mendengarkan event browser `bananettes:prediction-updated`. Halaman Prediksi mengirim event ini lewat `dispatchPredictionUpdated()` setelah prediksi selesai, sehingga waktu "Prediksi terakhir" langsung berubah tanpa refresh.

### Dashboard (`pages/DashboardPage.jsx`)

- Filter: produk (semua atau satu produk) dan periode `7 Hari Terakhir` (bawaan), `14 Hari Terakhir`, `30 Hari Terakhir`, atau `Rentang Kustom`. Preset dihitung sampai hari ini (WITA).
- Enam bagian dimuat bersamaan dengan `Promise.allSettled`, sehingga satu bagian gagal tidak membuat bagian lain kosong. Tiap bagian punya state `{ loading, data, error }` sendiri.

| Bagian | Komponen | Endpoint |
|---|---|---|
| Ringkasan | `DashboardHero` | `/dashboard/summary` |
| Tren penjualan | `SalesTrendChart` | `/dashboard/sales-trend` |
| Sisa produksi | `WasteChart` | `/dashboard/waste` |
| Produk terlaris | `TopProductsSection` | `/dashboard/top-products` |
| Prediksi vs aktual | `PredictionEvaluationChart` | `/dashboard/prediction-evaluation` |
| Temuan DS | `InsightsSection` | `/dashboard/insights` |

- Bila periode tidak berisi data (`recorded_entries` bernilai 0), tampil petunjuk dan tombol lompat ke data terakhir. Tombol ini memilih 30 hari yang berakhir di `last_sale_date`. Fitur ini penting karena dataset DS berakhir 31 Oktober 2026, sehingga periode bawaan 7 hari terakhir biasanya kosong.
- Grafik sisa produksi hanya terisi bila jumlah produksi pernah diisi. Evaluasi prediksi hanya terisi bila ada prediksi dan penjualan aktual pada tanggal yang sama.

### Data Penjualan (`pages/SalesDataPage.jsx`)

Desktop menampilkan form dan kartu impor berdampingan; ponsel memakai dua tab, "manual" dan "impor".

**Form Mode Cepat** (`SalesManualForm.jsx`, aturan di `salesValidation.js`):

| Kolom | Aturan |
|---|---|
| Tanggal transaksi | Wajib, format `YYYY-MM-DD`, tidak boleh setelah hari ini (WITA) |
| Produk | Wajib, dari `GET /products` (cadangan: `constants/products.js`) |
| Jumlah produksi | Opsional, bilangan bulat ≥ 0 |
| Jumlah terjual | Wajib, bilangan bulat ≥ 0, tidak boleh melebihi produksi bila produksi diisi |
| Total harga | Wajib, angka tanpa pemisah ribuan, maksimal 2 desimal (contoh `660000` atau `660000.50`) |

- Bila produksi dan terjual diisi, form menampilkan pratinjau sisa dan persentasenya (`computeWastePreview`).
- Data ganda (produk dan tanggal sama) ditolak backend dengan `DUPLICATE_SALE`. Tombol "Ubah Data yang Sudah Ada" membuka modal ubah bila data lama ada di halaman tabel yang sedang tampil; bila tidak, halaman menggulir ke tabel riwayat.

**Kartu impor** (`SalesBulkImportCard.jsx`):

- Unduh template `.xlsx` atau `.csv` dari `GET /sales/template?format=...`.
- Unggah dengan pilih berkas atau seret-lepas. Diperiksa di browser dulu: hanya `.csv`/`.xlsx`, maksimal 4 MiB. Backend juga membatasi 10.000 baris.
- Format yang diterima: lima kolom DS (`tanggal_transaksi`, `nama_produk`, `kategori_order`, `jumlah_terjual`, `total_harga`) atau template lama dengan `jumlah_produksi`. Impor bersifat semua atau tidak sama sekali: satu baris salah membatalkan seluruh berkas.
- Hasil sukses menampilkan format yang dikenali, jumlah baris tersimpan dari total baris, rentang tanggal, baris nol yang diisi otomatis (`inferred_zero_rows`), catatan backend, dan produk yang dikecualikan (misalnya Promo/Hampers).

**Tabel riwayat** (`SalesHistorySection.jsx`): filter produk dan periode (semua, 7, 14, 30 hari, atau kustom), 20 baris per halaman. Ubah memakai `EditSaleModal`, hapus memakai `DeleteSaleModal`; keduanya bisa ditutup dengan Esc. Produksi atau sisa yang belum diisi tampil sebagai "—", bukan nol. Bila baris terakhir di suatu halaman dihapus, tabel mundur satu halaman.

PATCH hanya mengirim field yang berubah (`product_id`, `sale_date`, `quantity_sold`, `total_amount`, `quantity_produced`). Field produksi yang tidak dikirim tetap; `null` mengosongkannya.

### Prediksi (`pages/PredictionPage.jsx`)

1. Saat dibuka, halaman memuat kesiapan data (`GET /predictions/readiness`) dan prediksi sukses terakhir (`GET /predictions?status=succeeded&limit=1`).
2. `PredictionHeroCard` menampilkan status kesiapan: `data_ready`, produk yang belum siap, catatan umur data bila `data_fresh` atau `operational_ready` bernilai `false`, dan kekurangan riwayat untuk `INCOMPLETE_HISTORY`.
3. Tombol "Minta Prediksi Besok" mengirim `POST /predictions` tanpa body dengan header `Idempotency-Key` (UUID baru setiap klik). Tanggal target dan produk ditentukan backend. Selama proses, tombol dinonaktifkan dan detik berjalan ditampilkan.
4. Bila backend menjawab `processing` atau `PREDICTION_IN_PROGRESS`, halaman memanggil `GET /predictions/{id}` setiap 5 detik, maksimal 26 kali (sekitar 130 detik). Backend sendiri menandai run yang tertahan lebih dari 120 detik sebagai `PROCESSING_TIMEOUT`.
5. `PredictionResultSection` menampilkan per produk:
   - angka rekomendasi produksi (`recommended_quantity`), prediksi permintaan (`predicted_demand`), dan rentangnya (`predicted_lower` sampai `predicted_upper`) bila tersedia,
   - kotak status laku dari `status_laku` (`laku` atau `preorder`) dan bar `peluang_laku` (0 sampai 1, ditampilkan sebagai persen),
   - penjelasan Gemini, atau "Penjelasan Otomatis" bila `explanation.source` bernilai `fallback`.
6. Prediksi lama tanpa `status_laku` (sebelum v1.5.0) tetap tampil, hanya tanpa kotak status laku. `getStatusLakuConfig()` mengembalikan `null` untuk nilai yang tidak dikenal agar UI tidak rusak.

### Riwayat (`pages/HistoryPage.jsx`)

- Filter status (`Berhasil`, `Gagal`, `Memproses`) dan periode tanggal target (semua, 7 atau 30 hari yang berakhir besok, atau kustom), 20 baris per halaman.
- Membuka akordeon memanggil `GET /predictions/{id}` sekali, lalu hasilnya disimpan di `detailCache`. Membuka ulang tidak memanggil API lagi.
- Semua data dibaca dari database; halaman ini tidak pernah memanggil layanan AI.

### Asisten AI (`pages/AssistantPage.jsx`)

- Payload hanya `{ message, intent? }`. `intent` hanya dikirim bila salah satu dari `prediction`, `sales`, `system_guide`, `other`. Field `context` tidak dikirim dari frontend karena backend yang menyusunnya dari database.
- Pesan kosong ditolak dan pesan dibatasi 1.000 karakter.
- Empat contoh pertanyaan siap klik ada di `AssistantQuickPrompts.jsx`.
- Jawaban menampilkan chip `sources` dan tombol navigasi. Rute dari layanan AI dipetakan di `utils/assistantNavigation.js`:

| Rute dari layanan AI | Rute aplikasi |
|---|---|
| `/dashboard` | `/` |
| `/riwayat-prediksi` | `/riwayat` |
| `/prediksi` | `/prediksi` |
| `/data-penjualan` | `/data-penjualan` |

  Rute lain, termasuk `/panduan`, diabaikan dan tombolnya tidak tampil, supaya tidak ada tautan ke halaman 404.
- Pesan yang gagal terkirim bisa dicoba ulang dari gelembung errornya. Percakapan hanya ada di memori halaman: hilang saat refresh dan tidak disimpan di backend.

## Gaya tampilan

Token warna dan font didefinisikan di `src/index.css` dengan `@theme` Tailwind v4, sehingga bisa dipakai sebagai kelas, misalnya `bg-brand-primary` atau `text-text-muted`.

| Token | Nilai | Kegunaan |
|---|---|---|
| `brand-primary` | `#FFC700` | Kuning Bananettes, sorotan |
| `brand-secondary` | `#3D1200` | Cokelat tua, tombol utama dan judul |
| `brand-accent` | `#BC0A0F` | Merah, error dan peringatan |
| `brand-yellow-soft` | `#FFF6D6` | Latar kuning lembut |
| `neutral-bg` | `#F8F8F7` | Latar halaman |
| `neutral-surface` | `#FFFFFF` | Latar kartu |
| `neutral-border` | `#E6E2DC` | Garis kartu |
| `text-primary` | `#23150E` | Teks utama |
| `text-muted` | `#6B5E57` | Teks sekunder |

Kelas tipografi siap pakai: `text-display-metric` (angka besar 40px), `text-heading-1`, `text-heading-2`, `text-heading-3`, `text-body-regular`, `text-body-medium`, `text-label-caption`, dan `editorial-container` (lebar maksimal 1200px). Gunakan kelas ini alih-alih ukuran font baru agar tampilan konsisten.

Warna produk ada di `constants/productColors.js` dan ditentukan dari **nama** produk, bukan urutan atau UUID:

| Produk | Warna titik | Urutan tampil |
|---|---|---|
| Banana Strudel | `#FFC700` | 1 |
| Banana Nugget | `#8B4E33` | 2 |
| Banana Cake | `#BE0D10` | 3 |
| Produk lain | `#6B7280` | sesudahnya, urut abjad |

Pakai `getProductColor()` untuk titik dan garis grafik, `getProductBadgeStyle()` untuk chip (latar lembut dengan teks kontras), dan `sortProductsByDisplayOrder()` setiap kali menampilkan daftar produk.

Warna status laku ada di `utils/predictionFormat.js`: hijau `#1D6B41` untuk "Kemungkinan laku" dan oranye `#8A4A00` untuk "Sebaiknya pre-order".

Ikon memakai Lucide React. Ikon dekoratif diberi `aria-hidden="true"`, dan pesan error memakai `role="alert"`.

Target tampilan: tidak ada geser horizontal pada lebar 390px. Teks panjang seperti nama berkas memakai `[overflow-wrap:anywhere]` atau `truncate`.

## Tanggal, zona waktu, dan format angka

Bananettes beroperasi di Bali, jadi semua tanggal usaha memakai **WITA (`Asia/Makassar`)**, bukan zona waktu browser. Gunakan helper di `utils/formatters.js`:

| Helper | Fungsi |
|---|---|
| `getTodayWitaIso()` | Tanggal hari ini di WITA, format `YYYY-MM-DD` |
| `addDaysIso(iso, n)`, `getDaysBetweenIso(a, b)` | Hitung tanggal tanpa terpengaruh zona waktu browser |
| `formatShortDateWita`, `formatFullDateWita`, `formatDateTimeWita`, `formatTimeWita` | Tampilan tanggal dan jam bahasa Indonesia |
| `formatCompactDateRange`, `formatChartAxisDate` | Label rentang dan sumbu grafik |
| `formatRupiah`, `formatInteger`, `formatDecimal`, `formatPercent` | Angka dengan format Indonesia |
| `toSafeNumber` | Mengubah string angka dari backend menjadi number; `null` bila kosong |
| `DASHBOARD_PERIOD_PRESETS` | Preset 7, 14, 30 hari, dan kustom |

Jangan memakai `new Date().toISOString().slice(0, 10)` untuk tanggal hari ini. Hasilnya UTC dan bisa mundur satu hari pada pagi hari WITA.

## Cara mengubah atau menambah fitur

**Menambah halaman baru**

1. Buat `src/pages/NamaPage.jsx`.
2. Daftarkan rute di `App.jsx` di dalam blok `ProtectedRoute` agar memakai layout dan wajib login.
3. Tambahkan menu di `BASE_NAV_ITEMS` pada `MainLayout.jsx` (label, rute, ikon Lucide).
4. Bila halaman perlu dibuka dari Asisten AI, tambahkan pemetaan rutenya di `utils/assistantNavigation.js`.

**Menambah pemanggilan endpoint**

1. Pastikan endpoint ada di [Kontrak API](../docs/Kontrak_API.md).
2. Tambahkan fungsi di service yang sesuai (atau berkas service baru) memakai `axiosClient`, dan kembalikan `response.data.data`.
3. Di halaman, tangkap error dan baca `err.code` dan `err.message`; jangan membaca `err.response`.
4. Tampilkan tiga keadaan: memuat, gagal (dengan tombol coba lagi), dan data kosong.

**Menambah kode error**: tambahkan di `ERROR_CODES` dan `ERROR_MESSAGES` pada `constants/errorCodes.js`.

**Produk baru**: daftar produk diambil dari `GET /products`, jadi produk aktif baru otomatis muncul di dropdown dengan warna abu-abu. Tambahkan warnanya di `productColors.js` bila perlu. `constants/products.js` hanya cadangan saat API gagal dan memakai UUID tetap yang sama dengan migrasi backend.

## Uji manual sebelum membuat pull request

Belum ada tes otomatis, jadi jalankan pemeriksaan ini terhadap backend lokal atau staging:

- [ ] `npm run lint` tanpa error dan `npm run build` berhasil.
- [ ] Login salah, login kosong, dan login benar; refresh halaman tetap masuk.
- [ ] Buka `/data-penjualan` di jendela tanpa login: diarahkan ke `/login`, lalu kembali ke halaman itu setelah login.
- [ ] Tambah penjualan valid, coba data ganda, angka negatif, dan tanggal besok.
- [ ] Impor template valid dan berkas dengan kolom salah; pastikan pesan baris dan kolom tampil.
- [ ] Dashboard: periode kosong menampilkan petunjuk, tombol lompat ke data terakhir bekerja, filter produk mengubah grafik.
- [ ] Prediksi: klik "Minta Prediksi Besok", tunggu hasil, periksa status laku dan penjelasan, dan footer "Prediksi terakhir" ikut berubah.
- [ ] Riwayat: buka detail prediksi baru dan prediksi lama tanpa status laku.
- [ ] Asisten AI: kirim contoh pertanyaan dan klik tombol navigasi.
- [ ] Semua halaman di lebar 390px tanpa geser horizontal (DevTools, mode perangkat).
- [ ] Tab Network DevTools: tidak ada request ke layanan AI dan tidak ada API key di request.

## Deployment dan CI

Workflow [Frontend CI](../.github/workflows/frontend-ci.yml) berjalan bila ada perubahan di `frontend/`:

| Pemicu | Yang dijalankan |
|---|---|
| Pull request ke `main` | `npm ci`, `npm run lint`, `npm run build` |
| Push atau merge ke `main` | Langkah di atas, lalu deploy production ke Vercel |
| Manual (`workflow_dispatch`) | Sama dengan push ke `main` |

Deploy memakai Vercel CLI dengan secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, dan `VERCEL_PROJECT_ID`. Nilai `VITE_API_BASE_URL` untuk production diambil dari environment variable proyek Vercel lewat `vercel pull`, bukan dari `.env` di repository. CI memakai Node.js 20, sedangkan pengembangan lokal memakai 22.13+.

Alur kerja tim: buat branch `feat/...` atau `fix/...` dari `main`, buka pull request, tunggu Frontend CI hijau dan review, lalu merge. Setiap merge ke `main` langsung memperbarui https://bananettes-spk.vercel.app.

Domain frontend sudah terdaftar di `CORS_ORIGIN` backend staging. Domain atau port baru perlu ditambahkan oleh pengelola backend.

## Masalah yang sering muncul

| Gejala | Penyebab | Solusi |
|---|---|---|
| Console browser menampilkan error CORS | Origin frontend belum ada di `CORS_ORIGIN` backend | Tambahkan origin di backend, lalu jalankan ulang backend |
| Semua halaman menampilkan "Tidak dapat terhubung ke server" | Backend lokal belum jalan atau `VITE_API_BASE_URL` salah | Jalankan backend atau ganti ke URL staging, lalu restart `npm run dev` |
| Perubahan `.env` tidak berpengaruh | Vite membaca `.env` hanya saat start | Hentikan dan jalankan ulang `npm run dev` |
| Terus kembali ke halaman login | Token kedaluwarsa (1 jam) atau akun dinonaktifkan | Login ulang; periksa akun di backend dengan `npm run data:uji` |
| Dashboard kosong | Periode bawaan 7 hari terakhir tidak berisi data | Klik tombol lompat ke data terakhir atau pilih rentang kustom |
| Prediksi pertama lama atau gagal `AI_TIMEOUT` | Layanan AI di Render sedang tidur | Buka `https://bananettes-ae-us.onrender.com/health`, tunggu sekitar 1 menit, lalu coba lagi |
| Prediksi ditolak `INSUFFICIENT_HISTORY` atau `INCOMPLETE_HISTORY` | Riwayat kurang dari 7 tanggal per produk dalam 56 hari, atau ada tanggal yang hanya berisi sebagian produk | Lengkapi data di halaman Data Penjualan |
| Halaman 404 saat refresh setelah deploy | Rewrite SPA tidak terbaca | Pastikan `vercel.json` ada di folder `frontend` yang dideploy |
| Menu Asisten AI tidak muncul | `VITE_ENABLE_AI_ASSISTANT=false` | Ubah ke `true` dan restart dev server atau deploy ulang |

Untuk melaporkan masalah ke tim backend, sertakan `requestId` dari objek error (juga ada di header `X-Request-Id` pada tab Network).

## Keterbatasan yang diketahui

- Belum ada tes otomatis (unit atau end-to-end); pemeriksaan otomatis hanya lint dan build.
- Token disimpan di `localStorage`, sehingga rentan bila ada celah XSS. Tidak ada refresh token; pengguna harus login ulang setelah 1 jam.
- Percakapan Asisten AI tidak disimpan dan hilang saat halaman di-refresh.
- Bundle JavaScript sekitar 1 MB sebelum gzip karena belum ada pemecahan kode per halaman (`React.lazy`).
- Rute `/panduan` dari layanan AI belum punya halaman, sehingga tombolnya disembunyikan.
- Tidak ada pembagian peran pengguna; akun pemilik dan akun tim penguji punya hak yang sama.
