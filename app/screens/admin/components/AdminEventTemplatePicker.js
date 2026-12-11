import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { catalogAccessDenied, catalogError, catalogIcons, catalogSearch, listCatalog } from '../../../services/adminExperienceCatalogService';
import AdminButton from './AdminButton';
import AdminNotice from './AdminNotice';
import { SettingsField, SettingsSection } from './AdminScheduleFields';
import { liveStyles as s } from './AdminBrandUI';

const empty = { items: [], nextCursor: null, loading: true, error: null };

export default function AdminEventTemplatePicker({ client, items, disabled, onCancel, onSelect, onDenied }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(empty);
  const generation = useRef(0);
  const loading = useRef(true);
  const query = useRef('');
  const denied = useRef(false);

  async function read(value, cursor = null) {
    if (denied.current || (cursor && loading.current)) return;
    const ticket = ++generation.current;
    loading.current = true;
    setPage(previous => ({ ...(cursor ? previous : empty), loading: true, error: null }));
    try {
      catalogSearch(value);
    } catch (error) {
      loading.current = false;
      setPage({ ...empty, loading: false, error: error.message });
      return;
    }
    try {
      const response = await listCatalog(client, { status: 'active', search: value, cursor });
      if (ticket !== generation.current) return;
      setPage(previous => ({
        items: cursor ? [...new Map([...previous.items, ...response.items].map(item => [item.id, item])).values()] : response.items,
        nextCursor: response.nextCursor, loading: false, error: null,
      }));
    } catch (error) {
      if (ticket !== generation.current) return;
      if (catalogAccessDenied(error)) {
        denied.current = true;
        setPage({ ...empty, loading: false, error: catalogError(error) });
        onDenied(error);
      } else setPage(previous => ({ ...previous, loading: false, error: catalogError(error) }));
    } finally {
      if (ticket === generation.current) loading.current = false;
    }
  }

  useEffect(() => {
    denied.current = false;
    void read(query.current);
    return () => { generation.current++; };
  }, [client, onDenied]);

  const used = new Set(items.map(item => item.templateId));
  return <SettingsSection title="Selecionar experiência do catálogo" icon="folder">
    <SettingsField label="Buscar modelos ativos" value={search}
      onChangeText={disabled || denied.current ? undefined : value => {
        query.current = value;
        setSearch(value);
        void read(value);
      }} />
    {page.loading && <AdminNotice title="Consultando modelos ativos..." />}
    {page.error && <AdminNotice tone="error" title={page.error}>
      {!denied.current && <AdminButton label="Atualizar modelos" variant="ghost" disabled={disabled || page.loading}
        onPress={() => void read(query.current)} />}
    </AdminNotice>}
    {!page.loading && !page.error && !page.items.length && <AdminNotice title="Nenhum modelo ativo encontrado." />}
    {page.items.map(template => <View key={template.id} style={s.card}>
      <Text style={s.title}>{catalogIcons[template.iconKey][1]} {template.name}</Text>
      {template.description ? <Text style={s.body}>{template.description}</Text> : null}
      {used.has(template.id) && <Text style={s.body}>Já utilizado neste evento</Text>}
      <AdminButton label="Usar modelo" accessibilityLabel={'Usar modelo ' + template.name} variant="secondary"
        disabled={disabled || used.has(template.id)} onPress={() => {
          if (!denied.current && !disabled && !used.has(template.id)) onSelect(template);
        }} />
    </View>)}
    {page.nextCursor && <AdminButton label="Carregar mais modelos" variant="secondary" loading={page.loading}
      disabled={disabled} onPress={() => void read(query.current, page.nextCursor)} />}
    <AdminButton label="Voltar da seleção de modelos" variant="ghost" onPress={onCancel} />
  </SettingsSection>;
}
