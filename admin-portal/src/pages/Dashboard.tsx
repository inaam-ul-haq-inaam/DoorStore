import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { collection, getDocs, query, where, getCountFromServer } from 'firebase/firestore';
import { Grid, Container, Paper, Typography, CircularProgress } from '@mui/material';
import StatCard from '@/components/StatCard';

interface Stats {
  totalOrders: number;
  pendingOrders: number;
  totalSales: number; // in whatever currency
  lowStock: number;
}

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        // Total orders count
        const ordersCol = collection(db, 'orders');
        const totalSnap = await getCountFromServer(ordersCol);
        const totalOrders = totalSnap.data().count;

        // Pending orders (status == 'pending')
        const pendingQuery = query(ordersCol, where('status', '==', 'pending'));
        const pendingSnap = await getCountFromServer(pendingQuery);
        const pendingOrders = pendingSnap.data().count;

        // Total sales – sum of order.amount (assuming number field)
        const ordersSnapshot = await getDocs(ordersCol);
        let totalSales = 0;
        ordersSnapshot.forEach((doc) => {
          const data = doc.data() as any;
          if (typeof data.amount === 'number') totalSales += data.amount;
        });

        // Low stock – products where stock < threshold (e.g., 5)
        const productsCol = collection(db, 'products');
        const lowStockQuery = query(productsCol, where('stock', '<', 5));
        const lowStockSnap = await getCountFromServer(lowStockQuery);
        const lowStock = lowStockSnap.data().count;

        setStats({ totalOrders, pendingOrders, totalSales, lowStock });
      } catch (e) {
        console.warn('Failed to fetch dashboard stats', e);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return (
      <Container sx={{ mt: 4, textAlign: 'center' }}>
        <CircularProgress />
      </Container>
    );
  }

  if (!stats) {
    return (
      <Container sx={{ mt: 4 }}>
        <Typography variant="h6" color="error">
          Unable to load stats.
        </Typography>
      </Container>
    );
  }

  return (
    <Container sx={{ mt: 4 }}>
      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography variant="h5" gutterBottom>
          Dashboard
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={3}>
            <StatCard title="Total Orders" value={stats.totalOrders.toString()} />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatCard title="Pending Orders" value={stats.pendingOrders.toString()} />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatCard title="Total Sales" value={`$${stats.totalSales.toFixed(2)}`} />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatCard title="Low Stock Items" value={stats.lowStock.toString()} />
          </Grid>
        </Grid>
      </Paper>
    </Container>
  );
};

export default Dashboard;
