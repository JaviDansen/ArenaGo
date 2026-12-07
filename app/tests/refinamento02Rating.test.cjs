const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, textOf } = require('./helpers/questionnaireHarness.cjs');
const history = loadModule('services/participationHistoryService.js', require).exports;
const item = {
  participationId: '11111111-1111-4111-8111-111111111111', event: { id: '22222222-2222-4222-8222-222222222222', name: 'Arena' },
  status: 'finished', joinedAt: '2026-12-01T10:00:00Z', arenaEnteredAt: null, finishedAt: '2026-12-01T12:00:00Z',
  completedServicesCount: 1, evaluation: { eligible: true, submitted: true, pending: false, rating: 4 },
};

test('REF02 cards usam cinco estrelas informativas, cores e nota da participação', () => {
  for (const rating of [1, 2, 3, 4, 5]) {
    let opened = false;
    const h = createHarness('components/ParticipationCard.js', { props: {
      participantVisual: true, participation: history.toParticipationCardItem({ ...item, evaluation: { ...item.evaluation, rating } }),
      evaluationSituation: 'evaluated', onPress() { opened = true; },
    } });
    const stars = h.nodes.filter(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n)));
    assert.equal(stars.length, 5);
    assert.equal(stars.filter(n => textOf(n) === '★').length, rating);
    for (const star of stars) {
      assert.equal(star.props.onPress, undefined);
      const style = Object.assign({}, ...[star.props.style].flat(Infinity).filter(Boolean));
      assert.equal(style.color, textOf(star) === '★' ? '#FFB800' : '#6C6C8A');
    }
    const button = h.nodes.find(n => n.type === 'Pressable');
    assert.match(button.props.accessibilityLabel, new RegExp(`Avaliação: ${rating} de 5 estrelas`));
    button.props.onPress(); assert.equal(opened, true);
    assert.equal(h.nodes.filter(n => n.type === 'Pressable').length, 1);
    h.unmount();
  }
});

test('REF02 histórico antigo, notas inválidas e participações sem avaliação não inventam estrelas', () => {
  for (const change of [
    { evaluation: { eligible: true, submitted: true, pending: false } },
    ...[null, 0, 6, 2.5, '4'].map(rating => ({ evaluation: { ...item.evaluation, rating } })),
    { status: 'canceled' }, { status: 'active' }, { evaluation: { ...item.evaluation, submitted: false, pending: true } },
  ]) {
    const current = { ...item, ...change };
    assert.equal(history.parseHistoryResponse({ items: [current], nextCursor: null }).items.length, 1);
    const h = createHarness('components/ParticipationCard.js', { props: {
      participantVisual: true, participation: history.toParticipationCardItem(current), evaluationSituation: 'evaluated',
    } });
    assert.equal(h.nodes.some(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n))), false);
    h.unmount();
  }
});
