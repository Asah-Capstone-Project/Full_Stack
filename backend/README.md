# Menjalankan backend Bananettes v1.3

v1.3 menerima penjualan asli tanpa jumlah produksi. Input produksi yang tidak dikirim atau bernilai `null` disimpan sebagai `null`, dan sisa juga `null`. Angka nol hanya untuk produksi yang benar-benar tercatat nol. [Kontrak aktif](../docs/Kontrak_API_v1.3.md) dan [catatan revisi, perintah pengujian, serta tindak lanjut](../docs/REVISI_v1.3_DAN_LANGKAH_SELANJUTNYA.md) menjadi acuan integrasi.

Kebutuhan: Node.js 22.13+ (disarankan Node 22), npm, PostgreSQL 15+. Jalankan perintah berikut dari folder `backend`. Database harus khusus proyek ini.

```sh
npm ci
cp .env.example .env
```

Isi `.env`: `DATABASE_URL`, `JWT_SECRET` acak minimal 32 karakter, `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`, `CORS_ORIGIN`, dan `AE_BASE_URL`. Contoh database lokal: `postgresql://USER:PASSWORD@localhost:5432/bananettes_dev`. Password owner 8–72 byte. File `.env` tidak dibagikan ke tim atau dimasukkan ke Git.

```sh
npm run migrate up
npm run seed
npm start
```

Migrasi membuat enam tabel inti sesuai PDM v1.2 lalu menjalankan migrasi produksi opsional v1.3. File `sql/Bananettes_Schema.sql` tetap menjadi baseline v1.2 karena dibaca migrasi lama; jangan mengeditnya untuk menerapkan v1.3. Lima migrasi awal tetap disertakan agar database v0.1 dapat di-upgrade. Data lama diarsipkan di schema `legacy_v01`, dengan akun, produk, dan penjualan dipetakan ke UUID baru. Untuk database v0.1 berisi data, baca [panduan upgrade](../docs/UPGRADE_v1.2.md) dahulu. Database v1.2 cukup menjalankan `npm run migrate up`; seed ulang tidak diperlukan.

`npm run seed` membuat atau memperbarui akun dari environment serta tiga produk. Seed ulang mereset password akun yang emailnya sama dan menaikkan `token_version`, sehingga token lamanya tidak berlaku. Ambil ID produk dari API; jangan menyalin UUID contoh di dokumentasi.

API lokal: `http://localhost:3000/api/v1`. Login memakai **email**, token berlaku satu jam. Health check: `/api/v1/health`. Readiness database: `/api/v1/health/ready`.

## Pengujian

Verifikasi v1.3 pada 28 November 2026: lint lulus; pengujian lengkap PostgreSQL lokal menghasilkan **71 lulus, 0 gagal, 0 dilewati**, termasuk pengulangan oleh agent pada dua database sementara yang dibersihkan setelah pengujian. Pengguna juga telah menjalankan migrasi v1.3 ke Neon dan deploy Vercel. Integrasi AE pada suite tetap memakai layanan tiruan; AE asli belum tersedia.

```sh
npm run lint
npm test
```

Tanpa variabel database pengujian, pengujian kontrak/logika/middleware dijalankan dan dua suite PostgreSQL dilewati. Pengujian middleware menggunakan stream request/response Node tanpa membuka port; pengujian layanan menggunakan pengganti database. Ini tidak menggantikan pengujian transaksi dan constraint PostgreSQL. Kasus v1.3 mencakup produksi kosong/nol/terisi, PATCH, CSV/XLSX, kelengkapan dashboard, dan snapshot serta konteks penjelasan AE.

Untuk menguji database nyata, sediakan database khusus dengan nama berakhiran `_test`. `TEST_DATABASE_URL` memakai schema sementara, kemudian membersihkan schema itu. Uji upgrade memerlukan **database kosong terpisah** berakhiran `_upgrade_test`; hasilnya dipertahankan untuk inspeksi, sehingga gunakan database kosong baru untuk mengulangnya. Kedua URL dibaca dari environment proses, bukan otomatis dari `.env` saat `npm test`.

