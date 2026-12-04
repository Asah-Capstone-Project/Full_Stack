# Upgrade aplikasi v0.1 ke v1.2

> Panduan tahap migrasi lama untuk database v0.1. Acuan aplikasi aktif adalah [v1.4](../aktif/Kontrak_API_v1.4.md); jalankan prosedur migrasi terbaru dari [README backend](../../backend/README.md#menjalankan-secara-lokal). Uraian skema dan keterbatasan pengujian di bawah mencatat tahap v1.2, bukan hasil akhir seluruh migrasi saat ini. Perintah npm dijalankan dari folder `backend/`.

Ini perubahan kontrak yang tidak kompatibel dengan pemanggilan API lama. Login username, field camelCase/`total_price`, `PUT /sales`, bulk JSON, serta AE `/predict` dan `/explain` diganti oleh kontrak v1.2.

## Database baru

Isi `.env`, jalankan `npm run migrate up`, lalu `npm run seed`. Jangan sekaligus menjalankan `sql/Bananettes_Schema.sql` secara manual. SQL itu menjadi sumber migrasi aplikasi dan bahan pemeriksaan skema.

## Database v0.1 berisi data

1. Buat backup database yang dapat dipulihkan dan uji upgrade pada salinannya terlebih dahulu. Matikan penulis data dari aplikasi lama selama perpindahan.
2. Isi `SEED_OWNER_EMAIL` sebagai email pengganti username akun owner lama. Hash password lama dipertahankan; `npm run seed` hanya perlu dijalankan bila memang ingin mengganti password/menambah seed produk.
3. Tentukan `LEGACY_DATA_ORIGIN=actual` untuk data bisnis asli atau `synthetic` untuk data buatan. Data campuran perlu dipilah sebelum migrasi; jangan menandai seluruh data sebagai aktual tanpa bukti.
4. Jalankan `npm run migrate up` dengan file migrasi lama tetap utuh.
5. Periksa jumlah penjualan, total nominal, pemetaan ID, dan kemampuan login sebelum memindahkan aplikasi pemakai API.

Migrasi bersifat transaksional. Akun owner tunggal, produk, dan penjualan disalin ke enam tabel v1.2 dengan UUID. `total_price` menjadi `total_amount`; `waste_quantity` dihitung PostgreSQL. Seluruh tabel v0.1 tetap ada di schema `legacy_v01`; tabel `identity_map` menyimpan ID lama dan UUID barunya.

**Prediksi dan insights lama tetap diarsipkan, tetapi tidak ditampilkan sebagai riwayat v1.2.** Format lama tidak memiliki snapshot input, pemohon, atau versi aturan yang diwajibkan kontrak. Membuat nilai pengganti akan memberi riwayat yang tidak dapat dibuktikan. Arsipnya dapat dibaca untuk kebutuhan pelaporan terpisah.

Migrasi berhenti sebelum perubahan permanen bila ada lebih dari satu owner lama, email pemetaan belum diisi, atau asal data penjualan belum ditentukan. Multi-owner memerlukan pemetaan email per akun. Jika `legacy_v01` sudah ada dari proses lain, periksa asalnya sebelum melakukan migrasi; script tidak menimpa arsip tersebut.

`migrate down` untuk v1.2 sengaja menolak penghapusan otomatis agar data baru tidak hilang. Pemulihan ke v0.1 menggunakan backup yang telah diuji, dengan memperhitungkan transaksi baru setelah perpindahan.

Pengujian upgrade otomatis ada di `backend/tests/upgrade.test.js` dan diaktifkan melalui `TEST_UPGRADE_DATABASE_URL` pada database kosong `_upgrade_test`. Suite ini belum dapat dieksekusi dalam lingkungan pembuatan paket karena PostgreSQL tidak tersedia.
