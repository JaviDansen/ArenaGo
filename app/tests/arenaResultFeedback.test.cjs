const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./helpers/questionnaireHarness.cjs');
const { createArenaResultFeedback, describeArenaResult } = loadModule('utils/arenaQueuePresentation.js', require).exports;
const result = (id, kind = 'completed') => ({ queueEntryId: id, experienceId: 'vr', experienceName: 'VR', kind,
  stationLabel: kind === 'completed' ? 'Estação A' : null, requeuedEntryId: null });

test('REF01 primeira leitura e nova entrada na Arena não apresentam histórico; polling deduplica por ocorrência', () => {
  const feedback = createArenaResultFeedback(); feedback.select('conta-A:participacao-1');
  const old = result('old'), first = result('first'), second = result('second');
  assert.equal(feedback.observe('conta-A:participacao-1', [old]), null);
  assert.equal(feedback.observe('conta-A:participacao-1', [old, first, second]).queueEntryId, 'first');
  for (let i = 0; i < 3; i++) assert.equal(feedback.observe('conta-A:participacao-1', [old, first, second]).queueEntryId, 'first');
  assert.equal(feedback.dismiss('conta-A:participacao-1', 'first').queueEntryId, 'second');
  assert.equal(feedback.dismiss('conta-A:participacao-1', 'second'), null);
  assert.equal(feedback.observe('conta-A:participacao-1', [old, first, second]), null);
  const reopened = createArenaResultFeedback(); reopened.select('conta-A:participacao-1');
  assert.equal(reopened.observe('conta-A:participacao-1', [old, first, second]), null);
});

test('REF01 troca de conta, sessão ou participação descarta avisos e respostas de outro escopo', () => {
  for (const other of ['conta-B:sessao-1:participacao-1', 'conta-A:sessao-2:participacao-1', 'conta-A:sessao-1:participacao-2']) {
    const feedback = createArenaResultFeedback(); feedback.select('conta-A:sessao-1:participacao-1');
    feedback.observe('conta-A:sessao-1:participacao-1', []);
    assert.ok(feedback.observe('conta-A:sessao-1:participacao-1', [result('first')]));
    feedback.select(other);
    assert.equal(feedback.next(other), null);
    assert.equal(feedback.observe('conta-A:sessao-1:participacao-1', [result('old')]), null);
    assert.equal(feedback.dismiss('conta-A:sessao-1:participacao-1', 'first'), null);
    assert.equal(feedback.observe(other, [result('other-history')]), null);
  }
});

test('REF01 conclusão omite estação; ausência exige prova vigente; remoção identifica a equipe', () => {
  const complete = describeArenaResult(result('done'), null);
  assert.equal(complete.title, 'Experiência concluída!'); assert.match(complete.message, /VR.*concluído/);
  assert.equal(complete.detail, null);
  assert.equal(complete.action, 'Continuar explorando');
  assert.equal(complete.icon, 'check');
  const absent = { ...result('missed', 'absent'), requeuedEntryId: 'next' };
  const current = { id: 'next', status: 'waiting', experienceId: 'vr' };
  assert.equal(describeArenaResult(absent, current).detail, 'Você voltou ao fim da fila.');
  for (const entry of [null, { ...current, id: 'another' }, { ...current, status: 'called' }, { ...current, experienceId: 'another' }]) {
    assert.equal(describeArenaResult(absent, entry).detail, null);
  }
  const feedback = createArenaResultFeedback(); feedback.select('scope'); feedback.observe('scope', []);
  feedback.observe('scope', [absent]);
  assert.equal(feedback.observe('scope', [{ ...absent, requeuedEntryId: null }]).requeuedEntryId, null);
  const removed = describeArenaResult(result('removed', 'staff_removed'), null);
  assert.equal(removed.title, 'Você foi removido da fila'); assert.match(removed.message, /equipe.*VR/);
});
