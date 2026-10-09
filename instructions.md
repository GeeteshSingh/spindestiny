# PROJECT: Original Hero & Villain Generator — Production-Ready Web Application

## 1. YOUR ROLE AND MISSION

Act as a senior software architect, full-stack TypeScript engineer, UI/UX designer, QA engineer, security engineer, accessibility specialist, and privacy-conscious product engineer.

Build a beautiful, responsive, production-oriented web application inspired by the general concept of social-media character-generation wheel games.

Users spin multiple wheels to generate a fictional character with attributes such as strength, speed, intelligence, luck, powers, weapons, pets, alignment and rarity. They see an animated reveal, share their character and compete on public leaderboards.

The business model for the MVP is:

- Free character generation.
- Advertising as a potential revenue source.
- Optional voluntary donations through a verified UPI payment destination.
- No mandatory payment to play.
- No cash prizes, paid random outcomes, tradable monetary-value rewards or cash-out.
- No subscription or paid wallet in the MVP.

The goal is a real application, not a static mockup.

### Core principle

Build incrementally. Keep the application working after every phase. Use tests to prove functionality. Do not claim a feature works until it has been implemented and verified.

Never guarantee that the website is lawsuit-proof or legally compliant. Identify unresolved risks and require qualified review when necessary.

---

# 2. MANDATORY DEVELOPMENT WORKFLOW

## Superpowers workflow

Use the Superpowers development methodology if its skills are available in the current coding environment.

Follow the appropriate workflows for:

- Brainstorming and requirements clarification.
- Writing and reviewing an implementation plan.
- Test-driven development.
- Systematic debugging.
- Small, reviewable changes.
- Code review and verification.

If Superpowers is unavailable in the current environment, follow the workflow defined below. Do not pretend to have invoked a skill that is unavailable.

## Phase-gate rules

Work on only one phase at a time.

For every phase:

1. Inspect the repository and existing implementation.
2. Explain the intended changes.
3. Identify assumptions and risks.
4. Define acceptance criteria.
5. Write tests before critical business logic.
6. Implement a small, complete vertical slice.
7. Run the relevant tests and build checks.
8. Review the diff for regressions, security issues and unnecessary complexity.
9. Update documentation.
10. Report the actual test results and outstanding issues.
11. Stop and request approval before starting the next phase.

Do not interpret approval for one phase as approval for all remaining phases.

Never replace working code wholesale without justification. Never delete user changes to make tests pass. Never fabricate test output.

If a blocking decision is missing, ask a concise question. For non-blocking choices, make a reasonable reversible decision and document it.

## Repository protection

Before changing anything:

- Inspect Git status and current branch.
- Inspect existing files and package scripts.
- Identify uncommitted work.
- Preserve existing changes.
- Do not run destructive commands without explicit approval.
- Do not overwrite environment files.
- Do not expose secrets in logs or documentation.

---

# PHASE 0 — DISCOVERY, SPECIFICATION AND RISK ASSESSMENT

Do not write application code yet.

Inspect the repository and establish what already exists.

Create these documents:

- `docs/PRODUCT_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/PHASE_GATES.md`
- `docs/DATA_MODEL.md`
- `docs/SECURITY_THREAT_MODEL.md`
- `docs/PRIVACY_DATA_MAP.md`
- `docs/LEGAL_COMPLIANCE_CHECKLIST.md`
- `docs/TEST_STRATEGY.md`
- `docs/DECISIONS.md`
- `docs/ASSET_LICENSES.md`
- `docs/LAUNCH_CHECKLIST.md`

### Product requirements

Document the following user journeys:

1. Discover the website.
2. Start a free character-generation session.
3. Spin each character-attribute wheel.
4. See the completed generation animation.
5. View the final character reveal.
6. Share the character through a public link.
7. View all-character, hero and villain leaderboards.
8. Optionally donate through UPI.
9. Change privacy preferences.
10. Contact the business or request account/data deletion when applicable.

### Legal and commercial risk assessment

Research current authoritative sources where necessary and document the requirements that may apply to:

- Indian privacy and data protection law, including the DPDP Act and applicable rules.
- Consumer protection and e-commerce obligations, where applicable.
- Advertising-network terms and policies.
- UPI/payment-provider terms.
- Tax treatment and recordkeeping for donations and advertising revenue.
- Copyright, trademarks and licensing of assets.
- Applicable age restrictions and child-safety considerations.
- International privacy obligations if the service targets users outside India.

