# Kesiapan integrasi backend dengan AE

Lingkup: backend Bananettes v1.4. Acuan payload adalah [Kontrak API bagian 5](../aktif/Kontrak_API_v1.4.md#5-kontrak-back-end-ke-layanan-ai-ae). Implementasi model dan training tetap menjadi bagian tim AE/DS.

## Pembaruan 3 Desember 2026

Default minimum sekarang tujuh tanggal per produk dalam 56 hari yang berakhir pada data terbaru. Adapter menerima data DS melalui pemetaan baseline AE; nol asumsi ditandai dan tidak menjadi aktual evaluasi. Umur data ditampilkan. Request chat menambahkan contract_version dan context kosong; kerangka AE masih 501. Hasil revisi: 106 tes logika/integrasi PostgreSQL, 38 tes HTTP, dan empat pemeriksaan kontrak offline lulus. AE nyata belum diuji.

## Arsip status 30 November 2026

- ESLint lulus; tes logika/regresi: 85 lulus, 0 gagal, 2 suite PostgreSQL dilewati karena URL tes khusus tidak diisi.
- Runner kontrak offline: 4 pemeriksaan lulus. Respons berasal dari simulasi dalam proses, bukan layanan AE asli.
- E2E lokal: 38 hasil lulus, 0 gagal, 0 dilewati, dengan server HTTP serta PostgreSQL sementara, termasuk kesiapan data prediksi, penolakan redirect, pembatasan body respons AE, dan timeout saat membaca body. Database/proses sementara dibersihkan.
- Konfigurasi lokal `.env.staging` yang diperiksa masih memakai AE localhost dan belum memuat API key. Pemeriksaan ini tidak membaca ulang environment jarak jauh Vercel.
- Belum ada bukti koneksi ke model AE asli, akurasi model, atau kelayakan rekomendasi bisnis.

## Pemeriksaan kontrak tanpa database

Dari folder `backend`, jalankan:

```sh
npm run test:ae:contract
```

Default adalah **offline**: tidak ada jaringan atau akses database. Dua fixture sintetis masing-masing memuat tiga produk contoh dan 14 tanggal tercatat per produk dalam window 56 hari. Tanggal yang tidak tercatat dibiarkan hilang, tidak diisi nol. Skenario pertama memakai produksi/sisa seluruhnya null; skenario kedua mencampur null, produksi tercatat, dan nol yang benar-benar tercatat.

Runner menggunakan `AiClient`, validator forecast, pembentuk payload explanation, dan validator explanation yang sama dengan runtime backend. Pemeriksaan mencakup kesesuaian tanggal/ID produk, kelengkapan item, rentang angka, versi model/aturan, serta bentuk penjelasan. Kegagalan explanation membuat tes gagal, meskipun aplikasi normal dapat memakai fallback. Empat pemeriksaan lulus hanya membuktikan bentuk kontrak yang diuji; bukan kualitas model atau kebenaran narasi.

## Menguji layanan AE yang sudah tersedia

Minta tim AE menyediakan URL HTTPS final untuk pengujian, cara memperoleh API key, serta dukungan UUID/nama produk contoh dan field nullable. Satuan `pcs` pada fixture adalah contoh, bukan keputusan satuan final bisnis. Endpoint yang dipanggil adalah `POST /v1/forecast` dan `POST /v1/explanations`; chat belum termasuk pengujian ini.

```sh
cp -n ae-contract.env.example .env.ae
```

Isi `AE_BASE_URL` dan `AE_API_KEY` pada `.env.ae` melalui editor lokal. Jangan memasukkan key ke chat/Git. Skrip membaca file ini secara eksplisit; tidak memakai kredensial `.env`, `.env.staging`, maupun variabel shell sebagai fallback.

```sh
npm run test:ae:contract -- --check
```

`--check` hanya memeriksa konfigurasi: HTTPS, key terisi, dan URL tanpa kredensial/query/fragment. Lulus konfigurasi belum berarti layanan dapat dijangkau.

Setelah layanan pengujian disepakati dengan AE:

```sh
npm run test:ae:contract -- --live
```

`--live` mengirim dua fixture sintetis ke layanan tersebut dan dapat memakai kuota inference/LLM. Maksimal dua request explanation; forecast memakai retry yang sama dengan runtime (maksimal satu retry per skenario). Deadline bersama forecast/explanation adalah 90 detik per skenario. Skrip tidak menyimpan penjualan/prediksi atau membaca database backend. Jangan memakai hasil fixture sebagai rekomendasi produksi nyata.

API key dan respons mentah tidak dicetak. Output menunjukkan pemeriksaan terakhir yang lulus dan kode error standar ketika gagal. Jika forecast mendapat `AI_BAD_RESPONSE`, cocokkan bentuk respons dengan kontrak, termasuk UUID contoh yang harus dikembalikan persis. Jika explanation gagal, periksa bentuk `{ "explanation": "..." }` dan kode `EXPLANATION_*`. Batas 90 kata adalah permintaan pada payload; validator saat ini memeriksa string tidak kosong dan maksimal 1.500 karakter, bukan menilai fakta atau menghitung kualitas bahasa.

Backend kini menolak HTTP redirect 3xx tanpa retry dan tanpa meneruskan API key ke lokasi baru. Gunakan URL akhir yang langsung menerima POST; redirect forecast dipetakan ke `AI_UNAVAILABLE`, redirect explanation ke `EXPLANATION_UNAVAILABLE` (aplikasi dapat menggunakan fallback).

## Batas pembacaan respons AE

Backend membatasi setiap body respons sukses AE menjadi **256 KiB (262.144 byte) setelah dekompresi**. Batas berlaku untuk forecast, explanation, dan chat. Body dibaca bertahap; pemeriksaan tidak bergantung pada header `Content-Length`, sehingga respons chunked dan gzip juga dibatasi. Ini batas tetap pada adapter, tanpa variabel environment baru. Angka tersebut membatasi body yang diterima, bukan total penggunaan memori proses.

Jika body melewati batas, backend membatalkan stream dan menghasilkan `AI_BAD_RESPONSE` (502) untuk forecast/chat, atau `EXPLANATION_BAD_RESPONSE` untuk explanation. Respons terlalu besar dan JSON rusak tidak di-retry. Dalam alur prediksi, kegagalan explanation tetap memakai fallback; runner kontrak langsung tetap melaporkannya gagal. Payload bisnis, bentuk respons API, dan aturan minimum riwayat tidak berubah.

Body error HTTP dibatalkan sebelum retry/fallback, tanpa membaca atau mencetak detail upstream. Timeout tetap meliputi pembacaan body, termasuk ketika header sudah diterima tetapi respons berhenti terkirim. Forecast tetap maksimal satu retry dalam deadline bersama; explanation dan chat tidak di-retry. Pembatalan eksplisit mengikuti [panduan pengelolaan response body Undici](https://github.com/nodejs/undici#garbage-collection).

Tes lokal `tests/ai-response.test.js` dan `e2e/ai-response.test.js` mencakup batas byte, UTF-8 terpotong antarchunk, BOM, JSON kosong/rusak, pembatalan sebelum retry, respons gzip/chunked terlalu besar, serta timeout body dan deadline bersama. Server AE dalam tes ini hanya simulasi lokal; belum membuktikan layanan AE asli tersedia.

## Setelah tes layanan langsung lulus

1. Sepakati dengan AE/DS pemetaan produk, satuan, nilai produksi null, dan `recommendation_rule_version`. Backend tidak mengarang buffer produksi.
2. Pasang URL/key AE pada environment backend staging melalui pengelola deployment. Skrip pemeriksaan ini tidak mengubah konfigurasi Vercel.
3. Pastikan data uji memenuhi minimum default 7 tanggal per produk pada window 56 hari yang berakhir di data terbaru. Dataset historis dapat dibaca tanpa menggeser tanggal; periksa data_age_days/note. Nol asumsi hanya berasal dari aturan panel dataset DS lengkap, bukan dibuat manual untuk melewati minimum. Fixture runner offline tetap memakai 14 tanggal sebagai variasi pengujian, bukan aturan minimum aplikasi.
4. Uji pembuatan prediksi melalui API staging dengan data yang memang diizinkan, kemudian verifikasi snapshot, hasil per produk, riwayat, dan fallback. Ini tahap terpisah karena membuat `prediction_runs`/`prediction_items` dan memanggil AE dari Vercel.
5. Catat evaluasi MAE/MAPE memakai prediksi dan penjualan aktual yang sebanding. Tes bentuk kontrak tidak membuktikan akurasi, penurunan waste, atau kualitas keputusan bisnis.

Pengembangan halaman frontend tidak diperlukan untuk menjalankan pemeriksaan backend ini.
