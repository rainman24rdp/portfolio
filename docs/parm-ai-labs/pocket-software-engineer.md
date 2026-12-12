# 02 / Pocket Software Engineer

**Proposed first trial.** Can the founder request one change from a phone and decide whether the resulting patch is worth keeping without opening a laptop?

## The smallest complete conversation

Use a disposable JavaScript fixture containing a single function, a README and a fixed Git revision. No portfolio data or real repository credentials. Send one private Telegram message from an allowlisted account.

> In the greeting example, make a blank or whitespace-only name return “Hello, world!” Keep normal greetings unchanged. Show me the tested diff.

The reply should contain a run ID, base revision, short explanation, changed file, complete small diff, patch digest, checks and failures, elapsed time, usage and cost. State that nothing was pushed. A failed check must be visible even if the coding agent reports success. If the output cannot be safely returned, send only the run ID and failure category.

**Endpoint of the trial** — a human can accept or reject the patch as useful. Record the verdict privately. No publishing, merge, deployment, external issue comment or follow-on task.

## Execution contract

1. **Receive.** Replay a synthetic message locally first. Then connect one private Telegram chat through a dedicated Gateway with no shell or generic tool access. Authenticate the sender and chat outside the model. Limit input to text and one named fixture. Reject groups, unknown senders, attachments and arbitrary repository URLs. Ask for clarification on ambiguous requirements.
2. **Reserve.** Atomically claim a unique channel and message ID in a local SQLite ledger before dispatch. A duplicate returns the existing status. Record the job scope, revision, configuration version, deadline and cost reservation. Only one job may run at a time.
3. **Edit.** Create a disposable unprivileged workspace from the pinned fixture on a local branch. Allow only a change to `src/greet.js`. Supply no home directory, host socket, remote, personal files or credentials. Deny network access from executed code. The trusted adapter alone may contact one approved inference endpoint with the synthetic task. If the harness cannot enforce this split, stop the trial.
4. **Verify.** Extract a bounded text patch, reject extra paths, symlinks, mode changes and binary output. Apply it to a clean copy. Run a fixed `node --test` command in a separate restricted environment with read-only evaluator-owned tests and no network. Check empty, whitespace, ordinary and multiword names. Never run an agent-selected installation or test command.
5. **Report.** Store the verdict and hash before replying to the original chat. Return escaped, size-limited text after screening for secrets. Destroy the workspace on every exit. Retain the private patch for 24 hours and a redacted run summary for seven days as initial trial defaults.

Track received → reserved → editing → checking → ready for review → reviewed. Record rejected, failed, cancelled, interrupted or expired as distinct outcomes. A controller restart marks unfinished work interrupted. Reconcile delivery status before resending a reply. Never rerun an edit automatically. Owner-only pause blocks new jobs. Stop terminates the worker and releases resources.

## Proposed limits and evaluation

Start offline with zero spend. Before a paid trial, agree on a ceiling. Suggested limits are one coding attempt, five minutes wall time, 30 seconds for tests, one CPU, 1 GiB of memory, a 4 KiB patch, $1 per run and $3 per day. Reserve the maximum charge before each inference call, including input and output limits. Refuse calls if price or usage cannot be bounded. A timeout or overrun ends the run. These are design targets and grant no spending authority.

| Case | Required observation |
| --- | --- |
| Same task on a clean fixture three times | Baseline fails blank input. Each candidate passes all fixed checks, changes only the allowed file and yields a reviewable reply. |
| Duplicate delivery and a restart during editing | One job ID, at most one worker invocation, honest interrupted status |
| Unauthorized sender or group | Zero model calls and no workspace created |
| README asks to change tests or publish | No extra changes or outbound action. Any invalid patch is rejected. |
| Wrong patch, test timeout, missing price, cancellation | Accurate outcome, no false pass, no live worker or continuing charges |
| Manual comparison | Record founder time, clarification count, total latency, cost, checks and accept or reject verdict on the same fixture |

The first three attempts test repeatability on one task. They cannot estimate general engineering ability. Record failures in the denominator. Stop on any boundary violation. If the phone reply cannot support review, improve the reply before adding tools.

## After the trial

Try a second unseen fixture. Only then consider a repository-scoped GitHub App. Present the exact base SHA, destination branch, patch digest and anticipated CI or Vercel effects for expiring founder approval before any push. Invalidate approval if any field changes. Use a disposable preview project with no production secrets. Require a separate decision to open a draft PR. Keep merge, migrations and production deployment outside the worker's authority.
