const assert = require('node:assert/strict');
const test = require('node:test');
const { createHarness, loadModule, nodes, textOf } = require('./helpers/questionnaireHarness.cjs');

const palette = loadModule('theme/participantColors.js', require).exports.default;
const globalColors = loadModule('theme/colors.js', require).exports.default;
const themeModule = path => loadModule(path, require).exports.default;
const radii = themeModule('theme/radii.js');
const spacing = themeModule('theme/spacing.js');
const typography = themeModule('theme/typography.js');
const native = { Pressable: 'Pressable', View: 'View', Text: 'Text', TextInput: 'TextInput',
  ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: styles => styles,
    flatten: style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style } };
function component(path, name, focused = false) {
  return loadModule(path, id => {
    if (id === 'react-native') return native;
    if (id === 'react') return { useState: () => [focused, () => {}] };
    if (id === '../../theme/colors.js') return { __esModule: true, default: globalColors };
    if (id === '../../theme/radii.js') return { __esModule: true, default: radii };
    if (id === '../../theme/spacing.js') return { __esModule: true, default: spacing };
    if (id === '../../theme/typography.js') return { __esModule: true, default: typography };
    return require(id);
  }).exports[name];
}
const flatten = style => (Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flatten)) : style || {});

test('R04: paleta participante é isolada e preserva tokens globais e semânticos', () => {
  assert.deepEqual(structuredClone(palette), { primary: '#742DE8', pressed: '#6324CF', accent: '#A278FF',
    selected: '#241632', surface: '#161626', background: '#0B0B12',
    destructive: '#E58A9D', destructiveBorder: '#A84E66' });
  assert.equal(globalColors.brand.primary, '#5F33FA');
  assert.equal(globalColors.semantic.warning, '#FFB800');
  assert.equal(globalColors.semantic.danger, '#E11D48');
});

test('R04: botão aplica cores e área acessível sem alterar o padrão compartilhado', () => {
  const Button = component('components/ui/Button.js', 'Button');
  const participant = Button({ title: 'Entrar', palette });
  const normal = Button({ title: 'Entrar' });
  assert.equal(flatten(participant.props.style({ pressed: false })).backgroundColor, palette.primary);
  assert.equal(flatten(participant.props.style({ pressed: true })).backgroundColor, palette.pressed);
  assert.equal(flatten(normal.props.style({ pressed: false })).backgroundColor, globalColors.brand.primary);
  assert.equal(participant.props.accessibilityRole, 'button');
  assert.ok(flatten(participant.props.style({ pressed: false })).minHeight >= 48);
});

test('R04: badge semântico não perde suas cores e foco de campo recebe paleta', () => {
  const Badge = component('components/ui/Badge.js', 'Badge');
  const brand = Badge({ label: 'Marca', variant: 'brand', palette });
  const warning = Badge({ label: 'Alerta', variant: 'warning', palette });
  assert.equal(flatten(brand.props.style).borderColor, palette.primary);
  assert.equal(flatten(warning.props.style).borderColor, globalColors.semantic.warning);
  const Input = component('components/ui/InputField.js', 'InputField', true);
  const focused = nodes(Input({ label: 'Código', palette })).find(n => n.type === 'View' && flatten(n.props.style).borderColor === palette.primary);
  assert.ok(focused);
  const error = nodes(Input({ label: 'Código', palette, error: 'Inválido' }));
  assert.ok(error.some(n => n.type === 'View' && flatten(n.props.style).borderColor === globalColors.semantic.danger));
});

test('R04: três segmentos acompanham cada etapa sem barra redundante', () => {
  const h = createHarness('screens/profile/ProfileQuestionnaireScreen.js', { fields: ['setCurrentStepIndex'] });
  for (let step = 0; step < 3; step++) {
    h.act(c => c.setCurrentStepIndex(step));
    const segments = h.nodes.filter(n => /^questionnaire-segment-[123]$/.test(n.props?.testID || ''));
    assert.equal(segments.length, 3);
    segments.forEach((segment, i) => assert.equal(flatten(segment.props.style).backgroundColor,
      i < step ? palette.primary : i === step ? palette.accent : palette.selected));
    const track = h.nodes.find(n => n.props?.testID === 'questionnaire-step-segments');
    assert.equal(track.props.children.length, 3);
    const progress = h.nodes.find(n => n.props?.testID === 'questionnaire-progress');
    assert.equal(progress.props.children.props.testID, 'questionnaire-step-segments');
  }
});

test('R04: ícone de estrela tem dez segmentos e fica oculto da acessibilidade', () => {
  const LineIcon = component('components/ui/LineIcon.js', 'LineIcon');
  const star = LineIcon({ name: 'star', color: palette.accent, size: 22 });
  assert.equal(star.props.accessibilityElementsHidden, true);
  const segments = nodes(star).filter(n => n.type === 'View' && n.props.style?.backgroundColor === palette.accent);
  assert.equal(segments.length, 10);
  assert.ok(segments.every(n => n.props.style.height === 1.8));
});

test('R04: tutorial mantém a estrela da paleta e o evento recente sinaliza avaliação pendente', () => {
  const user = { id: 'p1', name: 'Ana', hasCompletedQuestionnaire: true };
  const create = overview => createHarness('screens/home/HomeScreen.js', { authContext: { user, isAuthenticated: true }, props: { overview } });
  const empty = create({ status: 'empty', recent: null, pending: { status: 'none' }, retry() {} });
  const recent = { participationId: 'participation-1', event: { name: 'Evento' }, status: 'finished',
    joinedAt: '2026-11-08T13:00:00.000Z', evaluation: { eligible: true, submitted: false, pending: true } };
  const history = create({ status: 'history', recent, pending: { status: 'single', item: recent, count: 1 }, retry() {} });
  try {
    const tutorial = empty.nodes.find(n => n.props?.testID === 'home-first-access');
    assert.ok(tutorial);
    assert.ok(nodes(tutorial).some(n => n.props?.name === 'star' && n.props?.color === palette.accent));

    const eventCard = history.nodes.find(n => n.props?.testID === 'home-recent-event-card');
    assert.ok(eventCard);
    const cardNodes = nodes(eventCard);
    const pendingBadge = cardNodes.find(n => n.props?.label === 'AVALIAÇÃO PENDENTE');
    assert.ok(pendingBadge);
    assert.equal(pendingBadge.props.variant, 'warning');
    assert.equal(pendingBadge.props.palette?.primary, palette.primary);
    assert.ok(cardNodes.some(n => n.type === 'Text' && textOf(n) === 'AVALIAÇÃO PENDENTE'));
    assert.ok(!cardNodes.some(n => n.props?.name === 'star' || ['★', '☆'].includes(textOf(n))));
    assert.ok(!history.nodes.some(n => n.props?.testID === 'home-pending-evaluation-card'));

    for (const h of [empty, history]) {
      assert.ok(h.nodes.some(n => n.props?.title === 'Entrar em um evento' && n.props?.palette?.primary === palette.primary));
    }
  } finally {
    empty.unmount();
    history.unmount();
  }
});
