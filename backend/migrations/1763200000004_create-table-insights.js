export const up = (pgm) => {
  // Hanya satu baris: ringkasan temuan Data Science yang terbaru
  pgm.createTable('insights', {
    id: { type: 'INTEGER', primaryKey: true, check: 'id = 1' },
    content: { type: 'JSONB', notNull: true },
    updated_at: { type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('NOW()') },
  });
};

export const down = (pgm) => {
  pgm.dropTable('insights');
};
