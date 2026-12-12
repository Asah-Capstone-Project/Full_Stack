# PDM Backend Bananettes v1.4

3 Desember 2026, diperbarui 12 Desember 2026 untuk v1.4.1. Struktur diambil dari delapan migrasi pada database PostgreSQL lokal sementara. Lima tabel berikut adalah tabel bisnis aktif; v1.4.1 tidak mengubah tabel.

![PDM](diagram/PDM_Bananettes.png)

Sumber diagram yang dapat diedit: [ERD](diagram/ERD_Bananettes.drawio) dan [PDM](diagram/PDM_Bananettes.drawio). Sejak v1.4.1, `users` berisi akun pemilik dan akun tim penguji tanpa peran, dan tiga produk memakai ID baku.

PK = primary key; FK = foreign key. Semua FK aktif memakai ON DELETE RESTRICT. import_id merupakan ID kelompok, bukan FK ke tabel log.

## users

| Kolom | Tipe PostgreSQL | Nullable | Default / generated |
|---|---|---|---|
| id | uuid | Tidak | gen_random_uuid() |
| full_name | character varying(120) | Tidak | - |
| email | character varying(254) | Tidak | - |
| password_hash | character varying(255) | Tidak | - |
| token_version | integer | Tidak | 0 |
| is_active | boolean | Tidak | true |
| created_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |
| updated_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |

Constraint:

- `users_email_check`: `CHECK ((btrim((email)::text) <> ''::text))`
- `users_full_name_check`: `CHECK ((btrim((full_name)::text) <> ''::text))`
- `users_password_hash_check`: `CHECK ((btrim((password_hash)::text) <> ''::text))`
- `users_pkey`: `PRIMARY KEY (id)`
- `users_token_version_check`: `CHECK ((token_version >= 0))`

Indeks:

- `CREATE UNIQUE INDEX uq_users_email_normalized ON public.users USING btree (lower(btrim((email)::text)))`
- `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`

## products

| Kolom | Tipe PostgreSQL | Nullable | Default / generated |
|---|---|---|---|
| id | uuid | Tidak | gen_random_uuid() |
| name | character varying(120) | Tidak | - |
| unit_label | character varying(20) | Tidak | 'pcs'::character varying |
| is_active | boolean | Tidak | true |
| created_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |
| updated_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |

Constraint:

- `products_name_check`: `CHECK ((btrim((name)::text) <> ''::text))`
- `products_pkey`: `PRIMARY KEY (id)`
- `products_unit_label_check`: `CHECK ((btrim((unit_label)::text) <> ''::text))`

Indeks:

- `CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)`
- `CREATE UNIQUE INDEX uq_products_name_normalized ON public.products USING btree (lower(btrim((name)::text)))`

## daily_sales

| Kolom | Tipe PostgreSQL | Nullable | Default / generated |
|---|---|---|---|
| id | uuid | Tidak | gen_random_uuid() |
| product_id | uuid | Tidak | - |
| sale_date | date | Tidak | - |
| quantity_sold | integer | Tidak | - |
| total_amount | numeric(14,2) | Tidak | - |
| quantity_produced | integer | Ya | - |
| waste_quantity | integer | Ya | GENERATED: (quantity_produced - quantity_sold) |
| data_origin | character varying(12) | Tidak | 'actual'::character varying |
| import_id | uuid | Ya | - |
| created_by | uuid | Tidak | - |
| created_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |
| updated_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |
| is_inferred_zero | boolean | Tidak | false |

Constraint:

- `ck_daily_sales_inferred_zero`: `CHECK (((NOT is_inferred_zero) OR ((quantity_sold = 0) AND (total_amount = (0)::numeric) AND (quantity_produced IS NULL))))`
- `ck_daily_sales_sold_produced`: `CHECK ((quantity_sold <= quantity_produced))`
- `daily_sales_created_by_fkey`: `FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT`
- `daily_sales_data_origin_check`: `CHECK (((data_origin)::text = ANY ((ARRAY['actual'::character varying, 'synthetic'::character varying])::text[])))`
- `daily_sales_pkey`: `PRIMARY KEY (id)`
- `daily_sales_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT`
- `daily_sales_quantity_produced_check`: `CHECK ((quantity_produced >= 0))`
- `daily_sales_quantity_sold_check`: `CHECK ((quantity_sold >= 0))`
- `daily_sales_total_amount_check`: `CHECK (((total_amount >= (0)::numeric) AND (total_amount <> 'NaN'::numeric)))`
- `uq_daily_sales_product_date`: `UNIQUE (product_id, sale_date)`

