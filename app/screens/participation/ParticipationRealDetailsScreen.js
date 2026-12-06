import { useContext, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground, Badge, Button, Card, LineIcon, ScreenHeader } from '../../components/ui';
import { AuthContext } from '../../context/AuthContext';
import { fetchCompletedExperiences, fetchParticipationEvaluation, fetchParticipationHistoryItem, validateHistoryItem } from '../../services/participationHistoryService';
import { formatStayDuration } from '../../utils/participation';
import { colors, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';
import { defaultParticipationActionStorage } from '../../services/participationActionService';

export function dateText(value) {
  if (!value) return 'Não registrado';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return 'Registro inválido';
  const date = new Date(timestamp);
  return `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })} • ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function chronologyPresentation(values) {
  const dates = values.filter(Boolean).map(value => new Date(value));
  const validDates = dates.filter(date => Number.isFinite(date.getTime()));
  const dayKey = date => [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
  const sameDay = dates.length > 0 && validDates.length === dates.length
    && validDates.every(date => dayKey(date) === dayKey(validDates[0]));
  return {
    date: sameDay ? validDates[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : null,
    values: values.map(value => sameDay && value
      ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : dateText(value)),
  };
}

export function durationText(start, end) {
  if (!start || !end) return 'Não registrado';
  const startMs = Date.parse(start), endMs = Date.parse(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 'Não registrado';
  return formatStayDuration(Math.round((endMs - startMs) / 60000)) ?? 'Menos de 1 minuto';
}

const STATUS_LABELS = {
  finished: 'Finalizada', active: 'Ativa', waiting: 'Aguardando', canceled: 'Cancelada',
};
const FINISH_REASON_LABELS = {
  voluntary: 'Saída voluntária',
  external_wait_withdrawal: 'Desistência da espera de entrada',
  staff_external_wait_removed: 'Retirada da espera pelo Staff',
  external_absence_after_entry_cutoff: 'Ausência após o limite de entrada',
  admin_immediate: 'Encerramento imediato do evento',
  admin_controlled_external_wait_closed: 'Encerramento da espera de entrada pelo evento',
  automatic_operational_deadline: 'Fim do prazo operacional do evento',
  automatic_admin_deadline: 'Fim do prazo de encerramento do evento',
};
export const participationStatusText = value => Object.prototype.hasOwnProperty.call(STATUS_LABELS, value) ? STATUS_LABELS[value] : 'Não informada';
export const finishReasonText = value => Object.prototype.hasOwnProperty.call(FINISH_REASON_LABELS, value) ? FINISH_REASON_LABELS[value] : 'Motivo não informado';

export function exceptionalFinishNotice(reason) {
  if (!Object.prototype.hasOwnProperty.call(FINISH_REASON_LABELS, reason)
    || reason === 'voluntary' || reason === 'external_wait_withdrawal') return null;
  const messages = {
    admin_immediate: 'Sua participação foi encerrada pela equipe do evento.',
    admin_controlled_external_wait_closed: 'A espera de entrada foi encerrada pelo evento.',
    automatic_operational_deadline: 'Sua participação foi encerrada ao atingir o prazo operacional do evento.',
    automatic_admin_deadline: 'Sua participação foi encerrada ao atingir o prazo de encerramento do evento.',
    staff_external_wait_removed: 'Sua participação na espera foi encerrada pela equipe do evento.',
    external_absence_after_entry_cutoff: 'Foi registrada ausência após o limite de entrada.',
  };
  return { title: finishReasonText(reason), message: messages[reason] };
}

function SummaryCard({ icon, value, label }) {
  return (
    <Card variant="elevated" padding={spacing.md} style={styles.summaryCard}>
      <View style={styles.summaryIcon}>
        <LineIcon name={icon} size={20} color={participantColors.accent} />
      </View>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </Card>
  );
}

function DetailRow({ label, value, divider = false }) {
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function ParticipationRealDetailsScreen({ route, navigation }) {
  const auth = useContext(AuthContext);
  const client = auth?.httpClient;
  const userId = auth?.isAuthenticated ? auth?.user?.id : null;
  const epoch = auth?.getSessionEpoch?.() ?? null;
  const providedItem = route?.params?.historyItem;
  const participationId = route?.params?.participationId;
  const [historyState, setHistoryState] = useState(null);
  const ownsHistory = historyState?.userId === userId && historyState?.epoch === epoch
    && historyState?.client === client && historyState?.participationId === participationId;
  const item = ownsHistory && historyState.item ? historyState.item : providedItem;
  const valid = validateHistoryItem(item) && item.participationId === participationId;
  const submitted = valid && item.evaluation.submitted;
  const [evaluationState, setEvaluationState] = useState({ loading: false, evaluation: null, error: null });
  const [servicesState, setServicesState] = useState({ loading: true, items: [], error: null });
  const [reload, setReload] = useState(0);
  const [editIntentState, setEditIntentState] = useState(null);

  useEffect(() => {
    let current = true;
    if (userId && participationId) {
      defaultParticipationActionStorage.get(userId, 'evaluation-edit').then(intent => {
        if (current) setEditIntentState({ userId, epoch, client, participationId, intent, error: false });
      }).catch(() => {
        if (current) setEditIntentState({ userId, epoch, client, participationId, intent: null, error: true });
      });
    }
    return () => { current = false; };
  }, [userId, epoch, client, participationId, reload]);

  useEffect(() => {
    let current = true;
    if (userId && client && participationId) {
      fetchParticipationHistoryItem(client, participationId, { isCurrent: () => current }).then(item => {
        if (current) setHistoryState({ userId, epoch, client, participationId, item, error: null });
      }).catch(() => {
        if (current) setHistoryState(previous => ({ userId, epoch, client, participationId,
          item: previous?.userId === userId && previous?.epoch === epoch && previous?.client === client
            && previous?.participationId === participationId ? previous.item : null,
          error: 'Não foi possível atualizar a participação. Exibindo os últimos dados disponíveis.' }));
      });
    }
    return () => { current = false; };
  }, [client, userId, epoch, participationId, reload]);

  useEffect(() => {
    const refresh = () => setReload(value => value + 1);
    const unsubscribe = navigation?.addListener?.('focus', refresh);
    const subscription = AppState?.addEventListener?.('change', next => {
      if (next === 'active' && navigation?.isFocused?.() !== false) refresh();
    });
    return () => { unsubscribe?.(); subscription?.remove(); };
  }, [navigation]);

  useEffect(() => {
    let current = true;
    setServicesState({ loading: true, items: [], error: null });
    if (valid && userId && client) {
      fetchCompletedExperiences(client, participationId).then(items => {
        if (current) setServicesState({ loading: false, items, error: null });
      }).catch(() => {
        if (current) setServicesState({ loading: false, items: [], error: 'Não foi possível carregar as experiências concluídas.' });
      });
    }
    return () => { current = false; };
  }, [client, userId, epoch, participationId, valid, reload]);

  useEffect(() => {
    let current = true;
    if (!submitted || !client || !userId) {
      setEvaluationState({ loading: false, evaluation: null, error: null });
      return () => { current = false; };
    }
    setEvaluationState({ loading: true, evaluation: null, error: null });
    fetchParticipationEvaluation(client, participationId).then(evaluation => {
      if (current) setEvaluationState({ loading: false, evaluation, error: null });
    }).catch(() => {
      if (current) setEvaluationState({ loading: false, evaluation: null,
        error: 'Não foi possível carregar a avaliação registrada.' });
    });
    return () => { current = false; };
  }, [client, userId, epoch, participationId, submitted, reload]);

  if (!valid) {
    return (
      <AuthBackground solid testID="participation-details-background">
        <StatusBar style="light" />
        <ScreenHeader title="Detalhes da participação" onBack={() => navigation.goBack()} testID="participation-details-header" />
        <View style={styles.messageScreen}>
          <Card variant="elevated" style={styles.unavailableCard}>
            <Badge label="DETALHES INDISPONÍVEIS" variant="warning" />
            <Text style={styles.notice}>
              Os detalhes não estão disponíveis nesta navegação. Volte à aba Eventos e selecione a participação.
            </Text>
          </Card>
        </View>
      </AuthBackground>
    );
  }

  const evaluation = evaluationState.evaluation;
  const ownEditState = editIntentState?.userId === userId && editIntentState?.epoch === epoch
    && editIntentState?.client === client && editIntentState?.participationId === participationId;
  const pendingEdit = ownEditState && editIntentState.intent?.participationId === participationId
    && editIntentState.intent?.evaluationId === evaluation?.id;
  const entry = item.arenaEnteredAt;
  const chronology = chronologyPresentation([item.joinedAt, entry, item.finishedAt]);
  const participationDate = chronologyPresentation([item.joinedAt]).date;
  const statusLabel = `PARTICIPAÇÃO ${participationStatusText(item.status).toLocaleUpperCase('pt-BR')}`;
  const statusVariant = item.status === 'finished' || item.status === 'active' ? 'success' : item.status === 'canceled' ? 'default' : 'warning';
  const finishNotice = ['finished', 'canceled'].includes(item.status) ? exceptionalFinishNotice(item.finishReason) : null;

  return (
    <AuthBackground solid testID="participation-details-background">
      <StatusBar style="light" />
      <ScreenHeader title="Detalhes da participação" onBack={() => navigation.goBack()} testID="participation-details-header" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {ownsHistory && historyState.error ? <><Text style={styles.error} accessibilityRole="alert">{historyState.error}</Text>
          <Button title="Atualizar participação" onPress={() => setReload(value => value + 1)} /></> : null}
        {item.status !== 'finished' ? <Badge label={statusLabel} variant={statusVariant} style={item.status === 'canceled' ? styles.neutralBadge : undefined} /> : null}
        <Text style={styles.title}>{item.event.name}</Text>
        <Text style={styles.participationDate}>{participationDate ?? dateText(item.joinedAt)}</Text>
        <View style={styles.summary} testID="participation-summary">
          <SummaryCard icon="clock" value={durationText(entry, item.finishedAt)} label="Permanência" />
          <SummaryCard icon="check" value={String(item.completedServicesCount)} label="Atendimentos concluídos" />
        </View>
        <Card variant="elevated" padding={spacing.md} style={styles.detailCard}>
          <Text style={styles.section} accessibilityRole="header">Experiências concluídas</Text>
          {servicesState.loading ? <Text style={styles.notice}>Carregando experiências...</Text>
            : servicesState.error ? <><Text style={styles.error}>{servicesState.error}</Text>
              <Button title="Tentar carregar experiências novamente" onPress={() => setReload(value => value + 1)} /></>
              : servicesState.items.length === 0 ? <Text style={styles.notice}>Nenhum atendimento concluído nesta participação.</Text>
                : servicesState.items.map((service, index) => {
                  const times = chronologyPresentation([service.calledAt, service.completedAt]);
                  return <View key={service.id} style={styles.serviceRow} testID={`completed-service-${service.id}`}>
                    <Text style={styles.experienceTitle}>{service.experienceName}</Text>
                    <Text style={styles.station}>Estação: {service.stationLabel}</Text>
                    <Text style={styles.serviceTimes}>Atendimento {index + 1}{times.date ? ` • ${times.date}` : ''}</Text>
                    <Text style={styles.serviceTimes}>Chamada: {times.values[0]} • Conclusão: {times.values[1]}</Text>
                  </View>;
                })}
        </Card>
        <Card variant="elevated" padding={spacing.md} style={[styles.detailCard, styles.evaluationCard]}>
          <Text style={styles.section} accessibilityRole="header">Sua avaliação</Text>
          {submitted ? (
            evaluationState.loading ? <Text style={styles.notice}>Carregando avaliação...</Text>
            : evaluationState.error ? <><Text style={styles.error}>{evaluationState.error}</Text>
              <Button title="Tentar carregar avaliação novamente" onPress={() => setReload(value => value + 1)} /></>
            : evaluation ? (
              <>
                <View style={styles.ratingRow} accessible accessibilityLabel={`${evaluation.rating} de 5 estrelas`} testID="participation-rating">
                  {[1, 2, 3, 4, 5].map(star => (
                    <Text key={star} style={[styles.star, star <= evaluation.rating && styles.starFilled]}
                      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                      testID={`participation-star-${star}-${star <= evaluation.rating ? 'filled' : 'empty'}`}>
                      {star <= evaluation.rating ? '★' : '☆'}
                    </Text>
                  ))}
                </View>
                <Text style={styles.ratingValue}>{evaluation.rating} de 5 estrelas</Text>
                <Text style={styles.note}>Avaliação registrada</Text>
                {evaluation.comment ? <View style={styles.commentBox}>
                  <Text style={styles.commentLabel}>Seu comentário</Text>
                  <Text style={styles.comment}>{evaluation.comment}</Text>
                </View> : null}
                {evaluation.permissions?.canEditRating || evaluation.permissions?.canEditComment || evaluation.permissions?.canAddFirstComment ? (
                  <Button title={evaluation.permissions.canEditRating ? 'Editar avaliação' : 'Adicionar primeiro comentário'}
                    style={styles.actionButton} onPress={() => navigation.navigate('RealEvaluationEdit', { participationId })} />
                ) : <Text style={styles.note}>Edição indisponível conforme o prazo da avaliação.</Text>}
                {pendingEdit ? <Button title="Conferir tentativa anterior" style={styles.actionButton}
                  onPress={() => navigation.navigate('RealEvaluationEdit', { participationId })} /> : null}
                {ownEditState && editIntentState.error ? <Text style={styles.error} accessibilityRole="alert">
                  Não foi possível conferir as tentativas armazenadas. Atualize a participação antes de editar.
                </Text> : null}
              </>
            ) : <Text style={styles.notice}>Avaliação indisponível.</Text>
          ) : item.evaluation.pending ? (
            <>
              <Badge label="AVALIAÇÃO PENDENTE" variant="warning" />
              <Text style={styles.notice}>Sua avaliação está pendente.</Text>
              <Button style={styles.actionButton} title="Avaliar evento" variant="primary" accessibilityLabel="Avaliar este evento"
                onPress={() => navigation.navigate('RealEvaluation', { participationId, historyItem: item })} />
            </>
          ) : <Text style={styles.notice}>Nenhuma avaliação pendente para esta participação.</Text>}
        </Card>
        <Card variant="default" padding={spacing.md} style={styles.detailCard} testID="participation-chronology">
          <Text style={styles.section} accessibilityRole="header">Informações da participação</Text>
          {chronology.date ? <Text style={styles.chronologyDate}>{chronology.date}</Text> : null}
          <DetailRow label="Ingresso" value={chronology.values[0]} />
          <DetailRow divider label="Entrada na Arena" value={chronology.values[1]} />
          <DetailRow divider label="Saída" value={chronology.values[2]} />
          {finishNotice ? <View accessibilityRole="text" testID="participation-exceptional-finish" style={styles.finishNotice}>
            <Text style={styles.label}>{finishNotice.title}</Text>
            <Text style={styles.note}>{finishNotice.message}</Text>
          </View> : null}
        </Card>
      </ScrollView>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  messageScreen: { flex: 1, justifyContent: 'center', padding: spacing.layout.screenPaddingHorizontal },
  content: { flexGrow: 1, paddingHorizontal: spacing.layout.screenPaddingHorizontal, paddingTop: spacing.xs, paddingBottom: spacing.xxxl },
  title: { ...typography.titleLarge, color: colors.text.primary, marginTop: spacing.sm },
  participationDate: { ...typography.bodySmall, color: colors.text.secondary, marginTop: spacing.xs },
  chronologyDate: { ...typography.caption, color: colors.text.secondary, marginBottom: spacing.xs },
  serviceRow: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingVertical: spacing.md },
  station: { ...typography.body, color: colors.text.primary },
  serviceTimes: { ...typography.caption, color: colors.text.secondary, marginTop: spacing.xs },
  note: { ...typography.bodySmall, color: colors.text.secondary, marginTop: spacing.sm },
  section: { ...typography.titleSmall, color: colors.text.primary, marginBottom: spacing.xs },
  detailCard: { alignItems: 'stretch', marginTop: spacing.md, backgroundColor: participantColors.surface, borderColor: colors.border.subtle },
  unavailableCard: { backgroundColor: participantColors.surface, borderColor: colors.semantic.warning },
  evaluationCard: { borderColor: colors.border.subtle },
  experienceTitle: { ...typography.titleSmall, color: colors.text.primary, marginBottom: spacing.xxs },
  neutralBadge: { backgroundColor: colors.background.base },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.xs, paddingVertical: spacing.xs },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border.subtle },
  finishNotice: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing.sm },
  label: { ...typography.caption, color: '#B5B5C9', flexShrink: 1 },
  value: { ...typography.body, color: colors.text.primary, fontWeight: '600', flexGrow: 1, flexShrink: 1, flexBasis: 170, textAlign: 'right' },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  summaryCard: { flexGrow: 1, flexShrink: 1, flexBasis: 140, alignItems: 'flex-start', paddingVertical: spacing.md, backgroundColor: participantColors.surface, borderColor: colors.border.subtle },
  summaryIcon: { padding: spacing.xs, borderRadius: spacing.sm, backgroundColor: participantColors.selected },
  summaryValue: { ...typography.titleMedium, fontSize: 22, lineHeight: 28, color: participantColors.accent, marginTop: spacing.sm },
  summaryLabel: { ...typography.bodySmall, color: colors.text.secondary, marginTop: spacing.sm },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  star: { color: colors.text.muted, fontSize: 35, lineHeight: 42 },
  starFilled: { color: colors.semantic.warning },
  ratingValue: { ...typography.titleSmall, color: colors.text.primary, marginTop: spacing.sm },
  notice: { ...typography.body, color: colors.text.secondary, marginTop: spacing.md },
  error: { ...typography.body, color: '#FF9AAE', marginTop: spacing.md },
  commentBox: { backgroundColor: participantColors.selected, borderRadius: 10, padding: spacing.md, marginTop: spacing.md },
  commentLabel: { ...typography.caption, color: participantColors.accent },
  comment: { ...typography.body, color: colors.text.secondary, marginTop: spacing.xs },
  actionButton: { marginTop: spacing.lg },
});
