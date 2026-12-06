import { useContext, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AuthBackground, Badge, Button, Card, LineIcon, ScreenHeader } from '../../components/ui';
import ParticipantDialog from '../../components/ui/ParticipantDialog';
import { ParticipationContext } from '../../context/ParticipationContext';
import ActiveArenaScreen from '../arena/ActiveArenaScreen';
import RealArenaScreen from '../arena/RealArenaScreen';
import ArenaQueueScreen from '../arena/ArenaQueueScreen';
import HomeScreen from './HomeScreen';
import { useAuth } from '../../context/AuthContext';
import { fetchReturnEvaluationHistoryItem } from '../../services/participationHistoryService';
import { fetchWaitingEventName } from '../../utils/waitingEventName';
import { colors } from '../../theme';
import participantColors from '../../theme/participantColors';
import { useHomeOverview } from './useHomeOverview';
import { createParticipationActionCoordinator, describeParticipationActionError } from '../../services/participationActionService';

function ExternalQueueScreen({ participation, onRefresh, syncStale = false }) {
  const { syncCurrentParticipation } = useContext(ParticipationContext) || {};
  const auth = useAuth();
  const userId = auth?.user?.id;
  const client = auth?.httpClient;
  const epoch = auth?.getSessionEpoch?.();
  const verified = auth?.isAuthenticated === true && auth?.isIdentityVerified?.() === true;
  const context = useRef(null);
  const pendingNameReads = useRef(new Map());
  const [eventName, setEventName] = useState(null);
  const [nameAttempt, setNameAttempt] = useState(0);
  const [nameError, setNameError] = useState(false);
  const key = `${userId ?? ''}:${epoch ?? ''}:${participation.id}:${participation.eventId}`;
  const displayedName = verified && eventName?.key === key && eventName.client === client ? eventName.name : null;
  const called = participation.status === 'waiting' && participation.externalEntryCall?.status === 'pending'
    && participation.externalEntryCall?.kind === 'external_entry'
    && participation.externalEntryCall?.participationId === participation.id
    && participation.externalEntryCall?.eventId === participation.eventId;
  const isFocused = useIsFocused();
  context.current = { userId, client, epoch, verified, isFocused, status: participation.status,
    participationId: participation.id, eventId: participation.eventId };
  const appStateRef = useRef(typeof AppState !== 'undefined' && AppState?.currentState ? AppState.currentState : 'active');
  const mounted = useRef(false), cancelBusy = useRef(false);
  const [canceling, setCanceling] = useState(false), [cancelError, setCancelError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const confirmationRef = useRef(null), focusVersion = useRef(0);
  const isCancellationCurrent = () => mounted.current && context.current?.verified && context.current.isFocused
    && context.current.status === 'waiting' && appStateRef.current === 'active'
    && context.current.userId === userId && context.current.epoch === epoch && context.current.client === client
    && auth.getSessionEpoch?.() === epoch && context.current.participationId === participation.id;
  const cancellation = createParticipationActionCoordinator({ client, isCurrent: isCancellationCurrent });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    focusVersion.current += 1;
    confirmationRef.current = null;
    setConfirmation(null);
    if (cancelBusy.current && (cancelBusy.current.key !== key || cancelBusy.current.client !== client)) {
      cancelBusy.current = false;
    }
    // A intenção continua persistida. O indicador acompanha a operação real na retomada.
    if (isFocused) { setCanceling(Boolean(cancelBusy.current)); setCancelError(''); }
  }, [isFocused, userId, epoch, client, participation.id]);
  async function cancelWaiting() {
    if (cancelBusy.current || !isCancellationCurrent()) return;
    const version = focusVersion.current;
    const operation = { key, client };
    cancelBusy.current = operation; setCanceling(true); setCancelError('');
    try {
      await cancellation.cancel(userId, participation.id);
      if (isCancellationCurrent() && focusVersion.current === version) await onRefresh?.();
    } catch (error) {
      if (isCancellationCurrent() && focusVersion.current === version) setCancelError(describeParticipationActionError(error, 'cancel'));
    } finally {
      if (cancelBusy.current === operation) {
        cancelBusy.current = false;
        // Atualizar somente o indicador local da mesma identidade; não navegar/recarregar com resposta antiga.
        if (isCancellationCurrent()) setCanceling(false);
      }
    }
  }
  function confirmCancellation() {
    if (!isCancellationCurrent() || cancelBusy.current) return;
    const value = { key, client, version: focusVersion.current };
    confirmationRef.current = value;
    setConfirmation(value);
  }
  function closeConfirmation() { confirmationRef.current = null; setConfirmation(null); }
  function acceptCancellation() {
    if (!confirmation || confirmationRef.current !== confirmation || confirmation.key !== key
      || confirmation.client !== client || confirmation.version !== focusVersion.current || !isCancellationCurrent()) return;
    closeConfirmation();
    void cancelWaiting();
  }

  useEffect(() => {
    if (!isFocused || participation.status !== 'waiting' || !verified || !client || !userId
      || epoch == null || !participation.id || !participation.eventId) return undefined;
    let active = true;
    const controller = new AbortController();
    const isCurrent = () => active && context.current?.verified && context.current.isFocused
      && context.current.status === 'waiting' && context.current.userId === userId
      && context.current.client === client && context.current.epoch === epoch
      && auth.getSessionEpoch?.() === epoch && context.current.participationId === participation.id
      && context.current.eventId === participation.eventId;
    setNameError(false);
    fetchWaitingEventName(client, participation.id, participation.eventId, {
      expectedStatus: 'waiting', isCurrent, signal: controller.signal,
      pendingReads: pendingNameReads.current, contextKey: key,
    }).then(name => {
      if (isCurrent() && name) setEventName({ key, client, name });
    }).catch(() => { if (isCurrent()) setNameError(true); });
    return () => { active = false; controller.abort(); };
  }, [verified, client, userId, epoch, participation.id, participation.eventId, participation.status,
    isFocused, key, nameAttempt]);

  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      if (nextState === 'active' && isFocused && typeof syncCurrentParticipation === 'function') {
        void syncCurrentParticipation();
      }
    });
    return () => subscription?.remove?.();
  }, [isFocused, syncCurrentParticipation]);

  useEffect(() => {
    if (!isFocused || typeof syncCurrentParticipation !== 'function' || typeof setInterval !== 'function') return;

    const intervalId = setInterval(() => {
      if (appStateRef.current === 'active') {
        void syncCurrentParticipation();
      }
    }, 5000);
    intervalId?.unref?.();

    return () => {
      if (typeof clearInterval === 'function') clearInterval(intervalId);
    };
  }, [isFocused, syncCurrentParticipation]);

  return (
    <AuthBackground solid testID="external-queue-background">
      <StatusBar style="light" />
      <ScreenHeader title="Fila do evento" showBack={false} />
      <ScrollView contentContainerStyle={styles.externalQueueContent}>
        {syncStale ? (
          <View style={styles.syncWarningBanner} accessibilityRole="alert">
            <Text style={styles.syncWarningText}>
              Conexão instável. Exibindo as últimas informações confirmadas.
            </Text>
          </View>
        ) : null}
        <Text style={styles.eventName} accessibilityRole="header">{displayedName || 'Evento indisponível'}</Text>
        <Card palette={participantColors} variant="default" style={styles.externalQueueCard}>
          <Badge palette={participantColors} label={called ? 'VOCÊ FOI CHAMADO' : 'AGUARDANDO NA FILA'} variant="brand" style={styles.queueBadge} />
          {called ? <>
            <LineIcon name="bell" size={28} color={participantColors.accent} style={styles.callIcon} />
            <Text style={styles.calledTitle}>Chegou sua vez!</Text>
            <Text style={styles.callInstruction}>Dirija-se à entrada do evento.</Text>
            <Text style={styles.externalQueueText}>A equipe realizará a confirmação da sua entrada.</Text>
          </> : <>
            <Text style={styles.externalQueueTitle}>Sua posição na fila</Text>
            {Number.isSafeInteger(participation.externalQueue?.position) && participation.externalQueue.position > 0
              ? <Text style={styles.position} accessibilityLabel={`Posição ${participation.externalQueue.position} na fila`}>{participation.externalQueue.position}º</Text>
              : <Text style={styles.externalQueueText}>Aguarde a chamada da equipe do evento.</Text>}
          </>}
          <Text style={styles.externalQueueAutoUpdate}>
            {syncStale
              ? 'Tentando restabelecer conexão automaticamente...'
              : 'A posição na fila é atualizada automaticamente a cada 5 segundos.'}
          </Text>
        </Card>
        {syncStale || nameError ? <Button palette={participantColors} title="Tentar novamente" variant="secondary"
          onPress={() => { if (syncStale && typeof onRefresh === 'function') onRefresh(); if (nameError) setNameAttempt(n => n + 1); }} /> : null}
        {cancelError ? <Text accessibilityRole="alert" style={styles.syncWarningText}>{cancelError}</Text> : null}
        <Button title={canceling ? 'Conferindo saída...' : 'Sair da espera de entrada'} variant="dangerOutline"
          leftIcon={<LineIcon name="door" size={18} color={participantColors.destructive} />}
          style={styles.cancelAction} textStyle={styles.cancelActionText}
          disabled={canceling || !verified} onPress={confirmCancellation} testID="external-queue-cancel" />
      </ScrollView>
      {isFocused && verified && confirmation?.key === key && confirmation.client === client ? (
        <ParticipantDialog testID="external-queue-cancel-confirmation" icon="door"
          title="Sair da espera de entrada?"
          message="Sua participação será cancelada e você perderá a posição. Um novo ingresso criará outra participação, se ainda permitido."
          action="Confirmar saída da espera" cancelLabel="Continuar aguardando"
          onConfirm={acceptCancellation} onCancel={closeConfirmation} />
      ) : null}
    </AuthBackground>
  );
}

