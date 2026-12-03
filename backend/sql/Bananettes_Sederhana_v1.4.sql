-- Lima tabel bisnis aktif. Arsip lama dipertahankan agar upgrade tidak membuang data.
BEGIN;

CREATE SCHEMA IF NOT EXISTS backend_archive;
ALTER TABLE daily_sales DROP CONSTRAINT daily_sales_import_id_fkey;
ALTER TABLE sales_imports SET SCHEMA backend_archive;

-- import_id tetap menjadi ID kelompok unggahan untuk kompatibilitas API.
-- Unggahan baru tidak membutuhkan tabel log atau lifecycle terpisah.
COMMENT ON COLUMN daily_sales.import_id IS 'ID kelompok unggahan; log sebelum v1.4 tersedia di backend_archive.sales_imports.';

ALTER TABLE daily_sales ADD COLUMN is_inferred_zero BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE daily_sales ADD CONSTRAINT ck_daily_sales_inferred_zero CHECK (
    NOT is_inferred_zero OR (quantity_sold = 0 AND total_amount = 0 AND quantity_produced IS NULL)
);
COMMENT ON COLUMN daily_sales.is_inferred_zero IS 'Nol asumsi dari panel hari buka dataset DS sesuai baseline AE, bukan input nol manual.';

-- Asumsi nol boleh menjadi input model, tetapi bukan bukti aktual untuk MAE/MAPE.
CREATE OR REPLACE VIEW v_prediction_evaluation AS
WITH ranked AS (
    SELECT r.id AS prediction_run_id, r.target_date, r.created_at, r.completed_at,
           i.product_id, i.product_name_snapshot, i.predicted_demand, i.recommended_quantity,
           ROW_NUMBER() OVER (
               PARTITION BY i.product_id, r.target_date
               ORDER BY r.completed_at DESC, r.created_at DESC, r.id DESC
           ) AS rn
    FROM prediction_runs r
    JOIN prediction_items i ON i.prediction_run_id = r.id
    WHERE r.status = 'succeeded'
      AND (r.completed_at AT TIME ZONE 'Asia/Makassar')::date < r.target_date
)
SELECT p.prediction_run_id, p.target_date, p.product_id, p.product_name_snapshot,
       p.predicted_demand, p.recommended_quantity,
       s.quantity_sold AS actual_quantity, s.quantity_produced, s.waste_quantity,
       ABS(p.predicted_demand - s.quantity_sold) AS absolute_error,
       CASE WHEN s.quantity_sold > 0
            THEN ABS(p.predicted_demand - s.quantity_sold) / s.quantity_sold * 100
            ELSE NULL END AS absolute_percentage_error
FROM ranked p
LEFT JOIN daily_sales s ON s.product_id = p.product_id
    AND s.sale_date = p.target_date AND s.data_origin = 'actual' AND NOT s.is_inferred_zero
WHERE p.rn = 1;

COMMIT;
