-- Bananettes / A26-CS048 - Seed produk v1.2
-- Jalankan setelah Bananettes_Schema.sql. Aman dijalankan berulang: produk yang sudah ada dilewati.
-- Akun pemilik dibuat oleh script seed Node.js dari SEED_OWNER_* agar kata sandi di-hash bcrypt, bukan lewat SQL.
-- v1.4.1: ID produk baku, sama dengan contoh Kontrak API dan pemetaan migrasi v1.2, agar seragam antarlingkungan.
INSERT INTO products (id, name, unit_label) VALUES
    ('11111111-1111-4111-8111-111111111111', 'Banana Strudel', 'pcs'),
    ('22222222-2222-4222-8222-222222222222', 'Banana Nugget', 'pcs'),
    ('33333333-3333-4333-8333-333333333333', 'Banana Cake', 'pcs')
ON CONFLICT DO NOTHING;