export default function HomeFlowScreen({ navigation }) {
  const { participation, status, error, returnState, returnStateVersion, refreshParticipation,
    syncStale, canPresentReturnEvaluation, claimReturnEvaluation } = useContext(ParticipationContext);
  const auth = useAuth();
  const focused = useIsFocused();
  const live = useRef(null);
  const [returnCheck, setReturnCheck] = useState(null);
  const epoch = auth?.getSessionEpoch?.();
  live.current = { auth, focused, participation, status, returnState };

  useEffect(() => {
    let active = true;
    const isCurrent = () => {
      const now = live.current;
      return active && now.focused && !now.participation && now.status === 'ready'
        && now.returnState === returnState && now.auth?.isAuthenticated
        && now.auth.user?.id === auth?.user?.id && now.auth.httpClient === auth?.httpClient
        && now.auth.getSessionEpoch?.() === epoch && now.auth.isIdentityVerified?.() === true
        && canPresentReturnEvaluation?.(returnState, returnStateVersion);
    };
    if (isCurrent()) {
      setReturnCheck({ returned: returnState, version: returnStateVersion, status: 'loading' });
      fetchReturnEvaluationHistoryItem(auth.httpClient, returnState, { isCurrent }).then(item => {
        if (!isCurrent()) return;
        if (item) {
          const root = navigation.getParent();
          if (!root) throw new Error('Navegação de avaliação indisponível.');
          if (!claimReturnEvaluation(returnState, returnStateVersion)) return;
          root.navigate('RealEvaluation', { participationId: item.participationId, historyItem: item });
        }
        setReturnCheck({ returned: returnState, version: returnStateVersion, status: 'ready', unavailable: !item, item: item ?? null });
      }).catch(() => {
        if (isCurrent()) setReturnCheck({ returned: returnState, version: returnStateVersion, status: 'error' });
      });
    }
    return () => { active = false; };
  }, [focused, participation, status, returnState, returnStateVersion, auth?.user?.id, auth?.httpClient, epoch,
    auth?.isAuthenticated, auth?.identityStatus, auth?.isInitializing,
    canPresentReturnEvaluation, claimReturnEvaluation, navigation]);

  const visibleReturnState = returnCheck && returnState && returnCheck.returned === returnState && returnCheck.version === returnStateVersion
    && returnCheck.unavailable ? { ...returnState, pendingEvaluationParticipationIds:
      returnState.pendingEvaluationParticipationIds.filter(id => id !== returnState.recentFinalization?.participationId) }
    : returnState;
  // Leitura já confirmada pela retomada C-04/D09 nesta versão do retorno: a Home a reaproveita.
  const knownPending = returnCheck?.item && returnCheck.returned === returnState && returnCheck.version === returnStateVersion
    ? { version: returnStateVersion, participationId: returnCheck.item.participationId, item: returnCheck.item } : null;
  const returnCheckPending = Boolean(canPresentReturnEvaluation?.(returnState, returnStateVersion))
    && (!returnCheck || returnCheck.returned !== returnState || returnCheck.version !== returnStateVersion
      || returnCheck.status === 'loading');
  const overview = useHomeOverview({
    auth, enabled: status === 'ready' && !participation, focused,
    returnState: visibleReturnState, returnStateVersion, knownPending, pendingDeferred: returnCheckPending,
  });

  if (status === 'loading') {
    return <HomeScreen mode="loading" />;
  }

  if (status === 'error') {
    const message = error === 'authorization' ? 'Não foi possível autorizar a consulta da participação.' :
      error === 'network' ? 'Não foi possível conectar ao servidor para consultar sua participação.' :
      'Não foi possível consultar sua participação agora.';
    return <HomeScreen mode="error" message={message} onRetry={refreshParticipation} />;
  }

  if (participation?.source === 'server') {
    if (participation.status === 'active') {
      return <RealArenaScreen key={participation.id} participation={participation} refreshParticipation={refreshParticipation}
        onOpenEvaluation={(historyItem) => navigation.getParent()?.navigate('RealEvaluation', {
          participationId: historyItem.participationId, historyItem,
        })} />;
    }
    return <ExternalQueueScreen participation={participation} onRefresh={refreshParticipation} syncStale={syncStale} />;
  }

  if (!participation) {
    if (focused && auth?.isAuthenticated && canPresentReturnEvaluation?.(returnState, returnStateVersion)) {
      if (!returnCheck || returnCheck.returned !== returnState || returnCheck.version !== returnStateVersion || returnCheck.status === 'loading') return <HomeScreen mode="loading" />;
      if (returnCheck.status === 'error') return <HomeScreen mode="error"
        message="Não foi possível confirmar a avaliação da participação encerrada. Tente novamente."
        onRetry={refreshParticipation} />;
    }
    return <HomeScreen navigation={navigation} returnState={visibleReturnState} overview={overview} />;
  }

  if (participation.status === 'waiting') {
    return <ArenaQueueScreen />;
  }

  if (participation.status === 'active') {
    return <ActiveArenaScreen navigation={navigation} />;
  }

  return <HomeScreen navigation={navigation} />;
}

