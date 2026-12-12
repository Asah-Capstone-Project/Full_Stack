import 'dotenv/config';
import bcrypt from 'bcrypt';
import { readFile } from 'node:fs/promises';
import pool from '../src/database/pool.js';
import { transaction } from '../src/api/core.js';
import { readSeedAccounts, upsertAccount } from '../tools/akun.js';

const { owner, team } = readSeedAccounts(process.env);
const accounts = [owner, team].filter(Boolean);
try {
  const hashes = await Promise.all(accounts.map((account) => bcrypt.hash(account.password, 10)));
  await transaction(pool, async (c) => {
    for (const [i, account] of accounts.entries()) await upsertAccount(c, account, hashes[i]);
    const sql = await readFile(new URL('../sql/Bananettes_Seed_Produk.sql', import.meta.url), 'utf8');
    await c.query(sql.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
  });
  console.log(
    team
      ? `Pemilik, tim penguji (${team.active ? 'aktif' : 'nonaktif'}), dan tiga produk tersedia. Sesi lama kedua akun berakhir.`
      : 'Owner dan tiga produk tersedia. Token lama owner tidak berlaku setelah seed ulang.',
  );
} finally {
  await pool.end();
}
