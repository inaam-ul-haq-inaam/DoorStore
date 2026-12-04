import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Button,
  Avatar,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  IconButton,
  Chip,
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Edit from '@mui/icons-material/Edit';
import Delete from '@mui/icons-material/Delete';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { CategoryDef, DEFAULT_CATEGORIES, slugify } from '@/constants/catalog';
import { uploadImageToCloudinary } from '@/services/cloudinary';

/**
 * CategoriesSection — dynamic category manager.
 *
 * Categories + subcategories + circular images Firestore ke
 * `settings/categories` doc mein store hote hain. Mobile app (ek dafa
 * dynamic update ke baad) isi doc se categories read karegi — is liye
 * yahan kiya gaya har change app update ke baghair live ho jata hai.
 */

interface FormState {
  name: string;
  imageUrl: string;
}

const EMPTY: FormState = { name: '', imageUrl: '' };

const CategoriesSection: React.FC = () => {
  const [cats, setCats] = useState<CategoryDef[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // main category dialog
  const [mainOpen, setMainOpen] = useState(false);
  const [editingMainId, setEditingMainId] = useState<string | null>(null);
  const [mainForm, setMainForm] = useState<FormState>(EMPTY);

  // subcategory dialog
  const [subOpen, setSubOpen] = useState(false);
  const [parentCat, setParentCat] = useState<CategoryDef | null>(null);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subForm, setSubForm] = useState<FormState>(EMPTY);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'categories'),
      (snap) => {
        const data = snap.exists() ? (snap.data() as any) : null;
        setCats(Array.isArray(data?.main) ? data.main : null);
        setLoading(false);
      },
      (e) => {
        console.warn('categories snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const list = cats ?? DEFAULT_CATEGORIES;

  const persist = async (next: CategoryDef[]) => {
    setSaving(true);
    setError(null);
    try {
      await setDoc(doc(db, 'settings', 'categories'), { main: next, updated_at: new Date().toISOString() }, { merge: true });
    } catch (e: any) {
      console.warn('categories save failed', e);
      setError(e?.message ?? 'Save failed — Firestore rules may block settings writes.');
    } finally {
      setSaving(false);
    }
  };

  const pickImage = async (file: File | undefined | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageToCloudinary(file);
      if (url) setMainForm((f) => ({ ...f, imageUrl: url }));
      else setError('Image upload failed — paste URL instead.');
    } catch (e) {
      console.warn('upload failed', e);
    } finally {
      setUploading(false);
    }
  };

  const pickSubImage = async (file: File | undefined | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageToCloudinary(file);
      if (url) setSubForm((f) => ({ ...f, imageUrl: url }));
      else setError('Image upload failed — paste URL instead.');
    } catch (e) {
      console.warn('upload failed', e);
    } finally {
      setUploading(false);
    }
  };

  // --- Main category CRUD ---

  const openAddMain = () => {
    setEditingMainId(null);
    setMainForm(EMPTY);
    setMainOpen(true);
  };

  const openEditMain = (c: CategoryDef) => {
    setEditingMainId(c.id);
    setMainForm({ name: c.name, imageUrl: c.image_url ?? '' });
    setMainOpen(true);
  };

  const saveMain = async () => {
    const name = mainForm.name.trim();
    if (!name) {
      alert('Category name required.');
      return;
    }
    const id = editingMainId ?? slugify(name);
    if (!editingMainId && list.some((c) => c.id === id || c.name.toLowerCase() === name.toLowerCase())) {
      alert('This category already exists.');
      return;
    }
    const entry: CategoryDef = {
      id,
      name,
      image_url: mainForm.imageUrl || undefined,
      subcategories: list.find((c) => c.id === id)?.subcategories ?? [],
    };
    const next = editingMainId
      ? list.map((c) => (c.id === id ? entry : c))
      : [...list, entry];
    await persist(next);
    if (!error) setMainOpen(false);
  };

  const deleteMain = async (c: CategoryDef) => {
    const subs = c.subcategories?.length ?? 0;
    if (!window.confirm(
      `Delete category "${c.name}"${subs ? ` aur iski ${subs} subcategories` : ''}? Products isi category mein reh jayenge — unki re-categorization baad mein karni paregi.`
    )) return;
    await persist(list.filter((x) => x.id !== c.id));
  };

  // --- Subcategory CRUD ---

  const openAddSub = (parent: CategoryDef) => {
    setParentCat(parent);
    setEditingSubId(null);
    setSubForm(EMPTY);
    setSubOpen(true);
  };

  const openEditSub = (parent: CategoryDef, sub: CategoryDef) => {
    setParentCat(parent);
    setEditingSubId(sub.id);
    setSubForm({ name: sub.name, imageUrl: sub.image_url ?? '' });
    setSubOpen(true);
  };

  const saveSub = async () => {
    if (!parentCat) return;
    const name = subForm.name.trim();
    if (!name) {
      alert('Subcategory name required.');
      return;
    }
    const id = editingSubId ?? slugify(name);
    const parent = list.find((c) => c.id === parentCat.id);
    if (!parent) return;
    const subs = parent.subcategories ?? [];
    if (!editingSubId && subs.some((s) => s.id === id || s.name.toLowerCase() === name.toLowerCase())) {
      alert('This subcategory already exists.');
      return;
    }
    const entry: CategoryDef = { id, name, image_url: subForm.imageUrl || undefined };
    const nextSubs = editingSubId ? subs.map((s) => (s.id === id ? entry : s)) : [...subs, entry];
    const next = list.map((c) => (c.id === parent.id ? { ...c, subcategories: nextSubs } : c));
    await persist(next);
    if (!error) setSubOpen(false);
  };

  const deleteSub = async (parent: CategoryDef, sub: CategoryDef) => {
    if (!window.confirm(`Delete subcategory "${sub.name}"?`)) return;
    const next = list.map((c) =>
      c.id === parent.id
        ? { ...c, subcategories: (c.subcategories ?? []).filter((s) => s.id !== sub.id) }
        : c
    );
    await persist(next);
  };

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  const imageField = (
    value: string,
    onText: (v: string) => void,
    onPick: (f: File | undefined | null) => void,
    uploadingNow: boolean
  ) => (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      {value ? (
        <Box
          component="img"
          src={value}
          alt="preview"
          sx={{ width: 48, height: 48, objectFit: 'cover', borderRadius: '50%' }}
        />
      ) : (
        <Avatar sx={{ width: 48, height: 48 }}>?</Avatar>
      )}
      <Button variant="outlined" component="label" size="small">
        {uploadingNow ? 'Uploading…' : 'Image'}
        <input type="file" accept="image/*" hidden onChange={(e) => onPick(e.target.files?.[0])} />
      </Button>
      <TextField
        label="…or image URL"
        size="small"
        fullWidth
        value={value}
        onChange={(e) => onText(e.target.value)}
      />
    </Box>
  );

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6">Categories ({list.length})</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={openAddMain} disabled={saving}>
          Add Category
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 2 }}>
        Ye categories mobile app ko dynamic update milne ke baad yahin se read hongi — abhi
        product dialogs aur filters isay use kar rahe hain. Subcategories wahan dikhengi
        jahan defined hain (Grocery, Household & Cleaning, Personal Care).
      </Alert>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {list.map((c) => {
        const subs = c.subcategories ?? [];
        return (
          <Accordion key={c.id} elevation={2} sx={{ mb: 1 }}>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%' }}>
                {c.image_url ? (
                  <Box
                    component="img"
                    src={c.image_url}
                    alt={c.name}
                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: '50%' }}
                  />
                ) : (
                  <Avatar sx={{ width: 40, height: 40, fontSize: 14 }}>
                    {c.name.charAt(0)}
                  </Avatar>
                )}
                <Typography sx={{ flex: 1 }}>{c.name}</Typography>
                {subs.length > 0 && (
                  <Chip size="small" label={`${subs.length} subcategories`} />
                )}
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                <Button size="small" startIcon={<Edit />} onClick={() => openEditMain(c)}>
                  Edit
                </Button>
                <Button
                  size="small"
                  color="error"
                  startIcon={<Delete />}
                  onClick={() => deleteMain(c)}
                >
                  Delete
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => openAddSub(c)}
                >
                  Add Subcategory
                </Button>
              </Box>

              {subs.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No subcategories yet.
                </Typography>
              ) : (
                subs.map((s) => (
                  <Box
                    key={s.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 0.75,
                      borderBottom: '1px dashed #eee',
                    }}
                  >
                    {s.image_url ? (
                      <Box
                        component="img"
                        src={s.image_url}
                        alt={s.name}
                        sx={{ width: 36, height: 36, objectFit: 'cover', borderRadius: '50%' }}
                      />
                    ) : (
                      <Avatar sx={{ width: 36, height: 36, fontSize: 12 }}>
                        {s.name.charAt(0)}
                      </Avatar>
                    )}
                    <Typography variant="body2" sx={{ flex: 1 }}>
                      {s.name}
                    </Typography>
                    <IconButton size="small" onClick={() => openEditSub(c, s)}>
                      <Edit fontSize="small" />
                    </IconButton>
                    <IconButton size="small" color="error" onClick={() => deleteSub(c, s)}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Box>
                ))
              )}
            </AccordionDetails>
          </Accordion>
        );
      })}

      {/* Main category dialog */}
      <Dialog open={mainOpen} onClose={() => setMainOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editingMainId ? 'Edit Category' : 'Add Category'}</DialogTitle>
        <DialogContent dividers>
          <TextField
            autoFocus
            label="Category name"
            fullWidth
            margin="normal"
            value={mainForm.name}
            onChange={(e) => setMainForm({ ...mainForm, name: e.target.value })}
          />
          <Box sx={{ mt: 1 }}>
            {imageField(
              mainForm.imageUrl,
              (v) => setMainForm((f) => ({ ...f, imageUrl: v })),
              pickImage,
              uploading
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMainOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveMain} disabled={saving || uploading}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Subcategory dialog */}
      <Dialog open={subOpen} onClose={() => setSubOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {editingSubId ? 'Edit Subcategory' : 'Add Subcategory'}
          {parentCat ? ` — ${parentCat.name}` : ''}
        </DialogTitle>
        <DialogContent dividers>
          <TextField
            autoFocus
            label="Subcategory name"
            fullWidth
            margin="normal"
            value={subForm.name}
            onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
          />
          <Box sx={{ mt: 1 }}>
            {imageField(
              subForm.imageUrl,
              (v) => setSubForm((f) => ({ ...f, imageUrl: v })),
              pickSubImage,
              uploading
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSubOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveSub} disabled={saving || uploading}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CategoriesSection;
