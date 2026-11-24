import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { once } from 'node:events';
export const config = { timezone: 'Asia/Makassar', jwtSecret: 'test-only-secret-at-least-thirty-two-characters', jwtExpiresIn: '1h', corsOrigins: ['http://localhost:5173'], historyDays: 56, minHistoryDays: 14, uploadMaxBytes: 5242880, uploadMaxRows: 10000, insightsFile: '/tmp/bananettes-missing-insights.json', ai: { baseUrl: 'http://ai.test', apiKey: 'test', totalTimeout: 90000, forecastTimeout: 30000, forecastRetries: 1, explanationTimeout: 20000 } };
export const product = { id: '11111111-1111-4111-8111-111111111111', name: 'Banana Strudel', unit_label: 'pcs', is_active: true };
export const ownerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
// Invoke real Node request/response streams through Express without binding a TCP port.
export async function inject(app, { path = '/api/v1/health', method = 'GET', body, raw, headers = {} } = {}) {
  const bytes = raw ?? (body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body)));
  const socket = new Duplex({ read() {}, write(_chunk, _encoding, done) { done(); } }); socket.remoteAddress = '127.0.0.1';
  const req = new IncomingMessage(socket); req.method = method; req.url = path;
  req.headers = { host: 'localhost', ...(bytes.length ? { 'content-type': 'application/json', 'content-length': String(bytes.length) } : {}), ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) };
  const res = new ServerResponse(req); res.assignSocket(socket);
  const chunks = [], write = res.write, end = res.end;
  res.write = function (chunk, ...args) { if (chunk) chunks.push(Buffer.from(chunk)); return write.call(this, chunk, ...args); };
  res.end = function (chunk, ...args) { if (chunk) chunks.push(Buffer.from(chunk)); return end.call(this, chunk, ...args); };
  const finished = once(res, 'finish'); app(req, res); req.push(bytes); req.complete = true; req.push(null); await finished;
  socket.destroy(); const buffer = Buffer.concat(chunks); let json;
  try { json = JSON.parse(buffer.toString()); } catch { /* downloads and 204 intentionally have no JSON */ }
  return { status: res.statusCode, headers: res.getHeaders(), buffer, json };
}
export function multipart(file, name = 'sales.csv') {
  const boundary = 'test-bananettes-boundary';
  return { raw: Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), file, Buffer.from(`\r\n--${boundary}--\r\n`)]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}
