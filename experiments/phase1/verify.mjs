// Verify checked-in evidence without a browser or network. Timings are observational.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { audit, reviewAxes } from './catalog.mjs';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const data = read('manifest.json');
const m = JSON.parse(data);
const a = JSON.parse(read('results/audit.json'));
const r = JSON.parse(read('results/render.json'));
assert.equal(a.sha256LF, createHash('sha256').update(data).digest('hex'));
assert.equal(m.snapshot, a.snapshot);
assert.equal(m.snapshot, r.snapshot);
assert.deepEqual(a.evidence, audit(m));
assert.equal(a.apiSpend, 0);
assert.equal(a.items.length, 32);
for (const [i, p] of m.products.entries()) {
  const row = a.items[i];
  assert.equal(row.id, p.id);
  assert.deepEqual(row.shelfCandidateMm, reviewAxes(p));
  assert.equal(row.recognition, p.sku ? 'BLOCKED' : 'UNSUPPORTED');
  assert.equal(row.lookup, p.sku ? 'review' : 'UNSUPPORTED');
}
assert.equal(a.recognition.methods.length, 3);
for (const method of a.recognition.methods) {
  assert.equal(method.status, 'BLOCKED');
  assert.equal(method.requests, 0);
  assert.equal(method.top1, null);
  assert.equal(method.top3, null);
}
const control = a.typedCodeControl;
assert.equal(control.knownRoutedToReview, 24);
assert.equal(control.unknownRoutedToManual, 2);
assert.equal(control.changedManifest, false);
assert.equal(control.microsecondsPerQuery.n, 50);
assert.equal(r.pageErrors, 0);
assert.equal(r.photoTrial, 'BLOCKED');
assert.deepEqual(r.sourceIds, m.products.filter(p => reviewAxes(p).every(Boolean)).map(p => p.id));
assert.deepEqual(r.results.map(x => x.mode), ['box', 'plane', 'mesh']);
assert.deepEqual(r.angles, [0,45,90]);
for (const row of r.results) {
  assert.equal(row.synchronizedFrameMs.n, 180);
  assert.ok(row.synchronizedFrameMs.median > 0);
  assert.ok(row.synchronizedFrameMs.median <= row.synchronizedFrameMs.p95);
  assert.equal(row.checks.cases, 240);
  assert.equal(row.checks.unknown, 48);
  assert.deepEqual(row.checks.outcomes, { clear: 96, overlap: 48, outside: 96 });
  assert.ok(row.checks.maxMmError < 1e-6);
  assert.ok(row.visiblePixels[0] > 0);
  assert.equal(row.visiblePixels[2] === 0, row.mode === 'plane');
}
console.log('Evidence consistent:', m.snapshot, m.products.length, 'products,', r.results.length, 'modes');
