import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { AiClient } from '../src/v12/ai.js';

test('real HTTP redirects never forward AE API key or repeat a POST', { timeout: 10000 }, async t => {
  let targetCalls = 0, sourceCalls = 0, status = 301;
  const target = http.createServer((_req, res) => { targetCalls++; res.end('{}'); });
  const source = http.createServer((req, res) => {
    sourceCalls++; req.resume();
    assert.equal(req.headers['x-api-key'], 'test-only-key');
    res.writeHead(status, { Location: `http://127.0.0.1:${target.address().port}/capture` }); res.end();
  });
  for (const server of [target, source]) {
    t.after(async () => {
      if (!server.listening) return;
      const closed = new Promise(resolve => server.close(resolve)); server.closeAllConnections(); await closed;
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
  }
  const ai = new AiClient({ baseUrl: `http://127.0.0.1:${source.address().port}`, apiKey: 'test-only-key',
    totalTimeout: 3000, forecastTimeout: 1000, explanationTimeout: 1000, forecastRetries: 1 });
  for (status of [301, 302, 307, 308]) {
    await assert.rejects(ai.post('/v1/forecast', {}), error => error.code === 'AI_UNAVAILABLE');
    await assert.rejects(ai.post('/v1/explanations', {}, { explanation: true }), error => error.code === 'EXPLANATION_UNAVAILABLE');
  }
  assert.equal(sourceCalls, 8);
  assert.equal(targetCalls, 0);
});
