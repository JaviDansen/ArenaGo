import CatalogIcon from '../../components/ui/CatalogIcon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { useAuth } from '../../context/AuthContext';
import { formatAdminDate } from '../../services/adminEventsService';
import { catalogAccessDenied, catalogError, catalogForm, catalogIcons, catalogSearch, createCatalogMutation,
  listCatalog, readCatalogTemplate } from '../../services/adminExperienceCatalogService';
import { adminReadOwner } from './useAdminEvents';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminButton from './components/AdminButton';
import AdminNotice from './components/AdminNotice';
import AdminConfirmDialog from './components/AdminConfirmDialog';
import { AdminIcon, liveColors as c, liveStyles as s } from './components/AdminLiveUI';

const emptyPage = { items: [], counts: null, nextCursor: null, status: 'loading', error: null };
const emptyDraft = { name: '', description: '', iconKey: '', defaultStations: [] };
const titles = { list: 'Catálogo de experiências', detail: 'Detalhes do modelo', create: 'Novo modelo', edit: 'Editar modelo' };
const confirmations = {
  archive: { title: 'Arquivar modelo?', label: 'Arquivar modelo',
    message: 'O modelo ficará arquivado. Os vínculos históricos e as experiências já criadas serão preservados.' },
  reactivate: { title: 'Reativar modelo?', label: 'Reativar modelo',
    message: 'O modelo voltará a aparecer entre os ativos e poderá ser editado.' },
  discard: { title: 'Sair da operação?', label: 'Sair da operação',
    message: 'O resultado ainda é desconhecido. A alteração pode ter sido concluída. Confira o catálogo antes de iniciar outra operação.' },
};
const success = { create: 'Modelo cadastrado.', edit: 'Modelo atualizado.', archive: 'Modelo arquivado.', reactivate: 'Modelo reativado.' };

function TemplateIcon({ iconKey }) {
  return <View style={s.iconTile} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <CatalogIcon iconKey={iconKey} style={styles.icon} />
  </View>;
}

export default function AdminExperienceCatalogScreen({ navigation }) {
  const auth = useAuth();
  const owner = adminReadOwner(auth);
  const identity = useRef({ client: auth.httpClient, revision: 0 });
  if (identity.current.client !== auth.httpClient) {
    identity.current = { client: auth.httpClient, revision: identity.current.revision + 1 };
  }
  return owner ? <Catalog key={owner + ':' + identity.current.revision} owner={owner} auth={auth} navigation={navigation} /> : null;
}

