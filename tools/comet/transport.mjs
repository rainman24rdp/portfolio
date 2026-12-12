import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const message = 'synthetic comet note';
const eventPattern = '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$';
const tool = {
  name: 'save_memory',
  description: 'Only on explicit request, save the synthetic comet note. Reuse the supplied event ID on retries.',
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['event_id', 'text'],
    properties: { event_id: { type: 'string', pattern: eventPattern }, text: { type: 'string', const: message } },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

async function saveMemory(client, args) {
  if (!args || typeof args.event_id !== 'string' || !new RegExp(eventPattern).test(args.event_id)
      || args.text !== message || Object.keys(args).length !== 2) return [400, { error: 'Invalid synthetic event' }];

  const events = client.from('memory_probe_events');
  const { data, error } = await events.insert({ event_id: args.event_id, body: message })
    .select('id,event_id').single();
  if (!error) return [201, { ...data, replay: false }];
  if (error.code === '42501') return [403, { error: 'Access denied' }];
  if (error.code === '23505') {
    // Only a matching committed row proves this was a replay.
    const prior = await events.select('id,event_id').eq('event_id', args.event_id).eq('body', message).single();
    if (prior.data) return [200, { ...prior.data, replay: true }];
  }
  return [503, { error: 'Save could not be verified' }];
}

// Loopback harness only. A real plugin must use scoped OAuth and per-user identity.
export function createProbe(client, token) {
  if (!token || token.length < 32) throw Error('Missing test credential');
  const expected = Buffer.from('Bearer ' + token);
  const app = express();
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.headers.origin) return res.sendStatus(403);
    const actual = Buffer.from(req.headers.authorization ?? '');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return res.status(401).set('WWW-Authenticate', 'Bearer').end();
    next();
  });
  app.use(express.json({ limit: '4kb' }));
  app.post('/v1/memories', async (req, res) => {
    const [code, result] = await saveMemory(client, req.body);
    res.status(code).json(result);
  });
  app.post('/mcp', async (req, res) => {
    const { method, id, params, jsonrpc } = req.body ?? {};
    if (jsonrpc !== '2.0') return res.sendStatus(400);
    if (id === undefined) return res.status(202).end();
    const reply = result => res.json({ jsonrpc, id, result });
    if (method === 'initialize') return reply({
      protocolVersion: '2025-06-18', capabilities: { tools: {} },
      serverInfo: { name: 'comet-local', version: '0.1.0' },
    });
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: [tool] });
    if (method !== 'tools/call' || params?.name !== tool.name) {
      return res.json({ jsonrpc, id, error: { code: -32601, message: 'Unsupported operation' } });
    }
    const [code, result] = await saveMemory(client, params.arguments);
    return reply({ isError: code >= 400, content: [{ type: 'text', text: JSON.stringify(result) }] });
  });
  return app;
}
