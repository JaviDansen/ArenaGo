import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthBackground, Button, InputField, ScreenHeader } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { colors, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';

export default function EmailVerificationScreen({ navigation }) {
  const auth = useAuth();
  const authRef = useRef(auth); authRef.current = auth;
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const active = useRef(false), inFlight = useRef(false);
  const userId = auth?.user?.id, epoch = auth?.getSessionEpoch?.();
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function execute(kind) {
    if (inFlight.current) return;
    let code = token.trim();
    try { code = new URL(code).searchParams.get('token') ?? ''; } catch { /* código copiado diretamente */ }
    if (kind === 'confirm' && !/^[A-Za-z0-9_-]{43}$/.test(code)) { setError('Informe o código ou link recebido por e-mail.'); return; }
    inFlight.current = true; setBusy(true); setError(''); setMessage('');
    const current = () => active.current && authRef.current?.user?.id === userId
      && authRef.current?.getSessionEpoch?.() === epoch && authRef.current?.httpClient === auth.httpClient;
    let codeProcessed = false;
    try {
      if (kind === 'request') {
        await auth.httpClient.post('/auth/verify-email/request', {}, { auth: true });
        if (current()) setMessage('Se a conta puder receber uma confirmação, enviaremos as instruções por e-mail. Aguarde antes de pedir novo envio.');
      } else {
        const result = await auth.httpClient.post('/auth/verify-email/confirm', { token: code }, { auth: false });
        if (!current()) return;
        if (result?.verified !== true) { setError('Código inválido, expirado ou já utilizado. Confira o perfil ou solicite novo envio.'); return; }
        codeProcessed = true;
        setToken('');
        if (auth.isAuthenticated) {
          setMessage('Código processado.');
          const identity = await auth.refreshUser?.({ expectedUserId: userId });
          if (!current()) return;
          if (identity?.id !== userId || identity.emailVerified !== true) {
            setError('O código foi processado, mas a confirmação do e-mail desta conta não foi comprovada. Confira o endereço e solicite um novo envio pelo Perfil.');
            return;
          }
          setMessage('Código processado. O e-mail do Perfil atual está confirmado. Esse estado não identifica a conta vinculada ao código.');
        } else setMessage('Código processado. Entre na conta desejada e confira o estado do e-mail no Perfil.');
      }
    } catch (err) {
      if (current()) setError(codeProcessed
        ? 'O código foi processado, mas não foi possível atualizar o estado do Perfil. Confira o Perfil antes de solicitar novo envio.'
        : err?.isNetworkError
        ? 'Não foi possível confirmar a operação. Confira seu e-mail ou atualize o perfil antes de repetir.'
        : 'Não foi possível concluir agora. Aguarde e tente novamente.');
    } finally { inFlight.current = false; if (current()) setBusy(false); }
  }

  return <AuthBackground variant="login" logoTopScrim testID="email-verification-background">
    <StatusBar style="light" />
    <ScreenHeader title="Confirmar e-mail" onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={styles.text}>Cole o código ou link recebido no seu e-mail para confirmar o endereço.</Text>
      {message ? <Text style={styles.text} accessibilityLiveRegion="polite">{message}</Text> : null}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      <InputField palette={participantColors} label="Código ou link de confirmação" value={token} onChangeText={setToken}
        autoCapitalize="none" autoCorrect={false} editable={!busy} testID="email-verification-token" />
      <Button palette={participantColors} title="Confirmar e-mail" onPress={() => execute('confirm')} disabled={busy} />
      {auth?.isAuthenticated ? <Button title="Solicitar novo envio" variant="outline" disabled={busy}
        onPress={() => execute('request')} /> : <Text style={styles.text}>Para solicitar novo envio, entre na conta e abra Meu perfil.</Text>}
    </ScrollView>
  </AuthBackground>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.layout.screenPaddingHorizontal, gap: spacing.lg },
  text: { ...typography.body, color: colors.text.primary },
  error: { ...typography.body, color: colors.semantic.danger },
});
