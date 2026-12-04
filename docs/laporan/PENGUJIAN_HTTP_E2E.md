# Pengujian HTTP backend Bananettes

> LAPORAN HISTORIS v1.3 — pemeriksaan 29–30 November 2026. Hasil dan skenario di bawah berlaku pada revisi saat itu. Untuk hasil v1.4, lihat [laporan implementasi](BACKEND_SEDERHANA_v1.4.md); untuk menjalankan tes saat ini, ikuti [README backend](../../backend/README.md#pengujian).

Pengujian ini menjalankan entry server backend asli sebagai proses terpisah, PostgreSQL lokal sementara, dan server HTTP AE tiruan. Tujuannya memeriksa alur antarlayanan sebelum AE asli tersedia.

## Hasil lokal terbaru — pembacaan respons AE

Pada 30 November 2026, penguatan adapter AE lulus **38/38 hasil E2E**, **85 tes unit/kontrak dengan 2 suite PostgreSQL terpisah dilewati**, **4 pemeriksaan kontrak AE offline**, serta lint. Suite E2E tetap memakai PostgreSQL lokal sementara dan membersihkannya setelah selesai.

`backend/e2e/ai-response.test.js` menambah delapan pemeriksaan HTTP nyata: batas body dengan Content-Length/chunked/gzip, pembatalan body 503 sebelum retry, timeout body untuk forecast/explanation/chat, dan deadline bersama antarretry. Kasus body yang sengaja tidak diselesaikan juga memeriksa koneksinya ditutup setelah pembatalan. Tes ini memakai AE simulasi lokal; tidak melakukan deployment, perubahan database staging, atau pemanggilan model asli.

## Hasil tes tulis staging sebelumnya

Pada 29 November 2026 (WITA), output terminal pengelola mengonfirmasi:

| Pemeriksaan | Hasil |
|---|---|
| HTTP E2E termasuk runner staging dan pemulihan koneksi | 23 lulus, 0 gagal, 0 dilewati; hitungan Node mencakup induk suite |
| Tes tulis API Vercel staging | 16 pemeriksaan lulus; cleanup lulus |
| Pemulihan run staging sebelumnya | Cleanup akun, produk, penjualan, dan log impor berhasil |
| Tes logika/regresi terbaru tanpa URL database tes | 68 lulus, 0 gagal, 2 suite PostgreSQL dilewati |
| ESLint dan pemeriksaan whitespace Git | Lulus |

Runner `backend/tools/test-staging-write.js` menguji POST/PATCH/DELETE, duplikat, produksi null/nol, impor CSV/XLSX, audit penolakan, dan dashboard pada proyek staging. Target API dikunci, akun/produk diberi ID run unik, dan cleanup menggunakan koneksi baru serta penanda yang harus cocok. Jurnal pemulihan disimpan lokal sampai cleanup berhasil dan dikecualikan dari Git/Vercel.

`backend/e2e/staging-write.test.js` menguji runner lewat PostgreSQL dan HTTP lokal, termasuk respons hilang setelah INSERT, ID respons milik penjualan lain, penanda cleanup berbeda, dan koneksi fixture yang sudah ditutup. Kasus ini menjaga agar pemulihan tidak menghapus data di luar run.

Hasil staging tidak menguji prediksi/AE asli atau browser frontend. Hasil CI setelah push masih perlu diperiksa. Petunjuk operasional terbaru tersedia di [README backend](../../backend/README.md#staging-dan-deployment).

## Hasil awal sebelum penambahan tes tulis staging

Pemeriksaan akhir oleh agent pada 29 November 2026 (WITA):

| Pemeriksaan | Hasil |
|---|---|
| HTTP E2E | 17 lulus, 0 gagal, 0 dilewati; hitungan Node mencakup induk suite |
| Regresi backend dengan dua database PostgreSQL terpisah | 71 lulus, 0 gagal, 0 dilewati |
| ESLint dan pemeriksaan whitespace Git | Lulus |
| Cleanup | Database sementara dan proses E2E ditutup/dibersihkan |

## Perubahan

- `backend/e2e/harness.js`: menyediakan database/akun/port tes, migrasi dan seed, proses backend, serta cleanup. Hanya koneksi admin PostgreSQL loopback yang diterima. Variabel `DATABASE_URL` operasional dan `.env` pengguna tidak digunakan sebagai target tes.
- `backend/e2e/http.test.js`: menjalankan 15 skenario melalui HTTP, ditambah pengaman target database. Multipart memakai `FormData` nyata; tidak menggunakan inject/middleware mock.
- `backend/tools/mock-ai.js`: mendukung pemeriksaan API key, penangkapan terbatas payload/request ID tanpa menyimpan key, respons rusak, serta penundaan untuk menguji timeout. Opsi lama tetap tersedia. Server ini hanya simulasi lokal.
- `backend/src/server.js` dan `config.js`: menambahkan opsi `HOST` supaya proses E2E mendengarkan di loopback; default server `0.0.0.0`. Log startup diperbaiki dari v1.2 ke v1.3. Entry Vercel tidak berubah.
- `package.json`, README, `.env.example`, dan workflow CI: menambahkan perintah dan petunjuk pengujian. GitHub Actions akan menjalankan E2E setelah tes yang sudah ada.

## Cakupan

Alur: login → input tanpa produksi → PATCH isi/kosong → impor valid dan rollback impor invalid → ringkasan kelengkapan → 14 hari riwayat → forecast AE tiruan → penyimpanan hasil dan replay idempotensi → fallback/retry/timeout → evaluasi → hapus satu penjualan tes.

Evaluasi menggunakan fixture prediksi historis berlabel E2E di database sementara dan penjualan yang dimasukkan melalui HTTP. Ini menguji rumus serta pemilihan data evaluasi, bukan akurasi model atau penurunan waste sebenarnya. AE tiruan menerima API key yang dibuat khusus selama tes; kredensial asli tidak digunakan.

## Menjalankan kembali

Tambahan 30 November 2026: `backend/e2e/prediction-readiness.test.js` menguji endpoint JWT `GET /predictions/readiness` melalui HTTP dan PostgreSQL lokal. Cakupannya meliputi batas 13/14 hari, tanggal awal/akhir jendela, pengecualian data lama/masa depan/sintetis, produk nonaktif, produksi null versus nol, konsistensi penolakan POST prediksi, serta run processing lama yang tetap tidak berubah. Seluruh pemeriksaan kesiapan tidak memanggil AE. Tes unit juga memeriksa pergantian tanggal WITA dan rollback transaksi baca yang gagal.

Hasil lokal setelah penambahan ini: **30/30 E2E lulus**, **79 tes unit/kontrak lulus dengan 2 suite PostgreSQL terpisah dilewati**, dan lint lulus. E2E tetap menjalankan PostgreSQL nyata pada database sementara; hasil ini belum memverifikasi endpoint baru di Vercel atau AE asli. Smoke test deployment kini menyertakan pemeriksaan kesiapan data tanpa mensyaratkan `data_ready: true`.

```sh
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
npm run test:e2e
```

PostgreSQL lokal harus aktif; pengguna database perlu izin `CREATEDB`. Default koneksi admin adalah `postgresql://localhost:5432/postgres` dengan pengguna OS. Untuk konfigurasi lokal lain gunakan `E2E_ADMIN_DATABASE_URL` pada environment proses. Jangan salin koneksi Neon. URL remote serta URL dengan query/hash ditolak sebelum membuat database.

Untuk pemeriksaan deployment yang hanya membaca data dan login, gunakan `npm run test:deployed`; itu skrip terpisah, tidak dijalankan otomatis oleh E2E. Pengujian Vercel 21 lulus yang dilaporkan sebelumnya tidak diulang pada pekerjaan ini karena tidak ada perubahan entry/rute deployment.

## Batas dan langkah berikutnya pada pengujian awal

1. Hasil ini belum menguji operasi tulis pada Vercel, backend AE asli, atau GitHub Actions setelah push.
2. Setelah FE memberikan alamat aplikasinya, sesuaikan CORS dan uji alur browser bersama FE. Port FE selain 5173 membutuhkan origin yang sesuai.
3. Untuk menguji operasi tulis di Vercel, siapkan deployment dan database pengujian terpisah agar data dummy tidak masuk data operasional.
4. Ketika AE tersedia, uji kontrak v1.3 termasuk produksi null, aturan rekomendasi dan batas waktu. DS tetap perlu mengonfirmasi grain, satuan produk, dan dataset riil.
5. Penggantian kredensial yang pernah terlihat di screenshot masih menjadi tindakan terpisah; pengujian ini tidak merotasi kredensial atau mengubah environment Vercel.

Agent tidak melakukan commit, push, merge, maupun deployment. Perubahan `.gitignore` yang sudah ada sebelum pekerjaan ini tidak diedit.
