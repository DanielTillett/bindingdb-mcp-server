import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'test', version: '1' });
before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', './fixtures/api.js', 'build/index.js'],
  }));
  const { tools } = await client.listTools();
  assert.ok(tools.some(tool => tool.name === 'bindingdb_data'));
});
after(() => client.close());

async function call(method, args) {
  const result = await client.callTool({ name: 'bindingdb_data', arguments: { method, ...args } });
  const text = result.content[0].text;
  if (result.isError) throw new Error(text);
  return JSON.parse(text);
}

test('preserves measurement qualifiers and filters by type', async () => {
  const result = await call('get_ki_by_target', { uniprot_id: 'example' });
  assert.deepEqual(result.affinities, [{ affinity_type: 'Ki', affinity: '>1' }]);
  await assert.rejects(call('get_ki_by_target', { uniprot_id: 'example', affinity_cutoff: 0 }), /affinity_cutoff/);
});

test('distinguishes an empty list from an empty response', async () => {
  assert.deepEqual((await call('get_ligands_by_target', { uniprot_id: 'none' })).affinities, []);
  await assert.rejects(call('get_ligands_by_target', { uniprot_id: 'empty' }), /Empty body.*Attempts: 3/);
});

test('converts percentage inputs and exposes truncation', async () => {
  const result = await call('search_by_smiles', { smiles: 'example', similarity: 85, limit: 1 });
  assert.equal(result.truncated, true);
  assert.equal(result.affinities.length, 1);
});

test('retries a transient empty HTTP 200 response once', async () => {
  const result = await call('get_ki_by_target', { uniprot_id: 'transient' });
  assert.equal(result.affinities.length, 1);
});

test('counts incomplete matching rows without dropping usable measurements', async () => {
  const result = await call('get_ligands_by_target', { uniprot_id: 'partial' });
  assert.equal(result.incomplete_count, 1);
  assert.deepEqual(result.affinities, [{ affinity_type: 'IC50', affinity: '2' }]);
});

test('recovers from empty then truncated target responses without changing the filter', async () => {
  const result = await call('get_ligands_by_target', { uniprot_id: 'interrupted' });
  assert.deepEqual(result.affinities, [{ affinity_type: 'IC50', affinity: '2' }]);
});

test('retries a missing measurements array for Ki', async () => {
  const result = await call('get_ki_by_target', { uniprot_id: 'missing' });
  assert.deepEqual(result.affinities, [{ affinity_type: 'Ki', affinity: '>1' }]);
});

test('rejects invalid rows and stops on explicit errors or retry instructions', async () => {
  await assert.rejects(call('get_ki_by_target', { uniprot_id: 'invalid-row' }), /Invalid measurement row.*Attempts: 3/);
  for (const uniprot_id of ['busy', 'denied']) {
    await assert.rejects(call('get_ligands_by_target', { uniprot_id }), /Invalid BindingDB/);
  }
});
