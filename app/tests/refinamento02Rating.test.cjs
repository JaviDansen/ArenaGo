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
    assert.equal(h.nodes.some(n => n.type === 'Text' && textOf(n) === 'Avaliada'), false,
      'a classificação visual é substituída pelas estrelas quando a nota está disponível');
    assert.equal(stars.filter(n => textOf(n) === '★').length, rating);
    const starRow = h.nodes.find(n => n.type === 'View' && n.props.accessible === true
      && n.props.accessibilityLabel === `Avaliação: ${rating} de 5 estrelas`);
    const rowStyle = Object.assign({}, ...[starRow.props.style].flat(Infinity).filter(Boolean));
    assert.equal(rowStyle.flexDirection, 'row');
    assert.ok(rowStyle.justifyContent === undefined || rowStyle.justifyContent === 'flex-start');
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

test('REF02 mantém Avaliada como fallback quando a participação avaliada não tem nota disponível', () => {
  const current = { ...item, evaluation: { eligible: true, submitted: true, pending: false } };
  const h = createHarness('components/ParticipationCard.js', { props: {
    participantVisual: true, participation: history.toParticipationCardItem(current), evaluationSituation: 'evaluated',
  } });
  assert.equal(h.nodes.some(n => n.type === 'Text' && textOf(n) === 'Avaliada'), true);
  assert.equal(h.nodes.some(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n))), false);
  h.unmount();
});

test('REF02 Home substitui Encerrada por estrelas ou pelo estado de avaliação aplicável', () => {
  const renderRecent = recent => createHarness('screens/home/HomeScreen.js', { props: {
    overview: { status: 'history', recent, pending: null, retry() {} },
  } });
  const getCard = h => h.nodes.find(n => n.props?.testID === 'home-recent-event-card');
  const texts = h => h.nodes.filter(n => n.type === 'Text').map(textOf);

  for (const rating of [1, 2, 3, 4, 5]) {
    const h = renderRecent({ ...item, evaluation: { eligible: true, submitted: true, pending: false, rating } });
    const card = getCard(h);
    const cardTexts = texts(h);
    const stars = h.nodes.filter(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n)));
    assert.equal(stars.length, 5);
    assert.equal(stars.filter(n => textOf(n) === '★').length, rating);
    assert.equal(cardTexts.includes('ENCERRADA'), false);
    assert.ok(cardTexts.indexOf('01/12/2026') < cardTexts.indexOf('★'));
    assert.match(card.props.accessibilityLabel, new RegExp(`Avaliação: ${rating} de 5 estrelas`));
    const starRow = h.nodes.find(n => n.type === 'View' && n.props.accessible === true
      && n.props.accessibilityLabel === `Avaliação: ${rating} de 5 estrelas`);
    const rowStyle = Object.assign({}, ...[starRow.props.style].flat(Infinity).filter(Boolean));
    assert.equal(rowStyle.flexDirection, 'row');
    assert.ok(rowStyle.justifyContent === undefined || rowStyle.justifyContent === 'flex-start');
    card.props.onPress();
    assert.equal(h.navigationCalls.at(-1).params.participationId, item.participationId);
    h.unmount();
  }

  const pending = renderRecent({ ...item, evaluation: { eligible: true, submitted: false, pending: true } });
  assert.ok(texts(pending).includes('AVALIAÇÃO PENDENTE'));
  assert.equal(texts(pending).some(value => value === 'ENCERRADA'), false);
  assert.equal(pending.nodes.some(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n))), false);
  pending.unmount();

  const expired = renderRecent({ ...item, evaluation: { eligible: true, submitted: false, pending: false } });
  assert.ok(texts(expired).includes('PRAZO DE AVALIAÇÃO ENCERRADO'));
  expired.unmount();

  const legacy = renderRecent({ ...item, evaluation: { eligible: true, submitted: true, pending: false } });
  assert.ok(texts(legacy).includes('ENCERRADA'));
  assert.equal(legacy.nodes.some(n => n.type === 'Text' && ['★', '☆'].includes(textOf(n))), false);
  legacy.unmount();

  const canceled = renderRecent({ ...item, status: 'canceled', evaluation: { eligible: false, submitted: false, pending: false } });
  assert.ok(texts(canceled).includes('CANCELADA'));
  canceled.unmount();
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
