const path = require('node:path');
const crypto = require('node:crypto');
const { loadModule } = require('./questionnaireHarness.cjs');
const root = path.resolve(__dirname, '../..');
function services(overrides = {}) {
  const cache = new Map(), secureValues = new Map();
  const native = { Platform: { OS: 'android' }, AppState: { currentState: 'active' },
    Vibration: { vibrate() {} }, Alert: { alert() {} } };
  const secureStore = { getItemAsync: async k => secureValues.get(k) ?? null,
    setItemAsync: async (k,v) => { secureValues.set(k,v); }, deleteItemAsync: async k => { secureValues.delete(k); } };
  const expoCrypto = { randomUUID: crypto.randomUUID, getRandomBytesAsync: async n => crypto.randomBytes(n),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_,v) => crypto.createHash('sha256').update(v).digest('hex') };
  function load(relative) {
    relative = relative.replaceAll('\\','/');
    if (cache.has(relative)) return cache.get(relative);
    const result = loadModule(relative, id => {
      if (Object.hasOwn(overrides,id)) return overrides[id];
      if (id === 'react-native') return native;
      if (id === 'expo-secure-store') return secureStore;
      if (id === 'expo-crypto') return expoCrypto;
      if (id.startsWith('.')) {
        const target = path.relative(root,path.resolve(root,path.dirname(relative),id));
        return load(path.extname(target) ? target : target+'.js');
      }
      return require(id);
    }).exports;
    cache.set(relative,result); return result;
  }
  return { load, native, secureStore, expoCrypto };
}
const U = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const deferred = () => { let resolve,reject; const promise=new Promise((a,b)=>{resolve=a;reject=b;}); return {promise,resolve,reject}; };
module.exports = { services, U, deferred };
