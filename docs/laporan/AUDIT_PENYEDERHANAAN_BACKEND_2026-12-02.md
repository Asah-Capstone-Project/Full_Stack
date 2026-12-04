# Audit dan rancangan penyederhanaan backend Bananettes

Tanggal: 2 Desember 2026 (WITA). Lingkup: backend ASAH 2026 / A26-CS048.

Status dokumen: arsip kajian awal sebelum implementasi. Arahan lanjutan telah diterapkan pada v1.4; lihat [hasil implementasi](BACKEND_SEDERHANA_v1.4.md) dan [kontrak aktif](../aktif/Kontrak_API_v1.4.md). Pernyataan kondisi backend di bawah menggambarkan keadaan sebelum revisi, bukan status terbaru.

## 1. Kesimpulan

Backend dapat diarahkan menjadi **lima tabel bisnis aktif**: `users`, `products`, `daily_sales`, `prediction_runs`, dan `prediction_items`. Kandidat pengurangan dari enam tabel saat ini adalah `sales_imports`, bila penyimpanan riwayat unggahan tidak menjadi kebutuhan.

Namun, pengurangan satu tabel tidak menyelesaikan data kosong. Hambatan utama adalah format impor DS, pemetaan varian/satuan, periode data, ketentuan minimum riwayat, dan kesiapan AE. Perbaikan tersebut lebih mendesak daripada mengganti nama tabel atau menggabungkan hasil prediksi ke JSON.

Riwayat yang terlihat pada rancangan FE adalah **riwayat penjualan** dan **riwayat prediksi**. Tidak ditemukan layar khusus untuk menelusuri riwayat berkas impor. Endpoint unggah tetap diperlukan meskipun tabel log impor nantinya dikeluarkan.

## 2. Sumber dan batas pemeriksaan

| Sumber | Isi yang diperiksa |
|---|---|
| FRONTEND-20261202T135408Z-1-001.zip | Desktop View.pdf, Mobile View.pdf, Design System & States.pdf; ekstraksi teks dan inspeksi visual ketiganya |
| drive-download-20261202T135002Z-1-001.zip | AE baseline, hasil evaluasi, kode FastAPI, schema, forecast, explanation, dokumentasi asisten |
| drive-download-20261202T135023Z-1-001.zip | Rencana pekerjaan AE berikutnya; isi masih README, bukan implementasi model/deployment |
| drive-download-20261202T135041Z-1-001.zip | CSV penjualan bersih, CSV waste bulanan, CSV mentah, kode dan narasi notebook DS |
| Backend lokal, HEAD 362f72e | Skema, migrasi, route, importer, dashboard, prediksi, konfigurasi dan pengujian terkait |
| Referensi Git lokal origin/main 604d944 | Implementasi FE login/dashboard dan service API untuk mencocokkan kontrak |

Salinan ZIP yang dibaca berada di Downloads dengan nama dasar yang sama; ukuran keempatnya cocok dengan metadata unggahan. Untuk tiga ZIP drive-download, nama unggahan terbaru mempunyai tambahan `(1)`. Kesamaan hash dengan unggahan tidak dapat diverifikasi karena transfer jaringan tidak tersedia. Identitas salinan lokal dicatat pada bagian akhir.

Working tree sudah memiliki perubahan frontend sebelum audit. Cabang lokal tertinggal enam commit dari referensi `origin/main` yang tersedia. Referensi ini belum di-fetch ulang; tidak boleh dianggap sebagai verifikasi remote terbaru. Audit tidak melakukan pull, merge, commit, push, atau deploy.

Database staging dan layanan AE jarak jauh tidak dibaca langsung pada sesi ini. Informasi bahwa data uji telah dibersihkan dan CORS sudah diperbaiki berasal dari pembahasan sebelumnya. Temuan kode/data di bawah terverifikasi secara lokal; jumlah baris database live belum terverifikasi.

## 3. Rancangan tabel yang disederhanakan

