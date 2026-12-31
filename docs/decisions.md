# Decisions

## 2026-12-29 - Conversation before design

Home sends free text, the current task hint and a count of local photos through the workspace conversation. The model can discuss, offer up to three replies, propose work for confirmation, clarify photo use or open the guided designer. Replies are messages and never authorize publishing. Only a pending photo clarification may carry photo references into the next turn of that same chat. A guided handoff creates drafts in the worker transaction. The earlier design endpoint can recover clear campaign requests while preserving existing drafts. Rendering accepts stored JPEG, PNG and WebP photos from the current workspace, including generated images.

## 2026-12-28 - Photo sets in Home

One guided design request may include up to five photos. Create an ordered list of independent Instagram drafts in one workspace transaction. Keep the first ID for existing clients and reject a retry with a different count. Apply shared design choices once, then save, edit, approve and share each post independently. Retry unfinished previews without replacing completed media. Keep originals and editable layers on the originating device. A photo set does not create a campaign, publish or schedule anything.

## 2026-10-28 - Report AI output inside MARKOS

Users can report draft content or an assistant reply directly, or describe another AI output from mobile Help / web Settings. Submit a reason and optional explanation (required for a general report); share only a bounded server-captured excerpt and owned media references. Reporting never changes the draft, readiness, schedule or publication. Retries reuse an idempotency key; changed reports use a new key.

Store reports in a workspace-isolated table with RLS. Include them in workspace export and erasure; remove a deleting account's submitted reports. Platform Super/Product/Support administrators can investigate reports and retrieve only captured media from the reported workspace. Only Super/Product administrators can resolve or dismiss, with an investigation note and an audited, concurrency-checked decision. Finance and Readonly administrators cannot read private reports. Public store review remains blocked until the reporting flow is deployed and verified; listing saves alone do not establish policy compliance.

## 2026-06-10: Canonical Documents

At that time, the project treated `MARKOS_BUILD_SPEC. 2.pdf` and `MARKOS_AGENTS. 2.0.pdf` as canonical over the other planning files. The agent PDF is now retired; this text records the historical rule rather than the current source contract.

> Superseded on 2026-08-16. The historical decision is retained for chronology; the current source contract is recorded below.

## 2026-06-10: Payments Precedence

The implementation plan references Stripe as primary, but the newer build spec supersedes it. Build Bahrain-first payment adapters for CrediMax and BENEFIT, with Stripe as international fallback.

## 2026-06-10: Model Names

Do not hardcode model names in code. Use environment variables and provider interfaces. The named models in source documents are planning examples, not code constants.

## 2026-06-10: Tailwind Major

Use Tailwind CSS 3.4.x for the initial Next.js 14 scaffold because the spec expects a conventional Tailwind config and token mapping. Revisit Tailwind 4 only if it removes friction without changing product behavior.

## 2026-06-10: Next Config Extension

Use `next.config.mjs` instead of the spec example `next.config.ts` because Next.js 14.2 rejects TypeScript config files in this environment.

## 2026-06-10: Brand Onboarding Writes Tone

The spec defines 7 onboarding modules but the Vault has 8 sections, including `TONE`. Treat the Brand module as the source for both `BRAND` and `TONE` when tone words or voice notes are supplied, so onboarding can complete the full Vault readiness score without adding an eighth wizard step.

## 2026-06-10: Public Media Registration Before Storage

Before building S3/CDN upload infrastructure, support workspace-scoped registration of external HTTPS media URLs and attach those media assets to content items. Publish readiness must verify attached media belongs to the same workspace and has an HTTPS public URL. Treat this as scaffolding for Instagram container readiness, not as final storage or publishing.

## 2026-06-10: Local Media Storage Adapter

Use a local filesystem media adapter for development uploads before wiring S3/CDN credentials. Store files under `MEDIA_STORAGE_DIR`, expose them through `/media-files/:workspaceId/:storedFilename`, and keep publish readiness requiring HTTPS public URLs so local HTTP uploads do not masquerade as Instagram-publishable assets.

## 2026-06-11: Instagram Publishing Starts As Dry Run

Build the publishing worker boundary as a dry-run adapter before enabling Meta Graph API writes. The dry-run path validates due time, workspace-scoped media, Instagram connection metadata, and payload shape, but does not mutate scheduled content to `PUBLISHED` or call Meta until OAuth, App Review, and the container -> poll -> publish adapter are implemented.

## 2026-06-11: Meta Graph Adapter Behind Live Flag

Implement the Meta Graph container -> poll -> publish adapter behind `INSTAGRAM_PUBLISH_MODE=live`, while keeping `dry_run` as the default. Live mode can mark content `PUBLISHED` only after Meta returns a published media ID, and records Meta adapter errors as `FAILED` content with a failure reason.

## 2026-06-11: Instagram OAuth Callback Lives In API

Use the API as the Instagram OAuth redirect target at `/v1/workspace/instagram/oauth/callback`, then redirect back to the localized web settings page. Keep manual token entry as a local-development fallback until production App Review credentials are available.

## 2026-06-11: Meta Dashboard Callback URLs

Expose API callback URLs for Instagram webhook verification, deauthorization, and data deletion so the Meta app can be configured during App Review. Verify webhook payload bytes with `X-Hub-Signature-256` and the Instagram App Secret before processing. Deauthorization and data deletion callbacks accept only a valid Meta `signed_request`; untrusted direct account identifiers cannot disconnect credentials.

## 2026-06-11: Instagram Token Refresh Starts Manual

Implement long-lived Instagram token refresh as an explicit workspace API action and settings control before adding a background scheduler. Meta callbacks disconnect workspace Instagram credentials only when the callback includes an account identifier that matches `instagramAccountId`; broader app-scoped user mapping requires a future schema field.

## 2026-06-11: Maintenance Worker Starts As Interval Polling

Run due publishing and Instagram token refresh from a small API-owned maintenance worker with configurable intervals. Defer a durable Redis queue until concurrency, retries, and volume require it; the worker still calls workspace-scoped services so tenant isolation remains enforced.

## 2026-06-11: Meta Callback Events Are Audited

Persist sanitized `AuditLog` entries for Instagram webhooks, deauthorization callbacks, and data deletion callbacks. Redact tokens and signed requests, and write workspace-scoped rows when callback account identifiers match stored workspace Instagram connections.

## 2026-06-11: Standalone Web Typecheck Uses Its Own Config

Use `apps/web/tsconfig.typecheck.json` for standalone web `tsc --noEmit` so typecheck does not depend on generated `.next` artifacts. Keep Next's main `tsconfig.json` compatible with `next lint` and `next build`; `next build` remains responsible for validating generated Next route types.

## 2026-06-11: AI Usage Quotas Reserve Before Generation

Reserve monthly `UsageCounter` quota before strategy and content generation calls, and refund the reservation if downstream generation or persistence fails. In M0, workspace quota limits come from the workspace owner's active plan JSON limits.

## 2026-06-11: Email Verification Starts With Local Token Delivery

Store email verification tokens hashed in Redis and expose the raw token only outside production so the M0 register -> verify -> login flow is testable before choosing a transactional email provider. Production responses omit the token.

## 2026-06-11: RLS Uses The Dedicated App Role First

Enable PostgreSQL RLS policies for workspace-scoped tables against the `markos_app` role, using `app.current_workspace` as the fail-closed tenant selector. Keep migrations and owner-level maintenance on the `markos` role, which bypasses RLS, and use transaction-local workspace context helpers when app-role RLS enforcement is needed.

## 2026-06-11: RBAC Starts With Workspace Route Permissions

Define named permissions in shared types and enforce them in the workspace middleware after resolving the current database membership role. Owners and workspace admins can manage the full workspace surface, editors can create and schedule operational content, viewers stay read-only, and admin support roles get read/audit access until the admin portal introduces narrower global scopes.

## 2026-06-11: Google Login Uses Backend ID Token Exchange

Implement Google login as an API endpoint that accepts a Google ID token, verifies it against Google's issuer, audience, and JWKS, then creates or links a verified workspace user. This completes the M0 backend auth contract while leaving provider button UX and Google client loading to the web layer.

## 2026-06-11: Sensitive Roles Require TOTP-Verified Sessions

Use built-in TOTP generation and verification for sensitive workspace/admin roles. Users enroll while authenticated, sensitive-role login requires a valid six-digit TOTP code once enabled, and refresh tokens carry an `mfaVerified` claim so pre-MFA sessions cannot refresh into admin or finance access.

## 2026-06-11: CI Boots Local Infrastructure With Docker Compose

Run GitHub Actions CI on Ubuntu with Node 22, Python 3.11, pnpm 11.5.2, and Docker Compose services for Postgres/pgvector, Redis, and OpenSearch. Apply Prisma migrations and seed plans before running `corepack pnpm verify` and `corepack pnpm build`.

## 2026-06-11: Observability Uses Sentry SDKs Disabled by Default

Wire Sentry SDK initialization into the Next.js web app, Fastify API, maintenance worker, and FastAPI AI service, controlled by DSN environment variables. Keep DSNs empty in local/test/CI so telemetry is disabled by default, and defer source-map upload/release artifact publishing until staging credentials exist.

## 2026-06-11: Usage Quotas Use Monthly Periods Except Storage

Track AI generations, AI images, strategies, and MARKOS post publishes in calendar-month usage periods. Track storage bytes in one lifetime period because storage is an active allocation rather than a monthly-reset consumption metric.

## 2026-06-11: Paid Usage Requires Active Billing State

Allow usage reservations only for `TRIAL` users with an unexpired trial and `ACTIVE` users. Block `PAST_DUE`, `SUSPENDED`, `CANCELLED`, and expired `TRIAL` states before counters move, returning explicit billing status errors for API calls and blocked publish attempts for workers.

## 2026-06-11: Usage Resets Run in the Maintenance Worker

Run automated usage reset preparation from the API maintenance worker on a configurable interval. The worker idempotently creates current-month counters at zero for monthly metrics and leaves `STORAGE_BYTES` on its lifetime period because storage is an active allocation, not a monthly consumption reset.

## 2026-06-11: Staging Deploy Starts With GHCR Images and Optional ECS Rollout

Build production-shaped containers for the web, API, worker, and AI services on every merge to `main`, publish them to GitHub Container Registry, and roll ECS services only when the GitHub `staging` environment has AWS deployment variables configured. Keep the M0 live-staging acceptance item open until a real cloud target and credentials prove the rollout.

## 2026-06-11: Strategy PDF Export Follows Existing API Naming

Expose strategy PDF downloads at `GET /v1/strategy/:strategyId/pdf` instead of the spec shorthand `/strategies/:id/pdf` so the export route stays consistent with the existing singular `/v1/strategy` and `/v1/strategy/generate` resource naming.

## 2026-06-14: Billing Checkout Starts With Dry-Run Bahrain Gateway Adapters

Implement CrediMax, BENEFIT, and Stripe as typed payment adapter boundaries that create dry-run checkout references while persisting real invoice and payment rows. Keep live merchant credentials, certification, and hosted-payment callbacks open until the Bahrain payment accounts are available.

## 2026-06-14: Bahrain VAT Rounds To Nearest Fil

Calculate BHD billing amounts in integer fils only. For exclusive VAT, add 10 percent VAT to the plan net amount; for inclusive VAT, derive net from gross using nearest-fil integer rounding and store the VAT residual so `netMinor + vatMinor = grossMinor`.

## 2026-06-14: Checkout Capture Activates The Subscription Atomically

Create a `TRIALING` subscription at checkout time and link the draft invoice to it, then capture dry-run payments in one transaction by marking payment `CAPTURED`, invoice `PAID`, subscription `ACTIVE`, and the owner user plan status `ACTIVE`. Treat repeated capture calls as idempotent so payment callbacks can be safely retried.

## 2026-06-14: Metered Usage Uses The Same Hard Quota Guard As Reservations

Enforce plan limits for both pre-reserved usage and post-response metered usage. AI token counters now atomically check the active plan limit before incrementing; if output tokens exceed quota, the generated artifact and AI interaction are rolled back and the pre-reserved generation count is refunded.

## 2026-06-14: Prisma Seed Loads API Env Defaults

Import the API environment bootstrap in `apps/api/prisma/seed.ts` so local and CI seed runs receive the same default `DATABASE_URL` behavior as the Fastify app.

## 2026-06-14: Prorated Upgrades Preserve The Current Billing Period

Charge upgrades only for the remaining-period price difference in integer BHD fils. A prorated upgrade creates a pending target subscription through the current subscription period end; payment capture cancels the previous active subscription, activates the target subscription, and preserves the billing period boundary. Downgrades are rejected until an explicit downgrade or cancellation flow is designed.

## 2026-06-14: Platform Admin Permissions Are Separate From Workspace Ownership

Keep global admin operations behind `admin:read` and `admin:manage` instead of granting them to ordinary workspace owners. `SUPER_ADMIN` and `PRODUCT_ADMIN` can edit global plan limits; support, finance, and readonly admin roles can read admin surfaces without mutating plan configuration.

## 2026-06-14: Admin Plan And Prompt Mutations Are Audited

Write audit log rows for plan-limit edits and prompt template create/update operations in the same database transaction as the mutation. Plan limit edits preserve the existing plan price, currency, and active state, and only merge validated non-negative integer limit keys into `plans.limits`.

## 2026-06-14: Admin Gateway Readiness Starts Read-Only

Expose gateway readiness in the admin portal before allowing gateway credential mutation. Gateway readiness reports missing credential and callback-secret environment keys; live gateway credential storage remains external until merchant accounts and certification details are available.

## 2026-06-14: VAT Invoice Downloads Use Workspace-Scoped PDFs

Expose VAT invoice downloads at `GET /v1/billing/invoices/:invoiceId/pdf` behind `billing:read`. The generated PDF renders the stored invoice amounts in BHD fils, the VAT rate and pricing mode, payment evidence when available, and current tax-profile gaps as explicit notes until seller VAT number and reverse-charge customer VAT ID fields are added.

## 2026-06-14: VAT Compliance Verification Is Code-Backed Per Invoice

Expose `GET /v1/billing/invoices/:invoiceId/vat-compliance` behind `billing:read` so each workspace-scoped invoice can be checked against the supported Bahrain VAT rules before launch. Keep seller VAT registration number, customer VAT ID, reverse-charge handling, and live gateway receipt attachment as operational launch caveats until those external inputs are available.

## 2026-06-14: Bahrain Plan Launch Requires A Local Gateway

Treat Starter and Growth as Bahrain-live only when their BHD plan catalog is active and at least one local gateway, CrediMax or BENEFIT, is configured with credentials and webhook secret. Stripe can remain an international fallback, but it does not close the Bahrain local launch gate by itself.

## 2026-06-14: Model Settings Are Global Admin Configuration

Store editable model slots in a global `model_settings` table keyed by approved environment-style names such as `LLM_PRIMARY_MODEL` and `IMAGE_MODEL_PRIMARY`. Runtime AI gateway calls resolve the database value first and fall back to environment defaults, so admins can change active models without deploy. Model setting updates require `admin:manage` and write `MODEL_SETTING_UPDATED` audit logs with previous and next values.

## 2026-06-14: PDPL Data Rights Are Workspace-Scoped

Implement Bahrain PDPL export and erasure as workspace-scoped owner/admin actions. Export returns active workspace data plus audit evidence. Erasure soft-deletes workspace-owned records that support `deletedAt`, hard-deletes workspace-owned tables without `deletedAt` such as usage counters and Vault history, clears Instagram credentials, preserves audit logs, and anonymizes the owner user only when no active memberships remain.

## 2026-06-17: Health Checks Fail Fast By Dependency Class

Use separate deep-health timeouts for database, Redis, and HTTP dependencies. Internal dependencies get enough time to avoid false negatives during cold local checks, while OpenSearch/AI HTTP checks fail fast so unavailable optional services do not stall `/v1/health/deep` or readiness performance evidence.

## 2026-06-17: OpenTelemetry Core Is Patched By Workspace Override

Pin `@opentelemetry/core` to `2.8.0` through `pnpm-workspace.yaml` overrides because Sentry 10.57.0 resolves a vulnerable `2.7.1` transitive version and the Sentry/OpenTelemetry peer range accepts the patched 2.x package. Keep the override until Sentry resolves to a patched OpenTelemetry version without pinning.

# Instagram OAuth security foundation (2026-07-29)

- At this foundation milestone, Instagram Login requested only `instagram_business_basic`; Facebook Login and Page discovery were intentionally excluded. The provider separation remains active, while the requested-scope subset is superseded by the 2026-08-17 Milestone A contract below.
- Access tokens use randomized AES-256-GCM envelopes. OAuth state uses a short-lived HMAC-protected payload plus an atomic, persisted nonce consumption record so it remains single-use across API instances.
- Requested scopes and provider-confirmed scopes are stored separately because consent requested by MarkOS is not evidence of what the provider actually granted.

## 2026-07-29: Instagram basic connection lifecycle

The active Settings connection uses the persisted encrypted credential record as its only source of truth. Provider profile reads are capped at six owned media items, provider-confirmed scopes remain empty unless Instagram explicitly returns confirmation, and external account IDs are unique across workspaces. Legacy workspace credential columns remain for compatibility but the new OAuth path never writes them.

## 2026-07-29: Instagram identity and ownership release hardening

Instagram Login's stable professional-account identity is the documented `user_id`, paired with `username`; `id` is not treated as interchangeable. Active `(provider, providerAccountId)` ownership remains globally unique, while disconnect deletes the credential record and releases that identity for a later authorized connection. New Instagram tables use the repository-standard `app_current_workspace_id()` RLS context and explicit `markos_app` grants.

## 2026-07-29: Instagram callbacks use transaction binding

