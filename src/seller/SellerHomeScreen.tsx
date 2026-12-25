/**
 * SellerHomeScreen — seller dashboard ka Home tab (client mockup).
 *
 * Header: shop name, area, Online toggle, profile button.
 * Stats: Today Total Income + Total Orders Today.
 * Neeche: forwarded order sections ke cards (Accept / Reject / Ready / Send /
 * Call to Order Manager).
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { ScreenLoader } from '../components/ScreenLoader';
import { EmptyState } from '../components/EmptyState';
import { useSeller } from './SellerContext';
import { SectionCard, formatRs } from './SectionCard';

export const SellerHomeScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const {
    seller,
    loading,
    online,
    toggleOnline,
    mySections,
    stats,
    busyKey,
    acceptSection,
    rejectSection,
    markReady,
    sendToManager,
    callOrderManager,
  } = useSeller();

  const shopName = seller?.shop_name || 'My Shop';
  const area = seller?.area || 'No area set';
  const incomeUp = stats.incomePercent >= 0;
  const ordersDiffText =
    stats.ordersDiff > 0
      ? `${stats.ordersDiff} more than yesterday`
      : stats.ordersDiff < 0
        ? `${Math.abs(stats.ordersDiff)} fewer than yesterday`
        : 'Same as yesterday';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: 110 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.shopIcon}>
            <Icon name="storefront" size={24} color="#FFFFFF" />
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.shopName} numberOfLines={1}>
              {shopName}
            </Text>
            <View style={styles.locationRow}>
              <Icon name="location" size={12} color="#16A34A" />
              <Text style={styles.locationText} numberOfLines={1}>
                {' '}
                {area}
              </Text>
              <Icon name="chevron-forward" size={12} color="#16A34A" />
            </View>
          </View>
          <View style={styles.onlineWrap}>
            <Text style={styles.onlineLabel}>Online</Text>
            <Switch
              value={online}
              onValueChange={toggleOnline}
              trackColor={{ false: '#CBD5E1', true: '#16A34A' }}
              thumbColor="#FFFFFF"
              style={{ transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }] }}
            />
          </View>
          <TouchableOpacity
            style={styles.profileBtn}
            onPress={() => navigation.navigate('Profile')}
            activeOpacity={0.8}
          >
            <Icon name="person" size={18} color="#16A34A" />
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: '#E7F8EE' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#D1F2DF' }]}>
              <Icon name="cash-outline" size={16} color="#16A34A" />
            </View>
            <Text style={styles.statTitle}>Today Total Income</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatRs(stats.todayIncome)}
            </Text>
            <View style={styles.trendRow}>
              <Icon
                name={incomeUp ? 'trending-up' : 'trending-down'}
                size={12}
                color={incomeUp ? '#16A34A' : '#DC2626'}
              />
              <Text style={[styles.trendText, { color: incomeUp ? '#16A34A' : '#DC2626' }]}>
                {' '}
                {Math.abs(stats.incomePercent)}% vs yesterday
              </Text>
            </View>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#E8F3FE' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#D3E7FC' }]}>
              <Icon name="bag-handle-outline" size={16} color="#D97706" />
            </View>
            <Text style={styles.statTitle}>Total Orders Today</Text>
            <Text style={styles.statValue}>{stats.todayOrders}</Text>
            <View style={styles.trendRow}>
              <Icon
                name={stats.ordersDiff >= 0 ? 'arrow-up' : 'arrow-down'}
                size={12}
                color={stats.ordersDiff >= 0 ? '#16A34A' : '#DC2626'}
              />
              <Text
                style={[
                  styles.trendText,
                  { color: stats.ordersDiff >= 0 ? '#16A34A' : '#DC2626' },
                ]}
                numberOfLines={1}
              >
                {' '}
                {ordersDiffText}
              </Text>
            </View>
          </View>
        </View>

        {/* Forwarded order sections */}
        {loading ? (
          <View style={styles.loaderWrap}>
            <ScreenLoader />
          </View>
        ) : mySections.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="receipt-outline"
              title="No Orders Yet"
              subtitle="Orders forwarded to you by the Order Manager will appear here."
              iconSize={72}
            />
          </View>
        ) : (
          mySections.map((item) => {
            const key = `${item.order.id}-${item.section.id}`;
            return (
              <SectionCard
                key={key}
                item={item}
                busy={busyKey === key}
                onAccept={() => acceptSection(item)}
                onReject={() => rejectSection(item)}
                onReady={() => markReady(item)}
                onSend={() => sendToManager(item)}
                onCall={callOrderManager}
              />
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  shopIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: { flex: 1, marginLeft: 10, marginRight: 6 },
  shopName: { fontSize: 18, fontWeight: '800', color: colors.textMain },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  locationText: { fontSize: 12, color: '#16A34A', fontWeight: '600', maxWidth: 120 },
  onlineWrap: { flexDirection: 'row', alignItems: 'center', marginRight: 6 },
  onlineLabel: { fontSize: 12, fontWeight: '700', color: colors.textMain, marginRight: 4 },
  profileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  statCard: {
    width: '48.5%',
    borderRadius: 16,
    padding: 13,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statTitle: { fontSize: 11.5, color: '#475569', fontWeight: '600' },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.textMain, marginTop: 4 },
  trendRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  trendText: { fontSize: 10.5, fontWeight: '700', flexShrink: 1 },
  loaderWrap: { paddingTop: 40, minHeight: 220 },
  emptyWrap: { paddingTop: 24, minHeight: 260 },
});
