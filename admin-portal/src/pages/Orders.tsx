import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { collection, doc, getDocs, updateDoc, Timestamp } from 'firebase/firestore';
import {
  Container,
  Paper,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from '@mui/material';

interface Order {
  id: string;
  status: string;
  amount: number;
  deliveryCharges?: number;
  createdAt?: Timestamp;
  [key: string]: any;
}

const STATUS_OPTIONS = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

const Orders: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newCharge, setNewCharge] = useState<string>('');

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const col = collection(db, 'orders');
      const snapshot = await getDocs(col);
      const list: Order[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<Order, 'id'>;
        list.push({ id: docSnap.id, ...data });
      });
      setOrders(list);
    } catch (e) {
      console.warn('Failed to load orders', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), { status: newStatus });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
    } catch (e) {
      console.warn('Failed to update status', e);
    }
  };

  const openDiscountDialog = (orderId: string, currentCharge?: number) => {
    setSelectedOrderId(orderId);
    setNewCharge(currentCharge !== undefined ? String(currentCharge) : '');
    setDialogOpen(true);
  };

  const closeDiscountDialog = () => {
    setDialogOpen(false);
    setSelectedOrderId(null);
    setNewCharge('');
  };

  const applyDiscount = async () => {
    if (!selectedOrderId) return;
    const chargeNum = parseFloat(newCharge);
    if (isNaN(chargeNum)) {
      console.warn('Invalid charge value');
      return;
    }
    try {
      await updateDoc(doc(db, 'orders', selectedOrderId), {
        deliveryCharges: chargeNum,
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === selectedOrderId ? { ...o, deliveryCharges: chargeNum } : o))
      );
    } catch (e) {
      console.warn('Failed to update delivery charge', e);
    } finally {
      closeDiscountDialog();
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
          Orders
        </Typography>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Order ID</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Delivery</TableCell>
              <TableCell>Created</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Discount</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell>{order.id.slice(0, 8)}...</TableCell>
                <TableCell>{order.amount != null ? `$${order.amount.toFixed(2)}` : '-'}
                </TableCell>
                <TableCell>{order.deliveryCharges != null ? `$${order.deliveryCharges.toFixed(2)}` : '0.00'}</TableCell>
                <TableCell>
                  {order.createdAt ? new Date(order.createdAt.toDate()).toLocaleString() : '-'}
                </TableCell>
                <TableCell>
                  <FormControl variant="standard" size="small">
                    <InputLabel id={`status-${order.id}`}>Status</InputLabel>
                    <Select
                      labelId={`status-${order.id}`}
                      value={order.status || ''}
                      onChange={(e) =>
                        handleStatusChange(order.id, e.target.value as string)
                      }
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <MenuItem key={opt} value={opt}>
                          {opt}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </TableCell>
                <TableCell>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => openDiscountDialog(order.id, order.deliveryCharges)}
                  >
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      {/* Discount Dialog */}
      <Dialog open={dialogOpen} onClose={closeDiscountDialog} maxWidth="xs" fullWidth>
        <DialogTitle>Edit Delivery Charge</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Delivery Charge"
            type="number"
            fullWidth
            margin="normal"
            value={newCharge}
            onChange={(e) => setNewCharge(e.target.value)}
            helperText="Set to 0 for free delivery"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDiscountDialog}>Cancel</Button>
          <Button onClick={applyDiscount} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default Orders;
