# Comet staging security review · 2026-12-12

**Decision** — Keep enrollment empty until the Dev consent origin, token hook and exact registered callback are verified. No authorization to ingest personal data follows from this review. This is a first-party review and synthetic integration test, with no independent security certification.

## Trust boundaries

The user's phone, Dot, ChatGPT's OAuth client, Supabase Auth, the Edge Function, PostgREST and the browser vault have separate responsibilities. Content sent to Dot can remain outside our control. The vault passphrase, session credentials, client secrets and raw personal material must stay out of messages, Git and test logs. Only a fixed phrase is in scope. Receipt visibility belongs to a direct authenticated admin session.

| Risk | Control | Evidence and limits |
| --- | --- | --- |
| Wrong environment | Separate project and Dev-only build switch | Dev discovery is live. Check the configured Site URL before registration. No production changes. |
| Disclosure through database metadata | Revoke direct authenticated table reads. Restrict status to an owner's active direct session. | Supabase's repeat advisor check no longer names the staging tables. Gallery and admin schema visibility warnings remain. Discoverability alone does not imply readable private rows. |
| Excess delegated privileges | Enrollment binds one client, owner and event for at most one hour. Check exact resource audience, session, active consent and expiry at write time. | Local rolled-back SQL verifies direct admin access, delegated isolation, replay, refusal of other event IDs, revoked consent and expiration. Recheck with a live grant. |
| Consent confusion | Check the pending authorization against the registered callback, S256, expected resource and identity scopes. Recheck before approval. Restrict framing and referrer forwarding on the consent route. | SQL and UI tests cover simulated requests. The provider advertises both plain and S256. Plain requests fail our consent check. Verify real browser redirects and headers after deployment. |
| Duplicate or unexpected input | Database generates the event ID at enrollment. Unique owner/event constraint and fixed body. | Local SQL and handler tests. One event bounds stored rows, not network requests or costs. |
| Credential theft | No service key in the ingestion handler. No OAuth sessions or clients enrolled at review. | Dev's admin had no verified second factor and leaked-password protection was disabled. Enable supported protections and verify MFA enforcement in the app before expanding scope. |
| Data loss or excess retention | Keep the experiment synthetic and remove the specific test record after validation. | Export/restore testing covers a synthetic graph, not hosted database recovery or external-service retention. |

## Conditions for a live test

Follow the [staging checklist](staging.md). Verify an ordinary Dev login still works after enabling the token hook. Check exactly one tool is discoverable. Inspect the identity scopes on the owner consent screen. Never accept additional permissions silently. Validate the issued audience and client via server-side checks without printing tokens. Repeat one event and verify one receipt in both the database and the dashboard. Revoke, then confirm a retry fails. No autonomous retries or unattended ingestion.

## Emergency stop

Remove the specific row from parm_stage.clients to stop future writes under that enrollment. Revoke the grant in Auth and disconnect the private plugin. Existing receipts remain until separately removed. Check for unexpected rows using IDs and timestamps only. Review redacted provider logs and rotate affected credentials if needed. Do not disable the portfolio's admin guard or weaken authorization to recover access.

## References

- [OAuth Security Best Current Practice, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700)
- [Supabase OAuth token security and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security)
- [OpenAI plugin authentication](https://developers.openai.com/plugins/build/auth)