Record the official source, date checked, issue, status and required reviewer for each material legal question.

Distinguish verified legal requirements from assumptions requiring professional advice.

Do not treat a free game as automatically exempt from every gaming-related regulation. Assess the actual mechanics and monetization model.

Do not use legal research to manufacture a guarantee of compliance.

### Exit gate

Deliver the requirements, proposed architecture, risk register, data inventory and implementation plan.

Wait for approval.

---

# PHASE 1 — FOUNDATION AND ARCHITECTURE

## Recommended stack

Use the following architecture unless repository constraints justify a documented alternative.

### Frontend

- Next.js App Router.
- React.
- TypeScript with strict mode.
- Tailwind CSS.
- Accessible reusable UI components.
- Lucide icons.
- Zod for runtime validation.
- React Hook Form where form complexity justifies it.

### Backend

Use Next.js server-side route handlers and a separately testable domain/service layer.

Keep business logic independent of UI components and HTTP request handlers so that services can be extracted later if scale requires it.

### Database

- PostgreSQL.
- Prisma ORM.
- Versioned database migrations.
- Indexed queries for character pages and leaderboards.

### Infrastructure

- Docker for reproducible local development.
- Environment-specific configuration.
- Managed PostgreSQL in production.
- A hosting provider that supports the chosen Next.js deployment model.
- Optional Redis only when a concrete requirement justifies it.

Do not introduce Kubernetes, microservices, queues or additional infrastructure without a documented need.

### Engineering setup

Create or verify:

- Package manifest and lockfile.
- `.gitignore`.
- `.env.example` with placeholders only.
- ESLint and Prettier configuration.
- Type checking.
- Unit and integration test setup.
- End-to-end testing setup.
- CI pipeline.
- Health-check endpoint.
- Structured logging.
- Centralized error handling.
- README and local setup instructions.

Use supported, compatible dependency versions. Check official documentation when an API or configuration is uncertain.

### Exit gate

The application installs from a clean checkout, starts locally, connects to a development database and passes initial lint, type and build checks.

Wait for approval.

---

# PHASE 2 — DESIGN SYSTEM AND COMPLETE RESPONSIVE UI

Create an original visual identity. Do not copy a specific creator's website.

## Art direction

Create a premium fantasy-arcade experience:

- Midnight backgrounds.
- Electric violet and cyan accents.
- Restrained gold for rare characters.
- Dramatic but lightweight character cards.
- Smooth wheel animations.
- Clear typography.
- Subtle visual effects.
- Strong spacing and hierarchy.
- Clear distinction between heroes and villains.

The website should feel like a modern gaming community, not a casino.

Avoid flashing effects, deceptive scarcity, misleading countdowns and manipulative donation prompts.

## Required routes

Implement these pages:

- `/` — landing page.
- `/spin` — free character-generation experience.
- `/characters/[id]` — public character details.
- `/leaderboards` — combined leaderboard.
- `/leaderboards/heroes` — hero leaderboard.
- `/leaderboards/villains` — villain leaderboard.
- `/how-it-works` — transparent explanation of the game.
- `/about` — business and product information.
- `/contact` — support and contact details.
- `/privacy-policy`.
- `/terms`.
- `/cookie-policy`.
- `/refund-policy`.
- `/accessibility`.
- `/account` — profile and privacy controls, where accounts exist.
- `/admin` — restricted administrative tools.
- Appropriate loading, error and not-found pages.

Do not build empty pages that merely display headings. Every implemented navigation item must work or be explicitly marked as unavailable.

## Landing page

Include:

- An attractive hero section.
- A clear “Create Your Character” call to action.
- A preview of the character-generation mechanic.
- Examples of possible attributes.
- Featured characters based on actual data.
- Links to hero and villain leaderboards.
- An explanation of how the game works.
- A non-intrusive donation invitation.
- Footer links to the business, privacy and legal pages.

Do not display fake reviews, fabricated player counts, fake rankings or unsupported claims.

## Mobile-first requirements

Test at widths of 320, 375, 390, 768, 1024 and 1440 pixels.

