import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '@/firebase';
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  addDoc,
  increment,
  query,
  where,
} from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Switch,
  FormControlLabel,
  IconButton,
  CircularProgress,
  MenuItem,
  Card,
  CardMedia,
  CardContent,
  Grid,
  InputAdornment,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Edit from '@mui/icons-material/Edit';
import Delete from '@mui/icons-material/Delete';
import Search from '@mui/icons-material/Search';
import { CATEGORY_OPTIONS, unitsForCategory, CategoryDef, DEFAULT_CATEGORIES } from '@/constants/catalog';
import { rs } from '@/utils/format';
import { uploadImageToCloudinary } from '@/services/cloudinary';
import { doc, onSnapshot as onDocSnapshot } from 'firebase/firestore';

interface ProductDoc {
  id: string;
  name?: string;
  description?: string;
  price_pkr?: number;
  stock_available?: number;
  unit?: string;
  unit_quantity?: number | string;
  category?: string;
  subcategory?: string;
  image_url?: string;
  in_stock?: boolean;
  inStock?: boolean;
  shopkeeper_id?: string;
  created_at?: unknown;
}

interface FormState {
  name: string;
  description: string;
  price: string;
  stock: string;
  unit: string;
  unit_quantity: string;
  category: string;
  subcategory: string;
  imageUrl: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  price: '',
  stock: '',
  unit: 'Kg',
  unit_quantity: '1',
  category: 'Vegetables',
  subcategory: '',
  imageUrl: '',
};

/**
 * InventorySection — mirrors the mobile app's InventoryScreen +
 * AddProductScreen + EditProductScreen: live product list, search,
 * category filter pills, stock stepper, in-stock switch, full
 * add/edit dialog with Cloudinary image upload, delete.
 */
