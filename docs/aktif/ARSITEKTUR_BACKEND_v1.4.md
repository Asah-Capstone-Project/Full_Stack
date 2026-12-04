# Arsitektur backend v1.4

Rancangan 3 Desember 2026; acuan arsitektur implementasi v1.4. Status penerapan dicatat terpisah di [README backend](../../backend/README.md#staging-dan-deployment). Catatan tersebut memuat migrasi/deploy 3 Desember dan hasil impor 4 Desember; bukan pemeriksaan langsung layanan saat dokumen ini dibaca.

## Alur runtime

Owner memakai UI React/Vite. Frontend mengirim HTTPS/JSON atau multipart ke API Express `/api/v1` di Vercel. Backend memvalidasi JWT dan input, membaca/menulis PostgreSQL Neon, serta menghubungi layanan AE melalui HTTPS. Database URL, JWT secret dan API key AE berada di server. Frontend tidak mengakses database atau API key AE secara langsung.

AE memakai `POST /v1/forecast` lalu `POST /v1/explanations`. Target hosting AE pada plan adalah Hugging Face Spaces; layanan final belum diverifikasi. Hanya backend yang menyimpan run/item dan snapshot. Model, training dan dokumen RAG tetap menjadi bagian AE/DS.

File DS masuk lewat endpoint impor yang sama dengan template operasional; hasil pemetaan mengikuti baseline AE. Temuan DS dibundel sebagai `data/insights.json`. Tidak diperlukan service ETL, tabel insights, tabel waste, atau tabel chat baru untuk alur ini.

## Jalur pengembangan dan deployment

GitHub menyimpan source. GitHub Actions menjalankan pemeriksaan pada pull request/push. Itu jalur pengembangan, bukan trafik owner. Deployment staging dilakukan oleh pengelola melalui Vercel CLI; jangan menggambar panah GitHub ke FE/BE sebagai deploy otomatis yang sudah aktif. Frontend dan backend ditempatkan pada proyek deployment masing-masing.

Koneksi runtime Vercel memakai Neon pooled. Migrasi memakai koneksi langsung dari lingkungan pengelola sebelum kode baru dinyalakan. Backend tidak menjalankan migrasi setiap request. Konfigurasi `render.yaml` tetap menjadi opsi deployment sesuai plan awal, tetapi bukan hosting aktif pada catatan staging.

## Keputusan hosting yang dapat dikonfirmasi

- Plan awal: backend Render, frontend Vercel.
- Catatan pembahasan 28 November 2026: pengguna memilih Vercel karena ingin opsi gratis. Deployment kemudian menggunakan CLI; pada pembahasan itu integrasi Git repo privat organisasi menjadi kendala dan deployment manual digunakan.
- Belum ditemukan catatan eksplisit yang memastikan alasan khusus membatalkan Render, misalnya kendala kartu, akun, atau kegagalan Render. Dokumen tidak menyimpulkan Render harus berbayar.
- Plan lama menyebut keterlambatan request pertama pada layanan free yang tidur, tetapi belum ada bukti bahwa itu alasan keputusan pindah. Ini konteks plan, bukan alasan historis yang dipastikan.

Keterangan ini mencatat percakapan dan keadaan proyek saat itu, bukan perbandingan paket/harga hosting terkini.

## Batas yang perlu terlihat dalam diagram

| Batas | Perilaku |
|---|---|
| Impor | Maksimal 4 MiB dan 10.000 baris; UI 10 MB belum selaras |
| Transaksi | Seluruh penjualan hasil unggah masuk atau tidak ada yang masuk |
| Prediksi | Minimum default 7 tanggal per produk; window 56 hari berakhir pada data terbaru |
| Penjelasan | Gagal explanation tetap menghasilkan fallback dari angka forecast |
| Kegagalan forecast | Run failed dan error jelas; tidak menghasilkan angka prediksi buatan |
| Data lama | Umur data dicantumkan; tanggal tidak dipindahkan ke hari ini |
| Chat | Opsional dan stateless; kerangka AE masih 501, gateway memetakan menjadi 503 |
| Arsip | Log impor lama dipindah schema; tidak berada pada jalur impor baru |

Lihat delapan halaman [diagram v1.4](../desain-v1.4/README.md), [PDM lengkap](PDM_BACKEND_v1.4.md), dan [kontrak API](Kontrak_API_v1.4.md).
