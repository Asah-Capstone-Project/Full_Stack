# Integrasi konteks AE dan validasi riwayat DS pada backend

Endpoint assistant sebelumnya selalu mengirim context kosong, sehingga AE tidak menerima data penjualan/prediksi yang sudah ada di backend. Revisi ini mengirim ringkasan database yang terbatas dan memperjelas kualitas riwayat sebelum dipakai untuk prediksi. Cakupan hanya backend serta dokumentasinya; tidak ada perubahan frontend atau skema database.

## Perubahan

- Assistant membaca satu snapshot read-only: prediksi terakhir yang succeeded, rekomendasi dan satuan saat prediksi dibuat, serta ringkasan 30 hari yang berakhir pada penjualan aktual terakhir. Periode historis, produksi/waste null, dan sumber nol asumsi tetap jelas. Context dari klien ditolak. Data terkait yang tidak tersedia menghasilkan pemberitahuan tanpa angka/sumber rekaan.
- Konteks dibatasi sebagai objek utuh agar tidak terpotong batas 4.000 karakter milik AE. Rincian yang dibatasi ditandai; total/periode tetap dipertahankan. Tidak ada riwayat percakapan atau tabel tambahan.
- Readiness menolak panel produk/tanggal tidak lengkap dengan INCOMPLETE_HISTORY, sebelum run/panggilan AE dibuat. Detail maksimal 50 pasangan; jumlah penuh ada dalam missing_entries_count. Produk yang belum dicatat tidak lagi diam-diam dianggap nol oleh preprocessing AE.
- Readiness menambahkan data_fresh dan operational_ready, serta hitungan observasi/nol asumsi per produk. Kesegaran berarti data terakhir setiap produk maksimal satu hari lalu. Dataset historis lengkap tetap dapat diprediksi untuk demo/evaluasi, dengan peringatan tanggal pada respons dan teks explanation. Kualitas data saat request disimpan sebagai data_quality dalam snapshot yang sudah ada; metadata tersebut bukan ukuran akurasi model.
- Konfigurasi timeout/retry dibaca bersama oleh runtime, probe kontrak, dan deployment. Empat variabel AI_* kini diteruskan ke Vercel. Flag --require-ae memeriksa konfigurasi HTTPS/key untuk rilis yang membutuhkan AE, tanpa mengklaim layanan sudah terhubung.
- Probe kontrak mencakup forecast/explanation serta lima skenario assistant. Model/rule aktual dilaporkan; AE_EXPECTED_MODEL_VERSION dapat mensyaratkan LightGBM agar fallback tidak disalahartikan sebagai keberhasilan model tersebut.
- Kontrak aktif, kode error, panduan AE, README dan Postman diselaraskan. Endpoint dan contract_version tetap sama.

Pemetaan DS tidak berubah: 487 baris sumber menghasilkan 390 baris, terdiri dari 209 observasi dan 181 nol asumsi. Produksi/waste tidak tersedia tetap null. Tidak diperlukan migrasi, seed, atau impor ulang untuk database yang sudah berada di v1.4.

## Sumber pembanding

Backend dasar: main pada da0182e. Paket AE lokal memiliki commit arsip 3d736b9ba18dd4ac5d83628011346b4cb3a4a609; DS 589fe4d270171faaa857299fb0d08df17d1a101d. Paket AE sudah mengimplementasikan forecast, explanation, dan assistant; README/.env.example belum menyediakan URL layanan publik yang terverifikasi.

## Validasi 8 Desember 2026

| Pemeriksaan | Hasil |
|---|---|
| npm run lint | Lulus |
| npm test | 104 hasil: 102 lulus, 0 gagal, 2 suite database dilewati karena URL tes terpisah tidak disetel |
| npm run test:ae:contract | 9 pemeriksaan offline lulus; respons berasal dari mock |
| Payload hasil impor DS terhadap kode backend baru | 390 baris diterima; window 56 hari berisi 132 baris, panel lengkap, data_ready=true dan operational_ready=false pada 8 Desember |
| Validasi terhadap kelas skema dari paket AE | Forecast, explanation, dan 5 request chat diterima; produksi/waste tetap null |
| deploy-staging --check | Lulus pemeriksaan lokal dengan peringatan AE belum siap; timeout/retry tercantum dalam runtime |
| deploy-staging --check --require-ae | Ditolak sesuai tujuan karena konfigurasi lokal masih alamat loopback/tanpa key |
| npm run test:e2e | 1 pemeriksaan lulus, 12 terhalang EPERM pada listen HTTP/koneksi PostgreSQL; belum dapat dinyatakan lulus |
| git diff --check | Lulus |

Pengujian skema AE memakai Pydantic lokal 2.13.4, bukan runtime deployment AE. Model LightGBM, Gemini, respons HTTP layanan AE asli, dan koneksi dari Vercel belum diuji. Node lokal pada pemeriksaan adalah 25.4.0. E2E yang ditambahkan perlu dijalankan di lingkungan yang mengizinkan PostgreSQL dan server loopback sebelum merge.

## Penerapan dan batas perubahan

Minta tim AE menyediakan URL HTTPS akhir, memastikan AE_API_KEY sama pada kedua layanan, dan mengatur GEMINI_API_KEY di AE. Backend tidak membutuhkan Gemini key atau akses langsung database oleh AE. Isi .env.ae dan konfigurasi staging melalui editor/dashboard; jangan commit kredensial.

Jalankan lint, unit dan E2E, kemudian test:ae:contract -- --check dan --live pada layanan pengujian yang disepakati. Live mengirim fixture sintetis dan dapat memakai kuota LLM. Setelah itu uji dari backend staging: prediksi tersimpan dan terbaca ulang, idempotency, konteks assistant, penolakan data parsial, serta fallback explanation.

Revisi belum dideploy. POST /predictions tetap sinkron; batas waktu klien/hosting perlu diselaraskan dengan durasi AE. Frontend pada snapshot repo masih memakai timeout 15 detik dan tidak diubah pada pekerjaan ini. Kolom/kode respons baru perlu diinformasikan kepada tim FE. Penyesuaian kualitas riwayat dapat menolak input manual parsial yang dahulu lolos; lengkapi dengan data sebenarnya, bukan nol rekaan.
