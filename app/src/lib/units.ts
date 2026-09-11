import type { ProductKind } from '@/lib/types';

// Common units for line items. The API accepts any short text, so this list
// can grow without a migration.
export const units: { value: string; label: string; kind: ProductKind }[] = [
  { value: 'pcs', label: 'Pieces (pcs)', kind: 'product' },
  { value: 'box', label: 'Boxes', kind: 'product' },
  { value: 'pack', label: 'Packs', kind: 'product' },
  { value: 'kg', label: 'Kilograms (kg)', kind: 'product' },
  { value: 'g', label: 'Grams (g)', kind: 'product' },
  { value: 'l', label: 'Litres (l)', kind: 'product' },
  { value: 'm', label: 'Metres (m)', kind: 'product' },
  { value: 'm²', label: 'Square metres (m²)', kind: 'product' },
  { value: 'km', label: 'Kilometres (km)', kind: 'service' },
  { value: 'hour', label: 'Hours', kind: 'service' },
  { value: 'day', label: 'Days', kind: 'service' },
  { value: 'week', label: 'Weeks', kind: 'service' },
  { value: 'month', label: 'Months', kind: 'service' },
  { value: 'session', label: 'Sessions', kind: 'service' },
  { value: 'project', label: 'Project (fixed)', kind: 'service' },
];

export const defaultUnit: Record<ProductKind, string> = {
  product: 'pcs',
  service: 'hour',
};
