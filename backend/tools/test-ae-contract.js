import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { ApiError } from '../src/api/core.js';
import { mockForecast, mockExplanation, mockAssistant } from './mock-ai.js';
import { runAeContract, validateAeEnvironment } from './ae-contract-suite.js';

async function main() {
  const args = process.argv.slice(2), mode = args[0] || '--offline';
  if (args.length > 1 || !['--offline', '--check', '--live'].includes(mode)) throw new Error('Gunakan --offline, --check, atau --live.');
  if (mode === '--offline') {
    const options = { baseUrl: 'http://mock.invalid', apiKey: 'test-only', forecastTimeout: 30000, explanationTimeout: 20000, totalTimeout: 90000, forecastRetries: 1 };
    const fetcher = async (url, init) => {
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify(url.endsWith('/forecast') ? mockForecast(body) : url.endsWith('/chat') ? mockAssistant(body) : mockExplanation(body)));
    };
    const passed = await runAeContract(options, { fetcher });
    console.log(`SIMULASI OFFLINE: ${passed} pemeriksaan lulus. Tidak menghubungi AE atau database; bukan bukti integrasi model asli.`);
    return;
  }
  let env;
  try { env = dotenv.parse(readFileSync(new URL('../.env.ae', import.meta.url))); }
  catch { throw new Error('Siapkan backend/.env.ae dari ae-contract.env.example terlebih dahulu.'); }
  const options = validateAeEnvironment(env);
  if (mode === '--check') { console.log('Konfigurasi AE valid. Tidak ada request jaringan; layanan belum diverifikasi.'); return; }
  console.log('LIVE: mengirim dua skenario forecast/explanation dan lima skenario assistant sintetis. Dapat menggunakan kuota inference/LLM; database backend tidak diakses.');
  const passed = await runAeContract(options);
  console.log(`LIVE: ${passed} pemeriksaan kontrak lulus. Akurasi model, makna penjelasan, dan koneksi dari Vercel belum dibuktikan oleh tes ini.`);
}
main().catch(error => {
  // Never log fetch errors/response bodies: they can contain upstream credentials or data.
  const known = ['Gunakan --offline, --check, atau --live.', 'Siapkan backend/.env.ae dari ae-contract.env.example terlebih dahulu.',
    'AE_BASE_URL wajib berupa URL HTTPS.', 'Gunakan URL HTTPS AE tanpa kredensial, query, atau fragment.', 'Gunakan root URL AE tanpa path seperti /docs atau /v1.', 'AE_API_KEY wajib diisi melalui .env.ae.',
    'AE_EXPECTED_MODEL_VERSION tidak valid.',
    ...['AI_FORECAST_TIMEOUT_MS', 'AI_FORECAST_MAX_RETRIES', 'AI_EXPLANATION_TIMEOUT_MS', 'AI_TOTAL_TIMEOUT_MS'].map((key) => `Environment ${key} tidak valid.`)];
  console.error(`FAIL ${error instanceof ApiError ? error.code : known.includes(error.message) ? error.message : 'Pemeriksaan gagal; respons atau koneksi AE tidak sesuai.'}`);
  process.exitCode = 1;
});
