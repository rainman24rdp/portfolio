const endpoint = 'http://127.0.0.1:8765/inbox';
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

export const localInbox = ['http://localhost:5173', 'http://127.0.0.1:5173'].includes(location.origin);

export async function pull(data, code) {
  if (!localInbox) throw new Error();
  const bytes = decode(code);
  if (bytes.length !== 32) throw new Error();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const Authorization = 'Bearer ' + btoa(String.fromCharCode(...new Uint8Array(digest)));
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt']);
  const request = async (options = {}) => {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(5000), headers: { Authorization }, credentials: 'omit',
      redirect: 'error', cache: 'no-store', ...options,
    });
    if (!response.ok) throw new Error();
    return response;
  };
  const items = await (await request()).json();
  const ids = Object.keys(items);
  const receipts = Object.fromEntries(Object.entries(data.receipts ?? {}).filter(([, until]) => until > Date.now()));
  const notes = [];
  for (const id of ids) {
    if (!/^[a-f0-9]{32}$/.test(id)) throw new Error();
    if (receipts[id]) continue;
    const body = decode(items[id]);
    const clear = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: body.slice(0, 12), additionalData: new TextEncoder().encode(id),
    }, key, body.slice(12));
    const { text, tags, kind, date } = JSON.parse(new TextDecoder().decode(clear));
    if (typeof text !== 'string' || text.length > 1200 || !Array.isArray(tags) ||
        !tags.every(tag => typeof tag === 'string') || typeof kind !== 'string' ||
        !Number.isFinite(Date.parse(date))) throw new Error();
    notes.unshift({ id, text, tags, kind, date });
    receipts[id] = Date.now() + 2 * 86400000;
  }
  return {
    count: notes.length,
    data: { ...data, inboxCode: code, notes: [...notes, ...data.notes], receipts },
    // Only acknowledge after durable vault storage, including on a retry.
    acknowledge: () => ids.length && request({ method: 'POST', body: JSON.stringify(ids) }),
  };
}
