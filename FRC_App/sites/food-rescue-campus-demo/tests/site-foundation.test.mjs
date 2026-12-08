import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..');
const repo = path.resolve(site, '..', '..');

test('declares the required mobile shell landmarks', async () => {
  const html = await readFile(path.join(site, 'dist', 'index.html'), 'utf8');

  for (const id of ['demo-controller', 'phone-shell', 'app-root', 'overlay-root', 'toast-root']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
});

test('declares the exact blue design tokens', async () => {
  const css = await readFile(path.join(site, 'dist', 'styles.css'), 'utf8');

  assert.match(css, /--blue-600:\s*#0878D1/i);
  assert.match(css, /--blue-800:\s*#075A9C/i);
  assert.match(css, /--blue-050:\s*#EAF6FF/i);
  assert.match(css, /--surface-app:\s*#F6FAFD/i);
});

test('does not modify the React Native entry point', async () => {
  const app = await readFile(path.join(repo, 'App.tsx'), 'utf8');
  assert.match(app, /NewAppScreen/);
});
