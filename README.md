# BanaSight: Sistem Pendukung Keputusan Produksi Bananettes

Proyek capstone Asah 2026 led by Dicoding supported by GoTo, tim **A26-CS048**, bersama UMKM **Bananettes** (olahan pisang rumahan di Denpasar). Aplikasi web ini membantu pemilik mencatat penjualan harian, melihat ringkasan usaha, dan memakai prediksi permintaan sebagai dasar menentukan jumlah produksi untuk besok, sehingga risiko produk tersisa bisa ditekan. BanaSight adalah nama produk; alamat aplikasi dan API masih memakai domain bananettes-spk.

| | Alamat |
|---|---|
| Aplikasi | **https://bananettes-spk.vercel.app** (lihat [akun demo publik](#akun-untuk-mencoba-aplikasi)) |
| Backend API (staging) | https://bananettes-spk-api-staging.vercel.app/api/v1 ([health](https://bananettes-spk-api-staging.vercel.app/api/v1/health)) |
| Layanan AI | https://bananettes-ae-us.onrender.com/docs |
| Panduan pemilik usaha | [Panduan Penggunaan (PDF)](docs/Panduan_Penggunaan_Bananettes.pdf) |

### Akun untuk mencoba aplikasi

Setiap akun memakai data terpisah, jadi mencoba fitur dengan satu akun tidak mengubah data akun lain.

| Akun | Dipakai untuk | Data yang terlihat |
|---|---|---|
| Demo publik | Siapa saja yang ingin mencoba aplikasi | Data penjualan fiktif 60 hari, bukan data UMKM, di database tersendiri. Bebas dicoba; data bisa direset tim kapan saja |
| Penguji asesor | Penilaian capstone | Salinan data penjualan asli UMKM Juni sampai Oktober 2026 (390 baris dari tim DS) di database tersendiri. Bebas mencatat, mengubah, menghapus, mengunggah, dan meminta prediksi |
| Tim penguji | Uji coba dan demo tim | Salinan data yang sama di database tersendiri, terpisah dari akun asesor |
| Pemilik | Pemakaian sehari-hari pemilik Bananettes | Data operasional asli; tidak dipakai untuk uji coba |

Akun demo publik:

| Email | Kata sandi |
|---|---|
| `demo@banasight.example` | `demo-banasight-2026` |

Hanya akun demo publik yang dicantumkan di sini. Email dan kata sandi akun asesor diberikan langsung kepada asesor, dan akun lain dibagikan lewat kanal internal tim. Karena datanya terpisah, angka di dashboard dan riwayat prediksi akun asesor bisa berbeda dari tangkapan layar di [Panduan Penggunaan](docs/Panduan_Penggunaan_Bananettes.pdf).

## Daftar isi

