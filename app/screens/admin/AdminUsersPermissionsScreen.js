import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useAuth } from '../../context/AuthContext';
import { isTerminalSessionError } from '../../services/httpClient';
import {
  changeAdminPermission, grantIneligibility, listGlobalAdmins, lookupAdminAccount, normalizeAdminEmail, permissionError,
  sendAdminTotpInvitation,
} from '../../services/adminPermissionsService';
import { adminReadOwner } from './useAdminEvents';
import { bindAdminSession } from './adminStaffSession';
import { useAdminConfirmation } from './useAdminConfirmation';
import AdminLiveScreen from './components/AdminLiveScreen';
import AdminButton from './components/AdminButton';
import AdminField from './components/AdminField';
import AdminNotice from './components/AdminNotice';
import AdminConfirmDialog from './components/AdminConfirmDialog';
import { AdminIcon, liveColors as c, liveStyles as s } from './components/AdminBrandUI';

const accessMessage = 'A sessão não permite consultar permissões. Entre novamente.';
const denied = error => [401, 403].includes(error?.status);
const renewable = error => error?.status === 401 && error.code === 'ACCESS_TOKEN_EXPIRED';
const pendingTotpWarning = 'Promover uma conta sem TOTP pode interromper os acessos autenticados existentes, incluindo Staff e Participante. O acesso administrativo ficará pendente até a configuração do TOTP. Envie o convite em Gerenciar após a concessão.';
const retryMessage = 'A solicitação pode ser reenviada com a mesma chave após uma nova confirmação.';

function createPermissionsSession(client, newKey, isCurrent, { canSettle = isCurrent } = {}) {
  let operation = null;
  const listeners = new Set();
  const publish = () => { if (isCurrent()) listeners.forEach(listener => listener()); };
  return {
    isCurrent,
    newKey,
    snapshot: () => operation,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getRetry: () => operation?.state === 'unknown' && operation.idempotent ? operation.command : null,
    setRetry(command) {
      if (canSettle() && !command && operation?.state !== 'sending') { operation = null; publish(); }
    },
    async send(command) {
      if (!isCurrent() || operation?.state === 'sending') return false;
      if (operation?.state === 'unknown' && operation.idempotent && operation.command !== command) return false;
      const idempotent = ['grant', 'revoke'].includes(command.kind);
      const body = Object.freeze(command.body ?? (command.kind === 'grant'
        ? { role: 'admin', email: normalizeAdminEmail(command.account.email) }
        : command.kind === 'revoke' ? { grantId: command.account.grantId }
          : { grantId: command.account.grantId, reissue: command.kind === 'reinvite' }));
      const captured = Object.freeze({ ...command, account: Object.freeze({ ...command.account }), body });
      const record = { command: captured, idempotent, state: 'sending', error: null };
      operation = record;
      publish();
      try {
        if (idempotent) await changeAdminPermission(client, captured);
        else await sendAdminTotpInvitation(client, body.grantId, body.reissue);
        if (canSettle() && operation === record) {
          operation = { ...record, state: 'succeeded' };
          publish();
        }
        return true;
      } catch (error) {
        if (canSettle() && operation === record) {
          const unknown = renewable(error) || !error?.status || error.outcomeUnknown ||
            error.status >= 500 || error.status === 408 || error.code === 'IDEMPOTENCY_IN_PROGRESS';
          operation = { ...record, state: unknown ? 'unknown' : 'refused', error };
          publish();
        }
        throw error;
      }
    },
  };
}

export default function AdminUsersPermissionsScreen({ navigation }) {
  const auth = useAuth();
  const owner = adminReadOwner(auth);
  const client = useRef({ value: auth.httpClient, revision: 0 });
  if (client.current.value !== auth.httpClient) {
    client.current = { value: auth.httpClient, revision: client.current.revision + 1 };
  }
  const session = owner && auth.getAdminPermissionsSession?.((manager, providerActive) =>
    bindAdminSession(manager, randomUUID, providerActive, createPermissionsSession, false));
  return session ? <Permissions key={owner + ':' + client.current.revision} {...{ navigation, owner, auth, session }} /> : null;
}

