import { ApiError, transaction } from './core.js';
import { validateSale } from './validation.js';

export const SALE_SELECT = `SELECT s.id,s.product_id,p.name AS product_name,p.unit_label,s.sale_date,
 s.quantity_sold,s.total_amount,s.quantity_produced,s.waste_quantity,s.import_id,s.is_inferred_zero,s.created_at,s.updated_at
 FROM daily_sales s JOIN products p ON p.id=s.product_id`;
export function saleFilter(f, alias = 's') {
  const values = [];
  const clauses = [`${alias}.data_origin='actual'`];
  for (const [name, op, column] of [
    ['product_id', '=', 'product_id'],
    ['date_from', '>=', 'sale_date'],
    ['date_to', '<=', 'sale_date'],
  ]) {
    if (f[name]) {
      values.push(f[name]);
      clauses.push(`${alias}.${column} ${op} $${values.length}`);
    }
  }
  return { values, where: clauses.join(' AND ') };
}

export class SalesService {
  constructor(db, config) {
    this.db = db;
    this.config = config;
  }
  async product(id, db = this.db, allowInactive = false) {
    const p = (
      await db.query('SELECT id,name,unit_label,is_active FROM products WHERE id=$1', [id])
    ).rows[0];
    if (!p || (!allowInactive && !p.is_active))
      throw new ApiError('VALIDATION_FAILED', 400, [
        { field: 'product_id', code: p ? 'INACTIVE_PRODUCT' : 'UNKNOWN_PRODUCT' },
      ]);
    return p;
  }
  async duplicate(e, v) {
    if (e.code !== '23505') throw e;
    const old = (
      await this.db.query('SELECT id FROM daily_sales WHERE product_id=$1 AND sale_date=$2', [
        v.product_id,
        v.sale_date,
      ])
    ).rows[0];
    throw new ApiError('DUPLICATE_SALE', 409, [
      { field: 'sale_date', code: 'DUPLICATE_SALE', existing_id: old?.id ?? null },
    ]);
  }
  async get(id, db = this.db) {
    const row = (await db.query(`${SALE_SELECT} WHERE s.id=$1 AND s.data_origin='actual'`, [id]))
      .rows[0];
    if (!row) throw new ApiError('NOT_FOUND', 404);
    return row;
  }
  async list(f) {
    const { values, where } = saleFilter(f);
    const total = Number(
      (await this.db.query(`SELECT count(*) AS n FROM daily_sales s WHERE ${where}`, values))
        .rows[0].n,
    );
    const data = (
      await this.db.query(
        `${SALE_SELECT} WHERE ${where} ORDER BY s.sale_date DESC,s.id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, f.limit, (f.page - 1) * f.limit],
      )
    ).rows;
    return { data, meta: { page: f.page, limit: f.limit, total } };
  }
  async add(raw, userId) {
    const v = validateSale(raw, this.config.timezone);
    await this.product(v.product_id);
    try {
      const result = await this.db.query(
        `INSERT INTO daily_sales(product_id,sale_date,quantity_sold,total_amount,quantity_produced,created_by)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
        [v.product_id, v.sale_date, v.quantity_sold, v.total_amount, v.quantity_produced, userId],
      );
      return await this.get(result.rows[0].id);
    } catch (e) {
      return this.duplicate(e, v);
    }
  }
  async update(id, patch) {
    let value;
    try {
      return await transaction(this.db, async (c) => {
        const old = (
          await c.query(
            "SELECT * FROM daily_sales WHERE id=$1 AND data_origin='actual' FOR UPDATE",
            [id],
          )
        ).rows[0];
        if (!old) throw new ApiError('NOT_FOUND', 404);
        const allowed = Object.fromEntries(
          ['product_id', 'sale_date', 'quantity_sold', 'total_amount', 'quantity_produced'].map(
            (k) => [k, old[k]],
          ),
        );
        value = validateSale({ ...allowed, ...patch }, this.config.timezone);
        await this.product(value.product_id, c, value.product_id === old.product_id);
        await c.query(
          `UPDATE daily_sales SET product_id=$1,sale_date=$2,quantity_sold=$3,total_amount=$4,quantity_produced=$5,is_inferred_zero=false WHERE id=$6`,
          [
            value.product_id,
            value.sale_date,
            value.quantity_sold,
            value.total_amount,
            value.quantity_produced,
            id,
          ],
        );
        return this.get(id, c);
      });
    } catch (e) {
      if (e.code === '23505') return this.duplicate(e, value);
      throw e;
    }
  }
  async remove(id) {
    const result = await this.db.query(
      "DELETE FROM daily_sales WHERE id=$1 AND data_origin='actual' RETURNING id",
      [id],
    );
    if (!result.rowCount) throw new ApiError('NOT_FOUND', 404);
  }
}
