import participantColors from '../../theme/participantColors';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useContext, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground, Badge, Button, Card, LineIcon, ScreenHeader } from '../../components/ui';
import { ParticipationContext } from '../../context/ParticipationContext';
import { colors, radii, spacing, typography } from '../../theme';
import {
  blockingAction, describeBlockingReasons, describeEventAvailability, describeQueueConfiguration,
} from '../../utils/eventEntryPresentation';
import { describeEventSchedule, formatInstantParts } from '../../utils/eventTime';

const MAIN_TABS = { index: 0, routes: [{ name: 'MainTabs' }] };

/**
 * Confirmação de ingresso. `route.params` é só o contexto inicial (qual evento foi consultado);
 * a situação exibida e a liberação do botão vêm do store de ingresso, revalidado no servidor
 * ao voltar o foco, ao voltar ao primeiro plano, manualmente e após recusas definitivas.
 */
export default function EventConfirmationScreen({ navigation, route }) {
  const {
    admission, confirmEventEntry, retryEntrySync, revalidateEventEntry, reconcileEntryIntent,
    repeatPreviousEntry, abandonPreviousEntry, isCurrentAdmission, refreshParticipation,
  } = useContext(ParticipationContext);
  const initial = route?.params ?? {};
  const eventId = initial.event?.id;
  const inFlight = useRef(false);
  const focused = useIsFocused();
  const wasFocused = useRef(focused);
  const live = useRef(null);
  // Repetir e cancelar exigem uma segunda confirmação explícita do participante.
  const [pendingChoice, setPendingChoice] = useState(null);

  const current = Boolean(eventId) && admission?.event?.id === eventId;
  const event = current ? admission.event : initial.event;
  const eligibilityStatus = current ? admission.eligibilityStatus ?? 'none' : 'none';
  const officialEligibility = current && eligibilityStatus === 'fresh' ? admission.eligibility ?? null : null;
  const revalidating = eligibilityStatus === 'revalidating';
  const busy = current && ['joining', 'looking_up'].includes(admission.status);
  const confirmed = current && Boolean(admission.confirmedParticipationId);
  const uncertain = current && admission.status === 'uncertain';
  const pendingIntent = current ? admission.pendingIntent ?? null : null;
  const recovery = current ? admission.recovery ?? { status: 'idle', message: null, action: null } : null;
  const recovering = recovery?.status === 'checking';
  // R02: qualquer tentativa anterior não resolvida (deste ou de outro evento) é tratada pelo cartão
  // de recuperação, independentemente da elegibilidade para um novo ingresso.
  const showRecovery = Boolean(pendingIntent);
  const canChoose = Boolean(pendingIntent) && !pendingIntent.unreadable && !pendingIntent.confirmed;
  const blocked = Boolean(officialEligibility && !officialEligibility.eligible);
  const admissionsClosed = blocked && officialEligibility.blockingReasons.includes('EVENT_REGISTRATION_CLOSED');
  const canConfirm = Boolean(officialEligibility?.eligible) && !busy && !recovering && !showRecovery
    && admission?.status !== 'complete';
  const canSyncConfirmed = confirmed && !busy && !recovering && !showRecovery && admission.status !== 'complete';
  const intentEvent = !pendingIntent || pendingIntent.unreadable ? null
    : pendingIntent.sameEvent ? 'neste evento'
      : pendingIntent.eventName ? `no evento “${pendingIntent.eventName}”` : 'em outro evento';

  const schedule = describeEventSchedule(event);
  const endParts = formatInstantParts(event?.officialEndsAt, event?.timezone);
  const startDisplay = schedule.date && schedule.start ? `${schedule.date} às ${schedule.start}` : null;
  const endDisplay = endParts ? `${endParts.date} às ${endParts.time}` : null;
  const availability = officialEligibility ? describeEventAvailability(officialEligibility)
    : revalidating ? { label: 'ATUALIZANDO SITUAÇÃO', variant: 'default' }
      : { label: 'SITUAÇÃO NÃO CONFIRMADA', variant: 'warning' };
  const queue = describeQueueConfiguration(event, officialEligibility);
  const scheduleNotice = admissionsClosed
    ? 'Os horários abaixo são a programação original e não valem mais como prazo.'
    : null;
  const action = blocked ? blockingAction(officialEligibility.blockingReasons) : null;

  function revalidate() {
    if (!current || typeof revalidateEventEntry !== 'function') return Promise.resolve(null);
    return revalidateEventEntry();
  }
  live.current = { revalidate, focused };

  // Volta de foco (ex.: retorno do questionário): revalidar no servidor, nunca pelos parâmetros.
  useEffect(() => {
    const previous = wasFocused.current;
    wasFocused.current = focused;
    if (focused && previous === false) void live.current.revalidate();
  }, [focused]);

  // Retorno ao primeiro plano com a tela visível.
  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') return undefined;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && previous !== 'active' && live.current.focused) void live.current.revalidate();
      previous = next;
    });
    return () => subscription?.remove?.();
  }, []);

  async function handleConfirmEntry() {
    if (inFlight.current || !(admissionsClosed ? canSyncConfirmed : canConfirm) || !isCurrentAdmission()) return;
    inFlight.current = true;
    try {
      // Após resultado incerto, confirm reutiliza a mesma intenção e chave salvas.
      const result = confirmed ? await retryEntrySync() : await confirmEventEntry(event.id);
      if (!isCurrentAdmission()) return;
      if (result?.kind === 'complete') navigation.reset(MAIN_TABS);
      else if (result?.kind === 'historical' || result?.revalidate) await revalidate();
    } finally {
      inFlight.current = false;
    }
  }

  async function runRecovery(action) {
    if (inFlight.current || recovering || typeof action !== 'function') return;
    inFlight.current = true;
    setPendingChoice(null);
    try {
      const result = await action();
      if (!isCurrentAdmission()) return;
      if (result?.kind === 'resolved' && result.outcome === 'current') {
        if (typeof refreshParticipation === 'function') void refreshParticipation();
        navigation.reset(MAIN_TABS);
      } else if (result?.kind === 'resolved') {
        await revalidate();
      }
    } finally {
      inFlight.current = false;
    }
  }

  function goHome() {
    if (typeof refreshParticipation === 'function') void refreshParticipation();
    navigation.reset(MAIN_TABS);
  }

  const message = !current ? 'Consulte novamente o evento para confirmar o ingresso.' : admission?.error;
  const historical = current && admission.outcome === 'historical';
  const buttonTitle = busy ? 'Aguarde...' : confirmed ? 'Atualizar participação' : 'Confirmar entrada';

  return (
    <AuthBackground solid testID="event-confirmation-background">
      <StatusBar style="light" />
      <ScreenHeader title={admissionsClosed ? 'Entradas encerradas' : 'Confirmar entrada'}
        onBack={() => navigation.goBack()} testID="event-confirmation-header" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroSection}>
          <Text style={styles.eventName} numberOfLines={3} accessibilityRole="header">{event?.name}</Text>
          {!admissionsClosed ? <View style={styles.statusRow}>
            <View accessible accessibilityLabel={`Situação do evento: ${availability.label}`} testID="event-confirmation-status">
              <Badge palette={participantColors} label={availability.label} variant={availability.variant}
                size={availability.variant === 'success' ? 'sm' : 'md'} />
            </View>
          </View> : null}
          {current && eligibilityStatus === 'error' ? (
            <Button palette={participantColors} title="Tentar novamente" variant="secondary" size="sm"
              accessibilityLabel="Tentar novamente atualizar a situação do evento"
              onPress={() => { void revalidate(); }} disabled={busy || recovering}
              style={styles.retryStatus} testID="event-confirmation-retry-status" />
          ) : null}
        </View>

        {admissionsClosed ? (
          <View style={styles.closedCard} accessibilityRole="alert" testID="event-confirmation-blocked">
            <LineIcon name="door" color={colors.text.secondary} size={24} />
            <Text style={styles.closedText}>Não é mais possível entrar neste evento.</Text>
          </View>
        ) : blocked ? (
          <View style={styles.blockedCard} accessibilityRole="alert" testID="event-confirmation-blocked">
            <Badge palette={participantColors} label="ENTRADA INDISPONÍVEL" variant="danger" />
            {describeBlockingReasons(officialEligibility.blockingReasons).map(text => (
              <Text key={text} style={styles.blockedText}>{text}</Text>
            ))}
            {action === 'questionnaire' ? (
              <Button palette={participantColors}
                title="Completar questionário"
                variant="secondary"
                onPress={() => navigation.navigate('ProfileQuestionnaire', { returnTo: 'EventConfirmation' })}
                style={styles.blockedAction}
              />
            ) : null}
            {action === 'home' ? (
              <Button palette={participantColors} title="Voltar ao início" variant="secondary" onPress={goHome} style={styles.blockedAction} />
            ) : null}
          </View>
        ) : null}

        {showRecovery ? (
          <View style={styles.recoveryCard} accessibilityRole="alert" testID="event-confirmation-recovery">
            <Badge palette={participantColors} label="TENTATIVA ANTERIOR" variant="warning" />
            <Text style={styles.recoveryText}>
              {pendingIntent.unreadable
                ? 'Não foi possível ler uma tentativa de ingresso guardada neste aparelho.'
                : pendingIntent.confirmed
                  ? `Seu ingresso anterior ${intentEvent} foi registrado. Verifique para continuar a partir dele.`
                  : `Existe uma tentativa de ingresso anterior ${intentEvent} cujo resultado ainda não foi confirmado.${
                    pendingIntent.sameEvent ? '' : ' Resolva essa tentativa antes de entrar neste evento.'}`}
            </Text>
            <Text style={styles.recoveryHint}>Verificar apenas consulta o servidor e não cria nenhum ingresso.</Text>
            {recovery?.message ? (
              <Text style={styles.recoveryMessage} testID="event-confirmation-recovery-message">{recovery.message}</Text>
            ) : null}
            {pendingChoice === 'repeat' ? (
              <View style={styles.choiceBox} testID="event-confirmation-repeat-confirm">
                <Text style={styles.choiceText}>
                  {`Repetir a tentativa ${intentEvent} pode concluir seu ingresso nesse evento, caso ele ainda não tenha sido registrado.`}
                </Text>
                <Button palette={participantColors} title="Sim, repetir ingresso" variant="primary" size="md" onPress={() => runRecovery(repeatPreviousEntry)}
                  disabled={recovering || busy} style={styles.choiceAction} />
                <Button palette={participantColors} title="Voltar" accessibilityLabel="Voltar sem alterar a tentativa anterior" variant="ghost" size="sm"
                  onPress={() => setPendingChoice(null)} style={styles.choiceAction} testID="event-confirmation-choice-back" />
              </View>
            ) : pendingChoice === 'abandon' ? (
              <View style={styles.choiceBox} testID="event-confirmation-abandon-confirm">
                <Text style={styles.choiceText}>
                  Cancelar a tentativa impede definitivamente que ela seja concluída. Se o ingresso já tiver sido registrado, ele será mantido.
                </Text>
                <Button palette={participantColors} title="Sim, cancelar tentativa" variant="secondary" size="md" onPress={() => runRecovery(abandonPreviousEntry)}
                  disabled={recovering || busy} style={styles.choiceAction} />
                <Button palette={participantColors} title="Voltar" accessibilityLabel="Voltar sem alterar a tentativa anterior" variant="ghost" size="sm"
                  onPress={() => setPendingChoice(null)} style={styles.choiceAction} testID="event-confirmation-choice-back" />
              </View>
            ) : (
              <>
                <Button palette={participantColors}
                  title={recovering && recovery.action === 'verify' ? 'Verificando...'
                    : recovery?.status === 'unconfirmed' ? 'Verificar novamente' : 'Verificar tentativa anterior'}
                  variant="secondary"
                  onPress={() => runRecovery(reconcileEntryIntent)}
                  disabled={recovering || busy || pendingIntent.unreadable}
                  style={styles.blockedAction}
                  testID="event-confirmation-reconcile-button"
                />
                {canChoose ? (
                  <>
                    <Button palette={participantColors} title={recovering && recovery.action === 'repeat' ? 'Repetindo...' : 'Repetir ingresso anterior'}
                      variant="ghost" size="md" onPress={() => setPendingChoice('repeat')} disabled={recovering || busy}
                      style={styles.choiceAction} testID="event-confirmation-repeat-button" />
                    <Button palette={participantColors} title={recovering && recovery.action === 'abandon' ? 'Cancelando...' : 'Cancelar tentativa anterior'}
                      variant="ghost" size="md" onPress={() => setPendingChoice('abandon')} disabled={recovering || busy}
                      style={styles.choiceAction} testID="event-confirmation-abandon-button" />
                  </>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {queue && !admissionsClosed ? (
          <View style={styles.queueCard} testID="event-confirmation-queue-info">
            <LineIcon name={event.externalQueueEnabled ? 'queue' : 'door'} color={participantColors.accent} size={22} />
            <View style={styles.flexText}>
              <Text style={styles.queueTitle}>{event.externalQueueEnabled && officialEligibility?.eligible ? 'Entrada por fila' : queue.title}</Text>
              <Text style={styles.queueText}>{event.externalQueueEnabled && officialEligibility?.eligible
                ? 'Ao confirmar, você entra na fila e aguarda a liberação da equipe.' : queue.text}</Text>
            </View>
          </View>
        ) : null}

        <Card palette={participantColors} variant="default" padding={spacing.md} style={[styles.eventCard, !admissionsClosed && styles.openSchedule]} testID="event-confirmation-card">
          <Text style={styles.cardTitle}>{admissionsClosed ? 'Programação original' : 'Programação do evento'}</Text>
          {scheduleNotice ? (
            <Text style={styles.scheduleNotice} testID="event-confirmation-schedule-notice">
              {scheduleNotice}
            </Text>
          ) : null}
          <Detail prominent={!admissionsClosed} icon="calendar" label="Início do evento" value={startDisplay} />
          <Detail prominent={!admissionsClosed} divider icon="door" label="Encerramento das entradas" value={endDisplay} />
        </Card>

        {message && (!admissionsClosed || uncertain || historical || confirmed) ? (
          <Text style={[styles.messageText, (uncertain || historical) && styles.warningText]} accessibilityRole="alert"
            testID="event-confirmation-message">
            {message}
          </Text>
        ) : null}

        {admissionsClosed ? (
          <>
            {canSyncConfirmed ? <Button palette={participantColors} title="Atualizar participação" variant="secondary"
              onPress={handleConfirmEntry} style={styles.confirmButton} /> : null}
            <Button palette={participantColors} title="Voltar" variant="secondary" onPress={() => navigation.goBack()}
              style={styles.confirmButton} testID="event-confirmation-closed-back" />
          </>
        ) : <Button palette={participantColors}
          title={buttonTitle}
          variant="primary"
          onPress={handleConfirmEntry}
          disabled={!canConfirm}
          style={styles.confirmButton}
          testID="event-confirmation-confirm-button"
        />}
      </ScrollView>
    </AuthBackground>
  );
}

function Detail({ icon, label, value, prominent, divider }) {
  if (!value) return null;
  return (
    <View style={[styles.detailRow, prominent && styles.openScheduleRow, divider && styles.scheduleDivider]} accessible accessibilityLabel={`${label}: ${value}`}>
      <LineIcon name={icon} color={participantColors.accent} size={20} style={styles.detailIcon} />
      <View style={styles.detailTextBlock}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, prominent && styles.openScheduleValue]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.layout.screenPaddingHorizontal,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  heroSection: {
    marginBottom: spacing.lg,
  },
  eventName: {
    ...typography.titleLarge,
    color: colors.text.primary,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  retryStatus: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  choiceBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.semantic.warning,
  },
  choiceText: {
    ...typography.body,
    color: colors.text.primary,
  },
  choiceAction: {
    marginTop: spacing.sm,
  },
  eventCard: {
    alignItems: 'stretch',
    marginTop: spacing.md,
    borderColor: colors.border.subtle,
  },
  openSchedule: { backgroundColor: participantColors.surface, padding: spacing.lg },
  openScheduleRow: { paddingVertical: spacing.md },
  openScheduleValue: { ...typography.titleSmall, color: colors.text.primary },
  scheduleDivider: { borderTopWidth: 1, borderTopColor: colors.border.subtle, marginTop: spacing.xs },
  cardTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  scheduleNotice: {
    ...typography.bodySmall,
    color: colors.text.secondary,
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  detailIcon: {
    marginHorizontal: 2,
  },
  detailTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.text.secondary,
  },
  detailValue: {
    ...typography.body,
    color: colors.text.primary,
    marginTop: spacing.xxs,
  },
  flexText: {
    flex: 1,
    minWidth: 0,
  },
  queueCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: participantColors.surface,
  },
  queueTitle: {
    ...typography.titleSmall,
    color: colors.text.primary,
  },
  queueText: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  blockedCard: {
    backgroundColor: colors.semantic.dangerBg,
    borderColor: colors.semantic.danger,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  closedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: participantColors.surface,
    borderColor: colors.border.subtle,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  closedText: { ...typography.bodyLarge, flex: 1, color: colors.text.primary },
  blockedText: {
    ...typography.body,
    color: '#FF9AAE',
    marginTop: spacing.md,
  },
  blockedAction: {
    marginTop: spacing.lg,
  },
  recoveryCard: {
    backgroundColor: colors.semantic.warningBg,
    borderColor: colors.semantic.warning,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  recoveryText: {
    ...typography.body,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  recoveryHint: {
    ...typography.bodySmall,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  recoveryMessage: {
    ...typography.body,
    color: colors.semantic.warning,
    marginTop: spacing.md,
  },
  messageText: {
    ...typography.body,
    color: '#FF9AAE',
    marginTop: spacing.lg,
  },
  warningText: {
    color: colors.semantic.warning,
  },
  confirmButton: {
    marginTop: spacing.lg,
  },
});