1. [Masalah dan solusi](#masalah-dan-solusi)
2. [Fitur dan halaman](#fitur-dan-halaman)
3. [Arsitektur](#arsitektur)
4. [Repository tim](#repository-tim)
5. [Struktur repository ini](#struktur-repository-ini)
6. [Menjalankan proyek](#menjalankan-proyek)
7. [Alur data dari input sampai rekomendasi](#alur-data-dari-input-sampai-rekomendasi)
8. [Aturan data untuk seluruh tim](#aturan-data-untuk-seluruh-tim)
9. [Pengujian](#pengujian)
10. [Deploy dan pemeriksaan otomatis](#deploy-dan-pemeriksaan-otomatis)
11. [Berkolaborasi](#berkolaborasi)
12. [Dokumentasi](#dokumentasi)
13. [Keterbatasan yang diketahui](#keterbatasan-yang-diketahui)

## Masalah dan solusi

Permintaan produk Bananettes naik turun setiap hari. Sebelumnya pesanan masuk lewat WhatsApp, GoFood, dan GrabFood, lalu direkap manual sebagai acuan produksi esok hari. Jumlah produksi ditentukan dari perkiraan, sehingga produk bisa tersisa atau justru kurang.

Solusi tim terdiri dari tiga bagian:

| Bagian | Dikerjakan oleh | Hasil |
|---|---|---|
| Aplikasi web dan REST API | Full-stack | Login, pencatatan dan impor penjualan, dashboard, permintaan prediksi, riwayat, asisten AI, database PostgreSQL |
| Layanan AI | AI Engineer | Model LightGBM untuk prediksi permintaan dan rekomendasi produksi, model klasifikasi status laku, penjelasan rekomendasi dengan Gemini, AI Assistant berbasis RAG |
| Analisis data | Data Science | Pembersihan data penjualan Juni sampai Oktober 2026 (744 baris mentah menjadi 487 baris harian), empat pertanyaan bisnis, template impor, temuan untuk dashboard |

Fokus prediksi adalah tiga produk reguler: **Banana Strudel**, **Banana Nugget**, dan **Banana Cake**.

## Fitur dan halaman

| Halaman | Rute | Isi |
|---|---|---|
| Login | `/login` | Masuk dengan email dan kata sandi |
| Dashboard | `/` | Ringkasan pendapatan, tren penjualan, sisa produksi, produk terlaris, evaluasi prediksi vs aktual, dan temuan DS, dengan filter tanggal dan produk |
| Data Penjualan | `/data-penjualan` | Input harian, unggah CSV atau XLSX, unduh template, serta ubah dan hapus data |
| Prediksi | `/prediksi` | Cek kesiapan data, minta prediksi untuk besok, lihat rekomendasi produksi, status laku, dan penjelasan |
| Riwayat | `/riwayat` | Daftar prediksi sebelumnya beserta detailnya |
| Asisten AI | `/asisten-ai` | Tanya jawab tentang penjualan, prediksi, dan cara memakai aplikasi |

Semua halaman selain Login hanya bisa dibuka setelah masuk. Tampilan dirancang untuk laptop dan ponsel (diuji sampai lebar 390px).

Pemakaian harian oleh pemilik cukup tiga langkah:

1. Setelah toko tutup, catat penjualan hari itu di **Data Penjualan**.
2. Buka **Prediksi**, lalu tekan **Minta Prediksi Besok**.
3. Siapkan produksi besok sesuai angka rekomendasi dan status tiap produk: **Kemungkinan laku** berarti produksi sesuai rekomendasi, **Sebaiknya pre-order** berarti buka pre-order dulu dan produksi bila ada pesanan.

**Dashboard** dan **Riwayat** dipakai untuk mengevaluasi hasil, misalnya seminggu sekali.

## Arsitektur

```mermaid
flowchart LR
    U[Pemilik usaha<br/>browser laptop/ponsel] -->|HTTPS| FE[Frontend<br/>React 19 + Vite<br/>Vercel]
    FE -->|REST JSON + JWT<br/>Axios| BE[Backend<br/>Express 5, Node.js 22<br/>Vercel sin1]
    BE -->|SQL| DB[(PostgreSQL 16<br/>Neon, Singapura)]
    BE -->|HTTPS + X-API-Key| AE[Layanan AI<br/>FastAPI, Render]
    AE --> G[Gemini API]
    DS[Dataset dan temuan DS] -.->|impor CSV/XLSX,<br/>insights.json| BE
    DS -.->|data latih| AE
```

Prinsip utama:

- Frontend hanya berbicara dengan backend. Layanan AI tidak pernah dipanggil langsung dari browser, sehingga kunci API tetap di server.
- Backend adalah satu-satunya pemilik database. Hasil prediksi dan penjelasan AI disimpan, sehingga riwayat dibuka tanpa memanggil AI lagi.
- Bila layanan AI gagal, backend tidak membuat angka sendiri: pengguna mendapat pesan yang jelas. Bila hanya penjelasan Gemini yang gagal, angka tetap tampil dengan penjelasan cadangan.
- Semua tanggal usaha memakai zona waktu WITA (`Asia/Makassar`).

| Bagian | Teknologi |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide React |
| Backend | Node.js 22, Express 5, PostgreSQL 16 (SQL langsung, node-pg-migrate), JWT, bcrypt, Joi, Multer |
| Layanan AI | FastAPI, LightGBM (`lightgbm-v1`), aturan `rule-round-v1`, `klasifikasi-laku-v1`, Gemini, retrieval hybrid |
| Hosting | Vercel (frontend dan backend), Neon (database), Render (layanan AI), semuanya paket gratis |
| CI | GitHub Actions |

## Repository tim

| Repository | Isi | Pengelola |
|---|---|---|
| [Full_Stack](https://github.com/Asah-Capstone-Project/Full_Stack) (ini) | Frontend, backend, dokumentasi API | Full-stack |
| [Bananettes-AE](https://github.com/Asah-Capstone-Project/Bananettes-AE) | Model, layanan FastAPI, AI Assistant, laporan evaluasi | AI Engineer |
| [Data_Science](https://github.com/Asah-Capstone-Project/Data_Science) | Notebook analisis, dataset bersih, kamus data, template | Data Science |

Kesepakatan antar-repository ditulis di [Kontrak API](docs/Kontrak_API.md): bagian 1 sampai 3 untuk frontend dan backend, bagian 5 untuk backend dan layanan AI, bagian 6 untuk format data DS.

## Struktur repository ini

```text
Full_Stack/
├── frontend/              # antarmuka pemilik usaha → frontend/README.md
├── backend/               # REST API, database, integrasi AI → backend/README.md
├── docs/                  # dokumentasi bersama → docs/README.md
│   ├── Kontrak_API.md
│   ├── Dokumentasi_Backend_Bananettes.pdf
│   ├── Panduan_Penggunaan_Bananettes.pdf
│   ├── BanaSight.postman_collection.json
│   ├── data/              # kode_error.json, contoh_insights.json
│   └── diagram/           # 8 diagram draw.io dan PNG
├── .github/workflows/     # frontend-ci.yml, backend-ci.yml
└── render.yaml            # konfigurasi lama Render, tidak dipakai deploy saat ini
```

Panduan rinci tiap bagian:

- [README frontend](frontend/README.md): struktur kode, routing, login, penanganan error, rincian tiap halaman, gaya tampilan, cara menambah fitur.
- [README backend](backend/README.md): variabel lingkungan, 25 endpoint, aturan data, alur prediksi, integrasi AI, database, pengujian, deploy.

## Menjalankan proyek

Gunakan **Node.js 22.13 atau lebih baru**. Dependensi frontend dan backend dipasang terpisah, jadi jalankan keduanya di terminal berbeda.

| Tujuan | Alamat |
|---|---|
| Backend lokal | `http://localhost:3000/api/v1` |
| Layanan AI tiruan (lokal) | `http://127.0.0.1:8000` |
| Frontend lokal | `http://localhost:5173` |

### Pilihan 1: hanya mengerjakan frontend

Pakai backend staging, tidak perlu database.

```sh
git clone https://github.com/Asah-Capstone-Project/Full_Stack.git
cd Full_Stack/frontend
npm ci
cp -n .env.example .env
# ubah VITE_API_BASE_URL di .env menjadi https://bananettes-spk-api-staging.vercel.app/api/v1
npm run dev
```

### Pilihan 2: menjalankan semuanya di laptop

Butuh PostgreSQL 15 atau lebih baru.

Terminal 1, layanan AI tiruan:

```sh
cd Full_Stack/backend
npm ci
cp -n .env.example .env   # isi DATABASE_URL, JWT_SECRET, SEED_OWNER_*
npm run migrate up
npm run seed
npm run mock:ai
```

Terminal 2, backend:

```sh
cd Full_Stack/backend
npm run dev
```

Terminal 3, frontend:

```sh
cd Full_Stack/frontend
npm ci
cp -n .env.example .env   # VITE_API_BASE_URL=http://localhost:3000/api/v1
npm run dev
```

Buka `http://localhost:5173`, login dengan akun `SEED_OWNER_*`, lalu unggah `backend/data/contoh_penjualan_7_hari.csv` di halaman Data Penjualan untuk mencoba prediksi. Langkah dan penjelasan lengkap ada di [README backend](backend/README.md#mencoba-backend-di-laptop) dan [README frontend](frontend/README.md#menjalankan-frontend-lokal).

Akun untuk mencoba aplikasi online dijelaskan di [Akun untuk mencoba aplikasi](#akun-untuk-mencoba-aplikasi); repository hanya mencantumkan kata sandi akun demo publik.

## Alur data dari input sampai rekomendasi

1. **Input**: pemilik mencatat penjualan lewat formulir atau mengimpor CSV/XLSX lima kolom format DS. Varian produk dijumlahkan ke tiga keluarga produk; Promo/Hampers dan Banana Cake Pcs dikecualikan.
2. **Kesiapan**: backend memeriksa riwayat 56 hari terakhir yang tersedia. Setiap produk butuh minimal 7 tanggal, dan setiap tanggal harus berisi ketiga produk.
3. **Prediksi**: backend mengirim riwayat ke `/v1/forecast`. Layanan AI mengembalikan prediksi permintaan, rekomendasi produksi (dibulatkan, tidak negatif), serta peluang dan status laku per produk.
4. **Penjelasan**: backend meminta penjelasan bahasa Indonesia ke `/v1/explanations` (Gemini). Bila gagal, penjelasan cadangan dibuat dari angka prediksi.
5. **Simpan dan tampilkan**: hasil disimpan di database dan tampil di halaman Prediksi, Riwayat, footer "Prediksi terakhir", dan Asisten AI.
6. **Evaluasi**: setelah penjualan aktual tanggal target dicatat, dashboard membandingkan prediksi dengan aktual (MAE dan MAPE).

## Aturan data untuk seluruh tim

- Satu catatan penjualan mewakili satu produk pada satu tanggal, memakai zona waktu WITA.
- Produksi yang belum diketahui tetap `null`. Angka `0` berarti produksi benar-benar nol.
- `waste_quantity` adalah produksi dikurangi terjual, dan hanya terisi bila produksi diketahui.
- Tanggal yang ada di berkas DS tetapi tidak memuat salah satu produk disimpan sebagai 0 terjual (nol asumsi), mengikuti cara tim AE menyusun data latih.
- Uang dan desimal dikirim API sebagai string; tanggal `YYYY-MM-DD`; nama field `snake_case`.
- Tiga produk memakai ID tetap di semua lingkungan, tetapi aplikasi tetap mengambil daftar produk dari `GET /products`.
- Data buatan untuk pengujian ditandai `synthetic` dan tidak pernah dipakai dashboard atau prediksi.

## Pengujian

| Bagian | Pemeriksaan | Hasil terakhir |
|---|---|---|
| Backend | Lint, unit dan integrasi, end-to-end HTTP, kontrak AE tiruan dan asli, smoke test staging | 129/129, 40/40, 9/9, 9/9 (17 Desember 2026), 22/22 |
| Frontend | Lint, build, uji manual di laptop dan lebar 390px | Lint dan build lulus; skenario manual di Project Brief bagian 5 |
| Layanan AI | Lihat [README Bananettes-AE bagian 13](https://github.com/Asah-Capstone-Project/Bananettes-AE#13-pengujian) | |

Rincian dan cara menjalankan: [README backend bagian Pengujian](backend/README.md#pengujian) dan [README frontend bagian Uji manual](frontend/README.md#uji-manual-sebelum-membuat-pull-request).

## Deploy dan pemeriksaan otomatis

| Bagian | Pemeriksaan di pull request | Deploy |
|---|---|---|
| Frontend | [Frontend CI](.github/workflows/frontend-ci.yml): lint dan build, bila `frontend/` berubah | Otomatis ke Vercel setiap ada perubahan `frontend/` yang masuk ke `main` |
| Backend | [Backend CI](.github/workflows/backend-ci.yml): lint, migrasi, unit test, dan end-to-end dengan PostgreSQL 16, bila `backend/` berubah | Manual oleh pengelola backend dengan Vercel CLI: backup, migrasi, deploy, smoke test ([langkahnya](backend/README.md#staging-dan-deploy)) |
| Layanan AI | Di repository Bananettes-AE | Render |

Frontend di Vercel memakai `vercel.json` yang mengarahkan semua alamat ke `index.html`, sehingga halaman seperti `/prediksi` tetap terbuka saat di-refresh. Backend di Vercel memakai titik masuk `backend/index.js` dan region `sin1`.

Layanan AI di Render tidur setelah 15 menit tanpa request dan butuh sekitar 1 menit untuk aktif. Backend membangunkannya di latar belakang setiap kali aplikasi dibuka (paling sering sekali per 10 menit). Sebelum demo, buka https://bananettes-ae-us.onrender.com/health terlebih dahulu.

## Berkolaborasi

**Branch**: buat dari `main` dengan awalan sesuai jenis perubahan, misalnya `feat/status-laku-ui`, `fix/status-laku-ae-spec`, atau `docs/panduan-penggunaan`. Jangan push langsung ke `main`.

**Commit**: format `jenis(bagian): ringkasan`, misalnya `feat(frontend): ...`, `fix(backend): ...`, atau `docs: ...`.

**Pull request**:

1. Jelaskan apa yang berubah dan alasannya.
2. Jalankan `npm run lint` di folder yang diubah; untuk backend tambahkan `npm test` dan `npm run test:e2e`; untuk frontend tambahkan `npm run build` dan uji manual.
3. Perubahan endpoint atau bentuk data wajib memperbarui [Kontrak API](docs/Kontrak_API.md) dan dibicarakan dengan tim yang terdampak (FE, AE, atau DS) sebelum di-merge.
4. Perubahan tabel lewat migrasi baru, disertai pembaruan diagram di `docs/diagram`.
5. Merge setelah CI hijau dan ada review dari anggota lain.

**Rahasia**: jangan commit `.env`, `.env.staging`, `.env.ae`, kata sandi, token, kunci API, atau ekspor Postman yang berisi kredensial. Semua berkas `.env*` kecuali contoh sudah diabaikan Git.

## Dokumentasi

| Dokumen | Untuk siapa | Isi |
|---|---|---|
| [Panduan Penggunaan (PDF)](docs/Panduan_Penggunaan_Bananettes.pdf) | Pemilik usaha | Langkah memakai setiap halaman dengan tangkapan layar |
| [README frontend](frontend/README.md) | Developer frontend | Struktur kode, alur halaman, penanganan error, gaya tampilan |
| [README backend](backend/README.md) | Developer backend | Endpoint, aturan data, prediksi, integrasi AI, database, deploy |
| [Kontrak API](docs/Kontrak_API.md) | FE, BE, AE, DS | Request dan respons setiap endpoint, kontrak layanan AI, format data DS |
| [Dokumentasi Backend (PDF)](docs/Dokumentasi_Backend_Bananettes.pdf) | Penilai dan tim | Arsitektur, keamanan, ERD, PDM, kamus data, kode error, hasil pengujian |
| [Koleksi Postman](docs/BanaSight.postman_collection.json) | Penguji API | Semua endpoint siap dicoba |
| [kode_error.json](docs/data/kode_error.json) | FE, AE | Daftar kode error dan pesannya |
| [Diagram](docs/diagram/) | Semua | Arsitektur, alur utama, ERD, PDM, siklus status, halaman ke endpoint, alur error prediksi, alur asisten |
| [docs/README.md](docs/README.md) | Semua | Daftar isi folder dokumentasi |

## Keterbatasan yang diketahui

- Data penjualan historis hanya Juni sampai Oktober 2026 dan tidak memuat jumlah produksi harian, sehingga sisa produksi historis tidak bisa dihitung. Prediksi dari data lama diberi catatan agar pemilik menambah data terbaru.
- Pada data uji Oktober, LightGBM mencapai MAE 1,45, setara dengan baseline rata-rata 7 hari (1,52). Keunggulan model belum signifikan.
- Rekomendasi belum memperhitungkan stok sisa yang masih layak jual dan pesanan pre-order yang sudah masuk.
- Uji coba langsung bersama pemilik dijadwalkan pada sesi demo resmi.
- Keterbatasan teknis tiap bagian ada di [README frontend](frontend/README.md#keterbatasan-yang-diketahui) dan [README backend](backend/README.md#keterbatasan-yang-diketahui).