```sh
TEST_DATABASE_URL='postgresql://USER:PASSWORD@localhost:5432/bananettes_test' \
TEST_UPGRADE_DATABASE_URL='postgresql://USER:PASSWORD@localhost:5432/bananettes_upgrade_test' \
npm test
```

CI menyiapkan PostgreSQL 16, menjalankan migrasi bersih, lalu mengaktifkan kedua suite tersebut. Konfigurasi CI sudah disertakan; hasil eksekusi GitHub Actions belum tersedia pada saat paket ini dibuat.

### Alur lengkap melalui HTTP

```sh
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
npm run test:e2e
```

Prasyarat: dependensi backend terpasang dan PostgreSQL lokal berjalan pada `localhost:5432`; role PostgreSQL dengan nama pengguna OS memiliki izin `CREATEDB` serta akses database `postgres`. Jika layanan Homebrew belum berjalan, jalankan `brew services start postgresql@15`. Bila role/port lokal berbeda, atur `E2E_ADMIN_DATABASE_URL` pada environment proses, bukan `.env`; hanya host loopback (`localhost`, `127.0.0.1`, `::1`) diterima. URL dengan query/hash atau host remote ditolak. Jangan gunakan koneksi Neon.

Runner membuat database `bananettes_e2e_<acak>_test`, menerapkan tujuh migrasi, membuat akun/produk tes, menyalakan server AE tiruan dan proses `src/server.js` pada port lokal dinamis, lalu menguji lewat HTTP sungguhan. `.env` lokal serta variabel AE/database operasional tidak diwariskan ke proses seed/backend. Database, proses, dan folder sementara dibersihkan setelah tes, termasuk saat assertion gagal. Penghentian paksa OS/SIGKILL tidak dapat dijamin menjalankan cleanup.

Cakupan: login/CORS, produksi null/terisi/nol, PATCH, duplikat, transaksi impor multipart CSV/XLSX, dashboard, minimum riwayat, pengiriman API key/request ID ke AE, snapshot/idempotensi, fallback penjelasan, retry 503, respons AE tidak valid, timeout, evaluasi, chat, dan DELETE. Semua data dibuat untuk pengujian dalam database sementara. Fixture prediksi historis untuk evaluasi ditulis langsung ke database tes karena prediksi besok belum dapat dievaluasi hari ini; bukan hasil backtest model asli.

Workflow Backend CI kini menjalankan `npm run test:e2e` setelah `npm test`. Ini belum membuktikan hasil GitHub Actions atau operasi tulis pada Vercel. Model AE asli dan origin frontend deployment tetap perlu diverifikasi saat tersedia. Lihat [laporan E2E](../docs/PENGUJIAN_HTTP_E2E.md) untuk hasil dan batas pengujian.

### Pemeriksaan deployment

Hasil eksekusi agent pada 28 November 2026: **21 pemeriksaan lulus, 0 gagal** pada domain default, termasuk login akun yang dikonfigurasi dan CORS origin lokal. Ini tidak memverifikasi origin deployment frontend yang belum diberikan.

```sh
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
npm run test:deployed
```

Target default adalah `https://backend-lac-iota-44.vercel.app/api/v1`. Skrip membaca kredensial dari `SMOKE_EMAIL`/`SMOKE_PASSWORD`, atau `SEED_OWNER_EMAIL`/`SEED_OWNER_PASSWORD` di `.env` lokal. Token, password, dan isi data usaha tidak dicetak. Jangan commit `.env`. Untuk target lain, isi `SMOKE_BASE_URL` dengan URL HTTPS yang dipercaya dan berakhir `/api/v1` tanpa garis miring tambahan; kredensial akan dikirim ke target itu. Redirect tidak diikuti. `SMOKE_ORIGIN` mengatur origin frontend yang diuji (default `http://localhost:5173`).

