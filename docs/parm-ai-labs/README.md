# Parm AI Labs

> A laboratory that continues experimenting even when its founder is asleep.

The founder chooses the questions, authorizes resources and decides what ships. Specialized agents can work between conversations on bounded tasks. Each run should leave enough evidence for someone else to reproduce the attempt, dispute the conclusion and decide what to try next.

## Starting point

The [experiment registry](../../src/config/experiments.js) is the source of truth for stable numbers, slugs, questions, proposed methods, measures, phases and status. Experiments 03 and 05 were brought forward as linked [browser prototypes](memory.md). Eight remain proposals. The [experiment journal](journal.md) records the current focus on 03, synthetic checks and unresolved questions. No live capture agent is connected.

The existing React 19 and Vite app uses [React Router](../../src/App.jsx), Supabase Auth and admin membership. The lazy [Lab](../../src/pages/lab/Lab.jsx) at `/lab` sits outside the public layout. Its dashboard and direct links render read-only briefs or an optional custom component. The gallery uses Supabase directly. Its optional Express photo API has no role in agent execution. Vercel serves the built site. Closing a browser must have no bearing on the lifetime of a future job.

Use these labels consistently across the registry and any future journal.

| Label | Evidence required |
| --- | --- |
| Proposed (`idea`) | A falsifiable question, method and measure |
| In progress (`wip`) | Implementation under way with a linked change and a remaining acceptance check |
| Active (`active`) | A runnable protocol, an owner and a dated run record with a next evaluation |
| Archived (`archived`) | A closing note with the reason for stopping and known limitations |

A running job is a separate state. A failed experiment can be valuable. Publish a result only with its baseline, sample size, protocol version, observed outcome and limitations.

## Original sequencing and evaluation goals

1. **Foundation — 02 Pocket Software Engineer.** [Review OpenClaw](openclaw.md), test isolation and permissions offline, then [try one phone request](pocket-software-engineer.md). Keep the first deliverable a local patch. Add reviewed draft PRs and previews only after the failure cases pass. Before enabling unattended schedules, demonstrate cancellation, restart recovery, budget enforcement and a complete audit trail.
2. **Research — 01 Autonomous Research Lab and 07 MCP Discovery & Evaluation Lab.** Start with one reproducible open benchmark and one owned tool fixture. Share a versioned run format, private artifact storage and a deterministic evaluator. Repeat the same runs after restart. Build a private read-only run list when reviewing logs becomes cumbersome.
3. **Comparisons — 04 Agent Society, 08 Self-Improving Agent, 09 Predictive Intelligence Engine and 03 Personal Memory Engine.** Establish solo, unchanged, base-rate and keyword baselines respectively. Give agents distinct objectives, tools and memories. Compare at matched budgets. Keep held-out cases outside worker access. Test forgetting across source records, embeddings and caches before consenting to personal inputs such as photos, documents, conversations, ideas and voice notes.
4. **Convergence — 05 Digital Twin and 10 Project Gengar.** Test predictions in shadow mode, including communication preferences. Integrate only components that beat their baselines. Require opt-in for proactive contact and quiet hours. Explore voice, mobile, desktop and dedicated hardware after measuring usefulness and interruptions.

**06 Autonomous Startup Studio** has no phase assigned. Start with an evidence review once the sourcing process is repeatable. Customer outreach, spending and publishing a landing page are separate founder decisions.

## Operating model

The smallest loop is a private message, a scoped job, a disposable worker, an independent check and a reply. Store the job before dispatch. Record a short decision summary with evidence and uncertainties. Ask for clarification if the scope is ambiguous. Propose a follow-up without automatically expanding the original authorization.

- Keep each agent's role, model, tools, workspace, budget, stop conditions and evaluation version in reviewed configuration. Separate personal and professional hosts, identities, credentials and storage. Give workers no permission to change the scheduler, policy, evaluator or their own configuration.
- Treat messages, repositories, papers and tool output as untrusted data. Only the trusted controller can authorize actions. Require explicit, expiring, single-use approval tied to the exact artifact and destination for external writes, destructive operations, new access, publication or changes to spending limits. Reject changed artifacts.
- Prefer local storage and a single supervised runtime. Default to no network and no secrets in workers. Stop on missing cost data or exhausted time, calls or spend. Pause dispatch and terminate workers independently of the model. Reconcile interrupted jobs before retrying.
- Keep a private append-only event history with run ID, timestamps, versions, scoped actions, transition reasons, usage, costs, checks, artifact hashes and approval receipts. Minimize inputs, redact logs, expire artifacts and support deletion of memory and derived indexes. Never log credentials or hidden reasoning.
- Evaluate cloud models and local Ollama against the same frozen cases. Introduce Postgres or Supabase when concurrency warrants it, pgvector when retrieval tests justify it and OpenTelemetry or Langfuse after a redaction review. Keep the runtime replaceable behind the job and result formats.

## Two audiences

**Private operations.** Extend the existing admin Lab gradually. Start with run status, failures and links to private evidence. Later add active agents and responsibilities, schedules, timelines, approvals, tokens and cost, artifacts, evaluation trends and memory changes. Authenticate and authorize every operation server-side. The JS bundle is public even with an admin route guard. Keep private records outside this repository. Never expose a gateway token to the browser.

**Public research journal, proposed only.** Keep the existing gallery, typography, white space and restrained green accent. Add a lowercase “labs” link alongside “about” and “photos” once there is a reviewed entry. Use the current public layout and a narrow reading column. No new frontend framework is needed.

| Proposed route | Reading experience |
| --- | --- |
| `/labs` | One sentence on the lab, latest dated field note, then a numbered index with question and research status. Separate proposals from work with evidence. |
| `/labs/:slug` | Lead with motivation and question. Follow with architecture, implementation, protocol and baseline. Add observed measures, failures, lessons, dated notes and optional safe demo or source links when available. |
| `/labs/journal` | Reverse chronological entries linking a decision, observation and next question to each experiment. |

For example, the first entry could read **02 / Pocket Software Engineer / Proposed** followed by “Can a phone request produce a patch I can review without opening a laptop?” Show the planned test and omit results until a run exists.

Publish through reviewed static entries keyed by slug. Allow only explicitly selected text, metrics and sanitized assets. Never mirror private runs, traces, personal memory, device metadata or raw artifacts. Preview a publication signed out and inspect its network requests before release.