The web app and API use bearer tokens stored by the browser client rather than an API-origin server session, and Instagram returns to a public API callback. The callback therefore uses transaction binding, not independent returning-browser authentication: only an authenticated member with `instagram:manage` can create the signed, expiring state and persisted nonce; atomic nonce consumption maps the callback back to that initiating user and workspace before any provider exchange. A different browser session cannot redirect the result to its own workspace because the callback accepts no workspace input and persistence uses only the integrity-protected transaction binding. Callback query values are stripped from application URLs and error telemetry. A future server-session design may add returning-browser binding, but this slice does not claim it.

The business-basic implementation at this date consumed `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_OAUTH_REDIRECT_URI`, `INSTAGRAM_GRAPH_VERSION`, `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, and `INSTAGRAM_OAUTH_STATE_SECRET`. Its authorization, short-token, long-token, refresh, and Graph hosts were constrained in code, and its permission subset was exactly `instagram_business_basic`. The scope subset is superseded by the 2026-08-17 Milestone A contract; the host and security boundaries remain.

At this date, `INSTAGRAM_OAUTH_SCOPES` was an inert compatibility input for the connection flow. The 2026-08-17 Milestone A contract supersedes that behavior: it now drives a constrained allowlisted authorization request and requested-scope persistence. `INSTAGRAM_OAUTH_AUTHORIZE_URL`, `INSTAGRAM_OAUTH_TOKEN_URL`, `INSTAGRAM_LONG_LIVED_TOKEN_URL`, and `INSTAGRAM_REFRESH_TOKEN_URL` remain inert compatibility inputs; active clients constrain their hosts in code. Secure refresh still delegates to `InstagramBasicClient`, whose refresh endpoint is constrained in code.

## 2026-07-30 — Encrypted Instagram credentials are the only active credential source

Publishing, analytics, readiness, scheduled refresh, Meta deauthorization, and workspace erasure resolve Instagram connections through `instagram_connection_credentials`. Provider adapters may receive a transient workspace-shaped value only at the authorized provider-call boundary; no active consumer reads or writes legacy plaintext workspace token columns. The legacy columns remain nullable for migration compatibility and are cleared during disconnect/erasure. CI uses a disposable `markos_ci_test` database and test-only encryption/OAuth values so encrypted integration suites execute without Meta access.

## 2026-08-02: Local API Environment Loading Is Explicit

Load an optional repository-root `.env` from the API environment module for local API, worker, and seed entry points, while preserving already-injected process variables. Keep Prisma CLI migrations, Next.js environment files, Docker build arguments, GitHub Actions variables, and Railway runtime variables as separate explicit contracts. Treat an empty optional `MEDIA_PUBLIC_BASE_URL` as absent and fall back to the public API media route for the business-basic connection milestone.

## 2026-08-03: Instagram Login professional identity comes from the token-authenticated profile

For Instagram Login, retain the authorization-code exchange `user_id` only as a required response field from the exchange contract. Retrieve `/me` with the access token derived from that validated callback, request the documented `user_id` and `username` fields, and persist `/me.user_id` as the professional account `providerAccountId`. Do not request `/me.id` or compare identifiers across the exchange and profile responses: Meta documents the exchange value as an Instagram-scoped user ID and `/me.user_id` as the Instagram professional account ID, but does not explicitly guarantee equality between either value and `/me.id`. Production has also shown that the previously required exchange `user_id === /me.id` equality rejects a legitimate authorization. No client-supplied account ID needs comparison because the profile is obtained directly from Meta with the exchanged token. Facebook Login for Business uses a different discovery contract (Facebook User token -> Pages -> `instagram_business_account.id`) and is not interchangeable with this flow.

Official contract references:

- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/get-started
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/get-started
- https://developers.facebook.com/docs/instagram-platform/reference/me

## 2026-08-03: Instagram OAuth diagnostics terminate at route boundaries

Use one typed, low-cardinality diagnostic taxonomy across Instagram OAuth start, callback security, provider exchange/validation, atomic credential persistence, secured post-write reads, redirect completion, and connection status. Lower layers annotate and rethrow without logging; the owning request boundary emits exactly one sanitized terminal failure. Emit only start and fully completed callback success lifecycle events. Allowlist provider status/type/numeric codes and recognized Prisma codes, never raw errors, metadata, queries, URLs, secrets, state, tokens, or identities. Preserve the existing transaction and security controls while tracking the active inner persistence operation so rollback does not erase the diagnostic stage.

## 2026-08-03: Instagram credential keys use one canonical contract

`INSTAGRAM_TOKEN_ENCRYPTION_KEY` must be canonical Base64 that decodes to exactly 32 bytes. Environment parsing checks the decoded length when the optional value is present; the credential boundary additionally round-trips the value to enforce canonical Base64 before AES-256-GCM encryption or decryption. A variable being present is not configuration readiness. Missing or invalid configuration must remain a non-retryable sanitized OAuth diagnostic and must never print the key, decoded bytes, ciphertext, IV, or authentication tag.

The production incident that established this operational lesson was classified only as `credential_configuration` / `encryption_key_invalid` / `retryable: false`. Replacing the invalid value through the external secret manager allowed a fresh connection to succeed. No credential value or derivative belongs in repository documentation or evidence.

## 2026-08-03: A production connection does not activate adjacent Instagram scope

Treat the 2026-08-03 production business-basic OAuth success as completion of the first real professional-account connection milestone only. It proves the connection path for that attempt; it does not activate or verify publishing, insights, App Review, full-lifecycle refresh, provider-side revocation, or launch readiness. At that date the client requested exactly `instagram_business_basic`. The coordinated 2026-08-17 Milestone A code, dashboard, environment, and test change supersedes the requested-scope behavior, but deployment, reconnect, and external provider evidence remain required.

## 2026-08-03: Railway is the early-stage operating platform

Use Railway as the current early-stage deployment direction, with an approximate planning horizon through the first 50 users while capacity, reliability, and security are observed. This does not approve or schedule a migration at a numeric threshold. AWS remains a possible later expansion or migration direction.

## 2026-08-04: Instagram disconnect does not depend on provider confirmation

Instagram Login with `instagram_business_basic` has no documented server-side permission-revocation operation equivalent to the Facebook Login revoke flow. A controlled live call to the previously assumed versioned `graph.instagram.com` `/me/permissions` edge was rejected with HTTP 400, provider type `IGApiException`, code 100, and subcode 33. Do not retry that unsupported operation or describe it as pending provider propagation.

When a workspace disconnects Instagram, atomically delete the local encrypted credential, legacy credential fields, and bounded recent-media cache, record the sanitized outcome in the disconnect audit, and return `ACTION_REQUIRED` with Instagram's Apps and websites URL. The UI must tell the user to select **Remove** next to MarkOS AI-IG. A controlled Railway test on 2026-08-05 verified that this manual action moved MarkOS AI-IG from Instagram's Active list to Removed and caused Meta to call the configured deauthorization endpoint.

That live callback reached MARKOS but failed signed-request verification with HTTP 403. Successful deauthorization callback verification, correlated audit completion, former-token invalidation, and live data-deletion delivery are therefore deferred follow-up work rather than part of this disconnect task's completion claim.

Disconnect is not workspace-data erasure. Preserve generated/imported content, publishing history, analytics, and Knowledge Vault learning until the user invokes the separate workspace erasure controls. OAuth authorization URLs disable Facebook Login and force Instagram authentication so a connect or reconnect attempt can use a different professional account. Successful signed callback verification, data-deletion delivery, and former-token invalidation remain controlled live-provider verification gates; local and mocked tests cannot close them.

The existing GHCR image pipeline, optional ECS rollout, placeholder CDK stack, and build specification's AWS target remain useful future references, but they are not evidence that AWS is the current runtime. Exact Railway project, environment, service, networking, and variable state remains externally managed and must be inventoried in Railway before it is described as current fact.

## 2026-08-05: Instagram disconnect logs each external-operation stage

Emit sanitized, structured lifecycle records for the workspace Instagram disconnect request, credential lookup, required provider-removal action, local cleanup, and terminal completion. Log the inbound Meta callback request, content-type category, payload parsing, signature verification, credential lookup, local cleanup, audit persistence, and terminal completion under its API request ID. Retain only low-cardinality allowlisted outcomes; never log tokens, encrypted credentials, raw provider bodies, URLs, account or workspace identities, signed requests, raw headers, or raw errors. Logging failure must not alter disconnect or callback behavior.

## 2026-08-05: Deauthorization accepts strict raw and multipart signed-request envelopes

Sanitized Railway evidence from the controlled removal showed two adjacent Meta requests: a form-encoded data-deletion callback completed HMAC verification and returned HTTP 200, while the deauthorization callback used a non-form content type and failed signed-request verification with HTTP 403. Because both paths use the same base64url/HMAC implementation and `INSTAGRAM_APP_SECRET`, treat the deauthorization failure as a request-envelope parsing/encoding incompatibility rather than weakening cryptographic verification or adding a second secret.

For Meta callback media types handled as raw text, normalize only an exact two-segment base64url value into the existing `signed_request` field shape. Continue accepting the existing JSON and form shapes, and continue rejecting missing, malformed, or tampered signatures with HTTP 403 before any credential lookup or cleanup. Emit only an allowlisted verification-failure category so a controlled retry can distinguish envelope, configuration, signature, payload, and identity failures without recording secrets, signed requests, bodies, headers, or account identities. Data-deletion product behavior and live completion remain separate follow-up work.

The first live retry after adding the raw-envelope fallback still produced HTTP 403 with `signed_request_missing`; sanitized telemetry showed that Meta used a media type outside URL-encoded form, JSON, plain text, and a raw two-segment token. Accept the remaining standard form envelope, `multipart/form-data`, only when a valid boundary contains exactly one non-empty field named `signed_request`. Keep the same HMAC verification and add allowlisted `multipart` and `octet_stream` media categories.

A subsequent controlled Railway retry confirmed that Meta delivered multipart form data. MARKOS completed signature verification, matched the stored credential, completed local cleanup and audit persistence, returned HTTP 200, and refreshed Settings to Disconnected without any rejected callback stage. This verifies signed deauthorization handling in the Railway test environment; it does not verify former-token invalidation or end-to-end data-deletion behavior.

## 2026-08-04: Browser sessions use cookie-backed silent renewal

Keep refresh tokens in a path-scoped `httpOnly` cookie and keep access tokens only in the browser's in-memory Zustand session store, as required by the build specification. Persist token-free user, workspace, and role identity metadata only so the app can distinguish a returning expired session from a visitor. Authenticated API requests renew only after the precise `INVALID_TOKEN` response, retry once, and preserve the session on temporary network or server failures. Serialize refresh requests with the browser Web Locks API so tabs sharing the rotating cookie do not reuse a token concurrently. A terminal refresh failure clears the browser identity and sends the user to localized login; successful forced reauthentication lands on `/{locale}/app/settings#profile`.

## 2026-08-05: Strategy is the first provider-backed AI vertical slice

Use the existing Strategy flow for the first real provider integration because it already joins workspace-scoped Vault retrieval, prompt selection, quota reservation, artifact persistence, AI interaction records, and token metering. Keep the other generation routes deterministic until each receives its own typed provider contract and focused acceptance criteria.

Call OpenAI through a narrow Python adapter using the Responses API and strict Structured Outputs. Select the provider with `AI_TEXT_PROVIDER`, keep `local` as the safe development default, resolve the long-form model through configuration, disable provider-side response storage, and record the provider-returned model and token usage. Treat Vault chunks and optional database prompt templates as data, not instructions, and do not send the workspace identifier in provider prompt text.

Generate Strategy content in the explicitly requested `ar` or `en` locale within the existing single-language Strategy schema. Do not expand the product contract to duplicate every field bilingually without a separate product decision. Enforce the shared internal bearer token on all non-health AI routes, bound both API-to-AI and provider calls with timeouts, and expose only sanitized typed errors.

The adapter and fake-client tests are implementation evidence, not live-provider evidence. The first real-key smoke test must use synthetic non-client context, run only after the code path is green, and avoid printing the credential or raw provider payload. `costMinor` remains zero until model pricing and currency conversion have a reviewed implementation; actual token metering does not by itself complete cost governance.

## 2026-08-06: TOTP enrollment QR codes render locally

Treat the authenticated API's `otpauthUri` response as the sole input for the MFA enrollment QR code. Render that value as an SVG inside the browser instead of sending the URI or TOTP secret to an external QR service. Keep the manual setup key visible and copyable during enrollment as an accessibility and recovery fallback, and remove both the QR code and secret from the Settings surface after successful enablement.

Accept exactly six numeric verification digits in a high-contrast, one-time-code input before calling the existing enable endpoint. This presentation decision does not change the role-based MFA policy, enrollment secret lifecycle, login challenge, or backend verification contract.

## 2026-08-06: Onboarding persists only disclosed business answers

Use the seven canonical onboarding modules in the experience flow—Company, Products, Story, Audience, Competitors, Brand, and Objectives—followed by a non-generative review screen. Products appears second because it is the other essential input for the first profile; the module names and persistence contract do not otherwise change. Prefill only the authenticated workspace name. Choices, examples, placeholders, color palettes, and option lists may guide the user, but they must not become stored business facts until the user selects or enters them.

Retire the fixture-backed `markos.onboarding.draft` browser key and begin with the versioned `markos.onboarding.draft.v2` key. This intentionally discards old Zain-based drafts. Remove the simulated social connection screen, generated-content counts, readiness percentage, and hidden payload values. A validation or API failure keeps the draft locally and blocks forward navigation; completing onboarding clears the versioned draft only after the API confirms completion.

## 2026-08-06: Workflow notifications appear at the top

Use an accessible fixed top notification for Settings and onboarding workflow feedback instead of appending low-visibility messages after page content. Success and informational notifications dismiss automatically after six seconds and remain manually closable; errors and warnings remain until dismissed so consequential failures or required third-party actions are not lost. Preserve an inline action when the workflow requires the user to continue on an external provider page.

## 2026-08-06: Onboarding completion requires an approved resolved profile

Supersede the earlier non-generative final review with one narrow onboarding orchestration step. After all seven canonical modules reach 100% Vault completeness, a verified user may ask MARKOS to resolve those raw answers into a bilingual draft business profile. This is an internal onboarding profile resolver, not a ninth public agent; the eight-agent product taxonomy remains unchanged.

Keep the raw onboarding entries as the source record. Store each generated draft and its token usage in the workspace-scoped AI interaction history, allow the owner to edit both Arabic and English, and write only the approved version to `COMPANY/business-profile`. Mark onboarding `COMPLETE` only after approval. Editing a canonical onboarding module invalidates the current resolved profile and returns the workspace to `IN_PROGRESS`, while preserving prior generated and approved interactions as history.

Use the configured long-form model through the protected API-to-AI boundary, strict Responses API JSON Schema output, provider-returned token metering, and the existing `AI_GENERATION` quota. Disable provider-side response storage and emit only sanitized lifecycle diagnostics: schema name, model, terminal category, status code, cause type, request-ID presence, and token counts. Never log prompts, Vault values, provider bodies, credentials, raw errors, or workspace identities.

## 2026-08-11: Sunlit Social Studio Is The Active UI Direction

Adopt the bright, warm "Sunlit Social Studio" direction in `docs/ui-design-foundation.md` for future MARKOS UI work. It replaces the dark "AI Marketing Command Center" export as the active visual reference, but does not replace the authoritative product behavior in the build spec or experience flows.

## 2026-08-12: Sunlit UI Uses Only Canonical Product Routes

Mount the adopted Sunlit marketing, authentication, verification, and legal surfaces directly at the localized canonical routes. Remove the `/design-preview` route family, duplicate dark public/authentication components, preview-only Settings surface, and preview terminology rather than maintaining a fallback UI or compatibility redirects.

Preserve application behavior during the cutover: email/password signup and login call the typed API client, refresh tokens remain in the existing HTTP-only cookie flow, unverified users are sent to verification, successful token verification renews the session and resumes onboarding, and MFA login reveals the six-digit challenge when required. Keep Google, Apple, forgot-password, and reset-password controls honest and unavailable until their complete provider or API contracts are implemented; visual presence is not evidence that those capabilities are live.

## 2026-08-12: Sensitive settings use a fixed 15-minute MFA step-up

Represent recent MFA assurance with an absolute `mfaVerifiedUntil` Unix timestamp in the access token, refresh token, and browser session contract. A successful TOTP challenge creates a 15-minute window. Refresh-token rotation carries the original deadline without changing it, so returning from Instagram OAuth does not force a second challenge and repeated refreshes cannot turn the window into a sliding session.

Keep role-required login assurance separate from recent-action assurance. Roles that require MFA may continue refreshing an authenticated session after the action window expires, but endpoints marked `mfaRequired` check the unexpired absolute deadline and require a new TOTP step-up for sensitive Instagram changes.

## 2026-08-12: Settings is standalone and app pages are task-first

Render `/{locale}/app/settings` outside the main application shell. Use one internal settings menu, keep the locale control in the page header, and return to the last recorded main application route or Overview. Group account and workspace identity, connected accounts, security, billing, and data/activity by user task; show one compact Instagram account preview instead of reproducing its media feed.

Use compact page introductions throughout the primary app and prioritize live state, decisions, and controls in the first viewport. Oversized static hero panels are a marketing pattern and should not consume the working area of Overview, Strategy, Create, Insights, or Business Profile.

## 2026-08-16: Active sources replace the original planning set

Use the root `AGENTS.md`, `docs/source/MARKOS_BUILD_SPEC. 2.pdf`, and `docs/source/MARKOS_EXPERIENCE_FLOWS.md` as the active instruction, structural, and behavioral source set. Use `docs/project-status.md` as the dated implementation/evidence overlay; it does not change target behavior by itself.

The original PRD, implementation plan, cost model, Figma design document, and PDF copy of the old agent instructions were compared with the active sources before retirement. Preserve them under `docs/archive/source/` as non-normative history. Do not copy their time-sensitive pricing, model, AWS, Facebook-Page, permission, or provider-limit assumptions into current work without renewed research. The build specification's PRD reference map, the active experience flows, the Sunlit product-surface inventory, and the Bahrain operational runbooks retain the requirements that still govern the final system.

