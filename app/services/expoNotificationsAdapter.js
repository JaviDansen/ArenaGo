/** Construir apenas no bootstrap nativo autorizado, passando expo-notifications compatível. */
export function createExpoNotificationsAdapter(notifications, platform) {
  if (!['android', 'ios'].includes(platform)) return null;
  const ensureChannel = async () => {
    if (platform === 'android') await notifications.setNotificationChannelAsync('arena-calls', {
      name: 'Chamadas da Arena', importance: notifications.AndroidImportance.HIGH,
    });
  };
  return {
    platform,
    async hasPermission() { return (await notifications.getPermissionsAsync()).granted === true; },
    async requestPermission() {
      await ensureChannel();
      return (await notifications.requestPermissionsAsync()).granted === true;
    },
    async getToken(projectId) {
      await ensureChannel();
      return (await notifications.getExpoPushTokenAsync({ projectId })).data;
    },
    onTokenChange(callback) { const sub = notifications.addPushTokenListener(callback); return () => sub.remove(); },
    listen(receiver) {
      let stopped = false;
      notifications.setNotificationHandler({ handleNotification: async () => ({
        shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: false,
      }) });
      const received = notifications.addNotificationReceivedListener(n => {
        if (!stopped) void receiver(n.request.content.data, { opened: false });
      });
      const opened = notifications.addNotificationResponseReceivedListener(r => {
        if (!stopped) void receiver(r.notification.request.content.data, { opened: true });
      });
      void notifications.getLastNotificationResponseAsync().then(r => {
        if (r && !stopped) void receiver(r.notification.request.content.data, { opened: true, cold: true });
      }).catch(() => {});
      return () => { stopped = true; received.remove(); opened.remove(); notifications.setNotificationHandler(null); };
    },
  };
}
