import { formatOrderItemQuantity } from '../src/utils/itemQuantity';
import {
  formatOrderItemQuantity as portalQty,
  rs,
  fmtDate,
} from '../admin-portal/src/utils/format';
import { buildBillText } from '../admin-portal/src/utils/billText';
import {
  CATEGORY_OPTIONS,
  DEFAULT_CATEGORIES,
  categoryNames,
} from '../admin-portal/src/constants/catalog';

const baseOrder = {
  id: 'ABCDEF123456',
  customer_name: 'Ali Raza',
  customer_phone: '03001234567',
  delivery_address: 'House 12, Street 4, Chung, Lahore, Punjab, Pakistan',
  delivery_fee: 150,
  total_amount: 750,
  distance_km: 3.4,
  created_at: new Date('2026-12-04T10:00:00Z'),
  items: [
    { name: 'Chicken', price: 200, quantity: 3, unit: 'Kg', unit_quantity: 1 },
    { name: 'Tomato', price: 100, quantity: 4, unit: 'Grams', unit_quantity: 250 },
  ],
};

describe('quantity labels', () => {
  test('app and portal formatters agree', () => {
    const cases = [
      { quantity: 4, unit: 'Grams', unit_quantity: 250 },
      { quantity: 2, unit: 'Grams', unit_quantity: 250 },
      { quantity: 1, unit: 'ml', unit_quantity: 1000 },
      { quantity: 3, unit: 'Pack' },
      { quantity: 2, unit: 'KG', unit_quantity: 1 },
      { quantity: 1, unit: '', unit_quantity: 1 },
      { quantity: 1.5, unit: 'Kg', unit_quantity: 1 },
    ];
    cases.forEach((item) => {
      expect(portalQty(item as any)).toBe(formatOrderItemQuantity(item as any));
    });
  });

  test('grams convert to Kg above 1000g', () => {
    expect(formatOrderItemQuantity({ quantity: 4, unit: 'Grams', unit_quantity: 250 })).toBe('1 Kg');
    expect(formatOrderItemQuantity({ quantity: 2, unit: 'Grams', unit_quantity: 250 })).toBe('500 Gram');
  });
});

describe('money/date formatting', () => {
  test('rs rounds and guards garbage', () => {
    expect(rs(1499.6)).toBe('Rs. 1,500');
    expect(rs('abc')).toBe('Rs. 0');
  });
  test('fmtDate handles missing/invalid', () => {
    expect(fmtDate(null)).toBe('-');
    expect(fmtDate('not-a-date')).toBe('-');
  });
});

describe('thermal receipt (58mm, 32 cols)', () => {
  test('no line exceeds 32 columns', () => {
    const lines = buildBillText(baseOrder as any).split('\r\n');
    expect(lines.filter((l) => l.length > 32)).toEqual([]);
  });

  test('a word longer than the width is broken, not overflowed', () => {
    const order = {
      ...baseOrder,
      items: [{ name: 'Supercalifragilisticexpialidociousproductname', price: 10, quantity: 1 }],
    };
    const lines = buildBillText(order as any).split('\r\n');
    expect(lines.filter((l) => l.length > 32)).toEqual([]);
  });

  test('qty line uses pack count x unit price (not total weight x unit price)', () => {
    const text = buildBillText(baseOrder as any);
    const lines = text.split('\r\n');
    const tomatoQty = lines.find((l) => l.includes('4 x 100.00'));
    expect(tomatoQty).toBeDefined();
    expect(tomatoQty).toContain('400.00');
    // total weight alag line par
    expect(lines.some((l) => l.trim() === '(1 Kg)')).toBe(true);
  });

  test('pending delivery fee still prints a total', () => {
    const text = buildBillText({ ...baseOrder, delivery_fee: 'Pending', total_amount: 600 } as any);
    expect(text).toContain('Pending');
    expect(text).toMatch(/TOTAL:\s+Rs\. 600\.00/);
  });

  test('store header comes from the order, not hardcoded Lahore', () => {
    const text = buildBillText({
      ...baseOrder,
      store_city: 'Peshawar',
      store_phone: '03111222333',
    } as any);
    expect(text).toContain('PESHAWAR');
    expect(text).toContain('03111222333');
    expect(text).not.toContain('CHUNG LAHORE');
  });

  test('legacy orders fall back to the old shop header', () => {
    const text = buildBillText(baseOrder as any);
    expect(text).toContain('CHUNG LAHORE');
  });

  test('unicode is replaced with ? for thermal fonts', () => {
    const text = buildBillText({ ...baseOrder, customer_name: 'علی' } as any);
    expect(text).not.toContain('علی');
    expect(text).toContain('?');
  });
});

describe('portal categories', () => {
  test('product-form options come from one source', () => {
    expect(new Set(CATEGORY_OPTIONS)).toEqual(new Set(DEFAULT_CATEGORIES.map((c) => c.name)));
    expect(CATEGORY_OPTIONS.length).toBe(DEFAULT_CATEGORIES.length);
  });

  test('fallback list has the 9 default categories', () => {
    expect(categoryNames(null).length).toBe(9);
  });
});
