# vinext-starter

A clean full-stack starter running on [vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`
- Portable: Windows, macOS, or Linux; no Bash required
- Managed Linux: managed Linux runtime with Bash, `flock`, `curl`, `sha256sum`, and GNU `timeout`
- Git and `tar` (including Windows `tar.exe`) are required for publishing; portable publication does not require Bash

## Sites Lifecycle

The Sites initializer copies the shared starter and selects managed-linux only when `SITES_MANAGED_LINUX_CONTAINER=1`; otherwise it selects portable. It saves the selection only in ignored `.sites-runtime/execution-profile.json`. Both profiles copy/configure first, then use the plugin's separate `install-dependencies.mjs` step to measure installation independently. Edit source under `app/` and follow the Sites skill for installation, preview, builds, and publishing.

Run `node <plugin-root>/scripts/configure-execution-profile.mjs` only when the profile is unknown for the current checkout and environment. Profile changes do not alter tracked source or require reinstalling otherwise-valid dependencies; restart an existing preview to use the new selection. Do not commit or upload `.sites-runtime/`.

This starter does not use `wrangler.jsonc`.

Publish archives outside the source checkout or under its ignored `outputs/` directory. Local `.env*`, `.dev.vars*`, TypeScript build state, and tool runtime directories are ignored; keep the hosting manifest, migrations, and authored scripts in source control.

`install:ci` runs `npm ci` once against the shared lockfile, disables parent-workspace discovery, and includes required dev/optional dependencies despite production/omit settings. Sharp defaults to prebuilt binaries unless explicitly configured otherwise. Do not overlap installers.

- **Portable:** Preserve host HOME, npm cache, registry, proxy, temporary paths, retry/concurrency settings, and lifecycle-script policy. Use `--prefer-offline --no-audit --no-fund`.
- **Managed Linux:** Use the existing project-local HOME/cache/tmp setup and Linux install lock, tarball preflight, and timeout. Restore the image-seeded npm cache only when its lockfile hash matches; retain network fallback. Builds keep their existing timeout. These helpers are not invoked by the portable profile.

`scripts/sites-env.mjs` preserves the caller's HOME, npm cache, proxy, XDG, and temporary-directory configuration while defaulting Wrangler and Miniflare state to the checkout. If npm reports an unwritable cache, select a writable path with `npm_config_cache` for that install. The `dev` and `start` scripts also keep Wrangler logs inside the checkout. Generated `.sites-runtime/` and `.wrangler/` directories are disposable and ignored by Git.

On portable, `npm run dev` uses `vinext dev` with HMR, starting at port 5173. Vinext records the running server in ignored `.vinext/` state, rejects an ordinary duplicate launch, and recovers stale state after a stopped process; exactly simultaneous starts can race. Pass `--port <port>` or `--hostname <host>` after `npm run dev --` when needed; keep portable previews on loopback.

For managed Linux browser QA, follow the Sites skill's managed preview reference. The daemon runs the project's Vite dev script with `--host 0.0.0.0 --port 4173 --strictPort`; use the CLI's returned URL. The ignored local profile survives the daemon's cleared environment.

The portable profile simulates ChatGPT sign-in only for loopback development requests. Visit `/signin-with-chatgpt?return_to=/` to sign in as `local_seedy` (`seedy@sites.test`, display name `Seedy`) and `/signout-with-chatgpt?return_to=/` to sign out. The development cookie preserves that identity across server restarts. Mock auth is disabled in the managed-linux profile and is not included in production builds; hosted authentication remains dispatch-owned.

The Worker uses `vinext/server/fetch-handler`, including Vinext's config-aware image handling. After building, `npm start` runs that Worker locally through Wrangler on `127.0.0.1`, sharing `.wrangler/state` with dev preview and local D1 migrations; it does not deploy the site or simulate sign-in. Use the URL printed by the server. Pass `npm start -- --port <port>` to select a different built-preview port.

Local previews use Miniflare's placeholder `Request.cf` metadata without a network lookup. Set `CLOUDFLARE_CF_FETCH_ENABLED=true` to opt into fetching preview metadata; this setting does not change hosted request metadata.

Local tool usage metrics are disabled by default. Set `WRANGLER_SEND_METRICS=true` to opt in.

## Included Shape

- edit site code under `app/`
- `app/chatgpt-auth.ts` provides optional dispatch-owned ChatGPT sign-in helpers
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `worker/index.ts` is the production Worker entrypoint and preserves request-scoped connector bindings
- `scripts/vite/` contains the maintained Vite integrations and the vendored Sites plugin license
- `scripts/connector-preview/` contains the local connector preview Worker and session helpers
- the remaining `scripts/` files select execution profiles and run installation, development, and builds; the plugin's helpers orchestrate the Sites lifecycle
- `dist/` contains generated deployment output; `.vinext/`, `.wrangler/`, and `.sites-runtime/` contain ignored local tool state
- `db/index.ts` reads the D1 binding from the Cloudflare Worker environment
- `db/schema.ts` starts intentionally empty
- `@cloudflare/workers-types` provides Worker types; `cloudflare-env.d.ts` declares optional `DB`/`BUCKET` bindings—update these declarations if binding names change
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Use it as the durable user key; use email and name for display or contact purposes.

SIWC-authenticated workspace sites may also receive `oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty `name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by `oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use the returned `userId` as the stable user key for user-owned records; do not use email as a durable identifier.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send anonymous visitors through Sign in with ChatGPT.
- In a Server Component, start sign-in with `<a href={chatGPTSignInPath(returnTo)} target="_top">`. The auth helper module is server-only; do not import it into a Client Component.
- Do not use `fetch`, XHR, a client-side router, or a framework link that can prefetch the sign-in route. SIWC must start as a top-level navigation.
- Never request the AuthAPI authorization endpoint directly. The dispatch-owned `/signin-with-chatgpt` route must start the SIWC flow.
- Use `chatGPTSignOutPath(returnTo)` for browser sign-out links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the OAuth cookies, and identity header injection. Do not implement app routes for those reserved paths. Routes that do not import and call the helper remain anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the Sites hosting platform's access policy controls for workspace-wide restrictions, or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write actions tied to the current ChatGPT user. Leave public content anonymous.

## Local D1 migrations

For a D1-backed local preview, generate SQL with `npm run db:generate`. Build once through the Sites skill's build entrypoint (or `npm run build` for standalone use) to generate `dist/server/wrangler.json`, rebuilding if bindings change. From the project root, apply each pending migration in order:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_example.sql
```

Replace the filename with the pending migration and `DB` with your D1 binding name if different. Use `.wrangler/state`, not `.wrangler/state/v3`; Wrangler adds the versioned directories. Do not replay migrations already applied locally. This updates only the preview database; publishing applies production migrations separately.

## Diagnostic Commands

- `npm run install:ci`: perform the one locked dependency install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: preview the built Worker locally with D1/R2 support
- `npm run db:generate`: generate Drizzle migrations after schema changes

When using the Sites plugin, follow its skill instructions for installation, builds, and publishing. These npm commands remain available for standalone use.

The portable build runs Vinext directly without a host `timeout` command. The managed-linux build uses `scripts/build-verified.sh` and its existing `SITES_BUILD_TIMEOUT` setting.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

## Backup and recovery (format 2)

Photos are private, owner-scoped R2 objects addressed by SHA-256 of the original encoded image. Records use immutable R2 snapshots; D1 holds a small pointer and revision. Legacy D1 JSON remains readable. New backups embed every referenced photo, including photos inside historical migration data. They carry a format version, creation time, SHA-256 manifest checksum and individual image checksums. SHA-256 detects accidental corruption; it is not an authenticity signature. Server revision history and undo pointers are not portable backup content. The recorded activity and migration recovery data within the current state are included. No installation events beyond the application's recorded activity are invented.

Restore validates all data/relationships/accounting first, uploads photos in 500 KB chunks, checks their hashes, writes immutable state, then batches the pre-restore snapshot, restore receipt and revision-guarded pointer update in one D1 transaction. Repeating the session returns its receipt. A competing edit fails the revision guard. Restored records bypass historical import, cleanup and category migrations on open; explicit category migration remains user initiated. Pre-restore recovery copies are accessible in Settings, with pagination. All endpoints use existing owner identity; photos and staging are never public. Expired upload staging is opportunistically pruned after 24 hours when starting a restoration; saved recovery snapshots/images are retained.

Practical application bounds: 64 MB complete JSON file, 1.5 MB records excluding photos, 1.7 MB backup manifest including index, and 8 MB per encoded image. These are validation/memory budgets, not claimed R2 object limits. D1's 2,000,000-byte row limit is avoided by object pointers; the Worker has 128 MB memory. Each HTTP restore request is bounded before parsing (1.8 MB metadata or 500 KB photo part). Ordinary writes cannot grow image storage beyond the complete-backup budget. Full JSON files are prepared in the client, not assembled in a Worker. The download message deliberately says requested: only the browser knows whether it saved successfully.

CSV exports: purchase summary, purchase lines, refunds and signed category allocations are separate tables. Summary net and allocation event sums reconcile in pennies. Combined-price bundles have blank individual prices. Negative numeric cells remain numeric; formula-like text (including leading whitespace/control characters) is escaped.

Verification: `node --test lib/*.test.mjs` and `npx tsc --noEmit`. The four pre-existing test failures were obsolete column-position, shared-stock-default, reservation-label and shared-category-catalogue expectations; assertions now use named columns and explicitly select the spending catalogue. `tests/backup-api.mjs` runs only against an isolated local preview with local QA records and generated PNG fixtures, never production. Browser QA additionally exercised an 8.7 MB downloaded file through the actual file picker, confirmation and restore UI at desktop and 412px phone width. A local SQLite abort trigger proved that a failing update rolls back the snapshot and receipt as well as current state. Legacy JSON, penny refunds, damaged data, concurrent edits, duplicate requests and pre-restore recovery are covered. No production records were restored during testing.

## Purchase receipts, Compatibility and stock history

Purchase lines can receive New or Used units into an existing item or create a new item. Explicit link-only and expenditure-only choices preserve legacy accounting without replaying historical stock. Stable line identities and receipt deltas make edits idempotent. Reversals require sufficient available units of the original condition; returned-stock receipts cannot be reassigned or deleted. Combined-price bundles retain link-only behaviour and unknown individual prices.

Inventory filters separate Compatibility from reservations and match New/Used against available quantities only. Item History records before/after stock snapshots for new movements, including undo, and is included in complete backups. History is never truncated; existing record-size budgets still apply. No historical movements are invented.

Verification: 52 domain/backup/stock tests passed, plus TypeScript checking. Isolated browser QA received four New motors into an existing mixed-condition item, verified £20 expenditure and six available units, reloaded to confirm persistence, filtered Compatibility, and inspected History at desktop and 412px phone width. No live records were changed.

## Implementation review

See [15 November 2026 review](docs/REVIEW-2026-11-15.md) for verified fixes, coverage, regression checks, performance measurements and deployment limitations.

## Inventory creation with purchase options

Add inventory now offers no purchase, an existing purchase line, or a new purchase in one form. `createInventory` is a single domain command saved through the existing revision-guarded snapshot transaction. Historical links preserve current New/Used counts and do not create receipt metadata. A new purchase derives New and Used receipt lines from the entered quantities and prices; the new inventory starts at zero before those receipts are applied. Both paths undo as a single operation.

Existing purchase selection checks the complete purchase snapshot and selected line identity on the server. Already-received lines and already-linked itemised lines direct users to existing inventory; combined-price bundles retain all prior links and primary return attribution. No schema migration or historical stock replay is required. Duplicate item and purchase identities are rejected, including retries after a lost response. Users can refresh saved data while keeping form values, then review/reselect changed purchases.

Verification for this change: 75 unit/regression tests, TypeScript checking, production build, local API tests for concurrency, duplicate retries, stale selection, failed validation and whole-operation undo. Browser QA exercised all three modes, mixed-condition pricing, historical quantity differences, option switching and cancellation at desktop and in a 412px iframe viewport. Mobile radio sizing was corrected after screenshot inspection. Test records were confined to the isolated preview. Run API checks against a reachable disposable local preview with `FPV_QA_URL=http://127.0.0.1:4173 node tests/inventory-purchase-api.mjs`.
