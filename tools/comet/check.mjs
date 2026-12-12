import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { env } from 'node:process';
import { createClient } from '@supabase/supabase-js';
import { createProbe } from './transport.mjs';

const url = 'http://127.0.0.1:54321';
assert.equal(env.API_URL, url, 'Requires local Supabase only');
assert.match(env.COMET_DB_CONTAINER ?? '', /^supabase_db_[\w-]+$/);
const sql = input => execFileSync('docker', ['exec', '-i', env.COMET_DB_CONTAINER,
  'psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
  { input, encoding: 'utf8' }).trim();
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, env.SERVICE_ROLE_KEY, options).auth.admin;
const users = [];
async function actor() {
  const credentials = { email: randomUUID() + '@example.test', password: randomBytes(32).toString('hex') };
  const { data, error } = await admin.createUser({ ...credentials, email_confirm: true });
  if (error) throw Error('Local fixture setup failed');
  const id = data.user.id;
  users.push(id);
  const client = createClient(url, env.ANON_KEY, options);
  if ((await client.auth.signInWithPassword(credentials)).error) throw Error('Fixture login failed');
  return { id, client };
}

const token = randomBytes(32).toString('hex');
const event = { event_id: randomUUID(), text: 'synthetic comet note' };
let server;
sql(readFileSync(new URL('./staging.sql', import.meta.url), 'utf8'));
try {
  const owner = await actor();
  const outsider = await actor();
  sql(`insert into public.memory_probe_actors values ('${owner.id}')`);
  server = createProbe(owner.client, token).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const send = async (payload, auth = token, path = '/v1/memories') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: 'Bearer ' + auth }) },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: response.status === 401 ? null : await response.json() };
  };
  const rpc = async (method, params) => (await send({ jsonrpc: '2.0', id: 1, method, params }, token, '/mcp')).body;
  const rowCount = () => sql('select count(*) from public.memory_probe_events');
  assert.equal((await send(event, '')).status, 401);
  assert.equal((await send(event, 'bad')).status, 401);
  assert.equal((await send({ ...event, owner_id: outsider.id })).status, 400);
  assert.equal((await send({ ...event, text: 'different fixture' })).status, 400);
  assert.equal(rowCount(), '0');
  assert.ok((await rpc('initialize', {})).result.capabilities.tools);
  assert.deepEqual((await rpc('tools/list')).result.tools.map(t => t.name), ['save_memory']);
  assert.ok((await rpc('tools/call', { name: 'delete_memory', arguments: event })).error);
  const request = { name: 'save_memory', arguments: event };
  const first = await rpc('tools/call', request);
  const receipt = JSON.parse(first.result.content[0].text);
  assert.equal(first.result.isError, false, receipt.error);
  assert.equal(receipt.replay, false);
  assert.equal(receipt.event_id, event.event_id);
  assert.equal(sql('select id from public.memory_probe_events'), receipt.id);
  const replay = await send(event);
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body, { ...receipt, replay: true });
  assert.equal(rowCount(), '1');
  console.log('MCP commit and REST replay: 1 confirmed row.', receipt.id);
  const rows = outsider.client.from('memory_probe_events');
  assert.deepEqual((await rows.select('id')).data, []);
  assert.equal((await rows.insert({ body: event.text, event_id: randomUUID() })).error?.code, '42501');
  const second = { ...event, event_id: randomUUID() };
  const race = await Promise.all(Array.from({ length: 8 }, () => send(second)));
  assert.equal(race.filter(r => r.status === 201).length, 1);
  assert.equal(race.filter(r => r.status === 200).length, 7);
  assert.equal(new Set(race.map(r => r.body.id)).size, 1);
  assert.equal(rowCount(), '2');
  console.log('Invalid credentials, invalid input, RLS and 8 parallel requests passed.');
} finally {
  server?.close();
  sql('drop table public.memory_probe_events; drop table public.memory_probe_actors; notify pgrst, \'reload schema\';');
  for (const id of users) assert.equal((await admin.deleteUser(id)).error, null);
  console.log('Removed test tables and disposable identities.');
}
