import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { AuthStackParamList } from '../../../navigation/types';
import { useForgotPasswordController } from './controller';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList, 'ForgotPassword'>;

export const ForgotPasswordScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const {
    phonePart1,
    handlePart1Change,
    phonePart2,
    handlePart2Change,
    loading,
    error,
    sent,
    notice,
    isFormValid,
    handleSend,
  } = useForgotPasswordController();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Forgot Password?</Text>
          <Text style={styles.headerSubtitle}>
            Enter your phone number. Admin will send you a new password on WhatsApp.
          </Text>
        </View>

        <View style={styles.formContainer}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {sent ? (
            <>
              <View style={styles.successBox}>
                <Icon name="checkmark-circle" size={22} color="#047857" style={{ marginRight: 8 }} />
                <Text style={styles.successText}>{notice}</Text>
              </View>
              <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate('Login')}>
                <Text style={styles.buttonText}>Back to Login</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.inputHeaderRow}>
                <View style={styles.iconCircle}>
                  <Icon name="call" size={20} color={colors.primaryDark} />
                </View>
                <Text style={styles.label}>Phone Number</Text>
              </View>

              <View style={styles.phoneRow}>
                <View style={styles.prefixBox}>
                  <Text style={styles.prefixText}>🇵🇰 +92</Text>
                </View>
                <TextInput
                  style={styles.phoneSegment3}
                  value={phonePart1}
                  onChangeText={handlePart1Change}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="3 0 0"
                  placeholderTextColor={colors.textMuted}
                />
                <Text style={styles.phoneDash}>-</Text>
                <TextInput
                  style={styles.phoneSegment7}
                  value={phonePart2}
                  onChangeText={handlePart2Change}
                  keyboardType="number-pad"
                  maxLength={7}
                  placeholder="1234567"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, !isFormValid && styles.primaryButtonDisabled]}
                onPress={handleSend}
                disabled={loading || !isFormValid}
              >
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Send Request</Text>}
              </TouchableOpacity>
            </>
          )}

          {!sent && (
            <View style={styles.backContainer}>
              <Text style={styles.backText}>Remember your password? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.backLink}>Login</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    backgroundColor: colors.primaryDark,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 60,
    paddingHorizontal: spacing.l,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#FFF', marginBottom: 6 },
  headerSubtitle: { fontSize: 14, color: 'rgba(255,255,255,0.8)', lineHeight: 20 },
  formContainer: {
    paddingHorizontal: spacing.l,
    marginTop: -30,
    backgroundColor: '#FFF',
    marginHorizontal: spacing.m,
    borderRadius: 24,
    paddingVertical: spacing.l,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  errorText: {
    color: '#DC2626',
    backgroundColor: '#FEF2F2',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    fontSize: 14,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  inputHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  label: { fontSize: 14, fontWeight: '700', color: colors.textMain },
  phoneRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  prefixBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginRight: 8,
  },
  prefixText: { fontSize: 15, fontWeight: '700', color: colors.textMain },
  phoneSegment3: {
    flex: 1.2,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 14,
    paddingHorizontal: 10,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textMain,
    textAlign: 'center',
  },
  phoneDash: { fontSize: 18, color: colors.textMuted, marginHorizontal: 4, fontWeight: 'bold' },
  phoneSegment7: {
    flex: 2.2,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 14,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textMain,
    letterSpacing: 1.5,
  },
  primaryButton: {
    backgroundColor: colors.primaryDark,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonDisabled: { opacity: 0.5 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
  },
  successText: { flex: 1, fontSize: 14, color: '#047857', fontWeight: '600', lineHeight: 20 },
  backContainer: { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  backText: { fontSize: 14, color: colors.textMuted },
  backLink: { color: colors.primaryDark, fontWeight: 'bold', fontSize: 14 },
});