Pemeriksaan meliputi health/readiness, autentikasi, CORS preflight, produk, daftar penjualan, enam endpoint dashboard, template CSV/XLSX, dan penolakan filter tidak valid. Skrip hanya login dan membaca data; tidak membuat/mengubah/menghapus penjualan, impor, atau prediksi. Endpoint riwayat prediksi dan last-update sengaja tidak dipanggil karena dapat memulihkan status run lama. Ini bukan bukti bahwa operasi tulis di Vercel atau layanan AE asli telah lulus. Login gagal menghentikan pemeriksaan yang memerlukan token, dan kegagalan apa pun menghasilkan exit code 1. Jangan menjalankan berulang cepat karena login dibatasi lima request per 15 menit.

## Layanan AE dan data contoh

`AE_BASE_URL` menunjuk layanan AE. Backend memanggil `/v1/forecast` dan `/v1/explanations` sesuai kontrak, membawa UUID produk serta riwayat aktual. Hasil prediksi disimpan bersama snapshot input dan nama produk. Kegagalan forecast disimpan sebagai `failed`; kegagalan penjelasan tetap menghasilkan prediksi sukses dengan ringkasan `fallback`.

Untuk mencoba protokol dengan layanan tiruan, jalankan di terminal lain:

```sh
npm run mock:ai
```

Atur `AE_BASE_URL=http://127.0.0.1:8000`. Mock hanya simulasi rata-rata, bukan model produksi. `MOCK_FAIL=predict npm run mock:ai` atau `MOCK_FAIL=explain npm run mock:ai` menyimulasikan kegagalan. Riwayat minimal default adalah 14 hari tercatat per produk aktif dalam 56 hari terakhir; tanggal yang tidak tercatat tidak diisi nol.

`npm run seed:sample` hanya bekerja pada database `_test`/`_demo` dan menandai data sebagai `synthetic`. Data ini sengaja tidak muncul dalam dashboard/prediksi operasional. Suite integrasi membuat fixture berbentuk aktual hanya di schema/database uji terisolasi.

Chat adalah fitur tambahan. Adapter saat ini memakai **`POST /v1/assistant/chat`**; URL upstream chat tidak ditetapkan secara eksplisit dalam referensi, sehingga harus disepakati dengan AE. Adapter memeriksa intent dan mengizinkan navigasi ke `/prediksi`, `/dashboard`, `/data-penjualan`, `/riwayat-prediksi`, `/panduan`. Jawaban/chat tidak disimpan.

## Impor dan temuan DS

Unduh `/sales/template?format=csv` atau `format=xlsx`, lalu unggah multipart dengan field `file` ke `/sales/imports`. CSV mendukung koma/titik koma dan UTF-8. XLSX standar mendukung teks, angka, tanggal Excel, shared strings/inline strings; formula, file terenkripsi, dan ZIP64 tidak diterima. Tidak ada evaluasi formula. Batas 4 MB dan 10.000 baris, pemeriksaan struktur ZIP serta ukuran hasil dekompresi diterapkan.

Lima header: `tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi`. Header tetap wajib lengkap; isi `jumlah_produksi` boleh kosong. CSV harus tetap menyertakan pemisah kolom terakhir; XLSX mendukung sel terakhir kosong yang tidak ditulis aplikasi spreadsheet. Teks `null`, tanda `-`, formula, dan produksi negatif tidak diterima. Gunakan titik desimal tanpa pemisah ribuan. Impor bersifat atomik. Log penolakan tetap disimpan dengan `meta.import_id`. Bila unggahan berhenti sebelum file lengkap diterima, log menggunakan penanda nama `unggahan-tidak-terbaca` dan hash buffer kosong; hash tersebut tidak boleh dianggap hash file asli yang tidak diterima.

Satu baris adalah rekap satu produk per tanggal. DS perlu mengagregasi transaksi dan menyamakan satuan sebelum impor; backend tidak menjumlahkan duplikat secara otomatis. Jangan membuat baris nol dari daftar pricelist. Data produksi estimasi/dummy tidak diisi ke penjualan operasional. Bila produksi diisi, aturan `quantity_sold <= quantity_produced` tetap berlaku dalam model sisa sederhana tanpa stok bawaan.

