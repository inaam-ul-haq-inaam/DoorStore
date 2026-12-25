import { firebaseDb } from './firebase';

/**
 * Dynamic categories — Firestore `settings/categories` doc se read hote hain
 * (admin portal inay manage karta hai). Doc na mile ya error ho to
 * DEFAULT_CATEGORIES fallback.
 *
 * NOTE: products category/subcategory by NAME reference karte hain, is liye
 * DEFAULT_CATEGORIES ke names Firestore seed ke names se exact match hote hain.
 */

export interface CategoryDef {
  id: string;
  name: string;
  image_url?: string;
  subcategories?: CategoryDef[];
  /** Admin se hide kiya hua. Undefined = default rule (core categories visible, baqi hidden). */
  hidden?: boolean;
}

/** Filhal buyer app mein sirf ye 3 categories dikhengi. */
export const CORE_CATEGORY_IDS = ['vegetables', 'meat', 'fruits'];

/** Category hidden hai ya nahi — admin toggle ya default rule. */
export function isCategoryHidden(cat: CategoryDef): boolean {
  if (typeof cat.hidden === 'boolean') return cat.hidden;
  return !CORE_CATEGORY_IDS.includes(cat.id);
}

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'vegetables', name: 'Vegetables', subcategories: [] },
  { id: 'fruits', name: 'Fruits', subcategories: [] },
  { id: 'meat', name: 'Meat', subcategories: [] },
  { id: 'dairy-breakfast', name: 'Dairy and Breakfast', subcategories: [] },
  {
    id: 'grocery',
    name: 'Grocery',
    subcategories: [
      { id: 'oil-and-ghee', name: 'Oil and Ghee' },
      { id: 'tea-and-coffee', name: 'Tea and Coffee' },
      { id: 'sweet-dishes-and-essential', name: 'Sweet Dishes and Essential' },
      { id: 'masala-and-essentials', name: 'Masala and Essentials' },
      { id: 'sauce-and-spices', name: 'Sauce and Spices' },
      { id: 'rice-and-flour', name: 'Rice and Flour' },
      { id: 'daal-and-pulses', name: 'Daal and Pulses' },
      { id: 'sugar-and-salt', name: 'Sugar and Salt' },
    ],
  },
  {
    id: 'household-cleaning',
    name: 'Household and Cleaning',
    subcategories: [
      { id: 'floor-and-bathroom-cleaning', name: 'Floor and Bathroom Cleaning' },
      { id: 'dish-washing', name: 'Dish Washing' },
      { id: 'laundry', name: 'Laundry' },
      { id: 'tissue-and-paper', name: 'Tissue and Paper' },
      { id: 'home-essentials-and-pest-control', name: 'Home Essentials and Pest Control' },
    ],
  },
  {
    id: 'personal-care',
    name: 'Personal Care',
    subcategories: [
      { id: 'shampoo-and-hair-care', name: 'Shampoo and Hair Care' },
      { id: 'soap-and-body-wash', name: 'Soap and Body Wash' },
      { id: 'lotion-and-skin-care', name: 'Lotion and Skin Care' },
      { id: 'oral-care', name: 'Oral Care' },
      { id: 'baby-care', name: 'Baby Care' },
    ],
  },
  {
    id: 'baking-items',
    name: 'Baking Items',
    subcategories: [],
  },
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
 * Hardcoded fallback images (app ke andar) — agar Firestore mein kisi
 * category/subcategory ka image_url na ho to circle mein ye image dikhegi.
 * Portal se new image aate hi Firestore wali image prefer hoti hai.
 */
