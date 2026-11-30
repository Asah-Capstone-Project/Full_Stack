# Backend Bananettes v1.3

[Kembali ke panduan proyek](../README.md) · [Panduan frontend](../frontend/README.md) · [Kontrak API](../docs/Kontrak_API_v1.3.md) · [Koleksi Postman](../docs/Bananettes_SPK_v1.3.postman_collection.json)

REST API untuk autentikasi pemilik, produk, penjualan harian, impor CSV/XLSX, dashboard, riwayat prediksi, dan komunikasi dengan layanan AE. Stack: Node.js, Express, PostgreSQL, JWT, bcrypt, Joi, dan node-pg-migrate. Versi dependensi mengikuti `package-lock.json`.

## Status dan alamat API

| Lingkungan | Base URL | Penggunaan |
|---|---|---|
| Lokal | `http://localhost:3000/api/v1` | Pengembangan dengan database lokal; port mengikuti `.env`. |
| Staging | [https://bananettes-spk-api-staging.vercel.app/api/v1](https://bananettes-spk-api-staging.vercel.app/api/v1) | Integrasi tim dengan proyek/database staging terpisah. |
| Deployment utama | `https://backend-lac-iota-44.vercel.app/api/v1` | Target bawaan `test:deployed`, bukan staging. |

**29 November 2026:** deployment staging berhasil dan **21 pemeriksaan lulus, 0 gagal**, berdasarkan output terminal deployment. Migrasi staging serta seed owner dan tiga produk sudah dijalankan. Health, readiness, login, pembacaan data, template, validasi filter, serta CORS `http://localhost:5173` lulus.

Pengujian lanjutan pada tanggal yang sama meluluskan **16 pemeriksaan tulis melalui Vercel dan cleanup**, berdasarkan output terminal pengelola. E2E lokal terbaru meluluskan **23 hasil, 0 gagal, 0 dilewati**. Alur browser frontend dan layanan AE asli masih perlu diuji. AE staging masih menunjuk localhost dan belum siap diuji dari Vercel. Akun staging diperoleh melalui kanal internal tim; password tidak disimpan dalam README.

## Isi panduan

- [Menjalankan backend lokal](#menjalankan-backend-lokal)
- [Integrasi dan Postman](#integrasi-dan-postman)
- [Pengujian](#pengujian)
- [Layanan AE dan data contoh](#layanan-ae-dan-data-contoh)
- [Impor dan temuan DS](#impor-dan-temuan-ds)
- [Deployment](#deployment)
- [Struktur backend](#struktur-backend)
- [Kendala yang sering ditemui](#kendala-yang-sering-ditemui)

## Menjalankan backend lokal

v1.3 menerima penjualan asli tanpa jumlah produksi. Input produksi yang tidak dikirim atau bernilai `null` disimpan sebagai `null`, dan sisa juga `null`. Angka nol hanya untuk produksi yang benar-benar tercatat nol. [Kontrak aktif](../docs/Kontrak_API_v1.3.md) dan [catatan revisi, perintah pengujian, serta tindak lanjut](../docs/REVISI_v1.3_DAN_LANGKAH_SELANJUTNYA.md) menjadi acuan integrasi.

Kebutuhan: Node.js **22.13+** (Node 22 dipakai Backend CI), npm, dan PostgreSQL **15+**. Buat database khusus pengembangan, misalnya `bananettes_dev`, melalui DBeaver, `createdb`, atau alat PostgreSQL tim. Mulai dari root repository, kemudian tetap berada di folder `backend` untuk seluruh perintah berikutnya.

```sh
cd backend
npm ci
cp -n .env.example .env
```

`npm ci` memasang dependensi sesuai lockfile. `cp -n` membuat `.env` tanpa menimpa file yang sudah ada; contoh ini untuk macOS/Linux. Di Windows, salin template melalui editor jika perlu.

Edit `.env` di laptop masing-masing. Contoh koneksi lokal: `postgresql://USER:PASSWORD@localhost:5432/bananettes_dev`. File `.env` tidak dibagikan ke tim atau dimasukkan ke Git.

Konfigurasi utama yang perlu disesuaikan:

| Variabel | Nilai / fungsi |
|---|---|
| `DATABASE_URL` | Koneksi database pengembangan. Neon memerlukan SSL; koneksi langsung untuk migrasi, pooled untuk runtime Vercel. |
| `JWT_SECRET` | String acak minimal 32 karakter, berbeda antarlingkungan. |
| `SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD` | Akun awal untuk seed; login memakai email. Password minimal 8 karakter, maksimal 72 byte. |
| `PORT` | `3000` untuk panduan lokal ini. |
| `HOST` | Default `0.0.0.0`; dapat diisi `127.0.0.1` untuk akses dari laptop sendiri. Tidak dipakai entry Vercel. |
| `CORS_ORIGIN` | `http://localhost:5173` untuk FE lokal; beberapa origin dipisah koma, tanpa path. |
| `BUSINESS_TIMEZONE` | `Asia/Makassar`. |
| `JWT_EXPIRES_IN` | `1h`. |
| `TRUST_PROXY_HOPS` | `0` untuk lokal langsung; `1` pada deployment Vercel proyek ini. |
| `AE_BASE_URL`, `AE_API_KEY` | URL dan key layanan AE; mock lokal memakai `http://127.0.0.1:8000`. |

Opsi timeout, batas unggahan, minimum riwayat, dan insights ada di [.env.example](.env.example) serta [config.js](src/v12/config.js). Variabel yang sudah diekspor di terminal dapat mengalahkan `.env`; periksa jika tujuan database atau akun tidak sesuai.

Untuk **database pengembangan baru**, jalankan migrasi dan seed awal, lalu nyalakan server:

```sh
npm run migrate up
npm run seed
npm run dev
```

Migrasi mengubah skema database yang ditunjuk `DATABASE_URL`; seed mengubah akun/produk. `npm run dev` memantau perubahan file. Untuk menjalankan server tanpa pemantauan perubahan, gunakan `npm start`.

Migrasi membuat enam tabel inti sesuai PDM v1.2 lalu menjalankan migrasi produksi opsional v1.3. File `sql/Bananettes_Schema.sql` tetap menjadi baseline v1.2 karena dibaca migrasi lama; jangan mengeditnya untuk menerapkan v1.3. Lima migrasi awal tetap disertakan agar database v0.1 dapat di-upgrade. Data lama diarsipkan di schema `legacy_v01`, dengan akun, produk, dan penjualan dipetakan ke UUID baru. Untuk database v0.1 berisi data, baca [panduan upgrade](../docs/UPGRADE_v1.2.md) dahulu. Database v1.2 cukup menjalankan `npm run migrate up`; seed ulang tidak diperlukan.

`npm run seed` membuat atau memperbarui akun dari environment serta tiga produk. Seed ulang mereset password akun yang emailnya sama dan menaikkan `token_version`, sehingga token lamanya tidak berlaku. Ambil ID produk dari API; jangan menyalin UUID contoh di dokumentasi.

API lokal: `http://localhost:3000/api/v1`. Login memakai **email**, token berlaku satu jam. Health check: `/api/v1/health`. Readiness database: `/api/v1/health/ready`.

Periksa melalui terminal lain:

```sh
curl http://localhost:3000/api/v1/health
curl http://localhost:3000/api/v1/health/ready
```

Health harus menunjukkan versi `1.3.0` dan status `ok`. Readiness memeriksa koneksi database, bukan kelengkapan migrasi atau kesiapan AE.

## Integrasi dan Postman

1. Impor [koleksi Postman v1.3](../docs/Bananettes_SPK_v1.3.postman_collection.json).
2. Atur `base_url` ke lokal atau staging. Isi `email` dan `password` milik lingkungan tersebut pada konfigurasi lokal Postman.
3. Jalankan `GET /health`, `GET /health/ready`, lalu `POST /auth/login`.
4. Koleksi menyimpan `access_token` setelah login berhasil. Jalankan `GET /auth/me` dan `GET /products`; koleksi juga mengambil `product_id` pertama.
5. Pilih request yang dibutuhkan. Koleksi memuat request tulis/hapus; jangan menjalankan seluruh koleksi terhadap database operasional.

Login menerima body `{ "email": "...", "password": "..." }`. Token berada pada `data.access_token`. Endpoint selain `/health`, `/health/ready`, dan `/auth/login` membutuhkan header `Authorization: Bearer <token>`, termasuk pemeriksaan kesiapan prediksi.

Respons JSON sukses memakai `success`, `data`, dan `meta`; respons gagal memakai `success`, `error`, dan `meta`. FE membaca `error.code` untuk penanganan. `X-Request-Id` cocok dengan `meta.request_id` dan dapat disertakan dalam laporan kendala. Template unduhan, preflight, dan DELETE sukses tidak memakai envelope JSON yang sama.

Pagination menggunakan `page` dan `limit`, dengan total pada `meta`. Tanggal usaha memakai `YYYY-MM-DD` dalam WITA. Field desimal/uang berbentuk string, misalnya `"15000.00"`. Ambil UUID produk dari API.

| Kelompok | Path utama, dengan awalan `/api/v1` |
|---|---|
| Pemeriksaan | `/health`, `/health/ready` |
| Akun dan produk | `/auth/login`, `/auth/me`, `/products`, `/products/{id}` |
| Penjualan | `/sales`, `/sales/{id}` |
| Template dan impor | `/sales/template?format=csv`, `/sales/template?format=xlsx`, `/sales/imports` |
| Prediksi | `/predictions/readiness`, `/predictions`, `/predictions/{id}` |
| Dashboard | `/dashboard/summary`, `/dashboard/sales-trend`, `/dashboard/waste`, `/dashboard/top-products`, `/dashboard/prediction-evaluation`, `/dashboard/insights`, `/dashboard/last-update` |
| Asisten tambahan | `/assistant/chat` |

Metode HTTP, payload, dan respons lengkap tersedia di kontrak. Sesuaikan `CORS_ORIGIN` ketika port/domain FE berubah. Alamat FE deployment belum termasuk bukti pengujian CORS yang sudah dilaporkan.

### Memeriksa kesiapan data prediksi

Setelah login, jalankan **GET `/api/v1/predictions/readiness`** melalui Postman dengan token owner. Endpoint ini hanya membaca database; tidak membuat run prediksi, tidak memulihkan run lama, dan tidak memanggil AE.

- `data_ready` menunjukkan apakah semua produk aktif memenuhi minimum riwayat; `blocking_code` berisi `INSUFFICIENT_HISTORY`, `NO_ACTIVE_PRODUCTS`, atau `null`.
- Setiap produk memuat `recorded_days`, `required_days`, `missing_days` (kekurangan hari untuk mencapai minimum), dan `latest_sale_date` dalam jendela riwayat. Bawaan: minimal 14 hari tercatat dalam 56 hari sampai hari ini WITA, untuk target besok.
- Hanya data `actual` yang dihitung. Hari tanpa catatan tidak menjadi nol; penjualan nol yang memang dicatat tetap dihitung. Produksi boleh `null`. `production_recorded_days` dan `production_missing_days` hanya informasi kelengkapan produksi, bukan syarat prediksi.
- Data belum cukup tetap mendapat HTTP 200 dengan `data_ready: false`. Parameter query tidak didukung. `data_ready: true` bukan bukti AE tersedia, model akurat, atau proses prediksi pasti berhasil. POST prediksi selalu memeriksa ulang data terbaru.

Data Juni–Oktober yang berada di luar jendela berjalan tidak dihitung. Lengkapi dengan catatan aktual dari owner; jangan mengubah tanggal lama atau mengisi hari kosong dengan angka buatan untuk memenuhi minimum. Kontrak respons lengkap ada di [Kontrak API v1.3](../docs/Kontrak_API_v1.3.md).

Setelah perubahan ini di-deploy, smoke test `test:deployed` juga memeriksa endpoint tersebut. Status data belum siap tetap lolos smoke test jika struktur dan perhitungannya konsisten. Deployment lama yang belum memiliki endpoint ini perlu diperbarui terlebih dahulu.

## Pengujian

Semua perintah dijalankan dari `backend/`.

| Perintah | Fungsi dan dampak |
|---|---|
| `npm run lint` | Memeriksa kode dengan ESLint. |
| `npm test` | Tes kontrak/logika/middleware; dua suite PostgreSQL dilewati jika URL tes tidak diisi. |
| `npm run test:e2e` | Membuat database PostgreSQL lokal sementara, menjalankan backend dan AE tiruan melalui HTTP, kemudian membersihkannya. |
| `npm run test:deployed` | Login dan membaca API; target bawaan deployment utama. Untuk staging, gunakan perintah khusus di bawah. |
| `npm run test:staging:write -- --check` | Memvalidasi konfigurasi tes tulis staging tanpa koneksi jaringan atau perubahan data. |
| `npm run test:staging:write` | Membuat akun/produk sementara di staging, menguji penjualan dan impor melalui API Vercel, lalu membersihkan data uji. |
| `npm run test:ae:contract` | Memeriksa kontrak forecast/explanation dengan simulasi offline, tanpa jaringan/database. Mode layanan nyata dijelaskan dalam panduan AE. |
| `npm run deploy:staging -- --check` | Memvalidasi konfigurasi lokal tanpa menghubungi/mengubah Vercel. |

Catatan pengujian v1.3 sebelumnya mencatat lint lulus serta **71 tes lulus, 0 gagal, 0 dilewati** dengan PostgreSQL lokal. Setelah penambahan runner staging, `npm test` tanpa URL database tes mencatat **68 lulus, 0 gagal, 2 suite PostgreSQL dilewati**. [Laporan E2E 29 November 2026](../docs/PENGUJIAN_HTTP_E2E.md) mencatat hasil terbaru **23 lulus, 0 gagal, 0 dilewati** melalui HTTP dan PostgreSQL lokal. Integrasi AE pada suite tersebut memakai layanan tiruan; hasil ini tidak membuktikan AI asli.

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

CI menyiapkan PostgreSQL 16, menjalankan migrasi bersih, lalu mengaktifkan kedua suite tersebut. Periksa hasil eksekusi GitHub Actions pada PR terkait; konfigurasi workflow bukan bukti bahwa run terbaru sudah lulus.

### Alur lengkap melalui HTTP

```sh
npm run test:e2e
```

Prasyarat: dependensi backend terpasang dan PostgreSQL lokal berjalan pada `localhost:5432`; role PostgreSQL dengan nama pengguna OS memiliki izin `CREATEDB` serta akses database `postgres`. Jika layanan Homebrew belum berjalan, jalankan `brew services start postgresql@15`. Bila role/port lokal berbeda, atur `E2E_ADMIN_DATABASE_URL` pada environment proses, bukan `.env`; hanya host loopback (`localhost`, `127.0.0.1`, `::1`) diterima. URL dengan query/hash atau host remote ditolak. Jangan gunakan koneksi Neon.

Runner membuat database `bananettes_e2e_<acak>_test`, menerapkan tujuh migrasi, membuat akun/produk tes, menyalakan server AE tiruan dan proses `src/server.js` pada port lokal dinamis, lalu menguji lewat HTTP sungguhan. `.env` lokal serta variabel AE/database operasional tidak diwariskan ke proses seed/backend. Database, proses, dan folder sementara dibersihkan setelah tes, termasuk saat assertion gagal. Penghentian paksa OS/SIGKILL tidak dapat dijamin menjalankan cleanup.

Cakupan: login/CORS, produksi null/terisi/nol, PATCH, duplikat, transaksi impor multipart CSV/XLSX, dashboard, minimum riwayat, pengiriman API key/request ID ke AE, snapshot/idempotensi, fallback penjelasan, retry 503, respons AE tidak valid, timeout, evaluasi, chat, dan DELETE. Semua data dibuat untuk pengujian dalam database sementara. Fixture prediksi historis untuk evaluasi ditulis langsung ke database tes karena prediksi besok belum dapat dievaluasi hari ini; bukan hasil backtest model asli.

Workflow Backend CI menjalankan `npm run test:e2e` setelah `npm test`. Hasil GitHub Actions setelah push tetap perlu diperiksa. Operasi tulis Vercel diuji terpisah melalui runner staging di bawah; model AE asli dan origin frontend deployment tetap perlu diverifikasi saat tersedia. Lihat [laporan E2E](../docs/PENGUJIAN_HTTP_E2E.md) untuk hasil dan batas pengujian.

Suite E2E juga menjalankan skrip tes tulis staging melalui server HTTP dan database lokal sementara. Pengujian ini memeriksa cleanup setelah sukses, respons terputus setelah INSERT, respons API dengan ID penjualan milik data lain, serta penolakan cleanup ketika penanda produk tidak cocok. Pengalihan target ke localhost hanya tersedia di pengujian kode; perintah tes tulis staging tetap terkunci ke URL staging.

### Pemeriksaan deployment

Hasil staging 29 November 2026: **21 pemeriksaan lulus, 0 gagal**. Hasil terdahulu pada deployment utama tanggal 28 November juga mencatat 21 pemeriksaan lulus. Origin frontend deployment belum diuji.

Untuk menguji **staging tanpa deploy ulang**, isi `.env.staging` dengan kredensial owner staging yang benar, lalu jalankan contoh macOS/Linux berikut:

```sh
env -u SMOKE_EMAIL -u SMOKE_PASSWORD \
  -u SEED_OWNER_EMAIL -u SEED_OWNER_PASSWORD \
  DOTENV_CONFIG_PATH=.env.staging \
  SMOKE_BASE_URL=https://bananettes-spk-api-staging.vercel.app/api/v1 \
  SMOKE_ORIGIN=http://localhost:5173 \
  node --import=dotenv/config tools/smoke-deployed.js
```

Pastikan file staging tersedia dan kredensialnya lengkap agar tidak jatuh ke fallback akun `.env`. `--import=dotenv/config` memuat `.env.staging` sebelum skrip tes membaca akun. Di Windows, pengujian dapat dilakukan lewat Postman atau dengan mengatur environment proses yang sama.

Perintah berikut memakai **target bawaan deployment utama**, bukan staging:

```sh
npm run test:deployed
```

Target default adalah `https://backend-lac-iota-44.vercel.app/api/v1`. Skrip membaca kredensial dari `SMOKE_EMAIL`/`SMOKE_PASSWORD`, atau `SEED_OWNER_EMAIL`/`SEED_OWNER_PASSWORD` di `.env` lokal. Token, password, dan isi data usaha tidak dicetak. Jangan commit `.env`. Untuk target lain, isi `SMOKE_BASE_URL` dengan URL HTTPS yang dipercaya dan berakhir `/api/v1` tanpa garis miring tambahan; kredensial akan dikirim ke target itu. Redirect tidak diikuti. `SMOKE_ORIGIN` mengatur origin frontend yang diuji (default `http://localhost:5173`).

Pemeriksaan meliputi health/readiness, autentikasi, CORS preflight, produk, daftar penjualan, enam endpoint dashboard, template CSV/XLSX, dan penolakan filter tidak valid. Skrip hanya login dan membaca data; tidak membuat/mengubah/menghapus penjualan, impor, atau prediksi. Endpoint riwayat prediksi dan last-update sengaja tidak dipanggil karena dapat memulihkan status run lama. Ini bukan bukti bahwa operasi tulis di Vercel atau layanan AE asli telah lulus. Health yang gagal menghentikan seluruh pemeriksaan berikutnya sebelum kredensial login dikirim; respons 404 platform tidak dianggap lulus tes CORS. Login gagal menghentikan pemeriksaan yang memerlukan token, dan kegagalan apa pun menghasilkan exit code 1. Jangan menjalankan berulang cepat karena login dibatasi lima request per 15 menit.

### Tes tulis staging melalui Vercel

**Hasil terbaru, 29 November 2026:** output terminal pengelola mengonfirmasi pemulihan run sebelumnya berhasil, **23 hasil E2E lokal lulus, 0 gagal, 0 dilewati**, kemudian **16 pemeriksaan staging lulus dan cleanup lulus**. Akun, produk, penjualan, serta log impor run tersebut sudah tidak ada menurut pemeriksaan cleanup. Lint dan validasi konfigurasi juga lulus; `npm test` menghasilkan 68 lulus, 0 gagal, 2 suite PostgreSQL dilewati. Angka 21 pemeriksaan di atas adalah hasil smoke test baca yang terpisah.

Pada percobaan sebelumnya, runner berhenti saat tahap impor CSV valid dan cleanup gagal. Penyebab awal belum dapat dipastikan dari pesan lama. Perbaikan membuka koneksi baru untuk cleanup serta menampilkan nama pemeriksaan dan kode penyebab tanpa pesan eksternal yang mungkin berisi kredensial. Kasus E2E mencakup cleanup setelah koneksi fixture ditutup; hasil terbaru di atas memakai versi perbaikan ini.

Prasyarat: staging sudah memakai skema v1.3 dan laptop dapat menjangkau Neon serta API Vercel. `.env.staging` harus memuat `DATABASE_URL` Neon langsung, `DATABASE_URL_POOLED` untuk database yang sama, dan `JWT_SECRET` khusus staging. `.env` tetap diperlukan sebagai pembanding database/secret utama. Skrip membaca kedua file itu secara eksplisit, menolak database yang sama, serta tidak memakai kredensial owner atau koneksi database yang diwariskan dari shell. Nilai rahasia tidak dicetak.

Jalankan E2E lokal dahulu; lanjutkan ke staging hanya jika perintah sebelumnya berhasil:

```sh
npm run test:e2e && npm run test:staging:write -- --check && npm run test:staging:write
```

Target terkunci ke `https://bananettes-spk-api-staging.vercel.app/api/v1`; override `SMOKE_BASE_URL` ke alamat lain ditolak. Runner membuat akun dan produk sementara berpenanda `STAGING-WRITE-TEST <run-id>` lewat koneksi langsung, lalu memastikan akun/produk itu ditemukan oleh API dan token ditandatangani secret staging sebelum menulis penjualan. Akun owner dan tiga produk awal tidak digunakan sebagai fixture.

Enam belas pemeriksaan mencakup health/readiness, kesesuaian fixture dengan API, POST/PATCH/DELETE penjualan, duplikat, produksi kosong/nol/terisi, impor CSV/XLSX, penolakan impor tanpa penjualan parsial, audit impor, dan total dashboard. Tanggal data uji adalah 1–6 Januari 2000. Data dibuat sebagai catatan aktual sementara untuk menguji query operasional; produk sementara terlihat selama run, sehingga jalankan di luar sesi demo atau pemakaian staging oleh tim. Skrip tidak memanggil prediksi atau AE asli.

Setelah sukses maupun gagal, cleanup membuka koneksi database baru, memakai ID run dan penanda akun/produk yang persis cocok, lalu memeriksa bahwa akun, produk, penjualan, dan log impor run itu sudah hilang. Koneksi tes memakai TCP keepalive, tetapi kegagalan jaringan tetap dapat terjadi. Request tulis HTTP tidak diulang otomatis karena respons yang hilang belum tentu berarti perubahan gagal tersimpan. Cleanup tidak memakai rentang tanggal atau akun owner. Hasil sukses lengkap adalah `Result: 16 checks passed; cleanup passed.` beserta keterangan bahwa AE tidak dipanggil. Tidak perlu deploy ulang untuk memakai runner ini.

Jika koneksi terputus atau proses dihentikan paksa sehingga cleanup belum selesai, jurnal lokal di `.staging-write-tests/` dipertahankan. Folder ini dikecualikan dari Git dan unggahan Vercel; isinya ID run serta sidik koneksi database, tanpa password/token. Run berikutnya ditolak sampai jurnal diselesaikan. Gunakan ID yang ditampilkan runner:

```sh
npm run test:staging:write -- --cleanup <run-id>
```

Ganti `<run-id>` dengan UUID dari output. Perintah pemulihan memerlukan jurnal dan konfigurasi database staging yang sama; jangan menghapus jurnal untuk melewati pemeriksaan. Penanda yang berubah atau referensi data di luar fixture membuat cleanup dibatalkan agar bisa diperiksa dahulu. Jika login mendapat HTTP 429, tunggu sesuai batas login sebelum mencoba kembali.

## Layanan AE dan data contoh

[Panduan integrasi AE](../docs/INTEGRASI_AE.md) menjelaskan fixture nullable, konfigurasi terpisah `.env.ae`, dan perbedaan tes offline, validasi konfigurasi, serta tes layanan nyata. Hasil 30 November 2026: lint lulus, 77 tes logika/regresi lulus (2 suite database dilewati), 24 hasil E2E lokal lulus tanpa kegagalan, dan 4 pemeriksaan kontrak offline lulus. Pengujian ini belum memanggil model AE asli.

Adapter AE menolak redirect HTTP tanpa meneruskan API key; isi `AE_BASE_URL` dengan URL final. Pembuatan payload explanation dan validasinya dipakai bersama oleh aplikasi serta runner kontrak untuk menjaga kesesuaian schema nullable.

`AE_BASE_URL` menunjuk layanan AE. Backend memanggil `/v1/forecast` dan `/v1/explanations` sesuai kontrak, membawa UUID produk serta riwayat aktual. Hasil prediksi disimpan bersama snapshot input dan nama produk. Kegagalan forecast disimpan sebagai `failed`; kegagalan penjelasan tetap menghasilkan prediksi sukses dengan ringkasan `fallback`.

Untuk mencoba protokol dengan layanan tiruan, jalankan di terminal lain:

```sh
npm run mock:ai
```

Atur `AE_BASE_URL=http://127.0.0.1:8000`. Alamat localhost ini hanya untuk backend di laptop; Vercel tidak dapat menjangkau mock laptop melalui localhost. Mock hanya simulasi rata-rata, bukan model produksi. `MOCK_FAIL=predict npm run mock:ai` atau `MOCK_FAIL=explain npm run mock:ai` menyimulasikan kegagalan. Riwayat minimal default adalah 14 hari tercatat per produk aktif dalam 56 hari terakhir; tanggal yang tidak tercatat tidak diisi nol.

`npm run seed:sample` hanya bekerja pada database `_test`/`_demo` dalam environment nonproduction dan menandai data sebagai `synthetic`. Data ini sengaja tidak muncul dalam dashboard/prediksi operasional. Suite integrasi membuat fixture berbentuk aktual hanya di schema/database uji terisolasi.

Chat adalah fitur tambahan. Adapter saat ini memakai **`POST /v1/assistant/chat`**; URL upstream chat tidak ditetapkan secara eksplisit dalam referensi, sehingga harus disepakati dengan AE. Adapter memeriksa intent dan mengizinkan navigasi ke `/prediksi`, `/dashboard`, `/data-penjualan`, `/riwayat-prediksi`, `/panduan`. Jawaban/chat tidak disimpan.

## Impor dan temuan DS

Unduh `/sales/template?format=csv` atau `format=xlsx`, lalu unggah multipart dengan field `file` ke `/sales/imports`. CSV mendukung koma/titik koma dan UTF-8. XLSX standar mendukung teks, angka, tanggal Excel, shared strings/inline strings; formula, file terenkripsi, dan ZIP64 tidak diterima. Tidak ada evaluasi formula. Batas 4 MiB (4.194.304 byte) dan 10.000 baris data, pemeriksaan struktur ZIP serta ukuran hasil dekompresi diterapkan.

Lima header: `tanggal_transaksi,nama_produk,jumlah_terjual,total_harga,jumlah_produksi`. Header tetap wajib lengkap; isi `jumlah_produksi` boleh kosong. CSV harus tetap menyertakan pemisah kolom terakhir; XLSX mendukung sel terakhir kosong yang tidak ditulis aplikasi spreadsheet. Teks `null`, tanda `-`, formula, dan produksi negatif tidak diterima. Gunakan titik desimal tanpa pemisah ribuan. Impor bersifat atomik. Log penolakan tetap disimpan dengan `meta.import_id`. Bila unggahan berhenti sebelum file lengkap diterima, log menggunakan penanda nama `unggahan-tidak-terbaca` dan hash buffer kosong; hash tersebut tidak boleh dianggap hash file asli yang tidak diterima.

Satu baris adalah rekap satu produk per tanggal. DS perlu mengagregasi transaksi dan menyamakan satuan sebelum impor; backend tidak menjumlahkan duplikat secara otomatis. Jangan membuat baris nol dari daftar pricelist. Data produksi estimasi/dummy tidak diisi ke penjualan operasional. Bila produksi diisi, aturan `quantity_sold <= quantity_produced` tetap berlaku dalam model sisa sederhana tanpa stok bawaan.

Dashboard tetap menghitung pendapatan dan penjualan ketika produksi tidak diketahui. Total produksi, total sisa, dan persentase sisa menjadi `null` bila satu pun baris penjualan dalam kelompok belum memiliki produksi, atau kelompok tidak memiliki catatan. Field `production_recorded_entries`, `production_missing_entries`, dan `production_completeness_percent` menjelaskan kelengkapannya dibanding **baris penjualan yang tercatat**, bukan seluruh hari kalender. `completeness_percent` pada summary tetap mengukur kelengkapan catatan penjualan terhadap produk × hari. Frontend menampilkan nilai tidak diketahui sebagai “Belum tersedia”, tidak mengubahnya menjadi nol.

Riwayat ke AE dapat memuat `quantity_produced: null` dan `waste_quantity: null`. Penjelasan menerima jumlah hari tercatat dan jumlah hari dengan produksi diketahui; `avg_waste` hanya tersedia jika seluruh baris periode tujuh hari yang tercatat memiliki produksi. Persetujuan adapter AE asli untuk nilai nullable masih perlu diuji. MAE/MAPE tetap menggunakan penjualan aktual.

Respons sukses AE dibatasi **256 KiB setelah dekompresi**, termasuk gzip/chunked. Body terlalu besar atau JSON rusak ditolak tanpa retry; kegagalan explanation tetap dapat memakai fallback. Body error HTTP dibatalkan sebelum retry dan timeout tetap berlaku selama pembacaan body. Tidak ada konfigurasi atau migrasi baru untuk batas ini. Lihat [panduan integrasi AE](../docs/INTEGRASI_AE.md#batas-pembacaan-respons-ae) untuk pemetaan error dan pengujiannya.

Simpan temuan DS yang telah diverifikasi ke `backend/data/insights.json`, mengikuti struktur `docs/contoh_insights.json`. Jangan menganggap isi contoh sebagai hasil analisis riil. Ganti UUID contoh dengan UUID produk aktual. Tanpa berkas DS yang valid, API mengembalikan daftar kosong beserta keterangan. Temuan hanya tampil bila seluruh periodenya ada dalam filter dan produknya cocok.

## Deployment

### Vercel staging

Proyek `dirandd/bananettes-spk-api-staging` dan database staging saat ini sudah tersedia; migrasi serta seed awal tidak perlu diulang hanya untuk redeploy. Pengelola deployment perlu akses proyek tersebut dan login Vercel CLI.

Untuk deployment staging, siapkan `.env.staging` lokal berisi koneksi Neon langsung (`DATABASE_URL`), koneksi pooled (`DATABASE_URL_POOLED`), JWT secret khusus staging, kredensial owner staging, dan origin frontend. File `.env.staging` mengikuti format `.env.example`, dengan tambahan `DATABASE_URL_POOLED`. Migrasi serta seed staging harus sudah selesai. Jalankan dari folder `backend` pada terminal yang memiliki akses internet dan sudah login Vercel:

```sh
npm run deploy:staging -- --check
npm run deploy:staging
```

Perintah pertama hanya memvalidasi konfigurasi lokal. Perintah kedua menggunakan Vercel CLI 68.0.0, memeriksa proyek yang sudah ada, memasang variabel runtime dari `.env.staging`, deploy, lalu menjalankan pemeriksaan API dengan akun staging. `--prod` di sini adalah environment production **di proyek staging**, dengan target proyek disebut eksplisit pada setiap perubahan; tautan `.vercel` utama tetap dipertahankan. Koneksi pooled dipasang sebagai `DATABASE_URL`, proxy disetel ke `1`, dan kredensial seed tidak dipasang di Vercel. Nilai rahasia dikirim lewat stdin. Skrip tidak menjalankan migrasi/seed atau mengubah data penjualan. Jika proses berhenti, variabel yang berhasil dipasang tetap tersimpan; perintah dapat dijalankan ulang. Jika smoke test gagal, skrip menampilkan perintah inspeksi build. `.vercelignore` mengecualikan `.env*` dari unggahan. AE asli tetap perlu diuji saat endpoint tersedia. Pemeriksaan login jangan diulang cepat karena batas lima percobaan per 15 menit. Deployment jarak jauh belum terverifikasi hanya dengan `--check`.

### Konfigurasi Vercel dan deployment utama

Backend di-deploy ke Vercel sebagai satu Vercel Function. `index.js` di folder ini adalah entry yang dideteksi Vercel. `vercel.json` menetapkan preset `express` secara eksplisit serta region `sin1` (Singapore) agar dekat dengan Neon, sehingga proyek baru tidak bergantung pada deteksi framework atau preset dashboard. `src/server.js` tetap dipakai untuk menjalankan server di lokal.

- Deploy dari folder `backend` dengan Vercel CLI: `npx vercel` untuk preview, `npx vercel --prod` untuk produksi. Deploy hanya dari `main` yang bersih dan sudah di-pull.
- Environment variable di Vercel: `DATABASE_URL` (Neon **pooled**), `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, `CORS_ORIGIN`, `BUSINESS_TIMEZONE=Asia/Makassar`, `TRUST_PROXY_HOPS=1`, serta `AE_BASE_URL` dan `AE_API_KEY` setelah layanan AE siap.
- Migrasi dan seed tidak dijalankan Vercel. Migrasi memakai koneksi Neon langsung; seed hanya untuk penyiapan akun atau perubahan yang disengaja, bukan setiap redeploy.
- Batas unggahan file aplikasi adalah 4 MiB, menyisakan ruang bagi multipart dalam batas body request Vercel.
- Pemulihan prediksi yang macet dijalankan setiap kali daftar, detail, atau pembuatan prediksi diminta, sehingga tidak bergantung pada timer.
- Rate limit tersimpan di memori per instance, jadi batasnya berlaku per instance.
- `data/insights.json` belum ikut dibundel ke Vercel; endpoint insights mengembalikan daftar kosong sampai file DS tersedia dan pengaturannya ditambahkan.

### Render (cadangan)

`render.yaml` menggunakan port dari environment, health `/api/v1/health`, JWT satu jam, Node 22, dan satu proxy tepercaya. Lokal gunakan `TRUST_PROXY_HOPS=0`. Di Render di belakang satu proxy gunakan `1`; jangan menaikkan tanpa mengetahui jalur jaringan. Rate limit memakai memory process, cocok untuk satu instance; deployment multi-instance memerlukan penyimpanan rate limit bersama.

Build Render menjalankan `npm ci` dan migrasi; seed akun hanya diperlukan untuk penyiapan akun awal. Deployment Render belum diverifikasi dalam hasil staging ini.

## Struktur backend

| Lokasi | Fungsi |
|---|---|
| `index.js` | Entry Express untuk Vercel. |
| `src/server.js`, `src/app.js` | Startup lokal dan perakitan aplikasi. |
| `src/v12/` | Implementasi aktif v1.3: route, validasi, penjualan, impor, dashboard, prediksi, adapter AE. Nama folder dipertahankan dari versi sebelumnya. |
| `src/database/pool.js` | Pool koneksi PostgreSQL. |
| `migrations/`, `sql/` | Riwayat migrasi, baseline skema, SQL pendukung. |
| `scripts/` | Seed owner/produk dan data sintetis. |
| `tools/` | Mock AE, smoke test, tes tulis beserta cleanup, deployment staging. |
| `tests/`, `e2e/` | Tes logika/integrasi serta alur HTTP. |
| `data/error-codes.json` | Katalog error yang dipakai aplikasi. |

Enam tabel inti adalah `users`, `products`, `sales_imports`, `daily_sales`, `prediction_runs`, dan `prediction_items`. Detail hubungan mengikuti skema/migrasi dan kontrak API.

## Kendala yang sering ditemui

| Gejala | Pemeriksaan awal |
|---|---|
| Semua endpoint Vercel 404 tanpa envelope aplikasi | Pastikan folder deploy `backend`, preset `express`, dan entry `index.js`; periksa build lalu deploy ulang. |
| Health sukses, readiness gagal | Periksa tujuan database, SSL, dan kredensial lingkungan tersebut. Readiness sukses belum membuktikan migrasi lengkap. |
| Login ditolak | Gunakan akun dari lingkungan yang sama. Seed ulang mengganti password/token; respons 429 berarti tunggu sesuai `Retry-After`. |
| Postman berhasil, browser gagal | Cocokkan origin FE lengkap, termasuk port, dengan `CORS_ORIGIN`. |
| Prediksi belum bisa dijalankan | Periksa minimum riwayat dalam window, data aktual tiap produk aktif, dan keterjangkauan AE dari server. |
| Data dummy tidak muncul pada dashboard | Data `synthetic` memang dikecualikan dari query operasional. |
| Produksi/sisa tampil `null` | Periksa kelengkapan produksi; nilai yang belum diketahui memang tidak diubah menjadi nol. |

Saat melaporkan kendala, sertakan lingkungan, endpoint, status HTTP, `error.code`, dan `request_id` jika ada. Jangan menyertakan password, token, atau connection string.
