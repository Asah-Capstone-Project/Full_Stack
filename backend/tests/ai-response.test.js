import test from 'node:test';
import assert from 'node:assert/strict';
import { ReadableStream } from 'node:stream/web';
import { AiClient, MAX_AI_RESPONSE_BYTES } from '../src/v12/ai.js';
import { config } from './helpers.js';

test('AE accepts exactly the byte limit and decodes split UTF-8 and BOM correctly', async () => {
  const text = '\uFEFF' + JSON.stringify({ text: '🍌' }) + ' '.repeat(MAX_AI_RESPONSE_BYTES - Buffer.byteLength('\uFEFF' + JSON.stringify({ text: '🍌' })));
  const bytes = Buffer.from(text);
  const stream = new ReadableStream({ start(controller) {
    for (let offset = 0; offset < bytes.length; offset += 13) controller.enqueue(bytes.subarray(offset, offset + 13));
    controller.close();
  } });
  const ai = new AiClient(config.ai, async () => new Response(stream));
  assert.deepEqual(await ai.post('/v1/forecast', {}), { text: '🍌' });
});

for (const [path, options, code] of [
  ['/v1/forecast', {}, 'AI_BAD_RESPONSE'],
  ['/v1/explanations', { explanation: true }, 'EXPLANATION_BAD_RESPONSE'],
  ['/v1/assistant/chat', { chat: true }, 'AI_BAD_RESPONSE'],
]) test(`${path} rejects oversized decoded bytes, cancels the stream and never retries`, async () => {
  let calls = 0, cancelled = false;
  const ai = new AiClient(config.ai, async () => {
    calls++;
    return new Response(new ReadableStream({ start(controller) {
      // Fewer characters than the limit; UTF-8 bytes exceed it.
      controller.enqueue(Buffer.from(JSON.stringify({ text: 'é'.repeat(MAX_AI_RESPONSE_BYTES / 2) })));
    }, cancel() { cancelled = true; } }));
  });
  await assert.rejects(ai.post(path, {}, options), (e) => e.code === code && e.status === 502);
  assert.equal(calls, 1); assert.equal(cancelled, true);
});

test('AE cancels HTTP error bodies before retry; cleanup failure preserves status mapping', async () => {
  for (const status of [429, 500, 503]) {
    let calls = 0, cancelled = false;
    const ai = new AiClient(config.ai, async () => {
      if (calls++) { assert.equal(cancelled, true); return new Response('{}'); }
      return new Response(new ReadableStream({ cancel() { cancelled = true; throw new Error('private upstream detail'); } }), { status });
    });
    assert.deepEqual(await ai.post('/v1/forecast', {}), {}); assert.equal(calls, 2);
  }
  const ai = new AiClient(config.ai, async () => new Response(new ReadableStream({ cancel() { throw new Error('private upstream detail'); } }), { status: 429 }));
  await assert.rejects(ai.post('/v1/explanations', {}, { explanation: true }), (e) => e.code === 'EXPLANATION_QUOTA_EXCEEDED' && !e.message.includes('private'));
});

test('empty and malformed JSON responses retain BAD_RESPONSE without retry', async () => {
  for (const body of [null, '', '{"secret":"private upstream detail"']) {
    let calls = 0;
    const ai = new AiClient(config.ai, async () => { calls++; return new Response(body); });
    await assert.rejects(ai.post('/v1/forecast', {}), (e) => e.code === 'AI_BAD_RESPONSE' && !e.message.includes('private'));
    assert.equal(calls, 1);
  }
});
