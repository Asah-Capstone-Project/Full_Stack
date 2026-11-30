import { ApiError } from './core.js';

export class AiClient {
  constructor(options, fetcher = fetch) { this.options = options; this.fetcher = fetcher; }
  async post(path, body, { requestId, deadline = Date.now() + this.options.totalTimeout, explanation = false, chat = false } = {}) {
    const retries = explanation || chat ? 0 : this.options.forecastRetries;
    let last;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const budget = Math.min(explanation ? this.options.explanationTimeout : this.options.forecastTimeout, deadline - Date.now());
      if (budget <= 0) throw new ApiError(explanation ? 'EXPLANATION_TIMEOUT' : 'AI_TIMEOUT', 504);
      try {
        const response = await this.fetcher(`${this.options.baseUrl}${path}`, {
          method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', 'X-API-Key': this.options.apiKey, 'X-Request-Id': requestId || '' },
          body: JSON.stringify(body), signal: AbortSignal.timeout(budget),
        });
        if (response.ok) {
          let raw;
          try { raw = await response.json(); } catch (e) { if (['TimeoutError', 'AbortError'].includes(e.name)) throw e; throw new ApiError(explanation ? 'EXPLANATION_BAD_RESPONSE' : 'AI_BAD_RESPONSE', 502); }
          return raw;
        }
        if (explanation) throw new ApiError(response.status === 429 ? 'EXPLANATION_QUOTA_EXCEEDED' : 'EXPLANATION_UNAVAILABLE', 503);
        const badInput = response.status === 400 || response.status === 422;
        last = new ApiError(badInput ? 'AI_BAD_RESPONSE' : 'AI_UNAVAILABLE', badInput ? 502 : 503);
        if (response.status < 500 && response.status !== 429) throw last;
      } catch (e) {
        if (e instanceof ApiError) throw e;
        const timeout = ['TimeoutError', 'AbortError'].includes(e.name);
        last = new ApiError(explanation ? (timeout ? 'EXPLANATION_TIMEOUT' : 'EXPLANATION_UNAVAILABLE') : (timeout ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE'), timeout ? 504 : 503);
        if (explanation || chat) throw last;
      }
    }
    throw last;
  }
}

export function fallbackExplanation(payload, items) {
  const names = new Map(payload.products.map((p) => [p.product_id, p]));
  const products = items.map((i) => `${names.get(i.product_id).name} ${i.recommended_quantity} ${names.get(i.product_id).unit_label}`).join(', ');
  const missingProduction = payload.history?.some((r) => r.quantity_produced === null);
  return `Penjelasan AI sedang tidak tersedia, jadi ringkasan ini dibuat otomatis dari angka prediksi. Rekomendasi produksi untuk ${payload.target_date}: ${products}. Angka dihitung dari data penjualan ${payload.history_window.start_date} sampai ${payload.history_window.end_date}.${missingProduction ? ' Data produksi belum lengkap; sisa produk belum dapat dinilai untuk seluruh riwayat.' : ''}`;
}