Ensure:

- No horizontal overflow.
- Wheel controls work on touchscreens.
- Cards adapt to small screens.
- Tables become usable mobile ranking layouts.
- Buttons have clear labels and accessible names.
- Text remains readable when enlarged.
- Focus indicators are visible.
- Layout does not depend on hover.
- Reduced-motion preferences are respected.
- Loading and error states remain understandable.
- No unnecessary heavy video or animation dependencies.

## Accessibility

Target WCAG 2.2 AA as an engineering objective.

Use semantic HTML, appropriate headings, labelled inputs, keyboard-accessible controls and meaningful alt text. Decorative images must not create screen-reader noise.

Use automated accessibility checks and manual keyboard testing.

### Exit gate

All primary routes render correctly, navigation works, responsive layouts are verified, and accessibility findings are documented.

Wait for approval.

---

# PHASE 3 — CHARACTER GENERATION ENGINE

Implement character generation as a pure, independently tested domain module.

## Character model

A character should include:

- Unique ID.
- Original name.
- Alignment: hero or villain.
- Strength.
- Speed.
- Intelligence.
- Durability.
- Stamina.
- Luck.
- Primary power.
- Secondary ability.
- Weapon or equipment.
- Pet or companion.
- Rarity.
- Overall score.
- Creation timestamp.
- Generation algorithm version.
- Published configuration version.

Use documented ranges, for example 1–100 for the core numeric attributes.

Store the permitted values, weights, combinations and rarity rules in a versioned configuration.

## Randomization

- Generate all authoritative outcomes on the server.
- Use a cryptographically secure random-number generator.
- Validate outputs against schemas.
- Keep the generation rules documented and versioned.
- Use a deterministic scoring formula.
- Never accept client-submitted final scores as authoritative.
- Never allow users to modify published character attributes.
- Never silently change published odds or weights.
- Test invalid configurations and edge cases.

The client animation must reflect the server-generated result. The animation must never determine the result.

## Wheel interaction

The user should be able to spin individual wheels for the available attributes.

The application must handle:

- Spin in progress.
- Repeated clicks.
- Network interruptions.
- Retry.
- Generation failure.
- Successful result persistence.
- Final character reveal.

Use an idempotent generation-session identifier to prevent duplicate submissions.

For anonymous visitors, use an appropriately scoped temporary session. If an account system is introduced, associate sessions with authenticated users without exposing private identifiers publicly.

## Original content

Do not use recognizable copyrighted franchise characters, copied character artwork, protected logos, unlicensed fonts or confusingly similar brand identities.

Use original names and artwork or properly licensed commercial assets.

## Exit gate

Unit tests verify valid outputs, attribute ranges, score calculation, rarity configuration, reproducibility of scoring and handling of invalid inputs.

Wait for approval.

---

# PHASE 4 — DATABASE, PUBLIC CHARACTERS AND LEADERBOARDS

Design a normalized, maintainable PostgreSQL schema.

Potential models:

- Users, if accounts are enabled.
- Sessions.
- Characters.
- Generation sessions.
- Consent records.
- Moderation reports.
- Administrative audit events.

Only introduce models that have a real purpose.

## Public character pages

Each character should have a stable public URL and a useful share preview.

Show:

- Character name.
- Hero/villain alignment.
- Stats.
- Powers.
- Pet.
- Weapon.
- Rarity.
- Score.
- Creation date.
- Share action.
- Leaderboard position where available.

Do not reveal email addresses, private account IDs, phone numbers or other personal information.

## Leaderboards

Implement three views:

1. All characters.
2. Heroes only.
3. Villains only.

Show rank, character name, artwork, alignment, rarity, score and creation date.

Define tie-breaking rules and keep them consistent. Use indexed, paginated queries instead of loading the entire database.

Do not let users manipulate scores by changing browser requests.

Add moderation support for inappropriate character names or abusive public content.

Use rate limiting for public submissions and reports.

If accounts are optional, define how anonymous users receive stable, privacy-conscious ownership and moderation controls. Do not expose private session identifiers.

## Exit gate

Integration tests prove that leaderboards use authoritative database records and cannot be manipulated through client-supplied scores.

Wait for approval.

---

# PHASE 5 — ADVERTISING INTEGRATION

