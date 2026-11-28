import { readFileSync } from 'node:fs';

export const up = (pgm) => {
  // Keep the v1.2 schema file immutable: its migration also reads that file.
  const sql = readFileSync(new URL('../sql/Bananettes_Produksi_Opsional_v1.3.sql', import.meta.url), 'utf8');
  pgm.sql(sql.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
};

export const down = () => {
  throw new Error('Rollback v1.3 ditolak: produksi yang tidak diketahui tidak boleh dipaksa menjadi angka. Gunakan backup terverifikasi bila perlu pemulihan.');
};
