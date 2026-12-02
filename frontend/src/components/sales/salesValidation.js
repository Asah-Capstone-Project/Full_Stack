const INTEGER_PATTERN = /^\d+$/;
const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const MAX_SAFE_INT32 = 2147483647;

export function normalizeDecimalInput(rawValue) {
  return String(rawValue ?? '')
    .trim()
    .replace(/\s+/g, '');
}

export function formatTotalForInput(totalAmount) {
  if (totalAmount === null || totalAmount === undefined || totalAmount === '') {
    return '';
  }
  const str = String(totalAmount).trim();
  if (/^\d+\.00$/.test(str)) {
    return str.slice(0, -3);
  }
  return str;
}

export function validateSaleFormValues(
  values,
  { todayWitaIso, allowEmptyProduced = false },
) {
  const errors = {};

  const saleDate = String(values.sale_date ?? '').trim();
  if (!saleDate) {
    errors.sale_date = 'Tanggal transaksi wajib diisi.';
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) {
    errors.sale_date = 'Format tanggal harus YYYY-MM-DD.';
  } else if (todayWitaIso && saleDate > todayWitaIso) {
    errors.sale_date = 'Tanggal penjualan tidak boleh melewati hari ini (WITA).';
  }

  const productId = String(values.product_id ?? '').trim();
  if (!productId) {
    errors.product_id = 'Pilih produk terlebih dahulu.';
  }

  const producedRaw = String(values.quantity_produced ?? '').trim();
  let quantityProduced = null;
  if (producedRaw === '') {
    if (!allowEmptyProduced) {
      errors.quantity_produced = 'Jumlah produksi wajib diisi.';
    }
  } else if (!INTEGER_PATTERN.test(producedRaw)) {
    errors.quantity_produced = 'Isi dengan bilangan bulat >= 0.';
  } else {
    const parsedProduced = Number(producedRaw);
    if (!Number.isSafeInteger(parsedProduced) || parsedProduced > MAX_SAFE_INT32) {
      errors.quantity_produced = 'Jumlah produksi melebihi batas yang diizinkan.';
    } else {
      quantityProduced = parsedProduced;
    }
  }

  const soldRaw = String(values.quantity_sold ?? '').trim();
  let quantitySold = null;
  if (soldRaw === '') {
    errors.quantity_sold = 'Jumlah terjual wajib diisi.';
  } else if (!INTEGER_PATTERN.test(soldRaw)) {
    errors.quantity_sold = 'Isi dengan bilangan bulat >= 0.';
  } else {
    const parsedSold = Number(soldRaw);
    if (!Number.isSafeInteger(parsedSold) || parsedSold > MAX_SAFE_INT32) {
      errors.quantity_sold = 'Jumlah terjual melebihi batas yang diizinkan.';
    } else {
      quantitySold = parsedSold;
    }
  }

  if (
    quantitySold !== null &&
    quantityProduced !== null &&
    quantitySold > quantityProduced
  ) {
    errors.quantity_sold =
      'Jumlah terjual tidak boleh melebihi jumlah produksi.';
  }

  const totalRaw = normalizeDecimalInput(values.total_amount);
  let totalAmount = null;
  if (totalRaw === '') {
    errors.total_amount = 'Total harga wajib diisi.';
  } else if (!DECIMAL_PATTERN.test(totalRaw)) {
    errors.total_amount =
      'Isi angka tanpa pemisah ribuan, maksimal 2 desimal (contoh: 660000 atau 660000.50).';
  } else {
    const parsedTotal = Number(totalRaw);
    if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
      errors.total_amount = 'Total harga tidak boleh negatif.';
    } else {
      totalAmount = totalRaw;
    }
  }

  return {
    errors,
    isValid: Object.keys(errors).length === 0,
    payload: {
      sale_date: saleDate,
      product_id: productId,
      quantity_produced: quantityProduced,
      quantity_sold: quantitySold,
      total_amount: totalAmount,
    },
  };
}

export function computeWastePreview(quantityProducedRaw, quantitySoldRaw) {
  const prodStr = String(quantityProducedRaw ?? '').trim();
  const soldStr = String(quantitySoldRaw ?? '').trim();

  if (
    prodStr === '' ||
    soldStr === '' ||
    !INTEGER_PATTERN.test(prodStr) ||
    !INTEGER_PATTERN.test(soldStr)
  ) {
    return {
      status: 'empty',
      waste: null,
      ratePercent: null,
      produced: null,
      sold: null,
    };
  }

  const produced = Number(prodStr);
  const sold = Number(soldStr);

  if (sold > produced) {
    return {
      status: 'invalid',
      waste: produced - sold,
      ratePercent: null,
      produced,
      sold,
    };
  }

  const waste = produced - sold;
  const ratePercent = produced > 0 ? (waste / produced) * 100 : 0;

  return {
    status: 'valid',
    waste,
    ratePercent,
    produced,
    sold,
  };
}
