import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground } from '../../components/ui/AuthBackground';
import { Button } from '../../components/ui/Button';
import { InputField } from '../../components/ui/InputField';
import { AuthBrandHeader } from './AuthBrandHeader';
import { colors, radii, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');

  function handleReturnToLogin() {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    } else if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate('Login');
    }
  }

  return (
    <AuthBackground variant="forgotPassword" logoTopScrim testID="forgot-password-background">
      <StatusBar style="light" />
      <AuthBrandHeader onBack={handleReturnToLogin} testID="forgot-password-header" />
      <KeyboardAvoidingView style={styles.keyboardView} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Aviso temporário: remover quando a recuperação estiver disponível. */}
          <View style={styles.notice} accessibilityRole="alert">
            <Text style={styles.noticeText}>Em construção — A recuperação de senha ainda não está disponível.</Text>
          </View>

          <View style={styles.mainSection}>
            <View style={styles.lockCircle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.lockShackle} />
              <View style={styles.lockBody}><View style={styles.lockKeyhole} /></View>
            </View>
            <Text style={styles.title} accessibilityRole="header">Esqueceu sua senha?</Text>
            <Text style={styles.subtitle}>
              Informe seu e-mail para receber instruções de recuperação de senha.
            </Text>
            <InputField palette={participantColors} label="E-mail" required
              placeholder="seu.email@exemplo.com" value={email} onChangeText={setEmail}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
              textContentType="emailAddress" testID="forgot-password-email-input" />
            <Button palette={participantColors} title="Enviar instruções" variant="primary"
              size="lg" disabled textStyle={styles.disabledSubmitText} testID="forgot-password-submit-button" />
            <Button palette={participantColors} title="Voltar para o login" variant="ghost"
              size="lg" onPress={handleReturnToLogin} textStyle={styles.returnText}
              accessibilityLabel="Voltar para o login" testID="forgot-password-return-button" />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  keyboardView: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.layout.screenPaddingHorizontal,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  notice: {
    backgroundColor: colors.semantic.warningBg,
    borderColor: colors.semantic.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noticeText: { ...typography.bodySmall, color: colors.semantic.warning },
  mainSection: { flexGrow: 1, paddingTop: spacing.xxxl, paddingBottom: spacing.xl },
  lockCircle: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: participantColors.selected,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg,
  },
  lockShackle: {
    width: 20, height: 15, borderWidth: 2, borderColor: participantColors.accent,
    borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomWidth: 0, marginBottom: -2,
  },
  lockBody: {
    width: 28, height: 21, borderWidth: 2, borderColor: participantColors.accent,
    borderRadius: 4, alignItems: 'center', justifyContent: 'center',
  },
  lockKeyhole: { width: 3, height: 7, borderRadius: 2, backgroundColor: participantColors.accent },
  title: { ...typography.hero, color: colors.text.primary, marginBottom: spacing.xs },
  subtitle: { ...typography.body, color: colors.text.secondary, marginBottom: spacing.xl },
  disabledSubmitText: { color: colors.text.primary },
  returnText: { color: participantColors.accent },
});
