import { ApiError, addDays } from './core.js';

export function buildExplanationPayload(payload, forecast) {
  const byId = new Map(payload.products.map((p) => [p.product_id, p]));
  return {
    contract_version: '1',
    language: 'id',
    max_words: 90,
    target_date: payload.target_date,
    items: forecast.items.map((i) => ({
      product_name: byId.get(i.product_id).name,
      unit_label: byId.get(i.product_id).unit_label,
      predicted_demand: i.predicted_demand,
      recommended_quantity: i.recommended_quantity,
    })),
    context: {
      history_start_date: payload.history_window.start_date,
      history_end_date: payload.history_window.end_date,
      recent_7_days: payload.products.map((p) => {
        const rows = payload.history.filter(
          (h) =>
            h.product_id === p.product_id &&
            h.sale_date >= addDays(payload.history_window.end_date, -6),
        );
        const known = rows.filter((r) => r.quantity_produced !== null && r.waste_quantity !== null);
        return {
          product_name: p.name,
          recorded_days: rows.length,
          production_recorded_days: known.length,
          avg_sold: rows.length
            ? rows.reduce((n, r) => n + r.quantity_sold, 0) / rows.length
            : null,
          avg_waste:
            rows.length && known.length === rows.length
              ? known.reduce((n, r) => n + r.waste_quantity, 0) / known.length
              : null,
        };
      }),
    },
  };
}

export function validateExplanation(result) {
  if (
    typeof result?.explanation !== 'string' ||
    !result.explanation.trim() ||
    result.explanation.length > 1500
  )
    throw new ApiError('EXPLANATION_BAD_RESPONSE', 502);
  return result.explanation.trim();
}

export function validateAssistantAnswer(answer, context) {
  const intents = ['prediction', 'sales', 'system_guide', 'other'];
  const routes = ['/prediksi', '/dashboard', '/data-penjualan', '/riwayat-prediksi', '/panduan'];
  if (
    typeof answer?.answer !== 'string' || !answer.answer.trim() || answer.answer.length > 10000 ||
    !intents.includes(answer.intent) || !Array.isArray(answer.sources) || answer.sources.length > 20 ||
    answer.sources.some((s) => !s || typeof s.title !== 'string' || !s.title.trim() || s.title.length > 300 ||
      typeof s.type !== 'string' || !s.type.trim() || s.type.length > 50)
  ) throw new ApiError('AI_BAD_RESPONSE', 502);
  const nav = answer.navigation;
  if (nav !== null && nav !== undefined &&
    (!routes.includes(nav.route) || typeof nav.label !== 'string' || !nav.label.trim() || nav.label.length > 100))
    throw new ApiError('AI_BAD_RESPONSE', 502);
  // Without an intent hint, AE may classify a question about data absent from
  // a partially populated context. Never relay figures or sources for that data.
  if (context && answer.intent === 'prediction' && !context.latest_prediction)
    return { answer: 'Data prediksi belum tersedia. Buat prediksi melalui halaman Prediksi terlebih dahulu.', intent: 'prediction', sources: [], navigation: { route: '/prediksi', label: 'Buka Prediksi' } };
  if (context && answer.intent === 'sales' && !context.sales_summary)
    return { answer: 'Ringkasan penjualan belum tersedia. Catat penjualan melalui halaman Data Penjualan terlebih dahulu.', intent: 'sales', sources: [], navigation: { route: '/data-penjualan', label: 'Data Penjualan' } };
  return {
    answer: answer.answer.trim(), intent: answer.intent,
    sources: answer.sources.map(({ title, type }) => ({ title, type })),
    navigation: nav ? { route: nav.route, label: nav.label } : null,
  };
}
