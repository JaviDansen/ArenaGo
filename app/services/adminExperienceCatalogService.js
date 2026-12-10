import { adminIdentifier, mutationOptions } from './adminEventsService';

const root = '/admin/experience-templates';
import { catalogIcons } from '../components/ui/catalogIcons';
export { catalogIcons } from '../components/ui/catalogIcons';

const safeCount = value => Number.isSafeInteger(value) && value >= 0;
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const hasIcon = value => typeof value === 'string' && Object.hasOwn(catalogIcons, value);
const validStationLabels = labels => Array.isArray(labels) && labels.length <= 100 &&
  new Set(labels).size === labels.length && labels.every(label => typeof label === 'string' &&
    label.length > 0 && label === label.trim() && [...label].length <= 120 && !/[\u0000-\u001f\u007f\ud800-\udfff]/u.test(label));

function templateOf(value) {
  adminIdentifier(value?.id);
  if (typeof value.name !== 'string' || !value.name.trim() || !hasIcon(value.iconKey) ||
      !(value.description === null || typeof value.description === 'string') ||
      !date(value.createdAt) || !date(value.updatedAt) || !(value.archivedAt === null || date(value.archivedAt)) ||
      !safeCount(value.linkedEventCount) ||
      (value.defaultStations !== undefined && !validStationLabels(value.defaultStations))) {
    throw new Error('Modelo retornado pela API é inválido.');
  }
  return value;
}

export function catalogSearch(value) {
  const search = value.trim();
  if ([...search].length > 160 || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(search)) {
    throw new Error('Informe uma busca de até 160 caracteres, sem caracteres de controle.');
  }
  return search;
}

export async function listCatalog(client, { search = '', status = 'active', cursor = null } = {}) {
  if (!['active', 'archived'].includes(status)) throw new Error('Situação inválida.');
  const parts = [['status', status], ['limit', '20']];
  const query = catalogSearch(search);
  if (query) parts.push(['search', query]);
  if (cursor) parts.push(['cursor', cursor]);
  const response = await client.get(root + '?' + parts.map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&'), { auth: true });
  if (!Array.isArray(response?.items) || !safeCount(response.counts?.active) || !safeCount(response.counts?.archived) ||
      !(response.nextCursor === null || (typeof response.nextCursor === 'string' && response.nextCursor && response.nextCursor !== cursor))) {
    throw new Error('Listagem do catálogo inválida.');
  }
  const items = response.items.map(templateOf);
  if (items.some(item => (item.archivedAt !== null) !== (status === 'archived'))) throw new Error('Situação retornada inválida.');
  return { items, counts: response.counts, nextCursor: response.nextCursor };
}

export async function readCatalogTemplate(client, id) {
  const item = templateOf((await client.get(root + '/' + adminIdentifier(id), { auth: true }))?.template);
  if (item.id !== id) throw new Error('Modelo retornado diverge da seleção.');
  return item;
}

export function catalogForm(draft, original) {
  const errors = {};
  const name = draft.name.trim();
  if (!name || [...name].length > 160 || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(name)) {
    errors.name = 'Informe um nome válido com até 160 caracteres.';
  }
  if ([...draft.description].length > 200 || /[\u0000\ud800-\udfff]/u.test(draft.description)) {
    errors.description = 'Informe uma descrição válida com até 200 caracteres.';
  }
  if (!hasIcon(draft.iconKey)) errors.iconKey = 'Selecione um dos ícones.';
  const defaultStations = (draft.defaultStations ?? []).map(label => label.trim());
  if (!validStationLabels(defaultStations)) errors.defaultStations = 'Informe até 100 estações com nomes distintos de até 120 caracteres.';
  const body = {};
  if (!original || name !== original.name) body.name = name;
  if (!original || draft.iconKey !== original.iconKey) body.iconKey = draft.iconKey;
  if (original) {
    if (draft.description !== (original.description ?? '')) body.description = draft.description || null;
  } else if (draft.description !== '') body.description = draft.description;
  if (JSON.stringify(defaultStations) !== JSON.stringify(original?.defaultStations ?? [])) body.defaultStations = defaultStations;
  return { errors, body };
}

export async function mutateCatalog(client, { action, id, body }, key) {
  const options = { ...mutationOptions(adminIdentifier(key)), expectedStatus: action === 'create' ? 201 : 200 };
  let result;
  if (action === 'create') result = await client.post(root, body, options);
  else {
    const path = root + '/' + adminIdentifier(id);
    if (action === 'edit') result = await client.patch(path, body, options);
    else if (action === 'archive' || action === 'reactivate') result = await client.post(path + '/' + action, body, options);
    else throw new Error('Operação inválida.');
  }
  const item = templateOf(result?.template);
  const expectedFields = action === 'create' ? { ...body, description: body.description ?? null } : body;
  if ((action !== 'create' && item.id !== id) || (item.archivedAt !== null) !== (action === 'archive') ||
      (['create', 'edit'].includes(action) && Object.entries(expectedFields).some(([field, value]) =>
        field === 'defaultStations' ? JSON.stringify(item[field]) !== JSON.stringify(value) : item[field] !== value))) {
    throw new Error('A alteração não pôde ser confirmada.');
  }
  return item;
}

export function catalogAccessDenied(error) {
  return error?.status === 401 || error?.status === 403;
}

export function catalogError(error, writing = false) {
  switch (error?.code) {
    case 'EXPERIENCE_TEMPLATE_NAME_ALREADY_USED': return 'Esse nome já é usado por um modelo ativo ou arquivado.';
    case 'EXPERIENCE_TEMPLATE_ARCHIVED': return 'O modelo foi arquivado. Consulte a situação atual antes de editar.';
    case 'IDEMPOTENCY_IN_PROGRESS': return 'A solicitação ainda está em processamento. Tente confirmar a mesma operação depois.';
    case 'IDEMPOTENCY_KEY_REUSED': return 'A chave desta operação não pôde ser confirmada. Consulte o catálogo.';
    case 'ADMIN_2FA_REQUIRED': return 'Confirme a verificação em duas etapas para acessar o catálogo.';
    case 'VALIDATION_ERROR': return 'Confira os dados enviados e tente novamente.';
    default:
      if (catalogAccessDenied(error)) return 'A sessão não permite acessar o catálogo. Entre novamente.';
      if (error?.status === 404) return 'O modelo não está mais disponível.';
      return writing ? 'Não foi possível confirmar a alteração.' : 'Não foi possível consultar o catálogo. Tente novamente.';
  }
}

// Retém somente uma intenção. Uma falha após o envio continua incerta mesmo
// se uma tentativa posterior for recusada pela API.
export function createCatalogMutation(client, makeKey) {
  let record = null;
  let busy = false;
  return {
    pending: () => record?.input ?? null,
    busy: () => busy,
    discard() { if (!busy) record = null; },
    async send(input) {
      if (busy || (record && input !== record.input)) return null;
      const retrying = Boolean(record);
      record ??= { input, key: makeKey() };
      busy = true;
      try {
        const item = await mutateCatalog(client, record.input, record.key);
        record = null;
        return item;
      } catch (error) {
        const uncertain = !error?.status || error.outcomeUnknown || error.status >= 500 ||
          error.status === 408 || error.code === 'IDEMPOTENCY_IN_PROGRESS';
        if (!retrying && !uncertain) record = null;
        throw error;
      } finally {
        busy = false;
      }
    },
  };
}
