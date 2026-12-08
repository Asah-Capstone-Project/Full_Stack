# Daftar kode error v1.4

Acuan bersama FE/BE. Revisi 8 Desember 2026 menambah INCOMPLETE_HISTORY untuk mencegah riwayat manual yang belum lengkap dianggap nol oleh AE.

## Error HTTP

| Kode | HTTP | Kondisi | Tindakan FE |
|---|---|---|---|
| VALIDATION_FAILED | 400 | Isi body atau query tidak lolos validasi Joi. | Tandai kolom sesuai details[].field dan tampilkan details[].message di bawahnya. |
| IMPORT_VALIDATION_FAILED | 400 | Ada baris atau kolom file yang tidak valid; tidak ada baris yang disimpan. | Tampilkan baris, kolom, pesan. Gunakan request_id dan import_id jika tersedia untuk diagnosis; tidak ada endpoint riwayat log impor. |
| IMPORT_EMPTY_FILE | 400 | File tidak berisi baris data selain header. | Tampilkan pesan di area unggah. |
| IMPORT_TOO_MANY_ROWS | 400 | Baris sumber atau hasil pemetaan DS melebihi batas 10.000. | Tampilkan pesan di area unggah. |
| NO_ACTIVE_PRODUCTS | 400 | Tidak ada produk aktif saat meminta prediksi. | Tampilkan pesan; kondisi ini seharusnya tidak terjadi setelah seed. |
| INSUFFICIENT_HISTORY | 400 | Ada produk aktif dengan kurang dari minimum 7 tanggal dalam window 56 hari yang berakhir pada data aktual terbaru; batas dapat dikonfigurasi. | Tampilkan daftar produk dari details: hari tercatat dan hari yang dibutuhkan, plus tombol ke halaman Data Penjualan. |
| INCOMPLETE_HISTORY | 400 | Riwayat produk/tanggal belum lengkap meskipun minimum hari terpenuhi. | Lengkapi pasangan product_id/sale_date dalam details (maksimal 50); jumlah penuh ada di meta.missing_entries_count. |
| INVALID_CREDENTIALS | 401 | Email tidak terdaftar atau kata sandi salah (pesan sengaja sama). | Tampilkan di formulir login; jangan sebut mana yang salah. |
| UNAUTHORIZED | 401 | Token tidak ada, tidak valid, atau kedaluwarsa. | Hapus token, arahkan ke halaman login, lalu kembali ke halaman semula setelah login. |
| ACCOUNT_INACTIVE | 403 | Akun dinonaktifkan (users.is_active = false). | Hapus token dan tampilkan pesan di halaman login. |
| NOT_FOUND | 404 | ID data tidak ditemukan. | Tampilkan pesan dan tombol kembali ke daftar. |
| ROUTE_NOT_FOUND | 404 | Alamat endpoint tidak ada. | Tidak ditampilkan ke pengguna; tanda bug pemanggilan API. |
| DUPLICATE_SALE | 409 | Kombinasi produk dan tanggal sudah tercatat. | Tampilkan pesan dan tautan ke data lama (details[0].existing_id). |
| PREDICTION_IN_PROGRESS | 409 | Masih ada run processing untuk tanggal target yang sama (klik ganda atau tab lain). | Tetap tampilkan status memproses; cek GET /predictions/{meta.prediction_run_id} setiap 5 detik. |
| FILE_TOO_LARGE | 413 | File melebihi batas aplikasi default 4 MiB (4.194.304 byte). | Sebaiknya dicegah dulu di front-end sebelum diunggah. |
| UNSUPPORTED_FILE_TYPE | 415 | Bukan .csv atau .xlsx, atau isi file tidak sesuai ekstensinya. | Tampilkan pesan dan tautan unduh template. |
| RATE_LIMITED | 429 | Terlalu banyak percobaan login atau permintaan. | Nonaktifkan tombol sampai waktu di header Retry-After habis. |
| INTERNAL_ERROR | 500 | Kesalahan tak terduga di server. | Tampilkan pesan umum dan meta.request_id agar mudah dilacak. |
| AI_BAD_RESPONSE | 502 | Respons layanan AI tidak sesuai kontrak (produk kurang, angka negatif, format salah). | Tampilkan status error dengan tombol Coba Lagi. |
| AI_UNAVAILABLE | 503 | Layanan AI mati, mengembalikan 5xx, atau menolak kunci API. | Tampilkan status error dengan tombol Coba Lagi. |
| DB_UNAVAILABLE | 503 | Database tidak dapat dihubungi (dari /health/ready). | Hanya untuk pemantauan; tidak dipanggil front-end. |
| AI_TIMEOUT | 504 | Layanan AI tidak menjawab dalam batas waktu. | Tampilkan status error dengan tombol Coba Lagi; sebutkan bahwa layanan mungkin sedang menyala. |

