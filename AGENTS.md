<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# CSA Digital Profile: rules for coding agents

This app gives each Mapúa CSA Peer Adviser a Published Profile at `/id/<slug>`, opened from an NFC Card, and a private Portal for Teaching Kits and Advising Requests. The repository owner reviews every pull request and merges only work that follows this file. [CONTRIBUTING.md](CONTRIBUTING.md) holds the human procedures (setup, tickets, branches, pull requests); this file holds the rules.

## Frontend work and previews

- Use the implemented **Adviser Desk** frontend for every Portal UI ticket and preview. The live shell is `components/portal/portal-shell.tsx`, backed by `components/portal/adviser-desk-chrome.tsx` and `components/portal/adviser-desk.module.css`. Commit `de66e55` introduced this wiring. Use the latest verified implementation, including subsequent fixes. Apply the current Portal UI tickets to that implementation.
- Create or refresh the ticket worktree from the latest `main`, then check its commit and the actual route before editing. Run `git log -1 --oneline` and `git grep -n -e adviser-desk-chrome -e 'aria-label="Adviser Desk"' HEAD -- components/portal/portal-shell.tsx`. Expect both matches in the committed shell. Then trace the ticket route to confirm it mounts that shell. A branch name, a stylesheet, or a prototype route alone does not establish that the implemented frontend is present.
- If the ticket worktree lacks the implemented shell, integrate the verified Adviser Desk branch before editing the Portal UI. If the verified source is unavailable, report the missing branch or commit.
- Start the preview from the verified ticket checkout. After local demo sign-in, open the actual route named in the ticket, such as `/portal/tasks`, `/portal/scheduler`, `/portal/me`, `/portal/kits`, or `/dashboard` for Profile. Confirm that `nav[aria-label="Adviser Desk"]` is visible and exercise the requested behavior before sharing the URL. Record the checkout commit and tested route with the preview.

## Before you write code

- Read the ticket in full: `gh issue view <n> --repo ymsrubio/CSA-ID --comments`. Do only what its **Done when** asks; list anything else you notice as a follow-up in the pull request.
- Use the domain terms in [GLOSSARY.md](GLOSSARY.md) (User, Profile, Slug, Draft Profile, Published Profile, Social Link, Abuse Report, NFC Card, Peer Adviser, Portal, Teaching Kit, Kit Draft, Course, Advising Request, Matching) in code, tests, commits and issues. Its _Avoid_ words stay out. When a concept you need is missing from the glossary, raise it in the issue instead of coining a new word.
- Read the sections of [agent_technical_readme.md](agent_technical_readme.md) that touch your area. It is the technical contract: architecture, data model, authorization, validation, uploads, routes. When your change contradicts it, say so in the pull request instead of silently diverging.
- [PRODUCT.md](PRODUCT.md) explains who the users are and why the product exists.

## Issues

