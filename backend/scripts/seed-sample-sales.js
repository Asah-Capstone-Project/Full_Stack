import 'dotenv/config';
import pool from '../src/database/pool.js';
import { addDays, today, transaction } from '../src/api/core.js';
const dbName = new URL(process.env.DATABASE_URL).pathname.slice(1);
if (process.env.NODE_ENV === 'production' || !/(?:^|_)(test|demo)(?:_|$)/i.test(dbName)) throw new Error('Data contoh hanya untuk database khusus *_test atau *_demo.');
try {
  const owner = (await pool.query('SELECT id FROM users ORDER BY created_at LIMIT 1')).rows[0];
  if (!owner) throw new Error('Jalankan seed owner dahulu.');
  const products = (await pool.query('SELECT id FROM products WHERE is_active=true ORDER BY name')).rows;
  await transaction(pool, async (c) => {
    for (let d = 0; d < 56; d++) for (let i = 0; i < products.length; i++) {
      const sold = 12 + i * 6 + d % 9;
      await c.query(`INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by,data_origin)
        VALUES($1,$2,$3,$4,$5,$6,'synthetic') ON CONFLICT(product_id,sale_date) DO NOTHING`, [products[i].id, addDays(today(), -d), sold, String(sold * 15000), sold + 3, owner.id]);
    }
  });
  console.log('Data SINTETIS tersimpan dan dikecualikan dari dashboard/prediksi operasional. Gunakan fixture integrasi pada database test untuk uji alur.');
} finally { await pool.end(); }
