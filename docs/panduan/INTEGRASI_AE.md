# Integrasi backend dengan AE dan DS

Acuan: backend v1.4, revisi 8 Desember 2026. [Kontrak API](../aktif/Kontrak_API_v1.4.md) tetap memakai base path `/api/v1` dan envelope AE `contract_version: "1"`.

## Kode sumber dan status layanan

Paket AE yang diperiksa: commit arsip `3d736b9ba18dd4ac5d83628011346b4cb3a4a609`; paket DS: `589fe4d270171faaa857299fb0d08df17d1a101d`. AE sudah mengimplementasikan `/v1/forecast`, `/v1/explanations`, dan `/v1/assistant/chat`. Forecast memiliki jalur LightGBM serta baseline cadangan; explanation dan assistant menggunakan Gemini. Pemetaan produk tetap sesuai dataset DS.

Tim AE sudah memberikan URL layanan di Render dan `AE_API_KEY`; keduanya terpasang di `.env.ae` dan staging. Uji live 8 Desember: forecast lulus dengan `lightgbm-v1` setelah satu retry karena layanan baru bangun, sedangkan `/v1/explanations` dijawab HTTP 503 `EXPLANATION_UNAVAILABLE`. Pada kode AE, kode itu hanya keluar dari jalur Gemini: `GEMINI_API_KEY` kosong atau ditolak, Gemini tidak terjangkau, model tidak tersedia, atau Gemini membalas error. Tim AE perlu memeriksa `GEMINI_API_KEY`, `GEMINI_MODEL`, dan log Render. Backend tidak membutuhkan Gemini key atau akses database oleh AE.

Revisi ini sudah dideploy ke staging pada 8 Desember dengan 22 smoke test lulus. Smoke test tidak memanggil AE, jadi alur prediksi dan assistant dari staging tetap perlu diuji dengan kriteria di bawah. Hasil terbaru ada di [laporan uji AE live](../laporan/UJI_AE_LIVE_DAN_AUDIT_2026-12-08.md) dan [catatan revisi](../laporan/INTEGRASI_AE_DS_2026-12-08.md); laporan tanggal sebelumnya merupakan riwayat.

## Perilaku data dan assistant

- Minimum riwayat tetap default 7 tanggal per produk aktif dalam window 56 hari yang berakhir pada data terakhir. Panel harus lengkap: setiap tanggal yang memiliki catatan harus memiliki baris untuk semua produk aktif yang dikirim. Pasangan yang hilang menghasilkan `INCOMPLETE_HISTORY` sebelum run dibuat atau AE dipanggil. Tanggal tanpa catatan untuk semua produk tetap dihilangkan, bukan dibuat nol.
- Import DS tetap menghasilkan 390 baris dari 487 sumber: 209 observasi dan 181 nol asumsi yang ditandai. Mapping, satuan, dan pengecualian tidak berubah. Tidak perlu impor ulang dataset yang sama.
- `data_fresh` berarti setiap produk terakhir dicatat maksimal satu hari lalu. `operational_ready` menggabungkan data_ready dan data_fresh; bukan jaminan kualitas model. Data historis lengkap tetap dapat dipakai untuk demo/evaluasi dengan peringatan tanggal pada respons dan teks explanation. Tambahkan data terbaru untuk keputusan produksi.
- Produksi/waste tidak diketahui tetap null. Rekap waste bulanan DS tidak dikonversi menjadi catatan harian.
- Assistant memperoleh snapshot database read-only: prediksi succeeded terakhir beserta item/satuan snapshot dan ringkasan 30 hari berakhir pada data aktual terakhir. Periode, umur data, dan total eksplisit; data synthetic dan tanggal penjualan masa depan dikecualikan.
- Intent system_guide hanya membutuhkan dokumen dan mengirim context kosong. Untuk sales/prediction yang datanya tidak tersedia, context kosong memicu guard AE. Tanpa intent, konteks parsial menyatakan bagian yang tidak tersedia sebagai null; backend juga membatasi jawaban atas data yang tidak tersedia.
- Body klien tetap message dan intent opsional. Klien tidak dapat menyisipkan context. Konteks dibatasi utuh di bawah batas pemotongan AE; rincian yang dibatasi ditandai, total dan tanggal tetap utuh.

## Pemeriksaan offline

Dari folder backend:

```sh
npm run lint
npm test
npm run test:ae:contract
npm run test:e2e
```

Tes kontrak menghasilkan sembilan pemeriksaan: dua forecast, dua explanation, dan lima assistant (prediksi/penjualan dengan konteks sintetis, masing-masing tanpa konteks, serta panduan). Offline memakai mock, tidak mengakses database maupun layanan AI. E2E memerlukan izin membuka server loopback dan PostgreSQL lokal untuk membuat database sementara.

## Pemeriksaan AE publik

Buat konfigurasi terpisah tanpa menimpa file yang sudah ada:

```sh
cp -n ae-contract.env.example .env.ae
```

