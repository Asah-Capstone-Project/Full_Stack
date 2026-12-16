const STATUS_LAKU_CONFIG = {
  laku: {
    value: 'laku',
    label: 'Kemungkinan laku',
    advice: 'Biasanya ada pembeli. Produksi sesuai rekomendasi.',
    boxClassName: 'bg-[#E8F3EC] border-[#1D6B41]/30',
    textClassName: 'text-[#1D6B41]',
    adviceClassName: 'text-[#1D6B41]/90',
    barFillClassName: 'bg-[#1D6B41]',
    badgeClassName: 'bg-[#E8F3EC] text-[#1D6B41] border border-[#1D6B41]/30',
  },
  preorder: {
    value: 'preorder',
    label: 'Sebaiknya pre-order',
    advice:
      'Peluang ada pembeli rendah. Buka pre-order, produksi kalau ada pesanan.',
    boxClassName: 'bg-[#FFF1DB] border-[#8A4A00]/30',
    textClassName: 'text-[#8A4A00]',
    adviceClassName: 'text-[#8A4A00]/90',
    barFillClassName: 'bg-[#8A4A00]',
    badgeClassName: 'bg-[#FFF1DB] text-[#8A4A00] border border-[#8A4A00]/30',
  },
};

/**
 * Memetakan nilai enum `status_laku` ('laku' | 'preorder') sesuai spesifikasi tim AE.
 * Mengembalikan null bila nilai null/undefined/bukan enum valid agar UI tidak dirender.
 */
export function getStatusLakuConfig(statusLaku) {
  if (typeof statusLaku !== 'string') {
    return null;
  }

  const normalized = statusLaku.trim().toLowerCase();
  return STATUS_LAKU_CONFIG[normalized] || null;
}

/**
 * Menghitung persentase `peluang_laku` (0..100) secara aman dari angka (0.22) atau string numerik ("0.220").
 * Mengembalikan null bila tidak valid agar bar/teks peluang tidak dirender.
 */
export function parsePeluangLakuPercent(peluangLaku) {
  if (
    peluangLaku === null ||
    peluangLaku === undefined ||
    peluangLaku === ''
  ) {
    return null;
  }

  const numeric = Number(peluangLaku);
  if (Number.isNaN(numeric) || !Number.isFinite(numeric)) {
    return null;
  }

  return Math.min(100, Math.max(0, Math.round(numeric * 100)));
}