function Permissions({ navigation, owner, auth, session }) {
  const client = auth.httpClient;
  const live = useRef(auth);
  live.current = auth;
  const active = useRef(false);
  const blocked = useRef(false);
  const listTicket = useRef(null);
  const searchTicket = useRef(null);
  const confirmation = useAdminConfirmation();
  const [roster, setRoster] = useState({ items: [], total: null, nextCursor: null, pending: true });
  const [email, setEmail] = useState('');
  const [search, setSearch] = useState(null);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);
  const [localSaving, setSaving] = useState(false);
  const [operation, setOperation] = useState(session.snapshot());
  const saving = localSaving || operation?.state === 'sending';
  const [retry, setRetry] = useState(session.getRetry());
  const [accessLost, setAccessLost] = useState(null);
  const [invited, setInvited] = useState({});

  const current = () => active.current && !blocked.current && adminReadOwner(live.current) === owner &&
    live.current.httpClient === client && session.isCurrent();
  function keepRetry(command) {
    session.setRetry(command);
    setRetry(command);
  }
  async function loseAccess(error) {
    if (!current()) return;
    blocked.current = true;
    listTicket.current = null;
    searchTicket.current = null;
    confirmation.cancel();
    setRoster({ items: [], total: null, nextCursor: null });
    setEmail('');
    setSearch(null);
    setSelected(null);
    setNotice(null);
    setInvited({});
    keepRetry(null);
    const sessionEnded = isTerminalSessionError(error) || error?.code === 'INVALID_SESSION';
    setAccessLost(error?.code === 'ADMIN_REQUIRED' || !error
      ? 'O acesso administrativo foi revogado.'
      : sessionEnded ? 'A sessão foi encerrada. Entre novamente.' : accessMessage);
    try {
      await live.current.refreshUser?.(sessionEnded ? { retryOnUnauthorized: false } : undefined);
    } catch {
      // O contexto de autenticação trata a falha e a tela permanece bloqueada.
    }
  }

  async function renewAccess() {
    try {
      if (await live.current.refreshSession?.()) return true;
    } catch {
      // O contexto de autenticação trata a falha de renovação.
    }
    return false;
  }

  async function refresh(cursor = null) {
    if (!current() || (cursor && listTicket.current)) return;
    const ticket = {};
    listTicket.current = ticket;
    setRoster(previous => ({ ...previous, ...(cursor ? {} : { items: [], total: null, nextCursor: null }), pending: true, error: null }));
    try {
      const page = await listGlobalAdmins(client, cursor);
      if (current() && listTicket.current === ticket) {
        setRoster(previous => ({
          ...page,
          items: cursor ? [...new Map([...previous.items, ...page.items].map(row => [row.grantId, row])).values()] : page.items,
        }));
      }
    } catch (error) {
      if (!current()) return;
      if (denied(error) && !renewable(error)) { await loseAccess(error); return; }
      if (listTicket.current !== ticket) return;
      if (renewable(error)) await renewAccess();
      if (current() && listTicket.current === ticket) {
        setRoster(previous => ({ ...previous, pending: false, error: 'Não foi possível consultar os administradores.' }));
      }
    } finally {
      if (listTicket.current === ticket) listTicket.current = null;
    }
  }

  useEffect(() => {
    active.current = true;
    void refresh();
    return () => { active.current = false; listTicket.current = null; searchTicket.current = null; };
  }, [client, owner]);

  useEffect(() => {
    if (!roster.pending && !roster.error && selected &&
        !roster.items.some(row => row.grantId === selected)) setSelected(null);
  }, [roster, selected]);

  useEffect(() => {
    const sync = () => {
      if (!current()) return;
      const record = session.snapshot();
      setOperation(record);
      setRetry(session.getRetry());
      if (!record || record.state === 'sending') return;
      const invitation = ['invite', 'reinvite'].includes(record.command.kind);
      if (invitation && (record.state === 'succeeded' || record.state === 'unknown')) {
        setInvited(previous => ({ ...previous, [record.command.account.grantId]: true }));
      }
      if (record.error && denied(record.error) && !renewable(record.error)) {
        void loseAccess(record.error);
        return;
      }
      if (record.state === 'succeeded' && record.command.kind === 'revoke' && record.command.account.isSelf) {
        void loseAccess();
        return;
      }
      if (!localSaving) {
        if (record.state === 'succeeded') setNotice({ tone: 'success', message: invitation
          ? 'Envio aceito pelo serviço de e-mail. A autorização vale 30 minutos.'
          : 'Solicitação concluída. Consulte a lista atualizada.' });
        else if (record.state === 'unknown') setNotice({ tone: 'warning', message: record.idempotent
          ? 'O resultado ainda é incerto. ' + retryMessage : 'O envio não foi confirmado. Confira a conexão antes de tentar novamente.' });
        void refresh();
      }
    };
    const unsubscribe = session.subscribe(sync);
    sync();
    return unsubscribe;
  }, [session, owner, localSaving]);

  function editEmail(value) {
    searchTicket.current = null;
    setSearch(null);
    setEmail(value);
  }

  async function findAccount() {
    if (!current() || searchTicket.current || saving || retry) return;
    let normalized;
    try { normalized = normalizeAdminEmail(email); }
    catch (error) { setSearch({ error: error.message }); return; }
    const ticket = {};
    searchTicket.current = ticket;
    setSelected(null);
    setSearch({ pending: true });
    try {
      const account = await lookupAdminAccount(client, normalized);
      if (current() && searchTicket.current === ticket) {
        setSearch(account ? { account } : { error: 'Nenhuma conta encontrada para esse e-mail.' });
      }
    } catch (error) {
      if (!current()) return;
      if (denied(error) && !renewable(error)) { await loseAccess(error); return; }
      if (searchTicket.current !== ticket) return;
      if (renewable(error)) await renewAccess();
      if (current() && searchTicket.current === ticket) {
        setSearch({ error: 'Não foi possível buscar a conta. Tente novamente.' });
      }
    } finally {
      if (searchTicket.current === ticket) searchTicket.current = null;
    }
  }

  function review(kind, account) {
    if (!current() || saving || retry || (kind === 'grant' && grantIneligibility(account))) return;
    confirmation.open({ kind, account, ...(['grant', 'revoke'].includes(kind) ? { key: session.newKey() } : {}) });
  }

  async function confirm(token) {
    if (!current()) return;
    const command = confirmation.claim(token);
    if (!command) return;
    const inviting = command.kind === 'invite' || command.kind === 'reinvite';
    const markInvited = () => setInvited(previous => ({ ...previous, [command.account.grantId]: true }));
    setSaving(true);
    setNotice(null);
    try {
      if (inviting) {
        if (!await session.send(command)) return;
        if (current()) {
          markInvited();
          setNotice({ tone: 'success', message: 'Envio aceito pelo serviço de e-mail. A autorização vale 30 minutos.' });
        }
        return;
      }
      if (!await session.send(command)) return;
      if (!current()) return;
      keepRetry(null);
      searchTicket.current = null;
      setSearch(null);
      setSelected(null);
      if (command.kind === 'grant') setEmail('');
      if (command.kind === 'revoke' && command.account.isSelf) {
        await loseAccess();
        return;
      }
      setNotice({ tone: 'success', message: command.kind === 'grant' ? 'Acesso administrativo concedido.' : 'Acesso administrativo revogado.' });
      await refresh();
    } catch (error) {
      if (!current()) return;
      if (renewable(error)) {
        if (!inviting) keepRetry(command);
        setNotice({ tone: 'warning', message: 'A sessão precisa ser revalidada. ' +
          (inviting ? 'Confirme o envio novamente depois da renovação.' : retryMessage) });
        if (await renewAccess() && current()) await refresh();
        return;
      }
      if (denied(error)) { await loseAccess(error); return; }
      if (inviting) {
        if (['TOTP_INVITATION_PENDING', 'TOTP_INVITATION_DELIVERY_UNCONFIRMED'].includes(error?.code) ||
            error?.outcomeUnknown || !error?.status) markInvited();
        const message = {
          TOTP_INVITATION_PENDING: 'Já existe uma autorização vigente. Se necessário, escolha Reenviar convite.',
          TOTP_INVITATION_RATE_LIMITED: 'Aguarde antes de tentar enviar outro convite.',
          TOTP_ENROLLMENT_NOT_ELIGIBLE: 'Esta concessão não utiliza o fluxo de convite.',
          TOTP_ALREADY_ACTIVATED: 'A conta já possui TOTP ativo. Consulte a lista atual.',
        }[error?.code] ?? 'O envio não foi confirmado. Confira a conexão antes de tentar novamente.';
        setNotice({ tone: 'error', message });
        if (error?.code === 'TOTP_ALREADY_ACTIVATED') { setSelected(null); await refresh(); }
        return;
      }
      const unknown = !error?.status || error.outcomeUnknown || error.status >= 500 ||
        error.status === 408 || error.code === 'IDEMPOTENCY_IN_PROGRESS';
      keepRetry(unknown ? command : null);
      setNotice({ tone: 'error', message: unknown
        ? 'O resultado ainda é incerto. ' + retryMessage
        : permissionError(error) });
      searchTicket.current = null;
      setSearch(null);
      setSelected(null);
      await refresh();
    } finally {
      confirmation.release();
      if (current()) setSaving(false);
    }
  }

  const pending = confirmation.snapshot;
  const account = search?.account;
  const ineligible = account && grantIneligibility(account);
  return <AdminLiveScreen navigation={navigation} showTabs backLabel="Voltar à Home"
    onBack={() => navigation.popTo('AdminTabs', { screen: 'Home' })} title="Usuários e permissões"
    subtitle="Gerencie o acesso administrativo ao ArenaGO.">
    {accessLost ? <AdminNotice tone="error" message={accessLost} /> : <>
      <View style={styles.searchLabel}><AdminIcon name="search" size={18} /></View>
      <AdminField label="Buscar usuário por e-mail" placeholder="nome@exemplo.com" autoCapitalize="none"
        keyboardType="email-address" value={email} editable={!saving && !retry} onChangeText={editEmail} />
      <AdminButton label="Adicionar administrador" onPress={findAccount} loading={Boolean(search?.pending)}
        disabled={saving || !!retry || !email.trim()} />
      {search?.error ? <AdminNotice tone="error" message={search.error} /> : null}
      {account ? <View style={styles.accountCard}>
        <Account account={account} />
        {ineligible ? <AdminNotice tone="warning" message={ineligible} /> : <>
          {!account.totpActive && <AdminNotice tone="warning" message={pendingTotpWarning} />}
          <AdminButton label="Revisar concessão" onPress={() => review('grant', account)} disabled={saving} />
        </>}
      </View> : null}

      {notice ? <AdminNotice {...notice} /> : retry ? <AdminNotice tone="warning" message={retryMessage} /> : null}
      {retry ? <AdminButton label="Revisar nova tentativa" variant="secondary"
        onPress={() => { if (current()) confirmation.open(retry); }}
        disabled={saving || roster.pending || !!roster.error} /> : null}
      <View style={[s.card, styles.roster]}>
        <View style={styles.rosterTitle}>
          <View style={s.row}><AdminIcon name="users" size={20} /><Text accessibilityRole="header" style={s.title}>Administradores</Text></View>
          {roster.total !== null && <Text style={styles.rosterCount}>{roster.total} {roster.total === 1 ? 'administrador' : 'administradores'}</Text>}
        </View>
        {roster.pending ? <AdminNotice tone="neutral" message="Carregando administradores…" /> : null}
        {roster.error ? <AdminNotice tone="error" message={roster.error}>
          <AdminButton label="Tentar novamente" onPress={() => refresh(roster.nextCursor)} variant="secondary" disabled={saving} />
        </AdminNotice> : null}
        {!roster.pending && !roster.error && roster.items.length === 0
          ? <AdminNotice tone="neutral" message="Nenhum administrador encontrado." /> : null}
        {roster.items.map(row => <View key={row.grantId} style={styles.accountCard}>
          <Pressable accessibilityRole="button" accessibilityLabel={'Gerenciar ' + row.email}
            accessibilityState={{ disabled: saving || !!retry || roster.pending }}
            style={({ pressed }) => [styles.manage, (saving || !!retry || roster.pending) && styles.manageDisabled,
              pressed && styles.managePressed]}
            disabled={saving || !!retry || roster.pending} onPress={() => { setSearch(null); searchTicket.current = null; setSelected(row.grantId); }}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{row.name.trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase()}</Text></View>
            <View style={s.grow}><Account account={row} /></View><AdminIcon name="chevron" size={16} />
          </Pressable>
          {selected === row.grantId ? <View>
            {row.active && row.emailVerified && !row.totpActive ? <AdminButton
              label={invited[row.grantId] ? 'Reenviar convite' : 'Enviar convite de configuração'}
              variant="secondary" disabled={saving || !!retry}
              onPress={() => review(invited[row.grantId] ? 'reinvite' : 'invite', row)} /> : null}
            <Text style={s.body}>Revogar o acesso administrativo preserva a conta e os demais papéis.</Text>
            <AdminButton label="Revogar acesso administrativo" variant="danger"
              disabled={saving} onPress={() => review('revoke', row)} />
            <AdminButton label="Fechar detalhes" variant="ghost" onPress={() => setSelected(null)} />
          </View> : null}
        </View>)}
        {roster.nextCursor && !roster.error ? <AdminButton label="Carregar mais administradores" onPress={() => refresh(roster.nextCursor)}
          disabled={saving || roster.pending || !!retry} variant="secondary" /> : null}
      </View>
    </>}
    <Info icon="shield" title="Fatores importantes">
      {'• Mantenha pelo menos dois administradores ativos, verificados e com 2FA.\n• As permissões de Staff são gerenciadas em cada evento, na área Equipe Staff.'}
    </Info>
    {pending && !accessLost ? <AdminConfirmDialog visible title={{
      grant: 'Conceder acesso administrativo?', revoke: 'Revogar acesso administrativo?',
      invite: 'Enviar convite de configuração?', reinvite: 'Reenviar convite de configuração?',
    }[pending.kind]}
      message={pending.account.name + ' · ' + pending.account.email}
      note={pending.kind === 'revoke' ? 'A conta e os demais papéis serão preservados.' :
        pending.kind === 'grant' ? (!pending.account.totpActive ? pendingTotpWarning : 'A conta receberá o papel Admin global.') :
          'A autorização vale 30 minutos. Um novo convite invalida o anterior.'}
      confirmLabel={{ grant: 'Confirmar concessão', revoke: 'Confirmar revogação',
        invite: 'Confirmar envio', reinvite: 'Confirmar reenvio' }[pending.kind]}
      variant={pending.kind === 'revoke' ? 'danger' : 'primary'}
      onConfirm={() => confirm(confirmation.pending)} onCancel={confirmation.cancel} /> : null}
  </AdminLiveScreen>;
}

