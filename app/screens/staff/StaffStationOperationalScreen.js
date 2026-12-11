import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useStaffPullToRefresh } from './components/StaffRefreshContext';
import { staffDisabledButton } from './components/staffDisabledButton';
import { randomUUID } from 'expo-crypto';
import { useAuth } from '../../context/AuthContext';
import {
  createStaffOperationsCoordinator,
  fetchStaffStationState,
  fetchStaffStations,
} from '../../services/staffOperationsService';
import { defaultStaffIntentStorage } from '../../services/staffIntentStorage';
import { liveColors as c, liveStyles as live } from '../admin/components/AdminLiveUI';
import {
  CurrentServiceCard,
  ExperienceQueueCard,
  StationConfirmModal,
  StationHeaderCard,
} from './components/StaffStationSections';
import {
  describeStationFeedback,
  resolveStaffPollingIndicator,
  StaffPollingStatusPill,
} from './components/StaffSyncFeedback';
import { useStaffPolling } from './useStaffPolling';

const same = (a, b) => Boolean(a && b && ['userId', 'sessionId', 'eventId', 'stationId', 'epoch', 'revision']
  .every((key) => a[key] === b[key]));
const isRecoverableError = (kind) => kind === 'network' || kind === 'unavailable';

function ActionButton({ label, onPress, disabled = false, variant = 'primary' }) {
  const isSecondary = variant === 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'call' && styles.buttonCall,
        isSecondary && styles.buttonSecondary,
        disabled && staffDisabledButton.box,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, variant === 'call' && styles.buttonCallText, isSecondary && styles.buttonSecondaryText, disabled && staffDisabledButton.text]}>{label}</Text>
    </Pressable>
  );
}

