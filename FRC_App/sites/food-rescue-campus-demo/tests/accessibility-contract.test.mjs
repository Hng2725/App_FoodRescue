import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(site, 'dist');
const read = relative => readFile(path.join(dist, relative), 'utf8');

test('static shell exposes accessible landmarks and announcements', async () => {
  const html = await read('index.html');
  assert.equal((html.match(/<main\b/g) ?? []).length, 1);
  assert.match(html, /aria-label="Điều khiển bản demo"/);
  assert.match(html, /id="toast-root"[^>]*aria-live="polite"/);
});

test('interaction contracts support keyboard focus overlays and reduced motion', async () => {
  const [baseCss, overlays] = await Promise.all([read('styles.css'), read('js/ui/overlays.mjs')]);
  assert.match(baseCss, /:focus-visible/);
  assert.match(baseCss, /min-height:\s*44px/);
  assert.match(baseCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(overlays, /event\.key === 'Escape'/);
  assert.match(overlays, /role=\"dialog\"/);
  assert.match(overlays, /aria-modal=\"true\"/);
  assert.match(overlays, /focusables/);
});

test('phone and desktop layouts retain access to the demo controller', async () => {
  const [baseCss, mobileCss, app] = await Promise.all([read('styles.css'), read('mobile-demo.css'), read('js/app.mjs')]);
  assert.match(baseCss, /@media \(max-width:\s*760px\)/);
  assert.match(mobileCss, /\.demo-controller\.is-open/);
  assert.match(app, /data-mobile-demo-toggle/);
});

test('the demo is self-contained and contains no temporary markers', async () => {
  const files = await readdir(dist, {recursive: true});
  const textFiles = files.filter(file => /\.(?:html|css|mjs)$/.test(file));
  const source = (await Promise.all(textFiles.map(file => readFile(path.join(dist, file), 'utf8')))).join('\n');
  assert.doesNotMatch(source, /\b(?:TBD|TODO|codex-preview)\b/i);
  const html = await read('index.html');
  assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)="https?:/i);
  assert.match(source, /\.\/assets\//);
  await readFile(path.join(dist, 'assets', 'food-rice.svg'), 'utf8');
});
