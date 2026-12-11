import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Crypto from 'expo-crypto';
import { ActivityIndicator, AppState, Image, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';

import CatalogIcon from '../../components/ui/CatalogIcon';
import { AuthBackground, Badge, Button, Card, LineIcon } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { createArenaQueueCoordinator, describeArenaError, QUEUE_LEFT_NEUTRAL_MESSAGE,
  QUEUE_WITHDRAWN_MESSAGE } from '../../services/arenaQueueService';
import { defaultArenaQueueIntentStorage, defaultArenaWithdrawalIntentStorage } from '../../services/arenaQueueIntentStorage';
import { createParticipationActionCoordinator, describeParticipationActionError } from '../../services/participationActionService';
import { fetchCurrentArenaEventName, fetchPendingEvaluationHistoryItem } from '../../services/participationHistoryService';
import ParticipantDialog from '../../components/ui/ParticipantDialog';
import { createQueueAlertManager, sharedCallAlertMemory } from '../../services/queueAlertService';
import { colors, radii, spacing, typography } from '../../theme';
import participantColors from '../../theme/participantColors';
import { createArenaResultFeedback, describeArenaResult, formatConfirmedAt, formatExperienceCount, formatQueuePosition, formatWaitingCount } from '../../utils/arenaQueuePresentation';

// Variações locais violeta da R01; não alteram o tema dos demais módulos.
const arenaPalette = { surface: '#191326', secondary: '#181626', selected: participantColors.selected,
  position: participantColors.selected, border: participantColors.primary, accent: participantColors.accent, support: '#C4BBD2' };

/** Tela real de participação ativa. Sem alterações de domínio feitas em estado React. */
export default function RealArenaScreen({ participation, refreshParticipation, onOpenEvaluation }) {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const userId = auth?.user?.id;
  const participationId = participation.id;
  const eventId = participation.eventId;
  const client = auth?.httpClient;
  const getEpoch = auth?.getSessionEpoch;
  const epoch = typeof getEpoch === 'function' ? getEpoch() : null;
  const focused = useRef(false);
  const focusGeneration = useRef(0);
  const finishedRef = useRef(false);
  const readSeqRef = useRef(0);
  const activeReadSeqRef = useRef(0);
  const activeReadFocusGenRef = useRef(0);
  const initialReadDoneRef = useRef(false);
  const lastSessionKeyRef = useRef(null);
  const resumingFromBackgroundRef = useRef(false);
  const [state, setState] = useState(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // Erros de ações não são apagados por leituras.
  const [notice, setNotice] = useState(null);
  const [syncStale, setSyncStale] = useState(false);
  const [finished, setFinished] = useState(false);
  const [readError, setReadError] = useState(null);
  const [eventNameState, setEventNameState] = useState(null);
  const [eventNameAttempt, setEventNameAttempt] = useState(0);
  const [withdrawChoice, setWithdrawChoice] = useState(null);
  const [showDialogs, setShowDialogs] = useState(false);
  const [finishChoice, setFinishChoice] = useState(null);
  const finishChoiceRef = useRef(null);
  const [resultNotice, setResultNotice] = useState(null);
  const resultFeedback = useRef(null);
  if (!resultFeedback.current) resultFeedback.current = createArenaResultFeedback();
  const eventNameKey = `${userId ?? ''}:${epoch ?? ''}:${participationId}:${eventId}`;
  const eventNameKeyRef = useRef(eventNameKey);
  eventNameKeyRef.current = eventNameKey;
  const busyRef = useRef(false);
  const alertManagerRef = useRef(null);
  const mountedRef = useRef(false);
  const operationRef = useRef(null);
  const appStateRef = useRef(AppState?.currentState || 'active');

  const sessionKey = `${userId ?? ''}:${epoch ?? ''}:${participationId}`;
  const dialogScope = JSON.stringify([userId, auth?.sessionId ?? null, epoch, participationId]);
  useEffect(() => {
    let current = true;
    const isCurrent = () => current && eventNameKeyRef.current === eventNameKey
      && authRef.current?.isAuthenticated === true && authRef.current?.user?.id === userId
      && typeof getEpoch === 'function' && getEpoch() === epoch;
    setEventNameState({ key: eventNameKey, loading: true, name: null, error: false });
    (async () => {
      try {
        const name = await fetchCurrentArenaEventName(client, participationId, eventId, { isCurrent });
        if (isCurrent()) setEventNameState({ key: eventNameKey, loading: false, name, error: !name });
      } catch {
        if (isCurrent()) setEventNameState({ key: eventNameKey, loading: false, name: null, error: true });
      }
    })();
    return () => { current = false; };
  }, [client, userId, getEpoch, epoch, participationId, eventId, eventNameKey, eventNameAttempt]);
  if (lastSessionKeyRef.current !== sessionKey) {
    lastSessionKeyRef.current = sessionKey;
    initialReadDoneRef.current = false;
    activeReadSeqRef.current = 0;
    activeReadFocusGenRef.current = 0;
    readSeqRef.current += 1;
  }

  useEffect(() => {
    mountedRef.current = true;
    busyRef.current = false;
    operationRef.current = null;
    setBusy(false);
    return () => {
      mountedRef.current = false;
      operationRef.current = null;
      busyRef.current = false;
      readSeqRef.current += 1;
    };
  }, [sessionKey]);

  const sameSession = useCallback(() => mountedRef.current && lastSessionKeyRef.current === sessionKey
    && authRef.current?.isAuthenticated === true && authRef.current?.user?.id === userId
    && typeof getEpoch === 'function' && getEpoch() === epoch, [sessionKey, userId, getEpoch, epoch]);

  useEffect(() => {
    resultFeedback.current.select(dialogScope);
    setResultNotice(null);
  }, [dialogScope]);

  const observeResults = useCallback(nextState => {
    if (!focused.current || appStateRef.current !== 'active' || finishedRef.current || !sameSession()) return;
    setResultNotice({ scope: dialogScope, item: resultFeedback.current.observe(dialogScope, nextState.recentResults) });
  }, [dialogScope, sameSession]);

  const releaseOperation = (operation) => {
    if (operationRef.current !== operation) return false;
    operationRef.current = null;
    busyRef.current = false;
    if (!sameSession()) return false;
    setBusy(false); // Blur invalida resultados, mas não a limpeza da mesma operação montada.
    return true;
  };
  if (!alertManagerRef.current) {
    alertManagerRef.current = createQueueAlertManager({
      getIdentity: () => {
        const a = authRef.current;
        return a?.isAuthenticated && a.user?.id
          ? { userId: a.user.id, sessionId: a.sessionId ?? null,
            epoch: typeof a.getSessionEpoch === 'function' ? a.getSessionEpoch() : null }
          : null;
      },
      // PARTICIPANTE-02 (§6): memória única do app; trocar de tela não repete a vibração da mesma ocorrência.
      memory: sharedCallAlertMemory,
      isAppActive: () => (typeof AppState !== 'undefined' && AppState.currentState ? AppState.currentState === 'active' : true),
      vibrate: () => {
        try {
          Vibration?.vibrate?.(500);
        } catch {
          // Falha silenciosa caso vibração não seja suportada
        }
      },
    });
  }

  const context = useMemo(() => ({ userId, participationId, eventId }), [userId, participationId, eventId]);
  const coordinator = useMemo(() => createArenaQueueCoordinator({
    client,
    storage: defaultArenaQueueIntentStorage,
    withdrawalStorage: defaultArenaWithdrawalIntentStorage,
    createKey: () => Crypto.randomUUID(),
    isCurrent: () => mountedRef.current && focused.current && lastSessionKeyRef.current === sessionKey
      && authRef.current?.isAuthenticated === true && authRef.current?.user?.id === userId
      && typeof getEpoch === 'function' && getEpoch() === epoch,
  }), [client, getEpoch, epoch, userId, sessionKey]);
  const completion = useMemo(() => createParticipationActionCoordinator({
    client,
    isCurrent: () => authRef.current?.isAuthenticated === true && authRef.current?.user?.id === userId
      && typeof getEpoch === 'function' && getEpoch() === epoch,
  }), [client, getEpoch, epoch, userId]);

  const refresh = useCallback(async () => {
    if (
      !focused.current ||
      appStateRef.current !== 'active' ||
      busyRef.current ||
      finishedRef.current ||
      (activeReadSeqRef.current !== 0 && activeReadFocusGenRef.current === focusGeneration.current)
    ) {
      return;
    }
    const currentSeq = ++readSeqRef.current;
    const currentFocusGen = focusGeneration.current;
    activeReadSeqRef.current = currentSeq;
    activeReadFocusGenRef.current = currentFocusGen;
    setLoading(true);
    setReadError(null);
    try {
      const next = await coordinator.read(context);
      if (
        focused.current &&
        !busyRef.current &&
        !finishedRef.current &&
        focusGeneration.current === currentFocusGen &&
        currentSeq === readSeqRef.current &&
        authRef.current?.isAuthenticated === true &&
        authRef.current?.user?.id === userId &&
        (typeof getEpoch !== 'function' || getEpoch() === epoch)
      ) {
        stateRef.current = next;
        setState(next);
        observeResults(next);
        setReadError(null);
        // PARTICIPANTE-02 (C-15): saída pendente cuja entrada sumiu → feedback neutro, nunca "sucesso".
        setNotice(next.withdrawalOutcome === 'entry_gone' ? QUEUE_LEFT_NEUTRAL_MESSAGE : null);
        setSyncStale(false);
        const isInitial = !initialReadDoneRef.current;
        initialReadDoneRef.current = true;
        const isResuming = resumingFromBackgroundRef.current;
        resumingFromBackgroundRef.current = false;
        alertManagerRef.current?.checkAndAlert({
          queueEntry: next.currentQueueEntry,
          participationId,
          isInitial,
          isResuming,
        });
      }
    } catch (err) {
      if (
        focused.current &&
        !busyRef.current &&
        !finishedRef.current &&
        focusGeneration.current === currentFocusGen &&
        currentSeq === readSeqRef.current
      ) {
        if (stateRef.current) {
          setSyncStale(true);
        } else {
          setReadError(describeArenaError(err));
        }
      }
    } finally {
      if (activeReadSeqRef.current === currentSeq) {
        activeReadSeqRef.current = 0;
        activeReadFocusGenRef.current = 0;
      }
      if (
        focused.current &&
        focusGeneration.current === currentFocusGen &&
        currentSeq === readSeqRef.current
      ) {
        setLoading(false);
      }
    }
  }, [coordinator, context, participationId, userId, epoch, getEpoch, observeResults]);

  const syncSilent = useCallback(async () => {
    if (
      !focused.current ||
      appStateRef.current !== 'active' ||
      busyRef.current ||
      finishedRef.current ||
      (activeReadSeqRef.current !== 0 && activeReadFocusGenRef.current === focusGeneration.current)
    ) {
      return;
    }
    const currentSeq = ++readSeqRef.current;
    const currentFocusGen = focusGeneration.current;
    activeReadSeqRef.current = currentSeq;
    activeReadFocusGenRef.current = currentFocusGen;
    try {
      const next = await coordinator.read(context);
      if (
        focused.current &&
        !busyRef.current &&
        !finishedRef.current &&
        focusGeneration.current === currentFocusGen &&
        currentSeq === readSeqRef.current &&
        authRef.current?.isAuthenticated === true &&
        authRef.current?.user?.id === userId &&
        (typeof getEpoch !== 'function' || getEpoch() === epoch)
      ) {
        stateRef.current = next;
        setState(next);
        observeResults(next);
        setReadError(null);
        // PARTICIPANTE-02 (G1): como em `refresh`, uma leitura oficial encerra avisos anteriores.
        // Sem isso, o aviso de ingresso reaparecia quando a fila sumia após conclusão/ausência.
        setNotice(next.withdrawalOutcome === 'entry_gone' ? QUEUE_LEFT_NEUTRAL_MESSAGE : null);
        setLoading(false);
        setSyncStale(false);
        const isInitial = !initialReadDoneRef.current;
        initialReadDoneRef.current = true;
        const isResuming = resumingFromBackgroundRef.current;
        resumingFromBackgroundRef.current = false;
        alertManagerRef.current?.checkAndAlert({
          queueEntry: next.currentQueueEntry,
          participationId,
          isInitial,
          isResuming,
        });
      }
    } catch {
      // Preserva o último estado válido se a conexão falhar e exibe aviso discreto
      if (
        focused.current &&
        !busyRef.current &&
        !finishedRef.current &&
        focusGeneration.current === currentFocusGen &&
        currentSeq === readSeqRef.current
      ) {
        setSyncStale(true);
      }
    } finally {
      if (activeReadSeqRef.current === currentSeq) {
        activeReadSeqRef.current = 0;
        activeReadFocusGenRef.current = 0;
      }
    }
  }, [coordinator, context, participationId, userId, epoch, getEpoch, observeResults]);

  // Continua observando suspensão mesmo quando outra aba está focada.
  useEffect(() => {
    const subscription = AppState?.addEventListener?.('change', (nextState) => {
      const previous = appStateRef.current;
      appStateRef.current = nextState;
      if (nextState !== 'active') {
        setWithdrawChoice(null);
        resumingFromBackgroundRef.current = true;
        readSeqRef.current += 1; // Uma leitura anterior não pode consumir a referência de retomada.
        activeReadSeqRef.current = 0;
        activeReadFocusGenRef.current = 0;
        if (mountedRef.current) setLoading(false);
      } else if (previous !== 'active') {
        resumingFromBackgroundRef.current = true;
        if (focused.current) void syncSilent();
      }
    });
    return () => subscription?.remove?.();
  }, [syncSilent]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    setShowDialogs(true);
    focusGeneration.current += 1;
    void refresh();

    const isCurrentReadInFlight = () =>
      activeReadSeqRef.current !== 0 && activeReadFocusGenRef.current === focusGeneration.current;

    const timer = typeof setInterval === 'function' ? setInterval(() => {
      if (focused.current && appStateRef.current === 'active' && !busyRef.current && !isCurrentReadInFlight()) {
        void syncSilent();
      }
    }, 5000) : null;
    timer?.unref?.();

    return () => {
      focused.current = false;
      setShowDialogs(false);
      setWithdrawChoice(null);
      finishChoiceRef.current = null;
      setFinishChoice(null);
      focusGeneration.current += 1;
      activeReadSeqRef.current = 0;
      activeReadFocusGenRef.current = 0;
      if (timer && typeof clearInterval === 'function') clearInterval(timer);
    };
  }, [refresh, syncSilent]));

  /**
   * PARTICIPANTE-02 (§3): só um estado relido oficialmente após a operação substitui o exibido e encerra
   * o aviso de desatualização. Sem releitura (`state: null`), o último estado confirmado permanece na
   * tela marcado como desatualizado, com a recuperação segura de "Tentar novamente".
   */
  const applyOperationState = (result) => {
    if (!result.state) {
      if (result.lastKnown) { stateRef.current = result.lastKnown; setState(result.lastKnown); }
      if (result.kind !== 'busy' && stateRef.current) setSyncStale(true);
      return;
    }
    readSeqRef.current += 1;
    stateRef.current = result.state;
    setState(result.state);
    observeResults(result.state);
    setSyncStale(false);
    const isInitial = !initialReadDoneRef.current;
    initialReadDoneRef.current = true;
    alertManagerRef.current?.checkAndAlert({
      queueEntry: result.state.currentQueueEntry,
      participationId,
      isInitial,
      // O resultado pode vir de uma escrita iniciada antes da suspensão.
      isResuming: resumingFromBackgroundRef.current,
    });
  };

  const join = async (experienceId) => {
    if (busyRef.current || !focused.current || !sameSession() || loading || !state) return;
    // Invalida leituras automáticas (polling) anteriores que ainda estejam pendentes
    readSeqRef.current += 1;
    activeReadSeqRef.current = 0;
    activeReadFocusGenRef.current = 0;
    busyRef.current = true;
    const operation = {};
    operationRef.current = operation;
    setBusy(true);
    setError(null);
    setNotice(null);
    const joinFocusGen = focusGeneration.current;
    try {
      const result = await coordinator.join(context, experienceId);
      if (
        !focused.current ||
        operationRef.current !== operation || !sameSession() ||
        focusGeneration.current !== joinFocusGen ||
        finishedRef.current
      ) {
        return;
      }
      applyOperationState(result);
      if (result.kind === 'confirmed') {
        setNotice('Entrada na fila confirmada pelo servidor.');
        void authRef.current?.requestPushPermission?.();
      }
      else if (result.kind === 'already') setNotice('Você já possui uma entrada na fila.');
      else if (result.kind === 'pending_other') setError('Há outra tentativa de fila pendente nesta conta. Nenhuma nova entrada foi enviada.');
      else if (result.kind === 'pending_withdrawal') setError('Há uma saída de fila aguardando confirmação. Confira antes de entrar em outra fila.');
      else if (result.kind === 'closed') setError('Esta experiência não está mais aceitando entradas.');
      else if (result.kind === 'busy') return;
      else setError(result.message || 'Entrada não confirmada. Atualize e repita somente com a mesma chave.');
    } catch (err) {
      if (sameSession() && operationRef.current === operation && focused.current
        && focusGeneration.current === joinFocusGen) setError(describeArenaError(err));
    } finally {
      if (releaseOperation(operation) && focused.current && focusGeneration.current !== joinFocusGen) {
        void refresh();
      }
    }
  };

  /** C-15: envia a retirada da entrada exata. Chamada apenas por ação explícita (botão/confirmação). */
  const sendWithdrawal = async (queueEntryId) => {
    if (busyRef.current || !focused.current || !sameSession() || !stateRef.current) return;
    readSeqRef.current += 1;
    activeReadSeqRef.current = 0;
    activeReadFocusGenRef.current = 0;
    busyRef.current = true;
    const operation = {};
    operationRef.current = operation;
    setBusy(true);
    setError(null);
    setNotice(null);
    const generation = focusGeneration.current;
    try {
      const result = await coordinator.withdraw(context, queueEntryId);
      if (!focused.current || operationRef.current !== operation || !sameSession()
        || focusGeneration.current !== generation || finishedRef.current) return;
      applyOperationState(result);
      if (result.kind === 'withdrawn') setNotice(QUEUE_WITHDRAWN_MESSAGE);
      else if (result.kind === 'entry_gone') setNotice(QUEUE_LEFT_NEUTRAL_MESSAGE);
      else if (result.kind === 'pending_join') setError('Há uma entrada na fila aguardando confirmação. Confira antes de sair.');
      else if (result.kind === 'busy') return;
      else setError(result.message || 'Saída da fila não confirmada. Confira antes de tentar novamente.');
    } catch (err) {
      if (sameSession() && operationRef.current === operation && focused.current
        && focusGeneration.current === generation) setError(describeArenaError(err));
    } finally {
      if (releaseOperation(operation) && focused.current && focusGeneration.current !== generation) void refresh();
    }
  };

  const withdraw = () => {
    const current = stateRef.current?.currentQueueEntry;
    if (!current || busyRef.current || finishedRef.current || loading || stateRef.current?.pendingIntent) return;
    // Recuperação de resultado incerto: mesma intenção e mesma chave, sem nova confirmação.
    if (stateRef.current?.pendingWithdrawal?.queueEntryId === current.id) {
      void sendWithdrawal(current.id);
      return;
    }
    const message = current.status === 'called'
      ? 'Você foi chamado para uma estação. Ao desistir, sua chamada poderá ser cancelada. Você continua na Arena.'
      : 'Você perderá sua posição nesta fila. Você continua na Arena e, quando estiver apto, poderá entrar em outra fila.';
    setWithdrawChoice({ entryId: current.id, status: current.status, scope: dialogScope,
      generation: focusGeneration.current, message });
  };

  const closeFinishChoice = () => { finishChoiceRef.current = null; setFinishChoice(null); };
  const finish = () => {
    if (busyRef.current || finishedRef.current || loading || !focused.current || !sameSession()
      || stateRef.current?.pendingIntent || stateRef.current?.pendingWithdrawal) return;
    const choice = { scope: dialogScope, generation: focusGeneration.current };
    finishChoiceRef.current = choice;
    setFinishChoice(choice);
  };
  const confirmFinish = async () => {
    if (!finishChoice || finishChoiceRef.current !== finishChoice || finishChoice.scope !== dialogScope
      || finishChoice.generation !== focusGeneration.current || busyRef.current || finishedRef.current
      || !focused.current || !sameSession() || stateRef.current?.pendingIntent || stateRef.current?.pendingWithdrawal) return;
    closeFinishChoice();
    readSeqRef.current += 1;
    activeReadSeqRef.current = 0;
    activeReadFocusGenRef.current = 0;
    busyRef.current = true;
    const operation = {};
    operationRef.current = operation;
    setBusy(true);
    setError(null);
    const generation = focusGeneration.current;
    const sameIdentity = () => lastSessionKeyRef.current === sessionKey
      && authRef.current?.isAuthenticated === true && authRef.current?.user?.id === userId
      && typeof getEpoch === 'function' && getEpoch() === epoch;
    const isCurrent = () => sameSession() && operationRef.current === operation
      && focused.current && focusGeneration.current === generation;
    let confirmed = false;
    try {
      await completion.finish(userId, participationId);
      confirmed = true;
      if (sameSession() && operationRef.current === operation) {
        finishedRef.current = true;
        setFinished(true);
      }
    } catch (err) {
      if (isCurrent()) setError(describeParticipationActionError(err, 'finish'));
    }
    try {
      if (confirmed && isCurrent()) {
        const historyItem = await fetchPendingEvaluationHistoryItem(client, participationId, { isCurrent });
        if (historyItem?.event?.id === eventId && isCurrent()) onOpenEvaluation?.(historyItem);
      }
    } catch {
      // O encerramento já foi confirmado; o histórico pode ser consultado depois.
    } finally {
      if (confirmed && sameIdentity()) {
        try { await refreshParticipation(); } catch { /* A atualização pode ser repetida sem reenviar a saída. */ }
      }
      if (releaseOperation(operation) && !confirmed && focused.current
        && focusGeneration.current !== generation) void refresh();
    }
  };

  const entry = state?.currentQueueEntry;
  const pending = state?.pendingIntent;
  const pendingWithdrawal = entry && state?.pendingWithdrawal?.queueEntryId === entry.id ? state.pendingWithdrawal : null;
  const confirmedAt = syncStale ? formatConfirmedAt(state?.confirmedAt, participation.eventTimezone) : null;
  const pendingHere = pending?.participationId === participationId;
  const hasOtherPending = Boolean(pending && !pendingHere);
  const lockActions = busy || loading || Boolean(entry) || Boolean(pending);
  // PARTICIPANTE-02A: derivações somente de apresentação; os dados continuam vindo do servidor.
  const waiting = entry?.status === 'waiting';
  const called = entry?.status === 'called';
  const positionText = waiting ? formatQueuePosition(entry.position) : null;
  const positionLabel = syncStale ? 'Última posição confirmada' : 'Sua posição';
  const experienceCount = state ? formatExperienceCount(state.experiences.length) : null;
  const currentEventName = eventNameState?.key === eventNameKey ? eventNameState : null;
  const dialogsVisible = showDialogs && sameSession() && !finished;
  const result = dialogsVisible && resultNotice?.scope === dialogScope ? resultNotice.item : null;
  const feedback = result ? describeArenaResult(result, syncStale || !Array.isArray(state?.recentResults) ? null : entry) : null;
  const canConfirmWithdrawal = dialogsVisible && withdrawChoice?.scope === dialogScope
    && withdrawChoice.generation === focusGeneration.current && withdrawChoice.entryId === entry?.id
    && withdrawChoice.status === entry?.status && !busy && !pending;
  const canConfirmFinish = dialogsVisible && finishChoice?.scope === dialogScope
    && finishChoice.generation === focusGeneration.current && !busy && !pending && !state?.pendingWithdrawal;
  useEffect(() => {
    if (finishChoice && !canConfirmFinish) {
      finishChoiceRef.current = null;
      setFinishChoice(null);
    }
  }, [finishChoice, canConfirmFinish]);
  useEffect(() => {
    if (withdrawChoice && !canConfirmWithdrawal) setWithdrawChoice(null);
  }, [withdrawChoice, canConfirmWithdrawal]);

  return (
    <AuthBackground solid testID="active-arena-background">
      <StatusBar style="light" />
      <View style={styles.header} testID="arena-header">
        <View style={styles.headerRow}>
          <Text style={[styles.heading, styles.headerTitle]} accessibilityRole="header">{currentEventName?.name || (currentEventName?.error ? 'Evento indisponível' : 'Carregando evento...')}</Text>
          <Image source={require('../../assets/images/logo-arenago.png')}
            resizeMode="contain" style={styles.headerLogo} accessible accessibilityRole="image"
            accessibilityLabel="ArenaGO" testID="arena-header-logo" />
        </View>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {loading && !state ? (
          <Card variant="elevated" style={styles.stateCard}>
            <ActivityIndicator accessibilityLabel="Consultando a Arena" color={participantColors.accent} />
            <Text style={styles.line}>Consultando a Arena...</Text>
          </Card>
        ) : null}
        {error || readError ? (
          <View style={styles.errorCard} accessibilityRole="alert">
            <Badge label="ERRO" variant="danger" />
            <Text style={styles.error}>{error || readError}</Text>
          </View>
        ) : null}
        {notice && !entry ? (
          <View style={styles.noticeRow} accessibilityLiveRegion="polite" testID="arena-queue-notice">
            <View style={styles.noticeIcon}>
              <LineIcon name="check" color={colors.semantic.success} size={14} />
            </View>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}
        {syncStale ? (
          <View style={styles.syncWarningCard} accessibilityRole="alert">
            <Badge label="INSTÁVEL" variant="warning" size="sm" />
            <Text style={styles.syncWarningText}>
              {confirmedAt
                ? `Conexão instável. Exibindo as informações confirmadas às ${confirmedAt}.`
                : 'Conexão instável. Exibindo as últimas informações confirmadas.'}
            </Text>
          </View>
        ) : null}

        {entry ? (
          <Card variant="default" style={[styles.queueCard, called && styles.calledCard]} testID="arena-queue-entry-card">
            <View style={styles.cardTopRow}>
              <Badge palette={participantColors} label={waiting ? 'NA FILA' : 'VOCÊ FOI CHAMADO'} variant="brand" />
              {called ? <LineIcon name="bell" color={arenaPalette.accent} size={26.4} /> : null}
            </View>
            <Text style={[styles.queueTitle, called && styles.calledTitle]} accessibilityRole="header">
              {waiting ? 'Você está na fila' : 'Chegou sua vez!'}
            </Text>
            <View style={styles.queueExperienceRow}>
              <CatalogIcon iconKey={state?.experiences.find(item => item.id === entry.experienceId)?.iconKey} color={arenaPalette.accent} size={22} />
              <Text style={styles.queueExperience}>{entry.experienceName}</Text>
            </View>
            {waiting ? (
              <View
                style={[styles.positionPanel, syncStale && styles.positionPanelStale]}
                accessible
                accessibilityLabel={`${syncStale ? positionLabel : 'Posição'} na fila: ${positionText}`}
                testID="arena-queue-position"
              >
                <View style={styles.positionLine} testID="arena-position-text">
                  <Text style={styles.positionLabel}>{`${positionLabel} `}</Text>
                  <Text style={[styles.positionNumber, syncStale && styles.positionNumberStale]} testID="arena-position-number">{positionText ? <>{positionText.slice(0, -1)}<Text style={styles.positionOrdinal}>º</Text></> : null}</Text>
                </View>
                {!syncStale && entry.position === 1 ? <Text style={styles.nextInQueue}>Você é o próximo da fila.</Text> : null}
              </View>
            ) : (
              <View style={styles.stationPanel} testID="arena-queue-station" accessible accessibilityLabel={`Dirija-se à estação: ${entry.stationLabel}`}>
                <LineIcon name="location" color={arenaPalette.accent} size={24} />
                <View style={styles.stationInfo}>
                  <Text style={styles.stationLabel}>Dirija-se à estação</Text>
                  <Text style={styles.stationText}>{entry.stationLabel}</Text>
                  <Text style={styles.stationInstruction}>Apresente-se à equipe para iniciar sua experiência.</Text>
                </View>
              </View>
            )}
            {!called ? <View style={styles.autoUpdateRow}>
              <LineIcon
                name={syncStale ? 'alert' : 'refresh'}
                color={syncStale ? colors.semantic.warning : arenaPalette.support}
                size={14}
              />
              <Text style={[styles.autoUpdateText, syncStale && styles.autoUpdateTextStale]}>
                {syncStale ? 'Aguarde a chamada da equipe enquanto reconectamos.'
                  : 'Sua posição e chamada são atualizadas automaticamente. Aguarde a equipe chamar.'}
              </Text>
            </View> : null}
            {pendingWithdrawal ? (
              <Text style={styles.withdrawPendingText} accessibilityLiveRegion="polite" testID="arena-withdraw-pending">
                A saída desta fila ainda não foi confirmada. Confira para repetir a mesma solicitação.
              </Text>
            ) : null}
            <Button
              palette={participantColors}
              title={pendingWithdrawal ? 'Conferir saída desta fila' : 'Sair desta fila'}
              variant="dangerOutline"
              size="md"
              leftIcon={<LineIcon name="door" color="#E58A9D" size={18} />}
              textStyle={styles.leaveActionText}
              disabled={busy || loading || Boolean(pending)}
              onPress={withdraw}
              style={styles.withdrawAction}
              testID="arena-withdraw-queue"
            />
          </Card>
        ) : null}

        {!entry && pending ? (
          <Card variant="elevated" style={styles.queueCard}>
            <View style={styles.cardTopRow}>
              <Badge label="TENTATIVA PENDENTE" variant="warning" />
              <LineIcon name="alert" color={colors.semantic.warning} size={20} />
            </View>
            <Text style={styles.queueTitle}>Tentativa anterior não confirmada</Text>
            <Text style={styles.line}>
              {hasOtherPending
                ? 'Há uma solicitação pendente de outra participação nesta conta. Não será criada uma nova entrada.'
                : 'Atualize a fila antes de tentar novamente. A mesma chave de operação será reutilizada.'}
            </Text>
            {pendingHere ? (
              <Button
                palette={participantColors}
                title="Conferir / repetir a mesma tentativa"
                variant="outline"
                textStyle={styles.secondaryActionText}
                disabled={busy || loading}
                onPress={() => join(pending.experienceId)}
                style={styles.actionButton}
              />
            ) : null}
          </Card>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle} accessibilityRole="header">Experiências disponíveis</Text>
          {experienceCount ? <Text style={styles.sectionMeta}>{experienceCount} no catálogo</Text> : null}
        </View>
        {state?.experiences.length === 0 ? (
          <Card variant="default" style={styles.card}>
            <Text style={styles.line}>Nenhuma experiência cadastrada.</Text>
          </Card>
        ) : null}
        {state?.experiences.map((experience) => {
          const permitted = state.acceptingNewQueueEntries && experience.acceptingNewQueueEntries;
          const mine = entry?.experienceId === experience.id;
          return (
            <Card
              key={experience.id}
              variant="default"
              padding={spacing.md}
              style={[styles.card, Boolean(entry) && styles.cardCompact, mine && styles.cardMine]}
              testID={`arena-experience-${experience.id}`}
            >
              <View style={styles.experienceHeader}>
                <View style={[styles.experienceIcon, !permitted && styles.experienceIconClosed]}>
                  <CatalogIcon iconKey={experience.iconKey} color={permitted ? arenaPalette.accent : colors.text.secondary} size={24} />
                </View>
                <View style={styles.experienceInfo}>
                  <Text style={styles.cardTitle}>{experience.name}</Text>
                  <View style={styles.waitingRow}>
                    <LineIcon name="queue" color={colors.text.secondary} size={14} />
                    <Text style={styles.waitingText}>{formatWaitingCount(experience.waitingCount)}</Text>
                  </View>
                  {experience.personalCompletedCount != null ? (
                    <View style={styles.waitingRow} testID={`arena-experience-completed-${experience.id}`}>
                      <LineIcon name="check" color={colors.text.secondary} size={14} />
                      <Text style={styles.waitingText}>{`Você jogou ${experience.personalCompletedCount} ${experience.personalCompletedCount === 1 ? 'vez' : 'vezes'}`}</Text>
                    </View>
                  ) : null}
                  {mine ? <View style={styles.mineLabel}><Badge palette={participantColors} label={called ? 'CHAMADO' : 'SUA FILA'} variant="brand" size="sm" /></View> : null}
                </View>
                <Badge label={permitted ? 'ABERTA' : 'ENCERRADA'} variant={permitted ? 'success' : 'default'} size="sm" style={!permitted ? styles.closedBadge : undefined} />
              </View>
              {!entry && !permitted ? <View style={styles.experienceFooter}>
                <Text style={styles.experienceStatus}>Entrada na fila encerrada</Text>
              </View> : null}
              {!entry && !pending && permitted ? (
                <Button
                  palette={participantColors}
                  title={busy ? 'Verificando...' : 'Entrar na fila'}
                  leftIcon={<LineIcon name="door" color={colors.text.onBrand} size={18} />}
                  variant="primary"
                  size="sm"
                  disabled={lockActions}
                  onPress={() => join(experience.id)}
                  style={styles.actionButton}
                />
              ) : null}
            </Card>
          );
        })}

        {!called ? <View style={styles.staffNoteRow}>
          <LineIcon name="alert" color={colors.text.secondary} size={14} />
          <Text style={styles.staffNote}>A equipe do evento realiza a chamada e o atendimento das experiências.</Text>
        </View> : null}
        <View style={styles.actionsSection}>
          {error || readError || syncStale || currentEventName?.error ? <Button
            title="Tentar novamente"
            variant="ghost"
            size="sm"
            textStyle={styles.secondaryActionText}
            disabled={busy || loading}
            onPress={() => { void refresh(); setEventNameAttempt(value => value + 1); }}
            style={styles.actionButton}
          /> : null}
          <Button
            title={busy ? 'Aguarde...' : 'Sair da Arena'}
            leftIcon={<LineIcon name="door" color="#E58A9D" size={18} />}
            variant="dangerOutline"
            size="md"
            disabled={busy || loading || finished || Boolean(pending) || Boolean(state?.pendingWithdrawal)}
            onPress={finish}
            style={styles.leaveAction}
            textStyle={styles.leaveActionText}
          />
          <Text style={styles.exitNote}>Ao sair, sua participação será encerrada.</Text>
        </View>
      </ScrollView>
      {feedback ? <ParticipantDialog {...feedback} testID="arena-result-dialog"
        tint={result.kind === 'completed' ? colors.semantic.success : result.kind === 'absent' ? colors.semantic.warning : participantColors.destructive}
        onConfirm={() => {
          if (!sameSession() || !focused.current) return;
          setResultNotice({ scope: dialogScope, item: resultFeedback.current.dismiss(dialogScope, result.queueEntryId) });
        }}
      /> : canConfirmWithdrawal ? <ParticipantDialog
        title={called ? 'Desistir desta chamada?' : 'Sair desta fila?'}
        message={withdrawChoice.message}
        icon="door"
        tint={participantColors.destructive}
        action={called ? 'Desistir da chamada' : 'Sair desta fila'}
        cancelLabel={called ? 'Manter chamada' : 'Continuar na fila'}
        onCancel={() => setWithdrawChoice(null)}
        onConfirm={() => {
          setWithdrawChoice(null);
          const current = stateRef.current?.currentQueueEntry;
          if (focusGeneration.current === withdrawChoice.generation
              && current?.id === withdrawChoice.entryId && current.status === withdrawChoice.status
              && !finishedRef.current && !stateRef.current?.pendingIntent) void sendWithdrawal(current.id);
        }}
      /> : canConfirmFinish ? <ParticipantDialog
        title="Deseja sair da Arena?"
        message="Sua participação será encerrada e não poderá ser retomada."
        icon="door" action="Sair da Arena" cancelLabel="Continuar na Arena"
        onCancel={closeFinishChoice} onConfirm={confirmFinish}
        testID="arena-finish-confirmation"
      /> : null}
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.layout.screenPaddingHorizontal, paddingVertical: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerTitle: { flex: 1, minWidth: 0 },
  headerLogo: { width: 124.8, height: 41.6, flexShrink: 0 },
  heading: { ...typography.titleLarge, color: colors.text.primary },
  scroll: { flex: 1, minHeight: 0 },
  body: { paddingHorizontal: spacing.layout.screenPaddingHorizontal, paddingTop: spacing.sm, paddingBottom: spacing.xxxl },
  stateCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg, backgroundColor: colors.background.base, borderColor: `${participantColors.accent}40` },
  line: { ...typography.body, color: colors.text.secondary, marginTop: spacing.sm },
  actionButton: { marginTop: spacing.md },
  secondaryActionText: { color: participantColors.accent },
  divider: { height: 1, alignSelf: 'stretch', backgroundColor: colors.border.subtle, marginTop: spacing.md },

  // Avisos
  errorCard: { borderColor: colors.semantic.danger, borderWidth: 1, backgroundColor: colors.semantic.dangerBg, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.md },
  error: { ...typography.body, color: '#FF9AAE', marginTop: spacing.sm },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderColor: colors.semantic.success,
    borderWidth: 1,
    backgroundColor: colors.semantic.successBg,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  noticeIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.semantic.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: { ...typography.bodySmall, color: colors.text.primary, flex: 1, lineHeight: 20 },
  syncWarningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderColor: colors.semantic.warning,
    borderWidth: 1,
    backgroundColor: colors.semantic.warningBg,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  syncWarningText: { ...typography.bodySmall, color: colors.semantic.warning, flex: 1 },

  // Card principal da fila
  queueCard: { marginBottom: spacing.md, alignItems: 'stretch', padding: spacing.lg, backgroundColor: arenaPalette.surface, borderColor: colors.border.subtle },
  calledCard: { backgroundColor: arenaPalette.selected, borderColor: colors.border.glass },
  calledTitle: { color: colors.text.primary, fontSize: 26 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  queueTitle: { ...typography.titleMedium, color: colors.text.primary, marginTop: spacing.sm },
  queueExperienceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  queueExperience: { ...typography.bodyLarge, color: colors.text.primary, flex: 1 },
  positionPanel: {
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: arenaPalette.position,
    alignItems: 'center', gap: spacing.xs,
  },
  positionPanelStale: { backgroundColor: colors.semantic.warningBg },
  positionLine: { alignItems: 'center', gap: spacing.xxs },
  positionLabel: { ...typography.caption, color: colors.text.secondary, textAlign: 'center' },
  // Text nativo independente: métricas próprias, sem herdar a linha pequena de um Text pai.
  positionNumber: { fontFamily: typography.fontFamily, fontSize: 72, fontWeight: '800', color: participantColors.accent, textAlign: 'center' },
  positionOrdinal: { fontSize: 36 },
  positionNumberStale: { color: colors.semantic.warning },
  nextInQueue: { ...typography.bodySmall, color: colors.text.primary, textAlign: 'center' },
  stationPanel: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: arenaPalette.surface,
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
  },
  stationInfo: { flex: 1, minWidth: 0 },
  stationLabel: { ...typography.bodySmall, color: colors.text.secondary },
  stationText: { ...typography.titleLarge, color: colors.text.primary, marginTop: spacing.xxs },
  stationInstruction: { ...typography.bodySmall, color: colors.text.secondary, marginTop: spacing.sm },
  autoUpdateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  autoUpdateText: { ...typography.bodySmall, color: arenaPalette.support, flex: 1 },
  autoUpdateTextStale: { color: colors.semantic.warning },
  // PARTICIPANTE-02 (C-15): ação secundária dentro do card da fila, distinta de "Sair da Arena".
  withdrawAction: { marginTop: spacing.md, alignSelf: 'stretch', borderColor: participantColors.destructiveBorder, backgroundColor: 'transparent' },
  withdrawPendingText: { ...typography.bodySmall, color: colors.semantic.warning, marginTop: spacing.sm },

  // Experiências
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  sectionTitle: { ...typography.titleMedium, color: colors.text.primary, flexShrink: 1 },
  sectionMeta: { ...typography.bodySmall, color: participantColors.accent, backgroundColor: participantColors.selected,
    borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs },
  card: { marginBottom: spacing.sm, alignItems: 'stretch', backgroundColor: arenaPalette.secondary, borderColor: colors.border.subtle },
  cardCompact: { paddingVertical: spacing.sm },
  cardMine: { borderColor: arenaPalette.border, backgroundColor: arenaPalette.selected },
  mineLabel: { alignSelf: 'flex-start', marginTop: spacing.xs },
  experienceHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  experienceIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${arenaPalette.border}20`,
  },
  experienceIconClosed: { backgroundColor: colors.background.base },
  closedBadge: { backgroundColor: colors.background.base },
  experienceInfo: { flex: 1, minWidth: 0 },
  cardTitle: { ...typography.titleSmall, color: colors.text.primary },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  waitingText: { ...typography.bodySmall, color: colors.text.secondary },
  experienceFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: spacing.xs },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusDotOpen: { backgroundColor: colors.semantic.success },
  statusDotClosed: { backgroundColor: colors.text.disabled },
  experienceStatus: { ...typography.bodySmall, color: colors.text.secondary, flex: 1 },
  // PARTICIPANTE-02: estações oficiais (somente leitura).
  stationList: { marginTop: spacing.sm, gap: spacing.xxs },
  stationRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Indisponível mantém contraste de leitura; a distinção fica no marcador e no texto "Indisponível".
  stationRowText: { ...typography.bodySmall, color: colors.text.secondary, flex: 1 },
  stationSummary: { ...typography.bodySmall, color: colors.text.secondary, marginTop: spacing.xs },

  // Ações
  actionsSection: { marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border.subtle },
  leaveAction: { marginTop: 0, borderColor: participantColors.destructiveBorder },
  leaveActionText: { color: participantColors.destructive },
  staffNoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  staffNote: { ...typography.bodySmall, color: colors.text.secondary, flex: 1, lineHeight: 20 },
  exitNote: { ...typography.bodySmall, color: colors.text.secondary, textAlign: 'center', marginTop: spacing.md },
});
