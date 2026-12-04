# Revisi produksi opsional dan langkah selanjutnya

> ARSIP v1.3 — catatan revisi 28 November 2026. Acuan aktif: [kontrak v1.4](../../aktif/Kontrak_API_v1.4.md). Status, langkah berikutnya, dan perintah Git di bawah merupakan catatan pekerjaan saat itu; gunakan [README backend](../../../backend/README.md) untuk prosedur saat ini.

Tanggal: 28 November 2026, WITA. Lingkup: kode backend dan dokumentasi di `Full_Stack`. Revisi ini menerima data penjualan yang produksi hariannya belum diketahui. Pengguna menjalankan sendiri perintah Git, migrasi database aplikasi, dan deployment. Tidak ada commit, push, atau perubahan database operasional yang dilakukan dalam pekerjaan ini.

## 1. Acuan yang diperiksa

Selain kode dan kontrak di `Full_Stack`, pemeriksaan mencakup dua folder saudara di `/Users/dira/Developer/ASAH2026-CAPSTONE`:

| Sumber | Temuan yang memengaruhi revisi |
|---|---|
| `BACKEND-BANANETTES/00_BACA_DULU.md`, kontrak dan rancangan v1.2 | Grain satu produk per tanggal, satuan Nugget, minimum riwayat, dan persetujuan AE/DS masih tercatat sebagai keputusan terbuka. SQL v1.2 menjadi baseline migrasi. |
| `BACKEND-BANANETTES/Bananettes SPK - Panduan dan Kebutuhan Tim.pdf` | Dokumen 16 November masih menyebut API v0.1, token 8 jam, dan jalur AI lama. Gunakan kontrak v1.3 untuk integrasi sekarang; jangan menyalin konfigurasi lama. |
| `DOKUMEN-PENDUKUNG/ASAH2026-DOCUMENT/[Asah 2026] Project Plan - A26-CS048.pdf`, halaman PDF 3–4, 8–9, 19, 22, 30 | Tujuan SPK tetap membantu keputusan produksi. Plan masih mengasumsikan lima kolom terisi dan sisa = produksi − terjual. Revisi implementasi dan keterbatasan data perlu dilaporkan. Plan menyebut data sejak Juli 2026, sedangkan diskusi terbaru menyebut Juni–Oktober; periode final mengikuti file aktual dari DS. |
| `DOKUMEN-PENDUKUNG/ASAH2026-DOCUMENT/Copy of [Asah 2026] Project Brief Template.docx` | Template pelaporan meminta keadaan aktual, perubahan dibanding plan, bukti pengujian, dan pemisahan data nyata/dummy serta hasil terbukti/manfaat yang diharapkan. Dokumen ini masih template, bukan brief final tim. |
| `DOKUMEN-PENDUKUNG/ASAH2026-DOCUMENT/[Asah 2026] Checklist Tech Stack.xlsx` | Checklist dipakai sebagai acuan teknis. Pemeriksaan ini tidak menyatakan seluruh checklist FS/AE/DS telah terpenuhi. |
| `DOKUMEN-PENDUKUNG/COMPANY/SOP Inventory - Bananettes.pdf` | Mengatur bahan baku, termasuk stok dan bahan rusak. Tidak menetapkan stok produk jadi atau cara menghitung waste produk harian. |
| `DOKUMEN-PENDUKUNG/COMPANY/SOP Pesanan - Bananettes.pdf` dan `Company Profile - Bananettes.pdf` | Strudel/Cake melalui WhatsApp, Nugget melalui GrabFood/GoFood. Produksi mempertimbangkan pesanan. Dokumen tidak membuktikan bahwa semua penjualan berasal dari produksi hari yang sama. |
| `DOKUMEN-PENDUKUNG/COMPANY/SOP Pelatihan Karyawan - Bananettes.pdf`, halaman PDF 4 | Staf melaporkan hasil produksi dan sisa bahan kepada owner. Ini mendukung pencatatan ke depan, tetapi bukan bukti tersedianya data produksi historis. |
| Empat gambar pricelist di `DOKUMEN-PENDUKUNG/COMPANY` | Ada varian rasa, ukuran full/half, dua ukuran cake, topping, dan pudding. Harga berbeda tidak boleh dipaksa menjadi satu harga satuan. Gambar tidak cukup untuk menentukan satuan dataset atau mengisi penjualan nol. |
| Diskusi tim yang diberikan pengguna | Produksi historis belum tersedia; dummy telah diizinkan untuk testing. Izin tersebut tidak menjadikan dummy sebagai produksi aktual atau bukti penurunan waste. |

