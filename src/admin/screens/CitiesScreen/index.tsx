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
  Switch,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useCitiesController } from './controller';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { EmptyState } from '../../../components/EmptyState';

export const CitiesScreen = () => {
  const {
    stores,
    loading,
    modalVisible,
    editingId,
    form,
    saving,
    fetchingLocation,
    openAdd,
    openEdit,
    closeModal,
    updateForm,
    handleUseCurrentLocation,
    handleGeocodeCity,
    handleSave,
  } = useCitiesController();

  const autoId = editingId || (form.city.trim() ? form.city.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : '');

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity style={styles.row} onPress={() => openEdit(item)} activeOpacity={0.7}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{item.city || item.name}</Text>
        <Text style={styles.sub}>{item.id} · {item.active ? 'Active' : 'Inactive'} · {item.is_open ? 'Open' : 'Closed'}</Text>
        <Text style={styles.sub}>Lat {item.latitude}, Lng {item.longitude}</Text>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Cities</Text>
          <Text style={styles.headerSubtitle}>{stores.length} configured</Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={openAdd}>
          <Icon name="add" size={22} color={colors.surface} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ScreenLoader />
      ) : stores.length === 0 ? (
        <EmptyState icon="location-outline" title="No Cities Yet" subtitle="Add your first city/store." />
      ) : (
        <FlatList
          data={stores}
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
              <Text style={styles.modalTitle}>{editingId ? 'Edit City' : 'Add City'}</Text>

              <Text style={styles.label}>City ID (auto)</Text>
              <View style={styles.readOnlyBox}>
                <Text style={styles.readOnlyText}>{autoId || '—'}</Text>
              </View>

              <Text style={styles.label}>City Name</Text>
              <TextInput style={styles.input} value={form.city} onChangeText={(v) => updateForm({ city: v })} placeholder="Lahore" />

              <Text style={styles.label}>Store Name</Text>
              <TextInput style={styles.input} value={form.name} onChangeText={(v) => updateForm({ name: v })} placeholder="DoorStore Lahore" />

              <Text style={styles.label}>Address</Text>
              <TextInput style={styles.input} value={form.address} onChangeText={(v) => updateForm({ address: v })} placeholder="Chung, Lahore" />
              <TouchableOpacity style={styles.gpsButton} onPress={handleUseCurrentLocation} disabled={fetchingLocation}>
                {fetchingLocation ? (
                  <ActivityIndicator color={colors.primaryDark} />
                ) : (
                  <>
                    <Icon name="locate-outline" size={18} color={colors.primaryDark} />
                    <Text style={styles.gpsButtonText}>  Use Current Location</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={[styles.gpsButton, { backgroundColor: '#FFF8E1', borderColor: '#FFC107' }]} onPress={handleGeocodeCity} disabled={fetchingLocation}>
                <Icon name="search-outline" size={18} color="#FF8F00" />
                <Text style={[styles.gpsButtonText, { color: '#FF8F00' }]}>  Geocode City Name</Text>
              </TouchableOpacity>

              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Latitude</Text>
                  <TextInput style={styles.input} value={form.latitude} onChangeText={(v) => updateForm({ latitude: v })} keyboardType="numeric" placeholder="31.5204" />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.label}>Longitude</Text>
                  <TextInput style={styles.input} value={form.longitude} onChangeText={(v) => updateForm({ longitude: v })} keyboardType="numeric" placeholder="74.3587" />
                </View>
              </View>

              <Text style={styles.label}>Phone</Text>
              <TextInput style={styles.input} value={form.phone} onChangeText={(v) => updateForm({ phone: v })} keyboardType="phone-pad" placeholder="03025769675" />

              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Store Open</Text>
                <Switch value={form.is_open} onValueChange={(v) => updateForm({ is_open: v })} />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Active (visible to buyers)</Text>
                <Switch value={form.active} onValueChange={(v) => updateForm({ active: v })} />
              </View>

              <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={saving || fetchingLocation}>
                {saving ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.saveButtonText}>Save City</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelButton} onPress={closeModal} disabled={saving || fetchingLocation}>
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
  header: { backgroundColor: colors.primaryDark, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, paddingTop: 52, elevation: 4 },
  headerTitle: { color: colors.surface, fontSize: 22, fontWeight: 'bold' },
  headerSubtitle: { color: '#a0aab5', fontSize: 13, marginTop: 3 },
  addButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  list: { paddingVertical: 8, paddingBottom: 100 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: colors.surface },
  title: { fontSize: 16, fontWeight: 'bold', color: colors.textMain },
  sub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  separator: { height: 1, backgroundColor: colors.border, marginLeft: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: spacing.l },
  modalCard: { backgroundColor: colors.surface, borderRadius: spacing.radiusLarge, padding: spacing.xl, width: '100%', maxHeight: '90%' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: colors.primaryDark, marginBottom: spacing.l, textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMain, marginBottom: 6, marginTop: 10 },
  input: { backgroundColor: '#F9FAFB', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', paddingVertical: 12, paddingHorizontal: 12, fontSize: 15, color: colors.textMain },
  rowInputs: { flexDirection: 'row' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  toggleLabel: { fontSize: 14, color: colors.textMain, fontWeight: '600' },
  saveButton: { backgroundColor: colors.primaryDark, paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 16 },
  saveButtonText: { color: colors.surface, fontWeight: 'bold', fontSize: 16 },
  cancelButton: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  readOnlyBox: { backgroundColor: '#F3F4F6', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', paddingVertical: 12, paddingHorizontal: 12 },
  readOnlyText: { fontSize: 15, color: colors.textMuted },
  gpsButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#EBF4F0', borderWidth: 1.5, borderColor: colors.primaryDark, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, marginTop: 8, marginBottom: 4 },
  gpsButtonText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
});