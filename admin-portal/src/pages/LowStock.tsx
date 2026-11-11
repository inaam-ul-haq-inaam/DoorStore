import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { collection, getDocs, doc, updateDoc, increment } from 'firebase/firestore';
import {
  Container,
  Paper,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TextField,
  Button,
  CircularProgress,
} from '@mui/material';

interface Product {
  id: string;
  name: string;
  stock: number;
}

const LowStock: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [restockValues, setRestockValues] = useState<Record<string, number>>({});

  const fetchLowStock = async () => {
    setLoading(true);
    try {
      const col = collection(db, 'products');
      const snapshot = await getDocs(col);
      const low: Product[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as any;
        if (typeof data.stock === 'number' && data.stock < 5) {
          low.push({ id: docSnap.id, name: data.name, stock: data.stock });
        }
      });
      setProducts(low);
    } catch (e) {
      console.warn('Failed to load low‑stock products', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLowStock();
  }, []);

  const handleRestockChange = (id: string, value: string) => {
    const num = parseInt(value, 10);
    setRestockValues((prev) => ({ ...prev, [id]: isNaN(num) ? 0 : num }));
  };

  const handleRestock = async (id: string) => {
    const add = restockValues[id] || 0;
    if (add <= 0) return;
    const prodRef = doc(db, 'products', id);
    try {
      await updateDoc(prodRef, {
        stock: increment(add),
      });
      // Re‑fetch list
      await fetchLowStock();
    } catch (e) {
      console.warn('Restock failed', e);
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
          Low Stock Products
        </Typography>
        {products.length === 0 ? (
          <Typography>No low‑stock items.</Typography>
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Current Stock</TableCell>
                <TableCell>Restock Amount</TableCell>
                <TableCell>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell>{p.stock}</TableCell>
                  <TableCell>
                    <TextField
                      type="number"
                      size="small"
                      value={restockValues[p.id] ?? ''}
                      onChange={(e) => handleRestockChange(p.id, e.target.value)}
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="contained"
                      size="small"
                      onClick={() => handleRestock(p.id)}
                    >
                      Restock
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>
    </Container>
  );
};

export default LowStock;
