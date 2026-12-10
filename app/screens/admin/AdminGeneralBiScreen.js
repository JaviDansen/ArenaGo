import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { adminReadOwner } from './useAdminEvents';
import { adminReadError } from '../../services/adminEventsService';
import { getGeneralBi, getGeneralBiFile, listGeneralBiEvents, validBiDate } from '../../services/adminGeneralBiService';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminButton from './components/AdminButton';
import AdminNotice from './components/AdminNotice';
import { liveColors as c, liveStyles as s } from './components/AdminBrandUI';
import { BiComparisonResults, BiDetailResults, BiOverviewResults, distinguishBiEvent } from './components/AdminGeneralBiResults';
import { useBiVisibility, useGeneralBiRead } from './useGeneralBiRead';

const periods = [
  ['30','Últimos 30 dias'], ['90','Últimos 90 dias'], ['12m','Últimos 12 meses'],
  ['all','Todo o período'], ['custom','Intervalo personalizado'],
];
const forbidden = error => [401,403].includes(error?.status);
const explain = error => ['BI_INELIGIBLE_EVENTS','BI_SCOPE_TOO_LARGE'].includes(error?.code)
  ? error.message : adminReadError(error);
const detailTitles = {
  ranking:'Ranking de experiências', experience:'Detalhe da experiência', audience:'Perfil do público',
  evolution:'Evolução dos eventos', ratings:'Avaliações', duration:'Tempo de permanência',
};

export default function AdminGeneralBiScreen({ navigation }) {
  const auth = useAuth();
  const owner = adminReadOwner(auth);
  if (!owner) return <AdminLiveScreen mode="tab" title="Visão Geral — BI" navigation={navigation}>
    <AdminNotice tone="error" title="Acesso administrativo indisponível" message="Entre com uma sessão Admin válida." />
  </AdminLiveScreen>;
  return <GeneralBi key={owner} auth={auth} owner={owner} navigation={navigation} />;
}

