export const up = (pgm) => {
  pgm.createTable('products', {
    id: { type: 'VARCHAR(50)', primaryKey: true },
    name: { type: 'VARCHAR(100)', notNull: true },
    created_at: { type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('NOW()') },
  });
  // Nama produk unik tanpa membedakan huruf besar dan kecil
  pgm.sql('CREATE UNIQUE INDEX products_name_lower_unique ON products (LOWER(name))');
};

export const down = (pgm) => {
  pgm.dropTable('products');
};
