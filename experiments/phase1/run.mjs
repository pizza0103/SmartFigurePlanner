// Offline closed-list plumbing only. Never opens a photo, web page, database or model.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { audit, buildIndex, lookup, reviewAxes } from './catalog.mjs';
import { stats } from './stats.mjs';

const raw = readFileSync(new URL('manifest.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const sha256LF = createHash('sha256').update(raw).digest('hex');
assert.equal(sha256LF, 'ea7890336a10f1d687e0289ac82493d769f0762925d63f0b1c51c5e46610d58e');
const manifest = JSON.parse(raw);
const evidence = audit(manifest);
const { products, negativeControls, recognitionAllowlist } = manifest;
const index = buildIndex(products);
const cases = products.filter(p => p.sku).concat(negativeControls);
const checks = cases.map(({ sku, id }) => {
  const result = lookup(index, sku);
  assert.deepEqual(result, id ? { state: 'review', id } : { state: 'manual' });
  return result;
});

const loops = 500;
function batch() {
  let hits = 0;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < loops; i++)
    for (const p of cases) if (lookup(index, p.sku).state === 'review') hits++;
  const elapsedNs = Number(process.hrtime.bigint() - t0);
  assert.equal(hits, loops * index.size);
  return elapsedNs / (1000 * loops * cases.length);
}
for (let i = 0; i < 10; i++) batch();
const microsecondsPerQuery = stats(Array.from({ length: 50 }, batch));
assert.deepEqual(manifest, JSON.parse(raw));

const items = products.map(p => ({
  id: p.id, lookup: p.sku ? lookup(index, p.sku).state : 'UNSUPPORTED',
  recognition: p.sku ? 'BLOCKED' : 'UNSUPPORTED',
  shelfCandidateMm: reviewAxes(p)
}));
const recognition = {
  supportedWithRights: recognitionAllowlist, unsupportedNoIndividualCode: products.filter(p => !p.sku).length,
  blockedNoPhoto: index.size,
  methods: ['image', 'image+ocr', 'image+ocr/barcode+catalog'].map(method => ({
    method, status: 'BLOCKED', requests: 0, top1: null, top3: null, noMatchRate: null,
    dimensionAccuracy: null, dimensionCoverage: null, latencyMs: null, costPerRequest: null,
    confirmedRegistrations: 0, confirmationMs: null, manualFallbackRate: null
  }))
};
console.log(JSON.stringify({
  snapshot: manifest.snapshot, sha256LF, node: process.version, platform: process.platform,
  evidence, recognition, apiSpend: 0,
  typedCodeControl: {
    knownRoutedToReview: checks.filter(x => x.state === 'review').length,
    unknownRoutedToManual: checks.filter(x => x.state === 'manual').length,
    noCodeExcluded: products.length - index.size, changedManifest: false,
    warmupBatches: 10, queriesPerBatch: loops * cases.length, microsecondsPerQuery
  }, items
}, null, 2));
