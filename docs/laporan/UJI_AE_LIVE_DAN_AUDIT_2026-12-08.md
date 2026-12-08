# Uji AE live, deploy staging, dan audit backend 8 Desember 2026

Laporan ini mencatat hasil pada 8 Desember 2026, bukan kondisi layanan saat laporan dibaca. Acuan kode: backend v1.4 pada main `a5bd418` (setelah PR #24).

## Ringkasan

| Bagian | Hasil |
|---|---|
| Konfigurasi AE (`test:ae:contract -- --check`) | Valid |
| Forecast AE live | Lulus setelah satu retry; `model_version=lightgbm-v1`, `recommendation_rule_version=rule-round-v1` |
| Explanation AE live | Gagal, HTTP 503 `EXPLANATION_UNAVAILABLE` |
| Assistant AE live | Belum teruji; probe berhenti setelah explanation gagal |
| Deploy staging `--require-ae` | Berhasil; 17 variabel runtime terpasang; smoke test 22 lulus, 0 gagal |
| Tes lokal pada PostgreSQL 16 | Lint lulus; unit/integrasi 119/119; E2E 39/39 |
| Dependensi produksi (`npm audit --omit=dev`) | 6 celah (3 high) menjadi 2 moderate setelah pembaruan |

## Uji kontrak AE live

Dijalankan dari laptop pengelola backend dengan `.env.ae` berisi URL layanan AE di Render dan `AE_API_KEY`.

- Forecast pertama timeout, lalu berhasil pada retry. Pola ini sesuai dengan layanan Render paket gratis yang baru bangun dari tidur. Request id: `ae-contract-null-1796734238954`.
- Forecast mengembalikan `lightgbm-v1`, jadi jalur model utama aktif, bukan baseline cadangan.
- `/v1/explanations` membalas HTTP 503. Forecast lulus dengan key yang sama, jadi `AE_API_KEY` sudah benar.
- Probe berhenti pada kegagalan pertama. Skenario forecast kedua dan lima skenario assistant belum dijalankan.

Pada kode AE (paket `Bananettes-main`), status 503 dengan kode `EXPLANATION_UNAVAILABLE` hanya keluar dari jalur Gemini:

| Kemungkinan penyebab | Pesan error dari AE |
|---|---|
| `GEMINI_API_KEY` belum diisi di Render | GEMINI_API_KEY belum diset di layanan AI |
| Key Gemini salah atau tidak aktif | API key Gemini ditolak (salah atau tidak aktif) |
| Gemini tidak terjangkau dari Render | Tidak bisa terhubung ke Gemini |
| `GEMINI_MODEL` tidak tersedia | Model Gemini tidak tersedia; ganti GEMINI_MODEL |
| Gemini membalas error lain, termasuk 503 sibuk setelah satu kali coba ulang | Gemini menjawab HTTP ... |

Tim AE dapat mencocokkan request id di atas dengan log Render serta memeriksa `GEMINI_API_KEY` dan `GEMINI_MODEL`. Probe backend sengaja tidak mencetak body error AE.

Dampak ke aplikasi: saat explanation gagal, `POST /predictions` tetap menyimpan rekomendasi dengan penjelasan cadangan (`source=fallback`). Fitur Gen AI (penjelasan dan assistant) belum dapat dinyatakan berfungsi sampai explanation dan assistant lulus uji live.

## Deploy staging

`npm run deploy:staging -- --check --require-ae` lulus. `npm run deploy:staging -- --require-ae` lalu memasang 17 variabel runtime, termasuk empat pengaturan timeout/retry AI serta `AE_BASE_URL` dan `AE_API_KEY`, dan men-deploy kode backend `a5bd418`. Smoke test: 22 lulus, 0 gagal, tanpa mutasi penjualan, impor, atau prediksi.

Smoke test tidak memanggil AE. Alur prediksi dan assistant dari staging belum diuji.

## Audit tes lokal

Salinan main `a5bd418` diuji di Linux arm64, Node.js 22.23.5, dan PostgreSQL 16.16 lokal sementara (versi mayor sama dengan CI dan Neon).

| Perintah | Hasil |
|---|---|
| `npm run lint` | Lulus |
| `npm test` dengan `TEST_DATABASE_URL` dan `TEST_UPGRADE_DATABASE_URL` | 119 lulus, 0 gagal, 0 dilewati |
| `npm run test:e2e` | 39 lulus, 0 gagal |
| `npm run test:ae:contract` (offline) | 9 lulus; memakai mock |

E2E yang pada [catatan revisi](INTEGRASI_AE_DS_2026-12-08.md) terhalang EPERM kini lulus di lingkungan yang mengizinkan server loopback dan PostgreSQL.

Catatan kompatibilitas: pada PostgreSQL 19, pemeriksaan U12 di `sql/Bananettes_Uji_Skema.sql` gagal karena penghapusan produk yang masih dipakai dilaporkan sebagai `restrict_violation` (23001), bukan `foreign_key_violation`. Tidak berdampak pada PostgreSQL 16; sesuaikan pemeriksaan itu jika versi database dinaikkan.

## Pembaruan dependensi

| Paket | Sebelum | Sesudah | Keterangan |
|---|---|---|---|
| joi | 18.2.9 | 18.3.2 | Dependensi langsung |
| multer | 2.4.0 | 2.5.0 | Dependensi langsung |
| body-parser | 2.3.0 | 2.4.0 | Turunan express |
| qs | 6.16.0 | 6.17.1 | Turunan express |
| glob | 13.0.6 | 13.0.7 | Turunan node-pg-migrate |
| cross-spawn, @eslint/config-array | 7.0.6, 0.23.5 | 7.1.2, 0.23.7 | Turunan alat pengembangan |

Sebelum pembaruan, `npm audit --omit=dev` mencatat 6 celah: 3 high (joi, multer, body-parser) dan 3 moderate. Sesudahnya tersisa 2 moderate pada glob/minimatch milik `node-pg-migrate`, yang hanya dipakai saat migrasi dan tidak berada di jalur request API. Pembaruan tidak memakai `npm audit fix --force`. Setelah pembaruan, lint, 119 tes, dan 39 E2E kembali lulus di lingkungan yang sama.

## Tindak lanjut

1. Tim AE memeriksa `GEMINI_API_KEY`, `GEMINI_MODEL`, dan log Render untuk request id di atas. Backend lalu mengulang `npm run test:ae:contract -- --live` sampai sembilan pemeriksaan lulus, dengan `AE_EXPECTED_MODEL_VERSION=lightgbm-v1` di `.env.ae`.
2. Deploy ulang staging setelah pembaruan dependensi di-merge.
3. Uji `POST /predictions` dan assistant dari staging dengan [kriteria uji](../panduan/INTEGRASI_AE.md#kriteria-uji-dari-backend-yang-dideploy).
4. Sebelum demo atau penilaian, bangunkan AE dengan `GET /health` dan tunggu sampai membalas.
