# SpinDestiny Launch Plan & Claude Code Delegation

**Prepared:** 10 October 2026\
**Current verdict:** Not ready for public launch, based on the supplied
Claude log. This document is a plan, not independent verification.

## Executive recommendation

Minimize your work by asking Claude Code to handle repository-contained
engineering, documentation, safe scripts and evidence gathering. You
should mainly handle account ownership, secret entry, provider/billing
choices, accurate legal/operator facts, manual browser testing and
explicit release approvals.

Keep Instagram publishing and ads disabled/deferred. Preserve all
existing uncommitted work and both local databases. Do not run browser
automation, real Remotion renders, external uploads, deployments,
commits or pushes without your explicit approval.

## 1. Current state from the supplied log

These are Claude-reported results, not independently verified by this
document:

- Phases 4A and 6--15 are reported implemented; most changes remain
  uncommitted.
- Last reported commit: `da81604` (Phase 5 documentation).
- Last previously reported checks: 655/655 unit tests, 206/206
  integration tests, lint, format, type checks, production build and
  asset checklist passed. Claude did not rerun all tests for the
  readiness review.
- No browser/Playwright run, real Remotion render, Blob upload or
  Instagram API call has occurred.
- `npm audit` reports five high findings counted along one development
  dependency chain. Claude traced them to the `braces` advisory and
  reported no patched version. Do not blindly accept npm's suggested
  downgrade.
- Local `.env.local` had stale `NEXTAUTH_*` variables and
  `ADMIN_PASSWORD`; do not print or share their values.
- The original local `spindestiny` database was reported untouched by
  phase migrations.
- A separate Docker database `spindestiny_local_test` now exists on
  host port 5434; the nine migrations were applied and Prisma reported
  the schema up to date. Keep this separate from the original
  database.
- No storage token, linked Vercel project or real reel output was
  reported.
- Operator/legal information remains incomplete. Ads and Instagram are
  deferred.

## 2. Recommended low-cost architecture

---

Need Recommendation Trade-off / warning

---

App hosting Vercel preview for Vercel Hobby is for
low-friction Next.js personal,
staging non-commercial use. If
SpinDestiny will
operate commercially or
monetize, verify terms
and budget for an
eligible plan.

PostgreSQL Neon Free for isolated Current official
staging announcement says 1 GB
per free project. Check
compute/connection
limits and
backup/restore options.
Not a production backup
plan.

Reel storage Retain Vercel Blob if Existing code
compatible and reportedly lacks a
affordable; otherwise token and no real
evaluate Cloudflare R2 upload has occurred. R2
needs an adapter/config
change unless already
supported.

Domain while testing Use the provider's No domain purchase
assigned subdomain such needed for staging.
as `*.vercel.app`

Custom domain later Check `spindestiny.com` A custom domain
and `spindestiny.in` as generally costs money
candidates, not annually. Compare
confirmed available; renewal price as well
check trademark/name as first-year price.
conflicts first Cloudflare Registrar
offers supported
domains at cost.

Email Start with a reliable Current Nodemailer
support inbox; add dependency does not
branded email if needed prove email delivery is
configured.

Ads and Instagram Keep disabled Explicitly deferred;
not blockers if
disabled at launch.
-----------------------------------------------------------------------

### Free-tier details to verify before choosing

- **Vercel Hobby:** Next.js-friendly, HTTPS and Git deployments.
  Personal/non-commercial restriction matters for a product that may
  be monetized. Official: https://vercel.com/docs/plans/hobby
- **Neon Free:** Official announcement dated 2 Oct 2026 lists 100
  projects and 1 GB PostgreSQL storage per project. Check current
  compute and operational limits.
  https://neon.com/blog/neon-free-plan-1-gb-per-project
- **Supabase Free alternative:** Official billing docs list two free
  projects, 500 MB database per project and 1 GB file storage. Check
  pause/inactivity policy.
  https://supabase.com/docs/guides/platform/billing-on-supabase
- **Cloudflare R2 Free:** 10 GB-month storage, 1 million Class A
  operations/month and 10 million Class B operations/month; no egress
  fees within current R2 pricing.
  https://developers.cloudflare.com/r2/pricing/
- **Vercel Blob:** Available on Vercel plans but usage/download
  pricing applies; don't assume unlimited free media storage.
  https://vercel.com/docs/vercel-blob
- **Render Free:** useful for experiments, but web services sleep
  after inactivity, local filesystem is ephemeral and free PostgreSQL
  expires after 30 days. Avoid for durable production data.
  https://render.com/docs/free
- **Cloudflare Registrar:** at-cost pricing for supported TLDs; prices
  vary by domain extension. https://pricing.registrar.cloudflare.com/

**My recommendation:** keep local Docker PostgreSQL for local
development; use a separate managed PostgreSQL database for staging.
Start with a free provider subdomain. Choose Vercel Blob for lowest
engineering effort if Vercel is selected and costs fit; choose R2 only
if Claude implements and tests the adapter. Do not buy a domain until
brand/legal checks are done.