export default function StaffStationOperationalScreen({
  event,
  experience,
  station,
  isEventCurrent,
  onChanged,
  onRefresh,
  accessDenied = false,
  accessDeniedKind = 'denied',
  onAccessDenied,
  onStationNotFound,
  getNow,
}) {
  const auth = useAuth();
  const focused = useIsFocused();
  const [appState, setAppState] = useState(() => AppState?.currentState ?? 'active');
  const mounted = useRef(true);
  const liveRef = useRef(null);
  liveRef.current = {
    auth,
    event,
    experience,
    station,
    isEventCurrent,
    onRefresh,
    onChanged,
    accessDenied,
    onAccessDenied,
    onStationNotFound,
  };

  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') return undefined;
    const subscription = AppState.addEventListener('change', (next) => {
      setAppState(next);
    });
    return () => subscription?.remove?.();
  }, []);

  const getContext = () => {
    const current = liveRef.current;
    const account = current.auth;
    if (
      !mounted.current
      || current.accessDenied
      || !account?.isAuthenticated
      || !account.isIdentityVerified()
      || !account.sessionId
      || !current.isEventCurrent()
      || !account.user?.roles?.includes('staff')
      || account.user.roles.includes('admin')
    ) return null;
    return {
      userId: account.user.id,
      sessionId: account.sessionId,
      eventId: current.event.id,
      stationId: current.station.id,
      epoch: account.getSessionEpoch(),
      revision: account.getIdentityRevision(),
    };
  };

  const coordinatorRef = useRef(null);
  if (!coordinatorRef.current && defaultStaffIntentStorage.isPersistent) {
    coordinatorRef.current = createStaffOperationsCoordinator({
      client: {
        get: (...args) => liveRef.current.auth.httpClient.get(...args),
        post: (...args) => liveRef.current.auth.httpClient.post(...args),
      },
      storage: defaultStaffIntentStorage,
      createKey: randomUUID,
      isCurrent: (ctx, scope) => !revokedKindRef.current
        && (ctx?.visitId === undefined || ctx.visitId === visitIdRef.current)
        && same(ctx, getContext())
        && (!scope || (scope.stationId === ctx.stationId && scope.eventId === ctx.eventId)),
      onStage: (stage, originScope) => {
        if (
          !mounted.current
          || revokedKindRef.current
          || !originScope
          || originScope.visitId !== visitIdRef.current
          || originScope.opId !== activeOpIdRef.current
          || !same(originScope, getContext())
        ) return;
        setView((previous) => (previous.busy ? { ...previous, busyKind: stage } : previous));
      },
      onAuthError: (info) => {
        const originScope = info?.context;
        if (
          !originScope
          || (originScope.visitId !== undefined && originScope.visitId !== visitIdRef.current)
          || !same(originScope, getContext())
        ) return;
        const feedback = info.phase === 'precondition'
          ? {
              kind: 'rejected',
              phase: 'precondition',
              status: info.status ?? null,
              code: info.code ?? null,
              network: false,
              timeout: false,
              transient: false,
            }
          : null;
        if (revokeStationAccess(info.kind, originScope, feedback) && originScope.opId) {
          revokedByOpRef.current = originScope.opId;
        }
      },
    });
  }
  const coordinator = coordinatorRef.current;

  const [view, setView] = useState({
    scope: null,
    status: 'loading',
    data: null,
    error: null,
    autoRecoverable: false,
    pending: null,
    busy: false,
    busyKind: null,
    feedback: null,
  });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [dialog, setDialog] = useState(null);
  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;
  const dispatching = useRef(false);
  const autoAttempt = useRef(null);
  const acknowledging = useRef(false);
  const generation = useRef(0);
  const pollingFlight = useRef(0);
  const pollSeq = useRef(0);
  const revokedKindRef = useRef(null);
  const visitIdRef = useRef(0);
  const opSeqRef = useRef(0);
  const activeOpIdRef = useRef(0);
  const revokedByOpRef = useRef(0);
  const [stationAvailabilityOverride, setStationAvailabilityOverride] = useState(null);
  const prevStationAvailabilityRef = useRef(station.availability);
  const dialogVerification = useRef(false);
  const [verifyingDialog, setVerifyingDialog] = useState(false);
  const effectiveAvailabilityRef = useRef(station.availability ?? 'available');
  const epoch = auth.getSessionEpoch();
  const revision = auth.getIdentityRevision();
  const context = getContext();

  function revokeStationAccess(kind, originScope, nextFeedback = null) {
    if (!mounted.current || !same(originScope, getContext())) return false;
    const alreadyRevoked = Boolean(revokedKindRef.current);
    const denyKind = kind === 'session' ? 'session' : 'denied';
    revokedKindRef.current = denyKind;
    generation.current += 1;
    pollSeq.current += 1;
    pollingFlight.current = 0;
    dialogRef.current = null;
    setDialog(null);
    setView((previous) => ({
      ...previous,
      status: 'error',
      data: null,
      pending: null,
      error: denyKind,
      autoRecoverable: false,
      busy: false,
      busyKind: null,
      feedback: nextFeedback,
    }));
    if (!alreadyRevoked) liveRef.current.onAccessDenied?.(denyKind);
    return true;
  }

  async function handleStationNotFound(originScope, originGeneration) {
    const verifyFn = liveRef.current.onStationNotFound;
    let outcome;
    if (verifyFn) {
      outcome = await verifyFn({
        stationId: originScope.stationId,
        experienceId: experience.id,
      });
    } else {
      try {
        await fetchStaffStations(liveRef.current.auth.httpClient, originScope.eventId);
        outcome = { outcome: 'local_denied', kind: 'denied' };
      } catch (verifyError) {
        if (verifyError?.status === 401) {
          outcome = { outcome: 'session', kind: 'session' };
        } else if (verifyError?.status === 403 || verifyError?.status === 404) {
          outcome = { outcome: 'event_denied', kind: 'denied' };
        } else {
          const verifyKind = (verifyError?.isNetworkError || verifyError?.isTimeout) ? 'network' : 'unavailable';
          outcome = { outcome: 'uncertain', kind: verifyKind };
        }
      }
    }
    if (!mounted.current || originGeneration !== generation.current || !same(originScope, getContext())) return;
    if (outcome?.outcome === 'stale') return;
    if (outcome?.outcome === 'session' || outcome?.outcome === 'event_denied') {
      const denyKind = outcome.outcome === 'session' ? 'session' : 'denied';
      revokedKindRef.current = denyKind;
      setView((previous) => ({ ...previous, status: 'error', data: null, pending: null, error: denyKind, autoRecoverable: false }));
      if (!verifyFn) {
        liveRef.current.onAccessDenied?.(denyKind);
      }
      return;
    }
    if (outcome?.outcome === 'uncertain') {
      const errKind = outcome.kind === 'network' ? 'network' : 'unavailable';
      setView((previous) => ({ ...previous, status: 'error', data: null, pending: null, error: errKind, autoRecoverable: false }));
      return;
    }
    setView((previous) => ({ ...previous, status: 'error', data: null, pending: null, error: 'denied', autoRecoverable: false }));
  }

  async function refresh(preserveFeedback = false) {
    const initial = getContext();
    const request = ++generation.current;
    pollingFlight.current = 0;
    pollSeq.current += 1;
    dialogRef.current = null;
    setDialog(null);
    if (!initial) {
      revokedKindRef.current = null;
      setView({
        scope: null,
        status: 'loading',
        data: null,
        error: null,
        autoRecoverable: false,
        pending: null,
        busy: false,
        busyKind: null,
        feedback: null,
      });
      return false;
    }
    setView((previous) => ({
      ...previous,
      scope: initial,
      status: 'loading',
      data: null,
      error: revokedKindRef.current,
      autoRecoverable: false,
      feedback: preserveFeedback ? previous.feedback : null,
    }));
    const visitAtStart = visitIdRef.current;
    const current = () => visitAtStart === visitIdRef.current
      && request === generation.current
      && same(initial, getContext());
    let stage = 'read';
    try {
      const data = await fetchStaffStationState(liveRef.current.auth.httpClient, event.id, experience.id, station.id);
      if (!current()) return false;
      setStationAvailabilityOverride(null);
      revokedKindRef.current = null;
      revokedByOpRef.current = 0;
      let pending = null;
      if (coordinator) {
        stage = 'pending';
        pending = await coordinator.pending({ ...initial, visitId: visitAtStart });
      }
      if (!current() || revokedKindRef.current) return false;
      setView((previous) => ({ ...previous, status: 'ready', data, pending, error: null, autoRecoverable: false }));
      return true;
    } catch (error) {
      if (visitAtStart !== visitIdRef.current || !same(initial, getContext())) return false;
      if (error?.status === 401 || error?.status === 403) {
        revokeStationAccess(error.status === 401 ? 'session' : 'denied', initial, null);
        return false;
      }
      if (request !== generation.current) return false;
      if (error?.status === 404) {
        const nextGen = ++generation.current;
        pollingFlight.current = 0;
        pollSeq.current += 1;
        dialogRef.current = null;
        setDialog(null);
        setView((previous) => ({ ...previous, status: 'error', data: null, pending: null, error: 'verifying', autoRecoverable: false }));
        await handleStationNotFound(initial, nextGen);
        return false;
      }
      const persistedRevocation = revokedKindRef.current;
      const kind = (error?.isNetworkError || error?.isTimeout) ? 'network' : 'unavailable';
      setView((previous) => ({
        ...previous,
        status: 'error',
        data: null,
        pending: stage === 'pending' ? { kind: 'storage_error' } : null,
        error: persistedRevocation ?? kind,
        autoRecoverable: !persistedRevocation && stage === 'read',
      }));
      return false;
    }
  }

  async function poll() {
    const scope = getContext();
    const request = generation.current;
    const currentView = viewRef.current;
    const canRetry = currentView.status === 'error'
      && currentView.autoRecoverable
      && !revokedKindRef.current
      && isRecoverableError(currentView.error);
    if (
      !scope
      || revokedKindRef.current
      || pollingFlight.current === request
      || (currentView.status !== 'ready' && !canRetry)
      || currentView.busy
      || dialogRef.current
      || dispatching.current
      || acknowledging.current
    ) return;
    const wasReady = currentView.status === 'ready';
    const visitAtStart = visitIdRef.current;
    const seq = ++pollSeq.current;
    pollingFlight.current = request;
    try {
      const data = await fetchStaffStationState(liveRef.current.auth.httpClient, event.id, experience.id, station.id);
      if (visitAtStart !== visitIdRef.current || request !== generation.current || seq !== pollSeq.current || !same(scope, getContext()) || revokedKindRef.current) return;
      setStationAvailabilityOverride(null);
      if (wasReady) {
        setView((previous) => ({ ...previous, data, error: null, autoRecoverable: false }));
        return;
      }
      let pending = null;
      if (coordinator) {
        try {
          pending = await coordinator.pending({ ...scope, visitId: visitAtStart });
        } catch {
          pending = { kind: 'storage_error' };
        }
      }
      if (visitAtStart !== visitIdRef.current || request !== generation.current || seq !== pollSeq.current || !same(scope, getContext()) || revokedKindRef.current) return;
      setView((previous) => ({ ...previous, status: 'ready', data, pending, error: null, autoRecoverable: false }));
    } catch (error) {
      if (visitAtStart !== visitIdRef.current || !same(scope, getContext())) return;
      if (error?.status === 401 || error?.status === 403) {
        revokeStationAccess(error.status === 401 ? 'session' : 'denied', scope, null);
        return;
      }
      if (request !== generation.current || seq !== pollSeq.current || revokedKindRef.current) return;
      if (error?.status === 404) {
        const nextGen = ++generation.current;
        pollingFlight.current = 0;
        pollSeq.current += 1;
        dialogRef.current = null;
        setDialog(null);
        setView((previous) => ({ ...previous, data: null, status: 'error', pending: null, error: 'verifying', autoRecoverable: false }));
        await handleStationNotFound(scope, nextGen);
        return;
      }
      if (wasReady) {
        // Falha transitória em voo com modal aberto não bloqueia o botão de confirmação:
        // dispatch() revalida o estado oficial no servidor antes de enviar a mutação.
        if (dialogRef.current) return;
        setView((previous) => ({ ...previous, error: 'stale', autoRecoverable: false }));
        return;
      }
      const kind = (error?.isNetworkError || error?.isTimeout) ? 'network' : 'unavailable';
      setView((previous) => ({ ...previous, status: 'error', data: null, error: kind, autoRecoverable: true }));
    } finally {
      if (pollingFlight.current === request && pollSeq.current === seq) {
        pollingFlight.current = 0;
      }
    }
  }

  const hasModalOpen = Boolean(dialog && !accessDenied && same(dialog.context, context) && !view.busy);
  const recoverableError = view.status === 'error'
    && view.autoRecoverable
    && !revokedKindRef.current
    && isRecoverableError(view.error);
  const pollingEnabled = Boolean(
    !accessDenied
    && !revokedKindRef.current
    && context
    && same(view.scope, context)
    && (view.status === 'ready' || recoverableError)
    && !view.busy
    && !hasModalOpen
    && !dispatching.current
    && !acknowledging.current,
  );

  useStaffPolling(
    pollingEnabled,
    poll,
    5000,
    `${event.id}:${station.id}:${epoch}:${revision}`,
  );

  // STAFF-05 (D.2 / AUD-02): invalida o modal quando houver mudança oficial posterior à abertura
  // (outro operador resolveu/substituiu a chamada, evento encerrado ou leitura oficial divergente),
  // sem derrubar um modal legítimo por snapshot atrasado do painel que já era null na abertura.
  useEffect(() => {
    const target = dialog?.action?.serviceSessionId;
    if (!dialog || !target || accessDenied) return;
    const closed = event?.effectivePhase === 'closed' || event?.status === 'closed';

    const replacedByRead = Boolean(view.data) && view.data.pending?.serviceSessionId !== target;
    if (!(closed || replacedByRead || view.error === 'stale')) return;
    dialogRef.current = null;
    setDialog(null);
    setView((previous) => ({ ...previous, feedback: { kind: 'blocked' } }));
    if (!closed) void refresh(true);
  }, [
    dialog,
    accessDenied,
    event?.effectivePhase,
    event?.status,
    station?.pendingServiceSessionId,
    view.data,
    view.error,
  ]);

  // Uma diferença do painel exige leitura nova, sem presumir ordem dos snapshots.
  useEffect(() => {
    const availabilityChanged = station.availability !== prevStationAvailabilityRef.current;
    prevStationAvailabilityRef.current = station.availability;
    const expected = dialogRef.current;
    const target = expected?.action?.serviceSessionId;
    const pendingChanged = target && station.pendingServiceSessionId !== undefined
      && station.pendingServiceSessionId !== expected.openedDashboardPending
      && station.pendingServiceSessionId !== target;
    if (!availabilityChanged && !pendingChanged) return;
    generation.current += 1;
    pollSeq.current += 1;
    pollingFlight.current = 0;
    if (availabilityChanged) setStationAvailabilityOverride(station.availability);
    if (!expected) {
      if (station.availability === 'available' && !viewRef.current.busy
          && viewRef.current.status === 'ready') void refresh(true);
      return;
    }
    const scope = getContext();
    const request = generation.current;
    const visit = visitIdRef.current;
    if (!scope || liveRef.current.accessDenied || revokedKindRef.current) return;
    dialogVerification.current = true;
    setVerifyingDialog(true);
    const current = () => mounted.current && !liveRef.current.accessDenied
      && visit === visitIdRef.current && request === generation.current
      && same(scope, getContext()) && dialogRef.current === expected;
    void (async () => {
      try {
        const data = await fetchStaffStationState(liveRef.current.auth.httpClient,
          event.id, experience.id, station.id);
        if (!current()) return;
        setStationAvailabilityOverride(null);
        setView(previous => ({ ...previous, data, error: null }));
        const closed = liveRef.current.event?.effectivePhase === 'closed'
          || liveRef.current.event?.status === 'closed';
        if (closed || data.pending?.serviceSessionId !== target) {
          dialogRef.current = null;
          setDialog(null);
          setView(previous => ({ ...previous, feedback: { kind: 'blocked' } }));
        } else {
          const verified = { ...expected, readGen: request,
            openedDashboardPending: station.pendingServiceSessionId };
          dialogRef.current = verified;
          setDialog(verified);
        }
        dialogVerification.current = false;
        setVerifyingDialog(false);
      } catch (error) {
        if (!current()) return;
        if (error?.status === 401 || error?.status === 403) {
          revokeStationAccess(error.status === 401 ? 'session' : 'denied', scope, null);
        } else if (error?.status === 404) {
          dialogRef.current = null;
          setDialog(null);
          setView(previous => ({ ...previous, data: null, pending: null,
            status: 'error', error: 'verifying', autoRecoverable: false }));
          try {
            await handleStationNotFound(scope, request);
          } catch {
            if (mounted.current && request === generation.current && same(scope, getContext())) {
              setView(previous => ({ ...previous, error: 'unavailable', autoRecoverable: true }));
            }
          }
        }
        // Falha transitória mantém a confirmação bloqueada até cancelar e atualizar.
      }
    })();
  }, [station.availability, station.pendingServiceSessionId]);


  useEffect(() => {
    mounted.current = true;
    visitIdRef.current += 1;
    activeOpIdRef.current = 0;
    revokedByOpRef.current = 0;
    dispatching.current = false;
    acknowledging.current = false;
    autoAttempt.current = null;
    revokedKindRef.current = null;
    prevStationAvailabilityRef.current = station.availability;
    dialogVerification.current = false;
    setVerifyingDialog(false);
    setStationAvailabilityOverride(null);
    // A nova visita não herda representação visual nem pending em memória.
    // refresh relê a intenção persistida; não libera operações por este reset.
    dialogRef.current = null;
    setDialog(null);
    setView({
      scope: null,
      status: 'loading',
      data: null,
      error: null,
      autoRecoverable: false,
      pending: null,
      busy: false,
      busyKind: null,
      feedback: null,
    });
    if (!liveRef.current.accessDenied) void refresh();
    return () => {
      mounted.current = false;
      visitIdRef.current += 1;
      activeOpIdRef.current = 0;
      revokedByOpRef.current = 0;
      dispatching.current = false;
      acknowledging.current = false;
      generation.current += 1;
      pollSeq.current += 1;
      pollingFlight.current = 0;
      dialogRef.current = null;
    };
  }, [event.id, experience.id, station.id, auth.user?.id, auth.sessionId, epoch, revision]);

  useEffect(() => {
    if (!accessDenied) return;
    const denyKind = accessDeniedKind === 'session' ? 'session' : 'denied';
    revokedKindRef.current = denyKind;
    activeOpIdRef.current = 0;
    revokedByOpRef.current = 0;
    generation.current += 1;
    pollSeq.current += 1;
    pollingFlight.current = 0;
    dialogRef.current = null;
    setDialog(null);
    autoAttempt.current = null;
    setView({
      scope: null,
      status: 'error',
      data: null,
      error: denyKind,
      autoRecoverable: false,
      pending: null,
      busy: false,
      busyKind: null,
      feedback: null,
    });
  }, [accessDenied, accessDeniedKind]);

  useEffect(() => {
    const pending = view.pending;
    const scope = view.scope;
    if (
      accessDenied
      || revokedKindRef.current
      || !coordinator
      || view.status !== 'ready'
      || view.busy
      || pending?.kind !== 'terminal_pending'
      || !pending.receiptId
      || !same(scope, getContext())
      || autoAttempt.current === pending.receiptId
      || acknowledging.current
    ) return;
    const ackVisitId = visitIdRef.current;
    autoAttempt.current = pending.receiptId;
    acknowledging.current = true;
    setView((previous) => ({ ...previous, busy: true, busyKind: 'acknowledging' }));
    void (async () => {
      const target = { ...scope, visitId: ackVisitId, serviceSessionId: pending.serviceSessionId ?? null };
      let verified = false;
      try {
        const cleanup = await coordinator.cleanupTerminal(target, pending.receiptId);
        if (['terminal_pending', 'cleanup_pending'].includes(cleanup.kind) && ackVisitId === visitIdRef.current && same(scope, getContext())) {
          await coordinator.acknowledgeTerminal(target, pending.receiptId);
          // O marcador concluído e a ausência do recibo precisam ser confirmados por nova leitura.
          const remaining = await coordinator.pending({ ...scope, visitId: ackVisitId });
          verified = remaining.kind === 'none';
        }
      } catch { /* A releitura manterá o bloqueio se o armazenamento falhar. */ }
      if (ackVisitId === visitIdRef.current) acknowledging.current = false;
      if (ackVisitId === visitIdRef.current && !revokedKindRef.current && same(scope, getContext())) {
        if (verified) setView((previous) => ({ ...previous, feedback: pending.outcome }));
        setView((previous) => ({ ...previous, busy: false, busyKind: null }));
        await refresh(true);
      } else if (ackVisitId === visitIdRef.current && !revokedKindRef.current && getContext()) {
        void refresh();
      }
    })();
  }, [accessDenied, view.pending, view.scope, coordinator]);

  const eventClosed = event?.effectivePhase === 'closed' || event?.status === 'closed';
  const blocked = !same(view.scope, context)
    || eventClosed
    || Boolean(revokedKindRef.current)
    || view.busy
    || view.status !== 'ready'
    || view.error === 'stale'
    || !coordinator
    || dispatching.current
    || acknowledging.current
    || (view.pending && view.pending.kind !== 'none');

  const open = (action) => {
    if (!blocked && context) {
      setDialog({
        action,
        context,
        observed: view.data,
        readGen: generation.current,
        openedDashboardPending: station?.pendingServiceSessionId,
      });
    }
  };

  async function dispatch(expected, fromDialog = false) {
    const liveEvent = liveRef.current.event;
    if (
      !expected
      || dispatching.current
      || (fromDialog && dialogVerification.current)
      || acknowledging.current
      || revokedKindRef.current
      || liveEvent?.effectivePhase === 'closed'
      || liveEvent?.status === 'closed'
      || !coordinator
      || expected.readGen !== generation.current
      || (fromDialog && dialogRef.current !== expected)
      || (!fromDialog && (expected.action.kind !== 'call' || dialogRef.current))
      || !same(expected.context, getContext())
      || !same(viewRef.current.scope, getContext())
      || viewRef.current.busy
      || viewRef.current.status !== 'ready'
      || viewRef.current.error === 'stale'
      || (viewRef.current.pending && viewRef.current.pending.kind !== 'none')
    ) return;
    if (
      expected.action.kind === 'call'
      && (
        !viewRef.current.data?.canCall
        || viewRef.current.data.pending
        || viewRef.current.data.waitingCount === 0
        || viewRef.current.data.availability !== 'available'
        || effectiveAvailabilityRef.current !== 'available'
      )
    ) return;
    dispatching.current = true;
    generation.current += 1;
    pollSeq.current += 1;
    pollingFlight.current = 0;
    dialogRef.current = null;
    setDialog(null);
    const scope = expected.context;
    const originVisitId = visitIdRef.current;
    const opId = ++opSeqRef.current;
    activeOpIdRef.current = opId;
    const opScope = { ...scope, visitId: originVisitId, opId };
    setView((previous) => ({ ...previous, busy: true, busyKind: 'precondition', feedback: null }));
    try {
      let result;
      try {
        const action = expected.action;
        result = action.kind === 'call'
          ? await coordinator.callNext(opScope, experience.id, station.id)
          : action.kind === 'complete'
            ? await coordinator.complete(opScope, action.serviceSessionId, station.id)
            : action.kind === 'absent'
              ? await coordinator.absent(opScope, action.serviceSessionId, station.id)
              : await coordinator.removeCalled(opScope, experience.id, station.id, action.serviceSessionId);
      } catch {
        result = { kind: 'storage_error' };
      }
      const isExactOriginContext = mounted.current
        && !liveRef.current.accessDenied
        && originVisitId === visitIdRef.current
        && opSeqRef.current === opId
        && same(scope, getContext());
      if (
        (result?.kind === 'rejected' || result?.kind === 'rejected_cleanup_pending')
        && (result.status === 401 || result.status === 403)
      ) {
        const preservedFeedback = (result.phase === 'precondition' || result.kind === 'rejected_cleanup_pending')
          ? result
          : null;
        if (!isExactOriginContext) {
          return;
        }
        if (revokedKindRef.current && revokedByOpRef.current !== opId) {
          return;
        }
        if (revokeStationAccess(result.status === 401 ? 'session' : 'denied', scope, preservedFeedback)) {
          revokedByOpRef.current = opId;
        }
        return;
      }
      if (!isExactOriginContext || revokedKindRef.current) return;
      setView((previous) => ({ ...previous, busy: false, busyKind: null, feedback: result }));
      const refreshedOk = await refresh(true);
      if (refreshedOk && !revokedKindRef.current && originVisitId === visitIdRef.current && same(scope, getContext()) && (result?.kind === 'confirmed' || result?.kind === 'confirmed_cleanup_pending')) {
        liveRef.current.onChanged?.();
      }
    } finally {
      if (activeOpIdRef.current === opId) activeOpIdRef.current = 0;
      if (originVisitId === visitIdRef.current) dispatching.current = false;
    }
  }

  async function resolvePending(expected, scope) {
    const pending = viewRef.current.pending;
    if (
      !coordinator
      || acknowledging.current
      || !same(scope, getContext())
      || viewRef.current.busy
      || !pending
      || !expected
      || pending.kind !== expected.kind
      || !expected.receiptId
      || pending.receiptId !== expected.receiptId
    ) return;
    const originVisitId = visitIdRef.current;
    setView((previous) => ({ ...previous, busy: true, busyKind: 'cancelling' }));
    try {
      if (pending.kind === 'reserved') await coordinator.cancelReserved(scope, expected.receiptId);
    } catch { /* A intenção permanece bloqueada; nova leitura mostra o estado persistido. */ }
    if (mounted.current && originVisitId === visitIdRef.current && !revokedKindRef.current && same(scope, getContext())) {
      setView((previous) => ({ ...previous, busy: false, busyKind: null }));
      await refresh();
    }
  }

  const canRefreshManually = () => focused && appState === 'active' && Boolean(getContext())
    && same(viewRef.current.scope, getContext())
    && !dispatching.current && !acknowledging.current && !viewRef.current.busy
    && viewRef.current.status !== 'loading' && viewRef.current.error !== 'verifying' && !dialogVerification.current;
  const refreshManually = async () => {
    if (!canRefreshManually()) return;
    autoAttempt.current = null;
    const scope = getContext();
    const visit = visitIdRef.current;
    const refreshedOk = await refresh();
    if (refreshedOk && visit === visitIdRef.current && same(scope, getContext())) await liveRef.current.onRefresh?.();
  };
  useStaffPullToRefresh(refreshManually, focused && appState === 'active' && context ? JSON.stringify(context) : null,
    canRefreshManually);

  const messages = {
    verifying: 'Verificando acesso à estação...',
    session: 'Sessão inválida. Entre novamente.',
    denied: 'Acesso à estação indisponível.',
    network: 'Falha de conexão. Atualize a estação.',
    unavailable: 'Não foi possível consultar a estação.',
    stale: 'Dados da estação possivelmente desatualizados. Atualize antes de operar.',
  };

  if (accessDenied) {
    return (
      <View style={styles.content}>
        <View style={styles.errorCard}>
          <Text accessibilityRole="alert" style={styles.alertMessage}>
            {accessDeniedKind === 'session' ? messages.session : messages.denied}
          </Text>
        </View>
      </View>
    );
  }

  if (!context) return null;
  if (!same(view.scope, context)) {
    return (
      <View style={styles.content}>
        <View accessibilityRole="progressbar" style={styles.stateCard}>
          <ActivityIndicator color={c.accent} />
          <Text style={styles.message}>Verificando atendimento da estação...</Text>
        </View>
      </View>
    );
  }


  const data = view.data;
  const pending = view.pending;
  const effectiveAvailability = stationAvailabilityOverride ?? data?.availability ?? station.availability;
  effectiveAvailabilityRef.current = effectiveAvailability;
  const callDisabled = blocked
    || !data?.canCall
    || Boolean(data?.pending)
    || (data?.waitingCount ?? 0) === 0
    || effectiveAvailability !== 'available';
  const showUnavailableHint = Boolean(data && !data.pending && effectiveAvailability === 'unavailable');
  const showCallClosedHint = Boolean(data && !data.pending && effectiveAvailability === 'available' && !data.canCall && data.waitingCount > 0);
  const feedbackNotice = describeStationFeedback(view.feedback);
  const pollingIndicator = resolveStaffPollingIndicator({
    hidden: accessDenied || (view.status === 'error' && (view.error === 'denied' || view.error === 'session')),
    verifying: view.status === 'error' && view.error === 'verifying',
    loading: view.status === 'loading',
    pollingEnabled,
    visible: focused && appState === 'active',
    stale: view.error === 'stale',
    recoverableError,
    unavailableError: view.status === 'error' && !recoverableError && view.error !== 'verifying',
    intervalSeconds: 5,
  });

  return (
    <View style={styles.content}>
      <StationHeaderCard
        stationLabel={station.label}
        experienceName={experience.name}
        eventName={event.name}
        availability={effectiveAvailability}
      />

      {view.status === 'loading' && (
        <View accessibilityRole="progressbar" style={styles.stateCard}>
          <ActivityIndicator color={c.accent} />
          <Text style={styles.message}>Carregando atendimento...</Text>
        </View>
      )}

      {view.busy && (
        <View accessibilityRole="progressbar" style={styles.stateCard}>
          <ActivityIndicator color={c.accent} />
          <Text style={styles.message}>
            {view.busyKind === 'acknowledging' || acknowledging.current
              ? 'Finalizando reconhecimento seguro local...'
              : view.busyKind === 'cancelling'
                ? 'Descartando solicitação não enviada...'
                : view.busyKind === 'precondition'
                  ? 'Verificando condições antes do envio...'
                  : view.busyKind === 'preparing'
                    ? 'Preparando solicitação com segurança...'
                    : view.busyKind === 'dispatching'
                      ? 'Registrando envio seguro...'
                      : view.busyKind === 'persisting'
                        ? 'Registrando resultado com segurança...'
                        : 'Processando operação no servidor...'}
          </Text>
        </View>
      )}

      {view.status === 'error' && view.error === 'verifying' && (
        <View accessibilityRole="progressbar" style={styles.stateCard}>
          <ActivityIndicator color={c.accent} />
          <Text style={styles.message}>{messages.verifying}</Text>
        </View>
      )}

      {view.status === 'error' && view.error !== 'verifying' && (
        <View style={styles.errorCard}>
          <Text accessibilityRole="alert" style={styles.alertMessage}>{messages[view.error]}</Text>
        </View>
      )}

      {view.error === 'stale' && (
        <View style={styles.warningCard}>
          <Text accessibilityRole="alert" style={styles.warningMessage}>{messages.stale}</Text>
        </View>
      )}

      {feedbackNotice && (
        <View style={feedbackNotice.tone === 'success' ? styles.successCard : styles.warningCard}>
          <Text
            accessibilityRole="alert"
            style={feedbackNotice.tone === 'success' ? styles.successMessage : styles.warningMessage}
          >
            {feedbackNotice.text}
          </Text>
        </View>
      )}

      {data && (
        <>
          <ExperienceQueueCard
            waitingCount={data.waitingCount}
            waiting={data.waiting}
          />

          {!data.pending && (
            <View style={styles.callBlock}>
              <ActionButton
                label="Chamar próximo"
                variant="call"
                disabled={callDisabled}
                onPress={() => dispatch({ action: { kind: 'call' }, context, readGen: generation.current })}
              />
              {showUnavailableHint && (
                <Text style={styles.helperNote}>
                  Estação indisponível no momento. A fila da experiência continua visível para consulta.
                </Text>
              )}
              {showCallClosedHint && (
                <Text style={styles.helperNote}>
                  Novas chamadas não estão liberadas pelo servidor neste momento.
                </Text>
              )}
            </View>
          )}

          <CurrentServiceCard
            pending={data.pending}
            blocked={blocked}
            onComplete={(serviceSessionId) => open({ kind: 'complete', serviceSessionId })}
            onAbsent={(serviceSessionId) => open({ kind: 'absent', serviceSessionId })}
            onRemove={(serviceSessionId) => open({ kind: 'remove_called', serviceSessionId })}
            getNow={getNow}
          />
        </>
      )}

      {!coordinator && (
        <View style={styles.warningCard}>
          <Text style={styles.warningMessage}>
            Operações indisponíveis sem armazenamento seguro neste dispositivo.
          </Text>
        </View>
      )}

      {pending?.kind === 'pending_other' && (
        <View style={styles.warningCard}>
          <Text style={styles.warningMessage}>
            Há uma operação pendente em outra sessão, evento ou estação desta conta.
          </Text>
        </View>
      )}

      {pending?.kind === 'pending_reconciliation' && (
        <View style={styles.warningCard}>
          <Text style={styles.warningMessage}>
            Resultado incerto. Não repita a operação; peça reconciliação ao responsável.
          </Text>
        </View>
      )}

      {pending?.kind === 'reserved' && (
        <View style={styles.warningCard}>
          <Text style={styles.warningMessage}>Solicitação registrada, ainda não enviada.</Text>
          <ActionButton
            label="Descartar solicitação não enviada"
            variant="secondary"
            disabled={view.busy}
            onPress={() => resolvePending(pending, context)}
          />
        </View>
      )}

      {pending?.kind === 'terminal_pending' && (
        <View style={styles.warningCard}>
          <Text accessibilityRole="alert" style={styles.warningMessage}>
            Resultado registrado; reconhecimento seguro pendente. As operações permanecem bloqueadas.
          </Text>
        </View>
      )}

      {pending?.kind === 'storage_error' && (
        <View style={styles.warningCard}>
          <Text style={styles.warningMessage}>
            Não foi possível verificar a intenção persistida. Operações bloqueadas.
          </Text>
        </View>
      )}

      <StaffPollingStatusPill indicator={pollingIndicator} />

      {view.error || view.pending?.kind === 'storage_error' ? <ActionButton
        label="Tentar novamente"
        variant="secondary"
        disabled={view.busy || view.status === 'loading' || view.error === 'verifying'}
        onPress={refreshManually}
      /> : null}

      <StationConfirmModal
        visible={hasModalOpen}
        dialog={dialog}
        verifying={verifyingDialog}
        onConfirm={() => dispatch(dialog, true)}
        onCancel={() => {
          dialogVerification.current = false;
          setVerifyingDialog(false);
          dialogRef.current = null;
          setDialog(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  callBlock: { gap: 6, marginTop: 2 },
  stateCard: { ...live.card, ...live.row, marginTop: 0 },
  errorCard: { ...live.card, marginTop: 0, backgroundColor: c.dangerSurface, borderColor: c.danger, gap: 8 },
  warningCard: { ...live.card, marginTop: 0, backgroundColor: c.warningSurface, borderColor: c.warning, gap: 10 },
  successCard: { ...live.card, marginTop: 0, backgroundColor: c.successSurface, borderColor: '#10B981', gap: 8 },
  message: { color: c.muted, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  alertMessage: { color: '#FECACA', fontSize: 14, lineHeight: 20 },
  warningMessage: { color: '#FDE68A', fontSize: 14, lineHeight: 20 },
  successMessage: { color: '#A7F3D0', fontSize: 14, lineHeight: 20 },
  helperNote: { color: c.muted, fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: c.accentStrong, borderRadius: 14, minHeight: 52, paddingVertical: 14,
    paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonSecondary: { backgroundColor: '#251A33', borderWidth: 1, borderColor: c.border, minHeight: 48, paddingVertical: 12 },
  buttonCall: { backgroundColor: c.accent },
  buttonCallText: { color: c.background },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
  buttonText: { color: c.onAccent, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  buttonSecondaryText: { color: c.text, fontSize: 15 },
});
