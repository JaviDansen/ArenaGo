import { liveColors as adminBrand } from './components/AdminLiveUI';
import AdminAudience from './components/AdminAudience';
import AdminHistoryComments from './components/AdminHistoryComments';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { formatAdminDate } from '../../services/adminEventsService';
import { getAdminHistorySummary } from '../../services/adminHistoryService';
import { AdminBiRanking, AdminBiRatings, formatBiRating } from './components/AdminBiResults';
import AdminButton from './components/AdminButton';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminNotice from './components/AdminNotice';
import { HistoryBadge, HistoryDetailLink, HistoryHeading, HistoryMetric, historyStyles as hs } from './components/AdminHistoryUI';
import { AdminIcon, liveColors as c, liveStyles as s } from './components/AdminBrandUI';
import useAdminHistory from './useAdminHistory';
import { formatAdminDuration } from './formatAdminDuration';

const number = new Intl.NumberFormat('pt-BR');
const durationLabel = 'Tempo médio entre a entrada na arena e a última experiência concluída';

export function scheduledDuration(seconds) {
  const days = Math.floor(seconds / 86400);
  if (!days) return formatAdminDuration(seconds);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = Math.floor(seconds % 60);
  return [`${days} ${days === 1 ? 'dia' : 'dias'}`, hours ? `${hours} h` : '',
    minutes ? `${minutes} min` : '', remainder ? `${remainder} s` : ''].filter(Boolean).join(' ');
}

export default function AdminHistorySummaryScreen({ navigation, route }) {
  const eventId = route?.params?.eventId;
  const read = useMemo(() => client => getAdminHistorySummary(client, eventId), [eventId]);
  const state = useAdminHistory(navigation, read);
  const { width, fontScale } = useWindowDimensions();
  const [metricHeight, setMetricHeight] = useState(0);
  useEffect(() => { setMetricHeight(0); }, [width, fontScale, eventId]);
  const data = state.data;
  const event = data?.event;
  const population = data?.durationA.population;
  const durationDescription = population == null
    ? `${durationLabel}, sem dados de participação.`
    : `${durationLabel}, considerando ${number.format(population)} ${population === 1 ? 'participação' : 'participações'}.`;
  const openDetails = section => navigation.navigate('AdminHistoryDetails', { eventId, section, timezone: event.timezone });
  const metrics = data && [
    ['users', 'Participações registradas', number.format(data.overview.participations)],
    ['users', 'Participações únicas', data.overview.uniqueParticipants === null ? 'Indisponível' : number.format(data.overview.uniqueParticipants)],
    ['star', 'Avaliações enviadas', number.format(data.ratings.count)],
    ['star', 'Nota média', formatBiRating(data.ratings.mean)],
    ['layers', 'Atendimentos concluídos', number.format(data.overview.completed)],
    ['history', 'Tempo médio', formatAdminDuration(data.durationA.meanSeconds)],
  ];
  return <AdminLiveScreen title={event?.name ?? 'Resumo do evento'} eyebrow={event ? 'EVENTO ENCERRADO' : 'HISTÓRICO'}
    subtitle={event ? 'Resumo do evento' : undefined} titleAccessory={event ? <HistoryBadge /> : undefined}
    navigation={navigation} backLabel="Voltar ao Histórico" onBack={() => navigation.goBack()} showTabs activeTab="Histórico" historyHeader hideAdminBadge
    refreshControl={<RefreshControl refreshing={Boolean(state.refreshing)} onRefresh={state.refresh} tintColor={c.accent} />}>
    {state.pending && <AdminNotice title="Carregando resumo..." />}
    {state.error && <AdminNotice tone="error" title={state.stale ? 'Dados desatualizados' : 'Resumo indisponível'} message={state.error}>
      <AdminButton label="Tentar novamente" onPress={state.retry} />
    </AdminNotice>}
    {data && <>
      <View style={[hs.panel, styles.timing]}>
        <View style={styles.timeItem}>
          <AdminIcon name="calendar" size={20} />
          <View style={s.grow}>
            <Text style={hs.copy}>Início: {formatAdminDate(event.startsAt, event.timezone)}</Text>
            <Text style={hs.copy}>Término oficial: {formatAdminDate(event.officialEndsAt, event.timezone)}</Text>
            <Text style={hs.copy}>Encerramento {event.closedEarly ? 'antecipado' : 'efetivo'}: {formatAdminDate(event.closedAt, event.timezone)}</Text>
          </View>
        </View>
        <View style={styles.scheduled}>
          <AdminIcon name="history" size={20} />
          <View style={s.grow}><Text style={hs.copy}>Duração programada</Text>
            <Text style={hs.title}>{scheduledDuration(event.scheduledDurationSeconds)}</Text></View>
        </View>
      </View>
      <View style={hs.panel}>
        <HistoryHeading icon="chart">Resumo geral</HistoryHeading>
        <View style={styles.grid}>{metrics.map(([icon, label, value, detail]) =>
          <HistoryMetric key={label} icon={icon} label={label} value={value} detail={detail} centered
            accessibilityLabel={label === 'Tempo médio' ? `${value}. ${durationDescription}` : undefined}
            onLayout={event => setMetricHeight(height => Math.max(height, event.nativeEvent.layout.height))}
            style={[styles.summaryMetric, metricHeight > 0 && { minHeight: metricHeight }]} />)}
        </View>
        <Text style={[hs.copy, styles.empty]}>{durationDescription}</Text>
        {data.overview.participations === 0 && <Text style={[hs.copy, styles.empty]}>Evento sem participações</Text>}
      </View>
      <AdminBiRanking ranking={data.ranking} title="Experiências concluídas" compact />
      <AdminBiRatings ratings={data.ratings} compact />
      <AdminHistoryComments items={data.comments.slice(0, 2)} timezone={event.timezone}
        headerAction={data.comments.length > 2 && <HistoryDetailLink label="Ver mais comentários" onPress={() => openDetails('comments')} />} />
      <AdminAudience audience={data.audience} games={false}
        headerAction={<HistoryDetailLink label="Ver mais sobre o perfil do público" onPress={() => openDetails('audience')} />} />
    </>}
  </AdminLiveScreen>;
}

const styles = StyleSheet.create({
  timing: { gap: 12, marginTop: 0 },
  timeItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  scheduled: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderTopWidth: 1, borderTopColor: adminBrand.border, paddingTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryMetric: { flexGrow: 0, flexBasis: '48%', minWidth: 0 },
  empty: { marginTop: 8 },
});
