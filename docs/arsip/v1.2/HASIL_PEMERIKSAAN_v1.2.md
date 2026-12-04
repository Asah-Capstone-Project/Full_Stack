# Hasil pemeriksaan aplikasi Bananettes

> ARSIP v1.2 — hasil pemeriksaan 23 November 2026. Acuan aktif: [kontrak v1.4](../../aktif/Kontrak_API_v1.4.md). Temuan di bawah menggambarkan revisi lama.

Tanggal: 23 November 2026 (WITA). Aplikasi sumber: `bananettes-spk.zip` v0.1. Acuan terbaru: `Bananettes_Backend_v1.2.zip`, Kontrak API v1.2 tanggal 21 November 2026. Dokumen acuan/PDM tidak diubah.

**Aplikasi awal belum sesuai.** Revisi ini menyesuaikan kode backend serta bahan pendukung aplikasi. Arsip sumber tidak memuat frontend atau berkas Android `.apk`; pemeriksaan tampilan/alur frontend tidak dapat dilakukan dari arsip ini.

| Bagian | Ketidaksesuaian awal | Penyesuaian aplikasi |
|---|---|---|
| Database | ID teks, nama/struktur tabel v0.1 | Enam tabel inti UUID, tipe desimal, constraint, generated waste, index dan view evaluasi dari SQL v1.2 |
| Akun | Username dan token 8 jam | Email, JWT 1 jam, status aktif dan token_version |
| Respons API | `status`, field camelCase | `success/data/meta`, snake_case, error catalogue, X-Request-Id |
| Penjualan | Total harga integer, PUT/bulk JSON | Lima field, PATCH gabungan, uang string desimal, tanggal WITA, duplikat 409 |
| Impor | Bulk JSON tidak sesuai CSV/XLSX | Multipart CSV/XLSX, template, 5 MB/10.000 baris, transaksi atomik, log penolakan dan nomor baris fisik |
| Prediksi | AE berbasis nama, demand dibulatkan, riwayat kurang lengkap | Payload UUID, demand desimal, verifikasi seluruh produk, target besok, snapshot dan lifecycle processing/succeeded/failed |
| Penjelasan AI | Alur/fallback versi lama | Timeout/retry kontrak v1.2, fallback tersimpan, kode kegagalan, idempotency dan recovery processing >120 detik |
| Dashboard | Endpoint/struktur belum lengkap | Tujuh endpoint dashboard; gap null, evaluasi actual >0 untuk MAPE, data sintetis dikecualikan |
| Temuan DS | Disimpan sebagai tabel insights | JSON berversi dan filter periode/produk; contoh tidak dianggap analisis riil |
| Deployment/dokumentasi | Nama environment, mock dan Postman lama | Environment, mock AE, 24 request Postman, README, CI dan Render disesuaikan |

## Bukti verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `npm ci --offline` dengan install scripts aktif | Berhasil dari cache paket yang tersedia; package.json dan lockfile sinkron |
| `npm run lint` | Lulus |
| `npm test` | **45 lulus, 0 gagal, 2 suite dilewati** |
| Inventaris endpoint dibanding katalog v1.2 | Cocok: 24 endpoint |
| SQL skema, seed produk, dan kontrak yang disertakan | Identik dengan sumber v1.2 |
| Kompatibilitas XLSX independen | Template dibuka melalui openpyxl; file openpyxl dibaca aplikasi (tanggal numerik, desimal, nol, dan penolakan formula) |
| Integrasi PostgreSQL dan upgrade data lama | Suite disiapkan dan diaktifkan di CI; **belum dijalankan di lingkungan ini** |
| Layanan AE asli, Postman dan deployment | Belum diuji/dijalankan |

Pengujian yang lulus mencakup stream middleware Express, login/JWT/rate limit, format respons, uang/tanggal, CSV/XLSX, validasi output AE, pemetaan HTTP/timeout/retry, penolakan impor tanpa penulisan parsial pada pengganti database, PATCH gabungan, snapshot/fallback/idempotency prediksi, gap grafik serta penyaringan temuan DS. Database pengganti dipakai untuk pengujian logika layanan; hasil ini tidak membuktikan eksekusi SQL atau constraint di PostgreSQL nyata.

Lingkungan ini menolak pembuatan shared memory PostgreSQL dan pembukaan port lokal, sehingga dua suite database dilewati. HTTP middleware diuji langsung melalui stream Node. CI sudah dikonfigurasi untuk PostgreSQL 16 dan kedua suite database, namun workflow belum dikirim atau dijalankan di GitHub. Database operasional tidak diubah.

## Hal yang perlu diperhatikan saat memakai revisi

- Jalankan uji PostgreSQL/upgrade pada database terpisah sebelum memakai data bisnis. Petunjuk ada di [README backend](../../../backend/README.md) dan [panduan upgrade](../../panduan/UPGRADE_v1.2.md).
- Prediksi lama tetap ada di `legacy_v01`, tetapi tidak dibuat seolah memiliki snapshot v1.2. Riwayat v1.2 dimulai dari permintaan baru.
- Kontrak masih berstatus usulan tim. Riwayat minimum 14/56 hari mengikuti default usulan v1.2 dan dapat dikonfigurasi.
- Jalur upstream chat `/v1/assistant/chat` perlu disepakati dengan AE karena referensi hanya menetapkan kontrak endpoint chat backend. Forecast/explanation memakai jalur yang sudah tertulis dalam referensi.
- UUID produk berasal dari seed/database. Isi `insights.json` bersama DS dengan UUID nyata; tidak ada temuan analisis yang direkayasa untuk mengisi dashboard.

Status akhir: **kode backend telah disesuaikan dengan acuan v1.2; verifikasi integrasi PostgreSQL dan AE asli masih diperlukan.**
