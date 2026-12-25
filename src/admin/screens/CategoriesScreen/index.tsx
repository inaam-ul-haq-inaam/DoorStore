import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { useCategoriesController } from './controller';
import { CategoryDef, isCategoryHidden } from '../../../services/categories';

/**
 * Categories manager (portal ke CategoriesSection ka mobile equivalent):
 * main categories + subcategories add/edit/delete + circular images.
 * Sab kuch Firestore settings/categories se live — buyer app foran update.
 */

const CircleImage: React.FC<{
  uri?: string;
  name: string;
  size: number;
}> = ({ uri, name, size }) => {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [uri]);

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#F3F4F6' }}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View
      style={[
        styles.letterCircle,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[styles.letterText, { fontSize: size * 0.4 }]}>
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
};

export const CategoriesScreen = () => {
  const {
    categories,
    loading,
    modalVisible,
    setModalVisible,
    modalTitle,
    name,
    setName,
    imageUri,
    saving,
    openAddMain,
    openEditMain,
    openAddSub,
    openEditSub,
    handleImagePick,
    handleSave,
    handleDeleteMain,
    handleDeleteSub,
    handleToggleHide,
  } = useCategoriesController();

  if (loading) {
    return <ScreenLoader />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Categories ({categories.length})</Text>
        <TouchableOpacity style={styles.addButton} onPress={openAddMain}>
          <Icon name="add" size={18} color={colors.surface} />
          <Text style={styles.addButtonText}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.infoBox}>
          <Icon name="information-circle-outline" size={16} color={colors.primaryDark} />
          <Text style={styles.infoText}>
            These categories go live to the buyer app. Any change here appears in the app at once, without an app update.
          </Text>
        </View>

        {categories.map((cat: CategoryDef) => {
          const subs = cat.subcategories ?? [];
          return (
            <View key={cat.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <CircleImage uri={cat.image_url} name={cat.name} size={44} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.catName} numberOfLines={1}>
                    {cat.name}
                  </Text>
                  {isCategoryHidden(cat) && (
                    <Text style={styles.hiddenBadge}>Hidden</Text>
                  )}
                  {subs.length > 0 && (
                    <Text style={styles.subCount}>{subs.length} subcategories</Text>
                  )}
                </View>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.smallBtn}
                  onPress={() => openEditMain(cat)}
                >
                  <Icon name="create-outline" size={14} color={colors.primaryDark} />
                  <Text style={styles.smallBtnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, styles.smallBtnOutline]}
                  onPress={() => handleToggleHide(cat)}
                >
                  <Icon name={isCategoryHidden(cat) ? 'eye-outline' : 'eye-off-outline'} size={14} color={colors.primaryDark} />
                  <Text style={styles.smallBtnText}>
                    {isCategoryHidden(cat) ? 'Show' : 'Hide'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, styles.smallBtnDanger]}
                  onPress={() => handleDeleteMain(cat)}
                >
                  <Icon name="trash-outline" size={14} color="#FF3B30" />
                  <Text style={[styles.smallBtnText, { color: '#FF3B30' }]}>
                    Delete
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, styles.smallBtnOutline]}
                  onPress={() => openAddSub(cat)}
                >
                  <Icon name="add" size={14} color={colors.primaryDark} />
                  <Text style={styles.smallBtnText}>Subcategory</Text>
                </TouchableOpacity>
              </View>

              {subs.length === 0 ? (
                <Text style={styles.noSubs}>No subcategories yet.</Text>
              ) : (
                subs.map(sub => (
                  <View key={sub.id} style={styles.subRow}>
                    <CircleImage uri={sub.image_url} name={sub.name} size={34} />
                    <Text style={styles.subName} numberOfLines={2}>
                      {sub.name}
                    </Text>
                    <TouchableOpacity
                      onPress={() => openEditSub(cat, sub)}
                      style={styles.iconBtn}
                    >
                      <Icon name="create-outline" size={18} color={colors.primaryDark} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeleteSub(cat, sub)}
                      style={styles.iconBtn}
                    >
                      <Icon name="trash-outline" size={18} color="#FF3B30" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Add / Edit dialog */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{modalTitle}</Text>

            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Oil and Ghee"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />

            <Text style={styles.inputLabel}>Image (optional)</Text>
            <TouchableOpacity style={styles.imagePicker} onPress={handleImagePick}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={styles.previewImage} />
              ) : (
                <Text style={styles.imagePickerText}>+ Upload circular image</Text>
              )}
            </TouchableOpacity>

            <PrimaryButton
              title="Save"
              onPress={handleSave}
              isLoading={saving}
            />
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setModalVisible(false)}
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
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.l,
    paddingTop: spacing.m,
    paddingBottom: spacing.s,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: spacing.radiusSmall,
  },
  addButtonText: {
    color: colors.surface,
    fontWeight: '700',
    marginLeft: 4,
    fontSize: 13,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#E0F2F1',
    borderRadius: spacing.radiusSmall,
    padding: 10,
    marginHorizontal: spacing.l,
    marginBottom: spacing.m,
    alignItems: 'flex-start',
  },
  infoText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    color: colors.primaryDark,
    lineHeight: 17,
  },
  card: {
    backgroundColor: colors.surface,
    marginHorizontal: spacing.l,
    marginBottom: spacing.m,
    borderRadius: spacing.radiusMedium,
    padding: spacing.m,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  letterCircle: {
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: {
    fontWeight: 'bold',
    color: colors.primary,
  },
  catName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  subCount: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  hiddenBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: spacing.radiusSmall,
    backgroundColor: colors.primaryLight,
  },
  smallBtnDanger: {
    backgroundColor: '#FEE2E2',
  },
  smallBtnOutline: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
    marginLeft: 4,
  },
  noSubs: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 10,
    fontStyle: 'italic',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    marginTop: 8,
  },
  subName: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    color: colors.text,
    fontWeight: '600',
  },
  iconBtn: {
    padding: 6,
    marginLeft: 4,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radiusMedium,
    padding: spacing.l,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: spacing.m,
  },
  inputLabel: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: spacing.radiusSmall,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    marginBottom: spacing.m,
  },
  imagePicker: {
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: spacing.radiusSmall,
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: colors.textMuted,
    overflow: 'hidden',
    marginBottom: spacing.m,
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePickerText: {
    color: colors.textMuted,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  cancelText: {
    color: colors.textMuted,
    fontWeight: '600',
    fontSize: 14,
  },
});
