import { createContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { createParticipationStore } from '../services/participationService';
import { createEventAdmissionStore } from '../services/eventAdmissionService';
import { createExternalCallAlertObserver } from '../services/queueAlertService';

/** PARTICIPANTE-02 (§6): observador de chamada externa por store, sem hooks adicionais no provider. */
const externalCallObservers = new WeakMap();
const isActiveApp = () => (AppState?.currentState ? AppState.currentState === 'active' : true);

export const ParticipationContext = createContext(null);

export function ParticipationProvider({ children, onOpenPushCall }) {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const getIdentity = () => {
    const value = authRef.current;
    return value?.isAuthenticated && value.user?.id && typeof value.getSessionEpoch === 'function'
      ? { userId: value.user.id, epoch: value.getSessionEpoch() } : null;
  };
  const storeRef = useRef(null);
  if (!storeRef.current) {
    storeRef.current = createParticipationStore({
      client: { get: (...args) => authRef.current.httpClient.get(...args) },
      getIdentity,
    });
  }
  const store = storeRef.current;
  if (!externalCallObservers.has(store) && typeof createExternalCallAlertObserver === 'function') {
    externalCallObservers.set(store, createExternalCallAlertObserver({ isAppActive: isActiveApp }));
  }
  const admissionRef = useRef(null);
  if (!admissionRef.current) {
    admissionRef.current = createEventAdmissionStore({
      client: {
        post: (...args) => authRef.current.httpClient.post(...args),
        get: (...args) => authRef.current.httpClient.get(...args),
      },
      getIdentity,
      refreshParticipation: () => store.refresh(),
      getParticipationSnapshot: () => store.getSnapshot(),
    });
  }
  const admissionStore = admissionRef.current;
  const [snapshot, setSnapshot] = useState(store.getSnapshot());
  const [admissionSnapshot, setAdmissionSnapshot] = useState(admissionStore.getSnapshot());
  const userId = auth?.isAuthenticated ? auth.user?.id : null;
  const epoch = userId && typeof auth.getSessionEpoch === 'function' ? auth.getSessionEpoch() : null;

  useEffect(() => auth?.subscribeVerifiedPush?.(async signal => {
    if (!signal.isCurrent()) return;
    await store.refresh();
    if (!signal.isCurrent() || store.getSnapshot().participation?.id !== signal.participation.id) return;
    if (signal.opened) onOpenPushCall?.(signal);
  }), [store, auth?.subscribeVerifiedPush, onOpenPushCall]);

  useEffect(() => {
    if (snapshot.status === 'ready' && !snapshot.syncStale && snapshot.userId === userId && snapshot.epoch === epoch
        && snapshot.participation?.status === 'waiting') void authRef.current?.requestPushPermission?.();
  }, [snapshot, userId, epoch]);

  useEffect(() => {
    const stopParticipation = store.subscribe((next) => {
      setSnapshot(next);
      try { externalCallObservers.get(store)?.observeSnapshot({ ...next,
        sessionId: authRef.current?.sessionId ?? authRef.current?.user?.sessionId ?? null }); } catch { /* alerta nunca afeta o estado */ }
    });
    const stopAdmission = admissionStore.subscribe(setAdmissionSnapshot);
    return () => { stopParticipation(); stopAdmission(); };
  }, [store, admissionStore]);
  useEffect(() => {
    const identity = userId && epoch !== null ? { userId, epoch } : null;
    store.setIdentity(identity);
    admissionStore.setIdentity(identity);
    if (userId && epoch !== null) void store.refresh();
    return () => { store.setIdentity(null); admissionStore.setIdentity(null); };
  }, [store, admissionStore, userId, epoch]);

  useEffect(() => {
    let previous = AppState.currentState;
    if (previous === 'background' || previous === 'inactive') store.suspend();
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active' && previous !== 'active') void store.resume();
      else if (next === 'background' || next === 'inactive') {
        externalCallObservers.get(store)?.markResuming();
        store.suspend();
      }
      previous = next;
    });
    return () => subscription.remove();
  }, [store]);

  const current = userId && snapshot.userId === userId && snapshot.epoch === epoch;
  const participation = current ? (snapshot.participation ? { ...snapshot.participation, source: 'server' } : snapshot.demoParticipation) : null;
  const currentAdmission = userId && admissionSnapshot.userId === userId && admissionSnapshot.epoch === epoch;
  const value = {
    participation,
    returnState: current ? snapshot.returnState : null,
    returnStateVersion: current ? snapshot.returnStateVersion : null,
    status: current ? snapshot.status : userId ? 'loading' : 'idle',
    error: current ? snapshot.error : null,
    syncStale: current ? Boolean(snapshot.syncStale) : false,
    refreshParticipation: store.refresh,
    syncCurrentParticipation: store.syncCurrentSilent,
    canPresentReturnEvaluation: store.canPresentReturnEvaluation,
    claimReturnEvaluation: store.claimReturnEvaluation,
    setParticipation: store.setDemoParticipation,
    admission: currentAdmission ? admissionSnapshot : null,
    lookupEvent: admissionStore.lookup,
    confirmEventEntry: admissionStore.confirm,
    revalidateEventEntry: admissionStore.revalidate,
    reconcileEntryIntent: admissionStore.reconcile,
    repeatPreviousEntry: admissionStore.repeatPrevious,
    abandonPreviousEntry: admissionStore.abandonPrevious,
    retryEntrySync: admissionStore.retrySync,
    isCurrentAdmission: admissionStore.isCurrent,
  };
  return <ParticipationContext.Provider value={value}>{children}</ParticipationContext.Provider>;
}