Indeks:

- `CREATE UNIQUE INDEX daily_sales_pkey ON public.daily_sales USING btree (id)`
- `CREATE INDEX ix_daily_sales_creator ON public.daily_sales USING btree (created_by)`
- `CREATE INDEX ix_daily_sales_date_product ON public.daily_sales USING btree (sale_date, product_id)`
- `CREATE INDEX ix_daily_sales_import ON public.daily_sales USING btree (import_id) WHERE (import_id IS NOT NULL)`
- `CREATE UNIQUE INDEX uq_daily_sales_product_date ON public.daily_sales USING btree (product_id, sale_date)`

## prediction_runs

| Kolom | Tipe PostgreSQL | Nullable | Default / generated |
|---|---|---|---|
| id | uuid | Tidak | gen_random_uuid() |
| requested_by | uuid | Tidak | - |
| request_key | uuid | Tidak | - |
| target_date | date | Tidak | - |
| history_start_date | date | Tidak | - |
| history_end_date | date | Tidak | - |
| status | character varying(12) | Tidak | 'processing'::character varying |
| input_snapshot | jsonb | Tidak | - |
| model_version | character varying(100) | Ya | - |
| recommendation_rule_version | character varying(100) | Ya | - |
| explanation | text | Ya | - |
| explanation_source | character varying(12) | Ya | - |
| explanation_error_code | character varying(60) | Ya | - |
| error_code | character varying(60) | Ya | - |
| created_at | timestamp with time zone | Tidak | CURRENT_TIMESTAMP |
| completed_at | timestamp with time zone | Ya | - |

Constraint:

- `ck_explanation_error`: `CHECK (((explanation_error_code IS NULL) OR ((explanation_source IS NOT NULL) AND ((explanation_source)::text = 'fallback'::text))))`
- `ck_prediction_history`: `CHECK (((history_start_date <= history_end_date) AND (history_end_date < target_date)))`
- `ck_prediction_lifecycle`: `CHECK (((((status)::text = 'processing'::text) AND (completed_at IS NULL) AND (error_code IS NULL) AND (explanation IS NULL) AND (explanation_source IS NULL)) OR (((status)::text = 'succeeded'::text) AND (completed_at IS NOT NULL) AND (error_code IS NULL) AND (model_version IS NOT NULL) AND (btrim((model_version)::text) <> ''::text) AND (recommendation_rule_version IS NOT NULL) AND (btrim((recommendation_rule_version)::text) <> ''::text) AND (explanation IS NOT NULL) AND (btrim(explanation) <> ''::text) AND (explanation_source IS NOT NULL)) OR (((status)::text = 'failed'::text) AND (completed_at IS NOT NULL) AND (error_code IS NOT NULL) AND (btrim((error_code)::text) <> ''::text) AND (explanation IS NULL) AND (explanation_source IS NULL))))`
- `prediction_runs_explanation_source_check`: `CHECK (((explanation_source)::text = ANY ((ARRAY['ai'::character varying, 'fallback'::character varying])::text[])))`
- `prediction_runs_input_snapshot_check`: `CHECK ((jsonb_typeof(input_snapshot) = 'object'::text))`
- `prediction_runs_pkey`: `PRIMARY KEY (id)`
- `prediction_runs_request_key_key`: `UNIQUE (request_key)`
- `prediction_runs_requested_by_fkey`: `FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT`
- `prediction_runs_status_check`: `CHECK (((status)::text = ANY ((ARRAY['processing'::character varying, 'succeeded'::character varying, 'failed'::character varying])::text[])))`

Indeks:

