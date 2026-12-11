import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { formatBiRating } from './AdminBiResults';
import { AdminIcon, liveColors as c, liveStyles as s } from './AdminBrandUI';
import { formatBiDuration } from '../AdminRealEventBiScreen';

const heading = (icon, label, style) => <View style={[styles.heading,style]}><AdminIcon name={icon} size={20} />
  <Text accessibilityRole="header" style={[s.grow,styles.title]}>{label}</Text></View>;
export const biEventLabel = event => event.name + ' · ' + event.startDate.split('-').reverse().join('/');
export const distinguishBiEvent = (event, events) => biEventLabel(event) +
  (events.some(other => other.id !== event.id && biEventLabel(other) === biEventLabel(event)) ? ' · ' + event.id : '');
const number = new Intl.NumberFormat('pt-BR');
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const countText = value => number.format(value);
const percentText = value => decimal.format(value) + '%';
const compactDate = event => event.startDate.slice(5).split('-').reverse().join('/');
const fullDate = event => event.startDate.split('-').reverse().join('/');

function DetailLink({ label, text = label, onPress, expanded }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={expanded === undefined ? undefined : {expanded}} onPress={onPress} style={styles.link}>
    <Text style={styles.linkText}>{text}</Text>
    <AdminIcon name="chevron" size={17} />
  </Pressable>;
}

function CardHeading({ icon, title, detailLabel, onDetail }) {
  return <View style={styles.cardHeading}>
    {heading(icon,title,styles.cardTitle)}
    {onDetail && <DetailLink label={detailLabel} text="Ver mais" onPress={onDetail} />}
  </View>;
}

function Bar({ percent }) {
  return <View accessible={false} style={styles.track}><View style={[styles.fill,{width:`${percent}%`}]} /></View>;
}

const itemKey = item => item.kind + ':' + item.id;
function rankedItems(report) {
  const events = new Map(report.events.map(event => [event.id,event]));
  const items = report.ranking.map(item => ({ ...item, origin: events.get(item.eventId) }));
  const origins = new Map();
  const namesInEvent = new Map();
  for (const item of items) {
    if (!item.origin) continue;
    const label = item.name + ' · ' + biEventLabel(item.origin);
    const key = JSON.stringify([item.eventId,item.name]);
    if (!origins.has(label)) origins.set(label,new Set());
    origins.get(label).add(item.eventId);
    namesInEvent.set(key,(namesInEvent.get(key) ?? 0)+1);
  }
  return items.map(item => {
    if (!item.origin) return item;
    const label = item.name + ' · ' + biEventLabel(item.origin);
    return { ...item, ambiguous: origins.get(label).size>1,
      sameEventHomonym: namesInEvent.get(JSON.stringify([item.eventId,item.name]))>1 };
  });
}

function RankingRows({ items, openExperience, compact = false, singleEvent = false }) {
  if (!items.length) return <Text style={styles.copy}>Sem atendimentos concluídos.</Text>;
  return items.map((item,index) => {
    const origin = item.origin ? biEventLabel(item.origin) + (item.ambiguous ? ' · '+item.eventId : '') : '';
    const repeated = compact && items.some(other => other !== item && other.name === item.name);
    const identifier = item.sameEventHomonym ||
      (singleEvent && items.some(other => other !== item && other.name === item.name))
      ? 'Experiência ' + item.id : '';
    const content = <>
      <Text style={styles.label}>{item.name}</Text>
      {repeated && <Text style={styles.copy}>{item.origin
        ? 'Personalizada · ' + compactDate(item.origin) + (items.some(other => other !== item &&
          !identifier && other.name === item.name && other.origin && compactDate(other.origin) === compactDate(item.origin))
          ? ' · posição ' + (index+1) : '')
        : 'Modelo do catálogo'}</Text>}
      {!compact && origin ? <Text style={styles.copy}>{origin}</Text> : null}
      {!compact && item.kind === 'template' && <Text style={styles.copy}>Modelo do catálogo</Text>}
      {identifier ? <Text style={styles.copy}>{identifier}</Text> : null}
      <Text style={styles.copy}>{countText(item.completed)} · {percentText(item.percent)}</Text>
      <Bar percent={item.percent} />
    </>;
    return openExperience ? <Pressable key={itemKey(item)} style={styles.rankRow}
      accessibilityRole="button" accessibilityLabel={['Detalhar',item.name,origin,identifier].filter(Boolean).join(' · ')}
      onPress={()=>openExperience(itemKey(item))}>{content}</Pressable> :
      <View key={itemKey(item)} style={styles.rankRow}>{content}</View>;
  });
}