| Tabel | Satu baris mewakili | Kegunaan pada UI |
|---|---|---|
| `users` | Satu akun pemilik | Login dan identitas pengguna |
| `products` | Satu produk dalam cakupan SPK dengan satuan yang disepakati | Pilihan produk dan label satuan |
| `daily_sales` | Rekap satu produk pada satu tanggal | Form, unggah, riwayat penjualan, grafik, input forecast |
| `prediction_runs` | Satu permintaan prediksi | Tanggal target, status, penjelasan, sumber AI/fallback, arsip |
| `prediction_items` | Hasil satu produk dalam satu permintaan | Perkiraan permintaan, rekomendasi, evaluasi per produk |

Relasi: pengguna mencatat penjualan dan meminta prediksi; produk memiliki banyak rekap penjualan dan hasil prediksi; satu permintaan prediksi memiliki beberapa hasil produk.

### Data yang tetap diperlukan

| Tabel | Field bisnis dan kontrol yang dipertahankan |
|---|---|
| users | id, full_name, email, password_hash, is_active, token_version, created_at, updated_at |
| products | id, name, unit_label, is_active, created_at, updated_at |
| daily_sales | id, product_id, sale_date, quantity_sold, total_amount, quantity_produced nullable, waste_quantity generated nullable, created_by, created_at, updated_at |
| prediction_runs | id, requested_by, request_key, target_date, history_start_date, history_end_date, status, input_snapshot, model_version, recommendation_rule_version, explanation, explanation_source, explanation_error_code, error_code, created_at, completed_at |
| prediction_items | id, prediction_run_id, product_id, product_name_snapshot, predicted_demand, recommended_quantity, predicted_lower nullable, predicted_upper nullable |

`data_origin` sebaiknya tetap dipertahankan selama masih ada kemungkinan data sintetis tersimpan di database yang sama. Menghapusnya hanya aman setelah pemisahan database demo/uji dan pemeriksaan data selesai. Pengurangan kolom ini bukan syarat menuju lima tabel.

Snapshot input, status, request_key, dan versi model tetap memiliki fungsi nyata: menjaga arsip, mencegah klik ganda, menangani proses gagal, dan menjelaskan asal rekomendasi. Nama produk/satuan historis tidak boleh berubah hanya karena master produk diedit.

### Kandidat pengurangan

- **sales_imports**: dapat dikeluarkan dari skema operasional MVP. Validasi baris, transaksi atomik, dan pencegahan duplikat tetap berjalan. Sebagai gantinya, hasil unggah dikembalikan langsung dengan jumlah baris, periode, dan request_id. Konsekuensi: berkas gagal, hash berkas, dan hubungan setiap penjualan dengan unggahannya tidak lagi dapat ditelusuri dari tabel ini.
- **daily_sales.import_id**: bergantung pada keputusan di atas. Jangan menghapus kolom sebelum referensinya di API, pengujian, dan data lama ditangani.
- **insights**: bukan tabel bisnis aktif pada v1.3. Tabel versi lama ada di `legacy_v01`; endpoint kini membaca berkas JSON. Tidak perlu membuat tabel baru untuk temuan DS.
- **waste, dashboard, riwayat_prediksi, chat_history**: tidak perlu tabel baru untuk kebutuhan MVP yang sudah tergambar. Waste harian dihitung dari penjualan/produksi; dashboard dihitung lewat query; riwayat prediksi memakai runs/items; chat belum memerlukan penyimpanan permanen.
- **legacy_v01** dan tabel migrasi: pisahkan dari diagram bisnis aktif. Banyak tabel yang terlihat di database bukan berarti semuanya dipakai aplikasi saat ini. Penghapusan arsip bukan bagian penyederhanaan awal.

Menggabungkan prediction_runs dan prediction_items menjadi satu tabel JSON memang menurunkan jumlah tabel, tetapi memindahkan kesulitan ke validasi, evaluasi per produk, dan query. Target lima tabel lebih mudah dipelihara.

## 4. Mengapa data bisa kosong

