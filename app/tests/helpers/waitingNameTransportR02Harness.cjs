const { createClock, loadWithClock, Renderer, deferred } = require('./visualR01Harness.cjs');
const { loadModule } = require('./questionnaireHarness.cjs');
const { historyItem } = require('./externalQueueR01Harness.cjs');

const response = (status, body) => ({ ok: status >= 200 && status < 300, status,
  headers: { get: () => null }, text: async () => JSON.stringify(body) });

// HTTP, parsing do histórico, sessão, armazenamento serializado e refresh single-flight reais.
// Somente a fronteira de rede e o armazenamento de credenciais fictícias são controlados.
async function createTransportRig({ unauthorized = false, hangReplay = false, hangInitial = false,
  ignoreAbort = false, historyResponder, clock = createClock() } = {}) {
  const requests = [], refresh = deferred();
  let token = null, refreshCount = 0, protectedReads = 0;
  const user = { id: 'A', name: 'Conta de teste', email: 'a@example.invalid',
    roles: ['participante'], hasCompletedQuestionnaire: true, emailVerified: false };
  const sessionId = '40000000-0000-4000-8000-000000000001';
  const config = loadModule('config/apiConfig.js', require).exports;
  const http = loadWithClock('services/httpClient.js', name => {
    if (name === '../config/apiConfig') return config;
    throw new Error(`Import não registrado: ${name}`);
  }, clock);
  const fetchImpl = async (url, options) => {
    const request = { path: new URL(url).pathname.replace('/api/v1', ''), options, at: clock.Date.now() };
    requests.push(request);
    if (request.path === '/auth/login') return response(200, {
      accessToken: 'test-access', refreshToken: 'test-refresh', expiresIn: 900, user,
    });
    if (request.path === '/auth/me') return response(200, { ...user, sessionId });
    if (request.path === '/auth/refresh') {
      refreshCount += 1;
      await refresh.promise;
      return response(200, { accessToken: 'rotated-access', refreshToken: 'rotated-refresh', expiresIn: 900 });
    }
    protectedReads += 1;
    const isReplay = options.headers.Authorization === 'Bearer rotated-access';
    if (unauthorized && !isReplay) return response(401, { code: 'ACCESS_TOKEN_EXPIRED' });
    if ((hangReplay && isReplay) || hangInitial) {
      // Respeita AbortSignal, como fetch nativo; os testes conferem o sinal recebido.
      return new Promise((_, reject) => {
        if (ignoreAbort) return;
        const abort = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (options.signal?.aborted) abort();
        else options.signal?.addEventListener('abort', abort, { once: true });
      });
    }
    if (historyResponder && request.path === '/participations/history') {
      return historyResponder(request, protectedReads);
    }
    return response(200, { items: [historyItem()], nextCursor: null });
  };
  const makeClient = () => http.createHttpClient({ baseUrl: 'http://127.0.0.1:1',
    env: { NODE_ENV: 'test' }, timeoutMs: 15000, fetchImpl });
  const client = makeClient();
  const storage = { isPersistent: false, getRefreshToken: async () => token,
    setRefreshToken: async value => { token = value; }, clearRefreshToken: async () => { token = null; } };
  const { createAuthSessionManager } = loadWithClock('services/authService.js', name => {
    if (name === './httpClient') return { ...http, httpClient: client };
    if (name === './tokenStorage') return { defaultTokenStorage: storage };
    throw new Error(`Import não registrado: ${name}`);
  }, clock);
  const manager = createAuthSessionManager({ client, tokenStorage: storage, now: clock.Date.now });
  await Renderer.act(async () => { await manager.login({ email: user.email, password: 'test-only' }); });
  requests.length = 0;
  const history = loadModule('services/participationHistoryService.js', require).exports;
  const { fetchWaitingEventName } = loadWithClock('utils/waitingEventName.js', name => {
    if (name === '../services/participationHistoryService') return history;
    throw new Error(`Import não registrado: ${name}`);
  }, clock);
  return { clock, client, manager, requests, fetchWaitingEventName,
    get refreshCount() { return refreshCount; }, get protectedReads() { return protectedReads; },
    get storedToken() { return token; },
    async renew() { await Renderer.act(async () => refresh.resolve()); },
    replacementClient() {
      const next = makeClient();
      // Outro objeto cliente no mesmo escopo; não instala outro gerenciador na sessão real.
      next.setAuthHandlers({ getAccessToken: manager.getAccessToken, getSessionEpoch: manager.getSessionEpoch,
        getAuthScope: () => manager, onUnauthorized: async () => (await manager.refreshSession())?.accessToken });
      return next;
    },
  };
}
module.exports = { createTransportRig, response };