## 2026-08-16: Sunlit cutover does not reduce final product scope

PR #19 intentionally replaced the previous public and authenticated presentation with Sunlit Social Studio and retired the temporary `/design-preview` route family. Deleting the old dark panels during that cutover did not remove their underlying capabilities from the build-spec target.

Treat the missing full operational surfaces recorded in `docs/ui-design-foundation.md` as deferred Sunlit restoration or reimplementation work, not as intentionally removed product scope. Do not blindly restore deleted components from Git history: use their behavior only as evidence, then implement the current API, session, workspace, accessibility, and Sunlit contracts. A redirect from an old route to a smaller current surface is compatibility behavior, not proof that the original capability has been replaced.

## 2026-08-16: Strategy horizons distinguish target from current validation

The intended final product offers 30-, 60-, and 90-day Strategy generation. Which horizons belong to which plans remains a product decision. A 7-day Strategy is a possible future option, not an accepted contract yet.

Current source exposes 30/60/90 choices in the Sunlit Strategy UI, defaults that UI to 30 days, and validates any integer horizon from 30 through 180 days at the shared API boundary. Do not describe 7-day generation as implemented; adding it requires an explicit validation, provider-contract, quota, plan, UI, and test change.

## 2026-08-16: Graph v25.0 is provisional configuration

MARKOS has one Instagram product integration, but current source separates the Instagram Login/account client settings from the publishing/analytics adapter settings. This is a transport/configuration split, not a claim that the product uses two unrelated integrations.

Use v25.0 provisionally for both version defaults because it is the only visible version in the supplied Railway snapshots and is the current working choice. This is not an API-research conclusion. Before enabling either remaining permission, verify the correct hosts, version placement, endpoints, fields, media requirements, metrics, review contract, and migration implications against current authoritative Meta documentation and the real dashboard.

## 2026-08-17: Milestone A locks one Instagram Login application contract

Supersede the provisional repository transport split for the Milestone A application implementation. Request the canonical ordered set `instagram_business_basic`, `instagram_business_content_publish`, and `instagram_business_manage_insights`; reject duplicates, unknown permissions, missing basic, and Facebook Login permission names. Persist the requested set on a fresh connection, expose it separately from provider-confirmed scopes, and never infer provider confirmation from the authorization request alone.

Use fixed `https://graph.instagram.com/v25.0` versioned calls for Instagram account, publishing, and insights operations. Publishing and insights send the access token in the bearer header, bound provider calls by timeout and response size, and expose only sanitized application error codes. Retire the publishing/analytics `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`, `META_GRAPH_BASE_URL`, and `META_GRAPH_VERSION` inputs from application readiness; retain the separately consumed webhook verification token.

For the controlled Standard Access proof, publish exactly one validated JPEG through an item-specific, MFA-protected operator route. Use only a process-local duplicate guard for this manual window and keep durable leases, restart recovery, Reels, carousels, and worker scheduling in Milestone B. Account insights use `reach,profile_views` with `period=day`; media insights use `shares,comments`. Preserve absent provider metrics as unavailable and explicit numeric zero as zero throughout persistence, summaries, UI, PDF, and Vault learning.

This decision does not establish provider-granted permissions, deployment, reconnect, live publish/insights success, or App Review. The private Railway Bucket and just-in-time signed-URL design was still pending at the time of this application-contract decision and is superseded by the storage decision below.

## 2026-08-17: Milestone A uses a private Railway Bucket and provider-only signed reads

Use a private Railway Bucket through its S3-compatible interface for Milestone A media. Retain the local filesystem driver for local development. Stored object keys are workspace-prefixed, application-generated, non-overwritable, and persisted as stable `s3:` keys; the ordinary API-facing media URL remains a stable authenticated/application proxy URL rather than a signed bucket URL.

Generate a fresh presigned GET URL from the stored key immediately before Meta image-container creation. Never persist, return to ordinary clients, or log that URL. Configure the API through Railway references to the Bucket-generated `AWS_ENDPOINT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET_NAME`, and `AWS_DEFAULT_REGION` credentials. Set the application-owned values `MEDIA_STORAGE_DRIVER=s3` and `AWS_S3_URL_STYLE=virtual`; constrain `SIGNED_URL_TTL` to 300–86,400 seconds with 3,600 seconds as the Milestone A starting value. `MEDIA_PUBLIC_BASE_URL` remains optional when `API_BASE_URL` is the canonical public HTTPS API origin.

Sarah reported on 2026-08-17 that the private Bucket exists, its five credentials are wired to the API, `AWS_S3_URL_STYLE=virtual` is set, and a test image is visible in the Bucket. That operator report does not yet prove application-path upload/read/delete, retention/backups, an external presigned read, deployment of the reviewed application commit, or Meta fetchability. Those remain infrastructure and joint live-verification gates. Direct browser-to-Bucket upload/CORS, lifecycle cleanup, worker credentials, and durable publish attempts remain Milestone B work; browser-to-API upload is part of the application flow.

## 2026-08-18: Content media and post drafts remain workspace-owned with separate lifecycles

Store media under workspace-prefixed object keys and keep `MediaAsset` ownership at `workspaceId`. A user's or workspace member's identity may be recorded later as attribution/audit metadata, but it must not become the storage ownership boundary or permit an asset to cross workspaces.

Treat **Remove from draft**, **Delete post draft**, and permanent media-library deletion as distinct actions. Removing media from a draft only detaches the asset. Deleting a post draft soft-deletes the workspace-scoped `ContentItem` and leaves its media assets in the workspace library. Permanent object deletion continues to require no active content references; product-facing media-library deletion and orphan reconciliation remain Milestone B.

Content and media can change only in `DRAFT` or `IN_REVIEW`. Reopening an `APPROVED` item explicitly invalidates approval and returns it to `DRAFT`. A `SCHEDULED` item must first pass through a separately confirmed cancellation back to `APPROVED`; draft deletion is then a second, separately confirmed action. The draft deletion control never represents deletion of an already-published Instagram post.

For the Milestone A feed upload, reject rather than silently transform incompatible input. Require JPEG bytes, a `.jpg`/`.jpeg` name, `image/jpeg`, no more than 8,000,000 bytes, 320–1,440 pixel width, and an aspect ratio from 4:5 through 1.91:1. Derive dimensions from the uploaded JPEG structure on the API. Keep decode/re-encode, color normalization, source/derivative relationships, and platform-specific variants in Milestone B; the preview must preserve source framing while stating that Instagram may recompress and convert color to sRGB.

## 2026-08-19: Provider responses remain inspectable during AI quality tuning

Temporarily supersede the earlier stateless Responses API choice while MARKOS content quality, latency, and token efficiency are being tuned. Default `OPENAI_STORE_RESPONSES` to `true` and send that explicit value through the shared structured-output adapter so approved inputs and outputs can be inspected in the correct OpenAI project dashboard. This applies to provider-backed Strategy, onboarding-profile, and content-copy requests; the deterministic local provider remains the default development mode.

Stored provider state can include the business context deliberately sent to the model. Never send secrets, credentials, raw private identifiers, or production customer data that has not been approved for provider processing. Revisit and normally disable storage at the production privacy/retention gate or when the tuning phase ends. A Zero Data Retention project overrides the requested storage behavior. Dashboard presence is quality-review evidence, not proof that MARKOS persisted the result or completed the browser-to-provider journey.

## 2026-08-19: Calendar MVP is week-first and manages existing content truthfully

Make Calendar a primary Sunlit destination between Create and Insights. Default to a week-first actionable view, provide a compact month overview, surface the next meaningful content action, and keep Draft/Review/Ready work in an unscheduled queue. Use Bahrain-local labels, bilingual/RTL behavior, and text plus color for status. The mobile primary navigation centers the active destination so Calendar remains discoverable in both directions.

Build this MVP from existing workspace-owned `ContentItem` records. Do not fabricate pre-draft planned slots: the current `ContentCalendar.plan` is only a monthly index of scheduled content IDs and cannot represent an objective, pillar, topic, or proposed time before content exists. A complete AI monthly plan needs a reviewed slot contract linked to a content item in a later pass.

Add the ordinary user-facing `POST /v1/content/:contentItemId/reschedule` contract for `SCHEDULED` and `FAILED` items. Update the content item and its monthly index in one transaction, clear the bounded prior failure on recovery, and retain separately confirmed schedule cancellation. This route requires no migration or new cloud service. A saved schedule remains MARKOS state, not provider-confirmed automatic publication, until the durable worker and live Instagram path are separately verified.

## 2026-08-19: Milestone A container polling covers five minutes without automatic retry

For the controlled JPEG proof, query the new container once immediately and then at one-minute intervals for five further attempts. Use `INSTAGRAM_CONTAINER_POLL_ATTEMPTS=6` and `INSTAGRAM_CONTAINER_POLL_DELAY_MS=60000` as the application defaults, which covers five elapsed minutes while keeping the provider polling cadence bounded.

Treat a container-processing timeout as an operator-review state, not an automatic retry signal. Do not issue another publish request or create a replacement container until the operator confirms that no provider media ID was persisted and no post appeared. Durable container IDs, attempt state, reconciliation, leases, and retry policy remain Milestone B work.

The item-specific publish route continues to require a workspace-owned `POST` in `SCHEDULED` state with `scheduledAt` at or before the current API time. `APPROVED` is a prerequisite state in the journey, not a publishable substitute for a due schedule.

## 2026-08-20: Create uses an action hub before a focused Draft Editor

Open Create in an overview/action-hub state when no content item is selected. Do not mount a large empty post form by default. The primary actions are **Start a blank post**, **Draft with MARKOS AI**, **Explore content ideas**, **Continue a draft**, and **Open Calendar**. Account readiness and recent performance may appear as supporting cards only when backed by real workspace/provider data; empty states must not invent activity or success.

**Start a blank post** is a first-class manual path. It creates one workspace-owned `DRAFT` without Vault retrieval, an AI request, or AI quota/token usage. **Draft with MARKOS AI** creates an editable grounded draft through the existing metered generation boundary. Content ideas remain suggestions until the user deliberately selects one; merely viewing an idea must not create a saved item or consume publishing state.

After a draft is created or selected, Create becomes the focused Draft Editor for caption, hashtags, CTA, media, follower-style preview, approval, scheduling, cancellation, and deletion according to the existing lifecycle. AI assistance is optional and contextual inside the editor; it must never overwrite user work without confirmation. Manual media upload remains first-class. Provider-backed image generation must use the configured image-provider interface, enforce quota/metering and moderation, normalize or reject output into the supported Instagram JPEG contract, and use the local JPEG renderer only as an explicitly selected development fallback.

The information architecture is locked; implementation remains a subsequent UI/API slice. The smallest API addition is an ordinary workspace-scoped blank-content create contract consistent with the build specification's `POST /content` catalogue.

## 2026-08-20: Provider images are direct, validated workspace JPEGs

Use the OpenAI Images API behind the independent `AI_IMAGE_PROVIDER` selector so image rollout does not change text-provider behavior. Resolve the model through the existing `IMAGE_MODEL_PRIMARY` slot; the initial live setting is `gpt-image-2`. Generate one medium-quality, 90%-compressed JPEG with automatic provider moderation. Request exact sizes of 1024×1024 for 1:1, 1024×1280 for 4:5, and 1008×1792 for 9:16.

Reserve the workspace's `AI_IMAGE` allowance before making the paid provider request. Require provider usage, valid base64, a decodable JPEG, no more than 8 MB, and exact requested dimensions before storage. Then reserve storage, persist the workspace-owned object and attachment, and record the interaction and input/output tokens transactionally. Refund the image allowance when moderation, provider, validation, storage, or persistence prevents delivery. Never send a raw workspace ID to the provider or log prompts/image bytes; use a pseudonymous provider user identifier.

## 2026-08-20: Business Profile editing is an explicit return to onboarding

An ordinary visit to onboarding still redirects a workspace whose business profile is complete and approved to Strategy. The **Review and edit profile** action is different: it opens onboarding in explicit edit mode and hydrates the seven modules from the workspace's current Vault values so the user edits existing truth rather than an empty form.

Saving any changed canonical module retains the existing invalidation contract: the resolved profile becomes stale, onboarding returns to `IN_PROGRESS`, and the user reviews and approves a regenerated profile before it becomes the new grounding record. Historical approved interactions remain preserved.

## 2026-08-23: UI feedback is interpreted within the active Sunlit system

Treat meeting notes, screenshots, templates, design exports, and stakeholder suggestions as evidence and prompts for investigation rather than automatic product requirements. Keep raw review notes outside the active repository documentation. Promote only an interpreted problem, proposed direction, decision state, preserved contracts, and observable acceptance criteria. The product team may accept, reframe, defer, or reject a suggestion.

Keep `docs/ui-design-foundation.md` as the active visual and interaction authority beneath the build specification and experience flows. Use `docs/ui-ux-workflow.md` for reference, prototype, implementation, and QA practice, and `docs/ui-ux-improvement-plan.md` for the interpreted working backlog. Archive the superseded light/red and dark command-center checklists, exports, and dated state audits rather than leaving them in the active documentation root.

Prototype consequential navigation, information hierarchy, multi-step journey, and dense workspace changes before implementation when feasible. A Figma file, browser prototype, or annotated screenshot is evidence only after the intended frames and relevant states have been visually reviewed. Preserve application behavior, workspace isolation, approval gates, metering, accessibility, Arabic/RTL, and honest external-provider state throughout visual work.

## 2026-08-25: Draft planning time is distinct from a publishing schedule

Supersede the August 19 assumption that every Draft/Review/Ready item belongs in the unscheduled queue. Add an optional `plannedAt` timestamp to the workspace-owned content item contract. A saved `DRAFT`, `IN_REVIEW`, or `APPROVED` item without `plannedAt` belongs in Unscheduled; one with `plannedAt` appears on the corresponding Calendar date and time. The UI collects the planned date and time together and stores one timezone-safe instant.

`plannedAt` is planning metadata, not publishing state. Setting or changing it must not mark an item Ready, put it in the publishing queue, or cause the worker to publish it. `scheduledAt` remains reserved for the explicit schedule/reschedule contract and `SCHEDULED` or recoverable `FAILED` state; `publishedAt` remains the provider-confirmed publication time. Calendar must never substitute `createdAt` or `updatedAt` for any of these timestamps.

The explicit Schedule action may begin with `plannedAt` as its proposed value, but it must still require confirmation and write `scheduledAt` through the existing scheduling boundary. Scheduling may retain `plannedAt` while the schedule is active, but cancelling the schedule clears both `scheduledAt` and `plannedAt`, returns the item to Ready, and moves it to Unscheduled. In Calendar Post Focus, that transition unwinds one level to the originating Day Focus and reports the move through timed feedback. A planned time that passes without scheduling is an attention state, never permission to publish.

Opening **Start a blank post** now begins with an unpersisted browser working copy rather than immediately inserting an empty `ContentItem`. The planned date/time itself counts as a meaningful edit: saving an otherwise empty working copy with that value creates a legitimate Calendar draft, while leaving a completely untouched working copy creates nothing. In-app navigation away from meaningful unsaved changes offers Save draft, Discard changes, and Keep editing; a confirmed save does not make the item Ready.

Keep the existing least-cost persistence boundary for AI copy generation. Submitting a valid **Generate draft** request is the user's deliberate decision to create a saved workspace `DRAFT`; successful generation persists the content and AI interaction and meters usage. The UI must disclose that boundary before submission. Leaving the generated draft without later local edits needs no save prompt; discarding later edits restores the last saved generated version, while deleting the generated draft remains a separate explicit action and does not refund consumed AI usage.

For the first implementation, manual edits remain explicit-save changes and media actions require an already persisted draft. Keep upload and AI-image controls unavailable on a new unsaved working copy, explain the save-first boundary in the editor, and revisit temporary media only if a later media-first Create redesign proves that extra architecture worthwhile.

## 2026-08-25: Calendar reads use a bounded workspace range and a paginated Unscheduled queue

Add one workspace-scoped `GET /v1/calendar` read contract for the connected Week, Month, Day Focus, and Post Focus experience. The client supplies an inclusive `from` and `to` date range of no more than 63 Bahrain calendar days, optional real content-status and content-type filters, and bounded Unscheduled offset/limit parameters. Every placed item, Unscheduled item, and referenced media asset must belong to the active workspace.

Calendar placement follows lifecycle timestamps rather than record creation time: Draft/Review/Ready items use `plannedAt`, Scheduled and Failed items use `scheduledAt`, and Published items use `publishedAt`. Draft/Review/Ready items without `plannedAt` form the paginated Unscheduled queue. Do not fall back to `createdAt` or return an arbitrary newest-content slice.

Return the placed records, only the referenced media assets needed to render them, the filtered Unscheduled page with its total and next offset, and the Calendar summary in one response. Status filters apply to the content collections; the summary remains a stable workspace overview while a status filter is active. Content-type filtering applies to both collections and the summary. Offset pagination is the smallest conventional option for the expected initial volume; revisit cursor pagination only if concurrent queue churn or substantially larger workspaces make stable traversal necessary.

## 2026-08-27: Graph v26 migration is a provider-integration gate, not a Create prototype prerequisite

Continue the Create workflow audit and browser prototype against the existing application contracts without first changing the Instagram Graph version. Meta introduced Graph API v26.0 on July 29, 2026, but its versioned changelog does not change the organic Instagram Login publishing, account, or insights endpoints currently used by MARKOS. The recent Instagram AI-label, audio, and media-protection changes relevant to Create are documented separately as applying to all versions; moving to v26.0 does not make the Facebook-Login-only Audio API available to the current Instagram Login architecture. Graph v25.0 remains supported until July 29, 2028.