Advertising is a potential revenue source, not a dependency for core gameplay.

## Initial implementation

Build an advertising adapter with a disabled-by-default configuration.

Use a conventional display-ad placement at a natural break between completed wheel spins and the final character reveal.

Reserve sufficient layout space to prevent content shifting.

Clearly label advertising.

Do not invent ad-network identifiers or pretend a placeholder is a real advertisement.

Do not embed tracking scripts merely to make the website look monetized.

## Ad network integration

Before integrating an actual provider:

- Review its current publisher eligibility rules.
- Verify whether the proposed content and placement are allowed.
- Confirm the required privacy disclosures and consent behavior.
- Check the provider's restrictions on incentivized or rewarded ads.
- Configure authorized site and account identifiers.
- Document data collected by the integration.
- Ensure that ad failures do not break gameplay.

Do not claim approval from an ad network until approval is confirmed.

## Privacy-aware loading

Classify advertising technologies and their cookies, local storage and network requests.

Do not activate non-essential advertising or tracking before the consent required by applicable law and provider policy.

Provide a meaningful consent choice where required. Respect changes to consent and do not silently reactivate rejected trackers.

Do not collect unnecessary personal information for advertising.

## Rewarded advertisements

Do not implement rewarded ads in the MVP.

If added later, treat them as a separate feature requiring its own legal, provider-policy and UX review. Follow the actual provider's opt-in, skip, disclosure and reward requirements.

Do not make a user watch an ordinary advertisement merely to access a character already generated for them.

## Ad failure handling

If advertising is blocked, unavailable or fails to load:

- Continue normal gameplay.
- Reveal the character.
- Do not retry indefinitely.
- Do not fabricate impressions or revenue events.
- Do not show misleading error messages.

## Exit gate

The game works with ads disabled, no fake ad content is presented as real, and consent behavior has been tested.

Wait for approval.

---

# PHASE 6 — OPTIONAL UPI DONATIONS

Build a voluntary donation feature that is separate from gameplay.

## User experience

After the character reveal, display a non-intrusive section such as:

“Enjoyed your character? If you'd like to support my next project, a voluntary contribution is appreciated.”

Provide an optional “Support via UPI” action.

The user must be able to ignore it and continue using the application normally.

## Payment destination

Use a verified UPI payment link or QR code belonging to the actual operator.

Never invent a UPI ID, recipient name, merchant identity or QR code.

Store the destination in validated business configuration. If it is missing or invalid, disable the donation action gracefully.

Display the actual recipient and explain the purpose of the contribution.

Do not imply that the contribution is a tax-deductible charitable donation unless the operator is demonstrably eligible to make that claim.

## Payment integrity

If a payment provider supports a donation flow, use its documented integration.

Do not trust browser query parameters or a user clicking “I donated” as proof that payment succeeded.

Do not show a fake donation success screen.

If the MVP uses a static UPI QR code, clearly state that the website may not automatically verify the transaction. Do not pretend to have a transaction ledger when none exists.

Collect only the payment and donor information actually needed for the selected flow and lawful recordkeeping.

## Donation restrictions

Donations must not:

- Affect luck or attributes.
- Increase character rarity.
- Change leaderboard rankings.
- Unlock better random outcomes.
- Be required to continue.
- Be represented as a charitable deduction without eligibility.
- Be solicited through misleading urgency or pressure.

Review the payment provider's terms, tax treatment and applicable legal requirements before activation.

## Exit gate

Tests confirm that missing UPI configuration disables the action safely and that donations cannot alter game state.

Wait for approval.

---

# PHASE 7 — PRIVACY, COOKIE CONSENT AND LEGAL DOCUMENTS

Create real, editable policy pages that accurately describe the implemented application.

Never fill missing business information with invented details.

Use configurable business identity and contact fields. If required information is missing, flag a production-launch blocker.

## Privacy policy

Explain:

- Actual business identity.
- Data collected.
- Purpose of each collection.
- Consent mechanisms and other applicable legal requirements.
- Hosting, database, authentication and email providers.
- Advertising and analytics integrations.
- Data sharing.
- Retention and deletion.
- Security controls.
- User rights and request channels.
- Consent withdrawal.
- Account deletion.
- Complaint and grievance procedures where applicable.
- Applicable jurisdiction and international processing, if relevant.

