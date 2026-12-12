# Audit akhir backend dan revisi v1.4.1, 12 Desember 2026

Acuan awal: main `24e43d6` (setelah PR #27). Pembanding: paket repo AE (`Bananettes-AE-main`, layanan Render yang dipanggil backend) dan DS (`Data_Science-main`). Laporan ini hanya mengubah backend dan dokumentasinya; frontend, AE, dan DS tidak diubah.

## Kondisi sebelum revisi

| Pemeriksaan | Hasil |
|---|---|
| Lint | Lulus |
| Unit dan integrasi, PostgreSQL 16 lokal | 119/119 lulus |
| E2E HTTP | 39/39 lulus |
| Kontrak AE offline | 9/9 lulus (mock) |
| `npm audit --omit=dev` | 2 moderate pada glob/minimatch milik node-pg-migrate, hanya dipakai saat migrasi |
| Skema forecast, explanation, chat terhadap repo AE | Cocok; AE membulatkan prediksi 2 desimal dan memakai rute navigasi yang sama |
| `check:ds` pada CSV bersih DS | 487 baris sumber, 381 masuk, 181 nol asumsi, 1.057 unit, Rp70.397.722 |

## Laporan uji frontend dan tindakan backend

| No | Laporan | Akar masalah | Tindakan v1.4.1 | Sisa di luar backend |
|---|---|---|---|---|
| 1 | Dashboard tanpa ringkasan dan insight | Database tidak kosong. Periode default FE berakhir hari ini, data DS berakhir 31 Oktober. Insight hanya tampil bila seluruh periodenya di dalam filter | Insight beririsan, atau temuan terbaru dengan `note` bila tidak ada yang beririsan | Ringkasan tetap 0 untuk periode tanpa penjualan; default periode FE belum mengikuti `last-update` |
| 2 | Tampilan Ubah dan Hapus | Tampilan FE | Tidak ada | FE |
| 3 | Hapus menampilkan "layanan prediksi terlalu lama merespons" | FE membatasi semua request 15 detik dan memberi label `AI_TIMEOUT` pada setiap timeout. DELETE di backend hanya satu query berdasarkan primary key, jadi keterlambatan berasal dari koneksi atau instance | Pool untuk Vercel Fluid compute, `query_timeout`, koneksi rusak dibuang, log durasi per request | Label pesan timeout di FE |
| 4 | Hapus error tetapi data hilang, lalu ubah gagal | Lanjutan no. 3; server menyelesaikan DELETE setelah FE berhenti menunggu; PATCH membalas 404 sesuai kontrak | Sama dengan no. 3 | Muat ulang daftar setelah error |
| 5 | Banana Strudel "Produk tidak dikenal" | FE memakai UUID contoh kontrak sebagai nilai awal formulir; database staging memakai UUID acak hasil seed | ID tiga produk dibakukan sama dengan contoh kontrak; database lama diseragamkan oleh `data:uji --reset-operasional` | Formulir FE sebaiknya tetap memakai daftar dari API |
| 6 | Riwayat prediksi dengan penjelasan AI error | Run gagal karena AE Render tidur, dan penjelasan cadangan karena Gemini di AE membalas 503 pada uji 8 Desember. Backend mencatat keduanya dengan benar | Pemanasan `GET /health` AE dari backend; alat pembersih riwayat uji | Konfigurasi Gemini di AE |

## Temuan tambahan

- Staging dipakai bersama untuk uji dan demo. Satu entri uji yang tidak lengkap untuk ketiga produk memblokir prediksi dengan `INCOMPLETE_HISTORY`; menghapus baris DS di dalam window juga. Kini ada akun tim penguji dan `npm run data:uji` untuk memeriksa dan membersihkan data uji.
- Batas login 5 kali per 15 menit sebelumnya ikut menghitung login berhasil. Kini hanya percobaan gagal yang dihitung.
- Staging terakhir tercatat dari kode PR #24; versi health dinaikkan ke `1.4.1` agar redeploy dapat dibuktikan dari smoke test.

## Perubahan v1.4.1

| Bagian | Perubahan |
|---|---|
| `src/api/dashboard.js` | Insight beririsan dengan filter, cadangan temuan terbaru beserta `note` |
| `src/database/pool.js`, `src/api/core.js` | `attachDatabasePool`, idle 5 detik, `query_timeout` 12 detik; koneksi yang gagal ROLLBACK tidak dikembalikan ke pool |
| `src/api/app.js` | Log `API <method> <path> <status> <ms> <request_id>` saat production; batas login hanya percobaan gagal; pemanasan AE pada `last-update` dan `readiness` |
| `src/api/ai.js`, `src/api/config.js` | `warm()` memanggil `GET /health` AE tanpa API key, paling sering 10 menit sekali, hanya untuk AE HTTPS |
| `scripts/seed.js`, `tools/akun.js`, `sql/Bananettes_Seed_Produk.sql` | Akun tim penguji opsional dan dapat dinonaktifkan; ID produk baku |
| `scripts/data-uji.js`, `tools/data-uji.js` | Pemeriksaan read-only; `--hapus-data-tim` dan `--reset-operasional` dengan konfirmasi nama database dan backup |

Tidak ada endpoint, field respons, tabel, atau migrasi baru. Rincian kontrak ada di bagian 10 [Kontrak API v1.4](../aktif/Kontrak_API_v1.4.md).

## Hasil uji setelah revisi

| Pemeriksaan | Hasil |
|---|---|
| Lint | Lulus |
| Unit dan integrasi, PostgreSQL 16 lokal | 125/125 lulus |
| E2E HTTP | 40/40 lulus, termasuk login akun tim dan ID produk baku |
| Kontrak AE offline | 9/9 lulus (mock) |
| Simulasi alur staging di database lokal | Impor DS 390 baris; simpan Strudel dengan ID yang dipakai FE berhasil; insight periode Desember menampilkan 4 temuan Juni s.d. Oktober dengan `note`; `--hapus-data-tim` mengembalikan kesiapan prediksi ke siap |

## Urutan penerapan di staging

Dari folder `backend`, setelah PR di-merge dan `npm ci`:

1. `node tools/backup-staging.js`
2. `env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run data:uji` untuk membaca kondisi dan nama database.
3. `env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run data:uji -- --reset-operasional --konfirmasi=<nama database>`
4. Isi `SEED_TEAM_*` dan kata sandi pemilik baru di `.env.staging`, lalu `env -u DATABASE_URL DOTENV_CONFIG_PATH=.env.staging npm run seed`.
5. Masuk sebagai pemilik di aplikasi, unggah `bananettes_sales_daily_clean.csv` dari halaman Data Penjualan. Bila muncul error, jalankan langkah 2 dahulu sebelum mengunggah ulang karena impor mungkin sudah tersimpan.
6. `npm run deploy:staging -- --check --require-ae`, lalu `npm run deploy:staging`.
7. Ulangi langkah 2; harapan 390 baris dengan 181 nol asumsi, tidak ada baris di luar unggahan DS, dan kesiapan prediksi siap.

## Keterbatasan

- Pemeriksaan dilakukan pada salinan kode dan PostgreSQL lokal. Layanan staging, Neon, dan AE tidak dapat diakses dari lingkungan audit.
- Penyebab pasti DELETE melebihi 15 detik belum terbukti; log durasi baru tersedia setelah deploy v1.4.1.
- Penjelasan Gemini tetap bergantung pada konfigurasi AE. Pemanasan hanya mengurangi run gagal karena AE tidur.
- Periode default dashboard, pesan timeout, dan pemuatan ulang setelah error berada di FE dan belum diubah.