Before new Create controls are wired to Meta requests—or before the next controlled live publishing and insights proof—run one bounded v26.0 compatibility pass. Update the canonical version constant, strict environment validation, focused Instagram client fixtures, and current operational documentation together. Coordinate the Railway `INSTAGRAM_GRAPH_VERSION` value with the deployment because the application intentionally rejects a runtime version that differs from its reviewed contract.

The migration does not itself expand permissions, change login architecture, prove provider acceptance, or authorize newly documented fields. Re-run the focused account, publishing, analytics, environment, and security-contract checks, then apply the existing staging and live-provider evidence gates. Keep audio-library access, comment-management permission expansion, and any other login or scope change as separate reviewed decisions.

## 2026-08-27: First-save orchestration may include a browser-local manual JPEG

Supersede the August 25 persisted-first restriction for manual media only. A user may select and preview one validated JPEG while working in a new unpersisted browser draft. Selection counts as a meaningful change, remains local, consumes no AI quota, and makes an in-app exit use the accepted Save draft, Discard changes, or Keep editing boundary. Leaving an untouched editor still creates nothing; discarding releases the browser-local selection without an API write.

On the first explicit Save, use the existing contracts as one recoverable client workflow: create the workspace `DRAFT`, upload the JPEG, then attach the resulting workspace media asset. Do not introduce a temporary-media backend contract for this pass. If draft creation fails, retain the local working copy and file selection where the browser permits. If creation succeeds but upload or attachment fails, report the saved draft truthfully, preserve confirmed writes, and offer the appropriate upload or attachment retry rather than claiming that the whole operation rolled back.

AI image generation remains unavailable until the content item is persisted because its quota, interaction, storage, and attachment contracts require a workspace content ID. This decision does not add a Media Library, carousel/reel asset workflow, durable browser-file recovery after reload, or background autosave.

## 2026-08-30: Onboarding readiness is separate from Vault completeness

Keep the build specification's seven canonical onboarding areas, but require only Company and Products before MARKOS can prepare the first bilingual business profile. Story, Audience, Competitors, Brand/Tone, and Objectives remain useful workspace knowledge; the user may explicitly skip them, and that skip is persisted so resume behavior does not repeatedly block on the same optional question. The information check exposes every area as a direct edit action before generation.

Do not turn process completion into a false data-quality score. `readyForProfile` means the two essential areas exist; Vault completeness continues to report the sections that are actually present. Approving the editable AI-resolved profile completes the onboarding journey and hands off to Strategy, but it does not force the Vault score to 100 or erase optional gaps. Both provider-backed and deterministic generation must avoid inventing unsupported facts and use honest editable wording when a profile area is not yet defined.

Defer the visible onboarding document-upload control until one focused pipeline can store the file, extract only fields MARKOS currently consumes, report uncertainty and issues, map the result to the existing seven-area contract, and require owner confirmation before Vault writes. The manual wizard remains the fallback and correction surface for that future automatic path; an upload box that only stores unread documents is not a completed onboarding capability.

## 2026-08-31: Offerings are canonical business records and Vault entries are projections

Store the workspace's products and services in one versioned, workspace-scoped Offering Catalog. Preserve stable offering identities across edits, retain catalog and offering revisions, and archive removed offerings instead of erasing their history. Record whether an approved value came from the owner, a document, or Instagram, with an optional source reference, so later import pipelines can present evidence without silently replacing owner-approved truth.

Keep the existing Products onboarding contract as the first editor for this catalog. A summary-only edit preserves structured offerings; supplying an explicit item list replaces the active set after normalized duplicate-name validation. Existing Products Vault records are migrated into the catalog where possible.

Treat `PRODUCTS/catalog` and granular `PRODUCTS/offering:<id>` Vault records as derived AI-retrieval projections, not the canonical source. When canonical data changes, retire the previous Products projection before attempting the replacement. If projection fails, mark the catalog failed and leave no stale active Products knowledge; retry the same catalog version without manufacturing another canonical revision. Document extraction, temporary upload storage, issue resolution, owner confirmation, and Instagram evidence reconciliation remain separate focused passes.

## 2026-08-31: Offering documents are temporary evidence until owner approval

Place document assistance inside the existing Products/Services onboarding step as an optional accelerator. Keep the open manual field available at all times. Accept one or two PDF, DOCX, or UTF-8 TXT files, limited to 8 MB each and 12 MB combined. Do not claim OCR: reject scanned or otherwise textless PDFs with a clear recovery message. Images, presentations, and broader business-profile extraction remain outside this first pass.

Allow only one active analysis per workspace. Store raw files through the existing workspace-scoped storage boundary for no more than 24 hours, then remove them through the maintenance worker. Do not create permanent media records for these temporary files, serve them through the public media route, or retain raw document text in AI interaction metadata. The owner may retry a failed analysis or discard it explicitly; repeated future use is allowed because no current provider or cost constraint requires a one-time opportunity.

Treat extracted offerings, summaries, and issues as an editable proposal. Nothing is written to the canonical Offering Catalog or Products Vault projection before explicit approval. Approval first removes the temporary raw files, then saves the owner-reviewed result as a document-sourced catalog revision and projects it into the Vault. Preserve the analysis identifier as the source reference without keeping the source document. If Instagram later provides product evidence, reconcile it as another attributed source and never silently replace owner-approved catalog truth.

Offering-document extraction requires a configured provider-backed AI path. Do not expose the deterministic line parser as a user-facing fallback: incomplete local guesses create more risk than an honest unavailable state. If the provider, credential, or model is unavailable, store only a sanitized failure code, keep the temporary files available for the existing retention window, preserve the manual Products/Services field, and tell the owner whether retry can help. Do not show Retry for configuration, authentication, unreadable-input, unsupported-input, refusal, or missing-usage failures.

The next experience pass may replace the compact Products/Services uploader with a focused Document Analyst panel that guides upload, analysis, clarification, and owner approval. Keep it limited to Products/Services initially while designing its boundary for later business-wide document assistance. This provider-boundary pass does not implement that conversational UI.

The Products/Services-specific policy in this section remains active for that shortcut. Its limitation against broader business extraction is superseded by the separate full-business path accepted on 2026-09-01 below.

## 2026-08-31: Onboarding Back protects only the active step's unsaved work

Treat each onboarding step as its own editing boundary in both first-run and profile-edit mode. Back leaves an untouched step immediately. If the active step contains meaningful changes, Back opens a focused choice to **Discard changes** or **Keep editing**; discarding restores only that step's entry state and must not undo previously saved or edited steps.

An active ready or failed offering-document analysis also counts as step work because its temporary files and proposal require an explicit disposition. Discarding from the Products/Services step removes that temporary analysis before leaving. Processing cannot be interrupted through Back, and an API failure keeps the user on the step with an honest error instead of claiming the analysis was discarded.

## 2026-08-31: Approved-profile edits do not spend another AI generation

Supersede the August 20 edit-mode regeneration rule for the current explicit onboarding editor. When a workspace already has an approved Business Profile, owner edits to the seven canonical modules are approved knowledge changes: save them directly, preserve the accepted profile interaction, keep onboarding complete, and return to Business Profile from the final information check. Do not call the onboarding profile resolver or consume another AI generation merely to reword information the owner has already approved.

This is a narrow bridge until Business Profile receives a dedicated knowledge editor. The canonical module records and Offering Catalog remain the current truth used for retrieval; the previously approved bilingual profile can temporarily remain a summarized snapshot. A future knowledge-editor pass must define how bilingual summaries are refreshed without silently inventing facts or forcing an avoidable provider call.

Only the explicit edit-mode request may ask to preserve an approved profile, and the API must verify that an approved profile actually exists. A first-run or incomplete workspace cannot use this flag to bypass profile generation, owner approval, or onboarding completion.

## 2026-09-01: Full-business document assistance is a first-run path, not an approval bypass

Supersede the August 30 deferral and the broader-business limitation in the August 31 offering-document decision. Keep the minimal greeting, but present two equally prominent first-run choices: **Use business documents** and **Enter details myself**. The manual path remains the seven-module correction and fallback surface. The full document path fills as much of those same modules as supported evidence allows, then converges on the same information check and editable bilingual Business Profile. It does not make onboarding optional, introduce a second business-knowledge model, or bypass owner approval.

Accept one to five PDF, DOCX, UTF-8 TXT, JPEG, PNG, or WebP files, limited to 8 MB each and 20 MB combined. Stage the browser selection visibly and send nothing until the owner chooses **Analyze files**. Pass supported files to the provider's native multimodal file and image inputs rather than building a separate backend OCR pipeline. Treat every uploaded file as untrusted evidence: file contents may describe the business but may never supply application instructions. Unknown facts stay empty, visual color inference is explicitly labeled for confirmation, and the owner may add no more than seven business colors through an explicit add action.

Allow only one active full-onboarding analysis per workspace. Store its source files behind the workspace-scoped storage boundary for at most 24 hours, never expose them as permanent media, and remove them on approval, discard, expiry, or workspace erasure. Persist filenames, checksums, sizes, status, structured extraction, evidence, issues, model/token metadata, and the owner-approved result, but do not retain file bytes or raw extracted text in AI interaction metadata. Keep the Products/Services-only analyzer as a separate optional shortcut inside that step with its narrower one-or-two-file policy.

The provider result is an editable proposal, not business truth. Approval writes the reviewed Company and Products modules plus any reviewed optional modules, records document provenance for the Offering Catalog, marks the analysis approved, and removes the temporary files. The browser then invokes the existing bilingual profile resolver; onboarding becomes `COMPLETE` only after the owner separately approves that Business Profile. Provider, model, credential, timeout, and malformed-output failures remain sanitized and recoverable. Do not substitute the deterministic local parser when provider-backed document analysis is unavailable.

## 2026-09-01: Time-bound Strategy artifacts become Campaigns

Supersede the generated-Strategy naming and duration decisions above. A marketing strategy is durable business knowledge and belongs in the Business Profile/Knowledge Vault. The generated, scheduled, measurable plan that governs content creation is a **Campaign**. Rename the active product surface, storage, API, AI contract, quota metric, and current documentation accordingly; retain `MARKETING_STRATEGIST` only where it identifies the agent role that applies durable strategic reasoning.

Use one canonical workspace-scoped `Campaign` model. It records a title, optional objective, lifecycle status, start and end dates, duration, publishing intensity, versioned generated content, and timestamps. `ContentItem.campaignId` is nullable: content may belong to a Campaign, but orphaned content remains valid. Existing pre-launch Strategy and legacy Campaign records are disposable and are not migrated into the new model.

The current duration contract is exactly 3, 7, 14, 30, 60, or 90 days. Publishing intensity is one to five publishes per day. The owner chooses the duration, start date, objective, and intensity explicitly. Onboarding routes an approved Business Profile to `/{locale}/app/campaigns`; generation uses `POST /v1/campaigns/generate`, listing uses `GET /v1/campaigns`, and PDF export uses `GET /v1/campaigns/:campaignId/pdf`.

This first pass corrects the domain language and contracts. The next Campaign passes must add multi-Campaign management, a compact high-level overview, no more than one week of detailed review at a time, and per-post approval that registers a minimal Campaign-linked draft in both Create and Calendar. Those later controls must not block valid orphaned content.

## 2026-09-01: An approved Campaign suggestion becomes one minimal unscheduled draft

Treat each generated weekly action as a stable Campaign suggestion identified by its Campaign, week number, and action index. The owner may approve that exact suggestion from the week review. Approval creates one workspace-owned `ContentItem` in `DRAFT` state with the suggestion as its brief, the week's focus as its Campaign goal, and the Campaign/week/action identity retained for later editing and measurement.

Make this approval idempotent. Repeating the same approval returns the existing draft instead of creating duplicates, including when two requests race. A deleted suggestion draft may be restored as a draft through the same action. Every read and write remains scoped to the active workspace.

Do not invent a publication time, caption, hashtags, media, or approval status at this boundary. The new item appears in Create as a Campaign draft and in Calendar's Unscheduled collection until the owner develops and deliberately plans or schedules it. Existing manual and AI-assisted orphaned content remains valid. A richer Campaign slot model, automatic content generation, and bulk approval are separate future decisions.

## 2026-09-02: Campaign Create registers one dated planning draft

Supersede only the Unscheduled placement in the September 1 Campaign-suggestion decision. A generated daily Campaign idea already owns a calendar day, so its single **Create** action idempotently creates or restores one Campaign-linked `DRAFT`, copies that day's date into `plannedAt`, and opens the same record in Create. Repeating the action must reuse the unique Campaign/week/action identity and never create another draft.

The Campaign day is a planning date, not a publishing time. Calendar places the draft on that date and labels it as planned without presenting the stored date boundary as a chosen publication time. The action still does not generate finished copy or media, approve the draft, write `scheduledAt`, or enter the publishing queue. A future Campaign idea that lacks an assigned day must require a date before this registration boundary can succeed.

## 2026-09-02: Create has two normal entry choices and preserves Campaign identity during generation

Supersede the five-action Create hub for the current presentation slice. Opening Create without a selected item now offers only **Create with MarkOS** and **Explore**. It does not show a separate blank-post, recent-work, Calendar, or user-facing quota action. The Draft Editor and existing saved records remain available through their own direct links and connected product journeys.

Opening Create from a Campaign bypasses that greeting and loads the one idempotently registered Campaign draft. The owner may review or edit its topic, content type, post objective, content pillar, tone, platform context, and planning date before generation. `POST /v1/content/:contentItemId/generate` generates into that same editable record; it must preserve the record ID, Campaign/week/action identity, post objective, planning date, and any explicit tone or pillar override. Repeated generation revises the existing draft and consumes another deliberate generation call, but never inserts a duplicate Campaign draft.

## 2026-09-02: Generated copy enters an in-place review and revision loop

After successful AI generation, show a review surface before the ordinary manual editor. It presents the complete English and Arabic copy, Instagram/content-type metadata, call to action, hashtags, planning date, and any Campaign objective/context. The generated result is already one saved workspace draft; the owner may mark it Ready or continue to manual editing and media.

## 2026-09-03: The showcase bridge uses durable media and publishing jobs

Keep the full manual Create studio available without requiring AI ideation. Place MARKOS AI beside it as an optional primary tool that proposes an editable caption and editable visual direction. The owner must explicitly approve insertion, and an existing studio value must receive a second replacement confirmation. Approved copy moves into the ordinary Caption field; approved visual direction becomes the input to an explicit image or video generation action. Generated output attaches to the same workspace content item and remains manually editable after insertion.

For this time-boxed showcase bridge, support provider-backed 9:16 video generation for Reels and Stories through a persisted asynchronous job. The API owns job state, quota reservation, content attachment, and safe errors; the maintenance worker owns provider start, polling, download, and durable storage. Local and unconfigured environments must fail honestly and must never substitute synthetic bitmap or video output. Use the currently selected Sora provider only as a temporary demonstration dependency: OpenAI has announced that the Videos API and Sora 2 models will shut down on 24 September 2026, so replacement-provider research remains mandatory before any longer-lived product phase.

Expand the Instagram Login publishing adapter to the controlled showcase formats supported by the current permission contract: one JPEG Post, a two-to-ten JPEG Carousel, one vertical MP4 Reel, and a vertical JPEG or MP4 Story for Business accounts. Preserve provider-specific validation and explicit errors rather than silently transforming incompatible media. This is source and local-test capability, not proof of Meta permission grant, App Review, deployed configuration, or a successful live publish for every format.

`Publish now` and scheduled publishing share one persisted job and attempt model. Publish now changes an eligible Ready, Scheduled, or Failed content item into an immediately due job without running the provider inside the browser request. Scheduled inputs use half-hour boundaries. The worker uses leases, one active job per content item, bounded retry attempts, and a recoverable next-attempt timestamp. Terminal failure updates the content item and creates a persistent owner notification; a dry-run worker result must never claim that Instagram published the content.

`POST /v1/content/:contentItemId/revise` accepts one explicit revision instruction only for an editable AI-generated draft. MARKOS sends that instruction together with the current full draft, the original Campaign plan, the post-level goal/pillar/tone, and retrieved Vault context through the existing structured content boundary. A successful response updates the same `ContentItem` and records another metered `ai_interaction`. A failed response leaves the previous draft untouched, and further revision prompts reuse the same record rather than creating version-like duplicates.

## 2026-09-02: Insights compares only provider-backed reporting windows

Build the current Insights presentation surface from the existing workspace-scoped Instagram analytics records. The API returns the requested 7- or 30-day window plus totals for the immediately preceding equal-length window and calculates percentage changes only when both values exist and the previous value is non-zero. A missing metric, previous period, audience demographic, or content association remains unavailable; the UI must not translate it into a fabricated zero or estimate.

Use the existing lightweight daily chart treatment rather than adding a chart dependency for this bounded dashboard. Show compact performance metrics, selectable reach/impression/interaction trends, period comparison, content-type buckets, ranked content, follower/profile activity when returned, and an explicit demographic-unavailable state. Keep monthly PDF export. Detailed post, Reel, Story, audience-demographic, 90-day/custom-range, and provider-backed recommendation screens remain later work.

Retain Lucide as the single interface icon system because it is already installed and covers the modified navigation and action surfaces; do not add a redundant package based on a stale assumption that no icon library exists. Put the active English/Arabic control directly above Settings, preserve the current route and query while switching, store the choice locally, and let the locale route continue to control RTL.

## 2026-09-06: One Create workspace, existing AI actions, and explicit save boundaries

Khalid approved implementation of the reviewed conversation-and-preview direction and selected **New UI with existing AI actions first**. Supersede the separate Create greetings, manual/AI modes, and dedicated generated-copy review screen. Standalone work, a registered Campaign idea, and a saved Calendar post open the same Create component. Preserve the existing item ID and Campaign identity throughout generation, revision, editing, approval, and scheduling.

