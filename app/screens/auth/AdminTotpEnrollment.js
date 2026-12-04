import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import participantColors from '../../theme/participantColors';
import { Button } from '../../components/ui/Button';
import { InputField } from '../../components/ui/InputField';
import { colors, spacing } from '../../theme';

function AuthenticatorQr({ rows }) {
  const quietZone = 400 / (rows.length + 8) + '%';
  return <View style={styles.qr} accessible accessibilityRole="image" accessibilityLabel="QR Code do autenticador">
    <View style={{ flex: 1, margin: quietZone }}>
      {rows.map((row, index) => <View key={index} style={styles.qrRow}>
        {Array.from(row.matchAll(/1+/g), run => <View key={run.index} style={{
          ...styles.module, left: 100 * run.index / row.length + '%', width: 100 * run[0].length / row.length + '%',
        }} />)}
      </View>)}
    </View>
  </View>;
}

export default function AdminTotpEnrollment({ auth, onLeave }) {
  const [authorization, setAuthorization] = useState('');
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false);
  const mounted = useRef(false);
  const pending = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit() {
    if (!mounted.current || pending.current) return;
    const token = authorization.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { setError('Informe a autorização que recebeu por e-mail.'); return; }
    if (setup && !/^[0-9]{6}$/.test(code)) { setError('Informe o código de seis dígitos do autenticador.'); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await auth.enrollAdminTwoFactor(token, setup ? code : undefined);
      if (!mounted.current || !result) return;
      if (!setup) { setSetup(result); return; }
      setSetup(null);
      setAuthorization('');
      setCode('');
      setRecovery(result.recoveryCodes);
    } catch (failure) {
      if (!mounted.current) return;
      if (failure?.code === 'TOTP_CODE_INVALID') {
        setError('Código incorreto. Confira o autenticador e tente com um código atual.');
      } else if (failure?.status === 429) {
        setError('Limite de tentativas atingido. Aguarde antes de tentar novamente.');
      } else if (setup) {
        setSetup(null);
        setAuthorization('');
        setFinished(true);
        setError('Não foi possível confirmar o resultado. Volte ao login. Se o TOTP já estiver ativo, use o código do autenticador.');
      } else {
        setError('Não foi possível configurar o TOTP. Confira a autorização e a validade do convite e do login.');
      }
      setCode('');
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <View style={styles.content}>
    {recovery ? <>
      <Text style={styles.heading} accessibilityRole="header">Códigos de recuperação</Text>
      <Text style={styles.text}>Guarde os dez códigos em local seguro. Cada código pode ser usado uma vez. Eles serão exibidos somente agora.</Text>
      {recovery.map((value, index) => <Text key={index} selectable style={styles.text}>{value}</Text>)}
    </> : !finished && <>
      {setup ? <>
        <Text style={styles.heading} accessibilityRole="header">Configure o autenticador</Text>
        <Text style={styles.text}>Escaneie o QR Code ou digite a chave manual no autenticador.</Text>
        <AuthenticatorQr rows={setup.qrRows} />
        <Text selectable style={styles.text}>Chave manual: {setup.secret}</Text>
        <InputField palette={participantColors} label="Código do autenticador" accessibilityLabel="Código do autenticador"
          value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))}
          editable={!busy} keyboardType="number-pad" maxLength={6} />
      </> : <InputField palette={participantColors} label="Autorização recebida por e-mail"
        accessibilityLabel="Autorização recebida por e-mail" value={authorization} onChangeText={setAuthorization}
        editable={!busy} maxLength={64} autoCapitalize="none" autoCorrect={false} secureTextEntry />}
      <Button palette={participantColors} title={setup ? 'Confirmar TOTP' : 'Configurar TOTP'}
        onPress={submit} disabled={busy} loading={busy} />
    </>}
    {error ? <Text style={styles.text} accessibilityRole="alert">{error}</Text> : null}
    <Button palette={participantColors} variant="secondary" onPress={onLeave}
      title={finished || recovery ? 'Voltar ao login' : 'Cancelar configuração'} />
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  heading: { color: colors.text.primary, fontSize: 18, fontWeight: '700' },
  text: { color: colors.text.primary, fontSize: 15 },
  qr: { width: '100%', maxWidth: 260, aspectRatio: 1, alignSelf: 'center', backgroundColor: '#fff' },
  qrRow: { flex: 1 },
  module: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#000' },
});
