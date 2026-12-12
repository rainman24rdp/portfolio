"""Single-owner Telegram capture. Run as a dedicated unprivileged user."""
import argparse
import base64
import collections
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import Request, urlopen

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

LIMIT = 8 * 1024 * 1024
DAY = 86400
ORIGINS = {'http://localhost:5173', 'http://127.0.0.1:5173'}


def encode(data):
    return base64.b64encode(data).decode()


class Inbox:
    def __init__(self, path, key):
        self.path = path
        self.key = key
        self.auth = 'Bearer ' + encode(hashlib.sha256(key).digest())
        with self.connect() as db:
            db.execute('''CREATE TABLE IF NOT EXISTS items(
                id TEXT PRIMARY KEY, source INTEGER UNIQUE, created INTEGER,
                state TEXT, body TEXT)''')
            db.execute('CREATE TABLE IF NOT EXISTS cursor (id INTEGER PRIMARY KEY, next INTEGER)')

    def connect(self):
        return sqlite3.connect(self.path)

    def expire(self):
        with self.connect() as db:
            db.execute('DELETE FROM items WHERE created <= ?', (time.time() - DAY,))

    def draft(self, source, note):
        uid = secrets.token_hex(16)
        nonce = secrets.token_bytes(12)
        cipher = AESGCM(self.key).encrypt(nonce, json.dumps(note).encode(), uid.encode())
        with self.connect() as db:
            created = db.execute("INSERT OR IGNORE INTO items VALUES(?,?,?,'draft',?)",
                                 (uid, source, int(time.time()), encode(nonce + cipher)))
            return uid if created.rowcount else None

    def decide(self, uid, keep):
        with self.connect() as db:
            if keep:
                result = db.execute("UPDATE items SET state='ready' WHERE id=? AND state='draft'", (uid,))
            else:
                result = db.execute("UPDATE items SET state='discarded',body=NULL WHERE id=? AND state='draft'", (uid,))
            return result.rowcount

    def ready(self):
        self.expire()
        with self.connect() as db:
            return dict(db.execute("SELECT id,body FROM items WHERE state='ready' ORDER BY created LIMIT 50"))

    def ack(self, ids):
        with self.connect() as db:
            db.executemany("UPDATE items SET body=NULL,state='synced' WHERE id=? AND state='ready'",
                           [(uid,) for uid in ids])