Dokumen sumber dan gambar di luar `Full_Stack` tidak diubah atau disalin ke repository. Dataset transaksi Juni–Oktober dan rekap waste bulanan tidak ditemukan dalam inventaris folder yang diperiksa; isinya belum diverifikasi.

## 2. Perubahan yang sudah dibuat

| Area | Perilaku v1.3 |
|---|---|
| POST penjualan | `quantity_produced` boleh tidak dikirim atau bernilai `null`; disimpan null. Empat field lainnya tetap wajib. |
| PATCH penjualan | Field produksi yang tidak dikirim mempertahankan nilai lama. Nilai `null` mengosongkan produksi; angka aktual dapat diisi belakangan. Validasi memakai gabungan data lama dan perubahan. |
| Database | Migrasi `1764374400006_optional-production.js` melepas `NOT NULL` produksi dan sisa. Ekspresi generated sisa tetap produksi − terjual, sehingga null tetap null. Nilai lama tidak direkayasa atau diisi ulang. |
| CSV/XLSX | Lima header tetap wajib; isi produksi boleh kosong. CSV tetap membutuhkan pemisah terakhir. Sel terakhir yang tidak disimpan Excel juga diterima. Formula, angka negatif, duplikat, dan nilai wajib yang hilang tetap ditolak secara atomik. |
| Dashboard | Penjualan dan pendapatan tetap dihitung. Produksi/sisa/rate null jika tidak ada catatan atau sebagian baris kelompok belum memiliki produksi. Hitungan kelengkapan tersedia untuk summary, titik harian waste, dan setiap top product. |
| Prediksi | Penjualan dengan produksi null tetap memenuhi hitungan riwayat. Snapshot dan payload forecast mempertahankan null. Konteks explanation memuat jumlah hari tercatat dan hari dengan produksi; rata-rata sisa null bila belum lengkap. |
| Evaluasi | MAE/MAPE tetap membandingkan forecast dengan penjualan aktual. Produksi bukan prasyarat evaluasi forecast; penjualan aktual nol tetap dikecualikan dari MAPE. |
| Dokumentasi | Kontrak lengkap v1.3, koleksi Postman v1.3, katalog error bersama, README, dan catatan ini. Versi aplikasi menjadi 1.3.0; base path tetap `/api/v1`. |

File SQL v1.2 tidak diubah karena migrasi v1.2 membacanya ketika instalasi baru. Instalasi baru maupun upgrade menggunakan migrasi yang sama secara berurutan. Jangan menjalankan SQL baseline secara manual pada database aplikasi yang sudah berisi tabel.

### Arti kelengkapan dashboard

`production_recorded_entries` menghitung penjualan yang produksi hariannya diketahui, termasuk produksi 0. `production_missing_entries` menghitung baris penjualan yang produksinya null. `production_completeness_percent` membandingkan produksi diketahui dengan **baris penjualan yang tercatat**. Pada kelompok tanpa baris, persentasenya null.

Jika satu dari dua baris belum mempunyai produksi, persentasenya 50%, tetapi total produksi dan sisa kelompok tetap null. Ini mencegah penjumlahan satu baris terlihat sebagai total seluruh kelompok. Data yang belum dicatat sama sekali tetap ditunjukkan oleh `recorded_entries`, `expected_entries`, dan `completeness_percent` penjualan pada summary. Kelengkapan produksi 100% tidak berarti semua hari kalender telah dicatat.

