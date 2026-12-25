import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  TextInput,
  ScrollView,
  Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useSellersController, CATEGORY_OPTIONS } from './controller';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { EmptyState } from '../../../components/EmptyState';
import { whatsAppLink, type Seller } from '../../../services/sellers';

export const SellersScreen = () => {
  const {
    sellers,
    loading,
    modalVisible,
    editing,
    form,
    saving,
    fetchingLocation,
    openAdd,
    openEdit,
    closeModal,
    updateForm,
    handleUseCurrentLocation,
    handleSave,
    handleToggleActive,
  } = useSellersController();

  const categoryLabel = (id: string) =>
    CATEGORY_OPTIONS.find((c) => c.id === id)?.label || id;

  const renderItem = ({ item }: { item: Seller }) => (
    <TouchableOpacity style={styles.row} onPress={() => openEdit(item)} activeOpacity={0.7}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{item.shop_name}</Text>
        <Text style={styles.sub}>
          {item.name} · {item.area} · {categoryLabel(item.category)}
        </Text>
        <Text style={styles.sub}>{item.phone}</Text>
        {item.location && (
          <Text style={styles.sub}>
            Lat {item.location.lat}, Lng {item.location.lng}
          </Text>
        )}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => Linking.openURL(whatsAppLink(item.phone))}
          >
            <Icon name="logo-whatsapp" size={14} color={colors.primaryDark} />
            <Text style={styles.chipBtnText}> WhatsApp</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.chipBtn}
            onPress={() => handleToggleActive(item)}
          >
            <Text style={styles.chipBtnText}>
              {item.active === false ? 'Activate' : 'Deactivate'}
            </Text>
          </TouchableOpacity>
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>
              {item.user_id ? 'Login ready' : 'No login'}
            </Text>
          </View>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Shopkeepers</Text>
          <Text style={styles.headerSubtitle}>{sellers.length} registered</Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={openAdd}>
          <Icon name="add" size={22} color={colors.surface} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ScreenLoader />
      ) : sellers.length === 0 ? (
        <EmptyState
          icon="storefront-outline"
          title="No Shopkeepers Yet"
          subtitle='Add your first shopkeeper with "+" button.'
        />
      ) : (
        <FlatList
          data={sellers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>
                {editing ? 'Edit Shopkeeper' : 'Add Shopkeeper'}
              </Text>

              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={(v) => updateForm({ name: v })}
                placeholder="Haji Karim"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>WhatsApp number</Text>
              <TextInput
                style={[styles.input, !!editing?.user_id && styles.inputDisabled]}
                value={form.phone}
                editable={!editing?.user_id}
                onChangeText={(v) => updateForm({ phone: v })}
                keyboardType="phone-pad"
                placeholder="0300-1234567"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.hint}>
                {editing?.user_id
                  ? 'The login uses this number. To change it, add a new shopkeeper.'
                  : 'The shopkeeper will log in with this number.'}
              </Text>

              <Text style={styles.label}>Shop name</Text>
              <TextInput
                style={styles.input}
                value={form.shop_name}
                onChangeText={(v) => updateForm({ shop_name: v })}
                placeholder="Tehkal Sabzi Shop"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Area</Text>
              <TextInput
                style={styles.input}
                value={form.area}
                onChangeText={(v) => updateForm({ area: v })}
                placeholder="Tehkal"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Category</Text>
              <View style={styles.categoryRow}>
                {CATEGORY_OPTIONS.map((c) => {
                  const active = form.category === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.categoryBtn, active && styles.categoryBtnActive]}
                      onPress={() => updateForm({ category: c.id })}
                    >
                      <Text
                        style={[
                          styles.categoryBtnText,
                          active && styles.categoryBtnTextActive,
                        ]}
                      >
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Shop address (optional)</Text>
              <TextInput
                style={styles.input}
                value={form.address}
                onChangeText={(v) => updateForm({ address: v })}
                placeholder="Shop #12, Main Bazaar"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Map pin location (the rider picks up items here)</Text>
              <TouchableOpacity
                style={styles.gpsButton}
                onPress={handleUseCurrentLocation}
                disabled={fetchingLocation}
              >
                {fetchingLocation ? (
                  <ActivityIndicator color={colors.primaryDark} />
                ) : (
                  <>
                    <Icon name="locate-outline" size={18} color={colors.primaryDark} />
                    <Text style={styles.gpsButtonText}>  Use Current Location</Text>
                  </>
                )}
              </TouchableOpacity>
              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Latitude</Text>
                  <TextInput
                    style={styles.input}
                    value={form.latitude}
                    onChangeText={(v) => updateForm({ latitude: v })}
                    keyboardType="numeric"
                    placeholder="34.0151"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.label}>Longitude</Text>
                  <TextInput
                    style={styles.input}
                    value={form.longitude}
                    onChangeText={(v) => updateForm({ longitude: v })}
                    keyboardType="numeric"
                    placeholder="71.5249"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>

              {!editing && (
                <>
                  <Text style={styles.label}>Login password</Text>
                  <TextInput
                    style={styles.input}
                    value={form.password}
                    onChangeText={(v) => updateForm({ password: v })}
                    placeholder="At least 6 characters"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                </>
              )}

              <TouchableOpacity
                style={styles.saveButton}
                onPress={handleSave}
                disabled={saving || fetchingLocation}
              >
                {saving ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.saveButtonText}>Save Shopkeeper</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeModal}
                disabled={saving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 52,
    elevation: 4,
  },
  headerTitle: { color: colors.surface, fontSize: 22, fontWeight: 'bold' },
  headerSubtitle: { color: '#a0aab5', fontSize: 13, marginTop: 3 },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingVertical: 8, paddingBottom: 100 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 16, fontWeight: 'bold', color: colors.textMain },
  sub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  separator: { height: 1, backgroundColor: colors.border, marginLeft: 16 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 8, gap: 8 },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBF4F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  chipBtnText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  statusChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusChipText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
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
    maxHeight: '90%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: spacing.l,
    textAlign: 'center',
  },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMain, marginBottom: 6, marginTop: 10 },
  hint: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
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
  inputDisabled: { backgroundColor: '#F3F4F6', color: colors.textMuted },
  rowInputs: { flexDirection: 'row' },
  categoryRow: { flexDirection: 'row', gap: 8 },
  categoryBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  categoryBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoryBtnText: { fontSize: 13, fontWeight: '700', color: colors.textMain },
  categoryBtnTextActive: { color: '#fff' },
  gpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF4F0',
    borderWidth: 1.5,
    borderColor: colors.primaryDark,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 4,
  },
  gpsButtonText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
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