def handler(inbox):
    class Bridge(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def respond(self, status, data=None):
            self.send_response(status)
            if self.headers.get('Origin') in ORIGINS:
                self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            if data is not None:
                self.wfile.write(json.dumps(data).encode())

        def do_OPTIONS(self):
            self.respond(204)

        def authorized(self):
            return (self.path == '/inbox' and self.headers.get('Origin') in ORIGINS and
                    self.headers.get('Host') == '127.0.0.1:8765' and
                    hmac.compare_digest(self.headers.get('Authorization', ''), inbox.auth))

        def do_GET(self):
            if not self.authorized():
                return self.respond(403)
            self.respond(200, inbox.ready())

        def do_POST(self):
            if not self.authorized():
                return self.respond(403)
            try:
                length = int(self.headers.get('Content-Length', 0))
                if not 0 < length <= 4096:
                    raise ValueError()
                ids = json.loads(self.rfile.read(length))
                if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
                    raise ValueError()
                inbox.ack(ids)
            except ValueError:
                return self.respond(400)
            self.respond(204)
    return Bridge


def run(command, data):
    # No inherited credentials, filenames or shell commands from messages.
    proc = subprocess.run(command, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          timeout=90, check=True, env={'PATH': os.environ['PATH'], 'LANG': 'C.UTF-8'})
    return proc.stdout


class CaptureError(Exception):
    """A safe, user-facing error with no file or provider details."""


def transcribe(data):
    model = os.getenv('PARM_WHISPER_MODEL')
    if not model:
        raise CaptureError('Configure a local Whisper model or send a transcript.')
    pcm = run(['ffmpeg', '-v', 'error', '-protocol_whitelist', 'pipe', '-i', 'pipe:0',
               '-t', '121', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'], data)
    if len(pcm) > 120 * 32000:
        raise CaptureError('Send audio of two minutes or less.')
    return run([sys.executable, str(Path(__file__).with_name('speech.py')), model], pcm).decode()


def extract(msg, download):
    kind, text = 'Idea', msg.get('text', '')
    caption = msg.get('caption', '').strip()
    file = (msg.get('photo') or [None])[-1] or msg.get('voice') or msg.get('audio') or msg.get('document')
    if file:
        if file.get('file_size', 0) > LIMIT:
            raise CaptureError('Send files under 8 MiB.')
        media = file.get('mime_type', '')
        data = download(file['file_id'])
        if len(data) > LIMIT:
            raise CaptureError('Send files under 8 MiB.')
        if msg.get('photo') or media in ('image/png', 'image/jpeg'):
            kind = 'Photo caption'
            if not data.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n\x1a\n')):
                raise CaptureError('Send a JPEG or PNG.')
            text = run(['tesseract', 'stdin', 'stdout', '-l', 'eng'], data).decode().strip()
            if text:
                kind = 'Screenshot text'
        elif msg.get('voice') or msg.get('audio') or media.startswith('audio/'):
            kind, text = 'Voice transcript', transcribe(data)
        elif data.startswith(b'%PDF-'):
            kind = 'Document excerpt'
            text = run(['pdftotext', '-f', '1', '-l', '5', '-', '-'], data).decode()
        elif media in ('text/plain', 'text/markdown', 'text/csv') or file.get('file_name', '').lower().endswith(('.md', '.txt', '.csv')):
            kind, text = 'Document excerpt', data.decode('utf-8-sig')
        else:
            raise CaptureError('Send a photo, audio, PDF, TXT, CSV or Markdown file.')
    text = ' '.join((caption + ' ' + text).replace('\x00', ' ').split())
    if not text:
        raise CaptureError('No readable text. Resend with a caption explaining what to remember.')
    if len(text) > 1200:
        text = text[:1199] + '…'
    words = re.findall(r'[^\W_]{3,}', text.lower())
    stop = set('the for with and that from this they have was are you your but what about how into can should would will'.split())
    tags = [w for w, _ in collections.Counter(w for w in words if w not in stop).most_common(5)]
    hashtags = re.findall(r'#([^\W_]+)', text.lower())
    tags = list(dict.fromkeys(hashtags + tags))[:5]
    return dict(text=text, tags=tags or ['inbox'], kind=kind,
                date=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(msg['date'])))


class Telegram:
    def __init__(self, token):
        self.base = 'https://api.telegram.org/bot' + token + '/'
        self.files = 'https://api.telegram.org/file/bot' + token + '/'

    def call(self, method, **payload):
        req = Request(self.base + method, data=json.dumps(payload).encode(),
                      headers={'Content-Type': 'application/json'})
        with urlopen(req, timeout=40) as resp:
            return json.load(resp)['result']

    def download(self, file_id):
        path = self.call('getFile', file_id=file_id)['file_path']
        with urlopen(self.files + path, timeout=25) as response:
            return response.read(LIMIT + 1)


def handle(update, api, owner, inbox):
    callback = update.get('callback_query')
    msg = callback.get('message', {}) if callback else update.get('message', {})
    sender = (callback or msg).get('from', {})
    if (sender.get('id') != owner or sender.get('is_bot') or msg.get('chat', {}).get('id') != owner
            or msg['chat'].get('type') != 'private'):
        return
    inbox.expire()
    if callback:
        match = re.fullmatch(r'(save|drop):([a-f0-9]{32})', callback.get('data', ''))
        if not match:
            return
        keep = match[1] == 'save'
        changed = inbox.decide(match[2], keep)
        api.call('answerCallbackQuery', callback_query_id=callback['id'],
                 text='Recorded' if changed else 'Already handled or expired')
        if changed:
            api.call('editMessageText', chat_id=owner, message_id=msg['message_id'],
                     text='Approved. Sync Memory within 24 hours of capture.' if keep else 'Draft discarded.')
        return
    if msg.get('text') == '/start':
        return api.call('sendMessage', chat_id=owner, text='Send a note, screenshot, captioned photo, short recording or document. Review each draft before saving.')
    try:
        note = extract(msg, api.download)
    except Exception as err:
        reason = str(err) if isinstance(err, CaptureError) else 'Could not process this file. Try a caption or transcript.'
        return api.call('sendMessage', chat_id=owner, text=reason)
    uid = inbox.draft(msg['message_id'], note)
    if not uid:
        return
    try:
        api.call('sendMessage', chat_id=owner, protect_content=True, link_preview_options={'is_disabled': True},
                 text=f"Draft · {note['kind']}\n\n{note['text']}\n\nTopics · {', '.join(note['tags'])}\n\nSave just this excerpt? Expires in 24 hours.",
                 reply_markup={'inline_keyboard': [[{'text': label, 'callback_data': action + ':' + uid}
                              for label, action in [('Save', 'save'), ('Discard', 'drop')]]]})
    except Exception:
        # Let long polling retry if Telegram did not deliver the review card.
        with inbox.connect() as db:
            db.execute("DELETE FROM items WHERE id=? AND state='draft'", (uid,))
        raise


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pair', action='store_true')
    args = parser.parse_args()
    os.umask(0o077)
    folder = Path.home() / '.parm-inbox'
    folder.mkdir(mode=0o700, exist_ok=True)
    keyfile = folder / 'key'
    if not keyfile.exists():
        with keyfile.open('xb') as f:
            f.write(secrets.token_bytes(32))
    key = keyfile.read_bytes()
    if args.pair:
        if not sys.stdout.isatty():
            raise SystemExit('Run pairing in a private terminal.')
        print(encode(key))
        return
    token, owner = os.getenv('TELEGRAM_BOT_TOKEN'), int(os.getenv('TELEGRAM_OWNER_ID', '0'))
    if not token or owner <= 0:
        raise SystemExit('Set TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_ID.')
    api = Telegram(token)
    inbox = Inbox(folder / 'inbox.db', key)
    server = HTTPServer(('127.0.0.1', 8765), handler(inbox))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    while True:
        try:
            inbox.expire()
            with inbox.connect() as db:
                offset = db.execute('SELECT next FROM cursor WHERE id=1').fetchone()
            updates = api.call('getUpdates', offset=offset[0] if offset else 0, timeout=25,
                               allowed_updates=['message', 'callback_query'], limit=1)
            for update in updates:
                handle(update, api, owner, inbox)
                with inbox.connect() as db:
                    db.execute('INSERT OR REPLACE INTO cursor VALUES(1,?)', (update['update_id'] + 1,))
        except Exception:
            print('Inbox unavailable. Check credentials, connectivity and bot polling.', file=sys.stderr)
            time.sleep(10)


if __name__ == '__main__':
    main()
