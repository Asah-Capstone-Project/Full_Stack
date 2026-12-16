import Joi from 'joi';
import { ApiError, validDate, today, decimal, addDays, daysBetween } from './core.js';

const id = Joi.string().guid();
const date = Joi.string().custom((v, h) => (validDate(v) ? v : h.error('date.invalid')));
const amount = Joi.any().custom((v, h) => decimal(v) ?? h.error('decimal.invalid'));
const qty = Joi.number().strict().integer().min(0).max(2147483647);
const fields = {
  product_id: id,
  sale_date: date,
  quantity_sold: qty,
  total_amount: amount,
  quantity_produced: qty.allow(null),
};
export const loginSchema = Joi.object({
  email: Joi.string()
    .trim()
    .email({ tlds: { allow: false } })
    .max(254)
    .required(),
  password: Joi.string().min(8).max(72).required(),
}).required();
// Missing production is unknown, never zero. PATCH deliberately has no default.
export const saleSchema = Joi.object(
  Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [
      k,
      k === 'quantity_produced' ? v.default(null) : v.required(),
    ]),
  ),
).required();
export const patchSchema = Joi.object(fields).min(1).required();
export const idSchema = Joi.object({ id: id.required() });
export const productsQuery = Joi.object({ include_inactive: Joi.boolean().default(false) });
export const templateQuery = Joi.object({
  format: Joi.string().valid('csv', 'xlsx').default('csv'),
});
export const chatSchema = Joi.object({
  message: Joi.string().trim().min(1).max(1000).required(),
  intent: Joi.string().valid('prediction', 'sales', 'system_guide', 'other'),
}).required();
export const emptySchema = Joi.object({}).default({});
const pageFields = {
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
};
const rangeFields = { date_from: date, date_to: date };
export const salesQuery = Joi.object({ ...rangeFields, product_id: id, ...pageFields });
export const predictionsQuery = Joi.object({
  ...rangeFields,
  status: Joi.string().valid('processing', 'succeeded', 'failed'),
  ...pageFields,
});
export const dashboardQuery = Joi.object({ ...rangeFields, product_id: id });
export const idempotencySchema = Joi.string().guid();
const readOnly = new Set([
  'id',
  'waste_quantity',
  'created_by',
  'created_at',
  'updated_at',
  'import_id',
  'data_origin',
  'is_inferred_zero',
]);

export function validate(schema, input) {
  const { value, error } = schema.validate(input, { abortEarly: false, allowUnknown: false });
  if (error) {
    const details = error.details.map((d) => {
      const field = d.path.join('.');
      let code = 'INVALID_FORMAT';
      if (d.type === 'any.required' || d.type === 'string.empty') code = 'REQUIRED';
      else if (d.type === 'object.unknown')
        code = readOnly.has(field) ? 'READ_ONLY_FIELD' : 'UNKNOWN_FIELD';
      else if (d.type === 'date.invalid') code = 'INVALID_DATE';
      else if (d.type === 'decimal.invalid')
        code = Number(d.context?.value) < 0 ? 'NEGATIVE_VALUE' : 'INVALID_DECIMAL';
      else if (['number.integer', 'number.base'].includes(d.type)) code = 'NOT_INTEGER';
      else if (d.type === 'number.min' && d.context.limit === 0) code = 'NEGATIVE_VALUE';
      else if (d.type.endsWith('.max') || d.type === 'number.min') code = 'OUT_OF_RANGE';
      return { field, code };
    });
    throw new ApiError('VALIDATION_FAILED', 400, details);
  }
  return value;
}
export function validateSale(input, zone) {
  const value = validate(saleSchema, input);
  const details = [];
  if (value.sale_date > today(zone))
    details.push({ field: 'sale_date', code: 'FUTURE_DATE_NOT_ALLOWED' });
  if (value.quantity_produced !== null && value.quantity_sold > value.quantity_produced)
    details.push({ field: 'quantity_sold', code: 'SOLD_EXCEEDS_PRODUCED' });
  if (details.length) throw new ApiError('VALIDATION_FAILED', 400, details);
  return value;
}
export function filters(schema, input, zone, defaults = false) {
  const result = validate(schema, input);
  if (defaults) {
    result.date_to ??= today(zone);
    result.date_from ??= addDays(result.date_to, -29);
  }
  if (
    result.date_from &&
    result.date_to &&
    (result.date_from > result.date_to || daysBetween(result.date_from, result.date_to) > 366)
  )
    throw new ApiError('VALIDATION_FAILED', 400, [{ field: 'date_to', code: 'OUT_OF_RANGE' }]);
  return result;
}

export function validateForecast(raw, payload) {
  const ids = new Set(payload.products.map((p) => p.product_id));
  const seen = new Set();
  const num = (v) =>
    typeof v === 'number' &&
    Number.isFinite(v) &&
    v >= 0 &&
    v <= 999999999.999 &&
    Number(v.toFixed(3)) === v;
  let bad =
    !raw ||
    raw.contract_version !== '1' ||
    raw.target_date !== payload.target_date ||
    typeof raw.model_version !== 'string' ||
    !raw.model_version.trim() ||
    raw.model_version.length > 100 ||
    typeof raw.recommendation_rule_version !== 'string' ||
    !raw.recommendation_rule_version.trim() ||
    raw.recommendation_rule_version.length > 100 ||
    !Array.isArray(raw.items) ||
    raw.items.length !== ids.size;
  if (!bad)
    for (const item of raw.items) {
      if (
        !item ||
        !ids.has(item.product_id) ||
        seen.has(item.product_id) ||
        !num(item.predicted_demand) ||
        !Number.isInteger(item.recommended_quantity) ||
        item.recommended_quantity < 0 ||
        item.recommended_quantity > 2147483647
      ) {
        bad = true;
        break;
      }
      seen.add(item.product_id);
      const lo = item.predicted_lower ?? null;
      const hi = item.predicted_upper ?? null;
      if (!(
        (lo === null && hi === null) ||
        (num(lo) && num(hi) && lo <= item.predicted_demand && item.predicted_demand <= hi)
      )) {
        bad = true;
        break;
      }
    }
  if (bad) throw new ApiError('AI_BAD_RESPONSE', 502);
  // Status laku hanya saran tambahan: nilai tidak valid dikosongkan, prediksi tetap jalan.
  for (const item of raw.items) {
    const p = item.peluang_laku ?? null;
    const s = item.status_laku ?? null;
    const valid =
      typeof p === 'number' &&
      Number.isFinite(p) &&
      p >= 0 &&
      p <= 1 &&
      ['laku', 'preorder'].includes(s);
    item.peluang_laku = valid ? Number(p.toFixed(3)) : null;
    item.status_laku = valid ? s : null;
  }
  return raw;
}
