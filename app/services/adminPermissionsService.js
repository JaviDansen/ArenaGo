import { adminIdentifier, mutationOptions } from './adminEventsService';

const root = '/admin/roles';

export function normalizeAdminEmail(value) {
  const email = value.trim().toLowerCase();
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Informe o e-mail completo de uma conta existente.');
  }
  return email;
}

function accountOf(row) {
  if (typeof row?.name !== 'string' || typeof row.email !== 'string' ||
      !['active', 'emailVerified', 'totpActive'].every(key => typeof row[key] === 'boolean')) {
    throw new Error('Resposta de conta inválida.');
  }
  const { name, email, active, emailVerified, totpActive } = row;
  return { name, email, active, emailVerified, totpActive };
}

export async function listGlobalAdmins(client, cursor = null) {
  const suffix = cursor ? '?cursor=' + encodeURIComponent(adminIdentifier(cursor)) : '';
  const result = await client.get(root + '/admins' + suffix, { auth: true, retryOnUnauthorized: false });
  if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.total) || result.total < result.items.length) {
    throw new Error('Resposta da lista de administradores inválida.');
  }
  const items = result.items.map(row => {
    if (typeof row?.isSelf !== 'boolean') throw new Error('Concessão inválida.');
    return { ...accountOf(row), grantId: adminIdentifier(row.grantId), isSelf: row.isSelf };
  });
  const nextCursor = result.nextCursor === null ? null : adminIdentifier(result.nextCursor);
  if (nextCursor && (nextCursor !== items.at(-1)?.grantId || (cursor && nextCursor <= cursor))) {
    throw new Error('Cursor de administradores inválido.');
  }
  return { items, total: result.total, nextCursor };
}

export async function lookupAdminAccount(client, value) {
  const email = normalizeAdminEmail(value);
  const result = await client.post(root + '/admins/lookup', { email },
    { auth: true, retryOnUnauthorized: false, expectedStatus: 200 });
  if (result?.account === null) return null;
  const account = accountOf(result?.account);
  if (normalizeAdminEmail(account.email) !== email || typeof result.account.isAdmin !== 'boolean') {
    throw new Error('A resposta não corresponde à conta buscada.');
  }
  return { ...account, isAdmin: result.account.isAdmin };
}

export function grantIneligibility(account) {
  if (account.isAdmin) return 'Esta conta já possui acesso administrativo.';
  if (!account.active) return 'Esta conta está inativa.';
  if (!account.emailVerified) return 'O e-mail da conta ainda não foi verificado.';
  return null;
}

export async function changeAdminPermission(client, { kind, account, key, body: originalBody }) {
  const grant = kind === 'grant';
  const body = originalBody ?? (grant ? { role: 'admin', email: normalizeAdminEmail(account.email) }
    : { grantId: adminIdentifier(account.grantId) });
  const result = await client.post(root + (grant ? '/grant' : '/revoke'), body,
    { ...mutationOptions(adminIdentifier(key)), expectedStatus: grant ? 201 : 200 });
  const changed = result?.grant;
  if (changed?.role !== 'admin' || changed.eventId !== null ||
      (grant ? changed.revokedAt !== null : changed.id !== body.grantId || !Number.isFinite(Date.parse(changed.revokedAt)))) {
    throw new Error('Alteração não confirmada.');
  }
  adminIdentifier(changed.id);
}

export async function sendAdminTotpInvitation(client, grantId, reissue) {
  const result = await client.post(root + '/totp-invitation', { grantId: adminIdentifier(grantId), reissue },
    { auth: true, retryOnUnauthorized: false, outcomeUnknownOnNetworkError: true, expectedStatus: 202 });
  if (result?.accepted !== true || typeof result.expiresAt !== 'string' || !Number.isFinite(Date.parse(result.expiresAt))) {
    throw new Error('Entrega do convite não confirmada.');
  }
}

export function permissionError(error) {
  switch (error?.code) {
    case 'ROLE_ALREADY_GRANTED': return 'Esta conta já recebeu acesso administrativo.';
    case 'ROLE_TARGET_INELIGIBLE': return 'A conta não está ativa ou o e-mail não foi verificado.';
    case 'RESOURCE_NOT_FOUND': return 'A conta ou a concessão mudou. Consulte os dados atuais.';
    case 'LAST_ADMIN_REQUIRED': return 'O último administrador apto não pode ter o acesso revogado.';
    case 'IDEMPOTENCY_KEY_REUSED': return 'A solicitação não corresponde à operação original. Consulte os dados atuais.';
    default: return 'Não foi possível concluir a alteração. Confira os dados atuais.';
  }
}
