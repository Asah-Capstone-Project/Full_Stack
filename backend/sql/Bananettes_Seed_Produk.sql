-- Bananettes / A26-CS048 - Seed produk v1.2
-- Jalankan setelah Bananettes_Schema.sql. Aman dijalankan berulang: produk yang sudah ada dilewati.
-- Akun pemilik dibuat oleh script seed Node.js dari SEED_OWNER_* agar kata sandi di-hash bcrypt, bukan lewat SQL.
INSERT INTO products (name, unit_label) VALUES
    ('Banana Strudel', 'pcs'),
    ('Banana Nugget', 'pcs'),
    ('Banana Cake', 'pcs')
ON CONFLICT DO NOTHING;