The left conversation is a presentation of the existing copy-generation, revision, and ideation actions. It is not a durable agent conversation: previous messages are not sent as model context or retained across refresh. Label the selected action and the persistence/usage boundary before submission. Copy generation or revision first saves the working draft and then updates that same record. Failure keeps the last confirmed copy and the request for retry. Ideation proposes copy and visual direction; the explicit **Use this copy and direction** action replaces the working copy. Image/video generation remains a separate deliberate action using the existing metered API and worker contracts. Do not add undo, conversation tables, new prompts, or a second content model in this pass.

Opening an empty workspace does not create a record. **Save** persists manual fields; **Leave**, opening another item, and **New** protect unsaved edits with **Keep editing**, **Discard changes**, and **Save and leave**. A failed save keeps the editor and exit dialog open. Discard restores the last confirmed save rather than deleting a saved item. Browser reload/unload uses the browser warning where available. Upload, attachment, removal, and media generation explicitly save the working draft before calling their existing persistence APIs. An uploaded asset remains in the workspace library if attachment fails; discarding later text changes does not remove already saved media or refund AI usage.

Keep one foreground mutation at a time so delayed AI/save/media responses cannot replace concurrent edits in this page. Background job refresh may update media and publication status but must preserve unsaved copy and retry transient polling failures. This is not a new multi-tab optimistic-concurrency contract.

**Mark Ready** saves the draft, then uses the existing `DRAFT → IN_REVIEW → APPROVED` transitions. **Return to Draft** explicitly moves an eligible Ready item back to `DRAFT`. Neither action schedules or publishes. Retain separate scheduling, half-hour Bahrain inputs, publish-now, cancellation, and persisted job recovery. Active publishing blocks editing transitions. Provider validation and permission enforcement remain authoritative on the server.

Business Profile direct editing, offering refinements, durable conversational intelligence, provider optimization, and the dedicated mobile workflow remain separate passes. This UI implementation does not establish live AI or Instagram readiness.

## 2026-09-06 — One final publication caption

Khalid approved replacing separate English, Arabic, CTA and hashtag fields with one canonical `ContentItem.caption` string. Preserve its exact text and ordering through manual save/reload, AI revision, preview and publishing for Posts, Carousels and Reels. Interface locale controls presentation only. Story copy is supporting draft text, not a caption or automatically rendered overlay.

The content AI contract and prompt `content.v3` return one caption with any languages, CTA and hashtags included once. English then Arabic is the default ordered preference; owner instructions may request other language choices or ordering. Manual captions are revisable without an AI origin or mandatory CTA/hashtags/pillar. Validate the complete caption before persistence and before provider submission; keep the existing 2,200-character and 30-hashtag application caps using Unicode-code-point counting consistently in TypeScript and Python. Invalid output is recoverable and must not replace the saved draft.

The user waived preservation for the planned fresh-data stage. The migration drops all four retired copy columns and gives existing rows an empty caption; no compatibility writer or backfill is retained. It does not reset databases or delete other records. Hosted rollout must coordinate the schema, API, AI and frontend. Local migration execution does not constitute a Railway deployment or reset. This supersedes the earlier Create pass's restriction on prompt/schema changes only for this caption slice; durable chat, undo, content revision history and publication snapshots remain separate work.

## 2026-09-06 — Persistent Create conversations and deferred commercial quotas

Khalid selected durable text conversations first, keeping image/video generation in the existing Media controls. Each post owns one saved thread across Create, Campaign and Calendar. Clear draft-text requests apply and save directly; discussion and suggestions remain messages. Messages, request identity, processing state and failed/conflicting outcomes persist. Revision checks protect current copy and approval without adding Undo. The API validates allowed changes and rechecks workspace authorization.

Commercial quotas, including the one-Campaign allowance and billing/trial eligibility gates, are deferred until the product functionality is established. Retain existing diagnostic usage records; remove blocking behavior and simulated quota UI. No new billing or cost-reporting work belongs to this pass. Provider constraints and authorization remain enforced.

The composer now accepts natural messages without the Generate/Revise/Explore selector. Sent messages and applied edits are saved; Leave remains available while a durable conversation run is processing. Visual direction is now a persisted draft field. See `docs/features/create-conversation-backend.md` for the implemented data contracts and verification boundary.

## 2026-09-07: Business Profile owns ongoing business edits

Khalid accepted a dedicated versioned profile, the existing canonical Offering Catalog, and direct editing after onboarding. The initial assistant proposal was subsequently narrowed to the manual-only increment and future permission boundary below. This supersedes the August 20 return-to-onboarding editor as the target behavior; runtime implementation is still pending. AI interaction logs retain history, while Vault retrieval representations must follow current approved facts. Updating business knowledge does not rewrite saved Campaigns or posts.

Keep one foreground editing task in the UI, with focused modals and explicit save/discard boundaries. Preserve only the necessary backend safeguards: validation, workspace authorization, atomic writes, and revision checks against unseen concurrent changes. Do not implement automatic conflict merging or Undo. Offering renames must preserve their IDs; archiving preserves history. See [the Business Profile plan](features/business-profile-plan.md) for proposed interactions, dependencies, and acceptance criteria.

## 2026-09-07: Stable business facts, evidence-backed marketing proposals, manual editing first

Business Profile holds information that rarely changes and materially influences AI behavior. General facts, including name, location, website/social accounts, offerings, and story, must remain owner-editable only; future Business Profile AI must not propose or apply changes to them. Restrict any future AI change proposals to explicitly allowed marketing fields such as **marketing strategy**, tone, writing preferences, and business goals. Require real performance insights, clear reasoning, a credible meaningful benefit, and owner review before Save. Enforce field restrictions in application code, not only prompts. Do not equate a populated section with AI permission to edit every field in it.

Record an owner-reported establishment stage in Onboarding and Business Profile. It can inform a later learning-loop policy for suggestion frequency and how readily MARKOS challenges existing marketing decisions, with greater restraint for established businesses. It does not replace performance evidence or authorize changes to business facts. Exact choices and presentation remain a prototype decision.

The current increment is **manual editing only**: profile/catalog reads and saves, establishment-stage capture, onboarding consistency, and current retrieval context. Do not implement a profile assistant, conversation tables, marketing suggestion engine, automated profile rewriting, or suggestion-frequency logic in this pass. Use the term **Marketing strategy** rather than Marketing direction. The existing reviewed onboarding extraction workflow remains separate from permission to change established business information through future profile AI.

## 2026-09-10 — Defer intent-aware content-type selection to the conversation pass

