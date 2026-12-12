// No secrets or privileged PostgREST client. Supabase validates the caller JWT
// and the RPC checks the enrolled actor/client, resource audience and expiry.
const base = 'https://ctfonzhhkxsvrgrnrjpp.supabase.co';
const resource = base + '/functions/v1/parm-comet/mcp';
const metadata = resource + '/.well-known/oauth-protected-resource';
const challenge = 'Bearer resource_metadata="' + metadata + '", scope="openid"';
const eventId = '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$';
const text = 'synthetic comet note';
const tool = {
  name: 'save_memory',
  title: 'Save synthetic comet note',
  description: 'Only after an explicit save request, write the fixed test phrase to Parm staging. Require the supplied UUIDv4 event_id and reuse it on retry. Never submit personal data.',
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['event_id', 'text'],
    properties: { event_id: { type: 'string', pattern: eventId }, text: { type: 'string', enum: [text] } },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  securitySchemes: [{ type: 'oauth2', scopes: ['openid'] }],
};

function json(value, status = 200) {
  const headers = { 'Cache-Control': 'no-store' };
  if (status === 401) headers['WWW-Authenticate'] = challenge;
  return Response.json(value, { status, headers });
}

export async function handle(req, key, send = fetch) {
  const path = new URL(req.url).pathname.replace(/^\/functions\/v1/, '');
  if (req.method === 'GET' && path === '/parm-comet/mcp/.well-known/oauth-protected-resource') {
    return json({ resource, authorization_servers: [base + '/auth/v1'], scopes_supported: ['openid'],
      bearer_methods_supported: ['header'] });
  }
  const mcp = path === '/parm-comet/mcp';
  if (!mcp && path !== '/parm-comet/v1/memories') return json({ error: 'Unknown endpoint' }, 404);
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (req.headers.has('origin')) return json({ error: 'Server clients only' }, 403);
  if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') || '')) return json({}, 415);
  const reader = req.body?.getReader();
  let raw = '';
  const decoder = new TextDecoder();
  if (!reader) return json({}, 400);
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    if (raw.length > 8192) { await reader.cancel(); return json({}, 413); }
  }
  let body;
  try { body = JSON.parse(raw + decoder.decode()); } catch { return json({}, 400); }
  const { id, method, params } = body ?? {};
  const reply = result => json({ jsonrpc: '2.0', id, result });
  const failure = (message, status) => {
    if (!mcp || status === 401) return json({ error: message }, status);
    return reply({ isError: true, content: [{ type: 'text', text: message }] });
  };
  if (mcp) {
    if (body?.jsonrpc !== '2.0') return json({}, 400);
    if (id === undefined) return new Response(null, { status: 202 });
    if (method === 'initialize') return reply({
      protocolVersion: ['2025-11-25', '2025-06-18', '2025-03-26'].includes(params?.protocolVersion) ? params.protocolVersion : '2025-06-18',
      capabilities: { tools: {} }, serverInfo: { name: 'parm-comet-staging', version: '1.0.0' },
    });
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: [tool] });
    if (method !== 'tools/call' || params?.name !== tool.name)
      return json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Unsupported operation' } });
  }
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer [\w.-]+$/i.test(auth)) return failure('OAuth required', 401);
  const args = mcp ? params.arguments : body;
  if (args?.text !== text || typeof args.event_id !== 'string' || !new RegExp(eventId).test(args.event_id)
      || Object.keys(args).length !== 2) return failure('Expected the synthetic test phrase and a UUIDv4 event_id', 400);
  try {
    const response = await send(base + '/rest/v1/rpc/parm_save_comet', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: auth },
      body: JSON.stringify({ p_event: args.event_id }),
    });
    if (response.status === 401) return failure('OAuth required', 401);
    if (response.status === 403) return failure('Client or owner not enrolled', 403);
    if (!response.ok) throw Error();
    const receipt = await response.json();
    if (!receipt?.id || receipt.event_id !== args.event_id || typeof receipt.replay !== 'boolean') throw Error();
    return mcp ? reply({ content: [{ type: 'text', text: JSON.stringify(receipt) }] }) : json(receipt, receipt.replay ? 200 : 201);
  } catch {
    return failure('Write unconfirmed. Retry with the same event ID.', 503);
  }
}
