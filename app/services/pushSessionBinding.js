import { AppState } from 'react-native';
import { createPushInstallationManager } from './pushInstallationService';
import { createPushInstallationStorage } from './pushInstallationStorage';
import { createPushNotificationReceiver } from './pushNotificationReceiver';
import { createCallAlertCoordinator, sharedCallAlertMemory } from './queueAlertService';
import { explainArenaPushPermission } from './pushPermissionExplanation';

export function createPushSessionBinding(manager, adapter, projectId, listeners) {
  const getIdentity = () => {
    const s = manager.getSnapshot();
    return s.isAuthenticated && s.identityStatus === 'verified' && s.user?.id
      ? { userId: s.user.id, sessionId: s.user.sessionId, epoch: manager.getSessionEpoch() } : null;
  };
  const alerts = createCallAlertCoordinator({ memory: sharedCallAlertMemory,
    isAppActive: () => AppState.currentState === 'active' });
  const receiver = createPushNotificationReceiver({ client: manager.client, getIdentity, alerts,
    onVerifiedCall: async signal => { for (const listener of listeners) await listener(signal); } });
  return { receiver, manager: createPushInstallationManager({ client: manager.client,
    storage: createPushInstallationStorage(), adapter, getIdentity, projectId, receiver,
    explainPermission: explainArenaPushPermission }) };
}