| Tampilan/gejala | Bukti dan penjelasan | Tindakan backend |
|---|---|---|
| Penjualan kosong setelah pengujian | Pembahasan sebelumnya menyebut fixture staging dibersihkan. Seed saat ini hanya membuat owner dan tiga produk. | Periksa count, min/max tanggal, serta origin melalui akses baca staging sebelum mengimpor. |
| Dashboard kosong walau data Juni-Oktober diimpor | API tanpa filter memakai 30 hari terakhir. FE pada referensi origin/main mengirim tujuh hari terakhir. Keduanya tidak mencakup Oktober pada 2 Desember. | Hormati tanggal eksplisit dari FE; jangan diam-diam mengganti periode. Tambahkan metadata rentang data tersedia/saran periode untuk kondisi kosong. |
| Impor DS gagal | Header DS memuat kategori_order dan tidak memuat jumlah_produksi. Importer menolak kolom tambahan dan mewajibkan kelima header template. | Sediakan konverter DS yang eksplisit atau perluas format yang diterima setelah pemetaan disepakati. |
| Nama produk ditolak | Data DS berisi 48 nama; master awal berisi tiga nama umum. Hanya 10 dari 487 baris cocok langsung dengan nama master awal. | Peta varian ke keluarga produk harus eksplisit, termasuk pengecualian dan satuan. |
| Produksi/waste kosong | Tidak ada produksi harian pada dataset DS. Waste yang tersedia adalah rekap bulanan. | Tetap gunakan null untuk produksi/waste yang tidak diketahui. Jangan membagi waste bulanan menjadi angka harian. |
| Temuan DS kosong | backend/data/insights.json belum ada; API mengembalikan items kosong jika berkas tidak ada/tidak valid. Notebook DS belum menjadi JSON kontrak. | Siapkan temuan tervalidasi dan bundling berkas setelah cakupan data disepakati. |
| Riwayat/evaluasi prediksi kosong | Perlu run sukses, hasil per produk, dan penjualan aktual pada tanggal target. Forecast lama dari notebook bukan otomatis run aplikasi. | Jangan memasukkan hasil notebook seolah prediksi operasional yang dibuat sebelum target. |
| Prediksi tidak siap | Backend mensyaratkan 14 tanggal tercatat per produk dalam 56 hari terakhir. | Tampilkan rincian readiness dan bedakan riwayat kurang dari data yang sudah lama. |
| Prediksi/asisten gagal meskipun database terisi | Konfigurasi lokal AE masih localhost tanpa key; ini bukan pembacaan env Vercel. Kode chat AE mengembalikan 501 dan mensyaratkan field yang belum dikirim BE. | Sambungkan AE final, uji kontrak, dan perlakukan chat sebagai fitur belum tersedia sampai siap. |

Data sintetis dari `seed:sample` sengaja dikecualikan dari query operasional. Menjalankan seed tersebut bukan perbaikan dashboard operasional yang kosong.

Jangan mengganti respons gagal menjadi array kosong atau mengubah null menjadi nol: itu akan menyamarkan masalah integrasi dan arti data.

## 5. Hasil pemeriksaan DS dan dampaknya

CSV bersih berisi **487 baris, 48 nama produk, 130 tanggal tercatat**, dari 1 Juni sampai 31 Oktober 2026. Tidak ditemukan duplikat pasangan tanggal + nama produk pada file tersebut.

| Ukuran | Seluruh CSV DS | Subset mengikuti aturan pemetaan baseline AE |
|---|---:|---:|
| Baris sumber | 487 | 381 |
| Jumlah unit sebagaimana dicatat | 1.883 | 1.057 |
| Total_harga dari CSV bersih | Rp96.345.722 | Rp70.397.722 |
| Baris yang dikecualikan dari subset | - | 106 |
| Rekap setelah dikelompokkan ke tiga keluarga produk/tanggal, tanpa mengisi nol | - | 209 |

Angka unit di atas adalah penjumlahan kuantitas sumber, bukan bukti bahwa box, pcs, half, dan whole setara. Angka uang berasal dari hasil preprocessing DS, bukan rekonsiliasi pembukuan owner.

