/**
 * ManagerSetPriceScreen — Order Manager panel ka Set Price tab.
 * Har product ka buy price (purchase) aur sale price set hota hai.
 * Profit = sale − buy (Live Order tab ke stats isi se bante hain).
 */
import React, { useEffect, useMemo, useState, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useManager, ProductTableRow } from './ManagerContext';
import { formatRs } from './format';
import { CachedImage } from '../components/CachedImage';

const PriceRowInner = ({
  product,
  onSave,
}: {
  product: ProductTableRow;
  onSave: (id: string, buy: number, sale: number) => Promise<void>;
}) => {
  const [buy, setBuy] = useState(product.buy > 0 ? String(product.buy) : '');
  const [sale, setSale] = useState(String(product.sale || ''));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBuy(product.buy > 0 ? String(product.buy) : '');
    setSale(String(product.sale || ''));
  }, [product.buy, product.sale]);

  const buyNum = Number(buy);
  const saleNum = Number(sale);
  const validBuy = buy.trim() !== '' && Number.isFinite(buyNum) && buyNum >= 0;
  const validSale = sale.trim() !== '' && Number.isFinite(saleNum) && saleNum >= 0;
  const profit = validBuy && validSale ? saleNum - buyNum : null;
  const dirty = buyNum !== product.buy || saleNum !== product.sale;

  const handleSave = async () => {
    if (!validBuy || !validSale) {
      Alert.alert('Set Price', 'Enter valid buy and sale prices.');
      return;
    }
    setSaving(true);
    try {
      await onSave(product.id, buyNum, saleNum);
      Alert.alert('Saved', `${product.name} price updated.`);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Price was not saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.productRow}>
        {product.image_url ? (
          <CachedImage uri={product.image_url} style={styles.img} />
        ) : (
          <View style={[styles.img, styles.imgFallback]}>
            <Icon name="leaf-outline" size={18} color="#16A34A" />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.name} numberOfLines={1}>
            {product.name}
          </Text>
          <Text style={styles.cat} numberOfLines={1}>
            {product.category || 'General'}
            {product.unit ? ` • ${product.unit_quantity} ${product.unit}` : ''}
          </Text>
        </View>
      </View>

      <View style={styles.inputsRow}>
        <View style={styles.inputBox}>
          <Text style={styles.inputLabel}>Buy (Rs)</Text>
          <TextInput
            style={styles.input}
            value={buy}
            onChangeText={setBuy}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#94A3B8"
          />
        </View>
        <View style={styles.inputBox}>
          <Text style={styles.inputLabel}>Sale (Rs)</Text>
          <TextInput
            style={styles.input}
            value={sale}
            onChangeText={setSale}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#94A3B8"
          />
        </View>
        <View style={styles.profitBox}>
          <Text style={styles.inputLabel}>Profit</Text>
          <Text
            style={[
              styles.profitValue,
              { color: profit !== null && profit < 0 ? '#DC2626' : '#15803D' },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {profit !== null ? formatRs(profit) : '—'}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.saveBtn,
          (!dirty || saving) && styles.saveBtnDisabled,
        ]}
        disabled={!dirty || saving}
        onPress={handleSave}
        activeOpacity={0.85}
      >
        {saving ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <>
            <Icon
              name={dirty ? 'save-outline' : 'checkmark-circle'}
              size={16}
              color={dirty ? '#FFFFFF' : '#15803D'}
            />
            <Text style={[styles.saveText, !dirty && { color: '#15803D' }]}>
              {dirty ? 'Save Price' : 'Saved'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
};

const PriceRow = memo(PriceRowInner);

export const ManagerSetPriceScreen = () => {
  const insets = useSafeAreaInsets();
  const { products, setProductPrice } = useManager();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#16A34A" />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Set Price</Text>
        <Text style={styles.headerSub}>Set buy price and sale price for each product.</Text>
      </View>

      <View style={styles.searchWrap}>
        <Icon name="search" size={17} color="#94A3B8" />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search products…"
          placeholderTextColor="#94A3B8"
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <PriceRow product={item} onSave={setProductPrice} />
        )}
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Icon name="pricetags-outline" size={56} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptySub}>
              Products added by the admin will appear here.
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  headerSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 3 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  scroll: { padding: 16 },
  emptyBox: { alignItems: 'center', paddingVertical: 70 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 6, textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  productRow: { flexDirection: 'row', alignItems: 'center' },
  img: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#F1F5F9' },
  imgFallback: { alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  cat: { fontSize: 11.5, color: '#94A3B8', marginTop: 2 },
  inputsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  inputBox: { flex: 1 },
  inputLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  profitBox: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  profitValue: { fontSize: 14, fontWeight: '900' },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 10,
  },
  saveBtnDisabled: { backgroundColor: '#DCFCE7' },
  saveText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
