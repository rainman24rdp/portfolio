import { expect, it, vi } from 'vitest';
import { deletePhotos, updatePhoto, uploadPhoto } from './photoOperations';

const photo = { file: new File(['test'], 'trees.jpg', { type: 'image/jpeg' }), title: 'Trees', metadata: { iso: 100 } };

const row = { id: 1, file_path: 'photos/a.jpg', url: 'https://example.com/photos/a.jpg' };

function fixture() {
  const storage = {
    getPublicUrl: path => ({ data: { publicUrl: 'https://example.com/' + path } }),
    upload: vi.fn().mockResolvedValue({ error: null }),
    remove: vi.fn(async ([name]) => ({ data: [{ name }] }))
  };
  const db = {
    insert: vi.fn().mockResolvedValue({ error: null }),
    delete: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    single: vi.fn()
  };
  return { storage, db, client: { from: () => db, storage: { from: () => storage } } };
}

it('saves the uploaded path, URL and metadata together', async () => {
  const { storage, db, client } = fixture();
  await uploadPhoto(client, photo, 'Nature', []);
  const path = storage.upload.mock.calls[0][0];
  expect(path).toMatch(/^photos\/.+\.jpg$/);
  expect(db.insert).toHaveBeenCalledWith([{
    title: 'Trees', category: 'Nature', iso: 100, labels: null,
    original_name: 'trees.jpg', file_path: path, url: 'https://example.com/' + path
  }]);
});

it('leaves storage untouched when an upload fails before insert', async () => {
  const { storage, db, client } = fixture();
  storage.upload.mockResolvedValue({ error: new Error('conflict') });
  await expect(uploadPhoto(client, photo, '', [])).rejects.toThrow('conflict');
  expect(db.insert).not.toHaveBeenCalled();
  expect(storage.remove).not.toHaveBeenCalled();
});

it('cleans up only the new file when an insert is denied', async () => {
  const { storage, db, client } = fixture();
  db.insert.mockResolvedValue({ error: new Error('denied'), status: 403 });
  await expect(uploadPhoto(client, photo, '', [])).rejects.toThrow('denied');
  expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0][0]]);
});

it('reports a leftover file if cleanup is blocked', async () => {
  const { storage, db, client } = fixture();
  db.insert.mockResolvedValue({ error: new Error('denied'), status: 403 });
  storage.remove.mockResolvedValue({ data: [] });
  await expect(uploadPhoto(client, photo, '', [])).rejects.toThrow(/leftover file at photos\//);
});

it('preserves an upload when insert confirmation is lost', async () => {
  const { storage, db, client } = fixture();
  db.insert.mockResolvedValue({ error: new Error('network'), status: 0 });
  await expect(uploadPhoto(client, photo, '', [])).rejects.toThrow(/unconfirmed/);
  expect(storage.remove).not.toHaveBeenCalled();
});

it('requires confirmation of an updated row', async () => {
  const { db, client } = fixture();
  db.single.mockResolvedValue({ data: null });
  await expect(updatePhoto(client, row, { title: 'Forest' })).rejects.toThrow(/not confirmed/);
});

it('continues after deletion failures and separates remaining rows from file cleanup issues', async () => {
  const { db, client, storage } = fixture();
  db.single.mockResolvedValueOnce({ error: new Error('denied') })
    .mockResolvedValueOnce({ data: { file_path: 'photos/a.jpg' } })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { file_path: 'photos/b.jpg' } });
  storage.remove.mockResolvedValueOnce({ error: new Error('denied') });
  const photos = ['denied', 'a', 'offline', 'b'].map((name, i) => ({
    id: i + 1, file_path: `photos/${name}.jpg`, url: `https://example.com/photos/${name}.jpg`
  }));
  expect(await deletePhotos(client, [1, 2, 3, 4], photos)).toEqual({
    failed: [1, 3], remainingFiles: ['photos/a.jpg']
  });
  expect(storage.remove.mock.calls).toEqual([[['photos/a.jpg']], [['photos/b.jpg']]]);
});

it('refuses to delete rows or files belonging to a different bucket', async () => {
  const { db, client, storage } = fixture();
  const photos = [{ id: 1, file_path: 'photos/a.jpg', url: 'https://example.com/other/photos/a.jpg' }];
  expect(await deletePhotos(client, [1], photos)).toEqual({ failed: [1], remainingFiles: [] });
  expect(db.delete).not.toHaveBeenCalled();
  expect(storage.remove).not.toHaveBeenCalled();
});

it('restricts updates to the original row, path and URL', async () => {
  const { db, client } = fixture();
  db.single.mockResolvedValue({ data: { id: row.id } });
  await updatePhoto(client, row, { title: 'Forest' });
  expect(db.eq.mock.calls).toEqual(Object.entries(row));
});

it('rejects edits to a photo in another bucket', async () => {
  const { db, client } = fixture();
  const other = { ...row, url: 'https://example.com/other/photos/a.jpg' };
  await expect(updatePhoto(client, other, { title: 'Forest' })).rejects.toThrow(/bucket/);
  expect(db.update).not.toHaveBeenCalled();
});

it.each([
  ['../a.jpg', 'image/jpeg', 100],
  ['a.svg', 'image/svg+xml', 100],
  ['a.jpeg', 'image/png', 100],
  ['a.gif', 'image/gif', 0],
  ['a.webp', 'image/webp', 10 * 1024 * 1024 + 1]
])('rejects invalid upload %s before storage', async (name, type, size) => {
  const { client, storage, db } = fixture();
  await expect(uploadPhoto(client, { file: { name, type, size } }, '', [])).rejects.toThrow(/Choose/);
  expect(storage.upload).not.toHaveBeenCalled();
  expect(db.insert).not.toHaveBeenCalled();
});

it.each(['jpeg', 'png', 'webp', 'gif'])('allows %s at the 10 MiB limit', async ext => {
  const { client, storage } = fixture();
  const file = { name: 'a.' + ext.toUpperCase(), type: 'image/' + ext, size: 10 * 1024 * 1024 };
  await uploadPhoto(client, { ...photo, file }, '', []);
  expect(storage.upload).toHaveBeenCalledOnce();
});
