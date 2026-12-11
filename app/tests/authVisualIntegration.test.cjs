const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createHarness, createParticipantThemeStub, createParticipantUiStubs, loadModule, nodes, textOf,
} = require('./helpers/questionnaireHarness.cjs');

test('auth and questionnaire screens use the intended shared and welcome backgrounds', () => {
  const screens = [
    ['screens/auth/WelcomeScreen.js', 'welcome-background', 'welcome-art.png'],
    ['screens/auth/LoginScreen.js', 'login-background', 'welcome-art.png'],
    ['screens/auth/RegisterScreen.js', 'register-background', 'shared-background.png'],
    ['screens/auth/ForgotPasswordScreen.js', 'forgot-password-background', 'shared-background.png'],
    ['screens/profile/ProfileQuestionnaireScreen.js', 'questionnaire-background', 'shared-background.png'],
  ];
  for (const [screen, testID, asset] of screens) {
    const h = createHarness(screen);
    const background = h.nodes.find((node) => node.type === 'Image' && node.props?.testID === `${testID}-image`);
    assert.ok(background, `${screen}: background image`);
    assert.ok(background.props.source?.uri?.endsWith(`/${asset}`), `${screen}: ${asset}`);
  }

  const edit = createHarness('screens/profile/ProfileQuestionnaireScreen.js', {
    props: { route: { params: { mode: 'edit' } } },
    authContext: { isAuthenticated: false },
  });
  assert.ok(edit.nodes.some((node) => node.props?.testID === 'questionnaire-background'));
  assert.ok(edit.nodes.some((node) => node.props?.accessibilityRole === 'alert'));
});

test('welcome presents the participant brand and preserves both entry actions', () => {
  const h = createHarness('screens/auth/WelcomeScreen.js');
  assert.ok(h.nodes.some((node) => node.type === 'Image'
    && node.props?.source?.uri?.endsWith('/logo-arenago.png')
    && node.props?.accessibilityLabel === 'ArenaGO'));
  assert.ok(h.nodes.some((node) => node.type === 'Text'
    && textOf(node).includes('Sua próxima experiência começa aqui.')));
  assert.ok(h.nodes.some((node) => node.type === 'Text'
    && textOf(node).includes('Participe de eventos, acompanhe suas filas em tempo real')));
  h.act(() => h.press('Criar minha conta'));
  h.act(() => h.press('Já possuo uma conta'));
  assert.deepEqual(h.navigationCalls.filter((call) => call.type === 'navigate').map((call) => call.name),
    ['Register', 'Login']);
});

test('login usa overlay leve e gradiente local, preservando teclado via insets nativos apenas no iOS', () => {
  const login = createHarness('screens/auth/LoginScreen.js');
  const overlay = login.nodes.find(node => node.props?.testID === 'login-background-overlay-top');
  assert.equal(overlay.props.style[1].backgroundColor, '#000000');
  assert.equal(overlay.props.style[1].opacity, 0.12);
  assert.equal(overlay.props.pointerEvents, 'none');
  const frame = login.nodes.find(node => node.props?.testID === 'login-background-artwork-frame');
  assert.equal(frame.props.style.top, '34%');
  assert.equal(frame.props.style.right, 0);
  assert.equal(frame.props.style.height, '100%');
  assert.equal(frame.props.style.maxWidth, 560);
  const scrim = login.nodes.find(node => node.props?.testID === 'login-background-form-scrim');
  assert.equal(scrim.props.pointerEvents, 'none');
  const opacities = Array.from(scrim.props.children, band => band.props.style[1].opacity);
  assert.equal(opacities[0], 0.38);
  assert.equal(opacities.at(-1), 0);
  assert.ok(opacities.every((opacity, index) => opacity >= 0 && opacity <= 0.38
    && (index === 0 || opacity <= opacities[index - 1])));
  const welcome = createHarness('screens/auth/WelcomeScreen.js');
  assert.ok(!welcome.nodes.some(node => node.props?.testID === 'welcome-background-artwork-frame'
    || node.props?.testID === 'welcome-background-form-scrim'));
  assert.equal(welcome.nodes.find(node => node.props?.testID === 'welcome-background-overlay-top').props.style[1].opacity, 0);
  const loginScroll = login.nodes.find(node => node.type === 'ScrollView');
  assert.equal(loginScroll.props.contentContainerStyle.maxWidth, 480);
  assert.equal(loginScroll.props.contentContainerStyle.alignSelf, 'center');
  for (const screen of ['Login', 'Register']) {
    for (const platform of ['ios', 'android', 'web']) {
      const { nodes: rendered } = createHarness(`screens/auth/${screen}Screen.js`, { platform });
      const scroll = rendered.find(node => node.type === 'ScrollView');
      assert.equal(scroll.props.automaticallyAdjustKeyboardInsets, platform === 'ios');
      assert.equal(scroll.props.keyboardShouldPersistTaps, 'handled');
      assert.ok(!rendered.some(node => node.type === 'KeyboardAvoidingView'));
    }
  }
});

