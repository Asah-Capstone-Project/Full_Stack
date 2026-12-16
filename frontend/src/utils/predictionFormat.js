import { formatInteger, toSafeNumber } from './formatters';

const STATUS_LAKU_MAP = {
  laku: {
    value: 'laku',
    label: 'Laku',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  preorder: {
    value: 'preorder',
    label: 'Pre-Order',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
};

/**
 * Memetakan nilai enum `status_laku` dari BE v1.5.0 ('laku' | 'preorder') menjadi konfigurasi badge UI.
 * Mengembalikan null bila nilai kosong/null/tidak dikenali agar elemen tidak dirender.
 */
export function getStatusLakuBadge(statusLaku) {
  if (typeof statusLaku !== 'string') {
    return null;
  }

  const normalized = statusLaku.trim().toLowerCase();
  return STATUS_LAKU_MAP[normalized] || null;
}

/**
 * Memformat `peluang_laku` (kontrak v1.5.0: string desimal skala 0.000–1.000, atau skala 0–100)
 * menjadi persentase bulat format Indonesia (mis. "0.884" -> "88%").
 * Mengembalikan null bila null/undefined/NaN/negatif agar elemen tidak dirender.
 */
export function formatPeluangLaku(peluangLaku) {
  const num = toSafeNumber(peluangLaku);
  if (num === null || num < 0) {
    return null;
  }

  const percentValue = num <= 1 ? num * 100 : Math.min(100, num);
  return `${formatInteger(Math.round(percentValue))}%`;
}
