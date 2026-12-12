# Personal Memory Engine · Experiment journal

[Lab roadmap](README.md) · [Prototype guide](memory.md) · [Registry](../../src/config/experiments.js)

## 2026-12-12 — Can a phone message become a verifiable memory?

**Status** — Local prototypes and synthetic tests. The iMessage-to-Lab workflow remains unverified. No personal memory dataset was used. These checks measure software behavior. We have no results yet on long-term recall, accuracy of inferred preferences or usefulness of reminders.

### Decisions

- Focus on 03, Personal Memory Engine. Treat 05, Digital Twin, as a downstream experiment. The founder controls what is saved. No background ingestion.
- Try iMessage with ChatGPT Dot first because capture and review should be possible from an iPhone. [OpenAI documents](https://developers.openai.com/codex/dots/channels/) one-to-one texting, photos and voice. Test actual delivery separately. File attachments over iMessage remain uncertain. The JSON handoff used pasted text.
- Keep Dot's notes, a private Space and the browser vault distinct. The vault is currently local to one browser and origin. A user-controlled database is the proposed durable record. A weekly review has not been scheduled.
- Keep [Telegram](telegram.md) as an optional local experiment. Defer Twilio, a dedicated Mac, AWS and [OpenClaw](openclaw.md) until we know what the phone workflow lacks.

### 03.1 · Capture and graph portability

**Reported by Dot.** Dot tested SQLite, graph traversal, saved files and a temporary private Space with fabricated data. It reported that it could reopen the graph and restore an export. Cross-session persistence of its cloud disk remains uncertain. See [Dot privacy and deletion controls](https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs).

**Reproduced in the Lab.** Imported the [six-node fixture](../../src/pages/lab/memory/synthetic.json) and checked all five directed relationships. The person-to-project-to-decision path retained both source IDs. Removing the project left five nodes and two edges after reload. The saved JSON restored the full graph. The export covers this graph only. The [topic map](memory.md) separately shows co-occurrence in saved notes.

**Other local checks.** Tested synthetic speech transcription, screenshot OCR, pairing, queue acknowledgement and encrypted browser storage. No real Telegram delivery was tested. The [read-only MCP reader](../../tools/parm-context.mjs) searched selected snapshots in a local protocol test. A running OpenClaw instance was not connected.

### 03.2 · Authenticated write and replay

**Reported by Dot.** An external request carried synthetic JSON and a throwaway header. A separate temporary mock rejected invalid credentials and returned a stable ID on retry. Neither test wrote to a hosted Supabase project. Secure persistence of arbitrary credentials in Dot remains unverified.

**Reproduced locally.** The [comet test](comet.md) sent one event through a local MCP handler, verified the committed ID in Supabase and replayed the event over REST. The ID stayed the same and the table contained one row. Eight simultaneous requests for a second event produced one creation and seven replays. Invalid requests and access from an unenrolled user were rejected. Test accounts and tables were removed.

**Next check.** Verify isolation of an authorized staging project, then test a scoped OAuth connection to a remote service exposing only save_memory. Send “save this: synthetic comet note” from the verified phone. Record any approval prompt, verify the receipt independently, replay the same event ID and confirm exactly one row. Verify how a reviewed record reaches the Lab. Do not infer automatic graph population from a successful database insert.

### Reproduction and lessons

- Run `npm run test:run`, `npm run lint`, `npm run build` and `python3 -B tools/inbox/test_agent.py` with [the inbox dependencies](telegram.md). The latest local runs passed 59 app tests and four inbox tests. The [database probe](comet.md) runs separately.
- Chromium checks covered 320, 390 and 1366 pixel widths. Direct checks on iPhone Safari are still pending. Narrow graph layouts initially clipped nodes. The default decision form initially omitted priorities. Both issues were corrected, with a [regression test for decision capture](../../src/pages/lab/memory/Memory.test.jsx).
- The next research evaluation should compare recall against keyword search on held-out queries and test forgetting. Keep separately exported copies in scope when assessing deletion.

## How to add an entry

Append the date, research question, decision, environment, synthetic fixture, checks, observations, failures and next test. Attribute external reports and link reproducible evidence. Record deployments separately from local checks. Keep personal messages, private exports, credentials and raw traces outside Git.

### 03.3 · Hosted staging, 2026-12-12

Verified the production site points to a different Supabase project from Dev. Applied a separate private schema on Dev and deployed the [comet endpoint](staging.md). The live endpoint advertised one tool. A request without credentials returned a 401 challenge and an invalid bearer token was denied. A rolled-back Dev transaction showed an owner could see the synthetic receipt while a simulated delegated session could see neither the receipt nor admin membership. No personal memory was used.

A separate local transaction exercised the token hook, audience check, grant, replay and read separation using a fictional client. The first attempt could not assume the Auth role under the standard local database account. Running the disposable test under the local Supabase administrator succeeded. The consent page and receipt display were tested with simulated responses. The Dev OAuth server was disabled at initial discovery. A real OAuth grant, plugin registration, Dot invocation and iMessage receipt remain outstanding. No production changes.

### 03.4 · OAuth security review, 2026-12-12

Dev discovery now advertises authorization code flow, S256 and no dynamic registration endpoint. The public signing key uses ES256. Discovery does not verify the consent origin, token hook or a real grant. At review there were zero registered clients, OAuth sessions, enrollments and receipts.

Applied the Dev-only follow-up migration. Removing direct authenticated table reads cleared staging table names from the Supabase GraphQL advisory. A local transaction tested the one-event limit, active consent, audience, replay, S256 preflight, direct-session read, expiry and revocation. Added consent checks and tests for changed scopes and disappearing enrollment. See the [threat model and remaining checks](security.md). Next verify the Dev Site URL and custom token hook before starting an owner-approved plugin connection.