- `CREATE INDEX ix_prediction_runs_target ON public.prediction_runs USING btree (target_date, created_at DESC) WHERE ((status)::text = 'succeeded'::text)`
- `CREATE INDEX ix_prediction_runs_user ON public.prediction_runs USING btree (requested_by, created_at DESC)`
- `CREATE UNIQUE INDEX prediction_runs_pkey ON public.prediction_runs USING btree (id)`
- `CREATE UNIQUE INDEX prediction_runs_request_key_key ON public.prediction_runs USING btree (request_key)`
- `CREATE UNIQUE INDEX uq_prediction_runs_one_processing ON public.prediction_runs USING btree (target_date) WHERE ((status)::text = 'processing'::text)`

## prediction_items

| Kolom | Tipe PostgreSQL | Nullable | Default / generated |
|---|---|---|---|
| id | uuid | Tidak | gen_random_uuid() |
| prediction_run_id | uuid | Tidak | - |
| product_id | uuid | Tidak | - |
| product_name_snapshot | character varying(120) | Tidak | - |
| predicted_demand | numeric(12,3) | Tidak | - |
| recommended_quantity | integer | Tidak | - |
| predicted_lower | numeric(12,3) | Ya | - |
| predicted_upper | numeric(12,3) | Ya | - |

Constraint:

- `ck_prediction_range`: `CHECK ((((predicted_lower IS NULL) AND (predicted_upper IS NULL)) OR ((predicted_lower IS NOT NULL) AND (predicted_upper IS NOT NULL) AND (predicted_lower >= (0)::numeric) AND (predicted_lower <= predicted_demand) AND (predicted_demand <= predicted_upper))))`
- `prediction_items_pkey`: `PRIMARY KEY (id)`
- `prediction_items_predicted_demand_check`: `CHECK (((predicted_demand >= (0)::numeric) AND (predicted_demand <> 'NaN'::numeric)))`
- `prediction_items_prediction_run_id_fkey`: `FOREIGN KEY (prediction_run_id) REFERENCES prediction_runs(id) ON DELETE RESTRICT`
- `prediction_items_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT`
- `prediction_items_product_name_snapshot_check`: `CHECK ((btrim((product_name_snapshot)::text) <> ''::text))`
- `prediction_items_recommended_quantity_check`: `CHECK ((recommended_quantity >= 0))`
- `uq_prediction_items_run_product`: `UNIQUE (prediction_run_id, product_id)`

Indeks:

- `CREATE INDEX ix_prediction_items_product ON public.prediction_items USING btree (product_id, prediction_run_id)`
- `CREATE UNIQUE INDEX prediction_items_pkey ON public.prediction_items USING btree (id)`
- `CREATE UNIQUE INDEX uq_prediction_items_run_product ON public.prediction_items USING btree (prediction_run_id, product_id)`

## View evaluasi dan arsip

`v_prediction_evaluation` memilih satu run sukses terbaru per target/produk yang selesai sebelum tanggal target WITA. Join penjualan hanya data actual teramati (`NOT is_inferred_zero`). Penjualan belum tercatat tetap NULL; aktual nol masuk MAE tetapi tidak MAPE.

`backend_archive.sales_imports` menyimpan log lama. `legacy_v01` mempertahankan data versi awal. Keduanya tidak menjadi tabel bisnis aktif. pgmigrations hanya pencatat migrasi. Tidak ada tabel chat, waste atau dashboard baru.

## Aturan bisnis utama

- Satu produk per tanggal penjualan. Angka negatif ditolak. Terjual tidak melebihi produksi jika produksi diketahui.
- Produksi boleh NULL; generated waste ikut NULL. Tidak diisi dengan produksi rekaan.
- Flag is_inferred_zero hanya boleh true ketika sold=0, amount=0 dan produksi NULL.
- request_key unik dan hanya satu processing per target; satu item per run/produk.
- Trigger updated_at berlaku pada users, products, daily_sales.
- Identitas/nama produk dan snapshot input menjaga riwayat prediksi.

Sumber: backend/sql/Bananettes_Schema.sql + migrasi produksi opsional v1.3 + migrasi penyederhanaan v1.4. SQL baseline lama tidak diganti; gunakan npm run migrate up.
