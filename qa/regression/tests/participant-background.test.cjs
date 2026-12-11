const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const Renderer = require('react-test-renderer');
const { AuthBackground, act } = require('../helpers/react-app.cjs');

test('welcome renders its registered exclusive asset and other presets render the shared image', async () => {
  for (const variant of ['welcome', 'login', 'register', 'forgotPassword']) {
    let tree;
    try {
      await act(async () => { tree = Renderer.create(React.createElement(AuthBackground, { variant })); });
      const image = tree.root.findByType('Image');
      assert.equal(image.props.source.uri, variant === 'welcome' ? 'fixture:welcome-art' : 'fixture:shared-background');
      assert.equal(image.props.resizeMode, 'cover');
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
});