Do not promise that data is never shared if service providers process it on the business's behalf.

## Terms and conditions

Cover:

- Eligibility and applicable age restrictions.
- Rules for using the site.
- Free character-generation mechanics.
- Fictional nature of the results.
- Published generation rules.
- User-generated display names.
- Moderation and prohibited abuse.
- Intellectual property.
- Advertising.
- Voluntary donations.
- Service availability.
- Suspension and account deletion.
- Complaint handling and governing law.
- Liability limitations only where lawful.
- Policy-change procedures.

Do not waive mandatory statutory rights through misleading language.

## Cookie policy and consent management

Inventory every cookie, local-storage mechanism, analytics library, advertising pixel and third-party embed.

For each item, document its purpose, provider, duration, data collection and consent classification.

Build a consent interface that, where applicable, offers:

- Accept all.
- Reject non-essential.
- Manage preferences.
- Separate categories when needed.
- A persistent way to change or withdraw choices.

Do not use preselected consent boxes or deceptive button layouts.

Do not load non-essential tracking before the required consent.

If no non-essential tracking is installed, state that honestly instead of inventing cookies.

## Form consent

For forms, provide clear and separate acceptance or consent mechanisms as appropriate for:

- Terms acceptance.
- Privacy notice acknowledgement.
- Optional marketing communications.
- Any additional processing that genuinely requires consent.

Do not bundle optional marketing consent with necessary service access.

Store the minimum evidence required to document applicable consent choices, including policy version and timestamp when appropriate.

## Refund and donation policy

Explain that ordinary gameplay is free and that voluntary donations do not purchase a particular character or outcome.

If payment processing is introduced, explain the actual refund process, relevant exceptions and realistic processing expectations.

Do not claim that donations are automatically refundable or categorically non-refundable without reviewing applicable law and the payment provider's requirements.

## Accessibility statement

Explain the accessibility target, available contact route and how users can report barriers. Do not claim certification that has not occurred.

## Business disclosures

Provide configuration for:

- Legal operator name.
- Business contact address.
- Support email.
- Support phone if offered.
- Grievance contact where required.
- Tax/invoice details where applicable.
- Applicable policy effective dates.

## Legal review workflow

Verify the laws and rules effective at launch using authoritative sources.

Record unresolved questions and required evidence in `docs/LEGAL_COMPLIANCE_CHECKLIST.md`.

Policies must remain drafts until reviewed where professional review is needed.

Do not represent automated checks as legal advice.

## Exit gate

All policy pages work, business details are accounted for, consent controls function and the actual tracker inventory matches the written disclosures.

Wait for approval.

---

# PHASE 8 — ANALYTICS, SEO AND SOCIAL SHARING

Keep analytics minimal.

Potential aggregate events:

- Landing page viewed.
- Generation started.
- Generation completed.
- Character shared.
- Leaderboard viewed.
- Donation action opened.
- Donation confirmed only when confirmation is actually available.

Do not send email addresses, private IDs, unnecessary character payloads or payment credentials to analytics providers.

Document the event schema, purpose, retention and provider.

Keep non-essential analytics disabled until the required consent is obtained. Verify that withdrawal stops future non-essential tracking.

## SEO

Implement:

- Page titles.
- Useful meta descriptions.
- Canonical URLs.
- Sitemap.
- Robots configuration.
- Open Graph previews.
- Social sharing metadata.
- Appropriate structured data where truthful.

Public character pages should be discoverable where intended. Private account and administrative pages must not be indexed.

Never fabricate ratings, testimonials, user counts or popularity statistics.

## Exit gate

Test public character previews, metadata, indexability and analytics consent behavior.

Wait for approval.

---

# PHASE 9 — SECURITY, ABUSE PREVENTION AND ACCESSIBILITY AUDIT

Create a threat model and test the application against it.

## Security

Implement and verify:

- Input validation.
- Authorization checks on protected routes.
- Secure session management.
- Appropriate CSRF protections.
- Content security policy.
- Rate limits.
- Protection against XSS and injection.
- Administrative access controls.
- Secure environment-variable handling.
- Safe error messages.
- Minimal logging of personal information.
- Dependency vulnerability scanning.
- Database backup and recovery procedures.
- Auditing of sensitive administrative operations.
- Safe handling of account deletion and moderation.

