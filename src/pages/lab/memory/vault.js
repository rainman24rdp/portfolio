const bytes = size => crypto.getRandomValues(new Uint8Array(size));
const encode = text => new TextEncoder().encode(text);

export async function unlock(raw, password) {
  const record = raw ? JSON.parse(raw) : null;
  const salt = record ? new Uint8Array(record.salt) : bytes(16);
  const secret = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const data = record ? JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(record.iv) }, key, new Uint8Array(record.body)
  ))) : { notes: [], trials: [] };
  return {
    data,
    async seal(next) {
      const iv = bytes(12);
      const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encode(JSON.stringify(next)));
      return JSON.stringify({ salt: [...salt], iv: [...iv], body: [...new Uint8Array(encrypted)] });
    },
  };
}
