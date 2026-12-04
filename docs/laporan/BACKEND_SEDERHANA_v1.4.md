# Backend sederhana v1.4 — hasil implementasi

> LAPORAN v1.4 — hasil implementasi lokal 3 Desember 2026. Status dan batas pemeriksaan di bawah dicatat pada waktu itu; pembaruan penerapan tersedia di [README backend](../../backend/README.md#staging-dan-deployment).

3 Desember 2026, ASAH 2026 / A26-CS048. Lingkup perubahan: backend dan dokumentasinya. Dasar: arahan agar backend mengikuti pekerjaan FE, DS, AE dalam batas project plan, dengan kode yang dapat dipahami mahasiswa.

## Hasil utama

Backend tetap satu aplikasi Express, SQL langsung, dan lima tabel bisnis aktif. Tidak ditambahkan ORM, service baru, antrean, atau tabel dashboard/waste/chat. Folder aktif `src/v12` diganti `src/api`; fungsi dan percabangan ditulis pada beberapa baris agar alurnya mudah dibaca. [README backend](../../backend/README.md) menjadi panduan mulai yang ringkas; [kontrak v1.4](../aktif/Kontrak_API_v1.4.md) menjelaskan perbedaan integrasi.

| Bagian | Sebelumnya | Sekarang |
|---|---|---|
| Tabel bisnis aktif | Enam, termasuk log impor | Lima; log lama diarsipkan, impor baru hanya batch UUID |
| Impor DS | Header/kumpulan nama produk tidak cocok template | Format DS langsung diterima, pemetaan mengikuti baseline AE |
| Minimum prediksi | Default 14 tanggal pada window berjalan | Default 7 tanggal, window berakhir pada data terbaru, umur data dijelaskan |
| Temuan DS | File aktif belum tersedia | Empat ringkasan historis terverifikasi, dipaketkan bersama aplikasi |
| Diagnosis data kosong | Tanggal terakhir saja | Rentang tanggal tersedia dan jumlah baris juga dikembalikan |
| Akurasi terhadap nol asumsi | Belum ada jenis baris asumsi | Nol asumsi diberi penanda dan dikecualikan dari MAE/MAPE |

Lima tabel: `users`, `products`, `daily_sales`, `prediction_runs`, `prediction_items`. Satu run menyimpan beberapa item produk; mempertahankan dua tabel prediksi memudahkan riwayat dan evaluasi. `backend_archive.sales_imports`, `legacy_v01`, dan tabel migrasi tidak termasuk tabel bisnis aktif. Arsip tidak dihapus. Foreign key antara pengguna, produk, penjualan, dan prediksi tetap berlaku; `daily_sales.import_id` menjadi ID kelompok tanpa ketergantungan log.

## Kesesuaian dengan pekerjaan tim

Sumber teknis yang dibaca: tiga PDF FE pada ZIP `FRONTEND-20261202T135408Z-1-001.zip`; `baseline.py`, panel hasil, dan kerangka FastAPI AE; CSV bersih dan notebook DS pada ZIP drive-download. [Audit awal](AUDIT_PENYEDERHANAAN_BACKEND_2026-12-02.md) mencatat nama berkas dan identitas salinan. ZIP AE tambahan masih berisi rencana pekerjaan, sehingga tidak diperlakukan sebagai model/deployment yang sudah selesai.

Pemetaan backend memakai aturan AE yang ada: `Reguler`, tiga keluarga Strudel/Nugget/Cake, tanpa `Banana Cake Pcs`. Promo/hampers dan produk lain dilaporkan sebagai pengecualian. Tidak dibuat konversi satuan baru; varian half mengikuti hitungan sumber AE.

| Hasil rekonsiliasi DS | Jumlah |
|---|---:|
| Baris sumber | 487 |
| Baris sumber termasuk cakupan model | 381 |
| Baris sumber dikecualikan | 106 |
| Tanggal tercatat | 130 |
| Rekap produk/tanggal teramati | 209 |
| Nol asumsi sesuai panel hari buka AE | 181 |
| Baris akhir (130 × 3) | 390 |
| Total jumlah terjual dalam cakupan | 1.057 |
| Total harga dalam cakupan | Rp70.397.722,00 |
| Total harga dikecualikan | Rp25.948.000,00 |

Seluruh **390 pasangan tanggal/produk dan jumlah terjual** telah dibandingkan dengan `panel_harian_3_produk.csv` AE dan cocok persis. Ringkasan produk: Strudel 862, Nugget 91, Cake 104. Nilai uang adalah hasil dataset bersih DS dalam cakupan model, bukan laporan seluruh omzet toko atau bukti nominal transaksi mentah telah diverifikasi ulang.

Produksi historis tetap `null`. Waste bulanan DS tidak dipecah menjadi waste harian. Nol asumsi mengikuti baseline AE, hanya untuk format dataset DS lengkap, dan tetap dapat dibedakan melalui `is_inferred_zero`. Hari yang tidak ada di dataset tidak dibuat. Kelengkapan observasi dan evaluasi tidak menghitung nol asumsi sebagai bukti penjualan aktual.

## Penanganan data kosong

1. Format DS yang sebelumnya ditolak kini dapat diimpor tanpa mengubah file sumber.
2. `last-update.available_period` menunjukkan rentang data yang tersedia. Filter Juni–Oktober diperlukan untuk melihat dataset historis; filter Desember tidak boleh diberi data Oktober dengan label Desember.
3. Readiness menggunakan riwayat terbaru yang tersedia, bukan memaksa tanggal data lama digeser. API memberi umur data dan catatan jika usang. Ini memudahkan penggunaan baseline historis, tetapi tetap memerlukan data baru untuk rekomendasi operasional yang relevan.
4. Insights tersedia untuk periode dan produk yang cocok. Angkanya dihitung dari sumber DS, bukan mockup FE.
5. Produksi/waste dan evaluasi tetap kosong jika bukti yang dibutuhkan memang belum ada. Backend tidak membuat angka produksi atau akurasi untuk mengisi tampilan.

Data DS telah diperiksa tanpa diunggah ke database operasional. Perubahan kode ini belum mengubah data yang tampil pada deployment live; migrasi, deploy dan impor data nyata pada lingkungan tujuan masih diperlukan.

## Project plan dan kriteria penilaian

Acuan: `[Asah 2026] Project Plan - A26-CS048.docx`; rubrik asesor sheet `Sheet1` baris 11–15 (Project Brief); checklist sheet `Tech Stack - 3 LP`, bagian FS dan AE/DS. Project plan tidak menentukan jumlah tabel atau minimum 14 hari. Fitur wajib dan integritas data dipertahankan.

| Kriteria Project Brief | Dukungan backend dalam revisi ini | Bukti yang masih perlu dilengkapi tim |
|---|---|---|
| Teknis / main quest (40%) | Login JWT/bcrypt, Joi, input manual dan CSV/XLSX, PostgreSQL, integrasi forecast/explanation, dashboard, histori, CI | Endpoint AE final, hasil model dan integrasi deployment nyata |
| Inovasi (20%) | Integrasi rekomendasi dan penjelasan, pemetaan DS ke alur aplikasi | Pembandingan model/eksperimen dan manfaat yang dibuktikan tim |
| Dokumentasi (20%) | README lebih ringkas, kontrak v1.4, alur tabel, aturan data dan tes | README/URL final seluruh LP, bukti penggunaan dan panduan penyerahan |
| Kegunaan (10%) | Error baris/kolom, status jelas, metadata periode/kesiapan, fallback explanation | UI menampilkan status dengan benar dan uji owner/mobile |
| Kelengkapan (10%) | Backend menyediakan alur utama tanpa tabel tambahan yang tidak dipakai | Demo terpadu, feedback owner, dan bukti semua LP selesai |

Backend yang lebih sederhana tidak otomatis menjamin nilai penuh. Rubrik menilai proyek lintas LP dan bukti hasil. Chat/RAG merupakan tambahan dalam plan; kerangka AE yang diserahkan masih mengembalikan 501 untuk chat. Backend telah menyesuaikan request schema-nya, tetapi tidak mengklaim chat aktif.

## Perbedaan dengan plan / batas integrasi

- **Hosting BE:** plan menyebut Render, deployment yang sudah digunakan tim adalah Vercel. Ini tidak diubah diam-diam; perlu diselaraskan dalam dokumentasi akhir atau melalui deployment sesuai plan.
- **Ukuran unggahan:** implementasi Vercel saat ini membatasi file 4 MiB, sementara desain FE menyebut 10 MB. Batas lama dipertahankan pada revisi ini. Menyamakan menjadi 10 MB perlu penyesuaian hosting/jalur unggahan; menaikkan angka validasi saja belum menyelesaikan jalur upload.
- Nilai harga, satuan, dan akurasi contoh dalam mockup tidak dijadikan data operasional. Hitungan unit DS/AE belum menyamakan half/box menjadi unit fisik penuh.
- Tidak ditambahkan checkout, pesanan pelanggan, stok bahan baku, HPP, pembayaran, akun staf, atau integrasi POS karena berada di luar scope project plan.

## Verifikasi revisi

| Pemeriksaan | Hasil |
|---|---|
| ESLint | Lulus |
| Unit + integrasi PostgreSQL + upgrade | 106 lulus, 0 gagal, 0 dilewati |
| HTTP E2E dengan PostgreSQL dan AE tiruan | 38 lulus, 0 gagal, 0 dilewati |
| Kontrak AE offline | 4 pemeriksaan lulus |
| Rekonsiliasi backend dengan panel AE | 390 dari 390 cocok |
| Deploy v1.4 / model AE live | Belum dijalankan |

Tes database menggunakan dua database lokal sementara yang dibuat khusus untuk sesi ini dan dibersihkan setelah selesai. E2E juga membuat/membersihkan database sendiri. Pengujian mencakup upgrade dengan penjualan dan log lama, impor DS, duplikat dan rollback, flag nol asumsi, pengecualian nol asumsi dari evaluasi, PATCH menjadi observasi, produksi nullable, prediksi/fallback/idempotensi, serta cleanup staging dengan fixture lokal. Tidak ada penghapusan atau migrasi database operasional.

Pemeriksaan awal E2E gagal karena jumlah migrasi yang diharapkan masih tujuh. Ekspektasi diperbarui menjadi delapan beserta nama migrasi baru, lalu seluruh suite lulus. Tidak ada assertion bisnis yang dihapus untuk membuat tes lulus.

## Penerapan pada lingkungan tim

1. Tinjau perubahan backend dan backup database tujuan. Pertahankan perubahan FE milik pengguna yang sudah ada.
2. Jalankan migrasi v1.4 pada lingkungan tujuan sebelum kode v1.4 dinyalakan. Jangan menjalankan seed ulang jika akun/produk sudah ada.
3. Sesuaikan `PREDICTION_MIN_HISTORY_DAYS=7`, origin FE dan endpoint AE. Uji model AE final secara terpisah dari mock.
4. Deploy, lalu unggah dataset DS melalui endpoint impor dan gunakan rentang Juni–Oktober untuk memeriksa dashboard. Jangan mengimpor ulang rentang yang sudah ada tanpa meninjau konflik.
5. Lengkapi uji browser/owner dan bukti GitHub Actions sebelum penyerahan.

Perubahan belum di-commit, di-push, atau di-deploy pada sesi ini. Migrasi hanya diterapkan pada database pengujian sementara.
