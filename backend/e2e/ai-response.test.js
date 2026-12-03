import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { gzipSync } from 'node:zlib';
import { AiClient, MAX_AI_RESPONSE_BYTES } from '../src/api/ai.js';

async function upstream(t, handler, overrides = {}) {
  const state = { calls: 0, closed: [] };
  const server = http.createServer((req, res) => {
    req.resume(); state.calls++;
    state.closed.push(new Promise((resolve) => res.once('close', resolve)));
    handler(req, res, state.calls);
  });
  t.after(async () => {
    if (!server.listening) return;
    const closed = new Promise((resolve) => server.close(resolve)); server.closeAllConnections(); await closed;
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const ai = new AiClient({ baseUrl: `http://127.0.0.1:${server.address().port}`, apiKey: 'test-only-key',
    totalTimeout: 3000, forecastTimeout: 1000, explanationTimeout: 1000, forecastRetries: 1, ...overrides });
  return { ai, state };
}

for (const mode of ['content-length', 'chunked', 'gzip']) test(`real HTTP ${mode} response exceeding decoded limit is cancelled without retry`, { timeout: 10000 }, async (t) => {
  const bytes = Buffer.from(JSON.stringify({ text: 'x'.repeat(MAX_AI_RESPONSE_BYTES) }));
  const wire = mode === 'gzip' ? gzipSync(bytes) : bytes;
  const { ai, state } = await upstream(t, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json',
      ...(mode === 'content-length' ? { 'Content-Length': bytes.length + 100 } : {}),
      ...(mode === 'gzip' ? { 'Content-Encoding': 'gzip' } : {}) });
    res.write(wire); // Deliberately never finish: cancellation must release this response.
  });
  await assert.rejects(ai.post('/v1/forecast', {}), (e) => e.code === 'AI_BAD_RESPONSE' && e.status === 502);
  await Promise.all(state.closed); assert.equal(state.calls, 1);
});

test('real HTTP 503 body is cancelled before retrying a successful forecast', { timeout: 10000 }, async (t) => {
  const { ai, state } = await upstream(t, (_req, res, call) => {
    if (call === 1) { res.writeHead(503); res.write('private upstream detail'); }
    else { res.writeHead(200); res.end('{"ok":true}'); }
  });
  assert.deepEqual(await ai.post('/v1/forecast', {}), { ok: true });
  await Promise.all(state.closed); assert.equal(state.calls, 2);
});

for (const [path, options, code, calls] of [
  ['/v1/forecast', {}, 'AI_TIMEOUT', 2],
  ['/v1/explanations', { explanation: true }, 'EXPLANATION_TIMEOUT', 1],
  ['/v1/assistant/chat', { chat: true }, 'AI_TIMEOUT', 1],
]) test(`real HTTP stalled ${path} body respects timeout and retry policy`, { timeout: 10000 }, async (t) => {
  const { ai, state } = await upstream(t, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{"text":');
  }, { forecastTimeout: 150, explanationTimeout: 150 });
  await assert.rejects(ai.post(path, {}, options), (e) => e.code === code && e.status === 504);
  await Promise.all(state.closed); assert.equal(state.calls, calls);
});

test('real HTTP retry shares the total budget while reading the body', { timeout: 10000 }, async (t) => {
  const { ai, state } = await upstream(t, (_req, res, call) => {
    if (call === 1) { res.writeHead(503); res.end(); return; }
    // A response after the shared deadline would still fit a newly reset per-attempt timeout.
    const timer = setTimeout(() => res.end('{"too_late":true}'), Math.max(1, deadline - Date.now() + 200));
    res.once('close', () => clearTimeout(timer));
    res.writeHead(200); res.flushHeaders();
  });
  const deadline = Date.now() + 400;
  await assert.rejects(ai.post('/v1/forecast', {}, { deadline }), (e) => e.code === 'AI_TIMEOUT');
  await Promise.all(state.closed); assert.equal(state.calls, 2);
});
