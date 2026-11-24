export const up = (pgm) => {
  pgm.createTable('predictions', {
    id: { type: 'VARCHAR(50)', primaryKey: true },
    target_date: { type: 'DATE', notNull: true },
    explanation: { type: 'TEXT', notNull: true },
    // 'ai' = dari layanan AI, 'template' = penjelasan cadangan
    explanation_source: { type: 'VARCHAR(20)', notNull: true, check: "explanation_source IN ('ai', 'template')" },
    model_version: { type: 'VARCHAR(100)' },
    created_at: { type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('NOW()') },
  });
  pgm.createIndex('predictions', ['target_date', 'created_at']);

  pgm.createTable('prediction_items', {
    id: { type: 'VARCHAR(50)', primaryKey: true },
    prediction_id: { type: 'VARCHAR(50)', notNull: true, references: 'predictions', onDelete: 'CASCADE' },
    product_id: { type: 'VARCHAR(50)', notNull: true, references: 'products', onDelete: 'RESTRICT' },
    predicted_demand: { type: 'INTEGER', notNull: true, check: 'predicted_demand >= 0' },
    recommended_production: { type: 'INTEGER', notNull: true, check: 'recommended_production >= 0' },
  });
  pgm.addConstraint('prediction_items', 'prediction_items_unique', { unique: ['prediction_id', 'product_id'] });
};

export const down = (pgm) => {
  pgm.dropTable('prediction_items');
  pgm.dropTable('predictions');
};
