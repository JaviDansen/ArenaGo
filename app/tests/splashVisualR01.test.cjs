const test = require('node:test');
const assert = require('node:assert/strict');
const { React, Renderer, createClock, loadWithClock, createAnimated, deferred } = require('./helpers/visualR01Harness.cjs');

async function rig({ ready = true, preference = Promise.resolve(false), layoutDelay = 0 } = {}) {
  const clock = createClock(), calls = [], events = [];
  const Animated = createAnimated(clock, calls);
  const { default: Splash } = loadWithClock('screens/splash/AnimatedSplashScreen.js', name => {
    if (name === 'react') return React;
    if (name === 'react-native') return { Animated, AccessibilityInfo: { isReduceMotionEnabled: () => preference },
      Easing: { out: x => x, cubic: x => x, quad: x => x }, Image: 'Image', View: 'View',
      StyleSheet: { create: x => x, absoluteFillObject: {} } };
    if (name === '../../services/splashScreenService') return {
      hideNativeSplashAsync: async () => events.push('native'), markSplashCompleted: () => events.push('completed'),
    };
    if (name === '../../assets/images/logo-arenago.png') return { uri: 'logo' };
    return require(name);
  }, clock);
  let tree;
  const props = { isReady: ready, onDismissStart: () => events.push('start'), onDismiss: () => events.push('dismiss') };
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(Splash, props)); });
  if (layoutDelay) await clock.advance(layoutDelay);
  await Renderer.act(async () => tree.root.findByProps({ testID: 'animated-splash-screen' }).props.onLayout({
    nativeEvent: { layout: { width: 390, height: 844 } },
  }));
  return { clock, calls, events,
    update: async extra => { Object.assign(props, extra); await Renderer.act(async () => tree.update(React.createElement(Splash, props))); },
    dispose: async () => { await Renderer.act(async () => tree.unmount()); },
  };
}

test('R01 splash: ready application uses the approved 1600 ms sequence and dismisses once', async () => {
  const h = await rig();
  try {
    assert.ok(h.calls.some(x => x.value.value === 0.65 && x.config.toValue === 1.1 && x.config.duration === 900));
    await h.clock.advance(1200);
    assert.ok(h.calls.some(x => x.config.toValue === 1 && x.config.duration === 300));
    assert.ok(!h.events.includes('start'));
    await h.clock.advance(100); assert.ok(h.events.includes('start'));
    await h.clock.advance(300); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
    await h.clock.advance(7000); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
  } finally { await h.dispose(); }
});

test('R01 splash: slow initialization retains the baseline safety deadline', async () => {
  const h = await rig({ ready: false });
  try {
    await h.clock.advance(4800); assert.ok(!h.events.includes('start'));
    await h.clock.advance(200); assert.ok(h.events.includes('start'));
    await h.clock.advance(300); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
  } finally { await h.dispose(); }
});

test('R01 splash: readiness after the animation dismisses immediately without an artificial hold', async () => {
  const h = await rig({ ready: false });
  try {
    await h.clock.advance(1700); assert.ok(!h.events.includes('start'));
    await h.update({ isReady: true }); assert.ok(h.events.includes('start'));
    await h.clock.advance(300); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
  } finally { await h.dispose(); }
});

test('R01 splash: custom initialization budget is anchored to the former minimum, including reduced motion', async () => {
  for (const reduced of [false, true]) {
    const h = await rig({ ready: false, preference: Promise.resolve(reduced) });
    try {
      await h.update({ maxWaitMs: 200 });
      await h.clock.advance(2399); assert.ok(!h.events.includes('start'));
      await h.clock.advance(1); assert.equal(h.events.filter(x => x === 'start').length, 1);
      await h.clock.advance(300); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
    } finally { await h.dispose(); }
  }
});

test('R01 splash: initialization grace starts at preparation, not at mount or the shorter animation', async () => {
  const h = await rig({ ready: false, layoutDelay: 100 });
  try {
    await h.update({ maxWaitMs: 200 });
    await h.clock.advance(2399); assert.ok(!h.events.includes('start'));
    await h.clock.advance(1); assert.equal(h.events.filter(x => x === 'start').length, 1);
  } finally { await h.dispose(); }
});

