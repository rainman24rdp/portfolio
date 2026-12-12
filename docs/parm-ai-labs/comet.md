# 03 / Synthetic save and replay

The [local probe](../../tools/comet/check.mjs) tests the database boundary with one allowed phrase, `synthetic comet note`. It never ingests a conversation or opens the personal vault. No hosted app, webhook, OAuth client or ChatGPT plugin is installed. Do not deploy this test server.

## Reproduce on a disposable local Supabase stack

Use Node 24, installed portfolio dependencies and a local Supabase CLI stack on 127.0.0.1 port 54321 with email/password sign-in enabled. Confirm Docker points at that same local database. Supply only local keys, never a hosted project's environment. From the directory of the local Supabase stack run:

```bash
umask 077
supabase status -o env > /tmp/comet-local-keys.env
```

Use a private temporary directory for the environment file on a shared machine. From the portfolio root, replace the container name and path with your local values:

```bash
COMET_DB_CONTAINER=supabase_db_portfolio-db node --env-file=/tmp/comet-local-keys.env tools/comet/check.mjs
```

Remove the temporary key file after testing. The script creates two new tables and disposable identities. An existing table of either name stops setup. The initial admin client only creates and removes fixture users. The loopback transport receives an ordinary signed-in test client and an ephemeral process-local bearer credential. It exposes one tool and no general query, update, delete or list operation on memories. The fixture runs only for the test and removes its own tables and users on normal completion. An interrupted run may require inspecting leftover fixtures.

## What counts as a pass

- Missing or incorrect bearer credentials return 401. Extra fields or a different phrase return 400. No row exists yet.
- The harness sends a JSON-RPC tools/call for `save_memory` over local HTTP. PostgREST writes using the actor's Supabase session. A separate SQL connection confirms the returned ID.
- REST replay through POST /v1/memories returns 200, the same ID and replay=true. The original event still has exactly one row.
- An unenrolled user sees no rows and cannot insert. Eight simultaneous REST calls for a second UUID yield one 201 and seven 200 responses with the same receipt ID. Each distinct UUID is a separate intended save.
- The database derives the owner with auth.uid(). The unique constraint on owner and event ID handles concurrency. The text is fixed for this experiment. Before accepting general content, bind the idempotency key to a payload digest and reject changed content under a reused ID.

## Remaining phone test

Use a separate authorized staging host and isolated Supabase project. Implement HTTPS and an OAuth-protected remote MCP endpoint with audience validation, an explicit memory-write scope, owner mapping and revocation. Keep privileged credentials outside Dot and the client. The loopback harness only exercises a subset of the protocol. Validate a real plugin session before testing iMessage.

1. Assign a fresh event UUID to one test save. Preserve it through retries and any approval round trip. If the channel supplies no durable event ID, use a preassigned test UUID and require it in both calls.
2. From the verified phone send “save this: synthetic comet note”. Record whether Dot can call the tool, asks for in-app approval or lacks access. Stop if the channel cannot request explicit consent.
3. Verify the receipt against the independently committed staging row. Replay exactly the same event, check the same ID and a single row. Sending a second text can create a new event and does not prove replay safety.
4. Remove the test data and revoke the test grant. No background capture. Connecting the encrypted browser graph requires a separate reviewed import design.

[OpenAI plugin authentication](https://developers.openai.com/plugins/build/auth) · [Supabase Data API controls](https://supabase.com/docs/guides/api/securing-your-api)
