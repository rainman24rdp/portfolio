import process from 'node:process';
import express from 'express';
import multer from 'multer';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import crypto from 'node:crypto';

const PORT = 3001;
const localOrigins = ['localhost', '127.0.0.1'].flatMap(host =>
  [5173, 4173, PORT].map(port => `http://${host}:${port}`)
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2, fieldSize: 1024 },
  preservePath: true, // Reject path separators instead of silently taking the basename.
}).single('photo');

function validImage({ originalname, mimetype, buffer }) {
  if (!/^[^/\\\p{Cc}]{1,240}\.(jpe?g|gif|png|webp)$/iu.test(originalname)) return false;
  const ext = path.extname(originalname).slice(1).toLowerCase().replace(/^jpg$/, 'jpeg');
  if (mimetype !== `image/${ext}` || buffer.length < 20) return false;

  switch (ext) {
    case 'jpeg':
      return buffer.readUIntBE(0, 3) === 0xffd8ff && buffer.readUInt16BE(buffer.length - 2) === 0xffd9;
    case 'png':
      return buffer.toString('hex', 0, 8) === '89504e470d0a1a0a' &&
        buffer.toString('latin1', 12, 16) === 'IHDR' &&
        buffer.subarray(-12).toString('hex') === '0000000049454e44ae426082';
    case 'gif':
      return /^GIF8[79]a$/.test(buffer.toString('latin1', 0, 6)) && buffer.at(-1) === 0x3b;
    case 'webp':
      return buffer.toString('latin1', 0, 4) === 'RIFF' &&
        buffer.readUInt32LE(4) === buffer.length - 8 &&
        /^WEBPVP8[ LX]$/.test(buffer.toString('latin1', 8, 16));
  }
}

function bearer(req) {
  return /^Bearer ([a-f0-9]{64})$/i.exec(req.get('authorization'))?.[1];
}

function digest(password) {
  return crypto.createHash('sha256').update(password).digest();
}

export function createApp({ password, dataDir }) {
  if (!password) throw new Error('ADMIN_PASSWORD environment variable is required');
  const adminDigest = digest(password);
  const uploadsDir = path.join(dataDir, 'uploads');
  const metadataPath = path.join(dataDir, 'photos-metadata.json');
  fs.mkdirSync(uploadsDir, { recursive: true });

  function photos() {
    return fs.existsSync(metadataPath) ? JSON.parse(fs.readFileSync(metadataPath, 'utf8')) : [];
  }

  function savePhotos(items) {
    const temporary = metadataPath + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(items, null, 2));
    fs.renameSync(temporary, metadataPath);
  }

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.get('host')) ||
        (origin !== undefined && !localOrigins.includes(origin))) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(cors({ origin: localOrigins }));
  app.use('/uploads', (req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    next();
  }, express.static(uploadsDir, { index: false, redirect: false }));

  const sessions = new Map();
  let failures = [];

  function requireAuth(req, res, next) {
    const token = bearer(req);
    const expiresAt = sessions.get(token);
    if (!expiresAt) return res.status(401).json({ error: 'Unauthorized' });
    if (Date.now() >= expiresAt) {
      sessions.delete(token);
      return res.status(401).json({ error: 'Session expired' });
    }
    next();
  }

  app.use('/api/admin', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.post('/api/admin/login', express.json({ limit: '4kb' }), (req, res) => {
    const supplied = req.body?.password;
    if (typeof supplied !== 'string' || !supplied) {
      return res.status(400).json({ error: 'Password required' });
    }
    const now = Date.now();
    failures = failures.filter(time => time > now - 60_000);
    if (failures.length >= 10) return res.status(429).json({ error: 'Too many attempts' });
    if (!crypto.timingSafeEqual(digest(supplied), adminDigest)) {
      failures.push(now);
      return res.status(401).json({ error: 'Invalid password' });
    }

    for (const [key, expiry] of sessions) {
      if (expiry <= now) sessions.delete(key);
    }
    if (sessions.size >= 32) sessions.delete(sessions.keys().next().value);
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now + 24 * 60 * 60 * 1000;
    sessions.set(token, expiresAt);
    res.json({ token, expiresAt });
  });

  app.post('/api/admin/logout', (req, res) => {
    sessions.delete(bearer(req));
    res.json({ message: 'Logged out' });
  });

  app.get('/api/admin/verify', requireAuth, (req, res) => res.json({ valid: true }));

  app.post('/api/upload', requireAuth, (req, res, next) => {
    upload(req, res, error => {
      if (!error) return next();
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({ error: 'Invalid upload' });
    });
  }, (req, res) => {
    if (!req.file || !validImage(req.file)) {
      return res.status(400).json({ error: 'A valid image is required' });
    }
    const { title, category } = req.body;
    if ([title, category].some(value => value !== undefined && typeof value !== 'string')) {
      return res.status(400).json({ error: 'Invalid photo details' });
    }
    const items = photos();
    const originalName = req.file.originalname;
    const filename = crypto.randomUUID() + path.extname(originalName).toLowerCase();
    const photo = {
      id: Date.now(),
      filename,
      originalName,
      title: title || originalName,
      category: category || 'Uncategorized',
      url: `/uploads/${filename}`,
      uploadedAt: new Date().toISOString(),
    };
    const destination = path.join(uploadsDir, filename);
    fs.writeFileSync(destination, req.file.buffer, { flag: 'wx' });
    try {
      savePhotos([...items, photo]);
    } catch (error) {
      fs.unlinkSync(destination);
      throw error;
    }
    res.json({ message: 'File uploaded successfully', photo });
  });

  app.get('/api/photos', (req, res) => res.json(photos()));

  app.delete('/api/photos/:id', requireAuth, (req, res) => {
    const items = photos();
    const index = items.findIndex(item => String(item.id) === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Photo not found' });
    const [{ filename }] = items.splice(index, 1);
    if (path.basename(filename) !== filename || !/\.(jpe?g|png|gif|webp)$/i.test(filename)) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    fs.rmSync(path.join(uploadsDir, filename), { force: true });
    savePhotos(items);
    res.json({ message: 'Photo deleted successfully' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? 'Server error' : 'Invalid request' });
  });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = createApp({
    password: process.env.ADMIN_PASSWORD,
    dataDir: path.dirname(fileURLToPath(import.meta.url)),
  });
  app.listen(PORT, '127.0.0.1', () => console.log(`Server running on http://127.0.0.1:${PORT}`));
}