export function BiParticipationChart({ events, comparison = false, width, onWidth, onDetail, initialX, onScrollX }) {
  const { fontScale } = useWindowDimensions();
  if (!events.length) return null;
  const max = Math.max(1,...events.flatMap(event => [event.arenaEntries ?? 0, event.uniqueParticipants ?? 0]));
  const longestValue = Math.max(...events.flatMap(event => [countText(event.arenaEntries ?? 0).length, countText(event.uniqueParticipants ?? 0).length]));
  const step = Math.max(112, Math.ceil(9*(longestValue+2)*fontScale)+36,
    Math.floor((width || 0) / Math.min(events.length, 3)));
  const height = 96, inset = 10, baseline = inset+height;
  const position = (value,index) => value == null ? null :
    ({ x:index*step+step/2, y:inset+height*(1-value/max) });
  const points = events.map((event,index) => position(event.arenaEntries,index));
  const uniquePoints = events.map((event,index) => position(event.uniqueParticipants,index));
  const series = [
    { key:'entries', points, color:c.accent },
    { key:'unique', points:uniquePoints, color:'#9CAAF5' },
  ];
  return <View style={styles.card}>
    <CardHeading icon="chart" title={comparison ? 'Participações por evento' : 'Evolução dos eventos'}
      detailLabel="Ver evolução detalhada" onDetail={onDetail} />
    <Text style={[styles.copy,{ color:c.accent }]}>● Entradas efetivas na Arena</Text>
    <Text style={[styles.copy,{ color:'#9CAAF5' }]}>● Participações únicas</Text>
    <ScrollView horizontal onLayout={event => onWidth(event.nativeEvent.layout.width)}
      contentOffset={initialX === undefined ? undefined : {x:initialX,y:0}}
      scrollEventThrottle={onScrollX ? 16 : undefined}
      onScroll={onScrollX ? event => onScrollX(event.nativeEvent.contentOffset.x) : undefined}>
      <View>
        <View style={{ width: events.length*step, height: baseline+inset }}>
          <View style={{position:'absolute',left:0,right:0,top:baseline,borderTopWidth:1,borderColor:c.border}} />
          {series.map(item => item.points.slice(1).map((point,index) => {
            const previous=item.points[index];
            if (!point || !previous) return null;
            const dy=point.y-previous.y, dx=point.x-previous.x, length=Math.hypot(dx,dy);
            return <View key={item.key+'-line-'+events[index].id} style={[styles.line,{
              backgroundColor:item.color, left:(previous.x+point.x-length)/2, top:(previous.y+point.y)/2-1,
              width:length, transform:[{rotate:Math.atan2(dy,dx)+'rad'}],
            }]} />;
          }))}
          {series.map(item => item.points.map((point,index) => point && <View key={item.key+'-'+events[index].id}
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={{position:'absolute',left:point.x-5,top:point.y-5}}>
            <View style={[styles.dot,{marginTop:0,backgroundColor:item.color}, item.key==='unique' && {width:6,height:6,marginLeft:2,marginTop:2,borderWidth:0}]} />
          </View>))}
        </View>
        <View style={styles.plotLabels}>{events.map(event => <View key={'values-'+event.id}
          style={{width:step,alignItems:'center',paddingVertical:4}} accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          <Text style={[styles.plotValue,{color:c.accent}]}>{event.arenaEntries == null ? '—' : countText(event.arenaEntries)}</Text>
          <Text style={[styles.plotValue,{color:'#9CAAF5'}]}>{event.uniqueParticipants == null ? '—' : countText(event.uniqueParticipants)}</Text>
        </View>)}</View>
        <View style={styles.plotLabels}>{events.map((event,index) => <View key={event.id} style={[styles.plotLabel,{width:step}]}
          accessible accessibilityLabel={(comparison ? 'Evento '+(index+1)+', ' : '')+biEventLabel(event)+', '+(event.arenaEntries == null ? 'entradas efetivas indisponíveis' : countText(event.arenaEntries)+' entradas efetivas')+', '+(event.uniqueParticipants == null ? 'participações únicas indisponíveis' : countText(event.uniqueParticipants)+' participações únicas')}>
          <Text style={styles.chartLabel} numberOfLines={2}>{comparison ? `#${index+1} · `+event.name : event.name}</Text>
          <Text style={styles.chartLabel}>{events.some(other => other.id !== event.id &&
            other.name === event.name && compactDate(other) === compactDate(event)) ? fullDate(event) : compactDate(event)}</Text>
        </View>)}</View>
      </View>
    </ScrollView>
  </View>;
}

