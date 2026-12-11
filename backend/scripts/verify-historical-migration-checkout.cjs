'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const suffixes = [
  ['0010_admin_totp_enrollment', 1796385600000, '3f542cdd876994d500b8f8d99fdbf1f915286d855ff9311c66e47c12f1b1242f'],
  ['0011_push_installations', 1796385600001, 'a20bb7716ffd27d96cd12078350adc219a0b1b0c5273763490c7da1046397790'],
  ['0012_queue_recent_results_index', 1796385600002, 'ba756acc766973c514e5aea61294f1a22cdd0db8c7c7aaea9ded8ab0a796fd60'],
  ['0013_event_presentation', 1796385600003, 'e23e226f7b113a4309f7ebea1bd5eb144d797d15086a9a164b34f0d1d7dd50c2'],
  ['0014_template_default_stations', 1796385600004, '6b1446abc4dffe339fc324186d38d44890d3894de0a91d17e9b3ea7c32aa9739'],
];
const sha = value => createHash('sha256').update(value).digest('hex');
const canonicalSha = bytes => sha(bytes.toString('utf8').replace(/\r\n/g, '\n'));

function verifyHistoricalMigrationCheckout(folder, historicalTags) {
  const journal = JSON.parse(readFileSync(join(folder, 'meta', '_journal.json'), 'utf8'));
  const tags = [...historicalTags, ...suffixes.map(([tag]) => tag)];
  if (historicalTags.length !== 9 || journal.version !== '7' || journal.dialect !== 'postgresql'
      || !Array.isArray(journal.entries) || journal.entries.length !== tags.length
      || !journal.entries.every((entry, idx) => entry.tag === tags[idx] && entry.idx === idx
        && entry.version === '7' && entry.breakpoints === true && Number.isSafeInteger(entry.when)
        && (idx === 0 || entry.when > journal.entries[idx - 1].when))) {
    throw new Error('Journal incompatível.');
  }

  // Authenticate checkout content using LF hashes. The database comparison uses the SQL bytes.
  const journalPrefix = journal.entries.slice(0, 12).map(({ idx, version, when, tag, breakpoints }) =>
    [idx, version, when, tag, breakpoints]);
  const sql = tags.map(tag => readFileSync(join(folder, tag + '.sql')));
  if (sha(JSON.stringify(journalPrefix)) !== 'f9a253ec8e04064b354ce6057a293dfab8f07295fcc65a1bf77beb36229ffb4e'
      || sha(sql.slice(0, 9).map(canonicalSha).join('\n')) !== '2b898efe1bc9759bd552721dfbc778ed3b21d197d41dec0b85d4c49dd6612508') {
    throw new Error('Prefixo histórico do checkout divergente.');
  }
  for (const [index, [tag, when, hash]] of suffixes.entries()) {
    const position = historicalTags.length + index;
    if (journal.entries[position].when !== when || canonicalSha(sql[position]) !== hash) {
      throw new Error('Sufixo do checkout não aprovado: ' + tag);
    }
  }

  const previous = readFileSync(join(folder, 'meta', '0011_snapshot.json'));
  const current = readFileSync(join(folder, 'meta', '0013_snapshot.json'));
  const next = readFileSync(join(folder, 'meta', '0014_snapshot.json'));
  if (canonicalSha(previous) !== 'df322a49913d017b016ad70064e58f5bf972d7bf0731afe1e0c23914dbf36325'
      || canonicalSha(current) !== 'e9462220d4b8cbc2b95fddcc75958b83139f012b8fb495eb4ecdfdc27691d540'
      || canonicalSha(next) !== 'e0273c8075942fe2c5f75cc817647cc1dcec35686bec8d0d2a7383a6083e52c8'
      || JSON.parse(current.toString('utf8')).prevId !== JSON.parse(previous.toString('utf8')).id
      || JSON.parse(next.toString('utf8')).prevId !== JSON.parse(current.toString('utf8')).id) {
    throw new Error('Snapshots de 0012–0014 divergentes.');
  }

  return journal.entries.slice(0, historicalTags.length).map((entry, idx) =>
    ({ when: String(entry.when), hash: sha(sql[idx]) }));
}

module.exports = { verifyHistoricalMigrationCheckout };
