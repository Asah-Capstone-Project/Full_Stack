import { readFileSync } from 'node:fs';

export const up = (pgm) => {
  const sql = readFileSync(new URL('../sql/Bananettes_Status_Laku_v1.5.sql', import.meta.url), 'utf8');
  pgm.sql(sql.replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, ''));
};

export const down = (pgm) => {
  pgm.sql(`ALTER TABLE prediction_items
    DROP CONSTRAINT chk_prediction_items_laku_pair,
    DROP CONSTRAINT chk_prediction_items_status_laku,
    DROP CONSTRAINT chk_prediction_items_peluang_laku,
    DROP COLUMN status_laku,
    DROP COLUMN peluang_laku`);
};