Aturan baseline AE saat ini:
1. Menggabungkan nama berawalan Banana Strudel/Nugget/Cake ke tiga keluarga.
2. Mengecualikan Promo/Hampers, Banana Pudding, dan Banana Cake Pcs.
3. Mengisi nol untuk produk yang tidak memiliki catatan pada tanggal yang dianggap hari buka.

Implikasi penting:
- Subset forecast bukan keseluruhan penjualan usaha. Bila dipakai untuk dashboard, pendapatan harus disebut pendapatan produk dalam cakupan SPK, bukan seluruh omzet Bananettes.
- Terdapat 17 baris varian Half dalam subset. Menjumlahkan satu Half sebagai satu produk penuh memerlukan keputusan satuan dari tim/owner.
- Dataset AE membangun hari buka dari seluruh CSV (130 tanggal), sedangkan layanan forecast membangunnya dari tanggal pada payload. Setelah subset, empat tanggal hanya memiliki produk yang dikecualikan: 27–28 Agustus, 5 September, 31 Oktober. Perbedaan ini dapat menghasilkan seri yang berbeda.
- Notebook DS mengisi sebagian harga dengan median dan menghitung ulang Total = Qty × Harga. Angka pendapatan bersih perlu disepakati sebelum dianggap sebagai nilai pembukuan aktual.
- File bernama waste_bulanan_clean masih memakai header Bulan,Produk,Total_Waste dan menyisakan spasi pada sejumlah nama, berbeda dari bentuk hasil cleaning yang ditulis dalam notebook. Gunakan isi file aktual untuk validasi.

Rekomendasi cakupan sederhana: pertahankan tiga keluarga produk untuk MVP SPK, simpan keputusan pemetaan dalam konfigurasi berversi, dan terbitkan laporan baris diterima/dikecualikan. Jangan memperluas master menjadi 48 produk aktif hanya supaya importer menerima file: readiness saat ini akan menuntut riwayat setiap produk aktif.

Jika kebutuhan sebenarnya adalah seluruh penjualan toko, rancangan tiga keluarga tidak cukup. Itu memerlukan pemisahan cakupan transaksi dan cakupan forecast; keputusan ini perlu ditetapkan sebelum impor nyata.

## 6. Kesesuaian UI, kontrak, dan AE

| Bagian | UI yang diunggah | Backend/AE saat ini | Rekomendasi |
|---|---|---|---|
| Form penjualan | Tanggal, produk, produksi, terjual, total harga; edit/hapus | Sudah tersedia | Pertahankan; produksi historis tetap nullable |
| Total harga | Contoh dihitung otomatis memakai harga satuan tetap | Backend menyimpan total_amount; master tidak mempunyai harga | Total aktual tetap dapat diisi; jangan memakai satu harga keluarga untuk semua varian/history |
| Upload | CSV/XLSX, contoh batas 10 MB | Backend default 4 MiB | Gunakan batas runtime sebagai kontrak; jangan menaikkan hanya mengikuti teks desain |
| Tanggal unggahan | Referensi state menulis DD/MM/YYYY | Template/importer memakai YYYY-MM-DD | Tetapkan ISO untuk API/template; tampilan tanggal boleh lokal |
| Riwayat minimum | Design System menyebut 7 hari | Backend default 14 tanggal per produk; AE rata-rata 7 hari buka dan tidak menegakkan minimum 14 | Sepakati pengertian hari tercatat/nol, baru selaraskan readiness dan konfigurasi |
| Satuan | Nugget box, beberapa layar pcs/box; Strudel juga tidak konsisten | Seed ketiganya pcs | Satu unit_label resmi per produk; jangan menebak konversi |
| Buffer produksi | Contoh +4, +2, +1 dan persentase | AE saat ini hanya ceil(predicted_demand) | Jangan menyebut pembulatan sebagai safety buffer yang telah tervalidasi |
| Penjelasan | Uraian per produk dan badge tren | Satu teks explanation per run | Cukupkan teks tersimpan untuk MVP; data tambahan hanya jika AE menyediakannya |
| Fallback | Angka rekomendasi tetap tampil ketika narasi gagal | Backend sudah menyimpan angka dan explanation_source=fallback | Pertahankan. Fallback penjelasan tidak berarti forecast offline tersedia |
| Riwayat prediksi | Filter produk, cari tanggal/catatan, kartu statistik AI/fallback | List saat ini mendukung tanggal, status, pagination | Bila fitur UI dipertahankan, tambahkan filter dan agregasi tanpa tabel baru; statistik harus mencakup seluruh hasil filter |
| Evaluasi | Contoh “akurasi 94,8%/95%” | Backend memberi MAE/MAPE; FE referensi menghitung 100-MAPE | Jangan menjadikan angka mockup atau 100-MAPE sebagai akurasi universal. Tetapkan metrik dan sampelnya |
| Grafik evaluasi | Garis rekomendasi produksi vs aktual | MAE/MAPE backend dihitung dari predicted_demand vs aktual | Bedakan evaluasi forecast dan evaluasi rekomendasi; label/metrik perlu selaras |
| Asisten AI | Jawaban berbasis data, beberapa tautan navigasi | BE mengirim message/intent saja; AE ChatRequest mewajibkan contract_version; handler AE 501 | Perbaiki payload BE saat integrasi chat dikerjakan; jangan mengklaim chat siap |
| Login/sesi | Ada contoh username, perangkat terdaftar, inaktivitas 30 menit | Email/password, JWT default 1 jam; tidak ada mekanisme perangkat terdaftar/inaktivitas | Jangan menambah tabel perangkat/sesi demi teks mockup; tetapkan kebutuhan autentikasi yang sebenarnya |

