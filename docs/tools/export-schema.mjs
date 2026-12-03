// Ekspor dokumentasi dari migrasi nyata pada database lokal sementara.
// Tidak membaca DATABASE_URL atau database operasional.
import pg from '../../backend/node_modules/pg/lib/index.js';
import { runner } from '../../backend/node_modules/node-pg-migrate/dist/bundle/index.js';
import { randomUUID } from 'node:crypto';
import { userInfo } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const name = `bananettes_docs_${randomUUID().replaceAll('-', '')}_test`;
const adminUrl = new URL('postgresql://localhost:5432/postgres');
adminUrl.username = userInfo().username;
const admin = new pg.Client({connectionString: adminUrl.href, connectionTimeoutMillis:5000});
const url = new URL(adminUrl); url.pathname = `/${name}`;
let created=false, db;
try {
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`); created=true;
  await runner({databaseUrl:url.href,dir:fileURLToPath(new URL('../../backend/migrations',import.meta.url)),direction:'up',migrationsTable:'pgmigrations',log(){}});
  db=new pg.Client({connectionString:url.href}); await db.connect();
  const tables=['users','products','daily_sales','prediction_runs','prediction_items'];
  const output={version:'1.4',generated_date:'2026-12-03',tables:{}};
  for(const table of tables){
    const columns=(await db.query(`SELECT a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS required,pg_get_expr(d.adbin,d.adrelid) AS default_expression,a.attgenerated AS generated FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname=$1 AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`,[table])).rows;
    const constraints=(await db.query(`SELECT conname AS name,contype AS type,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid=('public.'||$1)::regclass ORDER BY conname`,[table])).rows;
    const indexes=(await db.query('SELECT indexname AS name,indexdef AS definition FROM pg_indexes WHERE schemaname=\'public\' AND tablename=$1 ORDER BY indexname',[table])).rows;
    output.tables[table]={columns,constraints,indexes};
  }
  output.evaluation_view=(await db.query("SELECT pg_get_viewdef('v_prediction_evaluation'::regclass,true) AS definition")).rows[0].definition;
  await writeFile(new URL('../desain-v1.4/schema.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
  console.log('Schema lima tabel diekspor dari delapan migrasi.');
} finally {
  if(db) await db.end();
  if(created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