export const FALLBACK_IMAGES: Record<string, string> = {
  cat_all: 'https://images.unsplash.com/photo-1543168256-418811576931?w=200&q=80&auto=format&fit=crop',
  vegetables: 'https://images.unsplash.com/photo-1597362925123-77861d3fbac7?w=200&q=80&auto=format&fit=crop',
  fruits: 'https://images.unsplash.com/photo-1619566636858-adf3ef46400b?w=200&q=80&auto=format&fit=crop',
  meat: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=200&q=80&auto=format&fit=crop',
  'dairy-breakfast': 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=200&q=80&auto=format&fit=crop',
  grocery: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&q=80&auto=format&fit=crop',
  'household-cleaning': 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=200&q=80&auto=format&fit=crop',
  'personal-care': 'https://images.unsplash.com/photo-1571781926291-c477ebfd024b?w=200&q=80&auto=format&fit=crop',
  'baking-items': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200&q=80&auto=format&fit=crop',
  // Cold Drinks & Beverages
  'cold-drinks-beverages': 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=200&q=80&auto=format&fit=crop',
  'cold-drinks': 'https://images.unsplash.com/photo-1550258987-190a2d41a8ba?w=200&q=80&auto=format&fit=crop',
  juices: 'https://images.unsplash.com/photo-1610970881699-44a5587cabec?w=200&q=80&auto=format&fit=crop',
  water: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=200&q=80&auto=format&fit=crop',
  'milk-flavoured-milk': 'https://images.unsplash.com/photo-1559598467-f8b76c8155d0?w=200&q=80&auto=format&fit=crop',
  'traditional-drinks': 'https://images.unsplash.com/photo-1626200419199-391ae4be7a41?w=200&q=80&auto=format&fit=crop',
  // Grocery subs
  'oil-and-ghee': 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=200&q=80&auto=format&fit=crop',
  'tea-and-coffee': 'https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=200&q=80&auto=format&fit=crop',
  'sweet-dishes-and-essential': 'https://images.unsplash.com/photo-1486427944299-d1955d23e34d?w=200&q=80&auto=format&fit=crop',
  'masala-and-essentials': 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=200&q=80&auto=format&fit=crop',
  'sauce-and-spices': 'https://images.unsplash.com/photo-1607532941433-304659e8198a?w=200&q=80&auto=format&fit=crop',
  'rice-and-flour': 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=200&q=80&auto=format&fit=crop',
  'daal-and-pulses': 'https://images.unsplash.com/photo-1596797038530-2c107229654b?w=200&q=80&auto=format&fit=crop',
  'sugar-and-salt': 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?w=200&q=80&auto=format&fit=crop',
  // Household and Cleaning subs
  'floor-and-bathroom-cleaning': 'https://images.unsplash.com/photo-1552321554-5fefe8c9ef14?w=200&q=80&auto=format&fit=crop',
  'dish-washing': 'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=200&q=80&auto=format&fit=crop',
  laundry: 'https://images.unsplash.com/photo-1545173168-9f1947eebb7f?w=200&q=80&auto=format&fit=crop',
  'tissue-and-paper': 'https://images.unsplash.com/photo-1583947581924-860bda6a26df?w=200&q=80&auto=format&fit=crop',
  'home-essentials-and-pest-control': 'https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?w=200&q=80&auto=format&fit=crop',
  // Personal Care subs
  'shampoo-and-hair-care': 'https://images.unsplash.com/photo-1522338140262-f46f5913618a?w=200&q=80&auto=format&fit=crop',
  'soap-and-body-wash': 'https://images.unsplash.com/photo-1600857544200-b2f666a9a2ec?w=200&q=80&auto=format&fit=crop',
  'lotion-and-skin-care': 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=200&q=80&auto=format&fit=crop',
  'oral-care': 'https://images.unsplash.com/photo-1607613009820-a29f7bb81c04?w=200&q=80&auto=format&fit=crop',
  'baby-care': 'https://images.unsplash.com/photo-1519689680058-324335c77eba?w=200&q=80&auto=format&fit=crop',
};

/**
 * Firestore image na ho to hardcoded fallback image lagao (circle khaali na rahe).
 */
function withImages(cats: CategoryDef[]): CategoryDef[] {
  return cats.map(c => ({
    ...c,
    image_url: c.image_url || FALLBACK_IMAGES[c.id],
    hidden: c.hidden,
    subcategories: (c.subcategories ?? []).map(s => ({
      ...s,
      image_url: s.image_url || FALLBACK_IMAGES[s.id],
    })),
  }));
}

/**
 * `settings/categories` subscribe karo. Callback har change pe full
 * CategoryDef[] deta hai (invalid na ho to DEFAULT_CATEGORIES).
 * Returns unsubscribe function.
 */
export function subscribeToCategories(
  onChange: (cats: CategoryDef[]) => void,
  onError?: (error: Error) => void,
): () => void {
  return firebaseDb
    .collection('settings')
    .doc('categories')
    .onSnapshot(
      snapshot => {
        let cats: CategoryDef[] = DEFAULT_CATEGORIES;
        try {
          const data = snapshot.data();
          const main = data?.main;
          if (Array.isArray(main) && main.length > 0) {
            cats = main.map((c: any, i: number) => ({
              id: typeof c?.id === 'string' ? c.id : `cat_${i + 1}`,
              name: typeof c?.name === 'string' ? c.name : `Category ${i + 1}`,
              image_url: typeof c?.image_url === 'string' ? c.image_url : undefined,
              hidden: typeof c?.hidden === 'boolean' ? c.hidden : undefined,
              subcategories: Array.isArray(c?.subcategories)
                ? c.subcategories
                    .filter((s: any) => s && typeof s.name === 'string')
                    .map((s: any, j: number) => ({
                      id: typeof s.id === 'string' ? s.id : `sub_${i + 1}_${j + 1}`,
                      name: s.name,
                      image_url: typeof s.image_url === 'string' ? s.image_url : undefined,
                    }))
                : [],
            }));
          }
        } catch (e) {
          console.warn('categories parse failed, using defaults', e);
          cats = DEFAULT_CATEGORIES;
        }
        onChange(withImages(cats));
      },
      error => {
        console.warn('categories load failed, using defaults', error);
        onError?.(error);
        onChange(withImages(DEFAULT_CATEGORIES));
      },
    );
}
