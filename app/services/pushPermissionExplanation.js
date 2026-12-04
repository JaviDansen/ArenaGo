import { Alert } from 'react-native';
export function explainArenaPushPermission() {
  return new Promise(resolve => Alert.alert('Avisos de chamada',
    'Deseja receber avisos quando chegar sua vez? Você pode continuar usando as filas sem permitir notificações.', [
      { text: 'Agora não', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Continuar', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }));
}
