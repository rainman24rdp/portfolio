# Parimal.io

[parimal.io](https://parimal.io) is a personal portfolio and photography gallery built with React 19, React Router, Vite and Supabase. Vercel serves the compiled site. Visitors can browse photos, filter by category and open photo details. Enrolled administrators can manage the gallery and open the Experiment Lab.

**Shipping a change?** Follow the [production release guide](docs/production.md) before merging `preview` into `main`. This release requires a Supabase migration and an owner enrollment in the production project.

## Run locally

Use Node.js 24 and npm. From the repository root, install the locked dependencies and create a local development configuration on first setup.

```sh
npm ci
cp -n .env.example .env.development.local
```

Edit `.env.development.local` before starting Vite. Use a development project and its own bucket. Every `VITE_` value is visible in the browser. Never include database passwords, service-role keys or private tokens.

| Variable | Development value |
| --- | --- |
| `VITE_SUPABASE_URL` | Development project's HTTPS URL, or `/supabase` for the local Vite proxy |
| `VITE_SUPABASE_ANON_KEY` | Publishable key or legacy anon key for that same project |
| `VITE_STORAGE_BUCKET` | `portfolio-photos-dev` |

```sh
npm run dev
```

Open the address Vite prints, normally `http://localhost:5173`. The optional proxy expects a separately running local Supabase instance on port 54321. A production build requires an absolute Supabase URL. Vite loads `.env.development.local` during development only.

## Routes

| URL | Purpose | Access |
| --- | --- | --- |
| `/`, `/about` | Introduction and background | Public |
| `/photography` | Gallery, category filters and image details | Public |
| `/login`, `/forgot-password` | Sign in or request a recovery email | Public |
| `/reset-password` | Set a new password | Valid email recovery session |
| `/admin` | Upload, edit and delete photos | Enrolled admin |
| `/lab`, `/lab/<id>` | Dashboard and registered experiments | Enrolled admin |

Vercel can require a separate sign-in before it serves a preview. The portfolio then uses Supabase Auth. Preview and production have separate accounts, admin lists, photos and storage.

## Set up a development project

1. Create a dedicated public bucket named `portfolio-photos-dev` before applying [supabase-setup.sql](supabase-setup.sql) as project owner. The script creates the gallery schema and admin list, restricts writes and configures existing portfolio buckets.
2. Create or verify the intended owner in Supabase Authentication. Use the [enrollment procedure](docs/production.md#enroll-the-owner) against the **development** project with that user's UUID. Signing up or resetting a password never grants admin access.
3. In Authentication → URL Configuration, add the exact local callback, usually `http://localhost:5173/reset-password`. Allow each trusted preview callback separately. Keep the Supabase confirmation link in the recovery email template.
4. Test sign-in, a disposable upload, edit, deletion and sign-out. Admin membership is checked on entry, session changes and window focus. Database policies enforce each write.

**Upload privacy.** The gallery publishes original files and can display EXIF details, including GPS locations. Remove sensitive metadata before uploading. JPEG, PNG, GIF and WebP files up to 10 MiB are accepted, subject to stricter bucket settings. Filename, size and MIME checks cannot guarantee that an image is safe. Edits and deletions require the row's saved URL and path to match the configured bucket.

**Password recovery.** Start at `/forgot-password` and open the newest link in a browser with preview access. The recovery session stays in memory. Reloading after the link is consumed requires a fresh email. If a phone opens localhost, check the project's Site URL and allowed redirects in the [release guide](docs/production.md#configure-the-hosts).

## Verify a change

| Command | Checks |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run test:run` | Vitest component and API tests, including temporary loopback ports |
| `npm test` | Watch mode |
| `npm run build` | Vite production bundle in `dist/` |
| `npm run preview` | Local preview of the compiled bundle |
| `npm audit` | Published npm dependency advisories |

For **local Supabase only**, run `psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/access.sql` as database owner after setup. The test creates temporary users and objects in a transaction and rolls it back. Use the [read-only release query](docs/release-check.sql) for hosted environments.

## Parm AI Labs

Start with the [experiment journal](docs/parm-ai-labs/journal.md) for decisions, test results and open questions. The admin Lab has eight proposals and two linked prototypes. The browser runs no autonomous agents.

- [Vision and roadmap](docs/parm-ai-labs/README.md) · [OpenClaw review](docs/parm-ai-labs/openclaw.md) · [Pocket trial](docs/parm-ai-labs/pocket-software-engineer.md)
- [Memory, Twin and Dot graph import](docs/parm-ai-labs/memory.md)
- [Optional Telegram capture](docs/parm-ai-labs/telegram.md)
- [Synthetic Dot save and replay test](docs/parm-ai-labs/comet.md)
- [Hosted staging setup and OAuth enrollment](docs/parm-ai-labs/staging.md)

The [registry](src/config/experiments.js) drives cards, navigation and protected routes. For a research brief, follow an existing entry with a stable number, phase (or `null` for unscheduled), question, method and measure. For an interactive experiment, provide a component instead.

```js
// After importing GalleryStudy, register it alongside any existing entries.
export const experiments = [{
  id: 'gallery-study',
  name: 'Gallery study',
  status: 'wip',
  description: 'Compare photo layouts.',
  icon: '◇',
  tags: ['design'],
  requiresBackend: false,
  Component: GalleryStudy
}];
```

Choose a unique ID using letters, digits, hyphens or underscores. Status options are `idea`, `wip`, `active` and `archived`. The client bundle is downloadable. Keep sensitive data out of the registry and enforce permissions on each backend.

## Optional local API

`npm run server` starts a separate Express API on loopback port 3001. It requires a server-only `ADMIN_PASSWORD` and stores files locally. The React site talks directly to Supabase and runs independently of this API.

See [AGENTS.md](AGENTS.md) for contributor checks and agent workflows.

## License

MIT