Frontend pada referensi origin/main sudah membaca envelope dashboard `response.data.data`, sesuai backend. Tidak ada bukti dari kode ini bahwa semua data kosong disebabkan salah mengambil envelope. Working tree lokal memiliki versi dashboard berbeda; jangan mencampur hasil review keduanya.

## 7. Kesiapan prediksi berdasarkan data yang tersedia

Pada tanggal audit 2 Desember 2026, konfigurasi default menggunakan jendela **8 Oktober–2 Desember 2026**, target 3 Desember. Dengan pemetaan keluarga baseline, tetapi tanpa menambah nol:

| Produk | Tanggal tercatat dalam window | Syarat BE | Hasil |
|---|---:|---:|---|
| Banana Strudel | 18 | 14 | Lolos jumlah minimum |
| Banana Nugget | 4 | 14 | Belum cukup |
| Banana Cake | 12 | 14 | Belum cukup |

Ketiga keluarga terakhir tercatat pada 30 Oktober. Keempat tanggal di atas dan hitungan readiness adalah analisis file sumber, bukan isi database live.

Menurunkan minimum menjadi tujuh hari saja masih membuat Nugget tidak lolos. Menambah nol agar lolos akan mengubah makna data. AE memang memiliki asumsi nol pada hari buka; asumsi ini belum konsisten dengan aturan BE bahwa tidak tercatat berbeda dari nol.

Perlu satu keputusan data lintas tim: kapan catatan tidak ada berarti benar-benar nol, dan kapan berarti belum dicatat. BE tetap menjadi pelaksana aturan tersebut. Jangan mengganti tanggal Juni–Oktober menjadi November/Desember untuk mengejar window.

Untuk demo historis, gunakan lingkungan dan target tanggal demo yang jelas bila disepakati. Untuk prediksi produksi besok, utamakan data terbaru dan keterangan usia data; lulus minimum saja tidak membuktikan rekomendasi layak dipakai.

## 8. Urutan pekerjaan backend

