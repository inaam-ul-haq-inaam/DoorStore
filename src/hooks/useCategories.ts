import { useEffect, useState } from 'react';
import { subscribeToCategories, CategoryDef, DEFAULT_CATEGORIES } from '../services/categories';

/**
 * Dynamic categories hook — Firestore `settings/categories` live subscription.
 * Admin screens (Add/Edit product, Inventory filter, Categories manager) isi
 * se categories + subcategories lete hain. Fallback: DEFAULT_CATEGORIES.
 */
export const useCategories = () => {
  const [categories, setCategories] = useState<CategoryDef[]>(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeToCategories(
      cats => {
        setCategories(cats);
        setLoading(false);
      },
      () => setLoading(false),
    );
    return unsubscribe;
  }, []);

  return { categories, loading };
};