test('R01 splash: pending, rejected and reduced preferences use a bounded conservative fade', async () => {
  for (const mode of ['pending', 'rejected', 'reduced']) {
    const d = deferred();
    const h = await rig({ preference: mode === 'reduced' ? Promise.resolve(true) : d.promise });
    try {
      if (mode === 'rejected') await Renderer.act(async () => d.reject(new Error('native failure')));
      await h.clock.advance(150);
      assert.ok(!h.calls.some(x => x.config.toValue === 1.1));
      await h.clock.advance(200);
      if (mode !== 'reduced') await Renderer.act(async () => d.resolve(false));
      assert.ok(!h.calls.some(x => x.config.toValue === 1.1), 'late preference cannot restart the entrance');
      await h.clock.advance(400); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
    } finally { await h.dispose(); }
  }
});

test('R01 splash: stopping the entrance and unmounting cancel callbacks and timers', async () => {
  const d = deferred();
  const pending = await rig({ preference: d.promise });
  await pending.dispose();
  await Renderer.act(async () => d.resolve(false));
  await pending.clock.advance(6000);
  assert.ok(!pending.events.includes('dismiss')); assert.equal(pending.clock.size, 0);
  const h = await rig();
  await h.clock.advance(400); await h.dispose(); await h.clock.advance(6000);
  assert.ok(!h.events.includes('start')); assert.equal(h.clock.size, 0);
});

test('R01 splash: interrupted entrance does not complete the replacement prematurely', async () => {
  const h = await rig();
  try {
    await h.clock.advance(400);
    await h.update({ animationDurationMs: 1200 });
    // An explicit accessibility preference change interrupts the normal motion.
    await h.update({ reduceMotion: true });
    assert.ok(!h.events.includes('start'));
    await h.clock.advance(199); assert.ok(!h.events.includes('start'));
    await h.clock.advance(101); assert.equal(h.events.filter(x => x === 'start').length, 1);
    await h.clock.advance(300); assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
  } finally { await h.dispose(); }
});

for (const reduced of [false, true]) {
  for (const mode of ['normal', 'interrupted', 'missing', 'late', 'race', 'unmount']) {
    test(`R02 splash: exit ${mode}, reduced motion ${reduced}`, async () => {
      const h = await rig({ preference: Promise.resolve(reduced) });
      let disposed = false;
      try {
        await h.clock.advance(reduced ? 300 : 1300);
        const fade = h.calls.find(call => call.config.toValue === 0);
        assert.ok(fade, 'exit really started');
        if (['missing', 'late', 'race'].includes(mode)) fade.silence();
        if (mode === 'interrupted') await Renderer.act(async () => fade.animation.stop());
        if (mode === 'unmount') {
          await h.dispose(); disposed = true;
          await Renderer.act(async () => fade.deliver(true));
          await h.clock.advance(6000);
          assert.equal(h.events.filter(x => x === 'dismiss').length, 0);
        } else {
          if (mode === 'race') h.clock.setTimeout(() => fade.deliver(true), 350);
          await h.clock.advance(350);
          assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
          assert.equal(h.events.filter(x => x === 'completed').length, 1);
          if (mode === 'late') await Renderer.act(async () => fade.deliver(true));
          await h.clock.advance(6000);
          assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
          assert.equal(h.events.filter(x => x === 'start').length, 1);
        }
        assert.equal(h.clock.size, 0, 'all controlled timers released');
      } finally { if (!disposed) await h.dispose(); }
    });
  }
}

test('R02 splash: absolute safety during an existing silent exit cannot block completion', async () => {
  const h = await rig({ ready: false });
  try {
    await h.clock.advance(4900);
    await h.update({ isReady: true });
    const fade = h.calls.find(call => call.config.toValue === 0);
    fade.silence();
    await h.clock.advance(100);
    assert.equal(h.events.filter(x => x === 'start').length, 1);
    assert.ok(!h.events.includes('dismiss'), 'normal fade budget is preserved');
    await h.clock.advance(250);
    assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
    assert.equal(h.clock.size, 0);
  } finally { await h.dispose(); }
});

test('R02 splash: silent driver with slow initialization completes by the absolute 5350 ms cap', async () => {
  const h = await rig({ ready: false });
  try {
    await h.clock.advance(5000);
    h.calls.find(call => call.config.toValue === 0).silence();
    await h.clock.advance(349); assert.ok(!h.events.includes('dismiss'));
    await h.clock.advance(1);
    assert.equal(h.events.filter(x => x === 'dismiss').length, 1);
    assert.equal(h.clock.size, 0);
  } finally { await h.dispose(); }
});
