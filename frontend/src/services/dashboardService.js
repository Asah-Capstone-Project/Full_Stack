import { ERROR_CODES } from '../constants/errorCodes';
import axiosClient from './axiosClient';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;

function daysBetweenInclusive(dateFrom, dateTo) {
  const [y1, m1, d1] = dateFrom.split('-').map(Number);
  const [y2, m2, d2] = dateTo.split('-').map(Number);
  const start = Date.UTC(y1, m1 - 1, d1);
  const end = Date.UTC(y2, m2 - 1, d2);
  return Math.round((end - start) / 86400000) + 1;
}

function buildDashboardParams({ product_id, date_from, date_to } = {}) {
  const cleaned = {};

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
      const validationError = {
        status: 400,
        code: ERROR_CODES.VALIDATION_FAILED,
        message:
          totalDays < 1
            ? 'Tanggal awal tidak boleh melebihi tanggal akhir.'
            : 'Rentang tanggal maksimal 366 hari.',
        details: [
          {
            field: 'date_to',
            code: 'OUT_OF_RANGE',
            message:
              totalDays < 1
                ? 'Tanggal awal tidak boleh melebihi tanggal akhir.'
                : 'Rentang tanggal maksimal 366 hari.',
          },
        ],
        meta: {},
        retryAfter: null,
        requestId: null,
        predictionRunId: null,
        importId: null,
        raw: null,
      };
      throw validationError;
    }
  }

  return cleaned;
}

export async function getDashboardSummary(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/summary', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getSalesTrend(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/sales-trend', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getWasteChart(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/waste', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getTopProducts(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/top-products', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getPredictionEvaluation(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/prediction-evaluation', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getDashboardInsights(params = {}) {
  const cleanedParams = buildDashboardParams(params);
  const response = await axiosClient.get('/dashboard/insights', {
    params: cleanedParams,
  });
  return response.data.data;
}

export async function getLastUpdate() {
  const response = await axiosClient.get('/dashboard/last-update');
  return response.data.data;
}
