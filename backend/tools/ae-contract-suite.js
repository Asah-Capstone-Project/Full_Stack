import { addDays, today } from '../src/api/core.js';
import { AiClient } from '../src/api/ai.js';
import { buildExplanationPayload, validateExplanation } from '../src/api/ai-contract.js';
import { validateForecast } from '../src/api/validation.js';

export function validateAeEnvironment(env) {
  let url;
  try { url = new URL(env.AE_BASE_URL); } catch { throw new Error('AE_BASE_URL wajib berupa URL HTTPS.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.hostname.endsWith('.invalid')) throw new Error('Gunakan URL HTTPS AE tanpa kredensial, query, atau fragment.');
  if (!env.AE_API_KEY?.trim() || /[\r\n]/.test(env.AE_API_KEY)) throw new Error('AE_API_KEY wajib diisi melalui .env.ae.');
  return { baseUrl: url.href.replace(/\/+$/, ''), apiKey: env.AE_API_KEY, forecastTimeout: 30000, explanationTimeout: 20000, totalTimeout: 90000, forecastRetries: 1 };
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
    log(`PASS forecast: ${label}`); passed++;
    // Strict contract check: unlike the application, this probe must not pass on fallback.
    validateExplanation(await ai.post('/v1/explanations', buildExplanationPayload(payload, forecast), { deadline, requestId, explanation: true }));
    log(`PASS explanation: ${label}`); passed++;
  }
  return passed;
}
