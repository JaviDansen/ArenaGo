const { loadModule } = require('./questionnaireHarness.cjs');

function loadStaffLiveScreen(React, jsx, native, liveUI) {
  return loadModule('screens/staff/components/StaffLiveScreen.js', name => {
    if (name === 'react') return React;
    if (name === 'react/jsx-runtime') return jsx;
    if (name === 'react-native') return { ...native, RefreshControl: 'RefreshControl', Image: 'Image' };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (name.endsWith('/AdminLiveUI')) return liveUI;
    if (name.endsWith('.png')) return { uri: name };
    return require(name);
  }).exports.default;
}

module.exports = { loadStaffLiveScreen };
