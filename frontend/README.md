# Frontend Bananettes

[Kembali ke panduan proyek](../README.md) · [Panduan backend](../backend/README.md) · [Kontrak API](../docs/Kontrak_API.md) · [Panduan Penggunaan (PDF)](../docs/Panduan_Penggunaan_Bananettes.pdf)

Antarmuka pemilik usaha untuk sistem pendukung keputusan produksi Bananettes. Dibangun dengan React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, dan Lucide React.

Aplikasi online: **https://bananettes-spk.vercel.app** (akun demo diberikan melalui kanal terbatas).

## Status implementasi

Seluruh halaman utama sudah terhubung ke backend staging v1.5.0 dan berjalan di Vercel:

| Halaman | Rute | Fungsi | Endpoint backend |
|---|---|---|---|
| Login | `/login` | Masuk dengan email dan kata sandi; sesi kedaluwarsa diarahkan kembali ke login | `POST /auth/login`, `GET /auth/me` |
| Dashboard | `/` | Ringkasan, tren penjualan, produk terlaris, sisa produksi, evaluasi prediksi vs aktual, temuan DS, dengan filter produk dan tanggal | `GET /dashboard/*` |
| Data Penjualan | `/data-penjualan` | Mode Cepat (input harian), ubah, hapus, unduh template, dan impor CSV/XLSX 5 kolom | `GET/POST/PATCH/DELETE /sales`, `GET /sales/template`, `POST /sales/imports` |
| Prediksi | `/prediksi` | Cek kesiapan data, minta prediksi besok, rekomendasi 3 produk, status laku, penjelasan AI atau penjelasan otomatis | `GET /predictions/readiness`, `POST /predictions` |
| Riwayat | `/riwayat` | Daftar dan detail prediksi sebelumnya dari database, tanpa memanggil ulang layanan AI | `GET /predictions`, `GET /predictions/{id}` |
| Asisten AI | `/asisten-ai` | Tanya jawab lewat backend, chip sumber, dan tombol navigasi ke halaman terkait | `POST /assistant/chat` |

Rute yang tidak dikenal diarahkan ke `/`. Semua halaman selain `/login` memerlukan login. Halaman Asisten AI dapat dimatikan dengan `VITE_ENABLE_AI_ASSISTANT=false`.

Pengujian dilakukan manual di browser laptop dan lebar ponsel 390px, terhadap backend staging. Ringkasan skenario dan hasilnya ada di Project Brief bagian 5. Belum ada tes otomatis frontend; pemeriksaan otomatis berupa lint dan build di [Frontend CI](../.github/workflows/frontend-ci.yml).

## Struktur folder

```text
src/
├── pages/        # satu berkas per halaman (Login, Dashboard, SalesData, Prediction, History, Assistant)
├── components/   # komponen per halaman: dashboard, sales, prediction, history, assistant, layout
├── services/     # pemanggilan API; axiosClient.js berisi instance Axios bersama
├── context/      # AuthContext: token, data pengguna, ProtectedRoute
├── constants/    # daftar produk, warna produk, kode dan pesan error
└── utils/        # format angka dan tanggal, peta navigasi asisten, event prediksi
```

## Menjalankan frontend lokal

Gunakan Node.js **22.13+** agar selaras dengan backend. Dari root repository:

```sh
cd frontend
npm ci
cp -n .env.example .env
npm run dev
```

Perintah `cp -n` untuk macOS/Linux dan tidak menimpa `.env` yang sudah ada. Di Windows, salin berkas lewat editor.

Pilih tujuan API di `.env`:

| Tujuan | `VITE_API_BASE_URL` |
|---|---|
| Backend lokal | `http://localhost:3000/api/v1` |
| Backend staging | `https://bananettes-spk-api-staging.vercel.app/api/v1` |

| Variabel | Fungsi |
|---|---|
| `VITE_API_BASE_URL` | Alamat REST API backend. Bila kosong, memakai `http://localhost:3000/api/v1` |
| `VITE_ENABLE_AI_ASSISTANT` | `false` menyembunyikan halaman Asisten AI; nilai lain menampilkannya |

Buka alamat yang dicetak Vite, biasanya `http://localhost:5173`. Bila port berbeda, tambahkan alamatnya ke `CORS_ORIGIN` backend. Restart dev server setiap kali `.env` berubah.

Variabel berawalan `VITE_` ikut terbundel dan bisa dibaca siapa pun. Jangan menaruh database URL, JWT secret, atau API key layanan AI di frontend; layanan AI hanya dipanggil lewat backend.

## Perintah pengembangan

Jalankan dari folder `frontend`:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan dev server Vite |
| `npm run lint` | Memeriksa kode dengan ESLint |
| `npm run build` | Membuat bundle produksi di `dist/` |
| `npm run preview` | Melihat hasil build secara lokal |

## Cara frontend memakai API

- Semua request lewat `services/axiosClient.js`. Token disimpan di `localStorage` dan dikirim sebagai `Authorization: Bearer <token>`; token berlaku satu jam.
- Respons `UNAUTHORIZED` menghapus token dan mengarahkan ke `/login?reason=expired`; `ACCOUNT_INACTIVE` ke `/login?reason=inactive`.
- Error dibaca dari `error.code` dan ditampilkan dengan pesan dari `constants/errorCodes.js`. `RATE_LIMITED` membaca header `Retry-After`, dan `request_id` disimpan untuk melacak kendala.
- Permintaan prediksi mengirim `Idempotency-Key` agar klik ganda tidak membuat prediksi baru, dengan batas waktu 105 detik (backend butuh paling lama 90 detik) karena layanan AI di Render bisa butuh sekitar 1 menit untuk aktif dari mode tidur.
- Impor penjualan memakai `FormData` dengan field `file`. Jumlah produksi dan sisa yang belum diisi tampil sebagai "—", bukan nol.

Format request, respons, dan kode error lengkap ada di [Kontrak API](../docs/Kontrak_API.md).

## Deployment

Workflow [Frontend CI](../.github/workflows/frontend-ci.yml) menjalankan lint dan build pada setiap pull request ke `main` yang mengubah `frontend/`. Setelah perubahan masuk ke `main`, workflow yang sama men-deploy ke Vercel production memakai secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, dan `VERCEL_PROJECT_ID`.

[vercel.json](vercel.json) mengarahkan semua alamat ke `index.html`, sehingga halaman seperti `/prediksi` tetap terbuka saat di-refresh. Domain frontend sudah terdaftar di `CORS_ORIGIN` backend staging; domain baru perlu ditambahkan oleh pengelola backend.