## 3. What Claude Code should do autonomously

### Batch A --- Repository and release hygiene

1.  Re-read `docs/phase-reports/FINAL_READINESS_REVIEW.md`,
    `docs/LAUNCH_CHECKLIST.md`, `docs/IMPLEMENTATION_PLAN.md`, all
    relevant phase reports, deployment guide and runbook.
2.  Inspect `git status` and report modified/untracked files. Never
    discard or overwrite existing work.
3.  Reconcile the readiness report with current repository evidence;
    mark old test results as previously verified, not newly verified.
4.  Bundle the required SIL Open Font License text if the shipped font
    requires it, then run the asset checklist.
5.  Produce an environment-variable inventory with variable names,
    purpose, secret/public classification, and whether set---never
    values.
6.  Identify stale `NEXTAUTH_*` and `ADMIN_PASSWORD` settings. Propose
    exact changes first; do not edit `.env.local` without approval.
7.  Document the `braces` advisory and add a production-only dependency
    audit check if appropriate. Do not downgrade Next.js or blindly
    update dependencies.
8.  Return exact files changed, commands run, results and outstanding
    risks.

### Batch B --- Safe database and staging prep

1.  Document `local`, `staging`, and `production` environments
    separately.
2.  Create a safe migration/reset runbook that prints host/database name
    only and refuses destructive operations against the original
    `spindestiny` database or any remote/production database.
3.  Document the exact staging environment variables by name only.
4.  Prepare migration commands, but do not run them against a hosted
    database.
5.  Document database backups, export and restore; do not claim backups
    exist until configured and a restore is tested.
6.  Verify the production build/start commands and ensure build hooks do
    not unexpectedly run destructive migrations.
7.  Prepare admin seeding instructions without committing or exposing
    passwords.

### Batch C --- Storage and reel pipeline

1.  Inspect existing local-disk and Vercel Blob code; recommend one
    provider based on host, cost and code impact.
2.  If R2 is selected, implement an adapter behind the existing storage
    abstraction, server-only credentials, safe object keys,
    content-type/size checks, access controls, error handling and
    cleanup.
3.  Add mocked tests; do not make real network calls in automated tests.
4.  Prepare a manual test for a real MP4 render, playback, upload,
    retrieval, failure/retry and cleanup.
5.  Do not run headless Chrome/Remotion, upload real media or configure
    provider credentials without explicit approval.

### Batch D --- Manual QA support

1.  Create a concise pass/fail checklist for login/session, spin,
    server-authoritative result, reveal order, antihero choice,
    save/reload, public character page, leaderboard, sound/mute and
    error handling.
2.  Ensure test instructions target `spindestiny_local_test`, never the
    original database.
3.  Provide a test account/session strategy that doesn't delete a saved
    character or weaken production restrictions.
4.  Do not launch browsers, run Playwright/Puppeteer, take browser
    screenshots or install browser dependencies without explicit
    approval.

### Batch E --- Deployment preparation

1.  Propose a provider and deployment plan with required secret names
    only.
2.  Prepare health-check, logs, rollback and recovery instructions.
3.  Check data persistence across redeploy/restart.
4.  Prepare preview instructions, but do not link Git, create accounts,
    purchase domains, change DNS, deploy, commit or push.
5.  Confirm the app can operate with ads and Instagram publishing
    disabled.

## 4. What only you need to do

- [ ] Decide if this is a personal/non-commercial prototype,
      non-commercial beta or commercial product.
- [ ] Choose/approve the hosting plan after checking provider terms.
- [ ] Create provider accounts and enter secrets privately in provider
      dashboards.
- [ ] Provide accurate operator legal name and contact address.
- [ ] Set up a support inbox and identify grievance contact details if
      required after legal review.
- [ ] Obtain appropriate legal review of privacy/terms, India's DPDP
      obligations, age/content requirements, voluntary donation/tax
      treatment, UPI eligibility, and use of generated characters in
      social videos.
- [ ] Decide policy effective date and governing-law/jurisdiction with
      appropriate advice.
- [ ] Review and explicitly accept or reject the documented
      dev-tooling security risk.
- [ ] Manually test the app in your browser and report failures.
- [ ] Approve any real render, external upload, domain purchase, DNS
      change, hosted migration, deployment, commit/push or public release.

## 5. Staged timeline and exit criteria

### Stage 0 --- Close readiness documentation

**Claude:** reconcile reports, bundle licence, inventory env vars,
document audit risk and task ownership.\
**Exit:** current evidence and exact blockers are clear.

### Stage 1 --- Local manual QA

**Claude prepares; you test.** - Use `spindestiny_local_test` only. -
Verify spin/reveal/save/reload/antihero/leaderboard/share/audio. -
Record pass/fail/blocked outcomes. **Exit:** core flows pass manually or
issues have owners.

### Stage 2 --- Staging

