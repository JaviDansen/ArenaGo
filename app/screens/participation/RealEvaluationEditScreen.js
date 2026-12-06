import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthBackground, Button, InputField, ScreenHeader } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { fetchParticipationEvaluation } from '../../services/participationHistoryService';
import { changedEvaluationPayload, validEditPayload, createParticipationActionCoordinator, describeParticipationActionError } from '../../services/participationActionService';
import { colors, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';

export default function RealEvaluationEditScreen({ route, navigation }) {
  const auth = useAuth(), authRef = useRef(auth); authRef.current = auth;
  const userId = auth?.isAuthenticated ? auth.user?.id : null;
  const client = auth?.httpClient, epoch = auth?.getSessionEpoch?.();
  const participationId = route?.params?.participationId;
  const mounted = useRef(false), inFlight = useRef(false);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState({ loading: true, evaluation: null, pending: false });
  const [rating, setRating] = useState(0), [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const isCurrent = () => mounted.current && authRef.current?.isAuthenticated
    && authRef.current.user?.id === userId && authRef.current.httpClient === client
    && authRef.current.getSessionEpoch?.() === epoch;
  const coordinator = useMemo(() => createParticipationActionCoordinator({ client, isCurrent }), [client, userId, epoch]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    setState({ loading: true, evaluation: null, pending: false }); setError('');
    async function load() {
      try {
        if (!userId) throw new Error('Entre novamente.');
        const evaluation = await fetchParticipationEvaluation(client, participationId);
        const permissions = evaluation.permissions;
        if (!permissions || !['canEditRating', 'canEditComment', 'canAddFirstComment'].every(key => typeof permissions[key] === 'boolean')) {
          throw new Error('Permissões de edição indisponíveis.');
        }
        const intent = await coordinator.pending(userId, 'evaluation-edit');
        if (!active || !isCurrent()) return;
        if (intent && (intent.participationId !== participationId || intent.evaluationId !== evaluation.id)) {
          throw new Error('Há outra edição pendente nesta conta. Abra a participação correspondente antes de continuar.');
        }
        setRating(evaluation.rating); setComment(evaluation.comment ?? '');
        setState({ loading: false, evaluation, pending: Boolean(intent) });
      } catch (err) {
        if (active && isCurrent()) { setState({ loading: false, evaluation: null, pending: false }); setError(err.message); }
      }
    }
    void load();
    return () => { active = false; mounted.current = false; };
  }, [client, userId, epoch, participationId, reload, coordinator]);

  async function save(retry = false) {
    const evaluation = state.evaluation;
    if (inFlight.current || !isCurrent() || !evaluation) return;
    const full = evaluation.permissions.canEditRating && evaluation.permissions.canEditComment;
    const payload = changedEvaluationPayload(evaluation, rating, comment);
    if (!retry && Object.keys(payload).length === 0) { setError('Nenhuma alteração para salvar.'); return; }
    if (!retry && ((!full && !evaluation.permissions.canAddFirstComment) || (!full && !payload.comment)
      || !validEditPayload(payload))) { setError('Confira o comentário e as permissões atuais.'); return; }
    inFlight.current = true; setBusy(true); setError('');
    try {
      await coordinator.edit(userId, participationId, evaluation.id, retry ? null : payload);
      if (isCurrent()) navigation.goBack();
    } catch (err) {
      if (isCurrent()) {
        setError(describeParticipationActionError(err, 'evaluation'));
        try {
          const intent = await coordinator.pending(userId, 'evaluation-edit');
          if (isCurrent()) setState(previous => ({ ...previous, pending: Boolean(intent) }));
        } catch { if (isCurrent()) setError('Não foi possível conferir a intenção armazenada. Não reenvie novos dados.'); }
      }
    } finally { inFlight.current = false; if (isCurrent()) setBusy(false); }
  }

  const evaluation = state.evaluation;
  const full = evaluation?.permissions.canEditRating && evaluation?.permissions.canEditComment;
  const allowed = full || evaluation?.permissions.canAddFirstComment;
  return <AuthBackground variant="login" testID="evaluation-edit-background">
    <StatusBar style="light" /><ScreenHeader title="Sua avaliação" onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={styles.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      {state.loading ? <Text style={styles.text}>Carregando avaliação...</Text> : null}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {evaluation ? <>
        <Text style={styles.text}>{full ? 'Você pode editar a nota e o comentário dentro do prazo original.'
          : allowed ? 'Você pode adicionar seu primeiro comentário. A nota permanece a mesma.' : 'O prazo para alterar esta avaliação terminou.'}</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map(value => <Button key={value} title={`${value <= rating ? '★' : '☆'} ${value}`}
            variant="ghost" accessibilityLabel={`${value} estrelas`} disabled={!full || busy || state.pending}
            onPress={() => setRating(value)} />)}
        </View>
        <InputField palette={participantColors} label="Comentário" value={comment} onChangeText={setComment}
          multiline editable={Boolean(allowed) && !busy && !state.pending} testID="evaluation-edit-comment" />
        <Text style={styles.text}>{Array.from(comment).length}/2000 caracteres</Text>
        <Button palette={participantColors} title={busy ? 'Salvando...' : full ? 'Salvar avaliação' : 'Adicionar primeiro comentário'}
          disabled={!allowed || busy || state.pending} onPress={() => save()} />
        {state.pending ? <Button title="Conferir tentativa anterior" disabled={busy} onPress={() => save(true)} /> : null}
      </> : null}
      <Button title="Atualizar avaliação" variant="outline" disabled={busy} onPress={() => setReload(value => value + 1)} />
    </ScrollView>
  </AuthBackground>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.layout.screenPaddingHorizontal, gap: spacing.lg },
  text: { ...typography.body, color: colors.text.primary },
  error: { ...typography.body, color: colors.semantic.danger },
  stars: { flexDirection: 'row', flexWrap: 'wrap' },
});
