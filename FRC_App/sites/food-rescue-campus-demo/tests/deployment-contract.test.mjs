import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('hosting manifest deploys the static dist directory', async () => {
  const manifest = JSON.parse(await readFile(path.join(site, '.openai', 'hosting.json'), 'utf8'));
  assert.equal(typeof manifest.project_id, 'string');
  assert.ok(manifest.project_id.length > 5);
  assert.deepEqual(manifest.static, {directory: 'dist'});
});
