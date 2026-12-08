import test from 'node:test';
import assert from 'node:assert/strict';
import { AiClient } from '../src/api/ai.js';
import { buildExplanationPayload, validateExplanation } from '../src/api/ai-contract.js';
import { contractFixture, runAeContract, validateAeEnvironment } from '../tools/ae-contract-suite.js';
import { mockForecast, mockExplanation, mockAssistant } from '../tools/mock-ai.js';
import { readAiTimeouts, aiTimeoutEnvironment } from '../src/api/ai-config.js';
import { config } from './helpers.js';

test('AE fixtures contain 14 distinct recorded days per product without imputing gaps', () => {
  for (const mixed of [false, true]) {
    const payload = contractFixture(mixed, '2026-11-30');
    assert.equal(payload.target_date, '2026-12-01');
    assert.equal(payload.history.length, 42);
    for (const product of payload.products) {
      const rows = payload.history.filter(row => row.product_id === product.product_id);
      assert.equal(new Set(rows.map(row => row.sale_date)).size, 14);
      assert(rows.every(row => row.sale_date >= payload.history_window.start_date && row.sale_date <= payload.history_window.end_date));
      assert(rows.some(row => row.quantity_produced === null && row.waste_quantity === null));
      if (mixed) assert(rows.some(row => row.quantity_produced === 0 && row.quantity_sold === 0));
      else assert(rows.every(row => row.quantity_produced === null));
    }
  }
});
test('shared explanation payload keeps partial waste unknown and counts known zero', () => {
  const payload = contractFixture(true, '2026-11-30');
  const explanation = buildExplanationPayload(payload, mockForecast(payload));
  assert.equal(explanation.context.history_end_date, '2026-11-30');
  for (const row of explanation.context.recent_7_days) {
    assert(row.recorded_days > row.production_recorded_days);
    assert(row.production_recorded_days > 0);
    assert.equal(row.avg_waste, null);
  }
  payload.history = payload.history.map(row => ({ ...row, quantity_produced: row.quantity_sold, waste_quantity: 0 }));
  assert(buildExplanationPayload(payload, mockForecast(payload)).context.recent_7_days.every(row => row.avg_waste === 0));
});
test('contract runner checks both forecast and explanation using runtime headers and shapes', async () => {
  const requests = [];
  const passed = await runAeContract(config.ai, { log() {}, fetcher: async (url, init) => {
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers['X-API-Key'], config.ai.apiKey);
    assert(init.headers['X-Request-Id']);
    const body = JSON.parse(init.body); requests.push({ url, body });
    return new Response(JSON.stringify(url.endsWith('/forecast') ? mockForecast(body) : url.endsWith('/chat') ? mockAssistant(body) : mockExplanation(body)));
  } });
  assert.equal(passed, 9); assert.equal(requests.length, 9);
  assert(requests[0].body.history.every(row => row.quantity_produced === null));
  assert(requests[2].body.history.some(row => row.quantity_produced === 0));
  assert(requests[4].body.context.latest_prediction);
  assert(requests[5].body.context.sales_summary);
  assert.deepEqual(requests[6].body.context, {});
  assert.deepEqual(requests[7].body.context, {});
});

test('contract probe detects unexpected model fallback and malformed assistant response', async () => {
  const fetcher = async (url, init) => {
    const body = JSON.parse(init.body);
    return new Response(JSON.stringify(url.endsWith('/forecast') ? mockForecast(body) : url.endsWith('/chat') ? { answer: 'Tidak lengkap' } : mockExplanation(body)));
  };
  await assert.rejects(runAeContract({ ...config.ai, expectedModel: 'lightgbm-v1' }, { fetcher, log() {} }), (e) => e.code === 'AI_UNEXPECTED_MODEL');
  await assert.rejects(runAeContract(config.ai, { fetcher, log() {} }), (e) => e.code === 'AI_BAD_RESPONSE');
});

test('deployment and live probe preserve configured timeout values and reject invalid budgets', () => {
  const env = { AE_BASE_URL: 'https://ae.example.test', AE_API_KEY: 'test-key', AI_FORECAST_TIMEOUT_MS: '12000', AI_FORECAST_MAX_RETRIES: '0', AI_EXPLANATION_TIMEOUT_MS: '8000', AI_TOTAL_TIMEOUT_MS: '25000' };
  assert.deepEqual(aiTimeoutEnvironment(readAiTimeouts(env)), Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith('AI_'))));
  assert.equal(validateAeEnvironment(env).totalTimeout, 25000);
  for (const [key, value] of [['AI_FORECAST_TIMEOUT_MS', '0'], ['AI_FORECAST_MAX_RETRIES', '2'], ['AI_EXPLANATION_TIMEOUT_MS', 'abc'], ['AI_TOTAL_TIMEOUT_MS', '90001']])
    assert.throws(() => readAiTimeouts({ ...env, [key]: value }));
});
test('probe fails instead of treating an invalid explanation as successful fallback', async () => {
  await assert.rejects(runAeContract(config.ai, { log() {}, fetcher: async (url, init) => new Response(JSON.stringify(url.endsWith('/forecast') ? mockForecast(JSON.parse(init.body)) : { explanation: '' })) }), error => error.code === 'EXPLANATION_BAD_RESPONSE');
  for (const response of [null, {}, { explanation: ' ' }, { explanation: 'x'.repeat(1501) }]) assert.throws(() => validateExplanation(response), error => error.code === 'EXPLANATION_BAD_RESPONSE');
});
for (const status of [301, 302, 307, 308]) test(`AE redirect ${status} never forwards API key or retries`, async () => {
  let calls = 0;
  const ai = new AiClient(config.ai, async (_url, init) => {
    calls++; assert.equal(init.redirect, 'manual');
    return new Response('', { status, headers: { Location: 'https://unrelated.example.test' } });
  });
  await assert.rejects(ai.post('/v1/forecast', {}), error => error.code === 'AI_UNAVAILABLE');
  assert.equal(calls, 1);
  await assert.rejects(ai.post('/v1/explanations', {}, { explanation: true }), error => error.code === 'EXPLANATION_UNAVAILABLE');
  assert.equal(calls, 2);
});
test('live configuration requires HTTPS and separate key without exposing secrets', () => {
  const env = { AE_BASE_URL: 'https://ae.example.test/', AE_API_KEY: 'test-only-key' };
  assert.equal(validateAeEnvironment(env).baseUrl, 'https://ae.example.test');
  for (const AE_BASE_URL of ['', 'http://localhost:8000', 'https://user:secret@ae.example.test', 'https://ae.example.test?key=secret', 'https://ae.example.test#fragment', 'https://example.invalid', 'https://ae.example.test/docs', 'https://ae.example.test/v1']) {
    assert.throws(() => validateAeEnvironment({ ...env, AE_BASE_URL }), error => !error.message.includes('secret'));
  }
  assert.throws(() => validateAeEnvironment({ ...env, AE_API_KEY: '' }));
  assert.throws(() => validateAeEnvironment({ ...env, AE_API_KEY: 'test\ninvalid' }));
});
