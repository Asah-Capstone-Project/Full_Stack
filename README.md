# Bananettes: Sistem Pendukung Keputusan Produksi

Proyek capstone Asah 2026, tim **A26-CS048**. Aplikasi membantu pemilik Bananettes mencatat penjualan, melihat ringkasan usaha, dan memakai prediksi permintaan sebagai bahan pertimbangan jumlah produksi.

Repository ini berisi frontend dan backend. Model dan layanan AI dikelola tim AI Engineer; dataset dan temuan analisis dikelola tim Data Science.

## Mulai dari sini

| Kebutuhan | Dokumen |
|---|---|
| Mencoba atau menjalankan backend | [README backend](backend/README.md) |
| Menjalankan frontend | [README frontend](frontend/README.md) |
| Memahami backend secara lengkap, termasuk ERD dan PDM | [Dokumentasi backend (PDF)](docs/Dokumentasi_Backend_Bananettes.pdf) |
| Melihat endpoint, payload, dan respons | [Kontrak API](docs/Kontrak_API.md) |
| Mencoba API lewat Postman | [Koleksi Postman](docs/Bananettes_SPK.postman_collection.json) |
| Daftar isi folder dokumentasi | [docs/README.md](docs/README.md) |

## Struktur dan teknologi

| Lokasi | Isi | Teknologi |
|---|---|---|
| `frontend/` | Antarmuka pemilik usaha | React, Vite, Tailwind CSS, React Router, Axios, Recharts |
| `backend/` | REST API, autentikasi, validasi, database, penghubung layanan AI | Node.js 22, Express 5, PostgreSQL, JWT |
| `docs/` | Dokumentasi backend, kontrak API, Postman, diagram | PDF, Markdown, draw.io |
| `.github/workflows/` | Pemeriksaan otomatis backend dan frontend | GitHub Actions |

Frontend memanggil backend. Backend mengakses PostgreSQL dan layanan AI. Kredensial database, JWT secret, dan kunci API layanan AI hanya tersimpan di backend.

## Menjalankan proyek

Gunakan Node.js 22.13 atau lebih baru. Dependensi dipasang terpisah di `backend/` dan `frontend/`.

1. Clone repository ini.
2. Ikuti [langkah mencoba backend](backend/README.md#mencoba-backend-di-laptop), atau pakai backend staging bila hanya mengerjakan frontend.
3. Ikuti [setup frontend](frontend/README.md#menjalankan-frontend-lokal) di terminal lain.
4. Samakan alamat frontend dengan `CORS_ORIGIN` di backend.

| Tujuan | Alamat |
|---|---|
| Backend lokal | `http://localhost:3000/api/v1` |
| Backend staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` |
| Cek backend staging | [GET /api/v1/health](https://bananettes-spk-api-staging.vercel.app/api/v1/health) |
| Frontend lokal | `http://localhost:5173` |
| Frontend staging | `https://bananettes-spk.vercel.app` |

Base URL adalah awalan endpoint, bukan halaman website. Akun staging dibagikan lewat kanal internal tim; repository tidak menyimpan kredensial.

## Aturan data untuk seluruh tim

- Satu catatan penjualan mewakili satu produk pada satu tanggal, memakai zona waktu WITA.
- Produksi yang belum diketahui tetap `null`. Angka `0` berarti produksi benar-benar nol.
- `waste_quantity` adalah produksi dikurangi terjual, dan hanya terisi bila produksi diketahui.
- Tiga produk memakai ID tetap, tetapi aplikasi tetap mengambil daftar produk dari `GET /products`.

## Berkolaborasi

Kerjakan perubahan di branch masing-masing dan jelaskan perubahannya di pull request. Perubahan endpoint atau bentuk data perlu diperbarui di Kontrak API dan dibicarakan dengan tim yang terdampak.

Sebelum membuat PR, jalankan pemeriksaan [backend](backend/README.md#pengujian) atau [frontend](frontend/README.md#perintah-pengembangan) yang relevan. Jangan commit `.env`, `.env.staging`, kata sandi, token, atau ekspor Postman yang berisi kredensial.
