# Parimal.io

My personal portfolio and photography showcase.

**Live at [parimal.io](https://parimal.io)**

## Tech Stack

- **Frontend**: React 19, React Router, Vite
- **Backend**: Supabase (Auth, Storage, PostgreSQL)
- **Hosting**: Vercel
- **Testing**: Vitest, React Testing Library

## Features

- Responsive photography gallery with masonry layout
- Lazy loading images with smooth transitions
- Admin dashboard for photo management
- Supabase authentication

## Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Run tests
npm run test

# Build for production
npm run build
```

## Environment Variables

Create a `.env.local` file:

```
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## License

MIT

## Admin access and rollout

Use separate Supabase projects for development and production. Both the admin dashboard and the Lab require a signed-in user whose UUID is in `public.portfolio_admins`. A login alone grants no write access. Existing public photos and their metadata (including any GPS coordinates) remain public.

1. In the target Supabase project, confirm the gallery bucket is public and dedicated to this app. Create it if missing. Use `portfolio-photos-dev` for development or `portfolio-photos` for production and set `VITE_STORAGE_BUCKET` to match. Review the SQL before using a custom bucket.
2. Review existing policies and back up the database. Apply [supabase-setup.sql](supabase-setup.sql) as database owner. It restricts writes even when older permissive policies exist. The script applies size and MIME limits to existing portfolio buckets, so create the bucket first.
3. Identify the owner's verified **user UUID** in Supabase Authentication. Enroll that UUID from the trusted SQL editor before deploying the frontend. Only database administrators should edit membership.

```sql
insert into public.portfolio_admins (user_id)
values ('<verified-owner-uuid>') on conflict do nothing;
```

4. Verify a guest can browse photos and an ordinary signed-in account cannot write. With a disposable image, test admin login, upload, edit, deletion and logout. For local Supabase, run `psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/access.sql` as database owner. The test uses temporary fixtures and rolls back.
5. To revoke membership, delete only that UUID's row from `public.portfolio_admins`. Database checks apply on subsequent requests. The UI rechecks on entry, session changes and window focus.

Supabase accepts JPEG, PNG, GIF and WebP uploads up to 10 MiB, subject to stricter existing bucket limits. Use trusted original images. The browser and bucket check file properties, not full image contents. Check location metadata before publishing. Editing and deletion require a matching storage URL and path. Review legacy domains or moved files separately.

For a local Supabase instance on port 54321, set `VITE_SUPABASE_URL=/supabase` in `.env.development.local` alongside the local publishable key and development bucket. The Vite development proxy handles the relative URL. Production builds need the absolute project URL. Never put a service-role key in a VITE_ variable.

The optional `npm run server` API is independent of Supabase. It uses a separate `ADMIN_PASSWORD`, local files, and loopback port 3001. The React app does not require this server.

## Experiment Lab

Open **Experiment Lab** from the admin header or visit `/lab`. The registry starts empty. Add a component and an entry in `src/config/experiments.js` to create a dashboard card, sidebar link and protected route at `/lab/<id>`.

```js
// Import your component, then add an entry to the experiments array.
{ id: 'gallery-study', name: 'Gallery study', status: 'wip',
  description: 'Compare photo layouts.', icon: '◇', tags: ['design'],
  requiresBackend: false, Component: GalleryStudy }
```

Use unique IDs containing letters, digits, hyphens or underscores. Status options are `idea`, `wip`, `active` and `archived`. The compiled frontend is downloadable. Keep private data and credentials out of the registry and enforce permissions on every experiment backend.

## Password recovery

The sign-in page links to `/forgot-password`. In Supabase Authentication → URL Configuration, allow the exact `https://<deployment-host>/reset-password` redirect for each trusted deployment. Use a stable branch domain when possible. Keep the recovery email template's Supabase confirmation link. A protected Vercel preview requires Vercel access in the browser that opens the email.

The reset page uses a separate in-memory Supabase client. Reloading the page after the link is consumed requires a fresh email. Resetting a password does not grant admin membership.
