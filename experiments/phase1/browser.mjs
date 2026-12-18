// Use an already available Playwright, with all page requests fulfilled locally.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { audit, reviewAxes } from './catalog.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const manifest = JSON.parse(readFileSync(new URL('manifest.json', import.meta.url)));
audit(manifest);
const shelf = manifest.products.filter(p => p.category !== 'keyring')
  .map(p => ({ id: p.id, whd: reviewAxes(p) }));
const base = 'http://127.0.0.1:46109/';
const files = new Map(['render.mjs', 'geometry.mjs', 'stats.mjs'].map(f => [base + f, './' + f]));
for (const f of ['three.module.js', 'three.core.js'])
  files.set(base + f, '../../node_modules/three/build/' + f);

const channel = process.env.P1_BROWSER || 'msedge';
if (!['msedge', 'chrome', 'chromium'].includes(channel)) throw Error('unsupported channel');
const browser = await chromium.launch({
  channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === base) return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><title>Lab</title><link rel="icon" href="data:,">' });
    if (!files.has(url)) { errors.push('Unexpected request'); return route.abort(); }
    return route.fulfill({ contentType: 'text/javascript',
      body: readFileSync(new URL(files.get(url), import.meta.url)) });
  });
  await page.goto(base);
  const report = await page.evaluate(async input => {
    const { run } = await import('./render.mjs');
    return run(input);
  }, shelf);
  if (errors.length) throw Error(errors.join('\n'));
  console.log(JSON.stringify({
    snapshot: manifest.snapshot, channel, browser: browser.version(), platform: process.platform,
    playwright: require('playwright/package.json').version, requestedBackend: 'swiftshader',
    pageErrors: errors.length, ...report
  }, null, 2));
} finally {
  await browser.close();
}
