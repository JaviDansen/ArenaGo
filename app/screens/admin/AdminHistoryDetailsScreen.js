import { useMemo } from 'react';
import { Text } from 'react-native';
import { getAdminEventAudience } from '../../services/adminAudienceService';
import { listAdminHistoryComments } from '../../services/adminHistoryService';
import AdminAudience from './components/AdminAudience';
import AdminButton from './components/AdminButton';
import AdminHistoryComments from './components/AdminHistoryComments';
import { historyStyles as hs } from './components/AdminHistoryUI';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminNotice from './components/AdminNotice';
import useAdminHistory from './useAdminHistory';

export default function AdminHistoryDetailsScreen({ navigation, route }) {
  const { eventId, section, timezone } = route?.params ?? {};
  const comments = section === 'comments';
  const read = useMemo(() => {
    if (section === 'audience') return client => getAdminEventAudience(client, eventId);
    if (comments) return (client, cursor) => listAdminHistoryComments(client, eventId, cursor);
    return null;
  }, [comments, eventId, section]);
  const state = useAdminHistory(navigation, read, comments, { detail: true });
  const title = comments ? 'Comentários do evento' : 'Perfil completo do público';
  return <AdminLiveScreen title={title} eyebrow="HISTÓRICO" navigation={navigation}
    backLabel="Voltar ao resumo" onBack={() => navigation.goBack()} historyHeader hideAdminBadge bottomSafeArea>
    {!read && <AdminNotice title="Detalhes indisponíveis" />}
    {state.pending && <AdminNotice title={comments ? 'Carregando comentários...' : 'Carregando perfil do público...'} />}
    {state.data && (comments
      ? <AdminHistoryComments items={state.data} timezone={timezone}>
        {state.loadingMore && <Text accessibilityLiveRegion="polite" style={hs.copy}>Carregando mais comentários...</Text>}
        {state.nextCursor && !state.error && <AdminButton label="Carregar mais comentários" variant="secondary"
          loading={Boolean(state.loadingMore)} onPress={state.more} />}
      </AdminHistoryComments>
      : <AdminAudience audience={state.data} complete />)}
    {state.error && <AdminNotice tone="error"
      title={state.stale ? 'Não foi possível carregar mais comentários' : 'Detalhes indisponíveis'} message={state.error}>
      <AdminButton label="Tentar novamente" onPress={state.retry} />
    </AdminNotice>}
  </AdminLiveScreen>;
}
