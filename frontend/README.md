# Frontend Bananettes

[Kembali ke panduan proyek](../README.md) · [Panduan backend](../backend/README.md) · [Kontrak API v1.3](../docs/Kontrak_API_v1.3.md)

Antarmuka pemilik untuk sistem pendukung keputusan produksi Bananettes. Dependensi proyek mencakup React, Vite, Tailwind CSS, React Router, Axios, Lucide React, dan Recharts.

## Status implementasi

Pada checkout yang diperiksa **29 November 2026**, frontend masih berupa kerangka. `App.jsx` belum merender halaman/routing. `services/axiosClient.js`, `context/AuthContext.jsx`, `components/layout/MainLayout.jsx`, dan `constants/products.js` masih kosong. File halaman tersedia sebagai placeholder. Login masih berisi rancangan mode preview dengan dummy token, belum autentikasi API.

Dev server yang menyala atau build yang berhasil belum membuktikan alur aplikasi sudah dapat dipakai. Integrasi FE–BE belum diverifikasi; kode frontend pada branch rekan mungkin lebih baru daripada checkout ini.

## Menjalankan frontend lokal

Gunakan Node.js **22.13+** agar selaras dengan backend dan memenuhi kebutuhan Vite pada lockfile. Dari root repository, jalankan:

```sh
cd frontend
npm ci
cp -n .env.example .env
```

Perintah salin tersebut untuk macOS/Linux dan tidak menimpa `.env` yang sudah ada. Di Windows, file dapat disalin melalui editor.

Edit `.env` dan pilih tujuan API:

| Tujuan | `VITE_API_BASE_URL` |
|---|---|
| Backend lokal | `http://localhost:3000/api/v1` |
| Backend staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` |

Contoh untuk backend lokal:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_ENABLE_AI_ASSISTANT=true
```

`.env.example` saat ini masih mencantumkan port **5000**; ubah salinan `.env` ke **3000** bila memakai port default backend. Variabel di atas baru menyiapkan konfigurasi: client API dan penggunaan flag asisten belum diimplementasikan pada checkout ini. Jangan memasukkan database URL, JWT secret, atau API key AE ke variabel frontend.

```sh
npm run dev
```

Buka alamat yang dicetak Vite, biasanya `http://localhost:5173`. Jika port berubah, samakan dengan `CORS_ORIGIN` backend. Restart dev server setelah mengubah `.env`.

## Perintah pengembangan

Jalankan dari folder `frontend`:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan dev server Vite. |
| `npm run lint` | Memeriksa kode dengan ESLint. |
| `npm run build` | Membuat bundle untuk deployment. |
| `npm run preview` | Meninjau hasil build secara lokal setelah build selesai. |

Belum ada skrip tes otomatis frontend dalam `package.json`. Hasil lint/build frontend tidak dinyatakan lulus hanya dari pembaruan README ini.

## Panduan integrasi backend

Staging backend sudah lulus 21 pemeriksaan API pada 29 November 2026, termasuk CORS untuk `http://localhost:5173`. Ini menjadi titik awal integrasi, bukan hasil uji browser frontend.

1. Susun routing/layout, lalu isi client API yang membaca `VITE_API_BASE_URL`.
2. Hubungkan login ke `POST /auth/login`. Gunakan `data.access_token` dan header `Authorization: Bearer <token>` pada endpoint terproteksi. Token berlaku satu jam; tangani sesi tidak valid.
3. Ambil profil dari `/auth/me` dan pilihan produk dari `/products`. Gunakan UUID dari API.
4. Hubungkan formulir/daftar penjualan, template, impor, dan dashboard sesuai kontrak v1.3.
5. Integrasikan prediksi, riwayat, dan asisten setelah layanan AE serta data yang dibutuhkan siap.

Respons JSON memakai `success`, `data`/`error`, dan `meta`. Gunakan `error.code` untuk penanganan serta `request_id` untuk laporan kendala. Field uang/desimal berbentuk string; tanggal usaha mengikuti WITA.

Produksi yang tidak diketahui tetap `null`. Pada PATCH, field produksi yang tidak dikirim mempertahankan nilai lama; `null` mengosongkannya. Tampilkan produksi/sisa yang belum diketahui sebagai **“Belum tersedia”**, bukan nol.

Impor memakai `FormData` dengan field `file`; lima header template tetap wajib meskipun isi produksi kosong. Detail payload, filter, pagination, dan error ada di [kontrak API](../docs/Kontrak_API_v1.3.md).

## Deployment dan koordinasi

[vercel.json](vercel.json) menyediakan rewrite ke `index.html` untuk navigasi SPA. Workflow [Frontend CI](../.github/workflows/frontend-ci.yml) memiliki tahap lint/build dan deployment dari `main`, dengan secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, serta `VERCEL_PROJECT_ID`. Periksa target proyek frontend dan hasil workflow pada PR/deployment terkait.

Sebelum uji integrasi pada domain frontend, atur API base URL pada konfigurasi build frontend dan minta pengelola backend menambahkan origin domain tersebut ke `CORS_ORIGIN`. Origin frontend deployment belum termasuk bukti pengujian staging yang sudah dilaporkan.

Perbarui bagian status README ini saat routing, client API, autentikasi, atau alur halaman sudah diimplementasikan dan diuji bersama backend.
