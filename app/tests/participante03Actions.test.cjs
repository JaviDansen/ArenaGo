const test = require('node:test');
const assert = require('node:assert/strict');
const { services, U, deferred } = require('./helpers/participante02Harness.cjs');
const USER = U(1), PID = U(2), EVAL = U(3), KEY = U(4);
const evaluation = { id: EVAL, participationId: PID, rating: 4, comment: null };
function setup(client) {
  const service = services().load('services/participationActionService.js');
  const storage = service.createParticipationActionStorage({ platformOS: 'web' });
  let current = true;
  return { service, storage, stop: () => { current = false; }, coordinator: service.createParticipationActionCoordinator({
    client, storage, createKey: () => KEY, isCurrent: () => current,
  }) };
}
test('P03 edição persiste a intenção antes do PATCH e conserva payload/chave no replay incerto', async () => {
  const calls = []; let fail = true;
  const h = setup({ patch: async (path, payload, options) => {
    assert.ok(await h.storage.get(USER, 'evaluation-edit'));
    calls.push({ path, payload, key: options.headers['Idempotency-Key'] });
    if (fail) { fail = false; throw Object.assign(new Error('rede'), { outcomeUnknown: true }); }
    return { evaluation: { ...evaluation, comment: 'Novo comentário' } };
  } });
  await assert.rejects(h.coordinator.edit(USER, PID, EVAL, { comment: 'Novo comentário' }), /rede/);
  await assert.rejects(h.coordinator.edit(USER, PID, EVAL, { rating: 5 }), /edição anterior/);
  await h.coordinator.edit(USER, PID, EVAL);
  assert.equal(calls.length, 2);
  // O replay vem do realm VM do harness; compare todos os campos no realm do teste.
  assert.deepEqual(structuredClone(calls[0]), structuredClone(calls[1]));
  assert.equal(Object.hasOwn(calls[0].payload, 'rating'), false);
  assert.equal(await h.storage.get(USER, 'evaluation-edit'), null);
});
test('P03 expiração rejeitada pelo servidor libera a intenção sem alterar prazos', async () => {
  const h = setup({ patch: async () => { throw { code: 'EVALUATION_EDIT_WINDOW_CLOSED' }; } });
  await assert.rejects(h.coordinator.edit(USER, PID, EVAL, { rating: 5 }));
  assert.equal(await h.storage.get(USER, 'evaluation-edit'), null);
});
test('P03 troca de sessão durante edição descarta a resposta sem liberar intenção antiga', async () => {
  const pending = deferred(), h = setup({ patch: () => pending.promise });
  const result = h.coordinator.edit(USER, PID, EVAL, { rating: 5 });
  await new Promise(resolve => setImmediate(resolve)); h.stop(); pending.resolve({ evaluation });
  await assert.rejects(result, /sessão mudou/);
  assert.ok(await h.storage.get(USER, 'evaluation-edit'));
});
test('P03 edição de outra participação não reutiliza intenção pendente', async () => {
  const h = setup({ patch: async () => { throw { outcomeUnknown: true }; } });
  await assert.rejects(h.coordinator.edit(USER, PID, EVAL, { comment: 'Primeiro' }));
  await assert.rejects(h.coordinator.edit(USER, U(5), U(6), { comment: 'Outro' }), /outra edição/);
});
test('P03 valida payloads de edição sem aceitar mudanças de timestamps ou comentário longo', () => {
  const { service } = setup({});
  for (const value of [{}, { rating: 0 }, { rating: 6 }, { submittedAt: 'date' }, { comment: '😀'.repeat(2001) }]) {
    assert.equal(service.validEditPayload(value), false);
  }
  assert.equal(service.validEditPayload({ comment: '😀'.repeat(2000) }), true);
});
test('P03 cancelamento externo reconcilia entrada confirmada pelo Staff sem executar finish', async () => {
  const calls = [], h = setup({
    post: async (path, body, options) => { calls.push({ path, body, options }); throw { code: 'PARTICIPATION_NOT_WAITING' }; },
    get: async () => ({ participation: { id: PID, status: 'active' } }),
  });
  assert.equal((await h.coordinator.cancel(USER, PID)).status, 'active');
  assert.equal(calls.length, 1); assert.equal(calls[0].path, `/participations/${PID}/cancel`);
  assert.equal(JSON.stringify(calls[0].body), '{}'); assert.equal(calls[0].options.headers['Idempotency-Key'], KEY);
  assert.equal(await h.storage.get(USER, 'cancel'), null);
});
test('P03 cancelamento com rede incerta repete a mesma intenção e não recupera posição', async () => {
  const calls = []; let attempts = 0;
  const h = setup({ post: async (path, body, options) => {
    calls.push(options.headers['Idempotency-Key']);
    if (++attempts === 1) throw { isNetworkError: true };
    return { participation: { id: PID, status: 'canceled', finishReason: 'external_wait_withdrawal' } };
  }, get: async () => ({ participation: { id: PID, status: 'waiting' } }) });
  await assert.rejects(h.coordinator.cancel(USER, PID));
  await h.coordinator.cancel(USER, PID); assert.deepEqual(calls, [KEY, KEY]);
});
test('P03 encerramento automático concorrente com saída mantém motivo oficial', async () => {
  const h = setup({ post: async () => { throw { code: 'EVENT_OPERATION_ENDED' }; },
    get: async () => ({ participation: { id: PID, status: 'finished', finishReason: 'automatic_operational_deadline' } }) });
  assert.equal((await h.coordinator.finish(USER, PID)).finishReason, 'automatic_operational_deadline');
  assert.equal(await h.storage.get(USER, 'finish'), null);
});
test('P03 parser de experiências mantém repetições e rejeita datas ausentes/IDs duplicados', async () => {
  const service = services().load('services/participationHistoryService.js');
  const item = { id: U(5), experienceId: U(6), stationId: U(7), experienceName: 'Arena', stationLabel: 'A',
    calledAt: '2026-12-05T15:00:00.000000Z', completedAt: '2026-12-05T15:05:00.000001Z' };
  const client = items => ({ get: async () => ({ participationId: PID, items }) });
  assert.equal((await service.fetchCompletedExperiences(client([item, { ...item, id: U(8) }]), PID)).length, 2);
  await assert.rejects(service.fetchCompletedExperiences(client([item, item]), PID));
  await assert.rejects(service.fetchCompletedExperiences(client([{ ...item, completedAt: null }]), PID));
});