export function BiOverviewResults({ report, onDetail, chartWidth, onChartWidth, initialChartX, onChartScroll }) {
  return <>
    <View style={styles.card}>
      {heading('chart','Resumo geral')}
      <View style={styles.grid}>
        {[[countText(report.events.length),'Eventos','calendar'],[countText(report.arenaEntries),'Participações','users'],
          [countText(report.completed),'Atendimentos concluídos','layers'],
          [formatBiRating(report.ratings.mean),'Avaliação média','star']].map(([value,label,icon]) =>
          <View key={label} style={styles.metric}>
            <View style={styles.heading}><AdminIcon name={icon} size={18} /><Text style={[s.grow,styles.number]}>{value}</Text></View>
            <Text style={styles.copy}>{label}</Text>
          </View>)}
      </View>
      <Text style={styles.copy}>Participações inclui reentradas na Arena.</Text>
    </View>
    <BiParticipationChart events={report.events} width={chartWidth} onWidth={onChartWidth}
      onDetail={()=>onDetail('evolution')} initialX={initialChartX} onScrollX={onChartScroll} />
    <View style={styles.card}>
      <CardHeading icon="layers" title="Experiências mais utilizadas" detailLabel="Ver ranking detalhado"
        onDetail={report.ranking.length > 0 ? ()=>onDetail('ranking') : undefined} />
      <RankingRows items={rankedItems(report).slice(0,3)} compact />
    </View>
    <View style={styles.card}>
      <CardHeading icon="star" title="Avaliações" detailLabel="Ver distribuição de avaliações"
        onDetail={report.ratings.count > 0 ? ()=>onDetail('ratings') : undefined} />
      <View style={styles.ratingSummary}>
        <Text style={styles.number}>{formatBiRating(report.ratings.mean)}</Text>
        <Text style={styles.copy}>{countText(report.ratings.count)} avaliações</Text>
      </View>
      {report.ratings.mean !== null && <Bar percent={report.ratings.mean*20} />}
    </View>
    <View style={styles.card}>
      <CardHeading icon="users" title="Perfil do público" detailLabel="Ver perfil detalhado" onDetail={()=>onDetail('audience')} />
      <Text style={styles.copy}>{countText(report.uniquePeople)} pessoas com entrada efetiva</Text>
      <View style={styles.grid}>
        {[['age','Faixa etária'],['gender','Gênero']].map(([key,label]) => {
          const dimension = report.audience[key];
          const max = dimension.available ? Math.max(...dimension.items.map(row=>row.count)) : null;
          const top = dimension.available ? dimension.items.filter(row=>row.count===max) : [];
          return <View key={key} style={styles.preview}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.copy}>{top.length > 1 ? 'Empate · '+percentText(top[0].percent) :
              top.length === 1 ? top[0].label+' · '+percentText(top[0].percent) : 'Indisponível'}</Text>
          </View>;
        })}
      </View>
    </View>
    <View style={styles.card}>
      <CardHeading icon="history" title="Tempo de permanência" detailLabel="Ver indicadores de duração"
        onDetail={()=>onDetail('duration')} />
      <StayMetrics data={report} />
    </View>
  </>;
}

