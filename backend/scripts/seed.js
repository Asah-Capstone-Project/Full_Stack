import 'dotenv/config';
import bcrypt from 'bcrypt';
import { readFile } from 'node:fs/promises';
import pool from '../src/database/pool.js';
import { transaction } from '../src/v12/core.js';
const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_OWNER_PASSWORD;
const fullName = process.env.SEED_OWNER_NAME?.trim();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length < 8 || Buffer.byteLength(password) > 72 || !fullName || fullName.length > 120) throw new Error('Isi SEED_OWNER_NAME, SEED_OWNER_EMAIL dan SEED_OWNER_PASSWORD (8-72 byte).');
try {
  const hash = await bcrypt.hash(password, 10);
  await transaction(pool, async (c) => {
    await c.query(`INSERT INTO users(full_name,email,password_hash) VALUES($1,$2,$3)
      ON CONFLICT (lower(btrim(email))) DO UPDATE SET full_name=EXCLUDED.full_name,password_hash=EXCLUDED.password_hash,token_version=users.token_version+1`, [fullName, email, hash]);
    const sql = await readFile(new URL('../sql/Bananettes_Seed_Produk.sql', import.meta.url), 'utf8');
    await c.query(sql.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
  });
  console.log('Owner dan tiga produk tersedia. Token lama owner tidak berlaku setelah seed ulang.');
} finally { await pool.end(); }
