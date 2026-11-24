-- Bananettes / A26-CS048 - Uji skema v1.2 (sama dengan v1.1)
-- Jalankan setelah Bananettes_Schema.sql pada DATABASE UJI KOSONG, bukan database produksi:
--   psql "$DATABASE_URL_TEST" -v ON_ERROR_STOP=1 -f Bananettes_Uji_Skema.sql
-- Setiap blok mencetak NOTICE "LULUS ..." atau menghentikan skrip dengan "GAGAL ...".
-- Seluruh data uji dibatalkan dengan ROLLBACK di akhir.
\set ON_ERROR_STOP 1
BEGIN;

CREATE TEMP TABLE uji_ctx AS
WITH u AS (
    INSERT INTO users (full_name, email, password_hash) VALUES ('Uji', 'uji@contoh.test', 'hash-uji') RETURNING id
), p AS (
    INSERT INTO products (name) VALUES ('Produk Uji') RETURNING id
)
SELECT u.id AS user_id, p.id AS product_id FROM u, p;

-- U01: sisa dihitung otomatis
DO $$
DECLARE c uji_ctx; w INTEGER;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO daily_sales (product_id, sale_date, quantity_sold, total_amount, quantity_produced, created_by)
    VALUES (c.product_id, DATE '2026-11-19', 15, 750000, 20, c.user_id) RETURNING waste_quantity INTO w;
    IF w <> 5 THEN RAISE EXCEPTION 'GAGAL U01: sisa % bukan 5', w; END IF;
    RAISE NOTICE 'LULUS U01 sisa otomatis = 5';
END $$;

-- U02: terjual melebihi produksi ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO daily_sales (product_id, sale_date, quantity_sold, total_amount, quantity_produced, created_by)
    VALUES (c.product_id, DATE '2026-11-18', 21, 1, 20, c.user_id);
    RAISE EXCEPTION 'GAGAL U02: terjual > produksi diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U02 terjual > produksi ditolak';
END $$;

-- U03: produk dan tanggal ganda ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO daily_sales (product_id, sale_date, quantity_sold, total_amount, quantity_produced, created_by)
    VALUES (c.product_id, DATE '2026-11-19', 1, 1, 2, c.user_id);
    RAISE EXCEPTION 'GAGAL U03: duplikat produk-tanggal diterima';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'LULUS U03 duplikat produk-tanggal ditolak';
END $$;

-- U04: angka negatif ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO daily_sales (product_id, sale_date, quantity_sold, total_amount, quantity_produced, created_by)
    VALUES (c.product_id, DATE '2026-11-17', -1, 1, 2, c.user_id);
    RAISE EXCEPTION 'GAGAL U04: angka negatif diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U04 angka negatif ditolak';
END $$;

-- U05: waste_quantity tidak boleh diisi manual
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO daily_sales (product_id, sale_date, quantity_sold, total_amount, quantity_produced, waste_quantity, created_by)
    VALUES (c.product_id, DATE '2026-11-16', 1, 1, 2, 1, c.user_id);
    RAISE EXCEPTION 'GAGAL U05: waste_quantity manual diterima';
EXCEPTION WHEN generated_always THEN RAISE NOTICE 'LULUS U05 waste_quantity manual ditolak';
END $$;

-- U06: nama produk ganda beda kapital dan spasi ditolak
DO $$
BEGIN
    INSERT INTO products (name) VALUES ('  produk UJI ');
    RAISE EXCEPTION 'GAGAL U06: nama produk ganda diterima';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'LULUS U06 nama produk ganda ditolak';
END $$;

-- U07: run sukses masuk view evaluasi dengan error yang benar
CREATE TEMP TABLE uji_run AS SELECT gen_random_uuid() AS run_id;
DO $$
DECLARE c uji_ctx; r UUID; ae NUMERIC; ape NUMERIC;
BEGIN
    SELECT * INTO c FROM uji_ctx; SELECT run_id INTO r FROM uji_run;
    INSERT INTO prediction_runs (id, requested_by, request_key, target_date, history_start_date, history_end_date, input_snapshot)
    VALUES (r, c.user_id, gen_random_uuid(), DATE '2026-11-19', DATE '2026-11-01', DATE '2026-11-18', '{}');
    INSERT INTO prediction_items (prediction_run_id, product_id, product_name_snapshot, predicted_demand, recommended_quantity)
    VALUES (r, c.product_id, 'Produk Uji', 17.4, 18);
    UPDATE prediction_runs SET status = 'succeeded', model_version = 'uji-m1', recommendation_rule_version = 'uji-r1',
        explanation = 'Penjelasan uji', explanation_source = 'fallback', completed_at = TIMESTAMPTZ '2026-11-18 20:00+08'
    WHERE id = r;
    SELECT absolute_error, round(absolute_percentage_error, 2) INTO ae, ape
    FROM v_prediction_evaluation WHERE prediction_run_id = r;
    IF ae IS DISTINCT FROM 2.4 OR ape IS DISTINCT FROM 16.00 THEN
        RAISE EXCEPTION 'GAGAL U07: error % / % bukan 2.4 / 16.00', ae, ape;
    END IF;
    RAISE NOTICE 'LULUS U07 view evaluasi: error 2.4, APE 16%%';
