# Seed Memory from a private Telegram bot

This local prototype adds a capture channel to experiment 03. The Python worker can receive messages while the Lab is closed. No OpenClaw instance, cloud VM or hosted database change is required.

1. From your allowlisted Telegram account, DM the bot a note, link, screenshot, captioned photo, voice note or document. For example, send a photo with “Lighting idea for my next portrait shoot #photography”.
2. Review the extracted text and five suggested topics. Hashtags come first. **Discard** and resend with a better caption to correct a draft. **Save** queues only the displayed excerpt and topics.
3. On the paired computer, unlock **Personal Memory Engine** or choose **Telegram inbox → Sync now**. Sync within 24 hours of capture. Look for the topic under Context graph. Confirmed entries appear as observations. They cannot invent preferences or affect Twin votes. Record an explicit decision separately when warranted.

## Set up on the same computer as your Lab browser

Use a dedicated private bot from Telegram’s verified @BotFather. Keep group joining disabled. Use a new token dedicated to this worker. Only one long-polling client can own the bot. Do not reuse an OpenClaw bot or configure a webhook. Obtain your numeric Telegram user ID from your own Telegram account data export. Never put the token or pairing code in chat, Git, Vite variables or a shared terminal log.

Run from the repository root under a dedicated unprivileged account on a trusted machine. Use Python 3.11 or 3.12, Tesseract with English data, Poppler's pdftotext and FFmpeg. Install supported, patched versions and use OS resource limits and isolation for handling untrusted media. On Debian or Ubuntu the system packages are tesseract-ocr, tesseract-ocr-eng, poppler-utils, ffmpeg and python3-venv.

```bash
python3 -m venv "$HOME/.parm-venv"
source "$HOME/.parm-venv/bin/activate"
python -m pip install -r tools/inbox/requirements.txt
export PARM_WHISPER_MODEL="$HOME/.parm-whisper-en"
python -c 'import os; from huggingface_hub import snapshot_download; snapshot_download("Systran/faster-whisper-tiny.en",local_dir=os.environ["PARM_WHISPER_MODEL"],allow_patterns=["config.json","model.bin","tokenizer.json","vocabulary.txt"])'
python -B tools/inbox/test_agent.py
python tools/inbox/agent.py --pair
```

The final command displays the reusable pairing secret in a private terminal. Keep this separate from the vault passphrase. The speech model is a one-time download. Without it, use text transcripts.

```bash
read -rsp 'Bot token ' TELEGRAM_BOT_TOKEN
echo
read -rp 'Your numeric Telegram ID ' TELEGRAM_OWNER_ID
export TELEGRAM_BOT_TOKEN TELEGRAM_OWNER_ID
python tools/inbox/agent.py
```

Keep that terminal running. In another terminal start the configured local portfolio with `npm run dev -- --host 127.0.0.1 --strictPort`. Sign in as an enrolled administrator at `http://127.0.0.1:5173/lab/personal-memory-engine`. Create or unlock a real vault. Expand **Telegram inbox**, enter the pairing secret and choose **Pair and sync**. The demo never imports personal records. Try a harmless test message first.

## Limits and privacy

- Telegram bot chats are cloud chats without end-to-end encryption. Telegram receives the original message, attachment and bot reply. Discarding or forgetting locally cannot erase Telegram history. Avoid sensitive data. The bot never executes message instructions or follows shared links.
- Inputs are limited to 8 MiB. English OCR reads JPEG and PNG text. Ordinary photos need captions for meaning. No scene recognition or location extraction. Audio is limited to two minutes. UTF-8 TXT, CSV, Markdown and the first five pages of text PDFs are supported. The draft is capped at 1,200 characters. Full files are not archived by the worker.
- The worker stores encrypted drafts and its key separately under the same account in ~/.parm-inbox. Protect the account and disk. The queue is not protected against someone controlling that host. The key cannot decrypt the browser vault. Pending and approved rows expire after 24 hours, with cleanup on the next poll or access. Acknowledged and discarded bodies are cleared. The browser keeps random receipt IDs for retry suppression, pruned on subsequent imports.
- Only the two local Vite origins on port 5173 are supported. The browser presents a derived credential to the loopback bridge on port 8765. Do not expose this port. A different device, Vercel deployment or remote VM cannot sync through this bridge. Sync imports up to 50 items per batch. Repeat for a larger queue.
- **Disconnect** removes pairing from this vault. Stop the worker and revoke the Telegram token at BotFather to end capture. For a compromised pairing code, stop the worker and retire its local key and queue together before pairing again. Existing exported copies are separate.
