# Working on parimal.io

This is the current portfolio and photography app. Run commands from this repository's root. Check `git status --short --branch` before editing and preserve work in progress. Check the target branch before assuming a feature exists.

## Start and verify

- Install with `npm ci`. Run `npm run dev` for Vite, normally on port 5173.
- Read `.env.example`. Use an ignored local env file with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_STORAGE_BUCKET`. Confirm the project and bucket are for development before writing test data.
- When the local Vite proxy is configured, `VITE_SUPABASE_URL=/supabase` connects to a separately running local Supabase instance on port 54321. Verify the schema, bucket and policies against the fields used in `src/pages/Admin.jsx`. See README for the database setup, admin enrollment and local policy tests.
- The React app uses Supabase directly. `npm run server` starts a separate Express photo API on 3001 and requires a server-only `ADMIN_PASSWORD`. Start it only for work involving that API.
- Run `npm run test:run`, `npm run lint` and `npm run build` for app changes. Report what ran, failures and any unverified behavior. Use the real context providers in component tests and mock external calls.
- For gallery or auth changes, check anonymous browsing, unauthenticated admin redirects, login, upload, edit, deletion and logout as relevant. Use disposable fixtures and remove only data created for the test.

## Design and accessibility

- Use [Frontend Design](https://agenticskills.io/skills/frontend-design) for visual direction. Preserve the site's voice, typography and CSS variables in `src/index.css` unless redesigning them is part of the request.
- Verify affected routes on mobile and desktop. Check keyboard navigation, focus return from dialogs, meaningful image descriptions, contrast and reduced motion. Follow [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- Test loading, empty, error and populated galleries. Keep image proportions, reserve space while loading and avoid downloading full-size originals for every thumbnail.

## Security and privacy

- Use [Cloudflare's security audit skill](https://github.com/cloudflare/security-audit-skill) as a reference for defensive reviews. Focus routine reviews on the changed behavior, affected data and regression tests.
- Treat every VITE_ variable as public. Keep service-role keys, passwords and session tokens out of client code, commits, logs and screenshots.
- Enforce permissions in database row-level security, storage policies and server handlers. Verify anonymous users cannot modify photos. A protected React route only controls navigation.
- Validate upload content, size and filenames on the server. Check both the original image and stored metadata for GPS coordinates before publishing. Get explicit direction before changing location visibility or deleting existing media.
- Keep the Lab under the shared admin route guard. Keep secrets out of the client-side registry. Test direct links, guest redirects, revoked membership and sign-out.

## Running an agent loop

Use one agent for a small, tightly coupled fix. When parallel work is requested, split by file ownership and give one integrator responsibility for shared contracts.

1. **Define the outcome.** Write an observable success case and a failure case. For example, an enrolled admin can edit a photo and an ordinary signed-in user cannot.
2. **Assign independent work.** Give each worker a scope, files it can change, constraints and a test command. Keep shared files with one owner. A reviewer can work read-only.
3. **Integrate and measure.** Check the combined diff, rerun tests, lint and build, then exercise the real user flow. Worker reports alone cannot verify integration.
4. **Review independently.** Ask what could still fail after the tests pass. Require a concrete scenario and file reference. Check the finding before changing code.
5. **Repeat only the failed part.** Add a regression check, fix the issue and rerun the affected checks plus the integration suite. Stop once the acceptance cases pass and material findings are resolved. Record remaining limits and deployment prerequisites.

Example prompt:

> Coordinate independent workers for the photo operations and local API. Keep routing and database ownership with the integrator. Have a separate reviewer check access revocation and partial failures. Reproduce each material finding, fix it, then verify the integrated app locally. Report the evidence and leave production unchanged.

## Parm AI Labs records

For changes to Lab experiments, update [the journal](docs/parm-ai-labs/journal.md) with the decision, evidence, limitations and next test. Keep the [registry](src/config/experiments.js) and relevant guides consistent with what runs. Distinguish outside reports, local tests and hosted verification. Use synthetic fixtures and keep personal records, tokens and raw exports out of Git.