test('participant background stays visible through the bottom while welcome keeps its own shading', () => {
  for (const [screen, id] of [
    ['screens/auth/LoginScreen.js', 'login-background'],
    ['screens/auth/RegisterScreen.js', 'register-background'],
    ['screens/auth/ForgotPasswordScreen.js', 'forgot-password-background'],
    ['screens/profile/ProfileQuestionnaireScreen.js', 'questionnaire-background'],
  ]) {
    const h = createHarness(screen);
    const image = h.nodes.find((node) => node.props?.testID === `${id}-image`);
    const bottom = h.nodes.find((node) => node.props?.testID === `${id}-overlay-bottom-end`);
    assert.equal(image.props.resizeMode, 'cover');
    assert.equal(image.props.style[1].opacity, 1);
    assert.equal(bottom.props.style[1].opacity, 0);
  }
  const welcome = createHarness('screens/auth/WelcomeScreen.js');
  const bottom = welcome.nodes.find((node) => node.props?.testID === 'welcome-background-overlay-bottom-end');
  assert.equal(bottom.props.style[1].opacity, 0.55);
});

test('login and registration password controls preserve the entered values', () => {
  for (const [screen, inputId] of [
    ['screens/auth/LoginScreen.js', 'login-password-input'],
    ['screens/auth/RegisterScreen.js', 'register-password-input'],
  ]) {
    const h = createHarness(screen);
    const input = () => h.nodes.find((node) => node.type === 'TextInput' && node.props?.testID === inputId);
    assert.ok(input(), `${screen}: password input`);
    h.act(() => input().props.onChangeText('SenhaSegura123'));
    assert.equal(input().props.secureTextEntry, true);
    h.act(() => h.press('Mostrar senha'));
    assert.equal(input().props.secureTextEntry, false);
    assert.equal(input().props.value, 'SenhaSegura123');
    h.act(() => h.press('Ocultar senha'));
    assert.equal(input().props.secureTextEntry, true);
    h.act(() => h.press('Mostrar senha'));
    h.setFocused(false);
    assert.equal(input().props.secureTextEntry, true, `${screen}: password is hidden on blur`);
  }
});

test('password recovery accepts an email and exposes the real recovery action', () => {
  const h = createHarness('screens/auth/ForgotPasswordScreen.js');
  const input = () => h.nodes.find((node) => node.type === 'TextInput'
    && node.props?.testID === 'forgot-password-email-input');
  const submit = () => h.nodes.find((node) => node.type === 'Pressable'
    && node.props?.testID === 'forgot-password-submit-button');
  assert.ok(input());
  h.act(() => input().props.onChangeText('pessoa@example.com'));
  assert.equal(input().props.value, 'pessoa@example.com');
  assert.equal(submit().props.disabled, false);
  assert.equal(typeof submit().props.onPress, 'function');
  assert.ok(h.nodes.some(node => textOf(node) === 'Já tenho um código'));
  assert.ok(h.nodes.some((node) => node.type === 'Pressable'
    && node.props?.testID === 'forgot-password-return-button' && !node.props.disabled));
});

test('authentication headers share a centered logo and preserve the back action', () => {
  for (const [screen, id] of [
    ['LoginScreen', 'login-header'],
    ['RegisterScreen', 'register-header'],
    ['ForgotPasswordScreen', 'forgot-password-header'],
  ]) {
    const h = createHarness(`screens/auth/${screen}.js`);
    assert.ok(h.nodes.some((node) => node.props?.testID === `${id.replace('-header', '-background')}-logo-scrim`));
    const logo = h.nodes.find((node) => node.type === 'Image' && node.props?.testID === `${id}-logo`);
    const overlay = h.nodes.find((node) => node.type === 'View' && node.props?.testID === `${id}-logo-container`);
    assert.ok(logo?.props.source?.uri?.endsWith('/logo-arenago.png'));
    assert.equal(logo.props.resizeMode, 'contain');
    assert.equal(overlay.props.style.position, 'absolute');
    assert.equal(overlay.props.style.left, 0);
    assert.equal(overlay.props.style.right, 0);
    assert.equal(overlay.props.pointerEvents, 'none');
    h.act(() => h.press('Voltar'));
    assert.ok(h.navigationCalls.some((call) => call.type === 'back'));
  }
});

test('unavailable real evaluation keeps its message on the participant background', () => {
  let submissions = 0;
  const screen = loadModule('screens/participation/RealEvaluationScreen.js', (name) => {
    if (name === 'react') return {
      useCallback: (fn) => fn,
      useContext: () => ({ refreshParticipation: async () => {} }),
      useEffect: () => {},
      useMemo: (fn) => fn(),
      useRef: (value) => ({ current: value }),
      useState: (value) => [value, () => {}],
    };
    if (name === 'react-native') return {
      StyleSheet: { create: (styles) => styles }, Text: 'Text', View: 'View',
    };
    if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
    if (name === 'expo-crypto') return { randomUUID: () => 'test-key' };
    if (name === '../../components/ui') return createParticipantUiStubs();
    if (name === '../../theme') return createParticipantThemeStub();
    if (name === '../../context/AuthContext') return { useAuth: () => ({ isAuthenticated: false }) };
    if (name === '../../context/ParticipationContext') return { ParticipationContext: {} };
    if (name === '../../services/participationHistoryService') return { validateHistoryItem: () => false };
    if (name === '../../services/participationActionService') return {
      createParticipationActionCoordinator: () => ({ submit: () => { submissions += 1; } }),
      describeParticipationActionError: () => 'Erro',
    };
    if (name === './EvaluationScreen') return { __esModule: true, default: 'EvaluationScreen' };
    return require(name);
  }).exports.default;

  const rendered = nodes(screen({ navigation: {}, route: { params: {} } }));
  assert.ok(rendered.some((node) => node.props?.testID === 'evaluation-unavailable-background'));
  assert.ok(rendered.some((node) => node.type === 'Text'
    && textOf(node).includes('A avaliação não está disponível para esta participação.')));
  assert.equal(submissions, 0);
});
