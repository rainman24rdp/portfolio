// @vitest-environment node
import { it, expect, vi } from 'vitest';
import { handle } from './handler.mjs';

const event = { event_id: 'fdfb1002-6b95-41ad-9434-67c3be299950', text: 'synthetic comet note' };
const call = args => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'save_memory', arguments: args } });
function request(payload, auth = '', path = 'mcp') {
  return new Request('https://example.invalid/functions/v1/parm-comet/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify(payload),
  });
}
it('discovers one tool and challenges before a write', async () => {
  const send = vi.fn();
  const tools = await handle(request({ ...call(event), method: 'tools/list' }), 'fixture', send);
  expect((await tools.json()).result.tools.map(t => t.name)).toEqual(['save_memory']);
  const response = await handle(request(call(event)), 'fixture', send);
  expect(response.status).toBe(401);
  expect(response.headers.get('www-authenticate')).toContain('resource_metadata');
  expect(send).not.toHaveBeenCalled();
});
it('rejects non-fixture data and caller-provided ownership before contacting Postgres', async () => {
  const send = vi.fn();
  for (const args of [{ ...event, text: 'different' }, { ...event, owner: 'another' }, { ...event, event_id: 'bad' }]) {
    const response = await handle(request(call(args), 'Bearer sample'), 'fixture', send);
    expect((await response.json()).result.isError).toBe(true);
  }
  expect(send).not.toHaveBeenCalled();
});
it('forwards the caller token and returns only a confirmed save', async () => {
  const receipt = { id: 'test', event_id: event.event_id, replay: false };
  const send = vi.fn(async () => Response.json(receipt));
  const response = await handle(request(event, 'Bearer sample', 'v1/memories'), 'fixture', send);
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(receipt);
  expect(send.mock.calls[0][1].headers.Authorization).toBe('Bearer sample');
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ p_event: event.event_id });
  const failed = await handle(request(call(event), 'Bearer sample'), 'fixture', async () => Response.json({}));
  expect((await failed.json()).result.isError).toBe(true);
});