const styles = StyleSheet.create({
  cancelAction: { borderColor: participantColors.destructiveBorder, backgroundColor: 'transparent' },
  cancelActionText: { color: participantColors.destructive },
  externalQueueContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 52,
  },
  syncWarningBanner: {
    backgroundColor: '#2D2013',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  syncWarningText: {
    color: '#FCD34D',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  externalQueueCard: {
    marginBottom: 20,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
  },
  queueBadge: { alignSelf: 'center' },
  eventName: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  position: { color: participantColors.accent, fontSize: 78, lineHeight: 94, fontWeight: '800', textAlign: 'center', marginTop: 18 },
  callIcon: { alignSelf: 'center', marginTop: 16 },
  calledTitle: { color: participantColors.accent, fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  callInstruction: { color: '#FFFFFF', fontSize: 16, textAlign: 'center', marginTop: 12 },
  externalQueueTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 24,
    textAlign: 'center',
  },
  externalQueueText: {
    color: '#A0A0B8',
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
    textAlign: 'center',
  },
  externalQueueAutoUpdate: {
    color: '#8282A8',
    fontSize: 13,
    marginTop: 22,
    textAlign: 'center',
  },
  externalQueueMeta: {
    color: '#A0A0B8',
    fontSize: 13,
    marginTop: 18,
  },
});
