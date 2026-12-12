# Paket desain backend Bananettes v1.4

A26-CS048 | 3 Desember 2026. Halaman 03 dan 04 di PDF diagram serta gambar di PDF PDM sudah memakai diagram v1.4.1 dari [aktif/diagram](../aktif/diagram/); PNG lama 03 dan 04 serta halaman draw.io paket ini tetap versi 3 Desember. Mengganti paket rancangan v1.2 sebagai acuan kode backend terbaru. Dokumen menjelaskan implementasi lokal v1.4; bukan klaim deployment operasional sudah diperbarui.

Paket ini merupakan ekspor desain bertanggal 3 Desember 2026. Keterangan deployment pada PDF/diagram mengikuti waktu ekspor; baca [catatan staging backend](../../backend/README.md#staging-dan-deployment) untuk pembaruan penerapan. Sumber kontrak aktif tersedia melalui [indeks dokumentasi](../README.md).

## Berkas utama

| Berkas | Isi |
|---|---|
| [Draw.io](diagram/Bananettes_Backend_v1.4.drawio) | Delapan halaman yang dapat diedit; kartu/table dikelompokkan dan konektor terhubung |
| [PDF diagram](pdf/01_Diagram_Backend_v1.4.pdf) | Delapan diagram siap dibagikan |
| [PDF PDM](pdf/02_PDM_Backend_v1.4.pdf) | Semua kolom, nullability, default, CHECK, FK dan indeks lima tabel aktif |
| [PDF arsitektur](pdf/03_Arsitektur_Backend_v1.4.pdf) | Runtime, CI/deployment, keputusan Vercel/Render dan batas integrasi |
| [PDF kontrak API](pdf/04_Kontrak_API_v1.4.pdf) | Kontrak lengkap 25 endpoint FE-BE, kontrak AE, dan format DS |
| [PDF kode error](pdf/05_Kode_Error_v1.4.pdf) | Error utama, detail validasi, dan kode yang disimpan pada run |
| [Postman v1.4](../aktif/Bananettes_SPK_v1.4.postman_collection.json) | 25 endpoint dengan tambahan skenario PATCH produksi null dan impor DS |
| [Schema hasil migrasi](schema.json) | Metadata PostgreSQL untuk memeriksa konsistensi PDM |

PNG per halaman tersedia di `diagram/png/`: arsitektur, alur utama, ERD sederhana, PDM lengkap, siklus status, pemetaan halaman ke endpoint, alur error prediksi, dan chat opsional.

Buka berkas draw.io melalui File > Open From > Device di diagrams.net/draw.io. Pilih tab sesuai topik. Arah panah runtime menunjukkan permintaan, hubungan ERD menunjukkan induk ke anak; tanda FK pada PDM menunjukkan kolom referensi.

## Perubahan penting

- Lima tabel bisnis aktif. Log impor lama menjadi arsip; tidak ada tabel log impor baru.
- Format DS mengikuti baseline AE. Nol asumsi diberi flag; produksi/waste historis tetap NULL.
- Minimum default prediksi tujuh tanggal dan window berakhir pada data terbaru.
- API memberikan rentang data dan umur data; periode eksplisit tidak diganti.
- Chat tetap opsional dan belum siap di AE. Intent other dibatasi pada klarifikasi/penolakan terarah dalam scope aplikasi.
- Plan awal memakai Render; implementasi deployment tim memakai Vercel. Catatan 28 November mengonfirmasi target opsi gratis, belum memastikan alasan khusus membatalkan Render.

## Sumber dan regenerasi

PDM diekspor dari delapan migrasi menggunakan database lokal sementara, tanpa membaca DATABASE_URL operasional. Diagram dan PDF dibangun dari geometri bersama; file PDF mempunyai teks yang dapat dicari, bukan hanya gambar halaman.

Dari root repository pada macOS (Python dengan Pillow, Swift/CoreGraphics, PostgreSQL lokal, dan dependensi backend):

```sh
node docs/tools/export-schema.mjs
python3 docs/tools/build-design.py
CLANG_MODULE_CACHE_PATH=/tmp/bananettes-swift-cache swift docs/tools/render-pdf.swift /tmp/bananettes-doc-jobs.json
```

Perintah pertama membuat lalu membersihkan database lokal sementara. Dua perintah berikutnya menulis dokumentasi/ekspor, tidak mengubah backend atau data usaha. Sumber Markdown kontrak, PDM, arsitektur, dan kode error berada di `docs/aktif/`. Skrip membangun ulang PDM dan kode error di folder tersebut, lalu menyiapkan PDF dari sumber aktif. Hasil desain tetap berada di `docs/desain-v1.4/`.

ZIP lama disimpan di [arsip paket v1.4](../arsip/paket-v1.4/Bananettes_Backend_v1.4.zip) dan tidak diperbarui oleh perintah di atas. Skrip layout masih memakai tanggal serta keterangan status ekspor 3 Desember; sesuaikan metadata itu saat menerbitkan ekspor baru dan periksa kesesuaiannya dengan sumber aktif.

Database operasional, deployment, serta dokumen project plan asli tidak diubah dalam pembaruan dokumentasi ini. Artefak v1.2/v1.3 dipertahankan sebagai arsip.