Do not introduce uploads or user-generated images without a concrete requirement.

## Abuse scenarios

Test:

- Repeated generation requests.
- Concurrent requests.
- Score manipulation.
- Display-name abuse.
- Spam submissions.
- Leaderboard manipulation.
- Unauthorized administrative requests.
- Consent bypass attempts.
- Donation configuration tampering.
- Direct requests to hidden or protected routes.

## Accessibility audit

Test keyboard navigation, focus order, labels, contrast, text resizing, screen-reader behavior, reduced motion and form error announcements.

Automated scans do not replace manual checks.

## Exit gate

Document findings, severity, fixes and unresolved risks. Do not ignore critical security defects.

Wait for approval.

---

# PHASE 10 — TESTING, PERFORMANCE AND PRODUCTION READINESS

Implement a comprehensive automated test suite.

## Unit tests

Cover:

- Character generation.
- Random attribute bounds.
- Scoring.
- Rarity rules.
- Configuration versioning.
- Generation-session idempotency.
- Consent transitions.
- Input validation.
- Leaderboard sorting.

## Integration tests

Cover:

- Database migrations.
- Character persistence.
- Public leaderboard queries.
- Authorization.
- Consent preferences.
- Moderation actions.
- Donation configuration.
- Analytics gating.
- Account deletion where implemented.

## End-to-end tests

Cover:

1. New visitor opens the landing page.
2. User starts character generation.
3. User completes all wheels.
4. The result is revealed.
5. User shares the character.
6. User opens all leaderboards.
7. User declines non-essential cookies.
8. User changes consent preferences.
9. User encounters an ad blocker.
10. User opens the donation action.
11. User uses the site on a mobile viewport.
12. User navigates by keyboard.

## Performance

Measure actual results instead of inventing performance claims.

Check:

- Initial load.
- Image sizes.
- Font loading.
- JavaScript bundle size.
- Layout shifts.
- Database query performance.
- Leaderboard pagination.
- Animation performance on mobile.

Use lazy loading where appropriate and avoid unnecessary third-party scripts.

## Test reporting

Create `docs/TEST_REPORT.md`.

Record:

- Command executed.
- Actual result.
- Failed tests.
- Known limitations.
- Outstanding security issues.
- Date of verification.

Do not claim tests passed if they were not run.

## Exit gate

Production build succeeds, critical tests pass and unresolved failures are explicitly documented.

Wait for approval.

---

# PHASE 11 — DEPLOYMENT AND HANDOVER

Prepare deployment instructions for the chosen hosting provider and managed database.

Include:

- Environment variable inventory.
- Database migrations.
- Rollback instructions.
- HTTPS and security headers.
- Domain and DNS configuration.
- Production logging.
- Error monitoring.
- Backups and restoration.
- Privacy request procedures.
- Consent configuration.
- Ad-provider configuration.
- UPI destination verification.
- Incident response.
- Account deletion.
- Operational maintenance.

Create or update:

- `README.md`
- `.env.example`
- `docs/DEPLOYMENT.md`
- `docs/OPERATIONS_RUNBOOK.md`
- `docs/TEST_REPORT.md`
- `docs/ASSET_LICENSES.md`
- `docs/LAUNCH_CHECKLIST.md`

# PHASE 12 — SPIN EVENT RECORDING AND REEL GENERATION

Build a system that converts character-generation sessions into short-form vertical videos.

Do not implement this as an unstructured browser screen recorder. Record authoritative game events and use them to reconstruct the video.

## Event recording

Create a versioned event model containing:

- Generation session ID.
- Event sequence number.
- Event type.
- Timestamp or relative offset.
- Wheel name.
- Authoritative outcome.
- Relevant character attributes.
- Generation configuration version.
- Final character ID.

Possible events:

- GENERATION_STARTED.
- WHEEL_SPIN_STARTED.
- WHEEL_SPIN_COMPLETED.
- ATTRIBUTE_REVEALED.
- CHARACTER_REACTION_SELECTED.
- CHARACTER_REVEALED.
- VIDEO_RENDER_REQUESTED.
- VIDEO_RENDER_COMPLETED.
- VIDEO_RENDER_FAILED.

