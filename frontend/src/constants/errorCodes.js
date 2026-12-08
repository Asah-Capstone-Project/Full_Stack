export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  IMPORT_VALIDATION_FAILED: 'IMPORT_VALIDATION_FAILED',
  IMPORT_EMPTY_FILE: 'IMPORT_EMPTY_FILE',
  IMPORT_TOO_MANY_ROWS: 'IMPORT_TOO_MANY_ROWS',
  NO_ACTIVE_PRODUCTS: 'NO_ACTIVE_PRODUCTS',
  INSUFFICIENT_HISTORY: 'INSUFFICIENT_HISTORY',
  INCOMPLETE_HISTORY: 'INCOMPLETE_HISTORY',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
  NOT_FOUND: 'NOT_FOUND',
  ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
  DUPLICATE_SALE: 'DUPLICATE_SALE',
  PREDICTION_IN_PROGRESS: 'PREDICTION_IN_PROGRESS',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  UNSUPPORTED_FILE_TYPE: 'UNSUPPORTED_FILE_TYPE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  AI_BAD_RESPONSE: 'AI_BAD_RESPONSE',
  AI_UNAVAILABLE: 'AI_UNAVAILABLE',
  AI_TIMEOUT: 'AI_TIMEOUT',
  NETWORK_ERROR: 'NETWORK_ERROR',
  // Kode tersimpan pada prediction_runs (Kontrak API v1.4 / kode_error.json)
  PROCESSING_TIMEOUT: 'PROCESSING_TIMEOUT',
  EXPLANATION_TIMEOUT: 'EXPLANATION_TIMEOUT',
  EXPLANATION_QUOTA_EXCEEDED: 'EXPLANATION_QUOTA_EXCEEDED',
  EXPLANATION_BAD_RESPONSE: 'EXPLANATION_BAD_RESPONSE',
  EXPLANATION_UNAVAILABLE: 'EXPLANATION_UNAVAILABLE',
};

export const ERROR_MESSAGES = {
  [ERROR_CODES.VALIDATION_FAILED]:
    'Data belum lengkap atau formatnya salah. Periksa kolom yang ditandai.',
  [ERROR_CODES.IMPORT_VALIDATION_FAILED]:
    'File belum disimpan. Perbaiki baris yang bermasalah lalu unggah ulang.',
  [ERROR_CODES.IMPORT_EMPTY_FILE]:
    'File kosong atau tidak berisi data penjualan.',
  [ERROR_CODES.IMPORT_TOO_MANY_ROWS]:
    'File terlalu banyak baris. Pecah menjadi beberapa file, maksimal 10.000 baris per file.',
  [ERROR_CODES.NO_ACTIVE_PRODUCTS]:
    'Belum ada produk aktif untuk diprediksi.',
  [ERROR_CODES.INSUFFICIENT_HISTORY]:
    'Data penjualan belum cukup untuk membuat prediksi.',
  [ERROR_CODES.INCOMPLETE_HISTORY]:
    'Riwayat produk belum lengkap pada beberapa tanggal. Lengkapi catatan penjualan; isi nol hanya jika benar-benar tidak terjual.',
  [ERROR_CODES.INVALID_CREDENTIALS]: 'Email atau kata sandi salah.',
  [ERROR_CODES.UNAUTHORIZED]: 'Sesi berakhir. Silakan masuk kembali.',
  [ERROR_CODES.ACCOUNT_INACTIVE]: 'Akun ini tidak dapat digunakan.',
  [ERROR_CODES.NOT_FOUND]: 'Data tidak ditemukan.',
  [ERROR_CODES.ROUTE_NOT_FOUND]: 'Alamat tidak ditemukan.',
  [ERROR_CODES.DUPLICATE_SALE]:
    'Data untuk produk dan tanggal ini sudah ada. Ubah data lama bila perlu dikoreksi.',
  [ERROR_CODES.PREDICTION_IN_PROGRESS]:
    'Prediksi untuk tanggal ini sedang diproses. Tunggu sebentar.',
  [ERROR_CODES.FILE_TOO_LARGE]: 'Ukuran file melebihi 4 MB.',
  [ERROR_CODES.UNSUPPORTED_FILE_TYPE]:
    'Gunakan file CSV atau XLSX sesuai template.',
  [ERROR_CODES.RATE_LIMITED]:
    'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
  [ERROR_CODES.INTERNAL_ERROR]:
    'Terjadi kesalahan pada server. Coba lagi.',
  [ERROR_CODES.AI_BAD_RESPONSE]:
    'Layanan prediksi mengirim hasil yang tidak sesuai. Coba lagi.',
  [ERROR_CODES.AI_UNAVAILABLE]:
    'Layanan prediksi sedang tidak tersedia. Coba lagi beberapa saat.',
  [ERROR_CODES.AI_TIMEOUT]:
    'Layanan prediksi terlalu lama merespons. Coba lagi.',
  [ERROR_CODES.NETWORK_ERROR]:
    'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.',
  [ERROR_CODES.PROCESSING_TIMEOUT]:
    'Proses prediksi melewati batas waktu di server. Silakan coba jalankan ulang.',
  [ERROR_CODES.EXPLANATION_TIMEOUT]:
    'Penjelasan AI melewati batas waktu, sehingga ditampilkan ringkasan otomatis.',
  [ERROR_CODES.EXPLANATION_QUOTA_EXCEEDED]:
    'Kuota layanan penjelasan AI sedang penuh, sehingga ditampilkan ringkasan otomatis.',
  [ERROR_CODES.EXPLANATION_BAD_RESPONSE]:
    'Format penjelasan AI tidak sesuai, sehingga ditampilkan ringkasan otomatis.',
  [ERROR_CODES.EXPLANATION_UNAVAILABLE]:
    'Layanan penjelasan AI sedang tidak tersedia, sehingga ditampilkan ringkasan otomatis.',
};