const audienceGroups = [
  ['Dados demográficos',[['age','Faixa etária'],['gender','Gênero'],['education','Escolaridade']]],
  ['Jogos selecionados',[['games','Jogos curados']]],
  ['Mercado de games',[['marketKnowledge','Conhecimento'],['marketInterest','Interesse']]],
];
const audienceReasons = {
  NO_HISTORY:'Sem histórico válido para esta dimensão.',
  INCOMPATIBLE_VERSION:'Versões do questionário incompatíveis.',
  INSUFFICIENT_SAMPLE:'Amostra insuficiente para divulgação.',
};
function AudienceDetails({ report, expanded, onGroup }) {
  return <>
    <Text style={styles.copy}>{countText(report.uniquePeople)} pessoas com entrada efetiva. Cada dimensão usa sua própria base de respostas.</Text>
    {audienceGroups.map(([group,dimensions]) => <View key={group} style={styles.card}>
      <DetailLink label={group} expanded={Boolean(expanded[group])}
        onPress={()=>onGroup(group)} />
      {expanded[group] && dimensions.map(([key,title]) => {
        const dimension = report.audienceDetails?.[key] ?? report.audience[key];
        return <View key={key} style={styles.rankRow}>
          <Text style={styles.title}>{title}</Text>
          {dimension?.available ? <>
            <Text style={styles.copy}>{dimension.denominator === undefined ? 'Base não informada.' :
              `Base: ${countText(dimension.denominator)} pessoas com respostas válidas.`}</Text>
            {key === 'games' && <Text style={styles.copy}>Seleção múltipla. A soma pode ultrapassar 100%.</Text>}
            {dimension.items.map(row => <View key={row.category} style={styles.rankRow}>
              <Text style={styles.label}>{row.label}</Text>
              <Text style={styles.copy}>{countText(row.count)} · {percentText(row.percent)}</Text>
              <Bar percent={row.percent} />
            </View>)}
          </> : <Text style={styles.copy}>{dimension ? audienceReasons[dimension.reason] :
            'Esta dimensão não foi incluída no relatório recebido.'}</Text>}
        </View>;
      })}
    </View>)}
  </>;
}

function ExperienceDetails({ report, item }) {
  if (!item) return <Text style={styles.copy}>Esta experiência não está no ranking dos filtros atuais.</Text>;
  const breakdown = new Map(item.byEvent?.map(row => [row.eventId,row.completed]));
  return <View style={styles.card}>
    <RankingRows items={[item]} />
    {item.byEvent && <>
      <Text style={styles.label}>Presença em {item.byEvent.length} {item.byEvent.length === 1 ? 'evento' : 'eventos'}</Text>
      <Text style={styles.title}>Atendimentos concluídos por evento</Text>
      {report.events.filter(event => breakdown.has(event.id)).map(event => <View key={event.id} style={styles.rankRow}>
        <Text style={styles.label}>{report.events.some(other => other.id !== event.id && other.name === event.name)
          ? distinguishBiEvent(event,report.events) : event.name}</Text>
        <Text style={styles.copy}>{countText(breakdown.get(event.id))} concluídos</Text>
        {item.completed > 0 && <Bar percent={100*breakdown.get(event.id)/item.completed} />}
      </View>)}
    </>}
  </View>;
}

function FullRanking({ report, openExperience, offset, onOffset }) {
  const size = 30;
  const start = Math.min(offset, Math.max(0, Math.ceil(report.ranking.length / size) - 1) * size);
  return <View style={styles.card}>
    <Text style={styles.copy}>Percentual sobre todos os atendimentos concluídos nos eventos selecionados.</Text>
    <RankingRows items={rankedItems(report).slice(start,start+size)} openExperience={openExperience} />
    {start > 0 && <DetailLink label="Página anterior do ranking" onPress={()=>onOffset(start-size)} />}
    {start+size < report.ranking.length && <DetailLink label="Próxima página do ranking" onPress={()=>onOffset(start+size)} />}
  </View>;
}

const stayMetrics = [
  { key:'durationA', icon:'layers', title:'Até o último atendimento' },
  { key:'durationB', icon:'logout', title:'Até a saída voluntária' },
];

