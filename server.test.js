// @vitest-environment node
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from './server.js';

const password = randomUUID();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
let server, dataDir, base;

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'photos-'));
  server = createApp({ password, dataDir }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true });
});

function login(value = password) {
  return fetch(base + '/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: value }),
  });
}

async function authenticate() {
  const response = await login();
  expect(response.headers.get('cache-control')).toBe('no-store');
  const { token, expiresAt } = await response.json();
  return { headers: { Authorization: 'Bearer ' + token }, expiresAt };
}

function upload(headers, bytes = png, name = 'test.png', type = 'image/png') {
  const body = new FormData();
  body.set('photo', new Blob([bytes], { type }), name);
  body.set('title', 'Fixture');
  return fetch(base + '/api/upload', { method: 'POST', headers, body });
}

it('allows the local app and rejects unrelated browser origins', async () => {
  const url = base + '/api/photos';
  const origin = 'http://localhost:5173';
  const response = await fetch(url, { headers: { origin } });
  expect(response.headers.get('access-control-allow-origin')).toBe(origin);
  expect(await response.json()).toEqual([]);
  expect((await fetch(url, { headers: { origin: 'https://example.org' } })).status).toBe(403);
});

it('rejects invalid credentials and temporarily limits failed logins', async () => {
  expect((await login([])).status).toBe(400);
  for (let i = 0; i < 10; i++) expect((await login('wrong')).status).toBe(401);
  expect((await login()).status).toBe(429);
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
  expect((await login()).status).toBe(200);
});

it('requires a bearer token and invalidates expired and logged out sessions', async () => {
  const { headers, expiresAt } = await authenticate();
  const verify = headers => fetch(base + '/api/admin/verify', { headers });
  expect((await verify(headers)).status).toBe(200);
  expect((await verify({ Authorization: headers.Authorization.slice(7) })).status).toBe(401);
  await fetch(base + '/api/admin/logout', { method: 'POST', headers });
  expect((await verify(headers)).status).toBe(401);
  const second = await authenticate();
  vi.spyOn(Date, 'now').mockReturnValue(Math.max(expiresAt, second.expiresAt));
  expect((await verify(second.headers)).status).toBe(401);
});

it('rejects invalid image content, filenames, media types and oversized uploads before saving', async () => {
  const { headers } = await authenticate();
  expect((await upload(headers, Buffer.from('invalid image content'))).status).toBe(400);
  expect((await upload(headers, png, '../photo.png')).status).toBe(400);
  expect((await upload(headers, png, 'photo.pngx')).status).toBe(400);
  expect((await upload(headers, png, 'photo.png', 'image/jpeg')).status).toBe(400);
  expect((await upload(headers, png, 'photo.jpg', 'image/jpeg')).status).toBe(400);
  expect((await upload(headers, Buffer.alloc(10 * 1024 * 1024 + 1))).status).toBe(413);
  expect(fs.readdirSync(path.join(dataDir, 'uploads'))).toEqual([]);
  expect(fs.existsSync(path.join(dataDir, 'photos-metadata.json'))).toBe(false);
});

it('allows public reads and reserves upload and deletion for admins', async () => {
  expect((await upload({})).status).toBe(401);
  const { headers } = await authenticate();
  const { photo } = await (await upload(headers)).json();
  expect(photo.title).toBe('Fixture');
  expect(await (await fetch(base + '/api/photos')).json()).toEqual([photo]);
  const image = await fetch(base + photo.url);
  expect(image.headers.get('x-content-type-options')).toBe('nosniff');
  expect(Buffer.from(await image.arrayBuffer())).toEqual(png);
  const url = base + '/api/photos/' + photo.id;
  expect((await fetch(url, { method: 'DELETE' })).status).toBe(401);
  expect((await fetch(url + 'x', { method: 'DELETE', headers })).status).toBe(404);
  expect((await fetch(url, { method: 'DELETE', headers })).status).toBe(200);
  expect((await fetch(base + photo.url)).status).toBe(404);
  expect(await (await fetch(base + '/api/photos')).json()).toEqual([]);
});