## Detail validasi

| Kode | Kondisi | Pesan |
|---|---|---|
| REQUIRED | Kolom wajib kosong. | Kolom ini wajib diisi. |
| INVALID_FORMAT | Format salah: tanggal bukan YYYY-MM-DD, email tidak sah, UUID tidak sah. | Format tidak sesuai. Contoh tanggal: 2026-11-21. |
| INVALID_DATE | Tanggal tidak ada di kalender, misalnya 2026-02-30. | Tanggal tidak valid. |
| NOT_INTEGER | Jumlah terjual atau produksi berisi pecahan atau teks. | Isi dengan bilangan bulat. |
| INVALID_DECIMAL | Total harga berisi teks, koma desimal, atau pemisah ribuan. | Isi angka tanpa titik ribuan, contoh 660000 atau 660000.50. |
| NEGATIVE_VALUE | Angka kurang dari 0. | Angka tidak boleh negatif. |
| OUT_OF_RANGE | Melebihi batas: angka terlalu besar, rentang tanggal lebih dari 366 hari, limit lebih dari 100. | Nilai di luar batas yang diizinkan. |
| SOLD_EXCEEDS_PRODUCED | Produksi diketahui dan jumlah terjual melebihi jumlah produksi. | Jumlah terjual tidak boleh melebihi jumlah produksi yang diisi. |
| FUTURE_DATE_NOT_ALLOWED | Tanggal penjualan setelah hari ini (WITA). | Tanggal penjualan tidak boleh melewati hari ini. |
| UNKNOWN_PRODUCT | Nama atau ID produk tidak terdaftar. | Produk tidak dikenal. Gunakan nama produk yang terdaftar. |
| INACTIVE_PRODUCT | Produk arsip dipakai untuk input baru. | Produk ini sudah tidak aktif. |
| READ_ONLY_FIELD | Mengirim field sistem seperti waste_quantity, created_by, import_id atau is_inferred_zero. | Kolom ini dihitung otomatis dan tidak perlu diisi. |
| UNKNOWN_FIELD | Mengirim kolom yang tidak dikenal. | Kolom tidak dikenal. |
| DUPLICATE_IN_FILE | Template: produk/tanggal berulang. DS: tanggal/nama/kategori sumber berulang; varian berbeda boleh diagregasi. | Produk dan tanggal ini muncul lebih dari sekali. Jumlahkan menjadi satu baris per hari. |
| DUPLICATE_SALE | Produk dan tanggal di file sudah ada di database. | Data untuk produk dan tanggal ini sudah ada. |
| MISSING_COLUMN | Header file tidak memuat salah satu dari lima kolom. | Kolom wajib tidak ada di header. |
| UNEXPECTED_COLUMN | Header tambahan/duplikat di luar format template operasional atau format DS. | Kolom ini tidak ada di template. |

## Kode tersimpan pada run

| Kolom | Kode | Arti |
|---|---|---|
| prediction_runs.error_code | AI_TIMEOUT | Forecast melewati batas waktu. |
| prediction_runs.error_code | AI_UNAVAILABLE | Layanan AI mati, 5xx, atau kunci ditolak. |
| prediction_runs.error_code | AI_BAD_RESPONSE | Respons forecast tidak sesuai kontrak. |
| prediction_runs.error_code | PROCESSING_TIMEOUT | Run tertahan di processing lebih dari 120 detik, misalnya server restart. |
| prediction_runs.error_code | INTERNAL_ERROR | Kesalahan tak terduga saat menyimpan hasil. |
| prediction_runs.explanation_error_code | EXPLANATION_TIMEOUT | Penjelasan melewati 20 detik atau sisa waktu tidak cukup. |
| prediction_runs.explanation_error_code | EXPLANATION_QUOTA_EXCEEDED | Kuota Gemini habis (AE mengembalikan 429). |
| prediction_runs.explanation_error_code | EXPLANATION_BAD_RESPONSE | Teks kosong atau lebih dari 1.500 karakter. |
| prediction_runs.explanation_error_code | EXPLANATION_UNAVAILABLE | Layanan penjelasan mati atau error lain. |

Kode endpoint dan envelope lengkap tersedia di kode_error.json serta Kontrak_API_v1.4.md. Error global RATE_LIMITED, ROUTE_NOT_FOUND dan INTERNAL_ERROR tetap berlaku. Log impor aktif tidak disimpan; request_id dan import_id (jika tersedia) hanya identitas diagnosis/kelompok.
