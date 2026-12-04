/** Adaptador injetável: sem dependência nativa instalada, push permanece desabilitado. */
export function createPushInstallationManager({ client, storage, adapter, getIdentity, projectId, receiver,
  explainPermission = async () => false }) {
  let generation = 0, flight = null, binding = null, stop = null, permissionFlight = null;
  let dirty = false, lastToken = null;
  let paused = false;
  const same = (a, b) => a && b && a.userId === b.userId && a.epoch === b.epoch && a.sessionId === b.sessionId;
  async function sync() {
    if (!adapter || paused) return;
    if (flight) { dirty = true; return flight; }
    const identity = getIdentity(), revision = generation;
    const current = () => revision === generation && same(identity, getIdentity());
    if (!identity) return;
    const task = (async () => {
      if (!(await adapter.hasPermission()) || !current()) return;
      const token = await adapter.getToken(projectId);
      if (!current()) return;
      if (lastToken === token && same(binding?.identity, identity)) return;
      const install = await storage.prepare({ token, projectId, platform: adapter.platform,
        userId: identity.userId, sessionId: identity.sessionId });
      if (!current()) return;
      const result = await client.put(`/me/push-installations/${install.id}`, {
        provider: 'expo', platform: adapter.platform, projectId, token,
        revision: install.revision, installationSecret: install.secret,
      }, { auth: true, outcomeUnknownOnNetworkError: true, isRequestCurrent: current });
      if (!current()) return;
      if (result?.installationId !== install.id || result.status !== 'active'
          || !/^[0-9a-f-]{36}$/i.test(result.bindingId)) return;
      binding = { id: install.id, bindingId: result.bindingId, identity };
      lastToken = token;
      await storage.confirm?.(install.revision);
    })().catch(() => {});
    flight = task;
    try { await task; } finally {
      if (flight === task) { flight = null; if (dirty) { dirty = false; void sync(); } }
    }
  }
  return {
    sync,
    async requestPermission(explain = explainPermission) {
      if (!adapter || paused) return false;
      if (permissionFlight) return permissionFlight;
      const identity = getIdentity(), revision = generation;
      const current = () => revision === generation && same(identity, getIdentity());
      const task = (async () => {
        const already = await adapter.hasPermission();
        if (!current()) return false;
        if (!already) {
          if (await storage.wasAsked() || !current()) return false;
          await storage.markAsked();
          if (!current() || !(await explain()) || !current()) return false;
          if (!(await adapter.requestPermission()) || !current()) return false;
        }
        await sync(); return current();
      })().catch(() => false);
      permissionFlight = task;
      try { return await task; } finally { if (permissionFlight === task) permissionFlight = null; }
    },
    start() {
      paused = false;
      stop?.();
      stop = adapter?.onTokenChange?.(() => { void sync(); }) ?? null;
      void sync();
    },
    stop() { paused = true; generation++; stop?.(); stop = null; dirty = false; receiver?.cancel(); },
    async beforeLogout() {
      paused = true; dirty = false; generation++; receiver?.cancel(); stop?.(); stop = null;
      const previous = binding; binding = null;
      if (!previous || !same(previous.identity, getIdentity())) return;
      // Deadline HTTP existente; erro de rede nunca impede o logout local.
      try {
        await client.delete(`/me/push-installations/${previous.id}`, { auth: true,
          body: { bindingId: previous.bindingId }, timeoutMs: 1200,
          isRequestCurrent: () => same(previous.identity, getIdentity()) });
      } catch { /* Revogação da sessão no servidor continua sendo a autoridade. */ }
    },
  };
}
