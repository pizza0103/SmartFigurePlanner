import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit, buildIndex, lookup, validGTIN, reviewAxes } from './catalog.mjs';
import { relation, footprint } from './geometry.mjs';

const manifest = JSON.parse(readFileSync(new URL('manifest.json', import.meta.url)));
const { products } = manifest;
const item = id => products.find(p => p.id === id);

test('frozen cohort with separate evidence levels', () => {
  const { all, byCategory } = audit(manifest);
  assert.deepEqual(all.officialWHD, [20, 26, 12]);
  assert.deepEqual(all.shelfCandidateWHD, [8, 17, 12]);
  assert.equal(all.completeShelfCandidates, 8);
  assert.equal(all.packageTriples, 5);
  assert.deepEqual(all.physicallyVerifiedWHD, [0, 0, 0]);
  assert.equal(all.authorizedPhotos, 0);
  assert.equal(byCategory.gashapon.exactCodes, 0);
  assert.equal(all.exactCodes, 24);
});

test('reject duplicates, invalid evidence and unexpected media', () => {
  for (const edit of [
    p => p[1].id = 'F01', p => p[1].sku = p[0].sku,
    p => p[1].officialMm[0] = 0, p => p[0].verifiedMm[0] = 260,
    p => p[0].photo = 'anything', p => p[0].source = 'file:///example',
    p => p[0].sku = '1234567890123', p => p[0].category = 'gashapon'
  ]) {
    const bad = structuredClone(manifest);
    edit(bad.products);
    assert.throws(() => audit(bad));
  }
});

test('conflicts, unordered triples and packages do not fill axes', () => {
  assert.deepEqual(reviewAxes(item('A01')), [null, 120, 30]);
  assert.deepEqual(reviewAxes(item('A02')), [null, 120, 30]);
  assert.deepEqual(reviewAxes(item('A03')), [75, 120, 30]);
  assert.deepEqual(reviewAxes(item('F05')), [null, 230, null]);
  assert.deepEqual(reviewAxes(item('G08')), [null, 52, null]);
  for (const p of products.filter(p => ['keyring', 'gashapon'].includes(p.category) && p.id !== 'G08'))
    assert.deepEqual(reviewAxes(p), [null, null, null]);
});

test('only exact strings give suggestions, lookup has no writes', () => {
  const snapshot = JSON.stringify(products);
  const index = buildIndex(products);
  assert.equal(validGTIN('4549970244862'), true);
  for (const q of ['4549970244863', '4549970258517', null, 4549970244862, '', '601137891'])
    assert.deepEqual(lookup(index, q), { state: 'manual' });
  assert.deepEqual(lookup(index, '4549970244862'), { state: 'review', id: 'A01' });
  assert.throws(() => buildIndex([...products, item('A01')]));
  assert.equal(JSON.stringify(products), snapshot);
});

test('analytic footprint cases in mm', () => {
  assert.deepEqual(footprint([80, 120, 30], 0), [80, 30]);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
  const [w,d] = footprint([80, 120, 30], 90);
  near(w, 30); near(d, 80);
  for (const extent of footprint([80, 120, 30], 45)) near(extent, 110 / Math.SQRT2);
});

test('contact, overlap, separating axes, vertical intervals and bounds', () => {
  const a = { whd: [80, 120, 30], x: 0, z: 0, yaw: 0, y: 0 };
  assert.equal(relation(a, { ...a, x: 80 }), 'clear');
  assert.equal(relation(a, { ...a, x: 79 }), 'overlap');
  assert.equal(relation(a, { ...a, y: 120 }), 'clear');
  assert.equal(relation(a, { ...a, y: 119 }), 'overlap');
  assert.equal(relation({ ...a, x: 460 }), 'clear');
  assert.equal(relation({ ...a, x: 461 }), 'outside');
  assert.equal(relation({ ...a, y: 381 }), 'outside');
  assert.equal(relation({ ...a, whd: [80, null, 30] }), 'unknown');
  assert.equal(relation(a, { ...a, whd: [80, 120, 0] }), 'unknown');
  const rotated = { ...a, yaw: 45 };
  assert.equal(relation(rotated, { ...rotated, x: 25, z: 25 }), 'clear');
  assert.equal(relation(rotated, { ...rotated, x: 20, z: 20 }), 'overlap');
});