### Batas ruang lingkup saat ini

- Sisa sederhana belum memperhitungkan stok produk jadi bawaan, retur, kerusakan, pemberian gratis, atau perpindahan lainnya. Aturan terjual <= produksi tetap berlaku **jika produksi diisi**. Jangan mengosongkan angka yang sebenarnya diketahui untuk menyembunyikan ketidakcocokan operasional.
- `waste_quantity` tetap nama field lama untuk kompatibilitas, tetapi artinya sisa sederhana, bukan jumlah produk dibuang. Tidak ada rekonstruksi waste harian dari angka bulanan.
- Tidak menambahkan rumus rekomendasi atau buffer baru. `recommended_quantity` dan `recommendation_rule_version` tetap berasal dari AE; buffer 10% pada mock hanya simulasi protokol.
- Tidak mengubah master tiga produk, satuan, frontend rekan, atau menambahkan modul stok/pesanan. Hal tersebut memerlukan keputusan pada bagian 6.
- Data `synthetic` tetap dikecualikan dari query operasional. Pengujian integrasi memakai fixture buatan pada schema/database uji terpisah; fixture itu tidak menjadi data bisnis.

## 3. Hasil pemeriksaan lokal

| Pemeriksaan | Hasil |
|---|---|
| `npm run lint` | Lulus. |
| Pengujian tanpa database | 56 lulus, 0 gagal, 2 suite PostgreSQL/upgrade dilewati. |
| Migrasi bersih pada PostgreSQL lokal pengguna | Berhasil sampai `1764374400006_optional-production`; keluaran `Migrations complete!` diberikan pengguna. |
| Pengujian lengkap pada PostgreSQL lokal pengguna | **71 lulus, 0 gagal, 0 dilewati**, berdasarkan keluaran terminal yang diberikan pengguna pada 28 November 2026. |
| `git diff --check` | Lulus. Tidak ada perubahan Git index/branch/commit. |
| Database operasional, layanan AE asli, deployment | Belum dijalankan. |

Pengujian otomatis menggunakan middleware Express asli dan pengganti database/AE untuk bagian tanpa PostgreSQL. Pengguna kemudian menjalankan bagian 4B pada PostgreSQL lokal dan memberikan hasil lengkap yang lulus, termasuk constraint, transaksi, produksi nullable, kelengkapan dashboard, serta pemeliharaan data saat upgrade. Layanan AE pada suite ini tetap tiruan; hasil tersebut belum membuktikan integrasi AE asli.

Di lingkungan agen, PostgreSQL sementara telah dicoba di `/tmp`, tetapi `initdb` ditolak saat membuat shared memory (`shmget: Operation not permitted`). Kendala pengujian database diselesaikan pengguna dengan menyalakan PostgreSQL 15 di Mac dan menjalankan suite pada dua database uji terpisah. Belum ada bukti migrasi database operasional, pengujian layanan AE asli, Postman interaktif, deployment, atau build frontend dalam revisi ini.

## 4. Perintah pemeriksaan dan migrasi

### A. Lint dan pengujian tanpa database

Perintah ini hanya memeriksa kode dan menjalankan pengujian lokal, termasuk fixture sementara. Tidak memigrasikan database aplikasi.

```bash
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
npm run lint
env -u TEST_DATABASE_URL -u TEST_UPGRADE_DATABASE_URL npm test
```

Jalankan `npm ci` lebih dahulu hanya jika dependensi belum terpasang pada laptop/checkout yang dipakai.

### B. PostgreSQL nyata pada database uji baru

Jalankan saat PostgreSQL lokal aktif. Perintah berikut mengasumsikan PostgreSQL di `localhost:5432` dan akun lokal kamu memiliki izin membuat database. Jika autentikasi lokal memakai akun berbeda, sesuaikan opsi `createdb` dan kedua URL; jangan memakai URL Neon operasional sebagai URL pengujian.

