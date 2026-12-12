# Release preview to parimal.io

Use this checklist for the first release of admin membership, password recovery and the Experiment Lab. The database and Vercel are separate deployments. **Apply the database changes and enroll the production owner before merging.** Otherwise the new app will deny access to Admin and Lab.

| Target | Git branch | Supabase project | Public bucket |
| --- | --- | --- | --- |
| Preview | `preview` | Portfolio - Dev | `portfolio-photos-dev` |
| Production | `main` | Portfolio | `portfolio-photos` |

## Review the candidate

- [ ] Review the [GitHub comparison](https://github.com/rainman24rdp/portfolio/compare/main...preview). Record the candidate SHA, current main SHA and last working production deployment URL. Review any newer commits before continuing.
- [ ] In a clean checkout of the candidate run `npm ci`, `npm run lint`, `npm run test:run`, `npm run build` and `npm audit`. A successful build alone does not verify runtime credentials.
- [ ] Test the deployed preview on desktop and mobile. Check the gallery, guest redirects, password recovery, Admin, Lab and logout. Use a disposable development image for upload, edit and deletion.
- [ ] Confirm the change set contains no local environment files, uploaded photos, credentials or temporary accounts.

## Configure the hosts

- [ ] In Vercel, confirm the linked repository is `rainman24rdp/portfolio`, the production branch is `main`, and `parimal.io` belongs to this project. Confirm the build uses `npm run build`, output `dist` and the SPA rewrite in [vercel.json](../vercel.json).
- [ ] Check Production-scoped `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` against **Portfolio** and set `VITE_STORAGE_BUCKET=portfolio-photos`. Check the Preview scope separately against **Portfolio - Dev**. Vite embeds these at build time. Rebuild after changes. Never promote a development-configured artifact directly to production.
- [ ] In production Supabase → Authentication → URL Configuration, set Site URL to `https://parimal.io` and allow `https://parimal.io/reset-password`. Confirm the canonical hostname and add another exact callback only if the app serves that origin too. Verify the recovery template and email delivery settings.
- [ ] Keep preview and localhost redirects in the development project. For preview, use the verified branch hostname plus `/reset-password` or allow the exact deployment callback. A new deployment-specific hostname needs its own entry. If a link opens localhost, correct the allowlist and request a fresh link.

## Prepare the database

- [ ] Confirm that a current database backup can be restored. Preserve the existing grants, policies and bucket configuration. Back up original storage files separately because database backups cover storage metadata only. Pause gallery edits during the change.
- [ ] Run [release-check.sql](release-check.sql) as owner in the production SQL editor after replacing the origin placeholder with the production project URL. Save the counts privately. Check that the bucket exists and is public, and that missing objects and URL mismatches are zero. Investigate exceptions before editing or deleting media. Confirm published coordinates are intentional.
- [ ] Confirm the intended owner has a verified production Auth account and a known UUID. Prepare the enrollment statement below. Do not infer ownership from an email prefix or copy a development UUID.
- [ ] Review and run [supabase-setup.sql](../supabase-setup.sql) from the candidate commit once as production database owner. It adds missing columns, creates the admin list, changes grants and policies and limits portfolio uploads. It does not copy development accounts, photos or files.

## Enroll the owner

In the intended project's trusted SQL editor, replace the placeholder with the verified Auth UUID. Run this immediately after setup. Check that the result is true.

```sql
insert into public.portfolio_admins (user_id)
values ('<verified-owner-uuid>') on conflict do nothing;

select exists (
  select 1 from public.portfolio_admins
  where user_id = '<verified-owner-uuid>'
) as enrolled;
```

- [ ] Rerun [release-check.sql](release-check.sql). Photo count should be unchanged. Expect the admin table, 11 restrictive write policies for this migration, guest SELECT and no guest write grant. A table grant alone does not establish effective row-level access. Check actual guest and admin behavior too.
- [ ] Confirm the bucket limit is at most 10 MiB and supported MIME types include the image formats you intend to publish. Verify public browsing still works. Do not run the local fixture script against a hosted project.

## Merge and verify

- [ ] Open a pull request with base `main` and head `preview`. Review the final diff and checks. Merge the approved revision and confirm Vercel built the resulting main commit for Production.
- [ ] Open [the gallery](https://parimal.io/photography) in a signed-out browser. Verify images and details load, deep links survive refresh, and [Admin](https://parimal.io/admin) and [Lab](https://parimal.io/lab) redirect to sign-in.
- [ ] Sign in as the enrolled owner. Verify Admin and Lab load and the production photo count matches the baseline. Open a research brief and reload its direct URL. Check that an ordinary account cannot enter either dashboard.
- [ ] With approval to publish a test image, use a disposable photo with no identifying metadata. Verify upload, edit, refresh and deletion, then confirm the database and storage return to baseline. Otherwise keep write testing on preview.
- [ ] Verify sign-out, then test [recovery](https://parimal.io/forgot-password) with a designated test account. Confirm email returns to the production domain and the new password works. Avoid resetting the owner's password as a release check.

## Recovery and rollback

| Symptom | Response |
| --- | --- |
| Public pages fail after deployment | Roll back to the recorded working **production** deployment in Vercel. Recheck the gallery and revert the release through GitHub before the next production build. |
| Admin access required | Verify the project, signed-in UUID and membership row. Correct enrollment in the trusted SQL editor. Keep row-level security enabled. |
| Photo edits or deletes fail | Compare the configured bucket, saved URL and file path. Check row and storage permissions. Reconcile any reported leftover file before retrying. |
| Migration fails | Stop the rollout. Verify the transaction rolled back and compare the baseline. If already committed, use a reviewed corrective migration based on the saved grants and policies. |
| Wrong account enrolled | Remove only that UUID from the admin list and verify access is denied. |

Rolling back Vercel leaves Supabase unchanged. Keep restrictive policies in place when reverting the UI. A database restore can discard newer data and requires a separate decision.
