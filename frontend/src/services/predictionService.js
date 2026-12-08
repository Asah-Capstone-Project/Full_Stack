import axiosClient, {
  createIdempotencyKey,
  PREDICTION_TIMEOUT_MS,
} from './axiosClient';

// Batas total backend 90 detik (forecast 30s + 1 retry + explanation 20s); margin aman 105 detik (>= 100 detik)
export const PREDICTION_REQUEST_TIMEOUT_MS = Math.max(
  PREDICTION_TIMEOUT_MS,
  105000,
);

function buildPredictionsListParams({
  status,
  date_from,
  date_to,
  page = 1,
  limit = 20,
} = {}) {
  const cleaned = {
    page,
    limit,
  };

  if (typeof status === 'string' && status.trim() !== '') {
    cleaned.status = status.trim();
  }

  if (typeof date_from === 'string' && date_from.trim() !== '') {
    cleaned.date_from = date_from.trim();
  }

  if (typeof date_to === 'string' && date_to.trim() !== '') {
    cleaned.date_to = date_to.trim();
  }

  return cleaned;
}

/**
 * GET /api/v1/predictions/readiness
 * Memeriksa kecukupan riwayat per produk aktif secara read-only tanpa memanggil AE.
 */
export async function getPredictionReadiness() {
  const response = await axiosClient.get('/predictions/readiness');
  return response.data.data;
}

/**
 * POST /api/v1/predictions
 * Tanpa body. Target tanggal (besok WITA) & produk aktif ditentukan oleh backend.
 * Header Idempotency-Key (UUID) opsional untuk mencegah duplikasi klik / replay aman.
 */
export async function createPrediction({ idempotencyKey } = {}) {
  const key = idempotencyKey || createIdempotencyKey();

  const response = await axiosClient.post('/predictions', undefined, {
    timeout: PREDICTION_REQUEST_TIMEOUT_MS,
    headers: {
      'Idempotency-Key': key,
    },
  });

  return {
    data: response.data.data,
    status: response.status,
    requestId: response.data?.meta?.request_id || null,
    idempotencyKey: key,
  };
}

/**
 * GET /api/v1/predictions
 * Mengambil riwayat prediksi dari database tanpa memanggil AE.
 */
export async function getPredictions(params = {}) {
  const cleanedParams = buildPredictionsListParams(params);
  const response = await axiosClient.get('/predictions', {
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

/**
 * Helper khusus untuk memuat prediksi sukses terbaru dari database saat halaman dibuka.
 */
export async function getLatestSucceededPrediction() {
  const { items } = await getPredictions({
    status: 'succeeded',
    page: 1,
    limit: 1,
  });

  return items[0] || null;
}

/**
 * GET /api/v1/predictions/{id}
 * Mengambil detail satu prediction run (termasuk untuk polling status processing).
 */
export async function getPredictionById(id) {
  const response = await axiosClient.get(`/predictions/${id}`);
  return response.data.data;
}
