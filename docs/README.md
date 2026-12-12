# Dokumentasi backend Bananettes

**Acuan implementasi aktif: v1.4.** Base path API tetap `/api/v1`. Mulai dari [README backend](../backend/README.md) untuk setup, pengujian, dan deployment, lalu baca kontrak API untuk integrasi.

## Acuan aktif

| Dokumen | Kegunaan |
|---|---|
| [Kontrak API v1.4](aktif/Kontrak_API_v1.4.md) | Endpoint, payload, respons, dan validasi |
| [Postman v1.4](aktif/Bananettes_SPK_v1.4.postman_collection.json) | Koleksi request untuk mencoba API |
| [ERD](aktif/diagram/ERD_Bananettes.drawio) · [PDM](aktif/diagram/PDM_Bananettes.drawio) | Diagram draw.io Crow's Foot untuk skema v1.4.1; ekspor PNG ada di folder yang sama |
| [PDM v1.4](aktif/PDM_BACKEND_v1.4.md) | Rincian kolom, constraint, dan index lima tabel bisnis aktif |
| [Arsitektur v1.4](aktif/ARSITEKTUR_BACKEND_v1.4.md) | Alur runtime dan keputusan hosting |
| [Kode error v1.4](aktif/KODE_ERROR_v1.4.md) · [JSON](aktif/kode_error.json) | Kode HTTP, detail validasi, dan error pada run |
| [Contoh insights](aktif/contoh_insights.json) | Contoh format temuan DS; sumber runtime ada di `backend/data/insights.json` |
| [Paket desain v1.4](desain-v1.4/README.md) | Diagram arsitektur, alur, dan schema hasil migrasi 3 Desember; halaman ERD dan PDM-nya digantikan diagram di `aktif/diagram/` |

## Panduan

| Dokumen | Kapan digunakan |
|---|---|
| [Integrasi AE](panduan/INTEGRASI_AE.md) | Menyiapkan dan menguji hubungan backend dengan layanan AE |
| [Upgrade v0.1 ke v1.2](panduan/UPGRADE_v1.2.md) | Menangani database v0.1; hanya menjelaskan tahap migrasi lama, bukan seluruh upgrade ke v1.4 |

## Laporan bertanggal

Laporan mencatat hasil pada versi dan tanggal yang disebutkan. Pernyataan "belum deploy" atau hasil tes di laporan lama tidak menunjukkan kondisi layanan saat ini.

| Dokumen | Cakupan |
|---|---|
| [Audit akhir backend 12 Desember](laporan/AUDIT_AKHIR_BACKEND_2026-12-12.md) | Laporan uji FE, temuan audit, revisi v1.4.1, dan urutan penerapan di staging |
| [Uji AE live dan audit 8 Desember](laporan/UJI_AE_LIVE_DAN_AUDIT_2026-12-08.md) | Uji kontrak AE live, deploy staging `--require-ae`, audit tes lokal, dan pembaruan dependensi |
| [Integrasi AE/DS 8 Desember](laporan/INTEGRASI_AE_DS_2026-12-08.md) | Konteks assistant, panel riwayat, konfigurasi deployment, dan hasil uji revisi backend |
| [Ringkasan revisi v1.4](laporan/REVISI_v1.4.md) | Perubahan kontrak pada 3 Desember 2026 |
| [Hasil implementasi v1.4](laporan/BACKEND_SEDERHANA_v1.4.md) | Hasil implementasi dan pengujian lokal pada 3 Desember 2026 |
| [Audit awal](laporan/AUDIT_PENYEDERHANAAN_BACKEND_2026-12-02.md) | Kajian 2 Desember 2026 sebelum implementasi v1.4 |
| [Pengujian HTTP v1.3](laporan/PENGUJIAN_HTTP_E2E.md) | Riwayat pemeriksaan 29–30 November 2026; bukan hasil tes v1.4 |

## Arsip dan alat dokumentasi

- [Indeks arsip](arsip/README.md): kontrak, Postman, dan catatan v1.2/v1.3 serta salinan ZIP paket v1.4 tanggal 3 Desember 2026.
- `tools/`: skrip ekspor schema dan pembuatan desain. Ikuti [petunjuk regenerasi](desain-v1.4/README.md#sumber-dan-regenerasi).
- [Pintu masuk kontrak](kontrak-api.md) selalu menunjuk versi aktif. [Alamat kontrak v1.3 lama](Kontrak_API_v1.3.md) dipertahankan sebagai pengarah agar tautan yang sudah digunakan tetap berfungsi.

## Versi aktif dan status penerapan

Versi aktif berarti acuan kode di repository. Catatan penerapan terbaru tersedia di [status staging backend](../backend/README.md#staging-dan-deployment): log operator 3 Desember 2026 mencatat migrasi/deploy v1.4 dan 22 smoke test lulus; catatan 4 Desember memuat hasil impor/dashboard. Ini catatan bertanggal, bukan pemeriksaan langsung layanan. Catatan 8 Desember memuat deploy revisi integrasi (22 smoke test lulus) dan uji AE live: forecast lulus, explanation masih HTTP 503 dari sisi AE.

PDF, diagram, dan ZIP merupakan ekspor bertanggal. Jika ekspor dan sumber berbeda, gunakan Markdown di `aktif/` untuk kontrak serta README backend untuk status penerapan.

## Aturan pembaruan

1. Perbarui acuan di `aktif/` ketika perilaku backend berubah; selaraskan Postman dan contoh terkait.
2. Simpan hasil audit, revisi, dan pengujian di `laporan/` dengan tanggal serta versi yang jelas.
3. Saat versi digantikan, pindahkan acuannya ke `arsip/<versi>/` dan arahkan indeks ke versi aktif baru. Panduan migrasi yang masih diperlukan tetap mudah ditemukan di `panduan/`.
4. Perbarui tautan relatif, input/output skrip, serta ekspor yang terdampak. Jangan mengubah laporan lama menjadi klaim pengujian baru.
