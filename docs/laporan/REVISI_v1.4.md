# Ringkasan perubahan v1.4

Tanggal revisi: 3 Desember 2026. Awalan endpoint tetap `/api/v1`; health version menjadi `1.4.0`. Daftar 25 endpoint, autentikasi, pagination, format uang string, dan envelope mengikuti [v1.3](../arsip/v1.3/Kontrak_API_v1.3.md), kecuali perubahan di bawah. Acuan lengkap tersedia di [Kontrak API v1.4](../aktif/Kontrak_API_v1.4.md).

## Penjualan dan impor

- Respons penjualan menambah `is_inferred_zero: boolean`, hanya baca. `true` berarti nol asumsi dari panel DS sesuai baseline AE. Edit yang valid melalui PATCH membuatnya `false`.
- `import_id` tetap UUID kelompok unggahan. Tidak ada endpoint/tabel log impor aktif. Error tetap memuat baris, kolom, kode dan `request_id`; kegagalan setelah pembacaan file juga memuat `meta.import_id`. Error sebelum file dibaca tidak menjamin `import_id`.
- `POST /sales/imports` menerima template v1.3 dan format DS `tanggal_transaksi,nama_produk,kategori_order,jumlah_terjual,total_harga`, CSV/XLSX multipart field `file`.
- Format DS menggabungkan varian reguler Strudel/Nugget/Cake sesuai `petakan_produk()` pada baseline AE. Cake Pcs dan produk di luar pemetaan dikecualikan dengan ringkasan. Semua baris sumber tetap divalidasi.
- Dataset DS lengkap membentuk tiga produk × tanggal yang tercatat. Produk tanpa catatan pada tanggal tersebut mendapat nol asumsi, produksi `null`. Template biasa tidak mengisi kekosongan. Dataset DS parsial jangan diperlakukan sebagai catatan lengkap hari buka.
- Duplikat sumber pada tanggal/nama/kategori ditolak. Beberapa varian yang berbeda boleh digabung. Duplikat hasil terhadap database ditolak. Penulisan tetap satu transaksi.

Contoh tambahan pada `data` respons impor DS:

```json
{
  "format": "ds",
  "mapping_version": "ae-baseline-mean7-v0",
  "total_rows": 487,
  "inserted_rows": 390,
  "source_rows": 487,
  "included_source_rows": 381,
  "excluded_source_rows": 106,
  "inferred_zero_rows": 181,
  "recorded_days": 130,
  "included_quantity": 1057,
  "excluded_quantity": 826,
  "included_amount": "70397722.00",
  "excluded_amount": "25948000.00",
  "date_from": "2026-06-01",
  "date_to": "2026-10-31"
}
```

Respons juga memuat field lama `import_id`, `file_name`, `status`, serta `excluded_products` dan `note`. `total_rows` adalah baris sumber; `inserted_rows` adalah rekap/panel hasil pemetaan dan tidak harus sama. Impor template menambah `format: "template"`, `source_rows`, `inferred_zero_rows: 0`.

Batas tetap 4 MiB/10.000 baris; jumlah hasil pemetaan juga tidak boleh melebihi 10.000. `quantity_produced` opsional dan waste nullable tetap mengikuti v1.3.

## Kesiapan dan hasil prediksi

`GET /predictions/readiness` memakai default minimum 7 tanggal per produk, window 56 hari kalender berakhir di penjualan aktual terbaru (maksimal hari ini). Minimum dapat dikonfigurasi. Tanggal di database tidak diubah. Panel nol asumsi DS mengikuti masukan model AE; data `synthetic` dikecualikan.

Tambahan respons readiness: `latest_sale_date`, `data_age_days`, `note`. Jika tidak ada data, tanggal/umur bernilai `null` dan data tetap belum siap. Jika umur lebih dari satu hari, `note` menjelaskan penggunaan riwayat lama. Syarat data bukan jaminan model siap atau hasil cukup relevan untuk keputusan saat ini.

Hasil/detail/daftar prediksi menambah `data_age_days` dan `note` berdasarkan snapshot saat prediksi dibuat. Target tetap besok WITA. Konteks explanation memakai tujuh hari kalender terakhir pada window input, bukan tujuh hari sebelum target yang mungkin tidak berisi data.

Chat upstream menambahkan `contract_version: "1"` dan `context: {}` sesuai schema AE yang diserahkan. Layanan chat AE masih 501 pada kerangka yang diperiksa; fitur tambahan ini belum terbukti berfungsi dengan AE nyata.

## Dashboard

`GET /dashboard/last-update` menambah `first_sale_date`, `total_entries`, dan `available_period: {from,to}`. Untuk database kosong, tanggal bernilai `null` dan jumlah nol. Field lama tetap tersedia.

`GET /dashboard/summary` menambah `inferred_zero_entries` dan `observed_entries`. `recorded_entries` tetap jumlah seluruh baris aktual tersimpan. `completeness_percent` sekarang memakai observasi tanpa nol asumsi dibanding produk × hari kalender. Total penjualan/uang tidak berubah karena baris asumsi berisi nol. Kelengkapan produksi tetap dibanding semua baris tersimpan.

Evaluasi MAE/MAPE hanya memakai penjualan teramati. Nol asumsi tidak menjadi label aktual evaluasi. Nol manual tetap menjadi aktual nol: masuk MAE, dikecualikan dari MAPE.

File insights bawaan berisi ringkasan DS Juni–Oktober, dengan pemetaan produk memakai nama master agar tidak bergantung UUID contoh. Respons tetap memakai `product_ids`. File pengganti dapat memakai salah satu dari `product_ids` atau `product_names`. Temuan hanya tampil jika seluruh periodenya ada di filter dan produknya cocok; angka tersebut adalah ringkasan dataset historis, bukan hasil filter harian saat ini.

Filter dashboard tidak berubah: tanpa tanggal menggunakan 30 hari terakhir; tanggal eksplisit selalu dihormati. Gunakan `available_period` untuk menawarkan periode data tersedia pada UI. Data Juni–Oktober tidak otomatis muncul pada filter Desember.
