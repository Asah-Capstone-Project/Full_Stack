# Bananettes — Sistem Pendukung Keputusan Produksi

Proyek capstone ASAH 2026, tim **A26-CS048**. Aplikasi membantu pemilik Bananettes mencatat penjualan, melihat ringkasan usaha, dan menggunakan prediksi permintaan sebagai bahan pertimbangan produksi.

Repository ini berisi frontend dan backend. Model serta layanan AI dikoordinasikan dengan tim AE; persiapan dataset dan temuan analisis dikoordinasikan dengan tim DS.

## Mulai dari sini

| Kebutuhan | Dokumen |
|---|---|
| Menjalankan backend, database, pengujian, atau deploy API | [README backend](backend/README.md) |
| Menjalankan frontend dan menyiapkan integrasi API | [README frontend](frontend/README.md) |
| Melihat endpoint, payload, respons, dan validasi | [Kontrak API v1.4](docs/aktif/Kontrak_API_v1.4.md) |
| Mencoba API lewat Postman | [Koleksi Postman v1.4](docs/aktif/Bananettes_SPK_v1.4.postman_collection.json) |
| Memahami perubahan backend v1.4 | [Catatan revisi v1.4](docs/laporan/REVISI_v1.4.md) |
| Melihat hasil implementasi dan pengujian v1.4 | [Laporan backend v1.4](docs/laporan/BACKEND_SEDERHANA_v1.4.md) |
| Mencari panduan, laporan terdahulu, atau arsip | [Indeks dokumentasi backend](docs/README.md) |

**Gunakan kontrak v1.4 untuk integrasi backend.** Dokumen v1.2/v1.3 berada di [arsip](docs/arsip/README.md); [pintu masuk kontrak](docs/kontrak-api.md) mengarah ke versi aktif. Status penerapan backend yang terakhir dicatat tersedia di [README backend](backend/README.md#staging-dan-deployment).

## Riwayat status per 29 November 2026

Bagian ini dipertahankan sebagai catatan historis v1.3 dan tidak menunjukkan keadaan checkout atau deployment saat ini. Untuk acuan backend v1.4 dan laporan yang lebih baru, gunakan indeks di atas.

| Bagian | Status yang sudah diketahui |
|---|---|
| Backend | API v1.3 tersedia: autentikasi, produk, penjualan, impor, dashboard, serta adapter prediksi dan chat. |
| Staging | Deploy Vercel berhasil; **21 pemeriksaan baca lulus**, disusul **16 pemeriksaan tulis dan cleanup lulus**, berdasarkan output terminal pengelola. |
| Database staging | Migrasi dan seed owner serta tiga produk sudah dijalankan; readiness dan login lulus. |
| Frontend pada checkout ini | Masih kerangka: `App.jsx` belum merender halaman, client API dan auth context belum diisi. Integrasi FE–BE belum terverifikasi. |
| AE | Integrasi layanan/model asli belum terverifikasi. Pengujian otomatis memakai AE tiruan. |
| DS | Pemetaan dataset, satuan produk, dan temuan analisis masih perlu dikonfirmasi bersama tim. |

Tes staging mencakup login, pembacaan data, POST/PATCH/DELETE penjualan, impor CSV/XLSX, dan total dashboard. Akun, produk, penjualan, serta log impor sementara telah dibersihkan. E2E lokal pada tanggal tersebut mencatat **23 hasil lulus, 0 gagal, 0 dilewati**, termasuk pemulihan cleanup setelah koneksi ditutup. Alur browser FE–BE dan AI asli masih perlu diuji. CORS yang sudah diuji adalah `http://localhost:5173`. Riwayat pemeriksaannya ada di [laporan HTTP v1.3](docs/laporan/PENGUJIAN_HTTP_E2E.md); petunjuk operasional terbaru ada di [README backend](backend/README.md#staging-dan-deployment).

## Struktur dan teknologi

| Lokasi | Isi | Teknologi |
|---|---|---|
| `frontend/` | Antarmuka pemilik dan integrasi HTTP ke backend | React, Vite, Tailwind CSS, React Router, Axios, Recharts |
| `backend/` | REST API, autentikasi, validasi, database, adapter AE | Node.js, Express, PostgreSQL, JWT |
| `docs/` | Kontrak, koleksi Postman, catatan revisi dan pengujian | Markdown, JSON |
| `.github/workflows/` | Konfigurasi pemeriksaan backend dan frontend | GitHub Actions |

Frontend memanggil backend; backend mengakses PostgreSQL dan layanan AE. Kredensial database, JWT secret, dan API key AE hanya berada di backend.

## Menjalankan proyek

Gunakan **Node.js 22.13+** dan npm. Untuk backend lokal, siapkan PostgreSQL 15+ dengan database khusus pengembangan. Dependensi dipasang terpisah di `backend/` dan `frontend/`; tidak ada perintah npm gabungan di root.

1. Clone repository tim, lalu buka folder root repository ini.
2. Ikuti [setup backend](backend/README.md#menjalankan-secara-lokal), atau gunakan staging bila hanya mengerjakan integrasi frontend.
3. Ikuti [setup frontend](frontend/README.md#menjalankan-frontend-lokal) di terminal lain.
4. Gunakan alamat API yang sesuai dan samakan origin frontend dengan `CORS_ORIGIN` backend.

| Tujuan | Alamat |
|---|---|
| Backend lokal, port default | `http://localhost:3000/api/v1` |
| Backend staging | [https://bananettes-spk-api-staging.vercel.app/api/v1](https://bananettes-spk-api-staging.vercel.app/api/v1) |
| Health staging | [GET /api/v1/health](https://bananettes-spk-api-staging.vercel.app/api/v1/health) |
| Frontend lokal, port default Vite | `http://localhost:5173` |

Base URL adalah awalan endpoint, bukan halaman website. Untuk memeriksa API dari browser gunakan link health. Akun staging diperoleh melalui kanal internal tim; tidak ada kredensial login di repository.

## Aturan data untuk seluruh tim

- Satu catatan penjualan mewakili **satu produk per tanggal**, memakai tanggal usaha WITA.
- Produksi yang belum diketahui tetap `null`; angka `0` berarti produksi benar-benar tercatat nol.
- Nilai produksi/sisa yang belum tersedia ditampilkan sebagai **“Belum tersedia”** di frontend.
- `waste_quantity` saat ini adalah sisa sederhana: produksi dikurangi terjual. Field ini belum mewakili seluruh produk dibuang, retur, atau stok bawaan.
- Data dummy dipakai pada lingkungan uji terpisah. Data `synthetic` dari `seed:sample` tidak masuk dashboard/prediksi operasional.
- Ambil UUID produk melalui API; jangan menyalin ID contoh dari dokumen.

## Berkolaborasi

Kerjakan perubahan pada branch masing-masing dan jelaskan bagian yang berubah saat membuat pull request. Perubahan endpoint atau bentuk data perlu diperbarui di kontrak API dan dikoordinasikan dengan FE, BE, AE, serta DS yang terdampak.

Sebelum PR, jalankan pemeriksaan yang relevan pada [backend](backend/README.md#pengujian) atau [frontend](frontend/README.md#perintah-pengembangan). Konfigurasi CI tersedia; periksa hasil workflow pada PR terkait. Jangan commit `.env`, `.env.staging`, password, token, atau hasil ekspor Postman yang berisi kredensial.
