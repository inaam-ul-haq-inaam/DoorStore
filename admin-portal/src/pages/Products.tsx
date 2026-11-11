import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { collection, doc, getDocs, deleteDoc, addDoc, updateDoc } from 'firebase/firestore';
import {
  Container,
  Paper,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  CircularProgress,
} from '@mui/material';
import { Edit, Delete } from '@mui/icons-material';

interface Product {
  id?: string;
  name: string;
  price: number;
  stock: number;
}

const Products: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [current, setCurrent] = useState<Partial<Product>>({ name: '', price: 0, stock: 0 });

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const col = collection(db, 'products');
      const snapshot = await getDocs(col);
      const list: Product[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<Product, 'id'>;
        list.push({ id: docSnap.id, ...data });
      });
      setProducts(list);
    } catch (e) {
      console.warn('Failed to load products', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleOpen = (product?: Product) => {
    if (product) {
      setEditMode(true);
      setCurrent(product);
    } else {
      setEditMode(false);
      setCurrent({ name: '', price: 0, stock: 0 });
    }
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const handleSave = async () => {
    const { name = '', price = 0, stock = 0, id } = current as Product;
    if (!name) return;
    try {
      if (editMode && id) {
        await updateDoc(doc(db, 'products', id), { name, price, stock });
      } else {
        await addDoc(collection(db, 'products'), { name, price, stock });
      }
      await fetchProducts();
      handleClose();
    } catch (e) {
      console.warn('Save failed', e);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      await deleteDoc(doc(db, 'products', id));
      await fetchProducts();
    } catch (e) {
      console.warn('Delete failed', e);
    }
  };

  if (loading) {
    return (
      <Container sx={{ mt: 4, textAlign: 'center' }}>
        <CircularProgress />
      </Container>
    );
  }

  return (
    <Container sx={{ mt: 4 }}>
      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography variant="h5" gutterBottom>
          Products
        </Typography>
        <Button variant="contained" color="primary" onClick={() => handleOpen()} sx={{ mb: 2 }}>
          Add Product
        </Button>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Price</TableCell>
              <TableCell>Stock</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {products.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.name}</TableCell>
                <TableCell>${p.price.toFixed(2)}</TableCell>
                <TableCell>{p.stock}</TableCell>
                <TableCell align="right">
                  <IconButton onClick={() => handleOpen(p)} size="small" aria-label="edit">
                    <Edit fontSize="small" />
                  </IconButton>
                  <IconButton onClick={() => p.id && handleDelete(p.id)} size="small" aria-label="delete">
                    <Delete fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* Add / Edit Dialog */}
      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle>{editMode ? 'Edit Product' : 'Add Product'}</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Name"
            fullWidth
            margin="normal"
            value={current.name ?? ''}
            onChange={(e) => setCurrent({ ...current, name: e.target.value })}
          />
          <TextField
            label="Price"
            type="number"
            fullWidth
            margin="normal"
            value={current.price ?? 0}
            onChange={(e) => setCurrent({ ...current, price: parseFloat(e.target.value) })}
          />
          <TextField
            label="Stock"
            type="number"
            fullWidth
            margin="normal"
            value={current.stock ?? 0}
            onChange={(e) => setCurrent({ ...current, stock: parseInt(e.target.value, 10) })}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button onClick={handleSave} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default Products;
