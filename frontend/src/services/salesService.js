import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import axiosClient from './axiosClient';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;
const ALLOWED_SALE_FIELDS = [
  'product_id',
  'sale_date',
  'quantity_sold',
  'total_amount',
  'quantity_produced',
];

function daysBetweenInclusive(dateFrom, dateTo) {
  const [y1, m1, d1] = dateFrom.split('-').map(Number);
  const [y2, m2, d2] = dateTo.split('-').map(Number);
  const start = Date.UTC(y1, m1 - 1, d1);
  const end = Date.UTC(y2, m2 - 1, d2);
  return Math.round((end - start) / 86400000) + 1;
}

function buildSalesQueryParams({
  product_id,
  date_from,
  date_to,
  page = 1,
  limit = 20,
} = {}) {
  const cleaned = {
    page,
    limit,
  };

  if (typeof product_id === 'string' && product_id.trim() !== '') {
    cleaned.product_id = product_id.trim();
  }

  if (typeof date_from === 'string' && date_from.trim() !== '') {
    cleaned.date_from = date_from.trim();
  }

  if (typeof date_to === 'string' && date_to.trim() !== '') {
    cleaned.date_to = date_to.trim();
  }

  if (
    cleaned.date_from &&
    cleaned.date_to &&
    ISO_DATE_PATTERN.test(cleaned.date_from) &&
    ISO_DATE_PATTERN.test(cleaned.date_to)
  ) {
    const totalDays = daysBetweenInclusive(cleaned.date_from, cleaned.date_to);
    if (totalDays < 1 || totalDays > MAX_RANGE_DAYS) {
      const message =
        totalDays < 1
          ? 'Tanggal awal tidak boleh melebihi tanggal akhir.'
          : 'Rentang tanggal maksimal 366 hari.';
      throw {
        status: 400,
        code: ERROR_CODES.VALIDATION_FAILED,
        message,
        details: [{ field: 'date_to', code: 'OUT_OF_RANGE', message }],
        meta: {},
        retryAfter: null,
        requestId: null,
        predictionRunId: null,
        importId: null,
        raw: null,
      };
    }
  }

  return cleaned;
}

export async function getSales(params = {}) {
  const cleanedParams = buildSalesQueryParams(params);
  const response = await axiosClient.get('/sales', {
    params: cleanedParams,
  });

  return {
    items: Array.isArray(response.data?.data) ? response.data.data : [],
    meta: response.data?.meta || {
      page: cleanedParams.page,
      limit: cleanedParams.limit,
      total: 0,
    },
  };
}

export async function createSale(payload) {
  const body = {
    product_id: payload.product_id,
    sale_date: payload.sale_date,
    quantity_sold: payload.quantity_sold,
    total_amount: payload.total_amount,
    quantity_produced: payload.quantity_produced,
  };

  const response = await axiosClient.post('/sales', body);
  return response.data.data;
}

export async function updateSale(id, payload) {
  const body = {};

  for (const field of ALLOWED_SALE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      body[field] = payload[field];
    }
  }

  const response = await axiosClient.patch(`/sales/${id}`, body);
  return response.data.data;
}

export async function deleteSale(id) {
  await axiosClient.delete(`/sales/${id}`);
}

export async function downloadSalesTemplate(format = 'csv') {
  const safeFormat = format === 'xlsx' ? 'xlsx' : 'csv';

  try {
    const response = await axiosClient.get('/sales/template', {
      params: { format: safeFormat },
      responseType: 'blob',
    });

    const blob =
      response.data instanceof Blob
        ? response.data
        : new Blob([response.data]);
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `template_penjualan_bananettes.${safeFormat}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  } catch (err) {
    // Jika server mengirim error JSON dalam bentuk Blob, parse pesan error aslinya
    const rawBlob = err?.raw?.response?.data;
    if (rawBlob instanceof Blob && rawBlob.type?.includes('application/json')) {
      try {
        const text = await rawBlob.text();
        const parsed = JSON.parse(text);
        const code = parsed?.error?.code || err?.code || ERROR_CODES.INTERNAL_ERROR;
        throw {
          ...err,
          code,
          message:
            parsed?.error?.message ||
            ERROR_MESSAGES[code] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
          details: Array.isArray(parsed?.error?.details)
            ? parsed.error.details
            : [],
          requestId: parsed?.meta?.request_id || err?.requestId || null,
        };
      } catch (parseErr) {
        if (parseErr?.code) {
          throw parseErr;
        }
      }
    }
    throw err;
  }
}

export async function importSalesFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await axiosClient.post('/sales/imports', formData);

  return response.data.data;
}
