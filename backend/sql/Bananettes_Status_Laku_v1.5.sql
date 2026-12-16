-- Status laku dari model klasifikasi AE (klasifikasi-laku-v1).
-- Boleh kosong untuk run lama atau bila AE mematikan fiturnya.
BEGIN;

ALTER TABLE prediction_items
  ADD COLUMN peluang_laku numeric(4,3) NULL,
  ADD COLUMN status_laku varchar(10) NULL,
  ADD CONSTRAINT chk_prediction_items_peluang_laku CHECK (peluang_laku BETWEEN 0 AND 1),
  ADD CONSTRAINT chk_prediction_items_status_laku CHECK (status_laku IN ('laku', 'preorder')),
  ADD CONSTRAINT chk_prediction_items_laku_pair CHECK ((peluang_laku IS NULL) = (status_laku IS NULL));

COMMIT;