[CONTRIBUTING.md](CONTRIBUTING.md#pick-up-a-ticket) explains how to find, claim and open tickets, and what the labels mean. On top of that:

- Claim the ticket (assignee plus `in-progress`) before writing code, and post progress notes and questions as dated comments on it.
- A new issue gets a Conventional Commits title, the `needs-triage` label, and a body with three headings: **What**, **Done when** (checkable outcomes), and **Notes**.
- Record a blocker in GitHub's native dependency too: `gh api -X POST repos/ymsrubio/CSA-ID/issues/<n>/dependencies/blocked_by -F issue_id=<blocker's REST id>`.

## Hard constraints

The app is one Cloudflare Worker on the **Workers Free plan**, built with OpenNext (`@opennextjs/cloudflare`). Nothing in it may ever need billing.

- Bindings are fixed in `wrangler.jsonc`: D1 (`DB`), KV for images (`KV`), and the Images binding (`IMAGES`). Server code reads them through `lib/cloudflare.ts`.
- Data lives in D1 through Drizzle (`lib/db/schema.ts`). Uploaded images are re-encoded and stored in KV.
- Sign-in is Google through `oauth4webapi`. Sessions live in D1.
- Adding a Cloudflare resource, a binding, a paid feature, or a new external service needs the owner's approval in the ticket first. That includes R2, Workers Paid, and Supabase, which this project has deliberately left behind.
- Keep the compressed Worker under the Free plan's 3 MiB limit. A new dependency must earn its bundle size.

## Security rules

- Every mutating route calls `guardMutation` from `lib/http/mutation-guard.ts`. It checks the same-origin `Origin` header, the Session, and the body size cap (16 KiB by default, smaller where the route needs less) before parsing JSON. Copy that pattern for any new mutation.
- Owner-scoping: every read or write of a User's data filters on the User ID from the validated Session, never on an ID taken from the request.
- Writes happen only on the server. The browser never sees a binding, secret or token, and never talks to D1 or KV directly. Modules that touch the database or Session import `server-only`.
- Publish, unpublish and account deletion each run as one atomic D1 batch.
- A new owner-data path gets a test proving User A cannot read or change User B's rows.

## Database migrations

Change `lib/db/schema.ts`, then run `npm run db:generate` and `npm run db:migrate:local`, and commit the new files in `migrations/`. `npm test` applies every migration to an in-memory D1.

Merging to `main` deploys to the live site, and every preview already runs against the live D1 database. So the owner applies a new migration to the live D1 database **before** the code that needs it merges into `main`. Write each migration so the code already on `main` keeps working after it runs. Mark the migration in the pull request so the owner sees it.

Live systems belong to the owner: agents never run `npm run db:migrate:remote`, `npm run deploy`, `wrangler deploy`, `wrangler secret put`, or any other `--remote` command.

## Checks before a pull request

All four must pass, run from the repository root:

```bash
npm test
npm run lint
npx tsc --noEmit
npx opennextjs-cloudflare build
```

The last one builds the Worker the way production does; a change can pass `next build` and still fail it. GitHub Actions runs the same four as the required **checks** job on every pull request, but run them locally first.

For a change a user can see, also prove it in the running app, locally and on the pull request's preview link. The `verify` skill in [.claude/skills/verify/SKILL.md](.claude/skills/verify/SKILL.md) launches the app, signs in as the local demo User, and drives the dashboard and public page; its `features/` files list what to check per feature. Agents other than Claude Code can read and follow it directly. Put the evidence (screenshots, status messages) in the pull request.

## Branches and deploys

- `main` is the only long-lived branch. Branch from the latest `main` as `<type>/<short-description>` and open the pull request into `main`.
- Nobody pushes directly to `main`. Every change lands through a pull request with passing checks, squash-merged by the owner.
- Merging into `main` deploys to the live site. A hotfix is an ordinary `fix/...` pull request into `main`.
- Rollback is one click: Cloudflare dashboard → **csa-id** → **Deployments** → roll back to an earlier version.
- Cloudflare Workers Builds uploads a preview of every pull request branch and posts its link on the **Workers Builds: csa-id** check. Put the preview link and the `verify` evidence in the pull request.

## Previews use the live database

Previews run on the same `csa-id` Worker as the live site and share its D1 database and KV namespace. Anything you do on a preview happens to real data.

- Test on a preview only with your own test accounts and test Profiles.
- Never file an Abuse Report, delete, unpublish or edit a real Peer Adviser's Profile on a preview, and never touch real Advising Requests or Teaching Kits there.
- Never run a destructive request (account deletion, bulk changes, load tests) against a preview.
- Do heavy or destructive testing locally, where D1 and KV live in `.wrangler/`.

## Commits and pull requests

- One ticket per pull request. The body starts with `Closes #<n>`, then opens with `## Problem`: the problem the pull request solves and who has it, in one or two sentences. The rest follows `.github/pull_request_template.md`.
- Commit subjects and the pull request title use Conventional Commits: `<type>(<scope>): <summary>`, imperative, lowercase after the colon, no trailing period. Types and examples are in [CONTRIBUTING.md](CONTRIBUTING.md#commit).
- The owner merges. Agents open the pull request and stop there.

## Files you leave as they are

These belong to the maintainer. Change them only when the ticket asks for it:

- `PRODUCT.md`, `GLOSSARY.md`, `agent_technical_readme.md`.
- The maintainer's tooling folders: `.impeccable/`, `.taste-skill/`, `.codex/`, `.cursor/`, `.gemini/`.
- `cloudflare-env.d.ts` is generated: after changing `wrangler.jsonc`, regenerate it with `npm run cf-typegen`.

## Agent skills

Skills that triage issues, write tickets or explore the domain read these files first:

- [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md): issues are GitHub issues on `ymsrubio/CSA-ID`, managed with `gh`.
- [docs/agents/triage-labels.md](docs/agents/triage-labels.md): the five triage labels plus `in-progress`.
- [docs/agents/domain.md](docs/agents/domain.md): read `GLOSSARY.md`, `PRODUCT.md` and `agent_technical_readme.md`.