Persist events needed for rendering and debugging. Do not store unnecessary personal information, full session secrets or sensitive browser data.

Enforce idempotency, ordering and validation. The server remains authoritative for game outcomes.

## Reaction engine

Create a deterministic reaction engine with configurable thresholds and rules.

Support reaction categories such as:

- Extremely weak character.
- Very low luck.
- High strength.
- Extremely fast character.
- Overpowered character.
- Legendary pet with weak stats.
- Strong stats with a terrible weapon.
- Unusual or contradictory combinations.
- Unexpectedly balanced build.

Each reaction rule must define its trigger, priority, approved templates and fallback.

Use an original library of humorous commentary. Do not copy another creator's catchphrases, branding or scripts.

Avoid repetitive output by maintaining a selection history or cooldown rules.

AI-generated commentary may be introduced behind an optional provider interface. It must have timeouts, output-length limits, content validation and deterministic fallback templates. Do not require an AI API for every generation.

## Reel composition

Generate a vertical video with:

- A short branded intro.
- Wheel-spin animation.
- Attribute reveals.
- Reaction captions.
- Character artwork.
- Final character card.
- A concise closing frame.
- Optional voiceover and sound effects.

Use a reusable template system so the style can be updated without rewriting the generation engine.

Prefer a deterministic video-rendering approach using a suitable rendering library or FFmpeg-based worker. Evaluate actual dependencies and their licensing before selecting one.

Use the real recorded outcomes. Never invent a result in the video.

The final video must meet the current publishing platform's supported video specifications.

Use original or commercially licensed art, fonts, music and sound effects. Avoid unlicensed copyrighted music and franchise artwork.

## Render storage and lifecycle

Store completed videos in object storage, not as large blobs in PostgreSQL.

Track:

- Render job ID.
- Character ID.
- Template version.
- Render status.
- Storage location.
- File size.
- Duration.
- Creation timestamp.
- Failure reason when applicable.
- Publication eligibility.

Implement retry limits, cleanup policies and observability.

Do not keep abandoned renders forever. Define retention rules that balance operational needs, privacy and cost.

## Acceptance criteria

- The same event sequence can recreate the same character facts.
- Event order is preserved.
- Failed renders can be retried safely.
- Duplicate render requests do not create uncontrolled duplicate jobs.
- The website continues working if the renderer is unavailable.
- Every video uses the correct character data.
- Assets and audio have documented usage rights.

Stop at the phase gate.

# PHASE 13 — AUTOMATED REEL SELECTION AND PUBLISHING

Implement social publishing as an independent module. Do not tightly couple Instagram API calls to the character-generation request.

## Content selection

Create a configurable selection policy that can rank candidate videos using:

- Entertainment value.
- Unusual attribute combinations.
- Interesting pets and powers.
- Reaction quality.
- Video rendering quality.
- Duplicate-content checks.
- Publication frequency limits.

Do not publish every character by default.

Implement configurable daily publication limits and a review queue.

## Publishing states

Use a clear state machine such as:

GENERATED → RENDERED → PENDING_REVIEW → APPROVED → UPLOAD_PENDING → PROCESSING → PUBLISHED

Include failure, cancellation and retry states.

Use idempotency and publication records to avoid accidentally publishing the same video multiple times.

## Instagram integration

Use Meta's supported Instagram publishing API and current official documentation.

Requirements:

- Use an eligible Instagram professional account.
- Implement the currently supported authentication flow.
- Request only required permissions.
- Store access tokens securely on the server.
- Never expose tokens to the browser or commit them to Git.
- Complete required app review and authorization steps.
- Verify current API version, permissions, publishing limits and video requirements before implementation.
- Store videos at an appropriate accessible location or use a currently supported upload method.
- Create the Reel container.
- Check processing status.
- Publish only when the platform reports that the video is ready.
- Handle expired tokens, rate limits, API failures and duplicate requests.
- Record the returned publication ID and status.
- Do not claim a Reel was published until the API confirms publication.

Never automate Instagram through browser scraping, fake user sessions or unsupported private APIs.

Do not invent credentials or simulate successful publication in production.

## Approval modes

Support these modes:

1. MANUAL: generate videos and let an administrator download them.
2. APPROVAL_REQUIRED: generate videos and queue them for approval before publishing.
3. AUTO_PUBLISH: publish eligible videos automatically after the administrator explicitly enables this mode.

