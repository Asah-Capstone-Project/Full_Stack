import { ApiError, addDays, today } from '../src/api/core.js';
import { AiClient } from '../src/api/ai.js';
import { buildExplanationPayload, validateExplanation, validateAssistantAnswer } from '../src/api/ai-contract.js';
import { validateForecast } from '../src/api/validation.js';
import { readAiTimeouts } from '../src/api/ai-config.js';

export function validateAeEnvironment(env) {
  let url;
  try { url = new URL(env.AE_BASE_URL); } catch { throw new Error('AE_BASE_URL wajib berupa URL HTTPS.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.hostname.endsWith('.invalid') || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Gunakan URL HTTPS AE tanpa kredensial, query, atau fragment.');
  // Backend menambahkan /v1/...; path seperti /docs menyebabkan 404.
  if (url.pathname !== '/') throw new Error('Gunakan root URL AE tanpa path seperti /docs atau /v1.');
  if (!env.AE_API_KEY?.trim() || /[\r\n]/.test(env.AE_API_KEY)) throw new Error('AE_API_KEY wajib diisi melalui .env.ae.');
  const expectedModel = env.AE_EXPECTED_MODEL_VERSION?.trim() || null;
  if (expectedModel && !/^[a-zA-Z0-9._+-]{1,100}$/.test(expectedModel)) throw new Error('AE_EXPECTED_MODEL_VERSION tidak valid.');
  return { baseUrl: url.href.replace(/\/+$/, ''), apiKey: env.AE_API_KEY, ...readAiTimeouts(env), expectedModel };
}

// Synthetic contract fixtures only. These UUIDs are examples, not production product IDs.
export function contractFixture(mixed = false, end = today('Asia/Makassar')) {
  const products = ['Banana Strudel', 'Banana Nugget', 'Banana Cake'].map((name, i) => ({
    product_id: `${String(i + 1).repeat(8)}-${String(i + 1).repeat(4)}-4${String(i + 1).repeat(3)}-8${String(i + 1).repeat(3)}-${String(i + 1).repeat(12)}`, name, unit_label: 'pcs',
  }));
  const history = Array.from({ length: 14 }, (_, index) => {
    const offset = 19 - index - Math.floor(index / 2); // 14 recorded days; missing calendar days stay omitted.
    return products.map((product, p) => {
      const sold = index === 13 ? 0 : 10 + p + index;
      const produced = mixed && index % 2 ? sold : null;
      return { product_id: product.product_id, sale_date: addDays(end, -offset), quantity_sold: sold,
        quantity_produced: produced, waste_quantity: produced === null ? null : produced - sold, total_amount: (sold * 10000).toFixed(2) };
    });
  }).flat();
  return { contract_version: '1', target_date: addDays(end, 1), timezone: 'Asia/Makassar', products,
    history_window: { start_date: addDays(end, -55), end_date: end, missing_dates: 'omitted' }, history };
}

export async function runAeContract(options, { fetcher = fetch, log = console.log } = {}) {
  const ai = new AiClient(options, fetcher);
  let passed = 0;
  for (const mixed of [false, true]) {
    const label = mixed ? 'produksi campuran null dan nol/tercatat' : 'seluruh produksi null';
    const payload = contractFixture(mixed), deadline = Date.now() + options.totalTimeout;
    const requestId = `ae-contract-${mixed ? 'mixed' : 'null'}-${Date.now()}`;
    const forecast = validateForecast(await ai.post('/v1/forecast', payload, { deadline, requestId }), payload);
    if (options.expectedModel && forecast.model_version !== options.expectedModel)
      throw new ApiError('AI_UNEXPECTED_MODEL', 502);
    log(`PASS forecast: ${label}; model=${JSON.stringify(forecast.model_version)}, rule=${JSON.stringify(forecast.recommendation_rule_version)}`); passed++;
    // Strict contract check: unlike the application, this probe must not pass on fallback.
    validateExplanation(await ai.post('/v1/explanations', buildExplanationPayload(payload, forecast), { deadline, requestId, explanation: true }));
    log(`PASS explanation: ${label}`); passed++;
  }
  for (const fixture of assistantFixtures()) {
    validateAssistantAnswer(await ai.post('/v1/assistant/chat', fixture.body, {
      requestId: `ae-contract-chat-${passed}`, chat: true,
    }));
    log(`PASS assistant: ${fixture.label}`); passed++;
  }
  return passed;
}

export function assistantFixtures() {
  const target = addDays(today('Asia/Makassar'), 1);
  return [
    { label: 'prediksi dengan konteks sintetis', body: { contract_version: '1', intent: 'prediction', message: 'Berapa Banana Strudel yang perlu dibuat besok?', context: {
      latest_prediction: { target_date: target, items: [{ product_name: 'Banana Strudel', unit_label: 'pcs', recommended_quantity: 5, predicted_demand: 4.8 }] },
    } } },
    { label: 'penjualan dengan konteks sintetis', body: { contract_version: '1', intent: 'sales', message: 'Berapa penjualan pada periode data yang tersedia?', context: {
      sales_summary: { period: { from: '2026-10-01', to: '2026-10-31' }, total_sold: 12, total_revenue: '840000.00', total_produced: null, total_waste: null },
    } } },
    ...['prediction', 'sales'].map((intent) => ({ label: `${intent} tanpa data`, body: {
      contract_version: '1', intent, message: intent === 'prediction' ? 'Berapa prediksi produksi besok?' : 'Berapa total penjualan?', context: {},
    } })),
    { label: 'panduan aplikasi', body: { contract_version: '1', intent: 'system_guide', message: 'Bagaimana cara unggah data penjualan?', context: {} } },
  ];
}
