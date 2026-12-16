import http from 'node:http';
import { pathToFileURL } from 'node:url';
// Simulation only: this is not the AE model and must not be deployed as production AE.
export function mockForecast(payload) {
  return { contract_version: '1', target_date: payload.target_date, model_version: 'mock-average-7-v1', recommendation_rule_version: 'mock-buffer-10pct-v1', items: payload.products.map((p) => {
    const rows = payload.history.filter((r) => r.product_id === p.product_id).slice(-7);
    const demand = Number((rows.reduce((n, r) => n + r.quantity_sold, 0) / Math.max(1, rows.length)).toFixed(3));
    const peluang = Number((rows.filter((r) => r.quantity_sold > 0).length / Math.max(1, rows.length)).toFixed(3));
    return { product_id: p.product_id, predicted_demand: demand, recommended_quantity: Math.ceil(demand * 1.1), predicted_lower: null, predicted_upper: null, peluang_laku: peluang, status_laku: peluang >= 0.6 ? 'laku' : 'preorder' };
  }) };
}
export function mockExplanation(payload) {
  return { explanation: `[SIMULASI] Rekomendasi ${payload.target_date}: ${payload.items.map((i) => `${i.product_name} ${i.recommended_quantity} ${i.unit_label}`).join(', ')}. Gunakan untuk pengujian integrasi saja.`, generator: 'mock' };
}
export function mockAssistant(payload) {
  const intent = payload.intent || 'system_guide';
  return {
    answer: '[SIMULASI] Jawaban kontrak assistant; gunakan untuk pengujian saja.',
    intent, sources: [],
    navigation: { route: '/data-penjualan', label: 'Data Penjualan' },
  };
}
export function createMockAi({ apiKey } = {}) {
  const state = { failPredict: false, failExplain: false, badForecast: false, forecastDelayMs: 0, requests: [], calls: { predict: 0, explain: 0, chat: 0 } };
  const server = http.createServer(async (req, res) => {
    const send = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.url === '/health' && req.method === 'GET') return send(200, { status: 'ok', mode: 'mock' });
    if (req.method !== 'POST') return send(404, { error: { code: 'NOT_FOUND' } });
    if (apiKey && req.headers['x-api-key'] !== apiKey) return send(401, { error: { code: 'UNAUTHORIZED' } });
    try {
      const chunks = []; let bytes = 0;
      for await (const chunk of req) { bytes += chunk.length; if (bytes > 1048576) return send(413, { error: { code: 'TOO_LARGE' } }); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString());
      // Bounded, in-memory capture for local HTTP integration checks; never record keys.
      state.requests.push({ path: req.url, requestId: req.headers['x-request-id'], body });
      if (state.requests.length > 100) state.requests.shift();
      if (req.url === '/v1/forecast') {
        state.calls.predict++;
        if (state.forecastDelayMs) await new Promise((resolve) => setTimeout(resolve, state.forecastDelayMs));
        if (state.failPredict) return send(503, { error: { code: 'UNAVAILABLE' } });
        if (state.badForecast) return send(200, { contract_version: '1', items: [] });
        return send(200, mockForecast(body));
      }
      if (req.url === '/v1/explanations') {
        state.calls.explain++;
        if (state.failExplain) return send(503, { error: { code: 'UNAVAILABLE' } });
        return send(200, mockExplanation(body));
      }
      if (req.url === '/v1/assistant/chat') {
        state.calls.chat++; return send(200, mockAssistant(body));
      }
      send(404, { error: { code: 'NOT_FOUND' } });
    } catch { send(400, { error: { code: 'INVALID_BODY' } }); }
  });
  return { server, state };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, state } = createMockAi();
  state.failPredict = process.env.MOCK_FAIL === 'predict'; state.failExplain = process.env.MOCK_FAIL === 'explain';
  const port = Number(process.env.MOCK_AI_PORT || 8000);
  server.listen(port, '127.0.0.1', () => console.log(`AI SIMULASI: http://127.0.0.1:${port}`));
}
