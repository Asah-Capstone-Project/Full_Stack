import { readFileSync } from 'node:fs';

export const up = (pgm) => {
  const sql = readFileSync(
    new URL('../sql/Bananettes_Sederhana_v1.4.sql', import.meta.url),
    'utf8',
  );
  pgm.sql(sql.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
};

export const down = () => {
  throw new Error(
    'Gunakan backup untuk kembali ke v1.3; unggahan baru tidak mempunyai log lifecycle lama.',
  );
};
