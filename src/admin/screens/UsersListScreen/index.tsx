import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {
  useUsersListController,
  UserItem,
  ROLE_OPTIONS,
  ROLE_NAMES,
  AssignableRole,
} from './controller';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { Avatar } from '../../../components/Avatar';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { EmptyState } from '../../../components/EmptyState';
import { normalizePhone } from '../../../utils/phoneUtils';
import { useAuth } from '../../../context/AuthContext';

const ROLE_LABEL: Record<string, string> = {
  buyer: 'Customer',
  admin: 'Admin',
  shopkeeper: 'Shopkeeper',
  manager: 'Order Manager',
  rider: 'Rider',
};

export const UsersListScreen = () => {
  const {
    users,
    loading,
    cityOptions,
    cityPicker,
    savingCity,
    cityLabel,
    confirmCity,
    closeCityPicker,
    rolePicker,
    savingRole,
    openRolePicker,
    closeRolePicker,
    chooseRole,
    openUserDetails,
    handleChangeCity,
    handleOpenCities,
  } = useUsersListController();
  const { userProfile } = useAuth();
  // Role/city badalne ka sirf admin ke paas hi option dikhega.
  const canManageRoles = userProfile?.role === 'admin';

  const renderItem = ({ item }: { item: UserItem }) => {
    const name = item.full_name || 'Unknown';
    const role = ROLE_LABEL[item.role || 'buyer'] || item.role || 'User';
    const phone = normalizePhone(item.phone) || item.email || '';
    const isStaff =
      item.role === 'admin' || item.role === 'shopkeeper' || item.role === 'manager';

    return (
      <TouchableOpacity
        style={styles.userRow}
        onPress={() => openUserDetails(item.id)}
        activeOpacity={0.7}
      >
        <View style={{ marginRight: 14 }}>
          <Avatar name={name} size="medium" />
        </View>
        <View style={styles.info}>
          <Text style={styles.userName} numberOfLines={1}>{name}</Text>
          <Text style={styles.userPhone} numberOfLines={1}>
            <Icon name="call-outline" size={13} color={colors.textMuted} /> {phone || 'No phone'}
          </Text>

          {isStaff && (
            <TouchableOpacity
              style={styles.cityChip}
              disabled={!canManageRoles}
              onPress={() => handleChangeCity(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={`Change city for ${name}, currently ${cityLabel(item.store_id)}`}
            >
              <Icon name="location-outline" size={13} color={colors.primaryDark} />
              <Text style={styles.cityChipText}>{cityLabel(item.store_id)}</Text>
              {canManageRoles && (
                <Icon name="pencil-outline" size={11} color={colors.primaryDark} />
              )}
            </TouchableOpacity>
          )}
        </View>
        <View style={[styles.roleBadge, isStaff ? styles.roleBadgeAdmin : styles.roleBadgeCustomer]}>
          <Text style={styles.roleText}>{role}</Text>
        </View>

        {canManageRoles && (
          <TouchableOpacity
            style={styles.roleActionBtn}
            onPress={() => openRolePicker(item)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel={`Change role for ${name}, currently ${ROLE_NAMES[item.role || 'buyer'] || 'Customer'}`}
          >
            <Icon
              name={
                item.role === 'admin'
                  ? 'shield-checkmark'
                  : item.role === 'manager'
                    ? 'briefcase'
                    : item.role === 'shopkeeper'
                      ? 'storefront'
                      : item.role === 'rider'
                        ? 'bicycle'
                        : 'person-add-outline'
              }
              size={20}
              color={colors.primaryDark}
            />
          </TouchableOpacity>
        )}

        <Icon name="chevron-forward" size={18} color={colors.textMuted} style={{ marginLeft: 8 }} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Customers</Text>
          <Text style={styles.headerSubtitle}>{users.length} registered user{users.length === 1 ? '' : 's'}</Text>
        </View>
        <TouchableOpacity onPress={handleOpenCities} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="location-outline" size={24} color={colors.surface} />
        </TouchableOpacity>
        <Icon name="people-outline" size={26} color={colors.surface} />
      </View>

      {loading ? (
        <ScreenLoader />
      ) : users.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No Users Yet"
          subtitle="Registered users will appear here."
        />
      ) : (
        <FlatList
          data={users}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal visible={!!cityPicker} transparent animationType="fade" onRequestClose={closeCityPicker}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select City</Text>
            <Text style={styles.modalSubtitle}>
              {cityPicker?.mode === 'make-admin'
                ? `${cityPicker.name} will only see orders, chats and settings of the selected city.`
                : cityPicker?.mode === 'make-manager'
                  ? `${cityPicker.name} will be an Order Manager for the selected city.`
                  : cityPicker?.mode === 'make-shopkeeper'
                    ? `${cityPicker.name} will be a Shopkeeper for the selected city.`
                    : `${cityPicker?.name} will only see orders, chats and settings of the selected city.`}
            </Text>

            {cityOptions.length === 0 ? (
              <Text style={styles.modalEmpty}>No active stores found. Add a store first.</Text>
            ) : (
              cityOptions.map(option => {
                const selected = cityPicker?.currentStoreId === option.id;
                return (
                  <TouchableOpacity
                    key={option.id}
                    style={[styles.cityOption, selected && styles.cityOptionSelected]}
                    disabled={savingCity}
                    onPress={() => confirmCity(option.id)}
                  >
                    <View style={styles.cityOptionLeft}>
                      <Icon
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={colors.primaryDark}
                      />
                      <View style={{ marginLeft: 10 }}>
                        <Text style={styles.cityOptionText}>{option.label}</Text>
                        <Text style={styles.cityOptionSub}>{option.id}</Text>
                      </View>
                    </View>
                    {savingCity && selected ? (
                      <ActivityIndicator size="small" color={colors.primaryDark} />
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}

            <TouchableOpacity style={styles.modalCancel} disabled={savingCity} onPress={closeCityPicker}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Role picker: Admin / Order Manager / Shopkeeper / Rider / Remove access */}
      <Modal
        visible={!!rolePicker}
        transparent
        animationType="fade"
        onRequestClose={closeRolePicker}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Role</Text>
            <Text style={styles.modalSubtitle}>
              {rolePicker?.full_name || rolePicker?.phone || 'User'}
              {'\n'}Current: {ROLE_NAMES[rolePicker?.role || 'buyer'] || 'Customer'}
            </Text>

            {ROLE_OPTIONS.map((option) => {
              const currentRole = rolePicker?.role || 'buyer';
              const selected = currentRole === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.roleOption, selected && styles.roleOptionSelected]}
                  disabled={savingRole}
                  onPress={() => rolePicker && chooseRole(rolePicker, option.value as AssignableRole)}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.roleOptionTitle}>
                      {option.label}
                      {selected ? '  (current)' : ''}
                    </Text>
                    <Text style={styles.roleOptionDesc}>{option.desc}</Text>
                  </View>
                  <Icon
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? colors.primaryDark : colors.textMuted}
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.modalCancel}
              disabled={savingRole}
              onPress={closeRolePicker}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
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
  list: { paddingVertical: 8, paddingBottom: 100 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
  },
  info: { flex: 1 },
  userName: { fontSize: 16, fontWeight: 'bold', color: colors.textMain },
  userPhone: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#EBF4F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginTop: 6,
    gap: 3,
  },
  cityChipText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleBadgeAdmin: {
    backgroundColor: '#FEF3C7',
  },
  roleBadgeCustomer: {
    backgroundColor: '#EBF4F0',
  },
  roleActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    marginRight: 6,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  separator: { height: 1, backgroundColor: colors.border, marginLeft: 82 },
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
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: spacing.s,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: spacing.l,
    textAlign: 'center',
  },
  modalEmpty: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.l,
  },
  cityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: spacing.radiusMedium,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: spacing.s,
  },
  cityOptionSelected: {
    borderColor: colors.primaryDark,
    backgroundColor: '#EBF4F0',
  },
  cityOptionLeft: { flexDirection: 'row', alignItems: 'center' },
  cityOptionText: { fontSize: 16, fontWeight: '700', color: colors.textMain },
  cityOptionSub: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  modalCancel: { padding: spacing.m, alignItems: 'center', marginTop: spacing.s },
  modalCancelText: { color: colors.textMuted, fontSize: 16, fontWeight: '600' },
  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: spacing.radiusMedium,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: spacing.s,
  },
  roleOptionSelected: {
    borderColor: colors.primaryDark,
    backgroundColor: '#EBF4F0',
  },
  roleOptionTitle: { fontSize: 14.5, fontWeight: '700', color: colors.textMain },
  roleOptionDesc: { fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
});