**You create accounts; Claude guides.** - Choose hosting plan and
managed PostgreSQL. - Configure secrets in dashboards. - Apply
migrations only after verifying target host/database. - Verify
deployment, logs, persistence, backup and restore. **Exit:** private
staging works and data survives redeploy.

### Stage 3 --- Storage proof (only if reels are needed at launch)

- Explicitly approve real render/headless-browser work.
- Render and play one real MP4.
- Select one storage provider.
- Upload/retrieve one test file; verify content type, access, retry
  and cleanup. **Exit:** actual media works, not just mocked tests.

### Stage 4 --- Legal and brand

- Supply operator/support details.
- Complete legal review and asset licensing.
- Check name/trademark conflicts and domain availability. **Exit:**
  public-facing policies and operator facts are approved.

### Stage 5 --- Go/no-go

- Complete manual browser/device QA.
- Decide whether to approve browser automation or document the
  residual risk.
- Confirm hosting terms, backups, monitoring, rate limits, secrets and
  recovery plan.
- Review the diff and explicitly approve commit/push/deployment.
- Keep ads and Instagram disabled unless separately approved.

## 6. Copy-paste prompt for Claude Code

```text
Continue SpinDestiny from the current repository state. Use this planning document and docs/phase-reports/FINAL_READINESS_REVIEW.md as the checklist.

First inspect git status, implementation plan, launch checklist, phase reports, deployment guide/runbook, Prisma config, Docker Compose and .env.example.

Minimize my workload by completing safe repository-contained work autonomously and preparing exact instructions for anything requiring my account, credentials, legal judgment or approval.

Do:
1. Reconcile the readiness review with current repository evidence.
2. Bundle required font licence text and validate the asset checklist.
3. Produce a secret-safe environment inventory; never print values. Propose stale-variable cleanup before editing .env.local.
4. Document the braces advisory; do not blindly downgrade or upgrade dependencies.
5. Prepare guarded database migration/reset instructions that refuse destructive operations against the original spindestiny database and any remote/production database.
6. Prepare staging setup, environment variable names, backup/restore plan, deployment runbook and manual QA checklist.
7. Assess Vercel Blob vs Cloudflare R2; recommend one and propose minimal implementation changes before modifying storage.
8. Update the task board with owner, evidence, dependency and launch-blocker status.
9. Run only necessary non-browser checks and report actual commands/results.

Hard constraints:
- No browser launch, Playwright/Puppeteer, screenshots, browser dependencies or real Remotion render without my explicit approval.
- No real Blob/R2 upload, Instagram API call, account linking, paid action, domain purchase, DNS change, deployment, commit or push without explicit approval.
- Never print or commit secrets.
- Do not reset/delete any database or volume. Preserve `spindestiny` and `spindestiny_local_test`.
- Do not discard existing work.
- Ads and Instagram remain deferred.
- Never claim a mocked test proves a real integration.
- Stop after the safe documentation/repository work. Report exact changed files, checks, unresolved blockers and the single next action I need to take.
```

## 7. Owner/task table

---

Task Owner Public-launch
requirement?

---

Evidence review, Claude Yes
environment inventory,  
licence and runbook

Security advisory Claude prepares; owner Must be resolved or
assessment accepts or requests explicitly accepted
remediation

Create hosting/database You, guided by Claude Yes for deployment
accounts and enter  
secrets

Managed PostgreSQL, Shared Yes
backup and restore

Storage adapter and Claude Only if reel generation
mocked tests is enabled

Real MP4 render and Shared, with explicit Only if reels are
upload owner approval enabled

Operator details and You / qualified adviser Yes
legal approval

Manual browser/device You Yes, or explicitly
QA document residual risk

Playwright/browser Requires your explicit Not until approved
automation approval

Custom domain and DNS You approve; Claude can Not required for
guide staging

Instagram publishing Deferred No, if disabled
and ads

Commit, push, deploy Explicit owner approval Before release
and public release
-----------------------------------------------------------------------

## 8. Official provider references

- Vercel Hobby: https://vercel.com/docs/plans/hobby
- Vercel limits: https://vercel.com/docs/limits
- Vercel Blob: https://vercel.com/docs/vercel-blob
- Neon Free: https://neon.com/blog/neon-free-plan-1-gb-per-project
- Supabase free billing:
  https://supabase.com/docs/guides/platform/billing-on-supabase
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Cloudflare Registrar: https://developers.cloudflare.com/registrar/
- Domain prices: https://pricing.registrar.cloudflare.com/
- Render Next.js deployment: https://render.com/docs/deploy-nextjs-app
- Render free limitations: https://render.com/docs/free

## 9. Current decision

**NOT READY for public launch**, based on the supplied Claude readiness
log. The next best move is to let Claude complete safe
repository/documentation tasks, then perform local manual QA against
`spindestiny_local_test`. Choose staging infrastructure after that. Do
not buy a domain, configure Instagram, enable ads or upload real media
until the relevant step is approved.

Update this verdict only when new evidence exists. This document does
not independently inspect the repository.
