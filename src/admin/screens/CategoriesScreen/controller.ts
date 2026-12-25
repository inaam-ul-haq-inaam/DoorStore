import { useState } from 'react';
import { Alert } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { firebaseDb } from '../../../services/firebase';
import { uploadImageToCloudinary } from '../../../services/cloudinary';
import { useCategories } from '../../../hooks/useCategories';
import { CategoryDef, isCategoryHidden, CORE_CATEGORY_IDS } from '../../../services/categories';

/**
 * CategoriesScreen controller — Firestore `settings/categories` manage karta
 * hai (portal ke CategoriesSection ke equivalent): main category + subcategory
 * add/edit/delete + circular image upload (Cloudinary).
 *
 * Ye changes buyer app ko live milte hain — koi app update zaroori nahi.
 */

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

interface FormMode {
  type: 'main' | 'sub';
  editingId: string | null;
  parentId: string | null;
}

const MAIN: FormMode = { type: 'main', editingId: null, parentId: null };

export const useCategoriesController = () => {
  const { categories, loading } = useCategories();

  const [modalVisible, setModalVisible] = useState(false);
  const [mode, setMode] = useState<FormMode>(MAIN);
  const [name, setName] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setName('');
    setImageUri(null);
    setImageBase64(null);
  };

  // --- Dialog openers ---

  const openAddMain = () => {
    setMode(MAIN);
    resetForm();
    setModalVisible(true);
  };

  const openEditMain = (c: CategoryDef) => {
    setMode({ type: 'main', editingId: c.id, parentId: null });
    setName(c.name);
    setImageUri(c.image_url ?? null);
    setImageBase64(null);
    setModalVisible(true);
  };

  const openAddSub = (parent: CategoryDef) => {
    setMode({ type: 'sub', editingId: null, parentId: parent.id });
    resetForm();
    setModalVisible(true);
  };

  const openEditSub = (parent: CategoryDef, sub: CategoryDef) => {
    setMode({ type: 'sub', editingId: sub.id, parentId: parent.id });
    setName(sub.name);
    setImageUri(sub.image_url ?? null);
    setImageBase64(null);
    setModalVisible(true);
  };

  // --- Image pick (portal jaisa: Cloudinary upload) ---

  const handleImagePick = () => {
    launchImageLibrary(
      { mediaType: 'photo', quality: 0.6, includeBase64: true },
      response => {
        if (response.didCancel) return;
        if (response.errorMessage) {
          Alert.alert('Error', response.errorMessage);
          return;
        }
        if (response.assets && response.assets.length > 0) {
          setImageUri(response.assets[0].uri || null);
          setImageBase64(response.assets[0].base64 || null);
        }
      },
    );
  };

  // --- Firestore persist (settings/categories, merge) ---

  const persist = async (next: CategoryDef[]): Promise<boolean> => {
    try {
      await firebaseDb
        .collection('settings')
        .doc('categories')
        .set(
          { main: next, updated_at: new Date().toISOString() },
          { merge: true },
        );
      return true;
    } catch (e: any) {
      console.warn('categories save failed', e);
      Alert.alert('Error', e?.message || 'Could not save categories.');
      return false;
    }
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Validation', 'Please enter a name.');
      return;
    }
    if (saving) return;
    setSaving(true);

    try {
      let uploadedUrl: string | undefined;
      if (imageBase64) {
        uploadedUrl = (await uploadImageToCloudinary(imageBase64)) || undefined;
        if (!uploadedUrl) throw new Error('Image upload failed. Please try again.');
      }

      const list = categories;

      if (mode.type === 'main') {
        const id = mode.editingId ?? slugify(trimmed);
        if (
          !mode.editingId &&
          list.some(c => c.id === id || c.name.toLowerCase() === trimmed.toLowerCase())
        ) {
          Alert.alert('Exists', 'This category already exists.');
          return;
        }
        const existing = list.find(c => c.id === id);
        const entry: CategoryDef = {
          id,
          name: trimmed,
          image_url: uploadedUrl ?? (mode.editingId ? existing?.image_url : undefined),
          subcategories: existing?.subcategories ?? [],
          hidden: existing?.hidden,
        };
        const next = mode.editingId
          ? list.map(c => (c.id === id ? entry : c))
          : [...list, entry];
        if (await persist(next)) setModalVisible(false);
      } else {
        const parent = list.find(c => c.id === mode.parentId);
        if (!parent) return;
        const subs = parent.subcategories ?? [];
        const id = mode.editingId ?? slugify(trimmed);
        if (
          !mode.editingId &&
          subs.some(s => s.id === id || s.name.toLowerCase() === trimmed.toLowerCase())
        ) {
          Alert.alert('Exists', 'This subcategory already exists.');
          return;
        }
        const existingSub = subs.find(s => s.id === id);
        const entry: CategoryDef = {
          id,
          name: trimmed,
          image_url:
            uploadedUrl ?? (mode.editingId ? existingSub?.image_url : undefined),
        };
        const nextSubs = mode.editingId
          ? subs.map(s => (s.id === id ? entry : s))
          : [...subs, entry];
        const next = list.map(c =>
          c.id === parent.id ? { ...c, subcategories: nextSubs } : c,
        );
        if (await persist(next)) setModalVisible(false);
      }
    } catch (e: any) {
      console.warn('categories save failed', e);
      Alert.alert('Error', e?.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  // --- Deletes ---

  const handleDeleteMain = (c: CategoryDef) => {
    const subCount = c.subcategories?.length ?? 0;
    Alert.alert(
      'Delete Category',
      `Delete "${c.name}"${subCount ? ` and its ${subCount} subcategories` : ''}? Products in this category will remain but won't show under it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await persist(categories.filter(x => x.id !== c.id));
          },
        },
      ],
    );
  };

  const handleDeleteSub = (parent: CategoryDef, sub: CategoryDef) => {
    Alert.alert('Delete Subcategory', `Delete "${sub.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const next = categories.map(c =>
            c.id === parent.id
              ? {
                  ...c,
                  subcategories: (c.subcategories ?? []).filter(s => s.id !== sub.id),
                }
              : c,
          );
          await persist(next);
        },
      },
    ]);
  };

  const modalTitle =
    mode.type === 'main'
      ? mode.editingId
        ? 'Edit Category'
        : 'Add Category'
      : mode.editingId
        ? 'Edit Subcategory'
        : 'Add Subcategory';

  const handleToggleHide = async (c: CategoryDef) => {
    const flipped = categories.map(x =>
      x.id === c.id
        ? { ...x, hidden: !isCategoryHidden(x) }
        : x,
    );
    await persist(flipped);
  };

  return {
    categories,
    loading,
    modalVisible,
    setModalVisible,
    modalTitle,
    name,
    setName,
    imageUri,
    saving,
    openAddMain,
    openEditMain,
    openAddSub,
    openEditSub,
    handleImagePick,
    handleSave,
    handleDeleteMain,
    handleDeleteSub,
    handleToggleHide,
  };
};
