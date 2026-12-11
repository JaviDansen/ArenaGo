const path = require('node:path');
const { createRequire } = require('node:module');
// Resolve ambos no mesmo ambiente QA, garantindo a mesma instância para os hooks.
const qaRequire = createRequire(path.resolve(__dirname, '../../../qa/regression/package.json'));
const React = qaRequire('react');
const Renderer = qaRequire('react-test-renderer');
const { loadModule } = require('./questionnaireHarness.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function createClock() {
  let now = 0, nextId = 0;
  const timers = new Map();
  class ClockDate extends Date { static now() { return now; } }
  const clock = {
    Date: ClockDate,
    setTimeout(fn, ms = 0) { const id = ++nextId; timers.set(id, { at: now + Math.max(0, ms), fn }); return id; },
    clearTimeout(id) { timers.delete(id); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const candidate = [...timers].filter(([, value]) => value.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!candidate) break;
        const [id, value] = candidate;
        timers.delete(id); now = value.at;
        await Renderer.act(async () => { value.fn(); });
      }
      now = end;
    },
    get size() { return timers.size; },
  };
  return clock;
}

function loadWithClock(file, resolver, clock) {
  const module = loadModule(file, resolver);
  Object.assign(module.context, { Date: clock.Date, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
  return module.exports;
}

function createAnimated(clock, calls) {
  const timing = (value, config) => {
    const call = { value, config };
    calls.push(call);
    let timer, callback, running = false;
    const animation = {
      start(cb) { running = true; callback = cb; timer = clock.setTimeout(() => {
        if (!running) return; running = false; value.setValue(config.toValue); cb?.({ finished: true });
      }, config.duration); },
      stop() { if (!running) return; running = false; clock.clearTimeout(timer); callback?.({ finished: false }); },
    };
    call.animation = animation;
    // Simula entrega nativa interrompida, ausente ou tardia sem executar animações reais.
    call.silence = () => { running = false; clock.clearTimeout(timer); };
    call.deliver = finished => callback?.({ finished });
    return animation;
  };
  const combine = (animations, sequential) => {
    let active = false, done = 0, callback;
    const finish = finished => { if (!active) return; active = false; callback?.({ finished }); };
    const next = result => {
      if (!active) return;
      if (!result.finished) { finish(false); return; }
      done += 1;
      if (done === animations.length) finish(true);
      else if (sequential) animations[done].start(next);
    };
    return {
      start(cb) { active = true; callback = cb; if (sequential) animations[0].start(next); else animations.forEach(a => a.start(next)); },
      stop() { finish(false); animations.forEach(a => a.stop()); },
    };
  };
  return {
    Value: function Value(initial) { this.value = initial; this.setValue = value => { this.value = value; }; },
    timing, parallel: items => combine(items, false), sequence: items => combine(items, true), View: 'AnimatedView',
  };
}
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
module.exports = { React, Renderer, createClock, loadWithClock, createAnimated, deferred };
