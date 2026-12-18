import assert from 'node:assert/strict';

const categories = { F: 'figure', G: 'gashapon', A: 'acrylic_stand', K: 'keyring' };
const axes = [0, 1, 2];
const missing = [null, null, null];
const measurable = x => Number.isSafeInteger(x) && x > 0;

export function validGTIN(code) {
  if (typeof code !== 'string' || !/^\d{13}$/.test(code)) return false;
  return [...code].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

export function buildIndex(products) {
  const index = new Map();
  for (const p of products) {
    if (p.sku === null) continue;
    assert.ok(validGTIN(p.sku) && !index.has(p.sku));
    index.set(p.sku, p.id);
  }
  return index;
}

// No storage or confirmation operation. This is a typed-code control only.
export function lookup(index, code) {
  const id = validGTIN(code) && index.get(code);
  return id ? { state: 'review', id } : { state: 'manual' };
}

// An unlabeled triple can flag a discrepancy but can never assign an axis.
export function reviewAxes(p) {
  if (!['figure', 'acrylic_stand'].includes(p.category) && p.scope !== 'approx-zaku-subgroup-height') return [...missing];
  return p.officialMm.map((x, i) => measurable(x) && p.crossMm[i] === x &&
    (!p.unorderedMm || p.unorderedMm.includes(x)) ? x : null);
}

function summarize(rows) {
  const count = predicate => rows.filter(predicate).length;
  const coverage = read => axes.map(i => count(p => measurable(read(p)[i])));
  return {
    n: rows.length, exactCodes: count(p => p.sku !== null),
    officialWHD: coverage(p => p.officialMm),
    completeOfficial: count(p => p.officialMm.every(measurable)),
    agreeingWHD: coverage(p => p.officialMm.map((v, i) =>
      v === p.crossMm[i] && (!p.unorderedMm || p.unorderedMm.includes(v)) ? v : null)),
    shelfCandidateWHD: coverage(reviewAxes),
    completeShelfCandidates: count(p => reviewAxes(p).every(measurable)),
    physicallyVerifiedWHD: coverage(p => p.verifiedMm),
    packageTriples: count(p => p.packageAsListedMm !== null),
    authorizedPhotos: count(p => p.photo !== null)
  };
}

function publicURL(s) {
  const u = new URL(s);
  assert.ok(u.protocol === 'https:' && !u.username && !u.password && !u.hash);
  assert.ok([...u.searchParams.keys()].every(k => ['gcode', 'jan_cd'].includes(k)));
  return u.hostname;
}

export function audit(m) {
  const rows = m.products;
  assert.equal(m.snapshot, 'P1-02');
  assert.deepEqual(m.axes, ['width', 'height', 'depth']);
  assert.equal(m.units, 'mm');
  assert.deepEqual(m.recognitionAllowlist, []);
  assert.equal(rows.length, 32);
  assert.equal(new Set(rows.map(p => p.id)).size, 32);
  assert.equal(new Set(rows.map(p => p.source)).size, 32);
  assert.equal(new Set(rows.map(p => p.cross)).size, 32);
  const index = buildIndex(rows);
  assert.deepEqual([...index.values()], m.lookupCohort);
  assert.equal(m.negativeControls.length, 2);
  for (const c of m.negativeControls) {
    publicURL(c.source);
    assert.ok(validGTIN(c.sku) && !index.has(c.sku));
  }
  for (const p of rows) {
    assert.match(p.id, /^[FGAK]0[1-8]$/);
    assert.equal(p.category, categories[p.id[0]]);
    assert.ok(p.title && p.manufacturer && p.variant && p.scope);
    assert.notEqual(publicURL(p.source), publicURL(p.cross));
    assert.equal(p.photo, null);
    assert.equal(p.catalogImage, 'no-grant');
    assert.deepEqual(p.verifiedMm, missing);
    for (const t of [p.officialMm, p.crossMm]) {
      assert.equal(t.length, 3);
      assert.ok(t.every(x => x === null || measurable(x)));
    }
    for (const t of [p.packageAsListedMm, p.unorderedMm].filter(Boolean)) {
      assert.equal(t.length, 3);
      assert.ok(t.every(measurable));
    }
    if (p.unorderedMm) publicURL(p.unlabeledCheck);
    if (p.category === 'gashapon') {
      assert.equal(p.sku, null);
      assert.equal(p.skuKind, null);
      assert.ok(p.cross.endsWith('/' + p.retailerId));
      if (p.dimensionCross) publicURL(p.dimensionCross);
      const h = { 'approx-series-height-retailer-variant': 70, 'approx-zaku-subgroup-height': 52 };
      const expected = [null, h[p.scope] ?? null, null];
      assert.deepEqual(p.officialMm, expected);
      assert.deepEqual(p.crossMm, expected);
    } else {
      assert.equal(p.skuKind, 'GTIN-13');
      assert.ok(validGTIN(p.sku));
    }
  }
  const byCategory = Object.fromEntries(Object.values(categories).map(category =>
    [category, summarize(rows.filter(p => p.category === category))]));
  return {
    all: summarize(rows), byCategory,
    shelf: summarize(rows.filter(p => p.category !== 'keyring')),
    disputed: rows.filter(p => p.officialMm.some((v, i) => v !== p.crossMm[i] ||
      (p.unorderedMm && !p.unorderedMm.includes(v)))).map(p => p.id)
  };
}