Pada Mac ini, bila `pg_isready -h localhost -p 5432` menghasilkan `no response`, jalankan `brew services start postgresql@15`, lalu periksa kembali sampai `accepting connections`. Perintah Homebrew tersebut juga mengaktifkan layanan saat login.

Perintah membuat dua database baru dengan nama bertanggal, menguji migrasi bersih, lalu menjalankan seluruh suite. Data uji tetap terpisah dari aplikasi. Nama baru setiap eksekusi diperlukan karena suite upgrade mempertahankan hasilnya untuk diperiksa.

```bash
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
CAPSTONE_TEST_RUN="$(date +%Y%m%d_%H%M%S)"
CAPSTONE_TEST_DB="bananettes_${CAPSTONE_TEST_RUN}_test"
CAPSTONE_UPGRADE_DB="bananettes_${CAPSTONE_TEST_RUN}_upgrade_test"
createdb -h localhost "$CAPSTONE_TEST_DB"
createdb -h localhost "$CAPSTONE_UPGRADE_DB"
DATABASE_URL="postgresql://localhost:5432/$CAPSTONE_TEST_DB" npm run migrate up
TEST_DATABASE_URL="postgresql://localhost:5432/$CAPSTONE_TEST_DB" TEST_UPGRADE_DATABASE_URL="postgresql://localhost:5432/$CAPSTONE_UPGRADE_DB" npm test
```

Jalankan per baris dalam terminal yang sama dan berhenti bila ada kegagalan. Variabel `$CAPSTONE_TEST_DB` dan `$CAPSTONE_UPGRADE_DB` otomatis memakai nama database yang dibuat; tidak ada isian manual pada perintah terakhir. Kriteria selesai: migrasi bersih berhasil, seluruh pengujian lulus, dan tidak ada suite dilewati. Suite database memeriksa produksi null/nol, generated sisa, PATCH, impor, kelengkapan dashboard, serta prediksi/evaluasi tanpa produksi. Suite upgrade memeriksa pemeliharaan data v0.1 → v1.2 → v1.3.

### C. Menerapkan migrasi ke database aplikasi

Lakukan setelah bagian B lulus. Periksa tujuan `DATABASE_URL` di `.env` secara lokal; perintah ini **mengubah skema database yang ditunjuk**. Untuk database bersama/Neon berisi data, gunakan backup yang dapat dipulihkan dan koneksi langsung sesuai prosedur tim. Koordinasikan waktu perubahan dengan FE/AE karena respons produksi dapat null.

```bash
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack/backend
npm run migrate up
```

Jangan menjalankan `npm run seed` ulang hanya untuk revisi ini: seed akun dapat mengubah password dan membatalkan token. Migrasi v1.3 tidak membutuhkan seed ulang. Rollback otomatis sengaja ditolak agar produksi yang tidak diketahui tidak dipaksa menjadi angka.

Setelah migrasi pada database pengembangan yang tepat, jalankan `npm run dev`. Dari terminal lain, health check:

```bash
curl http://localhost:3000/api/v1/health
curl http://localhost:3000/api/v1/health/ready
```

Health harus menunjukkan versi 1.3.0; readiness hanya memeriksa koneksi database, bukan kelengkapan migrasi atau integrasi AE. Gunakan port dari `.env` jika bukan 3000. Koleksi `Bananettes_SPK_v1.3.postman_collection.json` tersedia untuk uji manual pada database uji/demo.

## 5. Perintah Git yang dijalankan pengguna

Status awal adalah branch `main` dengan folder `docs/` belum dilacak. Kode telah diedit langsung di working directory; branch baru belum dibuat. Perintah di bawah membuat branch, memasukkan perubahan backend dan dokumentasi, lalu menampilkan isi yang akan di-commit. Tidak menyentuh frontend.

```bash
cd /Users/dira/Developer/ASAH2026-CAPSTONE/Full_Stack
git status --short
git switch -c fix/produksi-opsional-v13
git add backend docs
git diff --cached --stat
git diff --cached
```

