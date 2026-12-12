# Comet · Hosted staging

**Dev only.** The [schema](../../tools/comet/hosted/stage.sql), [security migration](../../tools/comet/hosted/harden.sql) and [Edge Function](../../tools/comet/hosted/index.ts) target Portfolio - Dev. Production uses a separate Supabase project. Do not run this migration as part of production setup. The dashboard appears on `/lab` only for the Dev build behind the admin guard. Receipts are separate from the encrypted vault.

- MCP endpoint `https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp`
- REST endpoint `https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/v1/memories`
- Only tool `save_memory`. Input is the literal phrase `synthetic comet note` and the single UUIDv4 preassigned at enrollment. The database fixes the body and derives ownership. The same owner and event ID always resolve to one receipt.
- Metadata and discovery are public. Supabase gateway JWT enforcement is off for discovery. For every write the handler passes the caller token to PostgREST for verification using the server's anonymous project key. No privileged key is used. The RPC requires the correct audience, an enrolled owner/client pair, a non-deleted OAuth client a matching event, an active session, a current consent and an unexpired enrollment. The identity scope alone confers no write access.
- Direct signed-in owners can view the latest ten receipts. OAuth sessions cannot see the admin membership row used by the gallery write policies, staged client list or receipts. No client is enrolled by default.

## Security boundaries

The [staging review](security.md) records what was verified and the limits of this trial. The consent page checks the pending request against Supabase before displaying approval and again before submitting it. It requires PKCE S256, the exact resource, a single matching ChatGPT callback, an enrolled manual client and an active direct session. Only openid, email and profile identity scopes are eligible, and openid must be present. Stop if a client asks for broader access. Do not pass a real note, account password, access token or client secret through this test.

## Activation checklist

1. In the Dev project's Authentication settings enable [OAuth Server](https://supabase.com/docs/guides/auth/oauth-server/getting-started), authorization path `/oauth/consent`, dynamic registration off. Verify the Site URL is the stable, trusted **Dev** origin running this build and can serve the consent route. If it points elsewhere, review the effect on password recovery and other redirects before changing it. The route must remain accessible to the owner through any Vercel protection. Verify asymmetric signing is available for OpenID and the discovery endpoint advertises PKCE S256.
2. In Dev Auth Hooks, check for an existing custom access token hook. Do not replace another hook. If free, select the Postgres function `public.parm_stage_claims` as the custom access token hook. Check a direct Dev login and the admin panel. The hook leaves ordinary claims unchanged. It binds the resource audience for enrolled clients only.
3. In ChatGPT web, use Plugins → Add custom MCP server with the MCP URL above. Choose OAuth with a predefined client. Use exactly the callback supplied by ChatGPT for this server. Register a dedicated PKCE client on Dev with that single callback. Prefer a public client if supported. Enter any client secret only in the provider's secure configuration UI. Never share it in messages or Git. See [OpenAI authentication](https://developers.openai.com/plugins/build/auth) and [plugin setup](https://developers.openai.com/plugins/deploy/connect-chatgpt).
4. Verify the client ID, callback and intended Dev admin, then enroll that exact pair with a short expiry. Example for the Dev SQL editor, substituting the two verified UUIDs:

```sql
insert into parm_stage.clients (client_id,owner_id,expires_at)
select id, '<owner-uuid>'::uuid, now() + interval '1 hour'
from auth.oauth_clients
where id = '<registered-client-uuid>'::uuid and deleted_at is null and registration_type = 'manual'
returning event_id, expires_at;
```

5. Connect the private plugin, review the consent page and confirm only the synthetic tool appears. Verify the returned access token works with the resource audience and that the provider sends the expected client claim before proceeding. If the provider or client rejects discovery or token exchange, stop here. Do not fall back to a static credential or relax audience checks.
6. Enable the plugin for the intended Dot. Supply the exact event UUID returned by enrollment in the test instructions and require the same ID on replay. Then text **save this: synthetic comet note**. Record any approval prompt. Compare the receipt with **Dot inbox · Staging** on the Dev Lab dashboard. Refresh after retry and independently count one committed row for that owner and event. A different UUID must be denied.
7. After the trial revoke the OAuth grant and remove the specific enrollment. Remove only the synthetic receipt for the test event. Check that a subsequent write is denied. Disconnect the plugin when idle. Never send personal memories to this test.

## Verification

The [handler tests](../../tools/comet/hosted/handler.test.js) cover tool discovery, challenges, input restrictions and confirmed receipts. [UI tests](../../src/pages/lab/Comet.test.jsx) use simulated responses. For a disposable local Supabase instance with an enrolled synthetic admin and no staging schema, exercise the exact migration and [transaction test](../../tools/comet/hosted/check.sql) as local supabase_admin:

```bash
{ sed '/^commit;$/d' tools/comet/hosted/stage.sql; sed '/^begin;$/d; /^commit;$/d' tools/comet/hosted/harden.sql; cat tools/comet/hosted/check.sql; } |
  docker exec -i supabase_db_portfolio-db psql -Xq -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
```

This test rolls back all changes. Simulated claims do not verify a real OAuth exchange. See the [journal](journal.md) for observed results.