Dashboard tetap menghitung pendapatan dan penjualan ketika produksi tidak diketahui. Total produksi, total sisa, dan persentase sisa menjadi `null` bila satu pun baris penjualan dalam kelompok belum memiliki produksi, atau kelompok tidak memiliki catatan. Field `production_recorded_entries`, `production_missing_entries`, dan `production_completeness_percent` menjelaskan kelengkapannya dibanding **baris penjualan yang tercatat**, bukan seluruh hari kalender. `completeness_percent` pada summary tetap mengukur kelengkapan catatan penjualan terhadap produk × hari. Frontend menampilkan nilai tidak diketahui sebagai “Belum tersedia”, tidak mengubahnya menjadi nol.

Riwayat ke AE dapat memuat `quantity_produced: null` dan `waste_quantity: null`. Penjelasan menerima jumlah hari tercatat dan jumlah hari dengan produksi diketahui; `avg_waste` hanya tersedia jika seluruh baris periode tujuh hari yang tercatat memiliki produksi. Persetujuan adapter AE asli untuk nilai nullable masih perlu diuji. MAE/MAPE tetap menggunakan penjualan aktual.

Simpan temuan DS yang telah diverifikasi ke `backend/data/insights.json`, mengikuti struktur `docs/contoh_insights.json`. Jangan menganggap isi contoh sebagai hasil analisis riil. Ganti UUID contoh dengan UUID produk aktual. Tanpa berkas DS yang valid, API mengembalikan daftar kosong beserta keterangan. Temuan hanya tampil bila seluruh periodenya ada dalam filter dan produknya cocok.

## Deployment

### Vercel (aktif)

Backend di-deploy ke Vercel sebagai satu Vercel Function. `index.js` di folder ini adalah entry yang dideteksi Vercel, dan `vercel.json` menetapkan region `sin1` (Singapore) agar dekat dengan Neon. `src/server.js` tetap dipakai untuk menjalankan server di lokal.

- Deploy dari folder `backend` dengan Vercel CLI: `npx vercel` untuk preview, `npx vercel --prod` untuk produksi. Deploy hanya dari `main` yang bersih dan sudah di-pull.
- Environment variable di Vercel: `DATABASE_URL` (Neon **pooled**), `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, `CORS_ORIGIN`, `BUSINESS_TIMEZONE=Asia/Makassar`, `TRUST_PROXY_HOPS=1`, serta `AE_BASE_URL` dan `AE_API_KEY` setelah layanan AE siap.
- Migrasi dan seed tidak dijalankan Vercel. Jalankan `npm run migrate up` dan `npm run seed` dari laptop dengan koneksi Neon langsung.
- Batas body request Vercel 4,5 MB, sehingga batas unggahan file adalah 4 MB.
- Pemulihan prediksi yang macet dijalankan setiap kali daftar, detail, atau pembuatan prediksi diminta, sehingga tidak bergantung pada timer.
- Rate limit tersimpan di memori per instance, jadi batasnya berlaku per instance.
- `data/insights.json` belum ikut dibundel ke Vercel; endpoint insights mengembalikan daftar kosong sampai file DS tersedia dan pengaturannya ditambahkan.

### Render (cadangan)

`render.yaml` menggunakan port dari environment, health `/api/v1/health`, JWT satu jam, nama environment v1.2, dan satu proxy tepercaya. Lokal gunakan `TRUST_PROXY_HOPS=0`. Di Render di belakang satu proxy gunakan `1`; jangan menaikkan tanpa mengetahui jalur jaringan. Rate limit memakai memory process, cocok untuk satu instance; deployment multi-instance memerlukan penyimpanan rate limit bersama.

Build Render menjalankan `npm ci` dan migrasi; seed akun hanya diperlukan untuk penyiapan akun awal. Revisi v1.3 ini belum menjalankan deployment atau mengubah database operasional.
