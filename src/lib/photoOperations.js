const bucket = import.meta.env.VITE_STORAGE_BUCKET || 'portfolio-photos';

async function removeFile(storage, path) {
  try {
    const { data, error } = await storage.remove([path]);
    // Storage may silently skip an object if a policy blocks deletion.
    return !error && data?.some(file => file.name === path);
  } catch {
    return false;
  }
}

export function validateImage(file) {
  const match = /^[^/\\\p{Cc}]{1,240}\.(jpe?g|gif|png|webp)$/iu.exec(file.name);
  const extension = match?.[1].toLowerCase();
  if (!extension || file.type !== `image/${extension === 'jpg' ? 'jpeg' : extension}`) {
    throw new Error('Choose a JPEG, PNG, WebP or GIF image with a matching filename.');
  }
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a nonempty image of at most 10 MiB.');
  }
  return extension;
}

export async function uploadPhoto(client, { file, title, metadata }, category, labels) {
  const extension = validateImage(file);
  const path = `photos/${crypto.randomUUID()}.${extension}`;
  const storage = client.storage.from(bucket);
  const { data: { publicUrl } } = storage.getPublicUrl(path);
  const { error } = await storage.upload(path, file, { cacheControl: '3600', upsert: false });
  if (error) throw error;

  let result;
  try {
    result = await client.from('photos').insert([{
      ...metadata,
      title,
      category,
      file_path: path,
      url: publicUrl,
      original_name: file.name,
      labels: labels.length ? labels : null
    }]);
  } catch {
    // A lost response may follow a committed insert. Preserve the file in that case.
    throw new Error(`Save unconfirmed. Check the gallery and storage before retrying ${path}.`);
  }
  if (!result.error) return;
  if (result.status === 0 || result.status >= 500) {
    throw new Error(`Save unconfirmed. Check the gallery and storage before retrying ${path}.`);
  }
  if (!await removeFile(storage, path)) {
    throw new Error(`Photo record rejected. Check storage for a leftover file at ${path}.`);
  }
  throw result.error;
}

// Preview and production may share a table but use different buckets.
function confirmBucket(storage, photo) {
  if (!photo?.file_path || !photo.url || storage.getPublicUrl(photo.file_path).data.publicUrl !== photo.url) {
    throw new Error('Photo does not match the configured storage bucket.');
  }
}

// A concurrent replacement must invalidate the original selection.
function matchPhoto(query, photo) {
  return query.eq('id', photo.id).eq('file_path', photo.file_path).eq('url', photo.url);
}

export async function updatePhoto(client, photo, changes) {
  confirmBucket(client.storage.from(bucket), photo);
  const { data, error } = await matchPhoto(client.from('photos').update(changes), photo)
    .select('id').single();
  if (error) throw error;
  if (!data) throw new Error('Photo update was not confirmed.');
}

export async function deletePhotos(client, ids, photos) {
  const storage = client.storage.from(bucket);
  const failed = [];
  const remainingFiles = [];
  for (const id of ids) {
    try {
      const photo = photos.find(item => item.id === id);
      confirmBucket(storage, photo);
      const { data, error } = await matchPhoto(client.from('photos').delete(), photo)
        .select('file_path').single();
      if (error || !data) {
        failed.push(id);
        continue;
      }
      if (!data.file_path || !await removeFile(storage, data.file_path)) {
        remainingFiles.push(data.file_path || `photo #${id}`);
      }
    } catch {
      failed.push(id);
    }
  }
  return { failed, remainingFiles };
}
