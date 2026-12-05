/**
 * Shared catalog constants — mirrored from the mobile app's
 * src/constants/productCategories.ts so both stay in sync.
 */

/**
 * Per-category unit options. Keys product form ke category names
 * (DEFAULT_CATEGORIES) se match karte hain; legacy names bhi rakhe hain taake
 * purane products ki form na toote.
 */
const CATEGORY_UNITS: Record<string, string[]> = {
  Grocery: ['KG', 'Gram', 'Liter', 'Pack', 'Dozen'],
  'Grocery Items': ['KG', 'Gram', 'Liter', 'Pack', 'Dozen'],
  'Household and Cleaning': ['Piece', 'Pack', 'Bottle'],
  'Washing & Cleaning': ['Piece', 'Pack', 'Bottle'],
  'Personal Care': ['Piece', 'Pack', 'Bottle'],
  'Spices & Masala': ['Pack', 'Box', 'Gram'],
  'Cold Drinks & Beverages': ['Bottle', 'Pack', 'Liter', 'ml'],
};

const DEFAULT_UNITS = ['Kg', 'Grams', 'Dozen', 'Pcs', 'Pack', 'Litre', 'ml'];

export function unitsForCategory(category?: string): string[] {
  return (category && CATEGORY_UNITS[category]) || DEFAULT_UNITS;
}

/** Order status values exactly as stored in Firestore orders.status */
export const ORDER_STATUSES = [
  'incoming',
  'pending',
  'on_delivery',
  'completed',
  'cancelled',
] as const;

export const STATUS_LABELS: Record<string, string> = {
  incoming: 'Incoming',
  pending: 'Accepted',
  on_delivery: 'On Delivery',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Roles allowed into the admin portal (same as app's AdminNavigator). */
export const ADMIN_ROLES = ['admin', 'shopkeeper'];

// ---------------------------------------------------------------------------
// Dynamic category system — stored in Firestore settings/categories.
// Products reference categories/subcategories by NAME (matches existing data).
// ---------------------------------------------------------------------------

export interface CategoryDef {
  id: string;
  name: string;
  image_url?: string;
  subcategories?: CategoryDef[];
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 8 main categories per client's final list. Subcategories aayengi written list se. */
export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'vegetables', name: 'Vegetables' },
  { id: 'fruits', name: 'Fruits' },
  { id: 'meat', name: 'Meat' },
  { id: 'dairy-breakfast', name: 'Dairy and Breakfast' },
  { id: 'grocery', name: 'Grocery', subcategories: [] },
  { id: 'household-cleaning', name: 'Household and Cleaning', subcategories: [] },
  { id: 'personal-care', name: 'Personal Care', subcategories: [] },
  { id: 'baking-items', name: 'Baking Items' },
  {
    id: 'cold-drinks-beverages',
    name: 'Cold Drinks & Beverages',
    subcategories: [
      { id: 'cold-drinks', name: 'Cold Drinks' },
      { id: 'juices', name: 'Juices' },
      { id: 'water', name: 'Water' },
      { id: 'milk-flavoured-milk', name: 'Milk & Flavoured Milk' },
      { id: 'traditional-drinks', name: 'Traditional Drinks' },
    ],
  },
];

/**
 * Product form ke category options — SINGLE source: DEFAULT_CATEGORIES.
 * Pehle yahan ek alag 6-item legacy list thi, is liye naye category (jaise
 * "Dairy and Breakfast") ka product purane filter me nahi milta tha.
 */
export const CATEGORY_OPTIONS = DEFAULT_CATEGORIES.map((c) => c.name);

/** settings/categories se aayi defs, warna hardcoded fallback. */
export function categoryNames(defs: CategoryDef[] | null): string[] {
  const list = defs && defs.length ? defs : DEFAULT_CATEGORIES;
  return list.map((c) => c.name);
}

export function findCategory(defs: CategoryDef[] | null, name: string): CategoryDef | undefined {
  const list = defs && defs.length ? defs : DEFAULT_CATEGORIES;
  return list.find((c) => c.name === name);
}