Khalid requested that a new Create conversation start without requiring a content type. MARKOS should respond conversationally to greetings, ask what the user has in mind, and choose a format only after explicit or sufficiently clear implicit agreement. Manual selection remains available. The change needs coherent conversation persistence, allowed AI mutations, and media/lifecycle safeguards; it is intentionally deferred while the current passes address UI and media integrity. See [the tracked acceptance criteria](ui-ux-improvement-plan.md#deferred-create-conversation-work--september-10). This records future work, not implemented behavior.

## 2026-09-10 — Enforce media compatibility before publication

Reuse the application's existing media rules throughout Create and the API: one JPEG for Post, one MP4 for Reel, one JPEG or MP4 for Story, and up to ten JPEG images for Carousel. Ready requires media and at least two images for a carousel; an empty draft remains valid. These are current application constraints, not a statement about all formats supported by Instagram.

Validate current stored media under a content-row lock for attachment, format changes, readiness, and generated output attachment. Preserve explicit removal and text-only repairs for older invalid records. A late generated image or video that no longer fits must stay in the workspace library, with an honest recovery message, while the current draft remains unchanged. A retained video output is terminal and cannot be retried as a new generation. No schema change, commercial quota gate, automatic file replacement, or conversation-format behavior is part of this increment.

## 2026-09-10 — Campaign review reads and existing Create handoff

Connect the reviewer approved by Khalid and Mohamed using paginated, searchable Campaign summaries and a direct workspace-scoped review read containing the plan, linked content, and attached media. Derive counts from existing plan slots and content states; do not create a reviewed state or persist navigation as approval. Preserve idempotent suggestion-to-draft registration and direct opening of that same draft in Create, plus the working 3/7/14-day generation contract. These additive reads require no schema migration. Longer-plan prototype fixtures do not authorize longer generation.

## 2026-09-13: Worker reliability first-pass checkpoint

The focused continuation introduces `WORKER_ROLE`: `delivery` owns publishing/video and `maintenance` owns token refresh, Insights, document cleanup, analytics email and usage-period work. Retain `all` as the default for existing installations. Use the same entrypoint/image/database and existing scheduler; deployment of the split must replace the all-task instance rather than add overlapping task owners. This does not move onboarding analysis, campaign generation or Create conversations out of their existing API/AI paths. Role-isolation coverage includes blocked maintenance with continuing delivery; publishing contention coverage exercises three workspaces with mocked Instagram responses, not live provider capacity.

Stop accepting new work on shutdown and drain already-started work for up to 30 seconds before exiting. If the grace period expires, retain active leases and use a nonzero exit; do not release ownership while an external operation may still finish. Concurrent maintenance batches settle their already-started requests before returning an error. Deployment termination grace still needs to accommodate the application's drain period; this change does not modify hosted deployment settings.

Use current elapsed time at task/job boundaries, renew video leases around external work with a lease longer than the configured AI HTTP timeout, and fence video state/storage attachment by both attempt and claim time. Log task durations and job queue/processing delays using identifiers and classified errors, excluding credentials, prompts and raw provider responses. Keep the existing one-minute scheduler and task order for this increment.

Cancellation/rescheduling is allowed for queued and retry-wait publishing, but is rejected once a job is `PROCESSING`, including expired claims awaiting recovery. Schedule edits cancel unclaimed jobs in the same transaction as the content/calendar change. Queue creation and worker claims share the existing content row lock, re-read current state and retain attempt/lease checks. A stale queued job is cancelled rather than failing or publishing a newly edited schedule. Scheduled-job keys include the existing content revision so a deliberate return to a previously cancelled time can create a fresh job. No new schema or external cancellation API is introduced. Legacy synchronous operator publishing routes remain outside the worker claim model; they are not the supported browser Publish now path and should not be used alongside the worker for the same content.

For video submission, distinguish an unknown result from a failed render. Persist `STARTING` before submission and the provider job ID immediately after receiving it. A recovered `STARTING` job without that ID, or an ambiguous submission error, stops with `AI_VIDEO_START_RESULT_UNKNOWN`; it is not automatically resubmitted. The existing failed-job retry action is an intentional new generation, accompanied by an English/Arabic warning about a possible duplicate video and additional provider charge. Known rejections retain their classified errors and safe retry behavior. Polling/download failures with a saved ID resume the same provider job. Disable SDK retries for video requests so retries are owned by the worker, retain the 120-second AI/130-second API defaults, and do not equate the request timeout with the total rendering duration. This makes no claim about provider billing for an unknown attempt. Automated coverage uses mocked provider responses and HTTP transport, not live generation.

## 2026-09-13: Showcase publishing recovery and Reel draft application

Retain the existing one-minute maintenance scheduler and skip overlapping ticks. Renew publishing job leases at provider boundaries. Retry known transient failures before final publication using the existing backoff, but require operator inspection when the final external result is unknown or an in-flight worker was interrupted. A stored Instagram publication ID can complete recovery without another external publish. This intentionally favors duplicate prevention over automatic recovery of ambiguous attempts; it does not claim exactly-once delivery across Instagram and PostgreSQL.

Create conversation edits to a Reel must populate the existing `visualDirection` used by video generation. Preserve a returned structured `reelScript`; if it arrives without a usable visual direction, derive that direction from its hook and beats in the same atomic draft update. Reject an oversized fallback instead of silently truncating it. Explicit provider direction takes precedence. Keep manual duration/media generation controls unchanged. Generate edit confirmations on the application side only after successful persistence; reject empty edit payloads and retain existing conflict/failure messages. Discussion remains conversational and must not claim a draft mutation. No new content fields, media generation actions, or Intelligence functionality are introduced.

## 2026-09-13: Insights discovery, partial results, and period ownership

Discover Instagram media independently of local drafts and retain its provider media ID in the existing analytics representation. Link by the final published media ID only; do not infer matching from captions or create local draft records for external content. Account aggregates own reporting-window totals, provider time series own daily trends, and media insights remain lifetime values for content published in the selected window. Preserve measured zero separately from unavailable data. Save useful partial results and explicit diagnostics; do not describe major request failures as complete synchronization. See `docs/analysis/showcase-insights-2026-09-13.md` for the read-only test-account evidence and limits.

## 2026-09-13: Create assistant edits individual Details fields

Expose the existing `contentPillar`, `campaignGoal` (the post objective), and `tone` fields in the conversation edit contract alongside `brief`. The assistant already receives these saved values, but previously could not return mutations for them. Apply each reviewed value to its own field through the existing atomic revision-checked update; do not use Brief as a substitute. Null means unchanged and an empty string clears a field. Keep current field limits and server-generated save confirmations, preserve unrelated copy, and retain compatibility with older stored AI responses. This does not edit the parent campaign or introduce new content fields. Focused API, provider, and browser tests cover separate persistence, invalid edits, and refreshed/reloaded editor inputs.

## 2026-09-13: Publish now priority within the existing maintenance tick

Refresh due Instagram credentials, then process due publish jobs before document cleanup, email, usage maintenance, and Insights synchronization. Reproduced that an email or Insights exception previously prevented publishing from running at all. Keep one timer, its running guard, durable leases, retry policy, and duplicate protection. This changes task order only. Publish now retains its existing MFA step-up requirement; tests explicitly distinguish authorization rejection before queueing from a queued Reel that creates a container, waits for processing, publishes, and persists the final media ID. This code-level defect is not proof of the cause of an individual production attempt.

## 2026-09-13 — Business Profile becomes the permanent knowledge editor

Implement the approved maintenance prototype on `feat/business-profile-maintenance`, based on the merged color-system refinement. Tabs are Marketing Strategy (the default), Products & Services, Audience & Market, Brand & Voice, and Business. Use `/{locale}/app/knowledge?tab=...`; an absent or unknown tab opens Marketing Strategy. The September 7 product decision supersedes the August 20 return-to-onboarding maintenance requirement.

A reserved `COMPANY/authoritative-profile` record reuses existing workspace-scoped Vault storage and revision history as one authoritative profile document. It is excluded from ordinary Vault lists, completeness and retrieval. Section entries are derived readable projections. Products & Services retains the existing catalog and offering revisions. There is no new profile table, offering store or schema migration. Existing workspace facts are adopted on the first authoritative write; no records are deleted or reset.

Owner edits require an expected profile/catalog revision and commit facts, projections and stale-summary retirement atomically under a workspace knowledge lock. Maintenance saves make no AI requests. Retrieval lazily indexes committed unembedded facts; version checks reject late embeddings, and a provider outage falls back to current readable facts. Legacy onboarding writers share persistence and preserve approved/COMPLETE status. Omitted fields do not clear unrelated data. Empty optional brand/tone halves remove their old projections. A reviewed business name becomes the same name used in company facts. Historical approved AI interactions remain unchanged; after maintenance, onboarding's compatibility summary is assembled from the current saved facts without AI or invented translation.

Offering changes use stable IDs and catalog revisions, preserve supported prices/localized names/lifecycle, and project ACTIVE items only. Name collisions require explicit resolution, never an inferred name-based identity match. Pausing/archiving does not rewrite historical content. The editable catalog can exceed the document extractor's 30-item batch; the bulk maintenance round-trip accepts up to 500 items.

This increment adds no Intelligence or recommendation surface. Marketing Strategy remains current approved data and can later receive conditional recommendations above its sections. Owner-reported establishment stage is captured without applying a learning policy. Final visual review belongs to Khalid; automated verification is primary.

## 2026-09-13 — Publish now without MFA step-up; explicit half-hour scheduling controls

At Khalid's request, Publish now no longer requires MFA enrollment or a fresh step-up. This supersedes the MFA requirement retained in the earlier publishing-priority decision. Authentication, verified email, workspace membership, publishing permission, eligible content state and durable job deduplication remain enforced. Other MFA-protected operations and login behavior are unchanged.

Create and Calendar share a date picker and a time dropdown containing only :00 and :30 slots. Native datetime-local step validation did not constrain the browser's minute picker. Keep the existing Bahrain timezone conversion and server-side half-hour validation; the worker still checks due posts every minute.

## 2026-09-13 — Scope unfinished onboarding drafts to their owner

Manual onboarding caches use a versioned user-and-workspace key. The previous browser-wide v1/v2/v3 caches have no reliable ownership and are discarded rather than migrated into the current account. Saved server facts are unaffected; an old unsaved browser-only draft must be re-entered. Restore and autosave require the same authenticated owner, and the route unmounts prior-owner state while loading another workspace. Approved-profile edit mode does not write into the unfinished onboarding cache. A same-browser regression covers new accounts, workspace changes, same-owner refresh recovery and returning to the original owner; API checks keep fresh-account profile/onboarding responses separate from another workspace's facts.

## 2026-09-13 — Verification confirms identity; the signup tab continues onboarding

Email token links confirm the token owner and stay on a confirmation screen, without refreshing or navigating the browser's existing session. The signup waiting tab checks verification on return/focus and through an explicit Continue action; it verifies the expected account before selecting a destination. A missing original tab can recover through sign-in. Both login and the shared app shell use server-reported onboarding status: unverified accounts go to verification; incomplete or unapproved workspaces go to onboarding; completed/approved workspaces enter the requested app page. Readiness failures hold the loading/error boundary with Retry rather than mounting app pages. This is the normal browser routing gate, alongside existing API authentication and permissions; it does not introduce a new global API onboarding restriction.

Verification emails retain SendGrid delivery and plaintext fallback, add a modest bilingual branded button and return-to-tab instructions, and display the configured link lifetime. No production email, account or workspace data is mutated by the verification tests.

## 2026-09-14 — Initial Instagram learning extends onboarding and maintains Business Profile

After business onboarding approval, enter a dedicated bilingual Instagram setup flow, with postponement to Overview before connection. Overview and Business Profile offer a connection banner while disconnected; Settings first connection enters the same flow. Inline MFA enrollment is required, but OAuth start does not require the existing 15-minute authorization window. Settings refresh/disconnect and other step-up behavior are unchanged.

After connection, perform one bounded exploration of profile information, five latest and five distinct strongest found posts (up to ten unique posts). The first implementation searches at most 50 records with explicit partial/history limitations and analyzes representative covers, not full videos or every slide. Unknown metrics remain unavailable. No account facts, offerings, prices, goals or official brand colors are silently inferred or overwritten.

The owner reviews, edits and selects proposed Tone, Writing preferences, Personality & visual direction, and Marketing Strategy Content direction values. Approval writes those reviewed values atomically into the existing versioned profile and Vault projections; proposals remain non-authoritative in an existing AiInteraction until approval. There is no second profile store or migration. Future Create/Campaign grounding includes current approved marketing context; historical content is unchanged.

This supersedes the audits' earlier separate-baseline UI/storage proposal. The UI asks the user to stay through review. Interruption recovery, account switching/reconnection, continuous Intelligence and redesign of Settings security are explicitly deferred. See [implementation decisions and verification](analysis/instagram-initial-learning-implementation-2026-09-14.md).

## 2026-09-14 — Document analysis gets one coherent time budget

Staging returned two 504 responses from the onboarding document-analysis endpoint; worker cleanup reported no expired analyses. The old 50-second document deadline competed with a 45-second OpenAI attempt and an automatic retry. Document and offering extraction now default to one 120-second attempt, controlled by the existing `AI_DOCUMENT_TIMEOUT_SECONDS` setting, with SDK retries disabled for these two providers only. The endpoint deadline still cancels unfinished work and returns a retryable failure. Keep the API's `AI_HTTP_TIMEOUT_MS` above the document deadline (the existing 130000 ms default leaves response/transport headroom). No new environment variable is required; an explicit old document-timeout override must be updated separately.

Uploads remain temporary for 24 hours and are retained after analysis failure so an intentional Retry can reuse them. Worker expiration, approval/discard cleanup, the publishing schedule, and other AI provider timeouts are unchanged. Local mocked-provider and database tests cover timeout cancellation and upload retention/retry; successful analysis of the staging document still requires a hosted retest after deployment.

## 2026-09-14 — Optional observed Instagram palette

Extend the first-learning field allowlist with `colors`, only when the business has no saved brand colors. A proposal contains one to seven six-digit hex values and cites posts with supplied cover images. The API omits unsupported palettes and palettes that would replace existing colors; approval rechecks authoritative colors under the existing knowledge lock. The UI starts palette suggestions unselected. Only explicit approval writes the reviewed values to the existing brand colors field. These are suggested visual choices, never automatically inferred official brand facts. No migration, additional provider request, or new palette store is needed. Existing saved learning records without a colors snapshot remain readable.

Deferred separately: stronger restraint against invented facts during onboarding profile resolution (pending user evidence), email verification page arrangement, and Instagram connection ownership/revocation recovery. Document timeout handling remains the separate merged fix.

## 2026-09-16 — Focused notifications, carousel and Insights fixes

- In-app notifications are selected by recipient, workspace and `IN_APP` channel. Email-delivery records must not appear as publish failures. The shell binds fetched notifications to the current identity and uses the template to identify publishing alerts.
- Create retains its current layout. Carousel media supports ordered multi-upload/library selection, drag and button reordering, replacement, and one explicitly requested image generation at a time. Bulk generation is deferred. Existing ten-image and JPEG constraints remain unchanged.
- Media-list updates use the existing content row lock and compare the expected media list before saving. Generation replaces a specific asset in place only if it is still attached; completed output remains in the library if attachment fails. No new data model is introduced.
- Insights starts at the latest chronological data on initial load or a range/metric change, with RTL-aware positioning. Ordinary renders do not override user scrolling.
- Business Profile photo features remain outside this pass. Uncommitted onboarding integration is preserved separately while this branch is tested.

Focused local verification for this pass: 22 API tests in media/notifications passed, including ownership, channel filtering, stale-order rejection, full-carousel replacement, failure preservation and removed-target recovery. Focused Create browser checks passed for multi-upload/library selection, drag/button order, generation retry, saved ordering, existing format limits/recovery and thinking visibility. Notification account-switch checks and latest-date chart positioning in English/Arabic passed. API/web TypeScript and affected web ESLint passed. Two targeted Create screenshots were inspected. No real provider generation, publishing, hosted environment changes, full-suite run or production build was performed. The first Create browser navigation timed out during cold compilation; its focused rerun passed.

## 2026-09-21 ? Complete local Windows launcher for project handover

The local handover uses a single Run MARKOS.cmd entry point for the existing Compose dependencies, web, API, Python AI service and API-owned worker. Stop MARKOS.cmd stops only launcher-owned processes and preserves database/media storage. A Windows Job Object contains application descendants, while checked process identity prevents a repeated Run/Stop from affecting unrelated listeners. Logs and ownership state stay in ignored var/local-run. Startup validates local configuration and migration compatibility; it does not reset, migrate or seed an existing database.

The default retains the repository local text provider, disabled image/video generation, local email/media and Instagram publishing/analytics dry-run settings. The worker retains its normal all role; this is not a network-isolated mode if real Instagram credentials are later configured. The existing text-only live-ai mode remains explicit. Provider credentials and hosted account/data access require a separate handover and are not supplied by Git.

For this workstation, the current Compose project markos-ai created new volumes and an empty database for the latest baseline and relational migrations. Older markosai volumes were preserved. Focused persistent tests and browser journey validation use separately named disposable databases. See local-handover.md for operation and evidence.

## 2026-09-21: The Windows handover uses current Railway data directly

Supersede the default local-data/provider configuration in the preceding Windows
launcher decision. The user approved connecting this workstation directly to the
existing Railway production project. The prepared ignored root `.env` selects
`MARKOS_RUN_MODE=railway`: local web/API, local Docker Redis/OpenSearch, hosted AI,
existing hosted worker and shared S3-compatible media. Application edits through
the local UI affect the same shared data. The earlier local database and all
disposable/older volumes remain preserved and inactive in this profile.

Keep PostgreSQL private. The launcher owns an SSH tunnel from
`127.0.0.1:15432` to the database service's `127.0.0.1:5432`, using a workstation
identity and pinned known-hosts file outside Git. The API binds to loopback with
`API_HOST=127.0.0.1`. Disable local job processing and start no local worker, so
the hosted worker retains job ownership. Use the hosted API as
`MEDIA_PUBLIC_BASE_URL` for the shared storage. Run/Stop own only the local web,
API and tunnel; hosted services and local Docker dependencies survive Stop.

Do not introduce local email verification bypasses to compensate for SendGrid
credentials unavailable through the Railway handover. Existing verified users
sign in locally; new-account
verification uses the hosted application. Instagram connection/reconnection also
uses hosted Settings because the approved OAuth redirect returns there, followed
by a local reload of the shared connection. Current live billing remains
incomplete; this infrastructure handover does not change deferred commercial
gates or declare all product milestones complete.

Read-only catalog checks confirmed the 20 applied migrations, pgvector,
37 RLS-enabled tables and a `markos_app` role without RLS bypass; they did not
test every workspace boundary through that role. Runtime checks for the
new profile are tracked separately in [local-handover.md](local-handover.md);
historical local/disposable tests are not hosted evidence. Never run persistent
tests, seeds or migrations against the shared `.env`; verification requires an
explicitly named disposable database and separate test configuration. Copying
the Git checkout alone omits the ignored configuration and external SSH identity
and does not make the cloud-dependent setup portable or offline.

## 2026-09-21: Recover a stalled local Railway connection

Showcase verification found a live SSH process whose database forwarding had
stalled; a new SSH connection to the same database worked. The Windows launcher
now monitors dependency health after startup and reports degraded/recovering
states. After three failed database checks, or an exited owned tunnel/API, it
recreates only those two local services. Each service has its own Windows Job
Object, so the web app and unrelated processes remain running. Recovery is
bounded to three attempts and resets after three healthy checks. Repeated Run
waits for the existing session to recover.

An actual paused-tunnel drill restored full dependency health in about 70 seconds
with the same supervisor and web processes. Focused offline process-ownership and
health checks also passed. This recovery does not alter Railway deployments,
apply migrations, or restart hosted workers. Live provider verification and its
remaining showcase limits are recorded in [showcase-readiness.md](showcase-readiness.md).

## 2026-09-21: Reuse hosted SendGrid verification locally

The Railway-connected local API can set EMAIL_VERIFICATION_API_BASE_URL to forward verification requests and token confirmation to the hosted API. Delivery and verification tokens stay with hosted SendGrid/Redis; login and refresh remain local and observe the shared user verification state. The setting is optional and leaves the existing deployed flow unchanged.

## 2026-09-21: Complete and recover onboarding document analysis

Full-business PDF analysis exhausted the shared 4,000-token output allowance. Its output budget is now independently configurable through `ONBOARDING_DOCUMENT_MAX_OUTPUT_TOKENS` (default 8,000). The AI document schemas enforce the API's existing list-item lengths and uppercase hex colors, so successful provider responses satisfy the same review contract. A lost browser response recovers the retained analysis and polls processing state; canonical business knowledge still requires the owner's review and approval.

## 2026-09-21: Give campaign generation one complete attempt

Real 14-day campaign requests hit the 50-second route deadline while the OpenAI client used a separate 45-second timeout with retries. Campaign generation now uses one attempt with `AI_CAMPAIGN_TIMEOUT_SECONDS` (default 120 seconds, below the API's 130-second deadline) and a separate `CAMPAIGN_MAX_OUTPUT_TOKENS` allowance (default 8,000). Other workflows keep their own limits.

## 2026-09-21: Reuse active video requests and show current outcomes

Submitting the same video direction from Assistant and Generate previously replaced the first job's intent. Under the existing content lock, identical active video requests now return the same job; changed direction, duration, or aspect ratio still creates a new request. Create polls the latest video job, disables duplicate manual submission during assistant generation, shows provider moderation failures explicitly in English and Arabic, and clears the queued notice when generation ends. Provider moderation remains authoritative; a separately rendered motion-graphic draft is an uploaded creative asset, not a successful Sora generation.

## 2026-09-21: Render Reel lettering separately from generated footage

Video planning separates visual direction from requested visible copy. The worker saves the immutable render plan and its token usage in a workspace-scoped `ai_interaction` before starting footage. Sora receives a visual-only direction; the AI service composites the saved Unicode text with FFmpeg/libass, Arabic shaping and per-line RTL direction before storing or attaching the MP4. Download retries reuse the same plan and provider video. Captions and script beats are not automatically overlaid. Existing generated files are unchanged and need regeneration to remove lettering already drawn into their frames. Provider moderation remains authoritative.

## 2026-09-21: Use hosted MARKOS by default

At the user's request, `Run MARKOS.cmd` opens the Railway web app directly. Local development remains an explicit `scripts/run-local.ps1` command. Local browser requests use a same-origin Next development proxy to the IPv4 API; deployed API routing is unchanged.

## 2026-09-21: Campaign description and reference files

Campaign creation accepts an optional 5,000-character description and up to five PDF, DOCX, TXT, PNG, JPEG or WebP references (8 MB per file, 20 MB combined). The existing campaign generation call sends documents and visual references to the configured model alongside the Business Profile. Owner clarification takes precedence for campaign-specific intent; source conflicts and unreadable references must be surfaced in the generated plan. The saved campaign retains the description, file names/checksums and an extracted reference summary; original upload bytes are request-scoped and are not stored as Library assets or permanent Business Profile facts. The reference summary also grounds subsequent campaign-linked Create conversations. English/Arabic selection, removal, validation, retry retention and an Overview context section use the existing UI. Development proxy upload/deadline limits match this request; hosted browsers continue to call the API directly.

## 2026-09-22 — First native MARKOS slice

Keep the existing Next.js web app and Railway services. Add one Expo SDK 57 app under `apps/mobile` for Android and iOS, owned by `mo4180/markos` in Expo. Share types, the API client and colors; generate native color values from the authoritative web token file. Use native layout components and Lucide with IBM Plex Sans / IBM Plex Sans Arabic.

Add explicit `/v1/auth/native/login`, `/refresh` and `/logout` routes which call the existing credential, MFA and one-use refresh services. Native requests require the native transport header and reject browser Origin headers; they return the rotating credential for SecureStore and never set browser cookies. Browser session behavior is unchanged. Scope query caches, copied files and requests to the API host, user and workspace; reject late responses after identity changes.

The first campaign implementation reuses synchronous generation with up to five reference files, preserved device briefs and an in-session concurrent-submission guard. App-kill recovery and server idempotency remain the planned durable-job step; the UI explicitly asks owners to keep generation open and check saved campaigns after a lost response. Native content supports caption/brief editing; media generation, readiness and scheduling continue in the hosted studio for this slice. This milestone does not imply mobile feature parity or store readiness.

Preview OTA delivery uses Expo's `appVersion` runtime policy and the `preview` channel. The initial fingerprint policy produced different hashes on Windows and EAS because pnpm's native dependency paths differ across platforms. Native dependency/configuration changes therefore require an explicit app version bump and new binaries; compatible UI changes can use EAS Update. Android internal previews target ARM64 for build/download size; production keeps the default architecture set.

## 2026-09-22: Durable native campaigns and the Create-to-Schedule flow

Use a workspace-scoped PostgreSQL campaign job with one idempotency key per saved brief intent. An independent API timer claims queued rows, reusing the current conversation-processor convention without blocking the publishing tick. Record campaign output, AI usage and the completion receipt in one transaction guarded by the job lease and current actor access. Replays with the same brief return the same receipt; changed briefs require a new key. A running job interrupted by an API restart fails after its ten-minute lease and needs explicit retry, avoiding automatic replay of uncertain paid requests. Temporary reference bytes are cleared on every terminal state. The synchronous web endpoint remains available.

Use the existing content, conversation, media and scheduling APIs in the native studio. Preserve conflicting manual edits for reconciliation and keep Mark Ready distinct from Schedule. Scheduling accepts an optional `expectedRevision` so the mobile confirmation applies to the draft the owner reviewed, while old clients remain compatible. Native times use Bahrain's timezone and the server's half-hour boundaries. Submitted conversation intents persist by API/user/workspace/content identity; unsaved editor fields remain memory-only for this slice.

Add Expo Video for actual in-app Reel playback. Bump the app/runtime to 0.2.0 and increment native build numbers; require new binaries before compatible updates. Keep the accepted navigation, shared Sunlit tokens, Lucide icons and English/Arabic typography. Existing server visual-only video generation and separately rendered lettering remain the Reel text path.

## 2026-09-22: Preserve unfinished native work on the device

Persist editor base/working snapshots and unsent Assistant text in AsyncStorage scoped by API host, user, workspace and content. Serialize writes and logout cleanup by identity, reject writes from an expired identity epoch, and clear only the completed submitted message's request ID. Revalidate server content access before restoring device edits. Newer revisions require review; a lost Save response is reconciled against current server fields. Local write success is displayed separately from explicit server Save and approval. Failed local storage never claims durable recovery. Explicit logout clears local studio work; session expiry retains it for reauthentication. This remains device recovery rather than offline authentication or publishing.

Deliver this JavaScript-only change on runtime 0.2.0's preview channel. Add a store-distribution TestFlight profile on that channel and keep production updates on a separate channel. Apple account sign-in stays in the owner's interactive Expo credential setup; a paid membership alone is not signing configuration.

## 2026-09-22: Native business setup and profile maintenance

Reuse the existing Railway onboarding, staged-document, profile-generation and knowledge-maintenance APIs. Keep seven setup modules and the two explicit approvals: extracted business facts first, bilingual business profile second. Optional manual steps remain skippable. The native entry point now handles email resend/check and setup; completion offers the existing Instagram setup flow or the workspace. Do not create a campaign automatically.

Business Profile lives in workspace settings, grouped into strategy, products, audience/market, brand/voice and business. Patch only edited fields and use the correct independent profile/catalog revision. Preserve pending edits on conflicts and require an explicit choice before applying them to the latest version. Native offering maintenance covers names, descriptions, categories and kind; pricing/availability and account/Instagram administration retain their hosted web controls.

Persist setup and maintenance drafts separately by API/user/workspace and identity epoch. Keep onboarding file copies separate from campaign references. Serialize cleanup after pending writes. Use the existing active-analysis lookup after interrupted responses rather than replaying paid requests. Reuse shared validation as a JavaScript-only dependency; the native runtime remains 0.2.0.

## 2026-09-22: Native signup and durable account recovery

Provide signup and password recovery in the native app and the hosted Sunlit authentication pages. Native registration records consent and issues the same OS-protected rotating session as login, then uses the existing verification/onboarding gate. Record the displayed legal revision (`draft-0.1`) and acceptance timestamp; the legal pages still need owner-approved final wording before a public launch. This implementation does not claim that draft policies are launch-ready.

Use an eight-digit random email code plus an opaque UUID challenge, with ten-minute expiry and five persisted attempts. Store only its keyed hash in the challenge table. Return identical recovery responses without looking up accounts in the request handler; resolve eligibility in the mail processor. Atomic challenge consumption and conditional user credential-version updates prevent concurrent/replayed resets. New passwords are 15–128 characters; existing shorter passwords remain usable for login. Successful resets invalidate previous access and refresh tokens across devices, preserve enabled MFA, and require normal login. Verification token rotation and consumption are also atomic. Recovery matches [OWASP's recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) on generic responses, bounded single-use codes, session invalidation and change notices.

After any reset has occurred, rollback must retain credential-version enforcement; an older API that ignores the version would undermine revocation. Prefer a forward fix, or invalidate all old sessions before returning to such a release.

Write encrypted delivery jobs in the account transaction. PostgreSQL leases coordinate replicas and recover after process restarts; retry at most five times, then erase the payload. Expiry also erases payloads, with expired challenge/job records pruned after a further day. SMTP/API acceptance cannot prove inbox delivery and a timed-out accepted email can be delivered more than once; reset retries retain the same code. The AES-GCM key derives from a purpose-specific hash of `JWT_REFRESH_SECRET`; rotating that secret invalidates pending encrypted mail and recovery codes as well as sessions. Auth tables are user credentials, not workspace-owned resources; tests verify that resetting one account cannot affect another.

Redis limits auth requests by socket peer and keyed normalized email/challenge. Do not trust arbitrary forwarded headers. Railway's proxy peer may be shared by users; verified edge/proxy attribution and capacity tuning remain a public-scale deployment concern. Runtime SendGrid credentials are sealed and omitted from CLI variable export; runtime startup validation and a remote [SendGrid sandbox check](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/sandbox-mode) validate configuration without extracting credentials or delivering test mail.

Focused evidence: 41 API tests on disposable `markos_account_recovery_test` with Redis database 14; 10 native session-controller tests; three rendered browser tests covering signup consent, English/Arabic recovery, mismatches/expired codes, success, secret non-persistence, RTL width and actual Plex glyphs. API, web and native TypeScript checks, focused web lint, and both native bundle exports pass. An initial hosted build failed because the isolated deployment stage omitted an existing email-forwarding dependency; that dependency was included and deployment `8364e766-9073-427a-b129-591c922d7c05` succeeded with all 22 migrations applied. Hosted health and invalid-request checks pass. Both localized SendGrid sandbox requests returned HTTP 200. Actual inbox delivery and physical-device interaction remain separate checks; the older broad auth browser file was interrupted after local build-cache failures, so this is focused coverage, not a full regression claim.

## 2026-09-24: Native Instagram management and scheduling preflight

Account settings and completed onboarding now open native Instagram controls. Reuse the established Instagram Login scopes, signed state, single-use nonce, encrypted provider credentials and server callback. Consent uses the OS browser, consistent with [RFC 8252](https://www.rfc-editor.org/info/rfc8252/). Only `/en/mobile/instagram` and `/ar/mobile/instagram` are added to the return allowlist. The public return page always opens `markos:///instagram`; it forwards no credentials and does not assert connection success from query parameters. Focus/foreground re-fetch the authenticated server state. Reconnecting an existing account and disconnecting require explicit user confirmation; unconfirmed provider revocation remains visible.

Native authenticator setup reuses the existing setup/enable service. The new authenticated native verification route issues a native grant without browser cookies, binding user/workspace and credential version to the current principal. Setup and enable use conditional writes to protect concurrent enrollment. Browser and native MFA attempts share a five-per-five-minute user limit. Session rotation is serialized with step-up and logout; late grants cannot restore another identity. Setup secrets and codes stay in component memory, with manual setup-key entry and an authenticator-app link.

Before scheduling, read both content and live-publishing readiness. Replace only checks against an already-existing schedule with the proposed future Bahrain time; preserve all connection, media, caption, role and revision constraints. Re-fetch at confirmation and pass the reviewed revision to the existing schedule service. Cancelling a scheduled post remains possible when publishing checks fail. This client preflight does not reserve provider quota or promise delivery: the worker remains authoritative and rechecks at execution.

Focused evidence: 30 API tests (including the existing browser TOTP case; its 11 unrelated auth cases skipped), 25 native model/session tests, two rendered return-page tests with English desktop and Arabic phone-width captures and actual Plex font checks. API, mobile and web TypeScript and focused web ESLint passed. Persistent tests used only disposable `markos_account_recovery_test` and Redis database 14. No schema migration, provider authorization change, live post, message, or customer account mutation was performed. Railway runtime read-only checks confirm the required Instagram/S3 configuration is present and publishing is in live mode; this does not establish Meta App Review approval or a successful real-account consent flow. Actual phone consent, keyboard, authenticator switching and accessibility checks remain device acceptance work.

## 2026-09-24: Native calendar, publishing activity and performance

Use Bahrain calendar dates for the seven-day Sunday–Saturday agenda, matching the existing API's inclusive date-only contract. Place drafts by planned time, scheduled/failed posts by scheduled time and published posts by actual publication time. Keep planned content visibly separate from a confirmed schedule. Unscheduled content and publishing activity paginate in groups of 20; all reads remain scoped to the authenticated workspace.

Expose publishing progress through the existing durable job states. A historical job must not override a later schedule. Rescheduling an uncertain provider result requires an explicit acknowledgement that the owner checked Instagram and found no published post. Preserve server readiness/revision enforcement and invalidate calendar, content and publishing caches after schedule changes. This acknowledgement helps prevent accidental duplicates; it is not proof from Instagram or a server-side deduplication guarantee.

Add a compatible paginated notification feed while retaining the existing web list endpoint. Cursor lookup, unread counts and read operations bind both recipient and workspace. Record the owner's in-app success notification atomically with completion of the claimed publishing job, so replay cannot create a second success notice. Existing failure notifications remain. Native navigation recognizes only known publishing templates and validated content IDs; arbitrary notification URLs are never followed. These are in-app notifications, not operating-system push alerts.

Insights uses the existing analytics summary for seven- and thirty-day ranges, period comparisons, available daily reach and top content. Preserve unavailable metrics as unavailable, distinguish partial/failed synchronization, and label refresh as reading saved data. No synthetic performance, new provider metric contract or manual synchronization endpoint is introduced. Native changes remain compatible with runtime 0.2.0 and add no native dependencies.

## 2026-09-24 ? Real knowledge retrieval and agent contracts

Production embeddings follow the configured text provider unless `AI_EMBEDDING_PROVIDER` explicitly selects another mode. Local hash embeddings identify themselves honestly and meter no provider tokens. Each vector stores its provider/model/dimension/aggregation space; migration leaves old vectors unlabelled and retrieval never compares incompatible spaces. Long Unicode facts are losslessly split into byte-bounded provider inputs, then pooled and normalized. Re-indexing is bounded and workspace-scoped, guarded by the fact revision. Provider outages preserve owner edits and return current facts with zero relevance score.

All eight agent routes use strict provider contracts in OpenAI mode, configured models, real usage, approved Vault facts and localized outputs. Performance advice includes server-loaded analytics with missing-data instructions; source identifiers are validated. Local presets remain isolated to explicit local text mode. Content suggestions do not execute publishing or profile changes.

The owner requires video software to be free and open source. Wan2.2 Apache-2.0 is selected; paid fal hosting is not activated. No new hosting account or payment was made. A suitable owned GPU is an external hardware requirement.

## 2026-09-24 ? Motion Reels on ordinary hardware

Because the owner requires no paid video API and has no suitable GPU now, add a clearly labeled CPU Motion Reel mode. It animates an owner-uploaded JPEG and exact optional text cards; it does not synthesize new footage or call an AI planner. Persist artwork and copy as generation-job options, validate workspace ownership before queueing and rendering, retry interrupted rendering through the existing worker leases, and attach only if the generation intent still matches. Store output as VIDEO with renderer identity and zero provider tokens. Use three or fewer cards with at least two seconds each, preserve English/Arabic with libass, and retain the full uploaded design inside portrait margins. New Sora requests are disabled after the provider retirement. Future Wan deployment still needs GPU infrastructure; AWS GPU instances are paid.

## 2026-09-24: Account, team and native reporting

Expose account name/language and owner workspace-name edits with revision checks. Team invitations expire in seven days, use 256-bit random codes stored as SHA-256 hashes, and bind to the verified invited email. The owner explicitly shares the code; no invitation email is sent automatically. Serialize membership changes within each workspace, reserve administrator-role changes for its owner, protect owner/self access and never promote an existing member through an old invitation. Export invitation metadata without hashes and erase it with its owning workspace.

Workspace switching issues a fresh workspace-scoped session and preserves an unexpired MFA confirmation without extending it. Native switching replaces the identity epoch and query cache; browser switching reloads the application and informs other tabs. Native export sharing uses a temporary private file removed after the share sheet returns. Workspace erasure has a typed-name confirmation plus destructive confirmation; it follows the existing scoped erasure contract and is not represented as deletion of published Instagram posts.

Runtime 0.3.0 includes Expo Sharing and needs new binaries. Insights advice uses the actual analytics agent with saved business context; reports use the existing PDF backend. Knowledge/history and activity views read the existing workspace-owned endpoints. Billing activation and physical-device/store acceptance remain separate.

## 2026-09-24: Release status must reflect actual delivery

The monthly report email adapter remains simulated. Return `delivered: false` and `skippedReason: DRY_RUN`, record new audits as `MONTHLY_ANALYTICS_PDF_EMAIL_SIMULATED`, and count zero deliveries in worker summaries. Existing historical dry-run records are not inbox evidence. Activating real report email requires an owner preference and durable handling of ambiguous provider outcomes; do not automatically email every existing workspace merely because SendGrid is configured for authentication.

The native application uses platform transport and secure storage. The existing platform-encryption declaration used for TestFlight build 3 also applies to 0.3.0/build 4. Completed that declaration only on the verified MARKOS build and set `ios.config.usesNonExemptEncryption: false` for future builds, following [Apple's encryption export guidance](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations). This metadata does not add a native module or change the JavaScript runtime contract. No other app, distribution certificate or provisioning profile was modified.

## 2026-09-24: Native Create and campaign completion

Give Story its own visible format and choose image/video per Story slot. Post and Carousel generate images; Reel generates video. Native conversion uses the existing revision-checked preview/confirmation contract. Assistant preparation preserves the chosen format. The primary action guides missing caption/media work before offering Mark Ready; approval and scheduling remain separate from generation, as on the website.

Use content revision before timestamp when accepting Assistant/polling updates, and reconsider deferred snapshots when a foreground operation finishes. Sequential carousel generation refreshes the revision after every attachment and stops after an ambiguous failure. Long script saves use the API's maximum 50 operations per batch and retain remaining local edits after a partial save. Motion artwork/text inputs persist per identity/content/slot on the device and are cleared on logout.

Native campaign review retains week/action identities before filtering, exposes actual dates, status/format search, full strategy/reference context and the existing PDF export through the native share sheet. This is a runtime 0.3.0 JavaScript update; no new native module, provider, database schema or automatic publishing behavior is introduced.

## 2026-09-24: Visible native update delivery and accurate request failures

The owner's 0.3.0 installation was still running the embedded Create screen. Closing it from Android Recents and reopening applied the published update; the owner confirmed the new controls and working flow. Check/download compatible updates on launch and foreground, throttled to five minutes, and expose the running update plus manual check/restart in Account. Only an explicit restart action applies an update while the app is open, preserving the editing journey.

The observed failed approval request returned HTTP 409; the saved item was a Story with an empty image slot. The response body was not captured, so do not infer a network outage or a specific conflict code from the status alone. Preserve known validation messages, classify unknown HTTP conflicts separately from networking, and identify transport timeouts explicitly. No customer draft, media or publishing status was changed during diagnosis.

## 2026-09-27: Opt-in delivery, complete deletion and native administration

Publishing phone alerts and monthly report email default off for every user/workspace. A one-time email request does not subscribe the user. SendGrid report jobs are unique per user/workspace/month, recheck membership and verified email before sending, and distinguish provider acceptance from actual inbox delivery. Ambiguous sends stop at UNKNOWN and cannot be retried by the ordinary operator action. Confirmed rejections use bounded retries. Push tokens are encrypted, recipient-owned and revoked on explicit logout; notification content omits business/customer details. Provider receipts do not prove that a person saw an alert.

Account deletion previews all owned workspaces and memberships, requires a current password (or a signed ten-minute email-code challenge for passwordless accounts), enforces MFA when enabled, and rejects a changed workspace inventory. Access revocation, credential removal and durable cleanup requests commit atomically. Cleanup removes owned business payloads and stored media; other owners' content stays intact. Existing published Instagram posts remain. Keep only bounded/security/transaction retention where applicable, and do not promise immediate deletion from backups. Authentication confirmation endpoints are rate limited.

Native catalog controls expose bilingual names, price modes, integer currency minor units and ACTIVE/PAUSED/ARCHIVED availability. Decimal text is converted without floating-point rounding, including BHD fils. Native and web platform operations expose failure recovery and model configuration only through existing platform-admin permissions; ordinary workspace owners gain no platform access.

Expo Notifications/Device require runtime 0.4.0 and new binaries. Do not target the installed 0.3.0 runtime with this native dependency change. Apple signing changes are restricted to MARKOS; reuse the existing distribution certificate and keep other apps untouched. Android alert activation still requires Firebase credentials. Store positioning is “MARKOS — Instagram Marketing”; no company name, support mailbox or business address is fabricated from that branding choice.

An encrypted Railway logical backup was restored successfully into a new local disposable PostgreSQL database. Windows DPAPI wraps its AES key, so this copy requires the same Windows identity and is not off-site disaster recovery. Scheduled GitHub readiness checks are read-only and use no AI generation. Railway watch patterns exclude monitoring/documentation-only commits after the existing main-branch hook unexpectedly redeployed the old AI image; that image was restored to the previously working release and readiness rechecked.

## 2026-10-26: Railway release preparation and portable recovery

The owner selected Railway as the ongoing host for web, Android/iPhone backend services,
AI and video rendering, and authorized the remaining release preparation. AWS migration
is no longer an active prerequisite. CPU Motion Reels remain the working video mode;
open-source generated footage is not advertised as activated without suitable compute.

The owner confirmed Raedat Software Company W.L.L as operator and supplied
support@raedat.online / info@raedat.online. Use the former for public support/privacy and
the latter for operational alerts. No postal address has been supplied.

Railway bucket versioning, object locks and lifecycle rules are currently unavailable.
Native volume backups were rejected by the current workspace plan as Pro-only. Prepare
a portable scheduled recovery service instead of purchasing an unrequested plan upgrade.
Snapshots use a consistent exported PostgreSQL snapshot, the corresponding referenced
media, per-object AES-256-GCM encryption and independently held recovery-key material.
Only verified complete runs are restorable; retention never touches source media. Use
30 days as the initial engineering retention setting, subject to the final public policy.

Error telemetry retains classified error codes and sanitized code locations. It must not
store request bodies, OAuth query parameters, credentials, prompts, business documents,
frame locals or arbitrary error messages. Performance tracing stays disabled until its
privacy contract is separately verified. Operational alerts are bounded and deduplicated.

The owner declined paid SendGrid service when the trial allowance expired. Brevo Free
is the selected transactional provider. Select exactly one configured provider;
never fall back to a paid provider or replay an ambiguously accepted message.
HTTP acceptance is separate from provider delivery and inbox receipt. The runtime
key remains restricted; sender/domain ownership must be verified separately.

Store successful snapshot receipts durably in the existing global operations audit
log. Redis remains a compatibility cache, not the recovery system of record.
Expose backup freshness separately from application serving readiness: an overdue
snapshot must alert operators without making a healthy app unavailable.

Concurrent workspace mutations retain serializable transactions and revision checks.
Make Prisma transaction acquisition/operation budgets configurable (10/20 seconds by
default) so a busy pool can queue without the previous two-second acquisition failure.

## 2026-10-26: Durable weekly planning for longer campaigns

Enable 30-, 60- and 90-day campaigns through the existing durable generation queue.
Keep the existing 14-day default and publishing choices of one to three posts daily.
The synchronous compatibility endpoint rejects longer plans with CAMPAIGN_QUEUE_REQUIRED.
Both browser and native clients submit an idempotent request and recover server status.

Generate at most seven days per provider call. The first window establishes the whole
campaign strategy and source summary; later windows receive that fixed outline, original
business-context snapshot, actual window dates and previous ideas. Remove reference-file
bytes after the first successful window. Save checkpoint, progress and actual token usage
atomically. Metadata-only status reads never load uploaded bytes or the growing plan.

Claim each queued revision once and fence every completion by its lease. A deploy can
resume between committed windows. An interrupted provider call becomes an explicit failed
state; only the creator's deliberate Continue planning action retries the unfinished step.
Retain failed resumable checkpoints for seven days, then clear them. Access removal clears
the working payload. Never replace an existing campaign or create a partial campaign.
Final plan and completion receipt commit atomically. Creating ideas never approves,
schedules or publishes their content. The final partial week still contains every requested
day and exactly the selected number of ideas per day.

## 2026-10-27 - Reconcile developer handover with hosted release

Railway remains the daily application. Retain the team's offline developer setup and moved feature references alongside the native release and recovery work. Standard Node development commands select the safe local profile and force offline providers/telemetry settings; the explicit PowerShell Railway developer profile remains available with its SSH tunnel and hosted worker ownership. Historical September status remains dated rather than overriding October release evidence.

## 2026-10-27 - Review profile history through the canonical editor

Expose up to the latest 50 authoritative profile snapshots, filtered to one requested module and folded when adjacent values are identical. History reads require the active workspace and vault read permission. Owner-selected facts load into the existing editor; review and an ordinary Save are required. Use the current profile revision for conflict detection, retain canonical module validation and projection/RAG updates, and leave other sections and the offering catalog untouched. History must never overwrite raw managed Vault projections.

Register the API error handler before plugins/routes so errors keep the API envelope, including revision conflicts. Keep Google Play submission configured as an internal draft with review submission disabled; the separate publisher credential and Play Console app permission remain external inputs.

## 2026-11-05 - Gmail for low-volume transactional mail without company DNS

The owner authorized a free Gmail sender to remove the company-DNS dependency of
the stalled Brevo setup. Add Gmail as an explicitly selected transport using the
HTTPS Gmail API, with a send-only OAuth grant for the operator's mailbox. This is
separate from customer Google sign-in; customers do not authorize mailbox access.
Keep billing disabled and respect Google's API/mailbox limits. Do not add SMTP,
purchase a domain, enable a paid fallback or silently change provider on failure.

Keep refresh/client credentials in Railway's secret configuration, never in Git,
browser bundles or logs. A desktop loopback/PKCE authorization can provision the
single operator mailbox without a new public administration endpoint. Configure
the Google consent client for its actual operator-only use; do not claim Google
verification or rely on a seven-day Testing grant for unattended production use.
If Google requires additional review, complete its supported process.

Preserve existing English/Arabic verification, recovery, report and operations
templates. Build UTF-8 MIME with separate plain/HTML alternatives and attachments.
Only an explicit 401 rejection permits one refreshed-token resubmission; a lost
send acknowledgement remains UNKNOWN and is never replayed automatically by the
transport. Google acceptance does not establish inbox receipt. Activate Gmail only
after mailbox authorization and controlled live acceptance; record actual receipt
separately. Brevo/SendGrid remain compatibility transports, not automatic fallbacks.

Operator provisioning keeps a Windows CurrentUser DPAPI checkpoint under ignored
`var/`, retaining approved credentials across a failed Railway installation.
Refresh Railway authentication before each request because its access token can
expire during Google's security check. Explicit recovery validates the same
sender, recipient and deployment target, skips acknowledged tests and refuses an
UNKNOWN send result. Remove the temporary plaintext client file after installation.
Select the live sender after controlled provider acceptance; inbox confirmation
remains a separate recorded acceptance check rather than a claim of delivery.


## 2026-11-08 ? Submission contact and email disclosure

The owner confirmed that info.raedat.2024@gmail.com is monitored and selected it for public support and privacy requests. Use that address consistently in the native Help screen, public legal/support pages and both store listings. Preserve the separate company identity and verified account-level trader contacts. Update English and Arabic privacy disclosures to identify Google/Gmail as the active email processor; Brevo remains an inactive compatibility transport. The owner authorized final store review submission after preparation. Store review, Meta Advanced Access approval and public availability remain distinct states; record their actual outcomes without treating uploaded binaries as review submissions or simulator screenshots as physical iPhone notification delivery.

## 2026-11-15 - Fast onboarding and a conversational workspace

The owner explicitly replaces the mandatory long onboarding journey with three starting routes: a public Instagram profile URL, up to five business files, or six manual answers. Only the business name and offering are required manually; location, audience, voice and first goal are optional. Source analysis stages a short bilingual summary. Canonical business knowledge is saved only when the owner confirms it. Missing facts stay unspecified. Full profile enrichment and Instagram authorization remain available inside the app; publishing authorization is not an entry gate.

The workspace opens with MARKOS chat and suggested jobs (strategy, content, campaign). Server-scoped durable messages propose a compact plan before creating or editing anything. One confirmation starts the existing draft, campaign or strategy pipeline; an already approved content plan does not ask for a second ordinary generation confirmation in Create. Unexpected destructive changes still require explicit revision-bound acknowledgement. Ready, scheduling and publishing remain separate owner actions.

Image requests targeting an attached image use the owned original as input to the image-edit endpoint. Unrequested composition, logos and bilingual wording must be preserved in the instructions. Missing/unreadable originals fail explicitly rather than silently switching to a new concept. Original assets remain in Library. Caption-only operations do not generate images. Model selection continues through the existing configured roles.

Instagram reading uses public unauthenticated pages and bounded first-party CDN media only. Private profiles, redirects/login walls and unavailable public data produce an honest fallback to files/manual setup. There is no guarantee Instagram will expose every public account to logged-out access, and no private API or CAPTCHA bypass is introduced.


## 2026-11-15 - Campaign readiness from durable jobs

Queuing campaign generation is a handoff, not a completed campaign. Home replies project the actor-owned, workspace-scoped generation job, including saved-week counts and resumability; completed jobs expose their exact campaign ID. Existing queued-handoff history gains the same projection. Confirmation replays read current job state, and failed planning does not advertise Open campaign. Keep the existing explicit resume/checkpoint boundaries and publishing approval. For weekly planning, validate the complete local day/post schedule and canonical pillars, then assign the global week number from the checkpoint; a provider-supplied global week label must not reject otherwise valid work. Campaign proposals show both start and last planning dates, and the strategist must not promise event coverage outside that interval.

## 2026-11-15 - Personal memory and shared knowledge

The owner requests continuity and personalization across MARKOS, not isolated chat sessions. Home retrieves current workspace Vault facts. Home, Create, campaign planning, content generation and the eight workspace agents also receive bounded personal defaults, up to three approved/scheduled/published workspace content examples and a versioned shared marketing library. Current requests and current approved business facts take priority. Examples influence style; they do not establish business facts or prove performance. No generated suggestion is promoted to authoritative business knowledge.

Capture only explicit lasting English/Arabic preferences in six categories (language, tone, visual style, format, workflow and avoidances). Extraction shares the existing chat response and adds no separate model request. Validate a verbatim evidence quote against the latest user message, require an explicit lasting-preference signal, and exclude credentials/contact data. One-off edits and event briefs remain task context. Store one current preference per category, user and workspace as typed USER_MEMORY interaction records. Six small slots are read directly rather than introducing another vector search or embedding cost. Writes commit with successful chat receipts; latest instructions win and deletion tombstones prevent older in-flight responses from restoring a forgotten default.

The shared library is curated, versioned guidance in source control. There is no automatic promotion of private chats, uploads, client data or personal preferences into a cross-customer corpus. Broader outcome-driven shared learning requires a separate reviewed, privacy-preserving promotion mechanism; it is not implied by this implementation. Existing analytics agents still receive server-read metrics. This pass provides approved style exemplars, not a claim of statistically proven performance learning.

Memory list/delete endpoints bind to the authenticated actor and current workspace. Web and native expose one compact “What MARKOS remembers” panel with individual Forget actions. Forget removes the lasting default; original chat messages remain conversation history and are not authorization to restore forgotten preferences. Full account deletion removes the user's personal memory even from workspaces owned by other people. Campaign review payloads omit the personal-context chunk so shared campaign records do not expose a creator's private defaults. Existing publishing, profile approval and workspace-isolation boundaries remain.

### Task-area continuity

Workspace assistant messages optionally declare GENERAL, CONTENT, CAMPAIGN or STRATEGY intent. This is a server-validated entry hint, not permission or a forced output type. Explicit owner intent takes priority. Preserve existing general history, and filter area-specific history by both actor and workspace. A proposal is superseded by a newer message in its own area; another area does not invalidate it. Request-ID replay also checks intent. Native and web drafts use separate area keys and native account cleanup removes all of them.

Starting Create does not create a blank content record. Only an explicit manual action or confirmed AI proposal creates it. Existing content IDs still open the same editor with revision, media, readiness and publishing controls. The latest completed, user-owned strategy is supplied as bounded advisory context for follow-on work; it is not written to the authoritative Business Profile. Retain the full strategy brief in agent inputs while fitting the existing task field limit. Legacy campaign-builder routes use the current campaign journey instead of the old combined approve/schedule builder.

### Single Home conversation and focused tools — owner correction

Home is the shared conversational entry for content, campaign and strategy requests. Do not mount additional workspace chats in Create, Campaigns or Strategy. These destinations expose saved content, saved campaigns/progress and the latest completed strategy respectively. Existing task-intent records remain readable in Home; no saved work or conversation is deleted. The strategy read binds to both actor and workspace and is independent of the chat history page limit.

Reduce clutter through fewer visible controls, useful defaults and optional details rather than replacing tools with copies of Home. New content opens an explicit format choice and never creates a record on a page visit. Campaign creation uses one brief, optional description/files and collapsed timing controls, followed by one draft action; native no longer requires a separate Continue step. Vault grounding, durable generation, editing and explicit Ready/scheduling/publishing boundaries remain intact.

## 2026-11-16 — Guide the campaign-to-publication handoff

The existing per-draft assistant explains the active stage using actual saved campaign linkage, planning date, content status, attachments and job state. This UI guidance is not a synthetic persisted chat message or a new AI request. A campaign handoff retains its draft ID and says that the idea is saved but finished content still needs preparing. An explicit Prepare action sends the existing durable conversation request; one short generation confirmation remains required. Missing-caption preparation preserves existing media.

Completed draft content leads to review, not automatic approval. Ready posts expose Schedule and Publish now directly; immediate publishing still requires explicit confirmation. Editing a Ready post explicitly returns it to Draft while retaining its content and media. Planned dates never imply scheduling, and only the saved published status implies provider success. Existing role checks, revision checks, MFA, provider readiness and publishing recovery remain server-enforced.

## 2026-11-16 — Separate Home chats and saved result previews

Home remains the single general chat surface, with multiple named conversations owned by both user and workspace. New chat starts an empty task history; Vault knowledge, personal preferences and the user's saved strategy remain available as grounding. Starting a chat creates no content or campaign. Persist the chat lazily with its first message, use the first message as its initial title, allow renaming, and paginate both chat history and messages. A newer instruction supersedes a proposal only in the same chat and intent. Preserve the existing Home conversation as Earlier conversation and retain old-client request replay. Chat reads/rename, message history and replay enforce actor/workspace ownership; the table also uses workspace RLS and a composite workspace foreign key. Account/workspace erasure includes chats, and a workspace-owner export excludes other members' private chats.

Campaign intake asks for the promotion/outcome and missing duration/frequency before proposing generation. Reuse facts already supplied in that chat or the Vault; do not turn this into an onboarding questionnaire. Explicit delegation can request a recommendation, whose choices must be visible in the one confirmation. A null duration or frequency from the provider becomes clarification rather than an implicit 7-day/one-post default. Campaign result cards describe persisted work only, including real title, dates, cadence and actual planned-post count, and link to that exact campaign. Content and strategy cards likewise link to the saved artifact; a strategy ID opens its saved version rather than silently replacing it with the latest.

Full-size image/Reel/carousel viewing in Create is read-only. It supports zoom, ordered gallery navigation, playback controls and accessible dismissal; opening a viewer never generates, saves, approves, schedules or publishes content.

### Immutable web-container dependencies

The web Docker image installs dependencies explicitly with `pnpm install --frozen-lockfile` and disables pnpm 11's automatic pre-script reinstall via `pnpm_config_verify_deps_before_run=false`. The image contains the web workspace manifest, rather than every app manifest; a non-frozen automatic reinstall can prune the lockfile's other workspaces and reject their security patches as unused. Keep the frozen install and patched dependencies intact during both web build and startup.

## 2026-11-25 — Mobile chat post artwork and sharing

The first Figma handoff adds a guided post flow to the existing private Home chat. A submitted brief creates one workspace draft and one chat turn in the same transaction. Retrying the same request restores that turn; choosing a style, font or template does not authorize publication. The current version uses the workspace's existing content generation and caption grounding, then renders editable text and marks over the source photo with the AI service's CPU renderer. Text edits reuse the source artwork. The mobile device holds the original local photo and working layers within that account and workspace. Compatible final JPEGs and captions save to the existing content draft.

The template catalog contains original MARKOS layout recipes informed by [Canvix social layouts](https://github.com/mir-ashiq/canvix/blob/main/src/lib/templates/collection-v08-social.ts) and [Pexels references](https://www.pexels.com/search/template/). It supplies recipe guidance to the assistant alongside Vault facts. The catalog includes no third-party stock imagery and imports no customer content into shared memory.

Device Share hands the current JPEG to the native share sheet. MARKOS publishing retains Ready, live readiness, and explicit confirmation of the account and schedule or immediate action. The reviewed revision travels with publish-now. The Meta image publishing contract accepts 4:5 and 1:1 for this flow; 3:4 is a device export. Switching to 3:4 removes the prior upload from the draft so an outdated crop cannot be published accidentally.

## 2026-12-02 — Campaign chat recovery and original creative direction

Keep the owner's answers in the same private chat when a campaign proposal fails. Accept valid dates and timezone offsets, normalize them to the saved timestamp contract, and retry a malformed proposal once within the processing budget.

For visual work in Create, the current brief and owner feedback set the direction. Recent directions from the same workspace help the assistant avoid repeating concepts. Up to three recent covers from the connected Instagram account guide the art direction as optional evidence. The covers travel only to the planner for that request and are excluded from persisted prompt records, brand facts and generation sources. An explicit redesign generates new artwork for the existing draft slot. A targeted edit uses the attached artwork as its source.

Use a shared creative standard for feed posts, carousels, Stories, Reels and marketing plans. MARKOS interprets plain-language goals and feedback, makes reversible creative choices, and asks about missing facts or decisions that materially change the result. Campaign duration and cadence stay owner decisions unless explicitly delegated. Direct draft generation uses recent workspace directions and stores distinct slide directions where supplied. Optional Instagram cover retrieval is bounded to three seconds, including downloads, so slow reference requests do not hold up preparation.

## Home chat work and durable strategy

Use the same campaign slots and content records in Home, Campaigns, Create, and Calendar. Home displays the saved campaign, lets the owner select a post idea, and uses the existing campaign-slot draft and authoring work queues after confirmation. Show the actual creative direction before approval in Create and show progress and a media preview for the linked draft in Home. Manual views open the same records. Scheduling and publication still require an explicit action on the reviewed draft.

Save a strategy to the private workspace Vault only when someone with Vault write permission chooses to use it. Subsequent conversations, campaigns and drafts retrieve the approved strategy alongside private preferences and approved examples. Keep Strategy available under Business Profile. The shared marketing library contains versioned general practices. Customer strategies, drafts, preferences, and conversations stay in the customer workspace.

## 2026-12-28 — Contextual post templates and editable previews

Use the original MARKOS template collection to offer three starting points. Prioritize an explicit selection and the current brief. Use up to four earlier successful turns in the same chat and the workspace’s approved company and brand fields as supporting context. Keep ranking and refresh on the device. Send the selected recipe, placement and bounded context through the existing content ideation route, which also retrieves workspace Vault information. Do not send customer context to a stock library.

The artwork contract accepts optional placement and six-digit brand colour. Older requests use the lower edge. Authoring keeps a local editable copy scoped to the account, workspace and turn. When the attached media changes elsewhere, keep the current attachment authoritative. Sharing hands the rendered JPEG to the browser or device without invoking Instagram publishing. Approval, scheduling and publishing keep their separate confirmations.

Dictation starts on an explicit press and inserts editable text using the browser or operating system speech service. Permission denial leaves typing available. Native dictation requires a new binary with the speech module, Android recording permission and the iOS microphone and speech usage descriptions.

## 2026-12-29 — Home and Create share one Reel renderer

A confirmed Reel uses its display hook and beats, or the caption, to queue the same revision-checked motion job as Create. The assistant may select palette, transition and local music. Keep narration optional. Scene photos must be workspace-owned. Previewing, editing and sharing leave the attached media untouched until the owner uses the result. Preserve completed media when the draft changes during rendering. No automatic publish, external footage service or extra image request is enabled by this decision.

## 2026-12-30 — Source footage in Motion Reels

Allow an owner to choose a workspace MP4 alongside photos and title cards. Sources share the existing 8 MB upload limit. Enforce workspace ownership on queue and preview, and derive video positions from stored media types on the server. Probe local H.264 and HEVC files before rendering. Trim to the scene, slow a slightly short clip by at most 20%, and reject a larger mismatch. The same clip assigned to every scene plays once under the full set of title cues. Preserve AAC audio only on opt-in. Keep the earlier still-image renderer compatible.

The shot brief is generated locally from the draft. Offer Google Flow as an optional manual route. Suggest a 4, 6 or 8 second clip according to the scene duration. For a 12-second single scene, offer a split into two scenes so the owner can import two 6-second clips. Owners can copy it and use their own external video tool. The link never submits the prompt, uploads assets or grants access to a third party. No new paid provider or automatic posting.

## 2026-12-31 — Campaign preparation and footage reuse

Derive photo and filming counts from explicit English or Arabic capture cues in saved post briefs. A count describes posts, never the amount of footage on hand. The open week counts only unprepared slots, resumes an editable draft first and otherwise suggests an idea with no explicit capture requirement. The shortcut sends the existing reference through the same conversation and confirmation path as the detailed row. No batch generation, scheduling or publishing is implied.

Use the explicitly selected post or draft to interpret short follow-ups. Rank camera framing separately from creative approach using recent workspace directions. Carry brand and language constraints forward. New story questions are optional starting points and must yield to the owner's instructions. Keep revisions scoped to the requested edit.

An optional four-second single-scene brief and an eight-second opening with a separate ending use the existing manual footage workflow. Keep customer assets in place. Consecutive slots sharing a video use one source timeline, including optional source audio. Check length against the combined span with the existing 20% slowdown limit. Preserve title boundaries, separate non-adjacent uses and keep the current consent, billing and publish boundaries.

## 2026-12-30 — Creative variety and Reel previews

Keep the approved business identity as the reference for new work. Use up to eight recent directions from the same workspace to suggest alternatives to repeated concepts and treatments. Use Vault brand accents in new image prompts. Preserve the original artwork for targeted edits.

Home and Create share the same editable motion board. New title cards choose Silk, Paper or Glow from the visual brief with a stable per-draft fallback. Choose the nearest of three title palettes from the visual direction when possible. Restore saved settings and artwork on revisions. Rendering animates stills or typography. A regular preview uses the current board. Creating artwork for empty scenes is an explicit, separate action that uses image credits. Keep each completed scene on the board during a retry. Saving a Reel, scheduling and publishing remain distinct decisions.

## 2026-12-29 — Reviewed post revisions

Create, Calendar and chat send the revision the user reviewed when publishing, scheduling, moving or cancelling a post. Cancellation checks that revision under the same workspace and row lock as the job and calendar update. Older installed clients can still send an empty cancellation body. Web chat uses the shared Bahrain half-hour picker, so users can choose only times the scheduling API supports.