function StayValue({ metric, byEvent = false }) {
  return <>
    <Text style={styles.number}>{metric?.meanSeconds == null ? 'Indisponível' : formatBiDuration(metric.meanSeconds)}</Text>
    <Text style={styles.copy}>{metric
      ? `${byEvent ? '' : 'Média de '}${countText(metric.population)} ${metric.population === 1 ? 'participação' : 'participações'}`
      : 'Base não informada.'}</Text>
  </>;
}

function StayMetrics({ data, byEvent }) {
  return <View style={styles.grid}>
    {stayMetrics.map(({key,title}) => <View key={key} style={styles.metric}>
      <Text style={styles.label}>{title}</Text>
      <StayValue metric={data[key]} byEvent={byEvent} />
    </View>)}
  </View>;
}

function StayCard({ icon, title, metric }) {
  return <View style={styles.card}>
    {heading(icon,title)}
    <StayValue metric={metric} />
  </View>;
}

export function BiDetailResults({ report, page, openExperience, expanded, onGroup, offset, onOffset }) {
  switch (page.kind) {
    case 'evolution': return <View style={styles.card}>
      <Text style={styles.copy}>As contagens incluem participações sem entrada na Arena.</Text>
      {report.events.map(event => <View key={event.id} style={styles.rankRow}>
        <Text style={styles.label}>{event.name}</Text>
        <Text style={styles.copy}>{fullDate(event)}</Text>
        <View style={styles.evolutionMetrics}>
          {[[event.arenaEntries, 'Entradas efetivas na Arena'], [event.uniqueParticipants, 'Participações únicas']].map(([value, label]) =>
            <View key={label} style={styles.evolutionMetric}>
              <Text style={styles.title}>{value === undefined ? '—' : countText(value)}</Text>
              <Text style={styles.copy}>{label}</Text>
            </View>)}
        </View>
      </View>)}
    </View>;
    case 'ranking': return <FullRanking report={report} openExperience={openExperience} offset={offset} onOffset={onOffset} />;
    case 'experience': return <ExperienceDetails report={report} item={rankedItems(report).find(item=>itemKey(item)===page.id)} />;
    case 'audience': return <AudienceDetails report={report} expanded={expanded} onGroup={onGroup} />;
    case 'ratings': return <View style={styles.card}>
      <Text style={styles.number}>{formatBiRating(report.ratings.mean)}</Text>
      <Text style={styles.copy}>{countText(report.ratings.count)} avaliações</Text>
      {report.ratings.distribution.slice().reverse().map(row => <View key={row.stars} style={styles.rankRow}>
        <Text style={styles.label}>{row.stars === 1 ? '1 estrela' : row.stars+' estrelas'}</Text>
        <Text style={styles.copy}>{countText(row.count)} · {percentText(row.percent)}</Text>
        <Bar percent={row.percent} />
      </View>)}
    </View>;
    case 'duration': return <>
      {stayMetrics.map(({key,icon,title}) => <StayCard key={key} icon={icon} title={title} metric={report[key]} />)}
      <Text style={[styles.copy,styles.stayNote]}>Cada indicador considera apenas participações com registros válidos para seu cálculo.</Text>
      <View style={styles.card}>
        {heading('calendar','Permanência por evento')}
        {report.events.map(event => <View key={event.id} style={styles.rankRow}>
          <Text style={styles.label}>{distinguishBiEvent(event,report.events)}</Text>
          <StayMetrics data={event} byEvent />
        </View>)}
      </View>
    </>;
    default: return null;
  }
}