Periksa hasil staging; tekan `q` untuk keluar dari tampilan diff. Folder `docs/` memuat arsip v1.2 serta kontrak aktif v1.3, sehingga lebih banyak file baru muncul daripada jumlah kode yang diedit. File `.env` tetap tidak dimasukkan. Sesudah isi staging sesuai dan pengujian yang diperlukan lulus:

```bash
git commit -m "fix(backend): dukung produksi opsional dan sisa nullable"
git push -u origin fix/produksi-opsional-v13
```

Buat pull request ke `main` dan periksa Backend CI. Konfigurasi CI yang ada sudah menjalankan migrasi bersih serta dua suite PostgreSQL. Merge dan deployment belum dilakukan oleh agen.

## 6. Urutan tindakan berikutnya untuk diputuskan

| Urutan | Pekerjaan | Keputusan / bahan yang diperlukan | Hasil yang diharapkan |
|---|---|---|---|
| 1 | Uji PostgreSQL bagian 4B — selesai | Pengguna sudah menjalankan pada PostgreSQL lokal | 71 tes lulus, 0 gagal, 0 dilewati. Tidak perlu mengulang tanpa perubahan kode atau masalah baru; bila mengulang suite upgrade, gunakan database kosong baru. |
| 2 | Tinjau kontrak v1.3 dengan FE, DS, AE | Produksi opsional disetujui; FE mendukung null; AE menerima field nullable dan hitungan kelengkapan | Satu kontrak yang benar-benar diikuti semua komponen. Jangan menganggap label “implementasi lokal” sebagai persetujuan tim. |
| 3 | Cocokkan file penjualan dengan DS | File asli/rekap yang diizinkan, periode final Juni atau Juli–Oktober, pemetaan varian/ukuran, satuan Nugget, arti tanggal dan hari tanpa catatan | CSV/XLSX satu produk per tanggal, produksi kosong bila tidak diketahui, jumlah penjualan dan total nilai cocok dengan notebook. Data pelanggan tidak diperlukan. |
| 4 | Tetapkan aturan rekomendasi bersama AE dan owner | Apakah forecast cukup menjadi acuan, atau perlu pesanan terkonfirmasi/stok layak? Bagaimana satuan, pembulatan, dan evaluasinya? | Aturan berversi yang menjelaskan hubungan predicted_demand dengan recommended_quantity. Input operasional baru hanya ditambahkan jika benar-benar diperlukan. |
| 5 | Pastikan model sisa cocok dengan operasi | Ada stok produk jadi yang dijual pada hari berikutnya? Apa definisi rekap waste bulanan? | Jika ada carry-over, desain pencatatan stok/sisa terpisah perlu revisi berikutnya. Jangan menghitung stok bahan baku dari SOP sebagai stok produk jadi. |
| 6 | Integrasikan FE dan AE | Halaman FE, URL AE, schema nullable, data aktual yang cukup pada window prediksi | Uji login → input/impor → dashboard → prediksi → riwayat. Default backend masih 14 hari tercatat dalam 56 hari terakhir dan target besok; dataset lama saja belum menjamin kecukupan/freshness saat demo. |
| 7 | Tentukan demo dummy bila diperlukan | Apakah perlu UI demo penuh dengan dataset synthetic? | Mode demo terpisah dan berlabel jika disetujui. `seed:sample` sekarang tidak mengisi dashboard/prediksi operasional. Jangan mengubah label dummy menjadi actual untuk mengejar demo. |
| 8 | Perbarui laporan proyek | Hasil uji nyata, keputusan tim, serta data yang akhirnya dipakai | Project Brief menjelaskan perubahan input produksi, keterbatasan waste harian, evaluasi forecast, dan pemakaian dummy. Tujuan utama SPK tetap dipertahankan. |

Tidak diperlukan langsung menambah tabel waste bulanan, kolom harga satuan, seluruh varian pricelist, atau modul pesanan. Putuskan kebutuhan tersebut dari langkah 3–5 agar lingkup capstone tetap terukur.
