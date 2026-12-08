import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoServer} from '../server.mjs';

test('local server serves the interactive demo entry page', async t => {
  const server = createDemoServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const {port} = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(html, /FoodRescue Campus/);
});

test('local server rejects paths outside the demo directory', async t => {
  const server = createDemoServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const {port} = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/..%2Fpackage.json`);

  assert.equal(response.status, 400);
});
