/**
 * ManagerHomeScreen — Order Manager panel ka "Live Order" tab (client mockup).
 *
 * Header: Door Store - Order Manager, welcome line, Live pill, profile button.
 * Stats: Total Sale / Total Purchase / Total Profit (this month).
 * Product Table: Buy / Sale / Profit per product.
 * Order Status: New / Accepted / On The Way / Delivered — tap par orders list.
 */
import React, { useState, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  StatusBar,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useManager, OrderBucket, ProductTableRow } from './ManagerContext';
import { formatRs } from './format';
import { ManagerOrdersScreen } from './ManagerOrdersScreen';
import { ScreenLoader } from '../components/ScreenLoader';
import { CachedImage } from '../components/CachedImage';

export const ManagerHomeScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const {
    managerName,
    managerPhone,
    loading,
    counts,
    stats,
    products,
    logout,
  } = useManager();
  const [bucket, setBucket] = useState<OrderBucket | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showProductTable, setShowProductTable] = useState(true);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: 110 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            <Icon name="storefront" size={24} color="#FFFFFF" />
          </View>
          <View style={styles.headerTitles}>
            <Text style={styles.brandName}>Door Store</Text>
            <Text style={styles.brandRole}>- Order Manager</Text>
          </View>
          <TouchableOpacity
            style={styles.profileCircle}
            activeOpacity={0.8}
            onPress={() => setProfileOpen(true)}
          >
            <Icon name="person" size={23} color="#F59E0B" />
            <View style={styles.liveDot} />
          </TouchableOpacity>
        </View>

        <View style={styles.welcomeRow}>
          <Text style={styles.welcomeText} numberOfLines={1}>
            Welcome back, {managerName}
          </Text>
          <View style={styles.livePill}>
            <Icon name="notifications" size={13} color="#F59E0B" />
            <Text style={styles.livePillText}>Live</Text>
          </View>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: '#F0FDF4' }]}>
            <View style={styles.statTop}>
              <View style={[styles.statIcon, { backgroundColor: '#DCFCE7' }]}>
                <Icon name="cash-outline" size={16} color="#16A34A" />
              </View>
              <Icon name="trending-up" size={20} color="#22C55E" />
            </View>
            <Text style={styles.statTitle}>Total Sale</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatRs(stats.totalSale)}
            </Text>
            <View style={[styles.trendPill, { backgroundColor: '#DCFCE7' }]}>
              <Text style={[styles.trendText, { color: '#15803D' }]}>↑ This Month</Text>
            </View>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#FFF7ED' }]}>
            <View style={styles.statTop}>
              <View style={[styles.statIcon, { backgroundColor: '#FFEDD5' }]}>
                <Icon name="cart-outline" size={16} color="#EA580C" />
              </View>
              <Icon name="trending-up" size={20} color="#FB923C" />
            </View>
            <Text style={styles.statTitle}>Total Purchase</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatRs(stats.totalPurchase)}
            </Text>
            <View style={[styles.trendPill, { backgroundColor: '#FFEDD5' }]}>
              <Text style={[styles.trendText, { color: '#C2410C' }]}>↑ This Month</Text>
            </View>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#16A34A' }]}>
            <View style={styles.statTop}>
              <View style={[styles.statIcon, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
                <Icon name="stats-chart" size={16} color="#FFFFFF" />
              </View>
              <Icon name="trending-up" size={20} color="rgba(255,255,255,0.85)" />
            </View>
            <Text style={[styles.statTitle, { color: 'rgba(255,255,255,0.9)' }]}>
              Total Profit
            </Text>
            <Text style={[styles.statValue, { color: '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatRs(stats.totalProfit)}
            </Text>
            <View style={[styles.trendPill, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <Text style={[styles.trendText, { color: '#FFFFFF' }]}>↑ This Month</Text>
            </View>
          </View>
        </View>

        {/* Product Table */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <TouchableOpacity
              style={styles.titleWrap}
              activeOpacity={0.8}
              onPress={() => setShowProductTable(v => !v)}
            >
              <View style={[styles.titleBar, { backgroundColor: '#22C55E' }]} />
              <Text style={styles.cardTitle}>Product Table</Text>
              <Icon
                name={showProductTable ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#64748B"
                style={{ marginLeft: 6 }}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.allProductsChip}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Set Price')}
            >
              <Icon name="grid-outline" size={13} color="#15803D" />
              <Text style={styles.allProductsText}> All Products</Text>
            </TouchableOpacity>
          </View>

          {showProductTable && (
            <>
          <View style={styles.tableHead}>
            <Text style={[styles.th, styles.colProduct]}>Product</Text>
            <Text style={[styles.th, styles.colNum]}>Buy</Text>
            <Text style={[styles.th, styles.colNum]}>Sale</Text>
            <Text style={[styles.th, styles.colProfit]}>Profit</Text>
          </View>

          {products.length === 0 ? (
            <Text style={styles.emptyTable}>No products yet.</Text>
          ) : (
            <FlatList
              data={products}
              keyExtractor={(p) => p.id}
              renderItem={({ item }) => <ProductRow product={item} />}
              style={{ maxHeight: 320 }}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              removeClippedSubviews
            />
          )}
            </>
          )}
        </View>

        {/* Order Status */}
        <View style={styles.statusHeader}>
          <View style={styles.titleWrap}>
            <View style={[styles.titleBar, { backgroundColor: '#F59E0B' }]} />
            <Text style={styles.cardTitle}>Order Status</Text>
          </View>
          <Text style={styles.todayText}>Today  ›</Text>
        </View>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ScreenLoader />
          </View>
        ) : (
          <View style={styles.statusGrid}>
            <StatusCard
              title="New Order"
              count={counts.new}
              icon="bag-add-outline"
              bg="#F0FDF4"
              iconBg="#DCFCE7"
              iconColor="#16A34A"
              countColor="#16A34A"
              onPress={() => setBucket('new')}
            />
            <StatusCard
              title="Accepted Order"
              count={counts.accepted}
              icon="checkmark-circle-outline"
              bg="#EFF6FF"
              iconBg="#DBEAFE"
              iconColor="#2563EB"
              countColor="#2563EB"
              onPress={() => setBucket('accepted')}
            />
            <StatusCard
              title="Order On The Way"
              count={counts.onTheWay}
              icon="car-outline"
              bg="#FFF7ED"
              iconBg="#FFEDD5"
              iconColor="#EA580C"
              countColor="#F59E0B"
              onPress={() => setBucket('onTheWay')}
            />
            <StatusCard
              title="Delivered"
              count={counts.delivered}
              icon="bag-check-outline"
              bg="#F0FDF4"
              iconBg="#DCFCE7"
              iconColor="#16A34A"
              countColor="#16A34A"
              onPress={() => setBucket('delivered')}
            />
          </View>
        )}
      </ScrollView>

      <ManagerOrdersScreen
        visible={!!bucket}
        bucket={bucket}
        onClose={() => setBucket(null)}
      />

      {/* Profile / logout modal */}
      <Modal
        visible={profileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.profileCard}>
            <View style={styles.profileAvatar}>
              <Icon name="person" size={30} color="#16A34A" />
            </View>
            <Text style={styles.profileName}>{managerName}</Text>
            <Text style={styles.profileRole}>Order Manager</Text>
            {!!managerPhone && <Text style={styles.profilePhone}>{managerPhone}</Text>}
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                setProfileOpen(false);
                logout();
              }}
            >
              <Icon name="log-out-outline" size={18} color="#FFFFFF" />
              <Text style={styles.logoutText}> Logout</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setProfileOpen(false)}
            >
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const ProductRow = memo(({ product }: { product: ProductTableRow }) => (
  <View style={styles.tableRow}>
    <View style={styles.colProduct}>
      {product.image_url ? (
        <CachedImage uri={product.image_url} style={styles.productImg} />
      ) : (
        <View style={[styles.productImg, styles.productImgFallback]}>
          <Icon name="leaf-outline" size={16} color="#16A34A" />
        </View>
      )}
      <View style={{ flex: 1, marginLeft: 8 }}>
        <Text style={styles.productName} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={styles.productCat} numberOfLines={1}>
          {product.category || 'General'}
        </Text>
      </View>
    </View>
    <Text style={[styles.td, styles.colNum]}>{product.buy > 0 ? product.buy : '—'}</Text>
    <Text style={[styles.td, styles.colNum]}>{product.sale}</Text>
    <View style={styles.colProfit}>
      <View style={styles.profitPill}>
        <Text style={styles.profitText}>
          {product.buy > 0 ? product.profit : '—'}
        </Text>
      </View>
    </View>
  </View>
));

const StatusCard = ({
  title,
  count,
  icon,
  bg,
  iconBg,
  iconColor,
  countColor,
  onPress,
}: {
  title: string;
  count: number;
  icon: string;
  bg: string;
  iconBg: string;
  iconColor: string;
  countColor: string;
  onPress: () => void;
}) => (
  <TouchableOpacity
    style={[styles.statusCard, { backgroundColor: bg }]}
    activeOpacity={0.8}
    onPress={onPress}
  >
    <View style={[styles.statusIcon, { backgroundColor: iconBg }]}>
      <Icon name={icon} size={20} color={iconColor} />
    </View>
    <Text style={styles.statusTitle}>{title}</Text>
    <View style={styles.statusBottom}>
      <Text style={[styles.statusCount, { color: countColor }]}>{count}</Text>
      <Icon name="chevron-forward" size={18} color="#94A3B8" />
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: { flex: 1, marginLeft: 10 },
  brandName: { fontSize: 20, fontWeight: '900', color: '#16A34A', letterSpacing: 0.2 },
  brandRole: { fontSize: 13.5, fontWeight: '800', color: '#F59E0B', marginTop: 1 },
  profileCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: '#FDBA74',
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    right: 1,
    bottom: 2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  welcomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 14,
  },
  welcomeText: { fontSize: 12.5, color: '#64748B', fontWeight: '600', flex: 1 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  livePillText: { fontSize: 11.5, fontWeight: '800', color: '#15803D', marginLeft: 4 },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    padding: 10,
    minHeight: 128,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTitle: { fontSize: 10.5, color: '#475569', fontWeight: '700' },
  statValue: { fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 4 },
  trendPill: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginTop: 8,
  },
  trendText: { fontSize: 9, fontWeight: '800' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleWrap: { flexDirection: 'row', alignItems: 'center' },
  titleBar: { width: 4, height: 18, borderRadius: 2, marginRight: 8 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  allProductsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  allProductsText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  th: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  colProduct: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  colNum: { width: 40, textAlign: 'center' },
  colProfit: { width: 54, alignItems: 'center' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  productImg: { width: 34, height: 34, borderRadius: 8, backgroundColor: '#F1F5F9' },
  productImgFallback: { alignItems: 'center', justifyContent: 'center' },
  productName: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  productCat: { fontSize: 10, color: '#94A3B8', marginTop: 1 },
  td: { fontSize: 12, fontWeight: '700', color: '#334155' },
  profitPill: {
    backgroundColor: '#DCFCE7',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    minWidth: 38,
    alignItems: 'center',
  },
  profitText: { fontSize: 11.5, fontWeight: '800', color: '#15803D' },
  emptyTable: { fontSize: 13, color: '#94A3B8', textAlign: 'center', paddingVertical: 16 },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  todayText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  loaderWrap: { paddingVertical: 30, minHeight: 160 },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  statusCard: {
    width: '48.5%',
    borderRadius: 16,
    padding: 12,
    minHeight: 118,
  },
  statusIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statusTitle: { fontSize: 12.5, fontWeight: '700', color: '#1E293B' },
  statusBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  statusCount: { fontSize: 24, fontWeight: '900' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  profileName: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  profileRole: { fontSize: 12.5, color: '#16A34A', fontWeight: '700', marginTop: 2 },
  profilePhone: { fontSize: 13, color: '#64748B', marginTop: 4 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 12,
    width: '100%',
    marginTop: 18,
  },
  logoutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  closeBtn: { paddingVertical: 10, marginTop: 4 },
  closeText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
});
