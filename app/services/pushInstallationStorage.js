import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

// Serialização compartilhada também entre remontagens/Strict Mode do provider.
let serial = Promise.resolve();

/** Prova aleatória da instalação no armazenamento seguro; nunca é exibida ou logada. */
export function createPushInstallationStorage({ secureStore = SecureStore, crypto = Crypto } = {}) {
  const run = job => {
    const next = serial.then(job, job); serial = next.catch(() => {}); return next;
  };
  return {
    prepare({ token, projectId, platform, userId, sessionId }) {
      return run(async () => {
        const raw = await secureStore.getItemAsync('arenago.push.installation');
        let record = raw ? JSON.parse(raw) : null;
        if (!record) {
          const bytes = await crypto.getRandomBytesAsync(32);
          record = { id: crypto.randomUUID(), secret: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''), revision: 0 };
        }
        if (!/^[a-f0-9]{64}$/.test(record.secret) || !/^[0-9a-f-]{36}$/i.test(record.id)
            || !Number.isSafeInteger(record.revision) || record.revision < 0) throw new Error('PUSH_STORAGE_INVALID');
        const tokenHash = await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, token);
        const fingerprint = JSON.stringify([userId, sessionId, projectId, platform, tokenHash]);
        // Resultado desconhecido reapresenta a mesma revisão; token/conta/sessão novos avançam.
        if (record.pending && record.fingerprint === fingerprint) return record;
        record = { ...record, revision: record.revision + 1, fingerprint, pending: true };
        if (!Number.isSafeInteger(record.revision)) throw new Error('PUSH_REVISION_EXHAUSTED');
        await secureStore.setItemAsync('arenago.push.installation', JSON.stringify(record));
        return record;
      });
    },
    confirm(revision) {
      return run(async () => {
        const raw = await secureStore.getItemAsync('arenago.push.installation');
        if (!raw) return;
        const record = JSON.parse(raw);
        if (record.revision === revision) await secureStore.setItemAsync('arenago.push.installation',
          JSON.stringify({ ...record, pending: false }));
      });
    },
    async wasAsked() { return (await secureStore.getItemAsync('arenago.push.asked')) === 'yes'; },
    async markAsked() { await secureStore.setItemAsync('arenago.push.asked', 'yes'); },
  };
}
