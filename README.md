# Bananettes: Sistem Pendukung Keputusan Produksi

Proyek capstone Asah 2026, tim **A26-CS048**. Aplikasi membantu pemilik Bananettes mencatat penjualan, melihat ringkasan usaha, dan memakai prediksi permintaan sebagai bahan pertimbangan jumlah produksi.

Repository ini berisi frontend dan backend. Model dan layanan AI dikelola tim AI Engineer; dataset dan temuan analisis dikelola tim Data Science.

## Mulai dari sini

| Kebutuhan | Dokumen |
|---|---|
| Memakai aplikasi sebagai pemilik usaha | [Panduan penggunaan](#panduan-penggunaan) |
| Mencoba atau menjalankan backend | [README backend](backend/README.md) |
| Menjalankan frontend | [Bagian frontend di bawah](#menjalankan-frontend) |
| Memahami backend secara lengkap, termasuk ERD dan PDM | [Dokumentasi backend (PDF)](docs/Dokumentasi_Backend_Bananettes.pdf) |
| Melihat endpoint, payload, dan respons | [Kontrak API](docs/Kontrak_API.md) |
| Mencoba API lewat Postman | [Koleksi Postman](docs/Bananettes_SPK.postman_collection.json) |
| Daftar isi folder dokumentasi | [docs/README.md](docs/README.md) |

## Halaman aplikasi

| Halaman | Alamat | Isi |
|---|---|---|
| Login | `/login` | Masuk dengan email dan kata sandi |
| Dashboard | `/` | Ringkasan pendapatan, tren penjualan, sisa produksi, produk terlaris, evaluasi prediksi, dan temuan DS, dengan filter tanggal dan produk |
| Data Penjualan | `/data-penjualan` | Input harian, unggah CSV atau XLSX, unduh template, serta ubah dan hapus data |
| Prediksi | `/prediksi` | Cek kesiapan data, minta prediksi untuk besok, dan lihat rekomendasi produksi |
| Riwayat | `/riwayat` | Daftar prediksi sebelumnya beserta detailnya |
| Asisten AI | `/asisten-ai` | Tanya jawab singkat; bisa disembunyikan lewat `VITE_ENABLE_AI_ASSISTANT=false` |

Semua halaman selain Login hanya bisa dibuka setelah masuk.

## Panduan penggunaan

Panduan lengkap untuk pemilik Bananettes, beserta tangkapan layar setiap halaman, ada di **[Panduan Penggunaan (PDF)](docs/Panduan_Penggunaan_Bananettes.pdf)**.

Aplikasi dibuka lewat browser di laptop atau HP pada alamat **https://bananettes-spk.vercel.app**. Pemakaian harian cukup tiga langkah:

1. Setelah toko tutup, catat penjualan hari itu di **Data Penjualan**.
2. Buka **Prediksi Produksi**, lalu tekan **Minta Prediksi Besok**.
3. Siapkan produksi besok sesuai angka rekomendasi dan label status tiap produk: **Kemungkinan laku** berarti produksi sesuai rekomendasi, **Sebaiknya pre-order** berarti buka pre-order dulu dan produksi jika ada pesanan.

**Dashboard** dan **Riwayat Prediksi** dipakai untuk mengevaluasi hasil, misalnya seminggu sekali.

## Struktur dan teknologi

| Lokasi | Isi | Teknologi |
|---|---|---|
| `frontend/` | Antarmuka pemilik usaha | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide React |
| `backend/` | REST API, autentikasi, validasi, database, penghubung layanan AI | Node.js 22, Express 5, PostgreSQL, JWT |
| `docs/` | Dokumentasi backend, kontrak API, Postman, diagram | PDF, Markdown, draw.io |
| `.github/workflows/` | Pemeriksaan dan deploy otomatis | GitHub Actions |

Frontend memanggil backend lewat Axios dengan alamat dari `VITE_API_BASE_URL`. Backend mengakses PostgreSQL dan layanan AI. Kredensial database, JWT secret, dan kunci API layanan AI hanya tersimpan di backend.

## Menjalankan proyek

Gunakan Node.js 22.13 atau lebih baru. Dependensi dipasang terpisah di `backend/` dan `frontend/`, jadi jalankan keduanya di terminal berbeda.

| Tujuan | Alamat |
|---|---|
| Backend lokal | `http://localhost:3000/api/v1` |
| Backend staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` |
| Cek backend staging | [GET /api/v1/health](https://bananettes-spk-api-staging.vercel.app/api/v1/health) |
| Frontend lokal | `http://localhost:5173` |
| Frontend staging | `https://bananettes-spk.vercel.app` |

Akun staging dibagikan lewat kanal internal tim; repository tidak menyimpan kredensial.

### Menjalankan backend

Ikuti [langkah mencoba backend](backend/README.md#mencoba-backend-di-laptop). Bila hanya mengerjakan frontend, kamu bisa langsung memakai backend staging.

### Menjalankan frontend

```sh
cd frontend
npm ci
cp -n .env.example .env
npm run dev
```

Isi `.env` sebelum menjalankan `npm run dev`:

| Variabel | Nilai |
|---|---|
| `VITE_API_BASE_URL` | `http://localhost:3000/api/v1` untuk backend lokal, atau alamat backend staging |
| `VITE_ENABLE_AI_ASSISTANT` | `true` untuk menampilkan halaman Asisten AI, `false` untuk menyembunyikannya |

Restart `npm run dev` setiap kali `.env` berubah. Bila frontend berjalan di port lain, tambahkan alamatnya ke `CORS_ORIGIN` di backend.

Perintah frontend lain: `npm run lint` untuk memeriksa kode, `npm run build` untuk membuat bundle produksi, dan `npm run preview` untuk melihat hasil build.

## Deploy dan pemeriksaan otomatis

| Bagian | Pemeriksaan | Deploy |
|---|---|---|
| Frontend | Workflow Frontend CI menjalankan lint dan build pada pull request ke `main` dan push ke `main` yang mengubah `frontend/` | Otomatis ke Vercel setiap ada perubahan `frontend/` yang masuk ke `main` |
| Backend | Workflow Backend CI menjalankan lint, migrasi, unit test, dan tes end-to-end pada pull request ke `main` dan push ke `main` yang mengubah `backend/` | Manual oleh pengelola backend memakai Vercel CLI, lihat [README backend](backend/README.md#staging-dan-deploy) |

Frontend di Vercel memakai `vercel.json` yang mengarahkan semua alamat ke `index.html`, sehingga halaman seperti `/prediksi` tetap terbuka saat di-refresh.

## Aturan data untuk seluruh tim

- Satu catatan penjualan mewakili satu produk pada satu tanggal, memakai zona waktu WITA.
- Produksi yang belum diketahui tetap `null`. Angka `0` berarti produksi benar-benar nol.
- `waste_quantity` adalah produksi dikurangi terjual, dan hanya terisi bila produksi diketahui.
- Tiga produk memakai ID tetap, tetapi aplikasi tetap mengambil daftar produk dari `GET /products`.

## Berkolaborasi

Kerjakan perubahan di branch masing-masing dan jelaskan perubahannya di pull request. Perubahan endpoint atau bentuk data perlu diperbarui di Kontrak API dan dibicarakan dengan tim yang terdampak.

Sebelum membuat PR, jalankan `npm run lint` di folder yang kamu ubah, ditambah `npm test` untuk backend. Jangan commit `.env`, `.env.staging`, kata sandi, token, atau ekspor Postman yang berisi kredensial.
