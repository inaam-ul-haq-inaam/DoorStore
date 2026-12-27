import React, { useEffect, useRef, useState } from 'react';
import { db, auth } from '@/firebase';
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import {
  AppBar,
  Toolbar,
  Typography,
  Tabs,
  Tab,
  Box,
  Container,
  Avatar,
  Button,
  Chip,
  IconButton,
  Badge,
} from '@mui/material';
import Logout from '@mui/icons-material/Logout';
import Notifications from '@mui/icons-material/Notifications';
import OverviewSection from '@/components/admin/OverviewSection';
import OrdersSection from '@/components/admin/OrdersSection';
import InventorySection from '@/components/admin/InventorySection';
import CategoriesSection from '@/components/admin/CategoriesSection';
import CustomersSection from '@/components/admin/CustomersSection';
import CitiesSection from '@/components/admin/CitiesSection';
import ReviewsSection from '@/components/admin/ReviewsSection';
import DeliverySection from '@/components/admin/DeliverySection';
import MessagesSection from '@/components/admin/MessagesSection';
import SellersSection from '@/components/admin/SellersSection';
import ShopkeeperPanel from '@/components/admin/ShopkeeperPanel';
import ResetRequestsSection from '@/components/admin/ResetRequestsSection';
import {
  requestNotificationPermission,
  showNewOrderAlert,
} from '@/services/webNotification';
import { useStoreScope } from '@/hooks/useStoreScope';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'orders', label: 'Orders' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'categories', label: 'Categories' },
  { key: 'customers', label: 'Customers' },
  { key: 'cities', label: 'Cities' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'messages', label: 'Messages' },
  { key: 'sellers', label: 'Shopkeepers' },
  { key: 'resetRequests', label: 'Reset Requests' },
];

/**
 * AdminPage — the entire admin portal on ONE page. Every section mirrors a
 * screen from the mobile app's admin drawer:
 *   Overview  -> DashboardScreen (stats, rating, store toggle)
 *   Orders    -> OrdersScreen/OrderDetailsScreen
 *   Inventory -> InventoryScreen/AddProductScreen/EditProductScreen
 *   Customers -> UsersListScreen/UserDetailsScreen
 *   Reviews   -> AdminReviewsScreen
 *   Delivery  -> DeliverySettingsScreen/ShopLocationModal
 *   Messages  -> InboxScreen/AdminChatScreen
 */
const AdminPage: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [unseenIncoming, setUnseenIncoming] = useState(0);
  const seenIncomingIds = useRef<Set<string> | null>(null);
  // Incoming-order bell/notification bhi sirf apne store ke orders par.
  const { storeId, ready: scopeReady } = useStoreScope();

  // Browser notification permission portal khulte hi maango.
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Live incoming orders: pehli snapshot ko "seen" maano, uske baad har
  // nayi incoming order par bell badge + browser notification + ding.
  useEffect(() => {
    if (!scopeReady) return undefined;
    const filters = [where('status', '==', 'incoming')];
    if (storeId) filters.push(where('store_id', '==', storeId));
    const unsub = onSnapshot(
      query(collection(db, 'orders'), ...filters),
      (snap) => {
        const ids = new Set<string>();
        let freshCount = 0;
        // Holder object — TS closure ke andar `let` ko narrow nahi karta.
        const freshHolder: { item: { id: string; name?: string } | null } = { item: null };
        snap.forEach((d) => {
          ids.add(d.id);
          if (seenIncomingIds.current && !seenIncomingIds.current.has(d.id)) {
            freshCount += 1;
            if (!freshHolder.item) {
              freshHolder.item = { id: d.id, name: (d.data() as any).customer_name };
            }
          }
        });
        if (seenIncomingIds.current === null) {
          // Initial load — sab existing incoming orders seen gine hain.
          seenIncomingIds.current = ids;
          return;
        }
        seenIncomingIds.current = ids;
        const firstFresh: { id: string; name?: string } | null = freshHolder.item;
        if (freshCount > 0) {
          setUnseenIncoming((prev) => prev + freshCount);
          showNewOrderAlert(
            'New Order Received!',
            firstFresh
              ? `New order from ${firstFresh.name ?? 'a customer'} — open Orders to accept.`
              : 'A buyer just placed a new order.',
            firstFresh?.id
          );
        }
      },
      (e) => console.warn('incoming orders snapshot error', e)
    );
    return unsub;
  }, [storeId, scopeReady]);

  // Notification click ya kisi aur jagah se "goto-orders" event aaye to
  // Orders tab khol do.
  useEffect(() => {
    const goto = () => {
      setTab('orders');
      setUnseenIncoming(0);
    };
    window.addEventListener('goto-orders', goto);
    return () => window.removeEventListener('goto-orders', goto);
  }, []);

  const openOrdersTab = () => {
    setTab('orders');
    setUnseenIncoming(0);
  };

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return undefined;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as any) : null;
        setUserRole(data?.role ?? null);
        setUserName(data?.full_name ?? '');
      },
      (e) => console.warn('profile snapshot error', e)
    );
    return unsub;
  }, []);

  const handleLogout = async () => {
    await auth.signOut();
    navigate('/login');
  };

  const renderSection = () => {
    switch (tab) {
      case 'overview':
        return <OverviewSection onGoTo={setTab} />;
      case 'orders':
        return <OrdersSection />;
      case 'inventory':
        return <InventorySection userRole={userRole} />;
      case 'categories':
        return <CategoriesSection />;
      case 'customers':
        return <CustomersSection userRole={userRole} />;
      case 'cities':
        return <CitiesSection />;
      case 'reviews':
        return <ReviewsSection />;
      case 'delivery':
        return <DeliverySection />;
      case 'messages':
        return <MessagesSection />;
      case 'sellers':
        return <SellersSection />;
      case 'resetRequests':
        return <ResetRequestsSection />;
      default:
        return null;
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'grey.100' }}>
      <AppBar position="sticky" color="primary">
        <Toolbar sx={{ gap: 2 }}>
          <Typography variant="h6" noWrap>
            DoorStore Admin
          </Typography>
          <Chip
            size="small"
            color="secondary"
            label={userRole ? (userRole === 'admin' ? 'Admin' : 'Shopkeeper') : '…'}
          />
          <Box sx={{ flex: 1 }} />
          <IconButton
            color="inherit"
            onClick={openOrdersTab}
            title={`${unseenIncoming} new order(s)`}
          >
            <Badge badgeContent={unseenIncoming} color="error">
              <Notifications />
            </Badge>
          </IconButton>
          {userName && <Typography variant="body2">{userName}</Typography>}
          <Avatar sx={{ width: 32, height: 32, fontSize: 14 }}>
            {(userName || '?').charAt(0).toUpperCase()}
          </Avatar>
          <Button color="inherit" startIcon={<Logout />} onClick={handleLogout}>
            Logout
          </Button>
        </Toolbar>
        {userRole !== 'shopkeeper' && (
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ bgcolor: 'primary.dark' }}
            TabIndicatorProps={{ sx: { height: 3 } }}
          >
            {TABS.map((t) => (
              <Tab key={t.key} value={t.key} label={t.label} sx={{ color: '#fff' }} />
            ))}
          </Tabs>
        )}
      </AppBar>

      <Container sx={{ py: 3 }} maxWidth="lg">
        {userRole === 'shopkeeper' ? <ShopkeeperPanel /> : renderSection()}
      </Container>
    </Box>
  );
};

export default AdminPage;
