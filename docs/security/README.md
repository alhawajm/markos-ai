# Security maintenance

## 28 December 2026 deployment gate

Upgrade pypdf to 7.4.2 for [CVE-2026-150312](https://github.com/advisories/GHSA-vxwm-8m4v-3m2w). Pillow 13.0.0 has no published wheel fixing [CVE-2026-137940](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9). MARKOS does not use ImageMath. The release Docker image and disposable CI environment remove the affected native extension and verify its absence before allowing that specific finding. Local development environments retain the standard wheel. Review by 11 January 2027 and remove the exception and build step once a fixed wheel is available.

Use semver 6.3.2 and 7.8.6 and minimatch 11.0.13. Update the React Native SVG selector dependency to css-select 7.0.0 together with css-what 8.1.0 and domutils 4.1.2. Updating domutils alone breaks the previous selector's default adapter.

Reviewed the Expo CLI Zod 3 diagnostic bound and Expo Router URI decoder fallback. The two patch files matched the recorded and installed hashes. The focused Zod, URI decoding and glob regressions passed. Review again by 11 January 2027 while these dependencies remain in the release.

## 2 December 2026 deployment gate

Use the fixed patch releases for both installed ws major versions, Terser and node-forge. Align the Expo minimatch override with the already resolved 11.0.9 release. [ws advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) · [Terser advisory](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) · [node-forge advisory](https://github.com/advisories/GHSA-w73w-hhm4-q25p) · [minimatch advisory](https://github.com/advisories/GHSA-hqmv-qgp3-jx75).

## 1 December 2026 deployment gate

Pin the affected transitive cross-spawn to 7.1.2 and glob to 14.0.6. Both versions include the upstream fixes and keep their current major versions. [Cross-spawn advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Glob advisory](https://github.com/advisories/GHSA-qxr8-q827-836c).

## 29 November 2026 deployment gate

Review the existing Expo toolchain backports again by 13 December. The Zod advisory's fixed release is 4.6.6 and the Expo CLI still uses the latest Zod 3 release, 3.25.76. The decoder's fixed release, 0.5.1, is ESM-only and the current query-string 7 dependency expects a CommonJS function. Keep the verified source patches and their existing hashes for these two legacy dependencies. The audit continues to reject unmitigated moderate, high, and critical findings.

## 1 November 2026 deployment gate

Railway skipped the UI release because the GitHub dependency audit failed. Keep
the CI deployment gate enabled. Pin the affected transitive node-forge to 1.4.2,
glob 13 to 14.0.3 and minimatch 10 to 11.0.3, which include upstream fixes for the
newly reported findings. Remove the superseded node-forge 1.4.0 source patch.
These overrides preserve the supported native React/Expo versions.

The existing CommonJS decode-uri-component mitigation returns malformed input
before entering the custom decoder, so it also prevents the newly reported
[quadratic replacement loop](https://github.com/advisories/GHSA-qr28-fpjm-wq7f).
Record that exact patch against the new advisory and exercise the distinct-run
payload in a subprocess with a timeout. Retain normal decoding and existing RSA
and Zod regressions; check ordinary glob matching and cancellation as well.

The low-severity [deepmerge finding](https://github.com/advisories/GHSA-gcqx-w48m-w2h4)
has no published fixed version and remains visible to the audit. It is not a
clean scan or an exception to the existing moderate-or-higher failure threshold.

Local release checks passed:

- `corepack pnpm install --frozen-lockfile`.
- `corepack pnpm security:audit`: exit 0; one unmitigated low finding, with the
  remaining Zod/decoder findings covered by verified source patches.
- `corepack pnpm --filter api exec vitest run test/toolchain-security.test.ts`:
  six tests passed.
- `corepack pnpm --filter api prisma generate`, then
  `corepack pnpm --filter api typecheck`. The first typecheck attempt lacked the
  generated Prisma client; generation resolved it without source/schema changes.
- `corepack pnpm --filter @markos/mobile typecheck` and
  `corepack pnpm --filter web build`.
- Prettier for the changed test/JSON/workspace files and `git diff --check`.

Full regression and container/browser release gates run in GitHub CI; local checks
above do not claim that coverage. No local database or infrastructure was started.

The subsequent CI run passed the JavaScript gate and identified seven advisories
in the Python runtime's pypdf 6.21.2. Raise its minimum and pinned version to 6.21.4,
the upstream [security patch release](https://pypdf.readthedocs.io/en/6.21.4/meta/CHANGELOG.html).
Regenerate `services/ai/uv.lock` and its hashed runtime export while retaining all
other Python package versions. CI validates the Python audit and document tests
before Railway may deploy this follow-up; the release gate remains enabled.

## Previous preparation — 26 October 2026

The initial production dependency scan reported 7 critical, 41 high, 19 moderate
and 3 low advisories. Updated the existing major versions, including Next.js
16.4.3, Sentry 10.76.2 and API Zod 4.6.7; PostCSS is pinned to 8.5.31 and Prisma's
configuration merge dependency to deepmerge-ts 8.0.2. Native React remains at the
Expo/React Native-supported version; do not force a mismatched renderer.

Three legacy Expo toolchain findings require source patches while their package
version numbers remain in the advisory ranges. `backports.json` records the exact
patch hashes, regression test and review deadline. `security:audit` keeps these
findings visible, verifies the applied lockfile patch and hash, and rejects unknown,
unpatched or expired exceptions. It never describes a patched version number as an
official upstream release. Refresh the backports when upstream fixes are released.

- node-forge: backport the nested DigestAlgorithm element-count validation from
  [upstream PR 1152](https://github.com/digitalbazaar/forge/pull/1152), which was still
  open and unreleased when checked. The regression verifies valid RSA signatures
  still work and signatures with nested extra data are rejected.
- Zod 3: cap diagnostic issue allocation across nested parse contexts in the legacy
  Expo CLI. This is a local mitigation, not an official Zod 3 release. The application
  API uses the patched Zod 4 version. Regression tests exercise large invalid arrays,
  nested unions and normal successful validation.
- decode-uri-component: preserve malformed URI data instead of invoking the
  exponential fallback decoder. Normal UTF-8 and plus-separated decoding is retained;
  malformed-input recovery semantics deliberately become conservative.

Error-monitoring and HTTP/worker logging changes remove raw exception messages,
request URLs/query strings, credentials, headers, business documents, prompts and
frame locals from retained telemetry. Classified error codes and code locations
remain. Arbitrary tracing payloads are not sent.

Focused tests and dependency scans are engineering evidence, not a penetration-test
certificate or proof of provider approval. The public launch checklist must retain
real-device, tenant-isolation, live-provider and restoration acceptance separately.

The Python runtime is now exported from `uv.lock` into `services/ai/requirements.lock`
with pinned versions and hashes. The deployment image installs that graph with
`--require-hashes --no-deps`. The first refreshed audit found 37 advisories in Pillow
12.3.0; upgrading to Pillow 13.0.0 cleared those findings. The final pinned runtime
scan returned no known vulnerabilities. See [Pillow's security release notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html).

Release testing also exposed missing application-role policies on five newer
workspace tables and a missing campaign-table grant after its earlier replacement.
Forward migrations add those policies/grants. Isolation coverage now includes all
42 workspace-owned Prisma models and tests reads using the restricted application
role. The first successful recovery snapshot precedes these two forward migrations.