1. **Tetapkan cakupan data dan satuan.** Rekomendasi awal tiga keluarga SPK; sepakati perlakuan Half, bundling, borongan, hari tanpa transaksi, serta apakah pendapatan hanya subset.
2. **Siapkan konverter DS dengan dry-run.** Pemetaan nama, agregasi tanggal/produk, produksi null, daftar pengecualian, jumlah baris, dan rekonsiliasi total. Tidak membuat produk otomatis atau mengisi nol. Format keluaran mengikuti importer.
3. **Tambahkan diagnostik data kosong.** Metadata tanggal data pertama/terakhir, jumlah catatan pada filter, serta usia data untuk readiness. Pertahankan filter eksplisit dan bentuk respons lama secara kompatibel.
4. **Sederhanakan impor dan tabel operasional.** Lepaskan ketergantungan runtime sales_imports, sesuaikan response/meta.import_id dan pengujian, lalu migrasikan arsip lama setelah verifikasi. Pertahankan endpoint POST /sales/imports agar FE tidak perlu mengganti URL.
5. **Uji AE nyata.** Forecast + nullable production, explanation sukses/gagal, penyimpanan hasil dan replay. Chat ditangani setelah endpoint AE siap.
6. **Isi temuan DS tervalidasi.** Bedakan periode historis dari “hari ini”; waste bulanan ditampilkan sebagai temuan bulanan, bukan grafik harian palsu.
7. **Validasi dari API.** Login, daftar produk, impor atomik, CRUD penjualan, dashboard periode historis/kosong, readiness, forecast, fallback explanation, serta riwayat yang tidak menghitung ulang.

Pekerjaan ini dapat dilakukan di backend tanpa mengubah komponen frontend. Perubahan kontrak yang tidak kompatibel tetap perlu dicatat untuk tim FE; perubahan internal database saja tidak mengharuskan UI ditulis ulang.

## 9. Rencana migrasi menuju lima tabel

Rencana ini belum dijalankan.

- Buat migrasi baru; jangan mengubah Bananettes_Schema.sql lama karena dibaca oleh migrasi yang sudah ada.
- Pertahankan ID users/products/sales/runs/items dan semua hasil prediksi yang sudah tersimpan.
- Siapkan perubahan importer untuk mengembalikan hasil validasi langsung, menjaga atomic insert dan unique product/date.
- Siapkan masa kompatibilitas untuk `import_id` pada sale/response/error. Penghapusan field langsung adalah perubahan kontrak meskipun UI tidak menampilkannya.
- Rekam jumlah baris dan hubungan import yang ada; arsipkan log impor dan pemetaannya sebelum mengeluarkannya dari skema aktif.
- Uji upgrade dengan data berisi penjualan hasil impor, impor gagal, prediksi sukses/fallback/gagal, dan foreign key.
- Terima migrasi hanya bila jumlah serta nilai penjualan dan hasil prediksi tetap sama, import duplikat tetap ditolak, dan tidak ada ketergantungan runtime pada tabel arsip.
- Tabel arsip tidak harus dihapus pada tahap ini. Target lima tabel adalah lima tabel bisnis yang dipakai runtime, bukan memaksa seluruh database hanya memiliki lima tabel.

## 10. Verifikasi sesi ini

Selesai:
- Membaca sumber BE dan membandingkan kontrak service FE dari referensi Git yang tersedia.
- Membaca dan merender ketiga PDF UI untuk inspeksi.
- Memeriksa CSV menggunakan parser CSV, menghitung nama/tanggal/jumlah/total, duplikat, subset AE, dan tanggal dalam window.
- Membaca kode forecast/explanation/chat AE serta preprocessing DS tanpa menjalankan notebook atau kode unggahan.
- Membuat rancangan tabel, pemetaan UI–API, dan urutan migrasi dalam dokumen ini.

Belum dilakukan:
- Query database live, pengujian layanan AE live, migrasi, impor data nyata, atau deployment.
- Suite tes aplikasi: tidak ada kode runtime diubah dan dependensi backend belum terpasang dalam workspace ini.

Hash SHA-256 salinan lokal:
- FE: 4371876e655d229f989188354277b6a15e861b8b590013178957688bcc29d822
- AE implementasi: 0ae3f0457d9bddb5f175f7cbe197429880aea7e44c32f56c5d898594f842c3f2
- AE rencana: 0eb95c8459dc10c019651a466b607dd0fad154437fbe3e96cf0a37572ef7e0a0
- DS: bb54bc9101108940feedf8fada72fe7e02ac6aa0c1dfb13e9f867c03b9635112

