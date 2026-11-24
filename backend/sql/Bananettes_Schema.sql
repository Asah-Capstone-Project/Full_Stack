-- Bananettes / A26-CS048 - Kontrak PDM v1.2, 21 November 2026
-- v1.2: tidak ada perubahan struktur dari v1.1. Seed produk ada di Bananettes_Seed_Produk.sql.
-- v1.1: kolom rentang prediksi opsional (predicted_lower, predicted_upper) di prediction_items;
--       index unik parsial agar hanya ada satu run 'processing' per tanggal target.
-- PostgreSQL 15+; jalankan pada DATABASE KOSONG khusus proyek.
-- Tidak berisi data akun, password, data pelanggan, atau DROP.
BEGIN;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL CHECK (btrim(full_name) <> ''),
    email VARCHAR(254) NOT NULL CHECK (btrim(email) <> ''),
    password_hash VARCHAR(255) NOT NULL CHECK (btrim(password_hash) <> ''),
    token_version INTEGER NOT NULL DEFAULT 0 CHECK (token_version >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX uq_users_email_normalized ON users (lower(btrim(email)));

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL CHECK (btrim(name) <> ''),
    unit_label VARCHAR(20) NOT NULL DEFAULT 'pcs' CHECK (btrim(unit_label) <> ''),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX uq_products_name_normalized ON products (lower(btrim(name)));

-- Tabel pendukung impor; semua baris valid disimpan bersama dalam satu transaksi.
CREATE TABLE sales_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    file_name VARCHAR(255) NOT NULL CHECK (btrim(file_name) <> ''),
    file_sha256 CHAR(64) NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
    data_origin VARCHAR(12) NOT NULL DEFAULT 'actual' CHECK (data_origin IN ('actual', 'synthetic')),
    status VARCHAR(12) NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'succeeded', 'rejected')),
    total_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
    inserted_rows INTEGER NOT NULL DEFAULT 0 CHECK (inserted_rows >= 0 AND inserted_rows <= total_rows),
    errors JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(errors) = 'array'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    CONSTRAINT ck_import_lifecycle CHECK (
       (status = 'processing' AND completed_at IS NULL AND inserted_rows = 0)
       OR (status = 'succeeded' AND completed_at IS NOT NULL AND total_rows > 0 AND inserted_rows = total_rows AND errors = '[]'::jsonb)
       OR (status = 'rejected' AND completed_at IS NOT NULL AND inserted_rows = 0 AND jsonb_array_length(errors) > 0)
    )
);
CREATE INDEX ix_sales_imports_user_time ON sales_imports (uploaded_by, created_at DESC);

CREATE TABLE daily_sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sale_date DATE NOT NULL,
    quantity_sold INTEGER NOT NULL CHECK (quantity_sold >= 0),
    total_amount NUMERIC(14,2) NOT NULL CHECK (total_amount >= 0 AND total_amount <> 'NaN'::numeric),
    quantity_produced INTEGER NOT NULL CHECK (quantity_produced >= 0),
    waste_quantity INTEGER GENERATED ALWAYS AS (quantity_produced - quantity_sold) STORED NOT NULL,
    data_origin VARCHAR(12) NOT NULL DEFAULT 'actual' CHECK (data_origin IN ('actual', 'synthetic')),
    import_id UUID REFERENCES sales_imports(id) ON DELETE RESTRICT,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_daily_sales_product_date UNIQUE (product_id, sale_date),
    CONSTRAINT ck_daily_sales_sold_produced CHECK (quantity_sold <= quantity_produced)
);
CREATE INDEX ix_daily_sales_date_product ON daily_sales (sale_date, product_id);
CREATE INDEX ix_daily_sales_import ON daily_sales (import_id) WHERE import_id IS NOT NULL;
CREATE INDEX ix_daily_sales_creator ON daily_sales (created_by);

