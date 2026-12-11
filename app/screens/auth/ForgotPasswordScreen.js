import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground } from '../../components/ui/AuthBackground';
import { Button } from '../../components/ui/Button';
import { InputField } from '../../components/ui/InputField';
import { AuthBrandHeader } from './AuthBrandHeader';
import { colors, radii, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const auth = useAuth();
  const [mode, setMode] = useState('request');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const inFlight = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function submit() {
    if (inFlight.current) return;
    setError(''); setMessage('');
    const normalizedEmail = email.trim().toLowerCase();
    if (mode === 'request' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Informe um e-mail válido.'); return;
    }
    if (mode === 'reset' && (!/^[A-Za-z0-9_-]{43}$/.test(token.trim())
      || password.length < 8 || password.length > 128 || password !== confirmation)) {
      setError('Confira o código, a senha de 8 a 128 caracteres e sua confirmação.'); return;
    }
    inFlight.current = true; setBusy(true);
    try {
      if (mode === 'request') {
        const result = await auth.httpClient.post('/auth/forgot-password', { email: normalizedEmail }, { auth: false });
        if (typeof result?.message !== 'string') throw new Error('Resposta inválida.');
        if (active.current) setMessage('Se a conta puder receber uma recuperação, enviaremos as instruções por e-mail. Aguarde antes de solicitar novamente.');
      } else {
        const result = await auth.httpClient.post('/auth/reset-password', { token: token.trim(), password },
          { auth: false, outcomeUnknownOnNetworkError: true });
        if (result?.reset !== true) throw new Error('Resposta inválida.');
        if (active.current) {
          setToken(''); setPassword(''); setConfirmation(''); setMode('done');
          setMessage('Senha redefinida. Todas as sessões foram encerradas. Entre com a nova senha.');
        }
      }
    } catch (err) {
      if (active.current) setError(err?.outcomeUnknown || err?.isNetworkError
        ? (mode === 'reset' ? 'Não foi possível confirmar a redefinição. Tente entrar com a nova senha; se necessário, solicite outro código.'
          : 'Não foi possível confirmar a solicitação. Confira seu e-mail e aguarde antes de tentar novamente.')
        : err?.code === 'PASSWORD_RESET_INVALID' ? 'Código inválido, expirado ou já utilizado. Solicite uma nova recuperação.'
          : err?.code === 'PASSWORD_COMPROMISED_OR_COMMON' ? 'Escolha uma senha mais segura, diferente do seu nome e e-mail.'
            : err?.status === 429 ? 'Muitas tentativas. Aguarde antes de tentar novamente.'
              : 'Não foi possível concluir agora. Confira os dados e tente novamente mais tarde.');
    } finally { inFlight.current = false; if (active.current) setBusy(false); }
  }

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
          {message ? <View style={styles.notice}><Text style={styles.noticeText} accessibilityLiveRegion="polite">{message}</Text></View> : null}
          {error ? <Text style={styles.noticeText} accessibilityRole="alert">{error}</Text> : null}

          <View style={styles.mainSection}>
            <View style={styles.lockCircle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.lockShackle} />
              <View style={styles.lockBody}><View style={styles.lockKeyhole} /></View>
            </View>
            <Text style={styles.title} accessibilityRole="header">{mode === 'reset' ? 'Redefinir senha' : mode === 'done' ? 'Senha redefinida' : 'Esqueceu sua senha?'}</Text>
            <Text style={styles.subtitle}>
              {mode === 'reset' ? 'Informe o código de uso único recebido por e-mail e escolha uma nova senha. O código vale por 30 minutos.'
                : mode === 'done' ? 'Entre novamente para continuar.' : 'Informe seu e-mail para receber instruções de recuperação de senha.'}
            </Text>
            {mode === 'request' ? <><InputField palette={participantColors} label="E-mail" required
              placeholder="seu.email@exemplo.com" value={email} onChangeText={setEmail}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
              textContentType="emailAddress" testID="forgot-password-email-input" />
            <Button palette={participantColors} title={busy ? 'Enviando...' : 'Enviar instruções'} variant="primary"
              size="lg" disabled={busy} onPress={submit} testID="forgot-password-submit-button" />
            <Button title="Já tenho um código" variant="ghost" disabled={busy}
              onPress={() => { setMode('reset'); setError(''); setMessage(''); }} />
            </> : mode === 'reset' ? <>
              <InputField palette={participantColors} label="Código recebido por e-mail" value={token} onChangeText={setToken}
                editable={!busy} autoCapitalize="none" autoCorrect={false} testID="reset-password-token" />
              <InputField palette={participantColors} label="Nova senha" value={password} onChangeText={setPassword}
                editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" testID="reset-password-new" />
              <InputField palette={participantColors} label="Confirmar nova senha" value={confirmation} onChangeText={setConfirmation}
                editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} testID="reset-password-confirm" />
              <Button palette={participantColors} title={busy ? 'Redefinindo...' : 'Redefinir senha'} disabled={busy} onPress={submit} />
              <Button title="Solicitar outro código" variant="ghost" disabled={busy}
                onPress={() => { setMode('request'); setToken(''); setPassword(''); setConfirmation(''); setError(''); setMessage(''); }} />
            </> : null}
            <Button palette={participantColors} title="Voltar para o login" variant="ghost"
              size="lg" disabled={busy} onPress={handleReturnToLogin} textStyle={styles.returnText}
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