function GeneralBi({ auth, owner, navigation }) {
  const { visibility, visible } = useBiVisibility(navigation);
  const [mode, setMode] = useState('overview');
  const [period, setPeriod] = useState({period:'90'});
  const [dates, setDates] = useState({from:'',to:''});
  const [periodMenu, setPeriodMenu] = useState(false);
  const [custom, setCustom] = useState(false);
  const [filterNotice, setFilterNotice] = useState('');
  const [overview, setOverview] = useState(null);
  const [comparison, setComparison] = useState([]);
  const [picker, setPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(null);
  const [chartWidth, setChartWidth] = useState(0);
  const [rankingOffset, setRankingOffset] = useState(0);
  const [audienceGroups, setAudienceGroups] = useState({ 'Dados demográficos':true });
  const [exportMenu, setExportMenu] = useState(false);
  const [exportState, setExportState] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const denied = useRef(false);
  const exporting = useRef(null);
  const live = useRef(null);
  const scrollPositions = useRef({});
  const evolutionScrollX = useRef(0);
  const scrollSection = page?.kind ?? mode;
  const initialScrollY = useMemo(() => scrollPositions.current[scrollSection] ?? 0, [scrollSection,rankingOffset]);
  const saveScroll = y => { scrollPositions.current[scrollSection] = Math.max(0, y); };
  const selection = mode === 'overview' ? overview : comparison;
  const client = auth.httpClient;
  const request = useMemo(() => {
    if (mode === 'comparison' && selection.length < 2 || selection?.length === 0) return null;
    return { ...period, mode, ...(selection ? {eventIds:selection.map(event => event.id)} : {}) };
  }, [period,mode,selection]);
  const initialChartX = useMemo(() => !page && mode === 'overview' ? evolutionScrollX.current : 0, [page,mode,request]);
  const reportScope = useMemo(() => visibility && request && !blocked ? {visibility} : null,
    [visibility,request,blocked,owner,client,revision]);
  const listScope = useMemo(() => visibility && picker && !blocked ? {visibility} : null,
    [visibility,period,picker,blocked,search,offset,owner,client,revision]);
  live.current = { auth, reportScope, listScope };
  const isCurrent = useCallback(scope => Boolean(!denied.current && scope && visible.current === scope.visibility &&
    adminReadOwner(live.current?.auth) === owner &&
    (live.current.reportScope === scope || live.current.listScope === scope)), [owner,visible]);
  const loadReport = useCallback(signal => getGeneralBi(client,request,signal), [client,request]);
  const loadList = useCallback(signal => listGeneralBiEvents(client,period,search,offset,signal), [client,period,search,offset]);
  const onError = useCallback(error => {
    if (!forbidden(error)) return;
    denied.current = true;
    exporting.current?.abort();
    setBlocked(true);
  }, []);
  const report = useGeneralBiRead(reportScope, loadReport, isCurrent, onError);
  const list = useGeneralBiRead(listScope, loadList, isCurrent, onError);
  const exportStatus = exportState?.scope === reportScope ? exportState : null;
  useEffect(() => () => { exporting.current?.abort(); }, [reportScope]);
  const backFromDetails = useCallback(() => {
    setPage(current => current?.kind === 'experience' ? {kind:'ranking'} : null);
  }, []);
  useEffect(() => {
    if (!page || !visibility) return undefined;
    const subscription = BackHandler?.addEventListener('hardwareBackPress', () => {
      backFromDetails();
      return true;
    });
    return () => subscription?.remove();
  }, [page,visibility,backFromDetails]);

  function applyPeriod(next) {
    if (JSON.stringify(next) !== JSON.stringify(period)) {
      if (overview?.length || comparison.length) setFilterNotice('O período mudou. Selecione novamente os eventos que deseja analisar.');
      setPeriod(next);
      setOverview(null);
      setComparison([]);
      setOffset(0);
      setExportMenu(false);
    }
    setPeriodMenu(false);
    setCustom(false);
  }
  function choosePeriod(value) {
    if (value === 'custom') {
      setDates({from:period.from ?? '',to:period.to ?? ''});
      setCustom(true);
    } else applyPeriod({period:value});
  }
  function chooseMode(next) {
    setMode(next);
    setPicker(false);
    setOffset(0);
    setSearch('');
    setExportMenu(false);
    setFilterNotice('');
  }
  function toggleSelection(event) {
    const values = selection ?? [];
    const next = values.some(item => item.id === event.id)
      ? values.filter(item => item.id !== event.id) : [...values,event];
    if (next.length > (mode === 'comparison' ? 3 : 250)) return;
    if (mode === 'comparison') setComparison(next);
    else setOverview(next);
    setExportMenu(false);
  }
  function openDetail(kind) {
    if (kind === 'ranking') setRankingOffset(0);
    delete scrollPositions.current[kind];
    if (kind === 'audience') setAudienceGroups({ 'Dados demográficos':true });
    setPage({kind});
  }
  const refresh = () => {
    denied.current = false;
    setBlocked(false);
    setExportState(null);
    setRevision(value => value+1);
  };
  async function download(format) {
    if (exporting.current || !report.data?.events.length || blocked || !isCurrent(reportScope)) return;
    const controller = new AbortController();
    exporting.current = controller;
    const current = () => !controller.signal.aborted && isCurrent(reportScope);
    setExportState({ scope: reportScope, busy: true });
    try {
      const file = await getGeneralBiFile(client,request,format,controller.signal);
      if (!current()) return;
      const { shareAdminGeneralBi } = await import('../../services/shareAdminGeneralBi');
      if (current()) await shareAdminGeneralBi(file,current);
      if (current()) setExportState({ scope:reportScope });
    } catch (error) {
      if (current()) {
        onError(error);
        setExportState({ scope:reportScope, error });
      }
    } finally {
      if (exporting.current === controller) exporting.current = null;
    }
  }

  const readyDetails = report.data?.events.length > 0 && !blocked;
  if (page) return <AdminLiveScreen key={page.kind === 'ranking' ? 'ranking-' + rankingOffset : page.kind}
    initialScrollY={initialScrollY} onScrollY={saveScroll} historyHeader hideAdminBadge title={detailTitles[page.kind]}
    navigation={navigation} onBack={backFromDetails}
    backLabel={page.kind === 'experience' ? 'Voltar ao ranking' : 'Voltar ao BI'}
    refreshControl={<RefreshControl refreshing={Boolean(report.pending)} onRefresh={refresh} tintColor={c.accent} />}>
    {blocked ? <>
      <AdminNotice tone="error" title="Acesso ao BI indisponível" message="Entre novamente com uma sessão Admin autorizada." />
      <AdminButton label="Verificar acesso" onPress={refresh} />
    </> : readyDetails ? <BiDetailResults report={report.data} page={page} offset={rankingOffset}
      onOffset={next => {
        delete scrollPositions.current.ranking;
        setRankingOffset(next);
      }} expanded={audienceGroups}
      onGroup={group=>setAudienceGroups(current=>({...current,[group]:!current[group]}))}
      openExperience={id => {
        delete scrollPositions.current.experience;
        setPage({kind:'experience',id});
      }} /> : report.error ? <>
      <AdminNotice tone="error" title="Indicadores indisponíveis" message={explain(report.error)} />
      <AdminButton label="Tentar novamente" onPress={refresh} />
    </> : report.pending ? <AdminNotice title="Atualizando indicadores…" /> :
      report.data && <AdminNotice title="Nenhum evento encontrado para os filtros aplicados." />}
  </AdminLiveScreen>;
  const validRange = validBiDate(dates.from) && validBiDate(dates.to) && dates.from <= dates.to;
  const periodLabel = period.period === 'custom' ? period.from + ' a ' + period.to : periods.find(p=>p[0]===period.period)[1];
  return <AdminLiveScreen key={mode} initialScrollY={initialScrollY} onScrollY={saveScroll} mode="tab" historyHeader title="Visão Geral — BI"
    subtitle="Resultados consolidados de eventos encerrados." navigation={navigation}
    refreshControl={<RefreshControl refreshing={Boolean(report.pending)} onRefresh={refresh} tintColor={c.accent} />}>
    <View style={styles.controls}>
      <View style={styles.control}><AdminButton label={periodLabel} accessibilityLabel={'Período, '+periodLabel}
        variant="secondary" onPress={()=>setPeriodMenu(value=>!value)} /></View>
      <View style={styles.control}><AdminButton label={selection === null ? 'Todos os eventos' : 'Selecionar eventos'}
        variant="secondary" onPress={()=>{setPicker(value=>!value);setOffset(0);}} /></View>
    </View>
    {periodMenu && <View style={s.card}>
      {periods.map(([id,label])=><AdminButton key={id} label={label} compact variant="ghost"
        selected={custom ? id==='custom' : period.period===id} onPress={()=>choosePeriod(id)} />)}
      {custom && <>
        <Text style={s.body}>Datas no formato AAAA-MM-DD, no fuso de cada evento.</Text>
        <TextInput style={styles.input} accessibilityLabel="Data inicial" placeholder="AAAA-MM-DD"
          placeholderTextColor={c.muted} value={dates.from} onChangeText={from=>setDates(value=>({...value,from}))} />
        <TextInput style={styles.input} accessibilityLabel="Data final" placeholder="AAAA-MM-DD"
          placeholderTextColor={c.muted} value={dates.to} onChangeText={to=>setDates(value=>({...value,to}))} />
        <AdminButton label="Aplicar intervalo" disabled={!validRange} onPress={()=>applyPeriod({period:'custom',...dates})} />
      </>}
    </View>}
    <View style={styles.controls}>
      {[['overview','Visão geral'],['comparison','Comparar eventos']].map(([key,label])=>
        <View key={key} style={styles.control}><AdminButton label={label} selected={mode===key}
          variant="secondary" onPress={()=>chooseMode(key)} /></View>)}
    </View>
    {filterNotice && <AdminNotice title={filterNotice} />}
    {!blocked && (mode==='comparison' || selection!==null || picker) && <View style={s.card}>
      <Text style={s.title}>{mode==='comparison' ? 'Selecionar eventos para comparação' : 'Eventos abrangidos'}</Text>
      <Text style={s.body}>{mode==='comparison' ? comparison.length+' de 3 eventos selecionados · escolha de 2 a 3' : 'Apenas eventos encerrados no período.'}</Text>
      {selection?.map(event=><AdminButton key={event.id} compact variant="ghost" label={distinguishBiEvent(event,selection)+'  ×'}
        accessibilityLabel={'Remover '+distinguishBiEvent(event,selection)} onPress={()=>toggleSelection(event)} />)}
      {mode==='overview' && selection!==null && <AdminButton label="Usar todos os eventos" variant="ghost" onPress={()=>setOverview(null)} />}
      {mode==='comparison' && !picker && <AdminButton label="Escolher eventos" variant="ghost" onPress={()=>setPicker(true)} />}
      {picker && <>
        <TextInput style={styles.input} accessibilityLabel="Pesquisar eventos" placeholder="Pesquisar por nome"
          placeholderTextColor={c.muted} value={search} maxLength={160}
          onChangeText={value=>{setSearch(value);setOffset(0);}} />
        {list.pending && <Text style={s.body}>Buscando eventos…</Text>}
        {list.error && <><AdminNotice tone="error" title="Busca indisponível" message={explain(list.error)} />
          <AdminButton label="Tentar buscar novamente" onPress={refresh} /></>}
        {list.data?.items.length===0 && <Text style={s.body}>Nenhum evento encerrado encontrado.</Text>}
        {list.data?.items.map(event => {
          const selected = selection?.some(item=>item.id===event.id) ?? false;
          return <AdminButton key={event.id} compact multiple variant="ghost" label={distinguishBiEvent(event,list.data.items)} selected={selected}
            disabled={!selected && (selection?.length ?? 0)>=(mode==='comparison'?3:250)} onPress={()=>toggleSelection(event)} />;
        })}
        <View style={styles.controls}>
          {offset>0 && <AdminButton compact label="Página anterior" onPress={()=>setOffset(offset-30)} />}
          {list.data?.nextOffset!=null && <AdminButton compact label="Próxima página" onPress={()=>setOffset(list.data.nextOffset)} />}
        </View>
        <AdminButton compact label="Fechar seleção" variant="ghost" onPress={()=>setPicker(false)} />
      </>}
    </View>}
    {blocked ? <><AdminNotice tone="error" title="Acesso ao BI indisponível" message="Entre novamente com uma sessão Admin autorizada." />
      <AdminButton label="Verificar acesso" onPress={refresh} /></> : <>
      {!request && <AdminNotice title={mode==='comparison' ? 'Selecione pelo menos dois eventos para comparar.' : 'Selecione eventos ou use todos os eventos do período.'} />}
      {report.pending && <AdminNotice title={revision ? 'Atualizando indicadores…' : 'Carregando indicadores…'} />}
      {report.error && <><AdminNotice tone="error" title="Indicadores indisponíveis" message={explain(report.error)} />
        <AdminButton label="Tentar novamente" onPress={refresh} /></>}
      {report.data?.events.length===0 && <AdminNotice title={period.period==='all' && !selection
        ? 'Ainda não há eventos encerrados.' : 'Nenhum evento encontrado para os filtros aplicados.'} />}
      {readyDetails && <>
        {mode==='overview' ? <BiOverviewResults report={report.data} onDetail={openDetail}
          chartWidth={chartWidth} onChartWidth={setChartWidth} initialChartX={initialChartX}
          onChartScroll={x => { evolutionScrollX.current = Math.max(0, x); }} /> :
          <BiComparisonResults report={report.data} chartWidth={chartWidth} onChartWidth={setChartWidth} />}
        <AdminButton label={mode==='overview' ? 'Baixar relatório' : 'Baixar comparação'} variant="secondary"
          disabled={Boolean(exportStatus?.busy)} onPress={()=>setExportMenu(value=>!value)} />
        {exportMenu && <View style={styles.controls}>
          <AdminButton label="PDF" disabled={Boolean(exportStatus?.busy)} onPress={()=>void download('pdf')} />
          <AdminButton label="CSV" disabled={Boolean(exportStatus?.busy)} onPress={()=>void download('csv')} />
        </View>}
        {exportStatus?.busy && <AdminNotice title="Preparando arquivo…" />}
        {exportStatus?.error && <AdminNotice tone="error" title="Falha ao exportar" message={
          exportStatus.error.code==='BI_INELIGIBLE_EVENTS' || exportStatus.error.code==='BI_SCOPE_TOO_LARGE'
            ? explain(exportStatus.error) : 'Não foi possível gerar ou compartilhar o arquivo. Tente novamente.'} />}
      </>}
    </>}
  </AdminLiveScreen>;
}

const styles = StyleSheet.create({
  controls:{flexDirection:'row',flexWrap:'wrap',gap:8},
  control:{minWidth:110,flexGrow:1,flexBasis:'45%'},
  input:{color:c.text,borderWidth:1,borderColor:c.border,borderRadius:10,minHeight:46,
    paddingHorizontal:12,marginVertical:6},
});