END $$;

-- U08: prediksi yang selesai pada tanggal target tidak masuk evaluasi
DO $$
DECLARE r UUID; n INTEGER;
BEGIN
    SELECT run_id INTO r FROM uji_run;
    UPDATE prediction_runs SET completed_at = TIMESTAMPTZ '2026-11-19 09:00+08' WHERE id = r;
    SELECT count(*) INTO n FROM v_prediction_evaluation WHERE prediction_run_id = r;
    IF n <> 0 THEN RAISE EXCEPTION 'GAGAL U08: prediksi terlambat ikut dievaluasi'; END IF;
    RAISE NOTICE 'LULUS U08 prediksi terlambat diabaikan';
END $$;

-- U09: run sukses tanpa penjelasan ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO prediction_runs (requested_by, request_key, target_date, history_start_date, history_end_date, input_snapshot,
        status, model_version, recommendation_rule_version, completed_at)
    VALUES (c.user_id, gen_random_uuid(), DATE '2026-11-25', DATE '2026-11-01', DATE '2026-11-24', '{}', 'succeeded', 'm', 'r', now());
    RAISE EXCEPTION 'GAGAL U09: run sukses tanpa penjelasan diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U09 run sukses wajib punya penjelasan';
END $$;

-- U10: riwayat harus berakhir sebelum tanggal target
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO prediction_runs (requested_by, request_key, target_date, history_start_date, history_end_date, input_snapshot)
    VALUES (c.user_id, gen_random_uuid(), DATE '2026-11-25', DATE '2026-11-01', DATE '2026-11-25', '{}');
    RAISE EXCEPTION 'GAGAL U10: riwayat sampai tanggal target diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U10 riwayat harus sebelum target';
END $$;

-- U11: impor sukses tanpa baris ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO sales_imports (uploaded_by, file_name, file_sha256, status, total_rows, inserted_rows, completed_at)
    VALUES (c.user_id, 'kosong.csv', repeat('a', 64), 'succeeded', 0, 0, now());
    RAISE EXCEPTION 'GAGAL U11: impor sukses 0 baris diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U11 impor sukses wajib punya baris';
END $$;

-- U12: produk yang dipakai penjualan tidak dapat dihapus
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    DELETE FROM products WHERE id = c.product_id;
    RAISE EXCEPTION 'GAGAL U12: produk terpakai terhapus';
EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'LULUS U12 produk terpakai tidak dapat dihapus';
END $$;

-- U13: rentang prediksi valid diterima
DO $$
DECLARE r UUID;
BEGIN
    SELECT run_id INTO r FROM uji_run;
    UPDATE prediction_items SET predicted_lower = 15, predicted_upper = 20 WHERE prediction_run_id = r;
    RAISE NOTICE 'LULUS U13 rentang 15-20 untuk prediksi 17.4 diterima';
END $$;

-- U14: rentang yang tidak memuat nilai prediksi ditolak
DO $$
DECLARE r UUID;
BEGIN
    SELECT run_id INTO r FROM uji_run;
    UPDATE prediction_items SET predicted_lower = 18, predicted_upper = 20 WHERE prediction_run_id = r;
    RAISE EXCEPTION 'GAGAL U14: rentang tanpa nilai prediksi diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U14 rentang harus memuat prediksi';
END $$;

-- U15: hanya satu batas rentang ditolak
DO $$
DECLARE r UUID;
BEGIN
    SELECT run_id INTO r FROM uji_run;
    UPDATE prediction_items SET predicted_lower = NULL, predicted_upper = 20 WHERE prediction_run_id = r;
    RAISE EXCEPTION 'GAGAL U15: rentang satu sisi diterima';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'LULUS U15 rentang harus lengkap atau kosong';
END $$;

-- U16: klik ganda, run processing kedua untuk tanggal yang sama ditolak
DO $$
DECLARE c uji_ctx;
BEGIN
    SELECT * INTO c FROM uji_ctx;
    INSERT INTO prediction_runs (requested_by, request_key, target_date, history_start_date, history_end_date, input_snapshot)
    VALUES (c.user_id, gen_random_uuid(), DATE '2026-11-30', DATE '2026-11-01', DATE '2026-11-29', '{}');
    BEGIN
        INSERT INTO prediction_runs (requested_by, request_key, target_date, history_start_date, history_end_date, input_snapshot)
        VALUES (c.user_id, gen_random_uuid(), DATE '2026-11-30', DATE '2026-11-01', DATE '2026-11-29', '{}');
        RAISE EXCEPTION 'GAGAL U16: run processing ganda diterima';
    EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'LULUS U16 klik ganda prediksi ditolak';
    END;
END $$;

ROLLBACK;
