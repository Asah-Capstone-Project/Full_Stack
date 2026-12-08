import { PRODUCT_COLORS } from './productColors';

export const PRODUCTS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Banana Strudel',
    shortName: 'Strudel',
    unit_label: 'pcs',
    color: PRODUCT_COLORS.STRUDEL,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Banana Nugget',
    shortName: 'Nugget',
    unit_label: 'pcs',
    color: PRODUCT_COLORS.NUGGET,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Banana Cake',
    shortName: 'Cake',
    unit_label: 'pcs',
    color: PRODUCT_COLORS.CAKE,
  },
];

export function getProductMeta(nameOrId) {
  if (!nameOrId || typeof nameOrId !== 'string') {
    return null;
  }

  const normalized = nameOrId.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  return (
    PRODUCTS.find(
      (product) =>
        product.id.toLowerCase() === normalized ||
        product.name.toLowerCase() === normalized ||
        product.shortName.toLowerCase() === normalized,
    ) || null
  );
}

export function getProductUnit(nameOrId) {
  return getProductMeta(nameOrId)?.unit_label || 'pcs';
}