const InventorySection: React.FC<{ userRole: string | null }> = ({ userRole }) => {
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [subFilter, setSubFilter] = useState('All');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [catDefs, setCatDefs] = useState<CategoryDef[] | null>(null);

  // Dynamic categories from settings/categories (fallback: hardcoded defaults).
  useEffect(() => {
    const unsub = onDocSnapshot(
      doc(db, 'settings', 'categories'),
      (snap) => {
        const data = snap.exists() ? (snap.data() as any) : null;
        setCatDefs(Array.isArray(data?.main) ? data.main : null);
      },
      (e) => console.warn('categories snapshot error', e)
    );
    return unsub;
  }, []);

  const categoryList: CategoryDef[] =
    catDefs && catDefs.length ? catDefs : DEFAULT_CATEGORIES;

  useEffect(() => {
    // Admin sees all products; shopkeeper sees only their own (same as the app).
    const q =
      userRole === 'shopkeeper'
        ? query(collection(db, 'products'), where('shopkeeper_id', '==', auth.currentUser?.uid ?? ''))
        : collection(db, 'products');
    const unsub = onSnapshot(
      q,
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (e) => {
        console.warn('products snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, [userRole]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch = !s || (p.name ?? '').toLowerCase().includes(s);
      const matchesCategory = categoryFilter === 'All' || p.category === categoryFilter;
      const matchesSub =
        subFilter === 'All' || (p.subcategory ?? '') === subFilter;
      return matchesSearch && matchesCategory && matchesSub;
    });
  }, [products, search, categoryFilter, subFilter]);

  const selectedCatDef = categoryList.find((c) => c.name === categoryFilter);
  const subsOfFilter = selectedCatDef?.subcategories ?? [];

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (p: ProductDoc) => {
    setEditingId(p.id);
    setForm({
      name: p.name ?? '',
      description: p.description ?? '',
      price: String(p.price_pkr ?? ''),
      stock: String(p.stock_available ?? ''),
      unit: p.unit ?? 'Kg',
      unit_quantity: String(p.unit_quantity ?? '1'),
      category: p.category ?? 'Vegetables',
      subcategory: p.subcategory ?? '',
      imageUrl: p.image_url ?? '',
    });
    setDialogOpen(true);
  };

  const pickImage = async (file: File | undefined | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageToCloudinary(file);
      if (url) setForm((f) => ({ ...f, imageUrl: url }));
      else alert('Image upload failed — using image URL field instead.');
    } catch (e) {
      console.warn('image upload failed', e);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.price) {
      alert('Name and price are required.');
      return;
    }
    setSaving(true);
    try {
      const base = {
        name: form.name.trim(),
        description: form.description.trim(),
        price_pkr: parseFloat(form.price) || 0,
        stock_available: parseInt(form.stock, 10) || 0,
        unit: form.unit,
        unit_quantity: form.unit_quantity || '1',
        category: form.category,
        subcategory: form.subcategory || '',
        image_url: form.imageUrl || '',
      };
      if (editingId) {
        await updateDoc(doc(db, 'products', editingId), {
          ...base,
          updated_at: new Date().toISOString(),
        });
      } else {
        await addDoc(collection(db, 'products'), {
          ...base,
          shopkeeper_id: auth.currentUser?.uid ?? '',
          in_stock: true,
          inStock: true,
          created_at: new Date().toISOString(),
        });
      }
      setDialogOpen(false);
    } catch (e) {
      console.warn('save product failed', e);
      alert('Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (p: ProductDoc, delta: number) => {
    try {
      await updateDoc(doc(db, 'products', p.id), { stock_available: increment(delta) });
    } catch (e) {
      console.warn('stock adjust failed', e);
    }
  };

  const toggleStock = async (p: ProductDoc) => {
    const next = !(p.in_stock ?? p.inStock ?? true);
    try {
      // Both spellings kept in sync exactly like the app does.
      await updateDoc(doc(db, 'products', p.id), { in_stock: next, inStock: next });
    } catch (e) {
      console.warn('stock toggle failed', e);
    }
  };

  const handleDelete = async (p: ProductDoc) => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'products', p.id));
    } catch (e) {
      console.warn('delete failed', e);
    }
  };

  const subsForForm = categoryList.find((c) => c.name === form.category)?.subcategories ?? [];

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 1,
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="h6">Inventory ({filtered.length} products)</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={openAdd}>
          Add Product
        </Button>
      </Box>

      <TextField
        size="small"
        placeholder="Search by name…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 1, minWidth: 260 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Search fontSize="small" />
            </InputAdornment>
          ),
        }}
      />

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
        {['All', ...categoryList.map((c) => c.name)].map((c) => (
          <Chip
            key={c}
            label={c}
            clickable
            color={categoryFilter === c ? 'primary' : 'default'}
            onClick={() => {
              setCategoryFilter(c);
              setSubFilter('All');
            }}
          />
        ))}
      </Box>

      {subsOfFilter.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip size="small" label="All sub" clickable color={subFilter === 'All' ? 'secondary' : 'default'} onClick={() => setSubFilter('All')} />
          {subsOfFilter.map((s) => (
            <Chip
              key={s.id}
              size="small"
              label={s.name}
              clickable
              color={subFilter === s.name ? 'secondary' : 'default'}
              onClick={() => setSubFilter(s.name)}
            />
          ))}
        </Box>
      )}

      {filtered.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No products match.
        </Typography>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((p) => {
            const outOfStock = !(p.in_stock ?? p.inStock ?? true);
            return (
              <Grid item xs={12} sm={6} md={4} key={p.id}>
                <Card elevation={2} sx={{ height: '100%' }}>
                  <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                    {p.image_url ? (
                      <CardMedia
                        component="img"
                        image={p.image_url}
                        alt={p.name ?? ''}
                        sx={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 1, m: 1.5 }}
                      />
                    ) : (
                      <Box
                        sx={{
                          width: 90,
                          height: 90,
                          m: 1.5,
                          borderRadius: 1,
                          bgcolor: 'grey.200',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">
                          No image
                        </Typography>
                      </Box>
                    )}
                    <CardContent sx={{ flex: 1, pb: '0 !important', pt: 2 }}>
                      <Typography variant="subtitle1" noWrap title={p.name}>
                        {p.name ?? 'Unnamed'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {rs(p.price_pkr)} / {String(p.unit_quantity ?? 1)} {p.unit ?? ''}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {p.category ?? '-'}
                        {p.subcategory ? ` › ${p.subcategory}` : ''}
                      </Typography>
                      {outOfStock && (
                        <Chip size="small" color="error" label="Out of Stock" sx={{ ml: 1 }} />
                      )}
                    </CardContent>
                  </Box>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      px: 1.5,
                      pb: 1.5,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <IconButton size="small" onClick={() => adjustStock(p, -1)}>
                        <Typography>−</Typography>
                      </IconButton>
                      <Typography variant="body2" sx={{ minWidth: 28, textAlign: 'center' }}>
                        {p.stock_available ?? 0}
                      </Typography>
                      <IconButton size="small" onClick={() => adjustStock(p, 1)}>
                        <Add fontSize="small" />
                      </IconButton>
                    </Box>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!outOfStock}
                          onChange={() => toggleStock(p)}
                        />
                      }
                      label={<Typography variant="caption">In stock</Typography>}
                    />
                    <Box>
                      <IconButton size="small" onClick={() => openEdit(p)}>
                        <Edit fontSize="small" />
                      </IconButton>
                      <IconButton size="small" color="error" onClick={() => handleDelete(p)}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Add / Edit product dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Product' : 'Add Product'}</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Product name"
            fullWidth
            margin="normal"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <TextField
            label="Description"
            fullWidth
            margin="normal"
            multiline
            minRows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField
              label="Price (Rs.)"
              type="number"
              fullWidth
              margin="normal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
            />
            <TextField
              label="Stock"
              type="number"
              fullWidth
              margin="normal"
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
            />
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField
              select
              label="Category"
              fullWidth
              margin="normal"
              value={categoryList.some((c) => c.name === form.category) ? form.category : ''}
              onChange={(e) => {
                const category = e.target.value;
                const def = categoryList.find((c) => c.name === category);
                const units = unitsForCategory(category);
                setForm((f) => ({
                  ...f,
                  category,
                  subcategory: '',
                  unit: units.includes(f.unit) ? f.unit : units[0],
                }));
              }}
            >
              {categoryList.map((c) => (
                <MenuItem key={c.id} value={c.name}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Unit"
              fullWidth
              margin="normal"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            >
              {(unitsForCategory(form.category).includes(form.unit)
                ? unitsForCategory(form.category)
                : [form.unit, ...unitsForCategory(form.category)]
              ).map((u) => (
                <MenuItem key={u} value={u}>
                  {u}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Unit qty"
              type="number"
              fullWidth
              margin="normal"
              value={form.unit_quantity}
              onChange={(e) => setForm({ ...form, unit_quantity: e.target.value })}
              helperText="e.g. 250 Gram pack = 250"
            />
          </Box>
          {subsForForm.length > 0 && (
            <TextField
              select
              label="Subcategory"
              fullWidth
              margin="normal"
              value={subsForForm.some((s) => s.name === form.subcategory) ? form.subcategory : ''}
              onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
              helperText={`${form.category} ki subcategory (optional)`}
            >
              <MenuItem value="">— None —</MenuItem>
              {subsForForm.map((s) => (
                <MenuItem key={s.id} value={s.name}>
                  {s.name}
                </MenuItem>
              ))}
            </TextField>
          )}
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            {form.imageUrl && (
              <Box
                component="img"
                src={form.imageUrl}
                alt="preview"
                sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 1 }}
              />
            )}
            <Button variant="outlined" component="label" sx={{ mt: 2 }}>
              {uploading ? 'Uploading…' : 'Upload image'}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => pickImage(e.target.files?.[0])}
              />
            </Button>
            <TextField
              label="…or paste image URL"
              fullWidth
              margin="normal"
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving || uploading}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default InventorySection;