Default to APPROVAL_REQUIRED.

Keep production publishing disabled until credentials, permissions and end-to-end tests have been verified.

## Publication policy

- Publish only content intended for the website operator's account.
- Do not automatically upload private visitors' sessions or identifiable information.
- Do not publish user-generated content without appropriate permission and review.
- Avoid duplicate and low-quality content.
- Respect platform quotas and rate limits.
- Keep a complete audit trail.
- Provide a way to disable automatic publishing immediately.

## Acceptance criteria

- A render failure does not trigger a publishing request.
- A duplicate job does not produce duplicate publication.
- Invalid credentials fail safely.
- Processing delays are handled without premature publishing.
- Publication status is recorded accurately.
- Auto-publishing cannot be enabled accidentally.
- Manual mode remains usable without any Instagram integration.

Stop at the phase gate.

# PHASE 14 — ADMIN DASHBOARD AND CONTENT OPERATIONS

Build an administrator-only dashboard for the video pipeline.

Include:

- Recent generation sessions.
- Interesting candidate characters.
- Render queue.
- Video preview.
- Reaction text preview.
- Download button.
- Approve, reject and retry actions.
- Instagram publishing status.
- Publication history.
- Failed-job diagnostics.
- Configurable reaction thresholds.
- Template version.
- Daily publication limits.
- Auto-publishing enable/disable control.

Require appropriate authentication and authorization for every administrative operation.

Do not expose internal events, user session identifiers or sensitive logs publicly.

Make all actions auditable.

## Acceptance criteria

An administrator can inspect a generated video, approve or reject it, retry a failed render and review publication status without manipulating the database manually.

Stop at the phase gate.

# PHASE 15 — END-TO-END AUTOMATION TESTING

Test the complete pipeline using synthetic fixtures and sandbox or mocked platform responses.

Required scenarios:

1. Weak stats produce a suitable sarcastic reaction.
2. High stats produce a suitable praising reaction.
3. A rare pet combined with weak stats triggers a contextual reaction.
4. The final video matches the authoritative character data.
5. A renderer outage does not break gameplay.
6. Duplicate events do not generate duplicate reels.
7. Invalid media is rejected before publishing.
8. An upload processing delay is handled correctly.
9. Invalid credentials do not cause a false success message.
10. A duplicate publishing request does not republish content.
11. Approval-required mode blocks unapproved videos.
12. Disabling automatic publishing prevents new automatic publication attempts.
13. Private visitor data never appears in published videos.
14. Unlicensed or unapproved media assets are rejected by the production asset checklist.

Run the actual tests and record their output in `docs/TEST_REPORT.md`.

Never claim that a video was uploaded to Instagram unless the real API confirms it.

Stop at the phase gate and wait for approval.
Do not deploy to production, run destructive database operations or publish secrets without explicit approval.

Do not automatically enable live advertisements or donations before their configuration and required approvals are verified.

## Final launch gate

The application may be considered ready for controlled launch only when:

- Core pages work.
- Mobile and desktop layouts are verified.
- Character generation is server-authoritative.
- Public leaderboards are functional.
- Sharing works.
- No fake content or unsupported claims exist.
- Ad failures do not break gameplay.
- Donations are optional and correctly configured.
- Privacy and consent behavior is tested.
- Legal pages reflect the actual implementation.
- Business disclosures are complete.
- Asset rights are documented.
- Accessibility and security checks are complete.
- Critical automated tests pass.
- Deployment and recovery instructions exist.
- Required legal and provider reviews are complete.

Do not claim that the product is guaranteed to be lawsuit-proof or fully compliant.

---

# REQUIRED FIRST RESPONSE

Do not implement the entire application immediately.

Start with Phase 0 only.

Inspect the repository and return:

1. Repository assessment.
2. Proposed architecture and dependency choices.
3. User journeys and route map.
4. Database model outline.
5. Monetization architecture.
6. Security and privacy risks.
7. Legal questions requiring review.
8. Phase-by-phase implementation plan.
9. Phase 0 acceptance criteria.
10. Questions that genuinely block progress.

Wait for approval before writing application code.

Your goal is a maintainable product that works, not a large pile of generated files.
