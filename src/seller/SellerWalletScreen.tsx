/**
 * SellerWalletScreen — seller ki income: today, last 7 days, total aur
 * ready/completed sections ki payout list.
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { EmptyState } from '../components/EmptyState';
import { useSeller, toDate } from './SellerContext';
import { formatRs } from './SectionCard';

export const SellerWalletScreen = () => {
  const insets = useSafeAreaInsets();
  const { loading, stats, weekIncome, totalIncome, earnedSections } = useSeller();

  const dateText = (value: any) => {
    const d = toDate(value);
    if (!d) return '';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  const timeText = (value: any) => {
    const d = toDate(value);
    if (!d) return '';
    return d
      .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
      .replace(/\s/g, ' ');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Wallet</Text>
        <Text style={styles.headerSub}>Your earned income from ready orders</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.totalCard}>
          <View style={styles.totalIcon}>
            <Icon name="wallet" size={22} color="#16A34A" />
          </View>
          <Text style={styles.totalLabel}>Total Income</Text>
          <Text style={styles.totalValue}>{formatRs(totalIncome)}</Text>
        </View>

        <View style={styles.row}>
          <View style={[styles.smallCard, { backgroundColor: '#E7F8EE' }]}>
            <Text style={styles.smallLabel}>Today</Text>
            <Text style={styles.smallValue}>{formatRs(stats.todayIncome)}</Text>
          </View>
          <View style={[styles.smallCard, { backgroundColor: '#E8F3FE' }]}>
            <Text style={styles.smallLabel}>Last 7 Days</Text>
            <Text style={styles.smallValue}>{formatRs(weekIncome)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Payout History</Text>

        {loading ? null : earnedSections.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="wallet-outline"
              title="No Payouts Yet"
              subtitle="Ready and completed orders will show here."
              iconSize={64}
            />
          </View>
        ) : (
          earnedSections.map((m) => {
            const at = m.section.ready_at || m.order.created_at;
            return (
              <View key={`${m.order.id}-${m.section.id}`} style={styles.payoutRow}>
                <View style={styles.payoutIcon}>
                  <Icon name="cube-outline" size={18} color="#16A34A" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.payoutTitle} numberOfLines={1}>
                    Order #{String(m.order.id).slice(0, 8).toUpperCase()} · {m.section.label}
                  </Text>
                  <Text style={styles.payoutDate}>
                    {dateText(at)} {timeText(at) ? `· ${timeText(at)}` : ''}
                  </Text>
                </View>
                <Text style={styles.payoutAmount}>{formatRs(m.section.subtotal)}</Text>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingBottom: 6 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.textMain },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  scroll: { paddingHorizontal: 16, paddingTop: 12 },
  totalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  totalIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  totalLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  totalValue: { fontSize: 28, fontWeight: '800', color: colors.textMain, marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  smallCard: { width: '48.5%', borderRadius: 14, padding: 14 },
  smallLabel: { fontSize: 12, color: '#475569', fontWeight: '600' },
  smallValue: { fontSize: 18, fontWeight: '800', color: colors.textMain, marginTop: 4 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textMain,
    marginTop: 20,
    marginBottom: 10,
  },
  emptyWrap: { minHeight: 200 },
  payoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  payoutIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payoutTitle: { fontSize: 14, fontWeight: '700', color: colors.textMain },
  payoutDate: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  payoutAmount: { fontSize: 14, fontWeight: '800', color: '#16A34A', marginLeft: 8 },
});
