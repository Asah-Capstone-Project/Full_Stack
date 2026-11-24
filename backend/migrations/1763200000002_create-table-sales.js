export const up = (pgm) => {
  // Lima kolom data UMKM ditambah waste yang dihitung otomatis oleh database
  pgm.sql(`
    CREATE TABLE sales (
      id VARCHAR(50) PRIMARY KEY,
      sale_date DATE NOT NULL,
      product_id VARCHAR(50) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      quantity_sold INTEGER NOT NULL CHECK (quantity_sold >= 0),
      total_price BIGINT NOT NULL CHECK (total_price >= 0),
      quantity_produced INTEGER NOT NULL CHECK (quantity_produced >= 0),
      waste INTEGER GENERATED ALWAYS AS (quantity_produced - quantity_sold) STORED,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT sales_date_product_unique UNIQUE (sale_date, product_id),
      CONSTRAINT sales_sold_not_over_produced CHECK (quantity_sold <= quantity_produced)
    )
  `);
};

export const down = (pgm) => {
  pgm.dropTable('sales');
};
