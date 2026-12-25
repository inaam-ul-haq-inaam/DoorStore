/**
 * SellerProfileScreen — seller ki shop details, online toggle, Order Manager
 * call, password change aur logout.
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { useSeller } from './SellerContext';

export const SellerProfileScreen = () => {
  const insets = useSafeAreaInsets();
  const {
    seller,
    online,
    toggleOnline,
    managerPhone,
    callOrderManager,
    changePassword,
    logout,
  } = useSeller();
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const handleSavePassword = async () => {
    setPwBusy(true);
    try {
      await changePassword(newPw);
      Alert.alert('Done', 'Password changed.');
      setNewPw('');
      setPwOpen(false);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Password was not changed.');
    } finally {
      setPwBusy(false);
    }
  };

  const infoRow = (icon: string, label: string, value: string) => (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Icon name={icon as any} size={17} color="#16A34A" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value || '—'}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Text style={styles.headerSub}>Shop and account details</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.shopCard}>
          <View style={styles.shopAvatar}>
            <Icon name="storefront" size={26} color="#FFFFFF" />
          </View>
          <Text style={styles.shopName}>{seller?.shop_name || 'My Shop'}</Text>
          <Text style={styles.shopOwner}>{seller?.name || 'Shopkeeper'}</Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusText}>{online ? 'Online — receiving orders' : 'Offline'}</Text>
            <Switch
              value={online}
              onValueChange={toggleOnline}
              trackColor={{ false: '#CBD5E1', true: '#16A34A' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        <View style={styles.card}>
          {infoRow('call-outline', 'WhatsApp Number', seller?.phone || '')}
          {infoRow('location-outline', 'Area', seller?.area || '')}
          {infoRow('map-outline', 'Address', seller?.address || '')}
          {infoRow('pricetags-outline', 'Category', seller?.category || '')}
        </View>

        <TouchableOpacity style={styles.managerBtn} onPress={callOrderManager} activeOpacity={0.85}>
          <Icon name="call" size={18} color="#FFFFFF" />
          <Text style={styles.managerBtnText}>  Call to Order Manager</Text>
        </TouchableOpacity>
        <Text style={styles.managerNote}>
          {managerPhone
            ? 'Call goes to Order Manager, NOT to Customer.'
            : 'Order Manager number is not set. Ask admin to add the store phone.'}
        </Text>

        <TouchableOpacity style={styles.rowBtn} onPress={() => setPwOpen(true)} activeOpacity={0.8}>
          <Icon name="lock-closed-outline" size={19} color={colors.textMain} />
          <Text style={styles.rowBtnText}>Change Password</Text>
          <Icon name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout} activeOpacity={0.8}>
          <Icon name="log-out-outline" size={19} color="#DC2626" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={pwOpen} transparent animationType="fade" onRequestClose={() => setPwOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Password</Text>
            <TextInput
              style={styles.input}
              value={newPw}
              onChangeText={setNewPw}
              placeholder="New password (at least 6 characters)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSavePassword}
              disabled={pwBusy}
            >
              {pwBusy ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.saveButtonText}>Save Password</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setPwOpen(false)}
              disabled={pwBusy}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingBottom: 6 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.textMain },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  scroll: { paddingHorizontal: 16, paddingTop: 12 },
  shopCard: {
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
  shopAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  shopName: { fontSize: 18, fontWeight: '800', color: colors.textMain },
  shopOwner: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusText: { fontSize: 12, fontWeight: '700', color: '#166534', marginRight: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    marginTop: 12,
    elevation: 1,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  infoLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  infoValue: { fontSize: 14, color: colors.textMain, fontWeight: '700', marginTop: 2 },
  managerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 14,
  },
  managerBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  managerNote: { fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
  rowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 15,
    marginTop: 14,
  },
  rowBtnText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textMain, marginLeft: 10 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    padding: 15,
    marginTop: 12,
  },
  logoutText: { fontSize: 15, fontWeight: '800', color: '#DC2626', marginLeft: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.l,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radiusLarge,
    padding: spacing.xl,
    width: '100%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: spacing.l,
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.textMain,
  },
  saveButton: {
    backgroundColor: colors.primaryDark,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonText: { color: colors.surface, fontWeight: 'bold', fontSize: 16 },
  cancelButton: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
});
