import { ApiError } from './core.js';

// Limit decoded bytes, including chunked/compressed responses without a useful Content-Length.
export const MAX_AI_RESPONSE_BYTES = 256 * 1024;

async function readJson(response, explanation) {
  const badResponse = () =>
    new ApiError(explanation ? 'EXPLANATION_BAD_RESPONSE' : 'AI_BAD_RESPONSE', 502);
  const reader = response.body?.getReader();
  if (!reader) throw badResponse();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_AI_RESPONSE_BYTES) throw badResponse();
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks, bytes)));
  } catch (e) {
    if (e instanceof ApiError || ['TimeoutError', 'AbortError'].includes(e.name)) throw e;
    throw badResponse();
  } finally {
    // Stop incomplete streams immediately; never let cleanup hide the mapped error.
    try {
      await reader.cancel();
    } catch {
      /* An aborted stream may already be closed. */
    }
    reader.releaseLock();
  }
}

export const WARMUP_INTERVAL_MS = 10 * 60000;

export class AiClient {
  constructor(options, fetcher = fetch, log = console.warn) {
    this.options = options;
    this.fetcher = fetcher;
    // Hanya path, status, dan request id; key dan body AE tidak pernah dicatat.
    this.log = log;
    this.lastWarmup = -Infinity;
  }
  // Membangunkan AE (Render tidur 15 menit) tanpa menunggu; tidak pernah melempar error.
  warm(now = Date.now()) {
    if (!this.options.warmup || now - this.lastWarmup < WARMUP_INTERVAL_MS) return null;
    this.lastWarmup = now;
    return this.fetcher(`${this.options.baseUrl}/health`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(this.options.warmupTimeout ?? 70000),
    })
      .then(async (response) => {
        try {
          await response.body?.cancel();
        } catch {
          /* Body /health tidak dipakai. */
        }
        if (!response.ok) this.log(`AE /health HTTP ${response.status}`, 'warmup');
      })
      .catch((e) => {
        this.log(`AE /health ${['TimeoutError', 'AbortError'].includes(e.name) ? 'timeout' : 'tidak terjangkau'}`, 'warmup');
      });
  }
  async post(
    path,
    body,
    {
      requestId,
      deadline = Date.now() + this.options.totalTimeout,
      explanation = false,
      chat = false,
    } = {},
  ) {
    const retries = explanation || chat ? 0 : this.options.forecastRetries;
    let last;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const budget = Math.min(
        explanation ? this.options.explanationTimeout : this.options.forecastTimeout,
        deadline - Date.now(),
      );
      if (budget <= 0) throw new ApiError(explanation ? 'EXPLANATION_TIMEOUT' : 'AI_TIMEOUT', 504);
      try {
        const response = await this.fetcher(`${this.options.baseUrl}${path}`, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': this.options.apiKey,
            'X-Request-Id': requestId || '',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(budget),
        });
        if (response.ok) return await readJson(response, explanation);
        this.log(`AE ${path} HTTP ${response.status}`, requestId || '-');
        // Status determines the error; discard its body before a retry or fallback.
        try {
          await response.body?.cancel();
        } catch {
          /* Preserve the HTTP error classification. */
        }
        if (explanation)
          throw new ApiError(
            response.status === 429 ? 'EXPLANATION_QUOTA_EXCEEDED' : 'EXPLANATION_UNAVAILABLE',
            503,
          );
        const badInput = response.status === 400 || response.status === 422;
        last = new ApiError(badInput ? 'AI_BAD_RESPONSE' : 'AI_UNAVAILABLE', badInput ? 502 : 503);
        if (response.status < 500 && response.status !== 429) throw last;
      } catch (e) {
        if (e instanceof ApiError) throw e;
        const timeout = ['TimeoutError', 'AbortError'].includes(e.name);
        this.log(`AE ${path} ${timeout ? 'timeout' : 'tidak terjangkau'}`, requestId || '-');
        last = new ApiError(
          explanation
            ? timeout
              ? 'EXPLANATION_TIMEOUT'
              : 'EXPLANATION_UNAVAILABLE'
            : timeout
              ? 'AI_TIMEOUT'
              : 'AI_UNAVAILABLE',
          timeout ? 504 : 503,
        );
        if (explanation || chat) throw last;
      }
    }
    throw last;
  }
}

export function fallbackExplanation(payload, items) {
  const names = new Map(payload.products.map((p) => [p.product_id, p]));
  const products = items
    .map(
      (i) =>
        `${names.get(i.product_id).name} ${i.recommended_quantity} ${names.get(i.product_id).unit_label}`,
    )
    .join(', ');
  const missingProduction = payload.history?.some((r) => r.quantity_produced === null);
  return `Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk ${payload.target_date}: ${products}. Angka dihitung dari data penjualan ${payload.history_window.start_date} sampai ${payload.history_window.end_date}.${payload.data_age_days > 1 ? ' Riwayat belum terbaru; gunakan hasil ini sebagai acuan sementara.' : ''}${missingProduction ? ' Data produksi belum lengkap; sisa produk belum dapat dinilai untuk seluruh riwayat.' : ''}`;
}
