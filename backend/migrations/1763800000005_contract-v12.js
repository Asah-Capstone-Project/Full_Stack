import { readFileSync } from 'node:fs';

// v0.1 tables stay intact in legacy_v01. Never fabricate old prediction input snapshots.
export const up = (pgm) => {
  const literal = (s) => `'${s.replaceAll("'", "''")}'`;
  pgm.sql(`SELECT set_config('bananettes.owner_email',${literal(process.env.SEED_OWNER_EMAIL || '')},true);
    SELECT set_config('bananettes.legacy_origin',${literal(process.env.LEGACY_DATA_ORIGIN || '')},true);
    DO $$ BEGIN
      IF (SELECT count(*) FROM users)>1 THEN RAISE EXCEPTION 'Petakan akun lama dahulu: migrasi otomatis hanya untuk satu owner.'; END IF;
      IF EXISTS(SELECT 1 FROM users) AND current_setting('bananettes.owner_email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN RAISE EXCEPTION 'Isi SEED_OWNER_EMAIL untuk akun lama sebelum migrate.'; END IF;
      IF EXISTS(SELECT 1 FROM sales) AND current_setting('bananettes.legacy_origin') NOT IN ('actual','synthetic') THEN RAISE EXCEPTION 'Tentukan LEGACY_DATA_ORIGIN=actual atau synthetic sebelum migrate.'; END IF;
      IF EXISTS(SELECT 1 FROM sales) AND NOT EXISTS(SELECT 1 FROM users) THEN RAISE EXCEPTION 'Penjualan lama tidak memiliki owner.'; END IF;
    END $$;
    CREATE SCHEMA legacy_v01;
    ALTER TABLE prediction_items SET SCHEMA legacy_v01;
    ALTER TABLE predictions SET SCHEMA legacy_v01;
    ALTER TABLE sales SET SCHEMA legacy_v01;
    ALTER TABLE products SET SCHEMA legacy_v01;
    ALTER TABLE users SET SCHEMA legacy_v01;
    ALTER TABLE insights SET SCHEMA legacy_v01;
  `);
  pgm.sql(readFileSync(new URL('../sql/Bananettes_Schema.sql', import.meta.url), 'utf8').replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
  pgm.sql(`
    CREATE TABLE legacy_v01.identity_map(entity text NOT NULL,old_id text NOT NULL,new_id uuid NOT NULL DEFAULT gen_random_uuid(),PRIMARY KEY(entity,old_id));
    INSERT INTO legacy_v01.identity_map(entity,old_id) SELECT 'users',id FROM legacy_v01.users;
    INSERT INTO legacy_v01.identity_map(entity,old_id,new_id)
      SELECT 'products',id,CASE lower(btrim(name)) WHEN 'banana strudel' THEN '11111111-1111-4111-8111-111111111111'::uuid
      WHEN 'banana nugget' THEN '22222222-2222-4222-8222-222222222222'::uuid WHEN 'banana cake' THEN '33333333-3333-4333-8333-333333333333'::uuid ELSE gen_random_uuid() END FROM legacy_v01.products;
    INSERT INTO users(id,full_name,email,password_hash,created_at,updated_at)
      SELECT m.new_id,u.fullname,current_setting('bananettes.owner_email'),u.password,u.created_at,u.created_at
      FROM legacy_v01.users u JOIN legacy_v01.identity_map m ON m.entity='users' AND m.old_id=u.id;
    INSERT INTO products(id,name,created_at,updated_at)
      SELECT m.new_id,p.name,p.created_at,p.created_at FROM legacy_v01.products p JOIN legacy_v01.identity_map m ON m.entity='products' AND m.old_id=p.id;
    INSERT INTO legacy_v01.identity_map(entity,old_id) SELECT 'sales',id FROM legacy_v01.sales;
    INSERT INTO daily_sales(id,product_id,sale_date,quantity_sold,total_amount,quantity_produced,data_origin,created_by,created_at,updated_at)
      SELECT sids.new_id,pids.new_id,s.sale_date,s.quantity_sold,s.total_price,s.quantity_produced,current_setting('bananettes.legacy_origin'),
      (SELECT id FROM users LIMIT 1),s.created_at,s.updated_at FROM legacy_v01.sales s
      JOIN legacy_v01.identity_map sids ON sids.entity='sales' AND sids.old_id=s.id
      JOIN legacy_v01.identity_map pids ON pids.entity='products' AND pids.old_id=s.product_id;
  `);
};
export const down = () => { throw new Error('Rollback otomatis dinonaktifkan agar data v1.2 tidak hilang. Gunakan backup terverifikasi.'); };
