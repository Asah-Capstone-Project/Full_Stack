-- Bananettes v1.3: data penjualan asli dapat dicatat tanpa produksi historis.
-- Dijalankan oleh migrasi setelah skema v1.2. Tidak mengisi ulang data lama.
BEGIN;

ALTER TABLE daily_sales
    ALTER COLUMN quantity_produced DROP NOT NULL,
    ALTER COLUMN waste_quantity DROP NOT NULL;

-- Generated expression tetap produksi - terjual: NULL - angka menghasilkan NULL.
-- Constraint lama tetap menolak negatif serta terjual > produksi yang diketahui.
COMMENT ON COLUMN daily_sales.quantity_produced IS
    'Produksi aktual per produk per tanggal; NULL berarti tidak diketahui, 0 berarti tercatat tidak produksi. Bukan estimasi atau dummy.';
COMMENT ON COLUMN daily_sales.waste_quantity IS
    'Sisa sederhana produksi - terjual; NULL jika produksi tidak diketahui. Bukan catatan barang dibuang dan tidak menghitung stok bawaan.';

COMMIT;
