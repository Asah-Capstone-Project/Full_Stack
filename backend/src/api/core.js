import { randomUUID } from 'node:crypto';

export class ApiError extends Error {
  constructor(code, status = 400, details = [], meta = {}) {
    super(code);
    Object.assign(this, { code, status, details, meta });
  }
}

export const uuid = randomUUID;
export const normalizeName = (s) => s.trim().toLocaleLowerCase('id-ID');
export const validDate = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(`${s}T00:00:00Z`)) &&
  new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const addDays = (s, n) =>
  new Date(Date.parse(`${s}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const today = (zone = 'Asia/Makassar', now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(now);
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
// Tanggal ISO ke format tampilan, misalnya 2026-10-31 menjadi 31 Okt 2026.
export const formatTanggal = (s) =>
  `${Number(s.slice(8, 10))} ${BULAN[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
export const dateRange = (a, b) =>
  Array.from({ length: daysBetween(a, b) }, (_, i) => addDays(a, i));

// Keep decimal values as text; numeric inputs are accepted only if their lexical value is exact.
export function decimal(value, scale = 2, wholeDigits = 12) {
  const s = String(value);
  if (!new RegExp(`^\\d{1,${wholeDigits}}(?:\\.\\d{1,${scale}})?$`).test(s)) return null;
  const [whole, fraction = ''] = s.split('.');
  return `${BigInt(whole)}.${fraction.padEnd(scale, '0')}`;
}
export function ratio(n, d, scale = 2) {
  if (!Number(d)) return null;
  return ((Number(n) / Number(d)) * 100).toFixed(scale);
}
export function timestamp(value, zone = 'Asia/Makassar') {
  if (value === null || value === undefined) return null;
  const d = new Date(value);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const offset = parts.timeZoneName === 'GMT' ? '+00:00' : parts.timeZoneName.replace('GMT', '');
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}
export function serialize(value, zone) {
  if (value instanceof Date) return timestamp(value, zone);
  if (Array.isArray(value)) return value.map((v) => serialize(v, zone));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serialize(v, zone)]));
  return value;
}
export const ok = (res, data, meta = {}, status = 200) =>
  res
    .status(status)
    .json({
      success: true,
      data: serialize(data, res.locals.timezone),
      meta: { request_id: res.locals.requestId, ...meta },
    });
export async function transaction(db, action) {
  const c = await db.connect();
  let broken = false;
  try {
    await c.query('BEGIN');
    const result = await action(c);
    await c.query('COMMIT');
    return result;
  } catch (e) {
    try {
      await c.query('ROLLBACK');
    } catch {
      // Koneksi rusak tidak dikembalikan ke pool; error asli tetap dilaporkan.
      broken = true;
    }
    throw e;
  } finally {
    c.release(broken);
  }
}