function Catalog({ owner, auth, navigation }) {
  const client = auth.httpClient;
  const latestAuth = useRef(auth);
  latestAuth.current = auth;
  const mounted = useRef(false);
  const accessLost = useRef(false);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const pageBusy = useRef(false);
  const selection = useRef(null);
  const filters = useRef({ search: '', status: 'active' });
  const mutation = useMemo(() => createCatalogMutation(client, randomUUID), [client]);
  const [page, setPage] = useState(emptyPage);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [mode, setMode] = useState('list');
  const [item, setItem] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [denied, setDenied] = useState(null);
  const [dialog, setDialog] = useState(null);

  function isCurrent() {
    return mounted.current && !accessLost.current && latestAuth.current.httpClient === client &&
      adminReadOwner(latestAuth.current) === owner;
  }

  function handleAccess(error) {
    if (!catalogAccessDenied(error)) return false;
    accessLost.current = true;
    listRequest.current++;
    detailRequest.current++;
    mutation.discard();
    setPending(false);
    setDialog(null);
    setPage(emptyPage);
    setItem(null);
    setDraft(emptyDraft);
    setFeedback(null);
    setDenied(catalogError(error));
    return true;
  }

  async function loadPage(kind = 'loading', cursor = null) {
    if (!isCurrent() || (cursor && pageBusy.current)) return;
    const request = ++listRequest.current;
    const query = filters.current;
    pageBusy.current = true;
    setPage(previous => ({ ...(kind === 'loading' ? emptyPage : previous), status: kind, error: null }));
    try {
      const result = await listCatalog(client, { ...query, cursor });
      if (!isCurrent() || request !== listRequest.current) return;
      setPage(previous => ({
        ...result, status: 'ready', error: null,
        items: cursor ? [...new Map([...previous.items, ...result.items].map(row => [row.id, row])).values()] : result.items,
      }));
    } catch (error) {
      if (!isCurrent() || request !== listRequest.current || handleAccess(error)) return;
      setPage(previous => ({ ...previous, status: 'error', error: catalogError(error) }));
    } finally {
      if (request === listRequest.current) pageBusy.current = false;
    }
  }

  useEffect(() => {
    mounted.current = true;
    void loadPage();
    return () => {
      mounted.current = false;
      listRequest.current++;
      detailRequest.current++;
    };
  }, [client, owner]);

  function applyFilters(query) {
    filters.current = query;
    setStatus(query.status);
    setSearch(query.search);
    ++listRequest.current;
    pageBusy.current = false;
    try { catalogSearch(query.search); }
    catch (error) { setPage({ ...emptyPage, status: 'error', error: error.message }); return; }
    void loadPage();
  }

  async function openDetail(id, preserveFeedback = false) {
    if (!isCurrent() || mutation.busy() || mutation.pending()) return;
    const request = ++detailRequest.current;
    selection.current = id;
    setMode('detail');
    setItem(null);
    setDetailLoading(true);
    setDetailError(null);
    if (!preserveFeedback) setFeedback(null);
    try {
      const result = await readCatalogTemplate(client, id);
      if (isCurrent() && request === detailRequest.current) setItem(result);
    } catch (error) {
      if (isCurrent() && request === detailRequest.current && !handleAccess(error)) setDetailError(catalogError(error));
    } finally {
      if (isCurrent() && request === detailRequest.current) setDetailLoading(false);
    }
  }

  function openForm(template) {
    if (!isCurrent() || mutation.busy() || mutation.pending() || template?.archivedAt) return;
    detailRequest.current++;
    setFeedback(null);
    setErrors({});
    setDraft(template ? { name: template.name, description: template.description ?? '', iconKey: template.iconKey,
      defaultStations: template.defaultStations ?? [] } : emptyDraft);
    setMode(template ? 'edit' : 'create');
  }

  function returnToList() {
    detailRequest.current++;
    selection.current = null;
    setItem(null);
    setDetailError(null);
    setMode('list');
  }

  function back() {
    if (mutation.busy()) return;
    if (mutation.pending() && !accessLost.current) { setDialog('discard'); return; }
    if (mode === 'edit' && !accessLost.current) { setFeedback(null); void openDetail(selection.current); }
    else if (mode !== 'list' && !accessLost.current) { setFeedback(null); returnToList(); }
    else navigation.goBack();
  }

  usePreventRemove(!denied && (mode !== 'list' || busy || pending), back);

  async function submit(input) {
    if (!isCurrent() || mutation.busy()) return;
    const currentId = selection.current;
    setDialog(null);
    setBusy(true);
    setFeedback(null);
    try {
      const result = await mutation.send(input);
      if (!isCurrent() || !result) return;
      detailRequest.current++;
      selection.current = result.id;
      setItem(result);
      setDetailError(null);
      setDetailLoading(false);
      setMode('detail');
      setFeedback({ tone: 'success', message: success[input.action] });
      void loadPage();
      // A replay can contain the original response, so reload today's detail.
      if (pending) void openDetail(result.id, true);
    } catch (error) {
      if (!isCurrent() || handleAccess(error)) return;
      setFeedback({ tone: 'error', message: catalogError(error, true) });
      if (error?.code === 'EXPERIENCE_TEMPLATE_ARCHIVED' && !mutation.pending() && currentId) void openDetail(currentId, true);
    } finally {
      if (isCurrent()) {
        setBusy(false);
        setPending(Boolean(mutation.pending()));
      }
    }
  }

  function save() {
    if (mutation.busy() || mutation.pending()) return;
    const { errors: invalid, body } = catalogForm(draft, mode === 'edit' ? item : null);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    if (!Object.keys(body).length) {
      setFeedback({ tone: 'neutral', message: 'Nenhuma alteração para salvar.' });
      return;
    }
    void submit({ action: mode, id: selection.current, body });
  }

  function confirm() {
    if (dialog === 'discard') {
      mutation.discard();
      setDialog(null);
      setPending(false);
      setFeedback(null);
      returnToList();
      void loadPage();
    } else if (item && ['archive', 'reactivate'].includes(dialog)) {
      void submit({ action: dialog, id: item.id, body: {} });
    }
  }

  const form = mode === 'create' || mode === 'edit';
  const working = busy || pending;
  const refresh = <RefreshControl refreshing={page.status === 'refreshing'}
    enabled={mode === 'list' && !denied && !working && !pageBusy.current}
    onRefresh={() => { if (mode === 'list' && !denied && !working && !pageBusy.current) void loadPage('refreshing'); }} tintColor={c.accent} />;

  return <AdminLiveScreen key={mode} title={titles[mode]} subtitle={mode === 'list' ? 'Gerencie modelos de experiências do ArenaGO.' : undefined}
    onBack={back} backDisabled={busy && !denied} bottomSafeArea refreshControl={refresh} hideAdminBadge>
    {denied ? <AdminNotice tone="error" title="Acesso ao catálogo interrompido" message={denied} /> : <>
      {feedback && <AdminNotice {...feedback} />}
      {pending && <AdminNotice tone="warning" title="Resultado ainda não confirmado" message="Repita a mesma solicitação para confirmar o resultado.">
        <AdminButton label="Repetir mesma operação" onPress={() => void submit(mutation.pending())} loading={busy} />
        <AdminButton label="Sair da operação" variant="ghost" onPress={() => setDialog('discard')} disabled={busy} />
      </AdminNotice>}

      {mode === 'list' && <>
        <AdminButton label="Novo modelo" onPress={() => openForm()} />
        <View style={s.card}>
          <Text style={styles.label}>Buscar modelos</Text>
          <TextInput accessibilityLabel="Buscar modelos" value={search} onChangeText={value => applyFilters({ ...filters.current, search: value })}
            placeholder="Nome do modelo" placeholderTextColor={c.muted} autoCorrect={false} returnKeyType="search" style={styles.input} />
          <View style={styles.options}>
            {['active', 'archived'].map((value, index) => <View key={value} style={styles.option}>
              <AdminButton label={(index ? 'Arquivados' : 'Ativos') + (page.counts ? ' (' + page.counts[value] + ')' : '')}
                selected={status === value} variant="secondary" onPress={() => applyFilters({ ...filters.current, status: value })} />
            </View>)}
          </View>
        </View>
        {['loading', 'refreshing'].includes(page.status) && <AdminNotice message={page.status === 'loading' ? 'Carregando modelos…' : 'Atualizando catálogo…'} />}
        {page.error && <AdminNotice tone="error" message={page.error} />}
        {page.status === 'ready' && !page.items.length && <AdminNotice tone="neutral"
          message={search.trim() ? 'Nenhum modelo encontrado para esta busca.' : 'Não há modelos nesta situação.'} />}
        {page.items.map(model => <Pressable key={model.id} accessibilityRole="button" accessibilityLabel={'Ver detalhes de ' + model.name}
          style={({ pressed }) => [s.card, s.row, styles.link, pressed && styles.pressed]} onPress={() => void openDetail(model.id)}>
          <TemplateIcon iconKey={model.iconKey} />
          <View style={s.grow}><Text style={s.title}>{model.name}</Text>
            {Boolean(model.description) && <Text style={s.body} numberOfLines={2}>{model.description}</Text>}
            <Text style={s.body}>{model.linkedEventCount} {model.linkedEventCount === 1 ? 'evento vinculado' : 'eventos vinculados'}</Text>
            <Text style={s.body}>Estações padrão: {model.defaultStations?.length ?? 0}</Text>
          </View>
          <AdminIcon name="chevron" size={18} />
        </Pressable>)}
        {page.nextCursor && <AdminButton label="Carregar mais" variant="secondary" loading={page.status === 'more'}
          disabled={page.status === 'refreshing'} onPress={() => void loadPage('more', page.nextCursor)} />}
      </>}

      {mode === 'detail' && <>
        {detailLoading && <AdminNotice message="Carregando detalhes…" />}
        {detailError && <AdminNotice tone="error" message={detailError}>
          <AdminButton label="Tentar novamente" onPress={() => void openDetail(selection.current)} />
        </AdminNotice>}
        {item && <View style={s.card}>
          <View style={s.row}><TemplateIcon iconKey={item.iconKey} /><View style={s.grow}>
            <Text style={s.title}>{item.name}</Text><Text style={s.body}>{catalogIcons[item.iconKey][0]}</Text>
          </View></View>
          <Text style={s.body}>{item.description || 'Sem descrição.'}</Text>
          <Text style={styles.label}>Situação: {item.archivedAt ? 'Arquivado' : 'Ativo'}</Text>
          <Text style={s.body}>Eventos vinculados: {item.linkedEventCount}</Text>
          <Text style={s.body}>Estações padrão: {item.defaultStations?.length ?? 0}</Text>
          {item.defaultStations?.map(label => <Text key={label} style={s.body}>{label}</Text>)}
          <Text style={s.body}>Criação: {formatAdminDate(item.createdAt)}</Text>
          <Text style={s.body}>Última atualização: {formatAdminDate(item.updatedAt)}</Text>
          {item.archivedAt && <Text style={s.body}>Arquivamento: {formatAdminDate(item.archivedAt)}</Text>}
          {!item.archivedAt && <AdminButton label="Editar modelo" disabled={working} onPress={() => openForm(item)} />}
          <AdminButton label={item.archivedAt ? 'Reativar modelo' : 'Arquivar modelo'} variant="secondary" disabled={working}
            loading={busy && !pending} onPress={() => setDialog(item.archivedAt ? 'reactivate' : 'archive')} />
        </View>}
      </>}

      {form && <View style={s.card}>
        <Text style={styles.label}>Nome obrigatório · até 160 caracteres</Text>
        <TextInput accessibilityLabel="Nome do modelo" value={draft.name} editable={!working} style={styles.input}
          onChangeText={name => setDraft(value => ({ ...value, name }))} />
        {errors.name && <AdminNotice tone="error" message={errors.name} />}
        <Text style={styles.label}>Descrição opcional · até 200 caracteres</Text>
        <TextInput accessibilityLabel="Descrição do modelo" value={draft.description} editable={!working} style={[styles.input, styles.multiline]}
          multiline onChangeText={description => setDraft(value => ({ ...value, description }))} />
        {errors.description && <AdminNotice tone="error" message={errors.description} />}
        <Text style={styles.label}>Ícone</Text>
        <View style={styles.options}>{Object.entries(catalogIcons).map(([key, [label, glyph]]) => <View key={key} style={styles.option}>
          <AdminButton label={glyph + ' ' + label} accessibilityLabel={label} selected={draft.iconKey === key} variant="secondary"
            disabled={working} onPress={() => setDraft(value => ({ ...value, iconKey: key }))} />
        </View>)}</View>
        {errors.iconKey && <AdminNotice tone="error" message={errors.iconKey} />}
        <Text accessibilityRole="header" style={styles.label}>Estações padrão</Text>
        {draft.defaultStations.map((label, index) => <View key={index}>
          <TextInput accessibilityLabel={`Nome da estação padrão ${index + 1}`} value={label}
            editable={!working} style={styles.input} onChangeText={name => setDraft(value => ({
              ...value, defaultStations: value.defaultStations.map((current, position) => position === index ? name : current),
            }))} />
          <AdminButton label="Remover estação padrão" accessibilityLabel={`Remover estação padrão ${index + 1}`}
            compact variant="ghost" disabled={working} onPress={() => setDraft(value => ({
              ...value, defaultStations: value.defaultStations.filter((_, position) => position !== index),
            }))} />
        </View>)}
        <AdminButton label="Adicionar estação padrão" variant="secondary" disabled={working || draft.defaultStations.length >= 100}
          onPress={() => setDraft(value => ({ ...value, defaultStations: [...value.defaultStations, ''] }))} />
        {errors.defaultStations && <AdminNotice tone="error" message={errors.defaultStations} />}
        <AdminButton label={mode === 'create' ? 'Cadastrar modelo' : 'Salvar alterações'} disabled={pending} loading={busy && !pending} onPress={save} />
      </View>}
      {dialog && <AdminConfirmDialog visible title={confirmations[dialog].title} message={confirmations[dialog].message}
        confirmLabel={confirmations[dialog].label} onConfirm={confirm} onCancel={() => setDialog(null)} confirmDisabled={busy} />}
    </>}
  </AdminLiveScreen>;
}

const styles = StyleSheet.create({
  icon: { color: c.accent, fontSize: 24 },
  label: { color: c.text, fontSize: 15, fontWeight: '600', marginTop: 12 },
  input: { borderWidth: 1, borderColor: c.border, borderRadius: 10, color: c.text, minHeight: 48, marginTop: 8, padding: 10 },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexBasis: '46%', flexGrow: 1, minWidth: 110 },
  link: { minHeight: 60 },
  pressed: { opacity: 0.75 },
});