CREATE TABLE prediction_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    request_key UUID NOT NULL UNIQUE,
    target_date DATE NOT NULL,
    history_start_date DATE NOT NULL,
    history_end_date DATE NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'succeeded', 'failed')),
    input_snapshot JSONB NOT NULL CHECK (jsonb_typeof(input_snapshot) = 'object'),
    model_version VARCHAR(100),
    recommendation_rule_version VARCHAR(100),
    explanation TEXT,
    explanation_source VARCHAR(12) CHECK (explanation_source IN ('ai', 'fallback')),
    explanation_error_code VARCHAR(60),
    error_code VARCHAR(60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    CONSTRAINT ck_prediction_history CHECK (history_start_date <= history_end_date AND history_end_date < target_date),
    CONSTRAINT ck_prediction_lifecycle CHECK (
       (status = 'processing' AND completed_at IS NULL AND error_code IS NULL AND explanation IS NULL AND explanation_source IS NULL)
       OR (status = 'succeeded' AND completed_at IS NOT NULL AND error_code IS NULL
           AND model_version IS NOT NULL AND btrim(model_version) <> ''
           AND recommendation_rule_version IS NOT NULL AND btrim(recommendation_rule_version) <> ''
           AND explanation IS NOT NULL AND btrim(explanation) <> '' AND explanation_source IS NOT NULL)
       OR (status = 'failed' AND completed_at IS NOT NULL AND error_code IS NOT NULL AND btrim(error_code) <> ''
           AND explanation IS NULL AND explanation_source IS NULL)
    ),
    CONSTRAINT ck_explanation_error CHECK (
       explanation_error_code IS NULL OR (explanation_source IS NOT NULL AND explanation_source = 'fallback')
    )
);
CREATE INDEX ix_prediction_runs_target ON prediction_runs (target_date, created_at DESC) WHERE status = 'succeeded';
CREATE INDEX ix_prediction_runs_user ON prediction_runs (requested_by, created_at DESC);
-- v1.1: hanya satu run 'processing' per tanggal target; klik ganda "Minta Prediksi" ditolak 409.
CREATE UNIQUE INDEX uq_prediction_runs_one_processing ON prediction_runs (target_date) WHERE status = 'processing';

CREATE TABLE prediction_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prediction_run_id UUID NOT NULL REFERENCES prediction_runs(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name_snapshot VARCHAR(120) NOT NULL CHECK (btrim(product_name_snapshot) <> ''),
    predicted_demand NUMERIC(12,3) NOT NULL CHECK (predicted_demand >= 0 AND predicted_demand <> 'NaN'::numeric),
    recommended_quantity INTEGER NOT NULL CHECK (recommended_quantity >= 0),
    predicted_lower NUMERIC(12,3),
    predicted_upper NUMERIC(12,3),
    CONSTRAINT uq_prediction_items_run_product UNIQUE (prediction_run_id, product_id),
    CONSTRAINT ck_prediction_range CHECK (
       (predicted_lower IS NULL AND predicted_upper IS NULL)
       OR (predicted_lower IS NOT NULL AND predicted_upper IS NOT NULL
           AND predicted_lower >= 0 AND predicted_lower <= predicted_demand
           AND predicted_demand <= predicted_upper)
    )
);
CREATE INDEX ix_prediction_items_product ON prediction_items (product_id, prediction_run_id);

CREATE FUNCTION set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sales_updated BEFORE UPDATE ON daily_sales FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Evaluasi memilih tepat satu prediksi terbaru SEBELUM tanggal target per produk.
-- Penjualan yang belum dicatat tetap NULL, tidak dianggap nol.
CREATE VIEW v_prediction_evaluation AS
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
    AND s.sale_date = p.target_date AND s.data_origin = 'actual'
WHERE p.rn = 1;

COMMENT ON TABLE users IS 'Satu usaha Bananettes; akun owner disediakan melalui seed, bukan registrasi publik.';
COMMENT ON TABLE daily_sales IS 'Grain: satu produk per tanggal usaha. Bukan detail pesanan atau pembayaran.';
COMMENT ON COLUMN daily_sales.waste_quantity IS 'Sisa operasional sesuai brief: produksi - terjual; bukan bukti semua sisa dibuang.';
COMMENT ON COLUMN prediction_runs.input_snapshot IS 'Snapshot payload ke AE: history, products, calendar_context, data_origin, contract_version; tanpa token atau rahasia.';
COMMENT ON COLUMN prediction_runs.explanation IS 'Satu penjelasan untuk seluruh hasil per produk dalam satu run; disimpan juga ketika fallback.';
COMMENT ON COLUMN prediction_items.predicted_lower IS 'Batas bawah rentang prediksi dari AE; NULL jika model tidak mengirim rentang (rencana cadangan baseline).';
COMMENT ON VIEW v_prediction_evaluation IS 'Evaluasi operasional terhadap data aktual terbaru. MAPE mengecualikan aktual nol; tampilkan jumlah sampel.';
COMMIT;
