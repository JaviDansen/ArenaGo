import { useMemo } from 'react';
import { getAdminEventAudience } from '../../services/adminAudienceService';
import AdminAudience from './components/AdminAudience';
import AdminButton from './components/AdminButton';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminNotice from './components/AdminNotice';
import useAdminHistory from './useAdminHistory';

export default function AdminEventBiAudienceScreen({ navigation, route }) {
  const eventId = route?.params?.eventId;
  const read = useMemo(() => eventId ? client => getAdminEventAudience(client, eventId) : null, [eventId]);
  const { data, pending, error, retry } = useAdminHistory(navigation, read, false, { detail: true });

  return <AdminLiveScreen title="Perfil completo do público" eyebrow="BI DO EVENTO" navigation={navigation}
    backLabel="Voltar ao BI do evento" onBack={() => navigation.goBack()} hideAdminBadge bottomSafeArea>
    {!read && <AdminNotice title="Perfil do público indisponível" />}
    {pending && <AdminNotice title="Carregando perfil do público..." />}
    {data && <AdminAudience audience={data} complete />}
    {error && <AdminNotice tone="error" title="Perfil do público indisponível" message={error}>
      <AdminButton label="Tentar novamente" onPress={retry} />
    </AdminNotice>}
  </AdminLiveScreen>;
}