export function BiComparisonResults({ report, chartWidth, onChartWidth }) {
  const metrics = [
    ['Participações',event=>countText(event.arenaEntries)], ['Atendimentos concluídos',event=>countText(event.completed)],
    ['Avaliações',event=>countText(event.ratings.count)], ['Avaliação média',event=>formatBiRating(event.ratings.mean)],
  ];
  const { fontScale } = useWindowDimensions();
  const cell = [styles.cell,{width:Math.ceil(132*Math.max(1,fontScale))}];
  return <>
    <View style={styles.card}>
      {heading('chart','Comparativo geral')}
      <ScrollView horizontal><View>
        <View style={styles.tableRow}><Text style={cell}>Indicador</Text>
          {report.events.map((event,index) => <View key={event.id} style={[cell,styles.columnHeader]}>
            <Text style={styles.label} numberOfLines={2} accessibilityLabel={distinguishBiEvent(event,report.events)}>
              {'#'+(index+1)+' · '+event.name}</Text>
            <Text style={styles.copy}>{fullDate(event)}</Text>
          </View>)}
        </View>
        {metrics.map(([label,get]) => <View key={label} style={styles.tableRow}>
          <Text style={cell}>{label}</Text>
          {report.events.map((event,index) => <Text key={event.id} style={cell}
            accessibilityLabel={'Evento '+(index+1)+', '+distinguishBiEvent(event,report.events)+', '+label+': '+get(event)}>{get(event)}</Text>)}
        </View>)}
      </View></ScrollView>
    </View>
    <BiParticipationChart events={report.events} comparison width={chartWidth} onWidth={onChartWidth} />
    <View style={styles.card}>
      {heading('layers','Experiências mais utilizadas por evento')}
      <Text style={styles.copy}>As três primeiras por atendimentos concluídos.</Text>
      {report.events.map((event,index) => <View key={event.id} style={styles.rankRow}>
        <Text style={styles.title}>{'#'+(index+1)+' · '+distinguishBiEvent(event,report.events)}</Text>
        <RankingRows items={event.ranking} singleEvent />
      </View>)}
    </View>
  </>;
}

const styles = StyleSheet.create({
  evolutionMetrics: { flexDirection: 'row', gap: 8, marginTop: 8 },
  evolutionMetric: { flex: 1, minWidth: 0, padding: 8, borderWidth: 1, borderColor: c.border, borderRadius: 10 },
  card:{backgroundColor:c.surface,borderWidth:1,borderColor:c.border,borderRadius:14,padding:12,marginTop:10,gap:5},
  heading:{flexDirection:'row',alignItems:'center',gap:7},
  cardHeading:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',columnGap:8},
  cardTitle:{flexGrow:1,flexBasis:148,minHeight:36},
  title:{color:c.text,fontSize:17,lineHeight:22,fontWeight:'700'},
  label:{color:c.text,fontSize:15,lineHeight:20,fontWeight:'600'},
  copy:{color:c.muted,fontSize:14,lineHeight:19},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:7,marginVertical:3},
  metric:{flexGrow:1,flexBasis:'42%',minWidth:108,padding:8,borderRadius:10,backgroundColor:c.surfaceRaised},
  preview:{flexGrow:1,flexBasis:'42%',minWidth:108,padding:6},
  number:{color:c.text,fontSize:20,fontWeight:'700'},
  ratingSummary:{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline',gap:8},
  rankRow:{minHeight:44,paddingVertical:6,gap:3},
  stayNote:{marginTop:10},
  link:{minHeight:48,flexDirection:'row',alignItems:'center',gap:6},
  linkText:{color:c.accent,fontSize:15,fontWeight:'700',flexShrink:1},
  track:{height:5,borderRadius:4,backgroundColor:c.iconFill,overflow:'hidden'},
  fill:{height:'100%',backgroundColor:c.accent},
  point:{position:'absolute',alignItems:'center'},
  valueBox:{justifyContent:'flex-start'},
  plotValue:{color:c.text,fontWeight:'700',fontSize:14,lineHeight:19,backgroundColor:c.surface,borderRadius:6,paddingHorizontal:6},
  plotLabel:{paddingHorizontal:4,paddingTop:4},
  chartLabel:{textAlign:'center',fontSize:13,lineHeight:17,color:c.muted},
  plotLabels:{flexDirection:'row'},
  line:{position:'absolute',height:2,backgroundColor:c.accent},
  dot:{width:10,height:10,marginTop:-5,borderRadius:5,borderWidth:2,borderColor:c.text,backgroundColor:c.accent},
  column:{width:66,backgroundColor:c.accent,borderTopLeftRadius:8,borderTopRightRadius:8},
  tableRow:{flexDirection:'row',borderBottomWidth:1,borderColor:c.border},
  cell:{padding:10,color:c.text},columnHeader:{backgroundColor:c.surface},
});