function Account({ account }) {
  const admin = account.isAdmin ?? Boolean(account.grantId);
  return <View style={styles.accountSummary}>
    <View style={styles.nameRow}>
      <Text style={styles.name}>{account.name}</Text>
      {account.isSelf && <Text style={styles.self}>Você</Text>}
    </View>
    <Text style={styles.email}>{account.email}</Text>
    {admin && <Text style={styles.adminRole}>Admin global</Text>}
    <View style={styles.statuses}>
      <Status icon="shield" label={account.totpActive ? '2FA ativo' : '2FA pendente'} color={account.totpActive ? c.success : c.warning} />
      <Status icon={account.active ? 'check' : 'warning'} label={account.active ? 'Conta ativa' : 'Conta inativa'} color={account.active ? c.muted : c.warning} />
      <Status icon={account.emailVerified ? 'check' : 'warning'} label={account.emailVerified ? 'E-mail verificado' : 'E-mail não verificado'} color={account.emailVerified ? c.success : c.warning} />
    </View>
  </View>;
}
function Status({ icon, label, color }) {
  return <View style={styles.status}><AdminIcon name={icon} size={16} color={color} />
    <Text style={[styles.statusLabel, { color }]}>{label}</Text></View>;
}
function Info({ icon, title, children }) {
  return <View style={[s.card, styles.info]}><AdminIcon name={icon} size={20} /><View style={s.grow}>
    <Text accessibilityRole="header" style={styles.infoTitle}>{title}</Text><Text style={styles.infoBody}>{children}</Text>
  </View></View>;
}
const styles = StyleSheet.create({
  back: { minHeight: 44, alignSelf: 'flex-start' },
  backText: { color: c.accent, fontWeight: '600', fontSize: 15 },
  roster: { marginTop: 18, padding: 12 },
  searchLabel: { marginTop: 4, marginBottom: -13, alignSelf: 'flex-end' },
  rosterTitle: { gap: 2, marginBottom: 4 },
  rosterCount: { color: c.muted, fontSize: 14, lineHeight: 20 },
  accountCard: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.surfaceRaised,
    borderRadius: 14, padding: 12, marginTop: 8 },
  accountSummary: { gap: 4 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { color: c.text, fontSize: 16, lineHeight: 22, fontWeight: '700', flexShrink: 1 },
  self: { color: c.accent, fontSize: 12, lineHeight: 18, fontWeight: '600', borderColor: c.border, borderWidth: 1, borderRadius: 8, paddingHorizontal: 6 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.iconFill, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: c.text, fontWeight: '700' },
  email: { color: c.muted, fontSize: 14, lineHeight: 20 },
  adminRole: { color: c.accent, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  statuses: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 4 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: c.surfaceRaised, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 },
  statusLabel: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  manage: { minHeight: 44,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  manageDisabled: { opacity: 0.45 },
  managePressed: { opacity: 0.75 },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12 },
  infoTitle: { color: c.text, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  infoBody: { color: c.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
});
