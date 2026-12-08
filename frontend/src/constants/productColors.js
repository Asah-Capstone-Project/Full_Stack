export const PRODUCT_COLORS = {
  STRUDEL: '#FFC700',
  NUGGET: '#8B4E33',
  CAKE: '#BE0D10',
  FALLBACK: '#6B7280',
};

/**
 * Menentukan warna indikator utama produk berdasarkan nama produk (case-insensitive & trimmed).
 * Tidak bergantung pada indeks array maupun UUID lingkungan.
 */
export function getProductColor(productName) {
  if (typeof productName !== 'string') {
    return PRODUCT_COLORS.FALLBACK;
  }

  const normalized = productName.trim().toLowerCase();
  if (!normalized) {
    return PRODUCT_COLORS.FALLBACK;
  }

  if (normalized.includes('strudel')) {
    return PRODUCT_COLORS.STRUDEL;
  }

  if (normalized.includes('nugget')) {
    return PRODUCT_COLORS.NUGGET;
  }

  if (normalized.includes('cake')) {
    return PRODUCT_COLORS.CAKE;
  }

  return PRODUCT_COLORS.FALLBACK;
}

/**
 * Helper tambahan untuk latar tint lembut dan warna teks yang kontras pada badge/chip produk
 * tanpa mengubah warna titik indikator utama (khususnya agar #FFC700 tetap terbaca jelas).
 */
export function getProductBadgeStyle(productName) {
  const dotColor = getProductColor(productName);

  if (dotColor === PRODUCT_COLORS.STRUDEL) {
    return {
      dotColor,
      backgroundColor: '#FFF6D6',
      borderColor: '#F3D154',
      textColor: '#3D1200',
    };
  }

  if (dotColor === PRODUCT_COLORS.NUGGET) {
    return {
      dotColor,
      backgroundColor: '#F5ECE7',
      borderColor: '#D8BEB0',
      textColor: '#5F321E',
    };
  }

  if (dotColor === PRODUCT_COLORS.CAKE) {
    return {
      dotColor,
      backgroundColor: '#FDECEC',
      borderColor: '#F2B8B9',
      textColor: '#960A0D',
    };
  }

  return {
    dotColor,
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
    textColor: '#374151',
  };
}
