import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { useAuth } from '../../context/AuthContext';
import { adminEventWriteError, changeAdminSchedule, formatAdminDate, renameAdminEvent, updateAdminEventMetadata, getAdminEvent, adminMetadataMemory } from '../../services/adminEventsService';
import { adminReadOwner } from './useAdminEvents';
import { getAdminBi } from '../../services/adminBiService';
import useAdminEventPanel from './useAdminEventPanel';
import { eventScheduleDraft, prepareSchedule, previewOperationalDeadline, scheduleChanged } from './adminScheduleForm';
import CatalogIcon from '../../components/ui/CatalogIcon';
import { catalogIcons } from '../../components/ui/catalogIcons';
import { configurationName, eventIdentity } from './adminCreationForm';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminSelectedEvent from './components/AdminSelectedEvent';
import AdminButton from './components/AdminButton';
import AdminNotice from './components/AdminNotice';
import AdminEventAccess from './components/AdminEventAccess';
import { ScheduleDateTime, SettingsField, SettingsSection } from './components/AdminScheduleFields';
import { liveColors as c, liveStyles as s } from './components/AdminBrandUI';

export default function AdminEventSettingsScreen({ navigation, eventId }) {
  const auth = useAuth();
  const owner = adminReadOwner(auth);
  const client = auth.httpClient;
  const memory = useMemo(() => adminMetadataMemory(client, owner, eventId), [client, owner, eventId]);
  const scope = useMemo(() => ({}), [owner, client, eventId]);
  const live = useRef(null);
  live.current = { auth, scope };
  const generation = useRef(0);
  const viewGeneration = generation.current;
  const inFlight = useRef(null);
  const mounted = useRef(false);
  const [model, setModel] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [leave, setLeave] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const panel = useAdminEventPanel(navigation, eventId);
  const current = model?.scope === scope ? model : memory.intent && panel.event ? { scope, intent: memory.intent, draft: { group: 'metadata', name: panel.event.name, iconKey: panel.event.iconKey ?? null, location: panel.event.location ?? '', ...memory.intent.payload } } : null;
  const event = current?.blocked ? null : panel.event;
  const original = useMemo(() => event && eventScheduleDraft(event), [event]);
  const draft = current?.draft;
  const busy = Boolean(current?.busy);
  const dirty = Boolean(draft && event && (draft.group === 'metadata' ? (draft.name.trim() !== event.name || draft.iconKey !== (event.iconKey ?? null) || (draft.location ?? '').trim() !== (event.location ?? '')) : draft.group === 'name' ? draft.name.trim() !== event.name :
    original && scheduleChanged(draft, original)));

  useEffect(() => {
    let active = true;
    let revision = 0;
    const verify = () => {
      const ticket = ++revision;
      setEligibility(null);
      if (!owner || !navigation.isFocused()) return;
      getAdminBi(client, eventId).then(result => {
        if (active && revision === ticket && live.current.scope === scope && navigation.isFocused()) setEligibility({ scope, count: result.overview.participations });
      }).catch(() => { if (active && revision === ticket && live.current.scope === scope && navigation.isFocused()) setEligibility({ scope, error: true }); });
    };
    const unfocus = navigation.addListener('blur', () => { revision++; setEligibility(null); });
    const focus = navigation.addListener('focus', verify);
    verify();
    return () => { active = false; unfocus(); focus(); };
  }, [client, eventId, navigation, owner, scope]);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = navigation.addListener('blur', () => {
      generation.current++;
      inFlight.current = null;
      setModel(null);
      setLeave(null);
      setExpanded(false);
    });
    return () => { mounted.current = false; generation.current++; inFlight.current = null; unsubscribe(); };
  }, [navigation, scope]);

  const isCurrent = () => mounted.current && Boolean(owner) && live.current.scope === scope &&
    viewGeneration === generation.current && adminReadOwner(live.current.auth) === owner && navigation.isFocused();
  usePreventRemove(Boolean(owner && (dirty || busy || current?.intent)), ({ data }) => {
    if (isCurrent() && !inFlight.current) setLeave({ scope, action: data.action });
  });

  function update(patch) {
    if (isCurrent()) setModel(previous => ({ ...(previous?.scope === scope ? previous : {}), ...patch, scope }));
  }
  function edit(group) {
    if (inFlight.current) return;
    update({ draft: group === 'name' ? { group, name: event.name } : group === 'metadata' ? { group, name: event.name, iconKey: event.iconKey ?? null, location: event.location ?? '' } : { group, ...original }, notice: null });
  }
  function change(value) {
    if (!inFlight.current && !current?.intent) update({ draft: { ...draft, ...value }, notice: null });
  }
  async function save() {
    if (!isCurrent() || inFlight.current || (!dirty && !current?.intent) || !event) return;
    let payload;
    try { payload = draft.group === 'metadata' ? Object.fromEntries(Object.entries(eventIdentity({ accessCode: event.accessCode, ...draft })).filter(([key, value]) => ['name', 'iconKey', 'location'].includes(key) && value !== (key === 'name' ? event.name : event[key] ?? null))) : draft.group === 'name' ? configurationName(draft.name) : prepareSchedule(event, original, draft, Date.now()); }
    catch (error) { update({ notice: { tone: 'error', message: error.message } }); return; }

    const ticket = { generation: generation.current };
    inFlight.current = ticket;
    update({ busy: true, notice: null });
    let notice, blocked, locks, keepDraft = false;
    try {
      const key = current?.intent?.key ?? randomUUID();
      if (draft.group === 'metadata') {
        payload = current?.intent?.payload ?? payload;
        memory.intent = { key, payload };
        update({ intent: memory.intent });
      }
      if (draft.group === 'metadata') {
        if (current?.intent) {
          const persisted = await getAdminEvent(client, eventId);
          if (!isCurrent()) return;
          if (!Object.entries(payload).every(([field, value]) => (persisted[field] ?? null) === value)) {
            await updateAdminEventMetadata(client, eventId, payload, key);
          }
        } else await updateAdminEventMetadata(client, eventId, payload, key);
      }
      else if (draft.group === 'name') await renameAdminEvent(client, eventId, payload, key);
      else await changeAdminSchedule(client, eventId, payload, key);
      if (draft.group === 'metadata') memory.intent = null;
      notice = { tone: 'success', message: draft.group === 'name' ? 'Nome salvo.' : draft.group === 'metadata' ? 'Informações salvas.' : 'Programação salva.' };
    } catch (error) {
      notice = { tone: 'error', message: adminEventWriteError(error) };
      blocked = [401, 403, 404].includes(error?.status);
      keepDraft = draft.group === 'metadata' && !blocked;
      if (keepDraft && error?.status && error.status < 500 && !error.outcomeUnknown && error.code !== 'IDEMPOTENCY_IN_PROGRESS' && error.status !== 408) { memory.intent = null; update({ intent: null }); }
      if (error?.code === 'EVENT_CONFIGURATION_LOCKED') {
        locks = { nameLocked: true, startLocked: true };
        setEligibility({ scope, count: 1 });
      }
    } finally {
      if (isCurrent() && inFlight.current === ticket && ticket.generation === generation.current) {
        update({ ...(keepDraft ? {} : { draft: null, intent: null }), blocked, notice, ...locks });
        try { await panel.refresh(); }
        finally {
          if (inFlight.current === ticket) { inFlight.current = null; update({ busy: false }); }
        }
      }
    }
  }

  const now = Date.now();
  const ended = ['closing', 'closed'].includes(event?.effectivePhase);
  const infoAllowed = Boolean(event && !ended && now < Date.parse(event.officialEndsAt) && now < Date.parse(event.operationalDeadlineAt) && eligibility?.scope === scope && eligibility.count === 0 && !current?.nameLocked);
  const canEditName = infoAllowed;
  const canEditEnd = Boolean(event && original && !ended && now < Date.parse(event.officialEndsAt));
  const canEditStart = canEditEnd && !current?.startLocked && now < Date.parse(event.startsAt);
  const metadataEdit = draft?.group === 'metadata';
  const scheduleEdit = draft?.group === 'schedule';
  const schedule = scheduleEdit ? draft : original;
  const preview = scheduleEdit && previewOperationalDeadline(event, original, draft);
  const lockForm = busy || !event;
  return <AdminLiveScreen title="Informações e horários" subtitle="Dados gerais, datas, código e acesso deste evento."
    navigation={navigation} backLabel="Voltar ao painel" onBack={() => navigation.popTo('AdminRealEvent', { eventId })} showTabs>
    {current?.notice && <AdminNotice tone={current.notice.tone} title={current.notice.message} />}
    {busy && <AdminNotice title="Salvando e consultando o evento..." />}
    {panel.pending ? <AdminNotice title="Carregando evento..." /> : !event ?
      <AdminNotice tone="error" title="Evento indisponível" message={panel.blocked || panel.detailError}>
        <AdminButton label="Tentar novamente" onPress={() => { update({ blocked: false }); void panel.refresh(); }} disabled={busy} />
      </AdminNotice> : <>
      <AdminSelectedEvent event={event} readiness={panel.readiness} expanded={expanded} onToggle={() => setExpanded(value => !value)} />
      <Text style={s.body}>A possibilidade de edição será confirmada ao salvar.</Text>
      <SettingsSection title="Informações gerais" icon="edit">
        <CatalogIcon color={c.onAccent} iconKey={metadataEdit ? draft.iconKey : event.iconKey} />
        <SettingsField label="Nome do evento" value={metadataEdit ? draft.name : event.name}
          onChangeText={metadataEdit && canEditName && !lockForm && !current?.intent ? name => change({ name }) : undefined} />
        <Text style={s.body}>{infoAllowed ? 'O registro de uma participação bloqueia a edição das informações.' : eligibility?.error ? 'Não foi possível verificar se as informações podem ser editadas.' : eligibility?.count > 0 || current?.nameLocked ? 'As informações não podem ser alteradas porque o evento possui participação registrada.' : ended || (event && now >= Date.parse(event.officialEndsAt)) ? 'As informações não podem ser alteradas após o encerramento ou o término do evento.' : event && now >= Date.parse(event.operationalDeadlineAt) ? 'As informações não podem ser alteradas após o prazo operacional do evento.' : 'Verificando se as informações podem ser editadas.'}</Text>
        <SettingsField label="Localização física (opcional)" value={metadataEdit ? (draft.location ?? '') : (event.location ?? '')}
          onChangeText={metadataEdit && infoAllowed && !lockForm && !current?.intent ? location => change({ location }) : undefined} />
        {infoAllowed && !draft && <AdminButton label="Editar informações" variant="ghost" disabled={busy} onPress={() => edit('metadata')} />}
        {metadataEdit && <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Object.entries(catalogIcons).map(([key, [label, glyph]]) =>
            <View key={key} style={{ flexBasis: '46%', flexGrow: 1, minWidth: 100 }}>
              <AdminButton label={glyph + ' ' + label} accessibilityLabel={label} selected={draft.iconKey === key}
                disabled={!infoAllowed || busy || Boolean(current?.intent)} variant="secondary" onPress={() => change({ iconKey: key })} />
            </View>)}</View>
          <AdminButton label="Usar ícone padrão" disabled={!infoAllowed || busy || Boolean(current?.intent)} variant="ghost" onPress={() => change({ iconKey: null })} />
          <EditActions label={current?.intent ? 'Consultar e reconciliar' : 'Salvar informações'} dirty={Boolean(current?.intent) || (infoAllowed && dirty)} busy={busy}
            save={save} discardDisabled={Boolean(current?.intent)} discard={() => { if (!current?.intent) update({ draft: null, notice: null }); }} />
          {current?.intent && <Text style={s.body}>Confira os dados persistidos antes de repetir. A chave e os valores do envio anterior serão preservados.</Text>}
        </>}
      </SettingsSection>
      <SettingsSection title="Datas e horários" icon="calendar">
        {schedule ? <>
          <ScheduleDateTime label="início" value={schedule.start} instant={event.startsAt} timezone={event.timezone}
            onChange={scheduleEdit && canEditStart && !lockForm ? start => change({ start }) : undefined} />
          <ScheduleDateTime label="término oficial" value={schedule.end} instant={event.officialEndsAt} timezone={event.timezone}
            onChange={scheduleEdit && canEditEnd && !lockForm ? end => change({ end }) : undefined} />
          <SettingsField label="Margem operacional (minutos)" value={schedule.margin} keyboardType="number-pad"
            onChangeText={scheduleEdit && canEditEnd && !lockForm ? margin => change({ margin }) : undefined} />
          <SettingsField label={scheduleEdit ? 'Prazo operacional previsto' : 'Prazo operacional'}
            value={scheduleEdit && !preview ? 'Confira o término e a margem' :
              formatAdminDate(scheduleEdit ? preview : event.operationalDeadlineAt, event.timezone)} />
        </> : <Text style={s.body}>Programação indisponível para edição.</Text>}
        <SettingsField label="Fuso horário" value={event.timezone} />
        <Text style={s.body}>{canEditStart ? 'O início só pode ser ajustado antes do evento e sem participações registradas.' : 'Início bloqueado para edição.'}</Text>
        <Text style={s.body}>{canEditEnd ? 'A margem operacional pode ser de 0 a 60 minutos após o término oficial.' : 'A programação está bloqueada para edição.'}</Text>
        {canEditEnd && !draft && <AdminButton label="Editar horários" variant="ghost" disabled={busy} onPress={() => edit('schedule')} />}
        {scheduleEdit && <>
          <SettingsField label="Justificativa" value={draft.reason}
            onChangeText={lockForm ? undefined : reason => change({ reason })} />
          <EditActions label="Salvar horários" dirty={dirty} busy={busy} save={save} discard={() => update({ draft: null, notice: null })} />
        </>}
      </SettingsSection>
      <AdminEventAccess key={event.id} code={event.accessCode} isCurrent={isCurrent} />
    </>}
    {leave?.scope === scope && <Modal visible transparent onRequestClose={() => setLeave(null)}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#000c' }}>
        <View accessibilityViewIsModal style={s.card}>
          <Text accessibilityRole="header" style={s.title}>Alterações não salvas</Text>
          <AdminButton label="Permanecer editando" onPress={() => setLeave(null)} variant="secondary" />
          <AdminButton label="Descartar alterações" disabled={Boolean(current?.intent)} onPress={() => {
            if (!isCurrent()) return;
            update({ draft: null, notice: null });
            setLeave(null);
            navigation.dispatch(leave.action);
          }} />
        </View>
      </View>
    </Modal>}
  </AdminLiveScreen>;
}

function EditActions({ label, dirty, busy, save, discard, discardDisabled = false }) {
  return <>
    <Text style={s.body}>{dirty ? 'Alterações não salvas' : 'Nenhuma alteração'}</Text>
    <AdminButton label={label} disabled={!dirty} loading={busy} onPress={save} />
    <AdminButton label="Descartar" disabled={busy || discardDisabled} variant="ghost" onPress={discard} />
  </>;
}
