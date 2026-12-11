import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthBackground, Button, InputField, ScreenHeader } from '../../components/ui';
import StarRating from '../../components/ui/StarRating';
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
  const deadline = full ? evaluation?.editableUntilAt : allowed ? evaluation?.commentAddUntilAt : null;
  const deadlineText = deadline && Number.isFinite(Date.parse(deadline))
    ? new Date(deadline).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  return <AuthBackground solid testID="evaluation-edit-background">
    <StatusBar style="light" /><ScreenHeader title="Sua avaliação" onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={styles.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      {state.loading ? <Text style={styles.text}>Carregando avaliação...</Text> : null}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {evaluation ? <>
        <Text style={styles.text}>{full ? 'Você pode editar a nota e o comentário dentro do prazo original.'
          : allowed ? 'Você pode adicionar seu primeiro comentário. A nota permanece a mesma.' : 'O prazo para alterar esta avaliação terminou.'}</Text>
        {allowed && deadlineText ? <Text style={styles.hint}>Prazo informado: {deadlineText} (horário do dispositivo).</Text> : null}
        <StarRating rating={rating} onChange={setRating} disabled={!full || busy || state.pending} />
        <Text style={styles.rating}>{rating} de 5 estrelas</Text>
        <InputField palette={participantColors} label="Comentário" value={comment} onChangeText={setComment}
          multiline inputStyle={styles.commentInput} editable={Boolean(allowed) && !busy && !state.pending} testID="evaluation-edit-comment" />
        <Text style={styles.counter}>{Array.from(comment).length}/2000 caracteres</Text>
        <Button palette={participantColors} title={busy ? 'Salvando...' : 'Salvar alterações'}
          disabled={!allowed || busy || state.pending} onPress={() => save()} />
        {state.pending ? <Button title="Conferir tentativa anterior" disabled={busy} onPress={() => save(true)} /> : null}
      </> : null}
      {!state.loading && (error || (evaluation && !allowed)) ? <Button title="Atualizar avaliação" variant="ghost"
        disabled={busy} onPress={() => setReload(value => value + 1)} /> : null}
    </ScrollView>
  </AuthBackground>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: spacing.layout.screenPaddingHorizontal, paddingBottom: spacing.xxxl, gap: spacing.md },
  text: { ...typography.body, color: colors.text.primary },
  error: { ...typography.body, color: colors.semantic.danger },
  hint: { ...typography.bodySmall, color: colors.text.secondary },
  rating: { ...typography.titleSmall, color: colors.text.primary },
  counter: { ...typography.caption, color: colors.text.secondary, textAlign: 'right' },
  commentInput: { minHeight: 104, textAlignVertical: 'top' },
});
