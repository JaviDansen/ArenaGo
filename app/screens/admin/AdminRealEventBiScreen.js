import AdminAudience from './components/AdminAudience';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminNotice from './components/AdminNotice';
import AdminButton from './components/AdminButton';
import { AdminIcon, liveColors as c, liveStyles as s } from './components/AdminBrandUI';
import { AdminBiRanking, AdminBiRatings } from './components/AdminBiResults';
import { adminEventPhases, formatAdminDate } from '../../services/adminEventsService';
import useAdminBi from './useAdminBi';
import { formatAdminDuration } from './formatAdminDuration';
import { HistoryDetailLink } from './components/AdminHistoryUI';

const overviewMetrics = [
  ['Participações registradas', 'participations'], ['Participações únicas', 'uniqueParticipants'],
  ['Atendimentos concluídos', 'completed'], ['Ausências registradas', 'absent'],
];
const durationMetrics = [
  ['durationA', 'Indicador A', 'Tempo médio da entrada até a última experiência concluída'],
  ['durationB', 'Indicador B', 'Tempo médio da entrada até a saída voluntária'],
];

// The consolidated BI still uses its existing duration presentation.
export function formatBiDuration(seconds) {
  if(seconds===null)return 'Sem população elegível';
  const minutes=Math.floor(seconds/60);
  return minutes>=60?`${Math.floor(minutes/60)}h ${minutes%60}min`:`${minutes}min`;
}
export default function AdminEventBiScreen({navigation,route,eventId:selected}) {
  const eventId=selected??route?.params?.eventId;
  const {data,pending,refreshing,error,stale,refresh,discard}=useAdminBi(navigation,eventId);
  const openAudience = () => {
    if (!data || !discard(data)) return;
    navigation.navigate('AdminEventBiAudience', { eventId: data.event.id });
  };
  return <AdminLiveScreen title="BI do Evento" eyebrow="PAINEL DO EVENTO" subtitle="Acompanhe os resultados e indicadores do evento."
    navigation={navigation} backLabel="Voltar ao evento" onBack={()=>navigation.popTo('AdminRealEvent',{eventId})} showTabs
    refreshControl={<RefreshControl refreshing={Boolean(refreshing)} onRefresh={refresh} tintColor={c.accent} />}>
    {pending&&<AdminNotice title="Carregando indicadores..." />}
    {error&&<AdminNotice tone="error" title={stale?'Dados desatualizados':'BI indisponível'} message={error} />}
    <AdminButton label={refreshing?'Atualizando indicadores...':'Atualizar indicadores'} onPress={refresh} disabled={Boolean(refreshing)} variant="secondary" />
    {data&&<>
      <View style={[s.card,s.row]}><AdminIcon name="calendar" /><View style={s.grow}><Text style={s.title}>{data.event.name}</Text>
        <Text style={s.body}>{adminEventPhases[data.event.effectivePhase]}</Text><Text style={s.body}>
          {data.event.effectivePhase==='closed'?'Resultados de evento encerrado':'Resultados parciais · atualização periódica'}</Text></View></View>
      <Text style={styles.heading}>VISÃO GERAL</Text><View style={styles.grid}>
        {overviewMetrics.map(([label, key]) => <View key={key} style={[s.card, styles.metric]} testID={`admin-bi-${key}`}>
          <Text style={data.overview[key] === null ? styles.unavailable : styles.number}>{data.overview[key] ?? 'Indisponível'}</Text>
          <Text style={s.body}>{label}</Text>
        </View>)}
      </View>
      {data.overview.participations===0&&<AdminNotice title="Evento sem participações" />}
      <AdminBiRanking ranking={data.ranking} />
      <AdminBiRatings ratings={data.ratings} />
      <View style={s.card}><Text style={s.title}>Tempo de participação</Text><View style={styles.grid}>
        {durationMetrics.map(([key, indicator, label]) => <View key={key} style={styles.duration} testID={`admin-bi-${key}`}>
          <Text style={s.body}>{label}</Text>
          <Text style={styles.durationValue}>{data[key].meanSeconds === null ? 'Sem população elegível' : formatAdminDuration(data[key].meanSeconds)}</Text>
          <Text style={s.body}>{indicator} · {data[key].population} participações elegíveis</Text>
        </View>)}
      </View></View>
      <AdminAudience audience={data.audience} games={false}
        headerAction={<HistoryDetailLink label="Ver mais sobre o perfil do público" onPress={openAudience} />} />
      <Text style={s.body}>Última consulta: {formatAdminDate(data.observedAt,data.event.timezone)}</Text>
    </>}
  </AdminLiveScreen>;
}
const styles=StyleSheet.create({
  heading:{color:c.muted,fontWeight:'700',letterSpacing:2,marginTop:20},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},
  metric:{flexGrow:1,flexBasis:'45%',minWidth:130},number:{color:c.text,fontSize:32,fontWeight:'700',marginVertical:6},
  unavailable:{color:c.muted,fontSize:16,fontWeight:'700',marginVertical:6},
  duration:{flexGrow:1,flexBasis:'45%',minWidth:180,marginTop:12},durationValue:{color:c.text,fontSize:23,fontWeight:'700',marginVertical:8},
});