Isi `AE_BASE_URL` dengan URL HTTPS akhir (bukan URL GitHub, halaman /docs, atau alamat localhost), dan `AE_API_KEY` dengan key layanan pengujian. Skrip hanya membaca `.env.ae`, tanpa fallback kredensial dari `.env`, staging, atau shell. Jangan memasukkan key ke chat/Git.

```sh
npm run test:ae:contract -- --check
npm run test:ae:contract -- --live
```

--check hanya memeriksa konfigurasi. --live mengirim fixture sintetis dan dapat memakai kuota inference/LLM: dua skenario forecast/explanation dan lima skenario assistant. Tidak ada perubahan database backend. Jangan memakai hasil fixture sebagai rekomendasi bisnis.

Probe menampilkan model_version dan recommendation_rule_version yang diterima. Untuk mensyaratkan LightGBM, tambahkan `AE_EXPECTED_MODEL_VERSION=lightgbm-v1` pada `.env.ae`; fallback atau model berbeda menghasilkan `AI_UNEXPECTED_MODEL`. Tanpa nilai ini, mode model tetap dilaporkan dan struktur respons divalidasi. Respons assistant divalidasi bentuk/sumber/navigasinya; probe belum menilai kebenaran bahasa atau angka dalam jawaban LLM.

AI_FORECAST_TIMEOUT_MS (default 30000), AI_FORECAST_MAX_RETRIES (default 1), AI_EXPLANATION_TIMEOUT_MS (default 20000), dan AI_TOTAL_TIMEOUT_MS (default 90000) dibaca oleh runtime, probe, serta deployment. Masing-masing timeout harus 1–90000 ms; retry hanya 0 atau 1. Forecast dan explanation berbagi deadline per skenario; chat tidak di-retry.

## Konfigurasi dan deployment backend

Setelah URL/key AE tersedia, isi konfigurasi backend staging melalui editor lokal atau dashboard deployment. Periksa sebelum melakukan deployment:

```sh
npm run deploy:staging -- --check --require-ae
```

--require-ae mewajibkan konfigurasi HTTPS/key yang valid. Tanpa flag tersebut backend tetap dapat dideploy untuk fitur non-AI dan memberi peringatan jika AE belum dikonfigurasi. Keduanya bukan bukti konektivitas layanan. Empat pengaturan timeout/retry ikut dipasang oleh skrip deployment. Jangan menganggap environment Vercel sama dengan file lokal sebelum diperiksa.

Revisi ini tidak menambah migrasi; database yang sudah berada di v1.4 tidak memerlukan migrasi, seed, atau impor ulang. Setelah pengujian dan proses rilis tim, deployment dapat dijalankan dengan `npm run deploy:staging -- --require-ae`. Ini mengubah environment dan build proyek staging.

## Kriteria uji dari backend yang dideploy

1. Bangunkan AE dengan `GET /health` dan tunggu sampai membalas (Render paket gratis tidur setelah 15 menit tanpa permintaan), lalu lakukan forecast pada layanan pengujian. Health backend hanya memeriksa proses/database.
2. Uji POST /predictions dengan data yang sah dan panel lengkap. Periksa run succeeded, seluruh items, model_version, aturan rekomendasi, snapshot, serta pembacaan riwayat.
3. Ulangi Idempotency-Key yang sama dan pastikan tidak membuat run/panggilan AE baru.
4. Uji assistant untuk penjualan, prediksi, data kosong, dan panduan. Angka/periode harus sesuai data backend, bukan asumsi periode terkini.
5. Pada lingkungan uji terkontrol, forecast gagal harus menghasilkan run failed tanpa items. Explanation gagal harus mempertahankan prediksi dengan source=fallback. Respons/timeout chat harus jelas.
6. Periksa penanda data lama, null produksi/waste, dan penolakan panel parsial. Catat request_id dan durasi.

POST /predictions masih sinkron: menunggu forecast dan explanation sebelum merespons. Anggaran total backend 90 detik. Frontend sudah memakai timeout 105 detik untuk prediksi (`predictionService.js`) dan 100 detik untuk assistant (`assistantService.js`). Fungsi Vercel dengan Fluid compute, bawaan proyek baru, dibatasi 300 detik pada paket Hobby. Jika anggaran AI diubah, selaraskan kembali dengan tim FE.

## Batas adapter yang dipertahankan

Backend menolak redirect 3xx dan tidak meneruskan key ke alamat lain. Body sukses AE dibatasi 256 KiB setelah dekompresi, termasuk chunked/gzip. JSON rusak/terlalu besar tidak di-retry. Body error dibatalkan sebelum retry/fallback; timeout meliputi pembacaan body. Forecast maksimal satu retry dalam anggaran bersama; explanation/chat tanpa retry. Key dan respons mentah tidak dicetak oleh runner kontrak.

Kelulusan integrasi harus dilaporkan terpisah dari akurasi model, kualitas rekomendasi, dan penurunan waste.
