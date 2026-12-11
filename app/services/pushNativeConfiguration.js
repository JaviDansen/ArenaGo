import { Platform } from 'react-native';
import { createExpoNotificationsAdapter } from './expoNotificationsAdapter';

let configuration = null;
/** Ativação explícita depois de configurar projeto/build/credenciais pelo responsável. */
export function getNativePushConfiguration() {
  // Direct property access is required for Expo/Metro environment substitution.
  if (typeof process === 'undefined' || process.env == null
      || process.env.EXPO_PUBLIC_PUSH_ENABLED !== 'true' || !['ios', 'android'].includes(Platform.OS)) return null;
  const projectId = process.env.EXPO_PUBLIC_EXPO_PROJECT_ID;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(projectId ?? '')) return null;
  if (!configuration) configuration = {
    adapter: createExpoNotificationsAdapter(require('expo-notifications'), Platform.OS), projectId,
  };
  return configuration;
}
