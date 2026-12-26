# S80: Full Platform Recovery, Audit and Completion Plan

Date: 9 December 2026. Branch `s78/marketplace-first`. Audit by Claude Code, with an independent read-only Codex review (section 10.2).

S80 ends the temporary presentation track. Development resumes on the real platform: NestJS API, PostgreSQL, Better Auth, Marketplace, Manufacturer Studio and Admin. The S79 Vercel deployment is a separate read-only snapshot, and its architecture is **not** carried forward.

This document reports what the repository, databases, running services and test suites show today, not what earlier reports claimed. Every finding cites code, a log or a command result. Logs and screenshots are in `tmp/s80/` (Git-ignored, local only).

---

## 1. Repository and branch status

| Item                  | Verified state                                                                                                                                                                                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development branch    | `s78/marketplace-first` at `eb65749` (S78 M3.1). This matches the last reported checkpoint; there are no newer commits.                                                                                                                                                                      |
| Working tree          | No tracked modifications. Untracked items are owner image originals only: `design/assets/s78/originals/`, `design/assets/s78/demo-logos/originals/`, and 15 PNGs under `design/assets/s78/illustrations/originals/`. They were preserved and not committed (master artwork, large binaries). |
| Presentation worktree | `../assamteamandi-s79` on `s79/vercel-presentation` at `02db6a1`. That is one commit **after** the last reported `3f76621` ("Serve the presentation from Mumbai and keep Vercel files out of git"). The worktree is clean. It was not modified or deleted.                                   |
| Branch relationship   | `merge-base(s78, s79) = eb65749`. S79 is S78 plus 2 commits (26 files, +4,111/−67). S78 contains **none** of them.                                                                                                                                                                           |
| Other local branches  | `main`, `s70/baseline` (`a92bd7c`), `s74/full-platform-ui-ux` (`23259f0`). All are historical.                                                                                                                                                                                               |
| Remote                | **No Git remote is configured.** All history exists only on this machine (see P1-OPS-04).                                                                                                                                                                                                    |
| Stashes               | None.                                                                                                                                                                                                                                                                                        |

### 1.1 Presentation leakage check

- `git ls-files` on S78 contains no `apps/web/src/lib/presentation/`, `proxy.ts`, `vercel.json`, `.vercelignore` or `tsconfig.presentation.json`. No source file under `apps/web/src` references presentation mode. **Result: no S79 code entered the development branch.**
- S78 **does** contain one presentation-era data adapter of its own: `apps/api/src/rates/reference-rate-snapshot.ts`. It serves ten hardcoded third-party prices from the public reference endpoint when `NODE_ENV` and `DEPLOYMENT_ENV` are both `development` and nothing has been published (`reference-rate.service.ts:485-492`). It is environment-gated and expired since 9 December, but it is still a hardcoded data source in the API. It is scheduled for removal (P1-RATE-01).

### 1.2 S79 changes worth carrying over selectively

| S79 change                                                                                                                                                                                                                                         | Verdict                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HomeRates` expired-reference handling (`components/rates/reference-board.tsx`): labels the board "Expired references", links to `?rperiod=past`, adds an expiry note                                                                              | **Carry over (P2-MKT-03), cherry-pick by hand.** It is generic, not presentation-specific. The homepage loader must also request `period=past` when nothing is current. Product decision needed: should an expired board appear on the homepage at all, or should the honest empty state stay? |
| Site-wide `X-Robots-Tag: noindex` header pattern in `next.config.ts`                                                                                                                                                                               | **Reuse the idea for staging** (P1-SEO-02). Staging must be noindexed by header as well as meta.                                                                                                                                                                                               |
| `src/lib/presentation/*`, `marketplace-snapshot.json`, `proxy.ts` 404 gate, hidden Account/Studio links, presentation `ContactOptions` branch, `export-presentation-snapshot.mjs`, `vercel.json`, `.vercelignore`, the `presentation-media` copies | **Do not carry over.** These are presentation-only hardcoded adapters.                                                                                                                                                                                                                         |

---

## 2. Live presentation and domain audit (read-only; nothing was changed)

Checked 9 December 2026, about 07:15 UTC, through public DNS (8.8.8.8) and HTTPS.

| Check                                        | Result                                                                                                                                                                                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assamteamandi.com` A record                 | **216.198.79.1 (Vercel)**. The domain still points at the presentation. The original Hostinger value `2.57.91.91` is **not** restored.                                                                                                                                                      |
| `www`                                        | CNAME to the apex; resolves to 216.198.79.1.                                                                                                                                                                                                                                                |
| Nameservers                                  | `apollo.dns-parking.com`, `athena.dns-parking.com` (Hostinger; unchanged).                                                                                                                                                                                                                  |
| Response                                     | `HTTP 200`, `Server: Vercel`, region `bom1`. Public.                                                                                                                                                                                                                                        |
| Backup URL `assam-tea-mandi-demo.vercel.app` | `HTTP 200`, public.                                                                                                                                                                                                                                                                         |
| Indexing                                     | `X-Robots-Tag: noindex, nofollow` on both hosts; `<meta name="robots" content="noindex, nofollow">`; `robots.txt` = `Disallow: /`. **Correct.**                                                                                                                                             |
| Private routes                               | `/studio` and `/login` return 404. **Correct.**                                                                                                                                                                                                                                             |
| Historical reference prices                  | Homepage: "Rate board · Expired references … 2–8 Dec 2026 · Expired … These references have expired and are shown for the record only, not as current prices." `/rates`: "No reference prices are valid today" plus "See expired references". **Correct; no current price is substituted.** |

**Owner decisions pending (no action taken):**

- whether to keep the presentation public;
- when to restore the `@` A record to `2.57.91.91` (TTL 50 was recorded before S79; S79 recorded TTL 60 at Vercel);
- whether to remove the domain from the Vercel project.

The reference rows' reproduction rights were never confirmed (doc 93, Known limitations). Leaving the presentation public keeps third-party asking prices online, though they are labelled expired.

**Domain naming inconsistency:** `docs/11_DECISIONS.md` (Phase 3 S5) records production as `assammandi.com` with `admin.assammandi.com`, but the owned and live domain is `assamteamandi.com`. The owner must confirm the production hostnames (D-02, P0-OPS-01).

---

## 3. Local environment recovery

| Service             | Status after S80 recovery                                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Desktop      | Was **not running** (the only recovery problem). Started it; no configuration changed.                                                                                                                                                                                          |
| Project PostgreSQL  | `assam-tea-mandi-postgres-1`, postgres:17.7-alpine, `127.0.0.1:5433`, healthy. The unrelated service on 5432 (PID 8592) was not touched.                                                                                                                                        |
| NestJS API          | http://127.0.0.1:4100. `GET /v1/health` returns `{"status":"ok"}`. Unauthenticated `GET /v1/admin/applications` and `GET /v1/me` both return 401.                                                                                                                               |
| Marketplace         | http://127.0.0.1:3100: `/`, `/companies`, `/teas`, `/rates`, `/learn` and `/regions/assam` all return 200.                                                                                                                                                                      |
| Buyer account       | http://127.0.0.1:3100/account. Sign-in as the `buyer` demo role verified.                                                                                                                                                                                                       |
| Manufacturer Studio | http://127.0.0.1:3100/studio. Sign-in as `approved-owner` verified; overview renders.                                                                                                                                                                                           |
| Admin               | http://localhost:3101. Unauthenticated `/dashboard` streams a redirect to `/login`. Sign-in as `admin` verified; the dashboard shows "Administrator grant confirmed by the API".                                                                                                |
| Start command       | `NODE_ENV=development DEPLOYMENT_ENV=development ASSAM_LOCAL_DEMO=enabled pnpm --filter @assam/api demo:local start --confirm=LOCAL_S61B_DEMO`, run after `pnpm build`. It reused the existing provisioned demo; nothing was reprovisioned and no credentials were regenerated. |

**Important qualification.** The 3100/3101/4100 stack is the S61B _local demo harness_, not a production-equivalent runtime:

- `apps/api/scripts/local-ui-demo.ts` replaces email and SMS delivery with offline capture (`offlineDelivery`).
- It stubs the evidence scanner (`storage.scan`, `storage.reviewAvailable`).
- It uses an isolated database, `assam_tea_mandi_s61b_29ee0b7e1d7d6dbf`.

Flows that work here are therefore proven for application logic, not for live delivery or scanning.

### 3.1 Databases (no reset, no reseed, no migration applied)

| Database                                  | Migrations                                                       | Contents                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assam_tea_mandi` (project)               | **19 of 20.** `202612050001_reference_rates` is **not applied**. | 8 organisations (all `APPROVED`, all `isDemo`, 0 verified), 24 approved teas, 8 approved media, **0 users**, 0 admin grants, 0 memberships, 0 contact channels, 0 contact intents, 0 CTA events, 0 wholesale rates, 0 verifications, 0 articles, 0 revisions.   |
| `assam_tea_mandi_s61b_29ee…` (local demo) | 20 of 20                                                         | 10 organisations (9 `APPROVED`, 1 `IN_REVIEW`; 8 fictional demo plus 2 local training businesses), 24 teas, 5 Better Auth users, 4 app users, **1 active admin grant**, 2 memberships, 2 revisions, 0 contact channels, 0 rates, 0 reference rates, 0 articles. |
| `assam_tea_mandi_test_web_b543119fe7`     | n/a                                                              | Leftover disposable database from an earlier interrupted web test run. Left in place; safe to drop with owner approval (P3-OPS-01).                                                                                                                             |

The pending migration on the project database is **purely additive**: 2 enums, 3 tables, indexes, foreign keys and an append-only trigger. It was not applied, because the running stack does not need it and project policy requires a backup and rehearsal first (P1-DB-01).

**Real data:** there are **no real suppliers, no real buyers, no supplier rates, no published articles and no published reference rates** in any database. Every public listing is fictional demo content. It is labelled as such in development and excluded in production (`public-policy.ts:32`, `isDemo: false` when `DEPLOYMENT_ENV=production`).

### 3.2 Environment configuration (key names only; no values read into this report)

`.env` sets the following keys:

- runtime and database: `NODE_ENV`, `DEPLOYMENT_ENV`, ports and URLs, PostgreSQL and `DATABASE_URL`;
- sessions: `AUTH_SESSION_SECRET`, `AUTH_TOKEN_ENCRYPTION_KEY`;
- media: Cloudinary (3 keys);
- SMS: JSK (7 keys, but **no** `JSK_SMS_DLT_ENTITY_ID` and no `JSK_SMS_DLT_TEMPLATE_ID`);
- email: Resend SMTP (7 keys).

**Empty or absent:**

- `ADMIN_SESSION_ENCRYPTION_KEY`, `ADMIN_AUTH_SECRET`, `ADMIN_API_SHARED_KEY` (the demo launcher injects its own);
- `MARKETPLACE_AUTH_PROVIDER` (so the code default applies, which is `supabase`);
- `BETTER_AUTH_SECRET`, `AUTH_PHONE_OTP_KEY`;
- `SELF_HOSTED_LIVE_DELIVERY`;
- all `PRIVATE_EVIDENCE_*` keys;
- `INGRESS_*` and all `SUPABASE_*` keys.

---

## 4. Architecture (as built)

```
                    ┌───────────────────────────── apps/web (Next.js 16, :3100 / :3000) ─────────────────────────────┐
 Guest / Buyer  ──► │ Marketplace (/, /companies, /teas, /rates, /learn, /regions, /categories)                      │
 Manufacturer   ──► │ /account/* (Better Auth via API relay)   /studio/* (tenant workspace)   /contact/continue      │
                    │ /api/account/[...path] same-origin BFF → API (CSRF header + Origin check)                      │
                    └──────────────────────────────────────────────┬──────────────────────────────────────────────────┘
 Administrator  ──► apps/admin (Next.js, :3101, separate host, encrypted host-only cookie, bridge key) ─┐
                                                                                                       ▼
                    ┌──────────────────── apps/api (NestJS, /v1, OpenAPI → packages/contracts) ────────────────────┐
                    │ auth (Better Auth self-hosted + legacy Supabase provider) · me · contact (web + mobile intents)│
                    │ discovery · taxonomy · media · knowledge (public) · rates (supplier + reference)               │
                    │ studio (org, products, contacts, classifications, revision, evidence, media, rates)            │
                    │ admin (applications, changes, media/product/rate reviews, verifications, companies,            │
                    │        knowledge CMS, reference rates + CSV import)                                            │
                    │ Throttler, helmet, trusted-ingress relay, structured problem errors, request-context logs     │
                    └──────────────┬───────────────────────────────┬──────────────────────────────────────────────────┘
                                   ▼                               ▼
                    PostgreSQL 17 (Prisma, 20 migrations)   Cloudinary (public media; private evidence in staging)
                                                            ClamAV (scan, staging/local) · Resend SMTP · JSK SMS (blocked)
```

- **API surface:** 132 route handlers, 117 OpenAPI paths. `pnpm contracts:check` shows no drift. Native clients have bearer-only `mobile-intents` endpoints (`contact.controller.ts:59-102`, documented in `docs/06_API_CONTRACT.md:16`), so the API is reusable by a future Flutter app.
- **Fonts:** five families load in `apps/web/src/app/layout.tsx:2-6`: Outfit, DM Sans, Bricolage Grotesque, Instrument Sans and Fraunces. `AGENTS.md` still names only Outfit and DM Sans, while the owner approved Bricolage and Instrument at S65 Gate 1.1. The documentation is inconsistent (P2-BRAND-01).

---

## 5. Feature inventory and status

Legend: **CV** = complete and verified (automated tests plus a local run); **PF** = implemented but partially functional; **NT** = implemented but not tested; **UI-** = UI exists, backend incomplete; **BE-** = backend exists, UI incomplete; **EXT** = external integration pending; **NI** = not implemented.

### A. Public Marketplace

| Feature                            | Status | Evidence / gap                                                                                                                                                                                                                                                                               |
| ---------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage                           | CV     | `marketplace.spec.ts`; screenshots `tmp/s80/screenshots/*/01`. Mobile LCP is about 3.0–4.1 s against a 2.5 s target (doc 89, doc 93).                                                                                                                                                        |
| Supplier directory                 | CV     | District filter, search, pagination (`marketplace.spec.ts`).                                                                                                                                                                                                                                 |
| Supplier profiles                  | CV     | Standard template only; demo labelling.                                                                                                                                                                                                                                                      |
| Tea catalog and product detail     | CV     | Organisation-scoped slugs and historical-slug redirects (Phase 1).                                                                                                                                                                                                                           |
| Search and filters                 | CV     | PostgreSQL search; filters tested in Chromium and WebKit.                                                                                                                                                                                                                                    |
| Tea comparison                     | PF     | `components/mk/compare.tsx`: up to 3 teas, sessionStorage only, no share link, no server contract (so not usable from Flutter). Acceptable for launch.                                                                                                                                       |
| Wholesale reference rates          | PF     | Board, filters and expiry are tested (`reference-board.spec.ts`). **Production gate closed:** `referenceRatesEnabled()` returns false outside development/test or the staging opt-in (`rate-policy.ts:40-45`). There is no rights-cleared source, and the dev snapshot is still present.     |
| Supplier-published rates           | PF     | List, detail and protected rate enquiry are tested (`public-rates.spec.ts`, `rates.integration-spec.ts`). **Production gate closed** (`rate-policy.ts:19-36`). D-11 is still Open.                                                                                                           |
| Knowledge Hub                      | PF     | Public API, filters, related articles, sitemap (`knowledge-public.spec.ts`). **0 published articles.** `/learn` shows a platform guide labelled "not a published article". Launch content (D-10, sourced guides) is missing.                                                                 |
| Region and category pages          | CV     | `/regions/[slug]`, `/categories/[slug]`.                                                                                                                                                                                                                                                     |
| Contact and enquiry actions        | PF     | The full gated flow (login, purpose, exact restore, explicit confirm) passes in `accounts.spec.ts` and the acceptance journey. **No supplier in any database has an approved contact channel**, so it cannot be exercised on the running demo. The optional enquiry form is deferred (D-08). |
| Navigation and footer              | PF     | Work and are tested. The **footer has no Privacy, Terms, About or Contact links** (screenshot 04).                                                                                                                                                                                           |
| Error and empty states             | CV     | Designed 404/error/global-error pages (S76); state illustrations wired (S78 M2).                                                                                                                                                                                                             |
| Mobile responsiveness              | CV     | S80: 22 captures at 1440 px (Chromium) and 390 px (iPhone WebKit) with 0 overflow, 0 broken images, 1 `h1` each; the S74.1 eight-width matrix passed.                                                                                                                                        |
| SEO and metadata                   | PF     | `robots.ts`, `sitemap.ts` (demo excluded). Development and staging noindex by meta only on public routes (P1-SEO-02). No Lighthouse run and no structured data (P2-SEO-01).                                                                                                                  |
| Image and illustration integration | CV     | S78 M2 assets; "Concept visual" and "Representative image" labels; image-credits page.                                                                                                                                                                                                       |
| Legal pages                        | **NI** | No `/privacy`, `/terms` or cookie notice routes exist (`apps/web/src/app` listing). D-15 specialist review is still Open.                                                                                                                                                                    |
| Development-facing language        | PF     | None found on public routes in the S80 captures. `/design-lab/*` and `/preview/*` still ship in the build; they are gated off in production but remain code to remove before launch (P2-MKT-04).                                                                                             |

### B. Buyer authentication and accounts

| Feature                                     | Status           | Evidence / gap                                                                                                                                                                                                                                                                      |
| ------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth implementation                  | PF               | `auth/self-hosted/*` with 6 tables; registration, email link, phone OTP, login, recovery and logout endpoints (`auth.controller.ts:67-364`). Tested in `self-hosted-auth.integration-spec.ts` and `auth-s2.spec.ts`.                                                                |
| Provider selection                          | **PF**           | `auth.config.ts:31-34`: `MARKETPLACE_AUTH_PROVIDER` **defaults to `supabase`**, and `AuthProvider` is bound to `SupabaseAuthProvider` (`auth.module.ts:22-23`). Better Auth is opt-in only (the demo, tests and acceptance set it). `.env` leaves the variable unset.               |
| Remaining Supabase dependencies             | BE-              | `@supabase/supabase-js` 2.119.0, `supabase.provider.ts`, `identity-policy.ts`, `jwt-verifier.ts`, the `SUPABASE_*` config. All are dead weight once Better Auth is the sole provider (P0-AUTH-01).                                                                                  |
| Registration (name, email, phone, password) | CV (logic)       | Tests pass. Live delivery is blocked (below).                                                                                                                                                                                                                                       |
| Email verification                          | **EXT**          | Resend SMTP adapter verified locally. The owner confirmed one live inbox receipt in staging email-only mode (Auth Live Delivery S5). **Production delivery path does not exist:** `liveDelivery()` returns `null` unless `DEPLOYMENT_ENV === 'staging'` (`live-delivery.ts:28-32`). |
| Mandatory phone verification / SMS OTP      | **EXT, blocked** | `const jskContract = null` (`live-delivery.ts:15`), so `jskSmsDelivery()` can never be built. JSK response semantics and DLT entity and template mapping are unverified (Auth Live Delivery S2/S3). `JSK_SMS_DLT_*` are not set. There is no fallback provider.                     |
| Login and logout                            | CV (logic)       | Opaque HttpOnly session; `__Host-atm_sid` in production; 30 min idle and 8 h absolute (`auth.config.ts:44-50`).                                                                                                                                                                     |
| Password recovery                           | CV (logic) / EXT | `/account/recovery`, `/account/reset-password`; `recovery/request` and `recovery/confirm`. Depends on email delivery.                                                                                                                                                               |
| Session security, CSRF                      | CV               | Double-submit `x-csrf-token` plus exact `Origin` check (`auth.guards.ts:132-136`); `auth-security.spec.ts`.                                                                                                                                                                         |
| Rate limiting                               | CV               | `@nestjs/throttler` global guard (`app.module.ts:19`); auth limited to 20/min per client (trusted-ingress client identity).                                                                                                                                                         |
| Buyer dashboard                             | CV               | Screenshot 05: 3-step setup, contact eligibility, privacy note.                                                                                                                                                                                                                     |
| Account settings                            | PF               | Name edit and professional profile only. **Not implemented:** change email, change phone (with re-verification), change password while signed in, delete account or data export, session list (P1-BUY-02).                                                                          |
| Supplier contact access and purpose         | CV               | Purpose required before first contact; company and city optional; exact selection restored after auth (`accounts.spec.ts:…restores supplier, tea and channel`).                                                                                                                     |
| Contact click tracking                      | BE-              | `CTAEvent` upsert on resolve (`contact.service.ts:336`). **No UI or API to read it:** no supplier analytics in Studio, no Admin analytics (P1-STU-05, P1-ADM-04).                                                                                                                   |
| Contact history ("recently contacted")      | NI               | Listed in the decisions backlog; no model or UI.                                                                                                                                                                                                                                    |
| Account identity reconciliation             | PF               | `link-existing-account.ts` and the `link-auth-account.ts` script map legacy `AppUser` to Better Auth users. It is an operator script with no self-service; adequate while there are 0 real users.                                                                                   |

### C. Manufacturer Studio

All rows have UI, API, DB model and automated tests unless stated otherwise (`apps/web/test/studio-*.spec.ts`, `rates.integration-spec.ts`, acceptance journey).

| Feature                                                               | Status | Evidence / gap                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registration and onboarding                                           | CV     | A dual-verified buyer creates a private draft and becomes OWNER (Phase 3 S1). In production this depends on SMS (P0-AUTH-02).                                                                                                                                     |
| Company ownership and permissions                                     | PF     | OWNER membership enforced in services (composite key). The `EDITOR` role exists in the enum and DTO, but there is **no invite or team-management flow** (P1-STU-03).                                                                                              |
| Business profile editor                                               | CV     | Draft and rejected edits; approved changes go through `OrganizationRevision` (D-09).                                                                                                                                                                              |
| Logo, cover, gallery, product images                                  | PF     | Media manager, ordering, primary photo and admin media review. Public media uses Cloudinary in production. **Live Cloudinary acceptance for public media in staging is pending** (tracker, Phase 3).                                                              |
| Tea catalog management and specifications                             | CV     | Create, edit, submit and archive with independent product review.                                                                                                                                                                                                 |
| Brochure uploads                                                      | PF     | `brochureRelease()` returns `null` in production (`brochure-policy.ts:14-30`). Staging requires Cloudinary plus a ClamAV path and database.                                                                                                                       |
| Rate management                                                       | PF     | Drafts, submissions, admin moderation and expiry. Closed in production (`rate-policy.ts`).                                                                                                                                                                        |
| Business verification and evidence                                    | PF     | Cases, evidence, approve, revoke and expiry. **Production evidence storage is closed:** `stagingKey()` only permits `staging` (`private-evidence.store.ts:111-121`). With no production path, **no real supplier can be published** (D-05 needs evidence review). |
| Drafts, revision history, submit, approve/reject, correction requests | CV     | Revisions keep the approved version live (D-09); reasons shown in Studio (`studio-review.spec.ts`, `studio-change-review.spec.ts`).                                                                                                                               |
| Published profile updates                                             | CV     | Revision workflow.                                                                                                                                                                                                                                                |
| Notifications                                                         | **NI** | No notification model, email or in-app notice anywhere (`grep notification` = 0 files). Suppliers must poll Studio to learn of decisions (P1-NOT-01).                                                                                                             |
| Dashboard statistics                                                  | PF     | Overview shows real counts (teas, live contacts, status). **No contact-click analytics** even though `CTAEvent` exists.                                                                                                                                           |
| Account settings (Studio)                                             | NI     | Shares the buyer account page; there are no business-level settings beyond the profile.                                                                                                                                                                           |
| Quotas (D-06)                                                         | NI     | No product or media quota enforcement; D-06 is Open.                                                                                                                                                                                                              |

### D. Admin application

| Feature                                   | Status     | Evidence / gap                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Secure login, explicit authorisation      | CV (logic) | Better Auth on a separate host; `AdminAccess` grant checked per request; audited grant, revoke and suspend (`admin-grant.integration-spec.ts`). **Production login is impossible:** `AdminAuthService` uses `liveDelivery('admin')`, which is `null` outside staging (`admin-auth.service.ts:18,138`). |
| Dashboard statistics                      | CV         | Live queue counts (screenshot 08).                                                                                                                                                                                                                                                                     |
| Manufacturer management                   | CV         | List, detail, audited suspend and reactivate (`company-lifecycle.spec.ts`).                                                                                                                                                                                                                            |
| Publication approvals and evidence review | CV         | Application queue, protected evidence view, decisions (acceptance journey).                                                                                                                                                                                                                            |
| Business verification                     | CV         | `verification.spec.ts`.                                                                                                                                                                                                                                                                                |
| Tea catalog moderation                    | CV         | `product-review.spec.ts`.                                                                                                                                                                                                                                                                              |
| Revision comparison, correction requests  | CV         | Current-versus-proposed panels (S71).                                                                                                                                                                                                                                                                  |
| Media review                              | CV         | Protected previews.                                                                                                                                                                                                                                                                                    |
| Supplier rate moderation                  | CV         | `rate-review.spec.ts`.                                                                                                                                                                                                                                                                                 |
| Reference rate management and CSV import  | CV         | `reference-rates.spec.ts`, `reference-rates.integration-spec.ts`. **No rights-cleared source**, so nothing has been imported.                                                                                                                                                                          |
| Knowledge Hub CMS                         | CV         | Versioned articles, taxonomy, independent publish (`knowledge.spec.ts`).                                                                                                                                                                                                                               |
| Buyer and user management                 | **NI**     | Sidebar shows "Users · Later". No API.                                                                                                                                                                                                                                                                 |
| Audit log viewer                          | **BE-**    | `AdminGrantEvent`, `CompanyLifecycleEvent`, `ReferenceRateEvent`, review histories and structured logs exist. Sidebar shows "Audit Logs · Later". No API or UI.                                                                                                                                        |
| Contact analytics                         | **BE-**    | `CTAEvent` data exists; no API or UI.                                                                                                                                                                                                                                                                  |
| Region and catalog taxonomy management    | NI         | Tea types, grades, regions and roles are seed-only. Only the Knowledge taxonomy is editable.                                                                                                                                                                                                           |
| System settings                           | NI         | "Settings · Later".                                                                                                                                                                                                                                                                                    |
| Admin provisioning                        | PF         | Operator CLI (`provision-admin.ts`, `admin-grant.ts`). Adequate for launch; document a runbook.                                                                                                                                                                                                        |

### E. External services

| Service                        | Readiness                                                                                                                                                   | Owner must provide                                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth                    | Library pinned 1.7.28; code complete for staging. Not the default provider.                                                                                 | Production `BETTER_AUTH_SECRET`, `AUTH_PHONE_OTP_KEY`, session keys (generated at deploy, never committed).                                                                        |
| PostgreSQL                     | Local Docker only. No managed production database chosen. The Supabase-managed PostgreSQL preference (D-04) predates the Better Auth move.                  | Production host choice, `DATABASE_URL`, `DIRECT_DATABASE_URL`, backup policy.                                                                                                      |
| SMTP (Resend)                  | Adapter verified; one live inbox receipt (staging, single recipient).                                                                                       | Verified sending domain on `assamteamandi.com` (SPF/DKIM/DMARC; there are currently **no TXT or MX records** at the apex), production SMTP credentials.                            |
| SMS / DLT (JSK)                | **Blocked.** Contract constant is `null`; response semantics unverified; DLT IDs not configured. The tracker records a JSK key mismatch with predictX.      | DLT entity ID, header, approved OTP template ID and text, a confirmed JSK response sample, an authorised test handset. Alternatively, approve a different DLT-registered provider. |
| Cloudinary                     | Public media adapter done; private authenticated retrieval proven with fixtures.                                                                            | Production account or plan decision, separate staging and production folders or keys.                                                                                              |
| Private evidence storage       | Staging-only path (Cloudinary authenticated plus AES key). **No production path.**                                                                          | Approval to run it in production with a separate `PRIVATE_EVIDENCE_ENCRYPTION_KEY`.                                                                                                |
| Upload validation and scanning | Magic-byte and size validation (`media.validation.ts`); ClamAV integration proven (EICAR detected).                                                         | A host with `clamscan` and signature updates (freshclam), or an approved scanning service.                                                                                         |
| Monitoring                     | **None.** Structured JSON logs only; no error tracker, uptime check or alerting.                                                                            | Choice of a low-cost error tracker and uptime monitor (approval needed; may be paid).                                                                                              |
| Backup and recovery            | Manual `pg_dump` custom-format backups used before migrations. No scheduled backups and no tested production restore runbook.                               | Backup storage location and retention.                                                                                                                                             |
| Production environment         | `deploy/auth-staging` (nginx plus compose template plus preflight `check.mjs`) exists for staging. No production template, CI deploy or secrets management. | Hosting choice for API, web and admin (the existing Hostinger VPS at 2.57.91.91 or another), DNS names, TLS.                                                                       |

---

## 6. Known defects

| ID     | Defect                                                                                                                                                                                                                                                                | Evidence                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| DEF-01 | `pnpm lint` fails with 772 errors, all in vendored `.agents/skills/impeccable/*` scripts (5 files) and `design/assets/s78/prep-images.cjs`. App source lints clean (`eslint apps packages scripts` exits 0). **CI (`.github/workflows/ci.yml:44`) would fail.**       | `tmp/s80/logs/lint.log`, `lint-scoped.log`              |
| DEF-02 | `pnpm format:check` fails on 80 files: 76 in `.agents/`, 3 in `design/assets/s78/`, and **1 app file, `packages/config/ui-theme.css`**. CI line 43 would fail.                                                                                                        | `tmp/s80/logs/format.log`                               |
| DEF-03 | API integration suites time out in `beforeAll` (Jest default 5 s) when run as a full serial suite on a loaded machine: 16 failures in `admin-grant`, `rates`, `knowledge`. Rerun alone: 27/27 pass. The hooks perform Better Auth sign-up (scrypt) and app bootstrap. | `tmp/s80/logs/integration.log`, `integration-rerun.log` |
| DEF-04 | Project DB `assam_tea_mandi` is one migration behind the schema (`202612050001_reference_rates`). The ordinary dev API on :4000 against this DB would error on reference-rate routes.                                                                                 | `_prisma_migrations` query                              |
| DEF-05 | `pnpm db:status` exits 1 because of DEF-04.                                                                                                                                                                                                                           | `pnpm db:status`                                        |
| DEF-06 | Mobile LCP 3.0–4.1 s against a 2.5 s target.                                                                                                                                                                                                                          | doc 89, doc 93                                          |
| DEF-07 | `AGENTS.md` brand fonts (Outfit/DM Sans) disagree with the shipped and approved fonts, and five font families load.                                                                                                                                                   | `layout.tsx:2-6`                                        |
| DEF-08 | Decisions doc names `assammandi.com`; the live domain is `assamteamandi.com`.                                                                                                                                                                                         | `docs/11_DECISIONS.md` Phase 3 S5                       |
| DEF-09 | One intermittent acceptance failure has not been root-caused (S74.1). It did not recur in S80 (2+2 passed).                                                                                                                                                           | tracker S74.1                                           |

---

## 7. Current test baseline (9 December 2026, commit `eb65749`)

| Suite                                                           | Command                                                                     | Result                                                                                                                       |
| --------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                                                      | `pnpm typecheck`                                                            | **Pass** (all packages)                                                                                                      |
| OpenAPI contracts                                               | `pnpm contracts:check`                                                      | **Pass** (no drift)                                                                                                          |
| Lint (repo-wide, CI form)                                       | `pnpm lint`                                                                 | **Fail**: 772 errors, all outside app source (DEF-01)                                                                        |
| Lint (app source)                                               | `eslint apps packages scripts --max-warnings 0`                             | **Pass**                                                                                                                     |
| Format (repo-wide, CI form)                                     | `pnpm format:check`                                                         | **Fail**: 80 files, 1 in app source (DEF-02)                                                                                 |
| Production builds                                               | `pnpm build` (contracts, config, api, web, admin)                           | **Pass**                                                                                                                     |
| API unit                                                        | `pnpm --filter @assam/api test`                                             | **104 passed / 0 failed / 0 skipped** (12 suites)                                                                            |
| API integration (full serial run)                               | `pnpm --filter @assam/api test:integration`                                 | **86 passed / 16 failed / 0 skipped** (12 suites; all failures are `beforeAll` timeouts, DEF-03)                             |
| API integration (failed suites rerun alone)                     | `… test:integration test/admin-grant test/rates.integration test/knowledge` | **27 passed / 0 failed**                                                                                                     |
| Marketplace, Studio and auth browser (Chromium + iPhone WebKit) | `pnpm --filter @assam/api test:web`                                         | **98 passed / 0 failed / 0 skipped** (10.6 min)                                                                              |
| Admin browser (Chromium + WebKit)                               | `apps/admin: playwright test`                                               | **22 passed / 0 failed / 2 skipped** (trusted-ingress edge-identity test, skipped by design)                                 |
| Cross-application acceptance journey                            | `pnpm --filter @assam/api test:acceptance`                                  | **2 passed + 2 passed** (Chromium, WebKit; buyer verification → Studio submission → Admin approvals → publication → contact) |
| S80 screenshots                                                 | `node tmp/s80/shots.cjs desktop / mobile`                                   | 22/22 captured; 0 overflow; 0 broken images; 1 `h1` per page                                                                 |

Authentication and manufacturer-workflow tests are part of the integration, web and acceptance suites above. There is no separate runner.

**Not run:** Lighthouse, a screen-reader (NVDA/JAWS) pass, load testing, live email/SMS, live scanning, and any staging or production environment.

**Screenshots** (`tmp/s80/screenshots/{desktop,mobile}/`):

- 01 home, 02 supplier directory, 03 tea catalog, 04 wholesale rates;
- 05 buyer account;
- 06 Studio businesses, 07 Studio overview;
- 08 Admin dashboard, 09 review queue, 10 reference-rate management, 11 supplier-rate reviews.

---

## 8. Security findings

| ID     | Severity              | Finding                                                                                                                                                                                                                                                                          | Evidence                                                      |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| SEC-01 | High (launch blocker) | The default marketplace auth provider is the legacy Supabase path. A production deployment that forgets `MARKETPLACE_AUTH_PROVIDER=better-auth` would silently use an unconfigured, abandoned provider. Make Better Auth the only path and fail closed.                          | `auth.config.ts:31-34`, `auth.module.ts:22-23`                |
| SEC-02 | High (launch blocker) | There is no production-grade delivery or evidence path. Today this fails **closed** (secure, but non-functional). The fix must add production configuration without weakening the staging guards: HTTPS-only URLs, key separation, recipient limits removed only for production. | `live-delivery.ts:28-57`, `private-evidence.store.ts:111-121` |
| SEC-03 | Medium                | No monitoring or alerting, so a security event or outage would go unnoticed.                                                                                                                                                                                                     | §5E                                                           |
| SEC-04 | Medium                | No scheduled backups or tested production restore.                                                                                                                                                                                                                               | §5E                                                           |
| SEC-05 | Medium                | Only the private routes and the presentation send `X-Robots-Tag`. Staging needs a site-wide noindex header so demo listings are never indexed.                                                                                                                                   | `apps/web/next.config.ts` (S78)                               |
| SEC-06 | Low                   | The dev-gated hardcoded reference snapshot is still in the API.                                                                                                                                                                                                                  | `reference-rate-snapshot.ts`                                  |
| SEC-07 | Low                   | The demo-only `/design-lab` and `/preview` routes ship in the production bundle (gated off at runtime).                                                                                                                                                                          | `apps/web/src/app/design-lab`, `preview`                      |
| SEC-08 | Info                  | Verified good:                                                                                                                                                                                                                                                                   | tests listed in §7                                            |

SEC-08 details (verified good):

- CSRF double-submit with an exact `Origin` check;
- opaque HttpOnly sessions, `__Host-` cookie in production, idle and absolute expiry;
- global throttling, trusted-ingress client identity;
- helmet;
- admin grant re-checked per request, with audited grant, revoke and suspend;
- tenant membership enforced in services;
- private evidence encrypted at rest, with protected admin previews;
- contact destinations encrypted and never shown in Studio;
- no buyer details sent to suppliers on CTA;
- structured errors;
- no secrets in logs, per the existing tests (`auth-security.spec.ts`, `public-policy.spec.ts`).

---

## 9. Completion requirements by area

### 9.1 Marketplace

1. Legal pages: Privacy Policy, Terms of Use, and a cookie/storage notice. The compare feature uses sessionStorage. The text needs specialist review (D-15). Add footer links.
2. Reference rates: only a rights-cleared source, or Admin-entered prices the platform is allowed to publish. Remove the dev snapshot. Open the production gate for reference rates **only** after an owner decision.
3. Knowledge Hub launch set: at least 5 original, source-checked guides published through the CMS, with two-person review.
4. Real suppliers: a curated launch cohort (D-14) onboarded through Studio. No invented data.
5. SEO: site-wide noindex for staging; canonical hosts on `assamteamandi.com`; structured data (Organization, Product without offers); Lighthouse at least 90 for SEO and Accessibility on key routes.
6. Performance: mobile LCP 2.5 s or less on `/`, `/companies`, `/teas` and `/rates` (font subset reduction, hero derivative sizes).

### 9.2 Buyer authentication

1. Better Auth is the only marketplace provider. Remove the Supabase provider, package and config, with a migration note.
2. Production delivery mode: email through Resend on a verified domain, and SMS through a DLT-compliant provider with a confirmed contract. Both must pass a production preflight (an extension of `deploy/auth-staging/check.mjs`).
3. Account settings: change password; change phone and email with re-verification; sign out other sessions; delete-account request with a documented retention period.
4. Notification emails for security events: password changed, phone changed.

### 9.3 Manufacturer Studio

1. A production evidence storage and scanning path. Without it, no real supplier can be published.
2. Production enablement of brochures and supplier rates after an owner decision on D-11 and D-12.
3. Decision notifications by email (application, product, media, rate and verification outcomes; correction requests).
4. Contact-click analytics per business: counts by channel and period. These are clicks only, never messages or sales.
5. Team access: OWNER invites an EDITOR by email, with removal and audit. Optional for launch (P1 if the pilot needs it).
6. Quotas (D-06) once the owner sets limits.

### 9.4 Admin

1. A production login path (shares 9.2.2 email delivery).
2. Users: search buyers and owners, view status (no secrets), suspend or reactivate an account (audited), view a business's memberships.
3. An audit-log viewer over the existing event tables and review histories, read-only and filterable.
4. Contact analytics: CTA clicks by company, channel and period.
5. Catalog taxonomy management (tea types, grades, regions), with slug safety.
6. A settings page only where needed (for example the release toggles currently held in environment variables); otherwise remove the placeholder.

### 9.5 Production deployment

1. Owner-approved hosting and the hostnames `assamteamandi.com` and `admin.assamteamandi.com` (DEF-08).
2. Managed PostgreSQL with PITR or daily backups and a tested restore runbook.
3. Production compose or platform templates for the API, web and admin behind HTTPS, with a trusted-ingress edge and secrets management.
4. Error tracking, uptime monitoring and log retention with redaction.
5. Fix CI (DEF-01, DEF-02), add a Git remote, and use a protected `main`.
6. Staging environment first; the full acceptance journey against live staging; owner sign-off; then DNS cut-over from the presentation (owner action).

---

## 10. Implementation backlog

Each task names its evidence. Priority meanings:

- **P0:** blocks core functionality in any real environment.
- **P1:** required before public launch.
- **P2:** important usability and visual work.
- **P3:** after launch.

### P0: Blocking core functionality

| ID         | Task                                                                                                                                                                                                                                                                                                                                                                              | Evidence                                                                                                                     | Acceptance                                                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-AUTH-01 | Make Better Auth the sole marketplace provider: default `better-auth`, remove `SupabaseAuthProvider`, `@supabase/supabase-js`, `SUPABASE_*` config and the provider switch. Update `.env.example` and docs. Record a decision superseding D-04.                                                                                                                                   | `auth.config.ts:31-34`; `auth.module.ts:22-23`; `package.json`                                                               | Unit, integration, web and acceptance suites green with no `MARKETPLACE_AUTH_PROVIDER` set; `grep -ri supabase apps/*/src` returns only historical docs.             |
| P0-AUTH-02 | Production delivery mode: allow `liveDelivery()` for `DEPLOYMENT_ENV=production` with the same guards (HTTPS, key separation), no recipient allow-list in production, and a startup preflight that fails fast if config is incomplete.                                                                                                                                            | `live-delivery.ts:28-57`; `admin-auth.service.ts:18,138`                                                                     | Integration tests for the production gate (config missing → 503 with no partial send; complete → adapters built); staging still single-recipient; no secrets logged. |
| P0-AUTH-03 | SMS provider contract: obtain the DLT entity, header and template IDs and a JSK response sample (owner). Implement the `JskSubmissionContract` from evidence, or switch to an approved DLT provider.                                                                                                                                                                              | `live-delivery.ts:15`; Auth Live Delivery S2/S3 docs                                                                         | One authorised live OTP delivered and verified in staging; failure semantics tested; daily budget enforced (`SMS_DAILY_BUDGET`).                                     |
| P0-EVD-01  | Production private-evidence path: allow `production` in `PrivateEvidenceStore.stagingKey()` and the scanner with a separate key, Cloudinary authenticated delivery and ClamAV, keeping fail-closed behaviour.                                                                                                                                                                     | `private-evidence.store.ts:111-135`                                                                                          | Evidence upload, scan, review and revoke pass in staging with real ClamAV and Cloudinary; EICAR is rejected; unsigned URL is denied.                                 |
| P0-OPS-01  | Owner decisions that gate the work: production hostnames (D-02/DEF-08), hosting target, managed PostgreSQL, SMS provider. Record them in `docs/11_DECISIONS.md`.                                                                                                                                                                                                                  | §5E; DEF-08                                                                                                                  | Decisions recorded with approver and date.                                                                                                                           |
| P0-OPS-02  | Fix CI so it can gate merges: add `.agents/**` and `design/**` to the ESLint ignores and `.prettierignore`, format `packages/config/ui-theme.css`, and set the integration `testTimeout` and hook timeouts (for example 30 s).                                                                                                                                                    | DEF-01/02/03; `ci.yml:43-44`                                                                                                 | `pnpm lint`, `pnpm format:check` and the full `pnpm test:integration` pass in one run, twice consecutively.                                                          |
| P0-TAX-01  | Production taxonomy initializer: an idempotent, reviewed script or migration for business roles, regions, tea types, grades and processing methods, with no demo text and no suppliers. Today only the demo seed creates taxonomy, and it refuses production. Studio needs an active region at creation and active roles and tea types at submission. (Codex finding; confirmed.) | `scripts/seed-demo.ts:8-14`; `studio.service.ts:79`; `studio-evidence.service.ts:298`; no taxonomy `INSERT` in any migration | From an empty DB: migrate, then initialise, then a buyer creates a business, submits, and an admin approves. Rerunning is a no-op.                                   |

### P1: Required before launch

| ID          | Task                                                                                                                                                                                                             | Evidence                                                                          | Acceptance                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| P1-DB-01    | Back up `assam_tea_mandi`, rehearse, then apply `202612050001_reference_rates` (additive).                                                                                                                       | DEF-04/05                                                                         | `pnpm db:status` clean; pre-existing table fingerprints unchanged.                                                      |
| P1-RATE-01  | Remove `reference-rate-snapshot.ts` and its service branch and spec; the empty state remains.                                                                                                                    | §1.1; `reference-rate.service.ts:485-492`                                         | `reference-snapshot.spec.ts` removed; board shows the empty state; no `snapshot` field in the contract.                 |
| P1-RATE-02  | Owner decisions D-11 (who publishes supplier price) and D-12 (expiry); then a production enable switch for supplier rates, brochures and reference rates replacing the staging-only checks.                      | `rate-policy.ts:19-45`; `brochure-policy.ts:14-30`                                | Tests for production on and off; expired quotes never current.                                                          |
| P1-LEGAL-01 | Privacy, Terms and cookie/storage pages with footer links; text from specialist review (D-15).                                                                                                                   | §5A                                                                               | Routes render at all six widths; links present on every layout; owner sign-off on text.                                 |
| P1-BUY-02   | Account settings: change password; change email and phone with re-verification; sign out other sessions; deletion request with documented retention.                                                             | §5B                                                                               | API plus integration tests; UI with keyboard and 320 px checks; audit events.                                           |
| P1-NOT-01   | Transactional email notifications for Studio decisions and correction requests, plus account-security events. Uses existing Resend delivery; no new provider.                                                    | `grep notification` = 0                                                           | Each decision type sends exactly one email to the business owner(s); no buyer data in it; tests with captured delivery. |
| P1-STU-03   | Team access (OWNER invites and removes EDITOR) if the pilot cohort needs it; otherwise move to P3 with an owner decision.                                                                                        | `OrganizationMemberRole { OWNER EDITOR }`                                         | Invite, accept, remove; EDITOR cannot submit evidence or change contacts (owner-only); cross-tenant denied.             |
| P1-STU-05   | Studio contact-click analytics (by channel and period, clicks only).                                                                                                                                             | `contact.service.ts:336` (`CTAEvent`)                                             | Owner sees own counts only; wording says "clicks".                                                                      |
| P1-ADM-01   | Admin Users: search and view accounts; audited suspend and reactivate; memberships.                                                                                                                              | Sidebar "Users · Later"                                                           | RBAC tests; no password hashes, OTPs or evidence exposed.                                                               |
| P1-ADM-02   | Admin audit-log viewer (read-only) over `AdminGrantEvent`, `CompanyLifecycleEvent`, `ReferenceRateEvent` and review histories.                                                                                   | Sidebar "Audit Logs · Later"                                                      | Filter by actor, entity and date; paginated; admin-only.                                                                |
| P1-ADM-04   | Admin contact analytics.                                                                                                                                                                                         | `CTAEvent`                                                                        | Aggregates only; no buyer identities listed.                                                                            |
| P1-ADM-05   | Remove or implement the "Settings · Later" placeholder.                                                                                                                                                          | Screenshot 08                                                                     | No dead navigation.                                                                                                     |
| P1-CNT-01   | Knowledge Hub launch content: at least 5 original, source-checked guides, through the CMS with independent approval.                                                                                             | 0 articles in all DBs                                                             | Published; sources cited; no copied competitor text.                                                                    |
| P1-SUP-01   | Curated real supplier cohort onboarding (D-14) through Studio, with evidence review. Demo data stays excluded in production.                                                                                     | §3.1                                                                              | At least N real approved suppliers (owner sets N) with at least one approved contact channel each.                      |
| P1-SEO-02   | Site-wide `X-Robots-Tag: noindex` for development and staging (reuse the S79 pattern); canonical URLs on the production host.                                                                                    | SEC-05                                                                            | Header present on every staging response; absent in production.                                                         |
| P1-OPS-03   | Production infrastructure templates (API, web, admin, edge, compose or platform), secrets handling, scheduled backups plus restore drill, error tracking and uptime monitoring.                                  | §5E; `deploy/auth-staging`                                                        | Restore drill recorded; alert fires on a synthetic error; runbook in `docs/10_OPERATIONS.md`.                           |
| P1-OPS-04   | Add a private Git remote (owner) and push only with approval.                                                                                                                                                    | §1                                                                                | Remote configured; CI runs on push.                                                                                     |
| P1-QA-01    | Phase 6 launch QA on staging: full acceptance journey live, accessibility (NVDA pass), Lighthouse, cross-tenant and RBAC sweep, privacy review.                                                                  | `plans/06_LAUNCH.md`                                                              | All gates in `docs/09_ACCEPTANCE_CRITERIA.md` recorded with evidence.                                                   |
| P1-STU-06   | Close the classification/submission race: update the organisation conditionally (`updateMany where status in DRAFT,REJECTED`) or lock the row (`SELECT … FOR UPDATE`), and test both orders. (Codex, plausible.) | `studio.service.ts:480-500`; `studio-evidence.service.ts:385`                     | A concurrent classification save during submit either fails with 409 or leaves the company `IN_REVIEW`.                 |
| P1-CON-02   | Per-tab contact continuation: carry the intent ID through signup, sign-in and verification instead of one session-wide value. (Codex.)                                                                           | `contact.service.ts:128`; `account-api.ts:11`                                     | Two tabs with different suppliers each resume their own selection.                                                      |
| P1-MOD-01   | Audited admin takedown of a single live quote, and owner disable of a single contact channel; both invalidate open intents. (Codex.)                                                                             | `rate-review.service.ts:177`; `studio.controller.ts:171`; `studio.service.ts:345` | Takedown hides the quote immediately; intents become stale; audit event recorded.                                       |
| P1-RATE-03  | Align the CSV import size limits (UI and DTO 300,000 against the Nest default 100 kB JSON body), and return a 409 for concurrent duplicate imports. (Codex; body limit confirmed: `main.ts` sets none.)          | `reference-rate.dto.ts:330`; `reference-rate.service.ts:953`                      | A 290 kB CSV imports; a duplicate concurrent import returns a predictable conflict.                                     |
| P1-MED-01   | Strip EXIF/GPS from public images (re-encode or a Cloudinary strip transform). (Codex; output unverified.)                                                                                                       | `studio-media.service.ts:209`; `cloudinary-media.storage.ts:137`                  | A test upload with GPS EXIF is delivered without metadata.                                                              |
| P1-OPS-05   | Session retention: scheduled pruning of expired `SelfHostedSession` and `WebSession` rows, which hold name, email and phone; a readiness endpoint that checks the DB; documented retention. (Codex.)             | `session-infrastructure.ts:11,43`; `health.controller.ts:10`                      | Expired sessions pruned within 24 h; `/v1/health/ready` fails when the DB is down.                                      |
| P1-CNT-02   | Knowledge Hub byline: add the approved author or team display name to the public DTO and page. (Codex.)                                                                                                          | `public-knowledge.dto.ts:43`; `docs/09_ACCEPTANCE_CRITERIA.md:44`                 | The byline renders on article detail; the contract is updated.                                                          |

### P2: Important visual and usability improvements

| ID          | Task                                                                                                             | Evidence                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------ |
| P2-PERF-01  | Mobile LCP at most 2.5 s: drop unused font families, subset fonts, tune hero derivatives.                        | DEF-06; `layout.tsx:2-6` |
| P2-BRAND-01 | Reconcile `AGENTS.md` and `docs/13_BRAND_DESIGN.md` with the approved type system; owner confirms.               | DEF-07                   |
| P2-MKT-03   | Port the S79 `HomeRates` expired-reference handling (decision first).                                            | §1.2                     |
| P2-MKT-04   | Remove `/design-lab/*` and `/preview/*` from the production app (move to a separate dev-only package or delete). | SEC-07                   |
| P2-SEO-01   | Structured data (Organization, Product with no offers/price).                                                    | §5A                      |
| P2-ADM-06   | Catalog taxonomy management in Admin.                                                                            | §5D                      |
| P2-MKT-05   | Shareable compare link (query string) and an API-side compare for Flutter parity.                                | `mk/compare.tsx`         |

### P3: Post-launch

- Bookmarks and recently viewed.
- Buyer contact history.
- Optional enquiry form (D-08).
- Premium and sponsored listings (D-13).
- Quotas (D-06).
- Search engine upgrade if evidence demands it.
- Flutter app.
- Drop the leftover `assam_tea_mandi_test_web_*` database (P3-OPS-01).

### 10.1 Implementation order and dependencies

```
S81  Platform hardening (local, no external services)
     P0-OPS-02 CI green → P0-TAX-01 production taxonomy → P0-AUTH-01 Better Auth sole provider → P1-DB-01 migration → P1-RATE-01 snapshot removal
     → P0-AUTH-02 production delivery mode (code + tests, fail-closed) → P0-EVD-01 production evidence path (code + tests)
S82  Account and workflow completion (local)
     P1-BUY-02 account settings → P1-NOT-01 notifications → P1-STU-05 + P1-ADM-04 analytics
     → P1-ADM-01 users → P1-ADM-02 audit logs → P1-ADM-05 → (P1-STU-03 if pilot needs teams)
S83  Content, legal and decisions (owner-dependent; can run in parallel with S82)
     P0-OPS-01 decisions → P1-RATE-02 D-11/D-12 → P1-LEGAL-01 → P1-CNT-01 → P0-AUTH-03 SMS contract evidence
S84  Staging (needs owner approval for hosting and credentials)
     P1-OPS-03 infra + backups + monitoring → P1-SEO-02 → deploy staging → live email/SMS/evidence acceptance
S85  Launch QA and cohort
     P1-SUP-01 real suppliers → P1-QA-01 → P2 performance/visual polish → owner sign-off → DNS cut-over (owner)
```

### 10.2 Codex independent review

See the reconciled findings appended below (section 12).

---

## 11. Phase acceptance criteria

| Phase | Done when                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S81   | `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm contracts:check`, `pnpm build` and **all** test suites pass in one clean run. No Supabase code or dependency remains. A fresh database can be initialised with production taxonomy and complete onboarding. Production delivery and evidence modes are implemented behind fail-closed preflights with tests. The project DB is on 20/20 migrations after backup. The snapshot adapter is removed. |
| S82   | Account settings, notifications, analytics, Admin users and audit-log screens: each has API + DTO validation + OpenAPI + integration tests + browser tests at 320/360/375/390/430/desktop + keyboard checks. No "Later" placeholders remain in Admin navigation. No buyer contact data reaches suppliers.                                                                                                                                                   |
| S83   | D-02, D-06, D-11, D-12 and D-15 are recorded in decisions. Legal pages are live in the app with approved text. At least 5 approved Knowledge Hub guides exist. The SMS provider contract is evidenced by one authorised delivery.                                                                                                                                                                                                                           |
| S84   | Staging runs on HTTPS with noindex, a trusted-ingress edge, managed PostgreSQL, scheduled backups with one restore drill, error tracking and uptime alerting. The live acceptance journey (register → email → SMS OTP → purpose → contact; supplier apply → evidence scan → admin approve → publish) passes on staging.                                                                                                                                     |
| S85   | The real supplier cohort is approved. NVDA and Lighthouse passes are recorded. RBAC and cross-tenant sweeps pass. The owner signs off production. DNS moves only by owner action.                                                                                                                                                                                                                                                                           |

---

## 12. Codex review (reconciled)

Codex ran read-only (static review: no tests, DB or network). Its verdict was **hold production launch at `eb65749`**. It judged the architecture sound: NestJS owns publication, tenancy, contact eligibility and moderation behind `/v1`; the web app uses the generated contracts; public DTOs project only public fields; contact resolution omits buyer name, email and phone.

Claude checked the new findings against the repository:

| Codex finding                                                                                                                                  | Reconciliation                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0: Better Auth cannot serve production sign-in (Supabase default, staging-only delivery, JSK contract `null`, Admin tied to the same factory) | **Agrees with S80 audit** → P0-AUTH-01/02/03. Additional point adopted: decouple Admin email sign-in from Marketplace SMS readiness. A provider switch invalidates mismatched sessions (`auth-sessions.ts:83`), so plan for a fresh sign-in. |
| P0: Evidence-backed approval impossible in production; brochures gated separately                                                              | **Agrees** → P0-EVD-01, P1-RATE-02.                                                                                                                                                                                                          |
| P0: No production taxonomy bootstrap                                                                                                           | **Confirmed by Claude** (no taxonomy `INSERT` in any migration; `seed-demo.ts` refuses production). **New** → P0-TAX-01.                                                                                                                     |
| P0: Public rate board empty in production                                                                                                      | **Agrees**. Kept as owner decision D-11/D-12 plus rights → P1-RATE-02. It is P0 only if rates are in launch scope.                                                                                                                           |
| P1: Classification/submission race                                                                                                             | **Plausible**: the transaction checks status, then rewrites without a row lock → P1-STU-06.                                                                                                                                                  |
| P1: Contact continuation across tabs                                                                                                           | Not reproduced; adopted as a test-first task → P1-CON-02.                                                                                                                                                                                    |
| P1: No single-quote takedown or channel disable                                                                                                | Adopted → P1-MOD-01.                                                                                                                                                                                                                         |
| P1: CSV import limits mismatched                                                                                                               | **Body limit confirmed** (`main.ts` sets none) → P1-RATE-03.                                                                                                                                                                                 |
| P1: Throttling per process and relay IP                                                                                                        | Agrees; single replica at launch. Verify through the deployed relay (P1-QA-01); shared store before scaling.                                                                                                                                 |
| P1: Public image EXIF not stripped                                                                                                             | Adopted, output unverified → P1-MED-01.                                                                                                                                                                                                      |
| P1: Users and audit access missing                                                                                                             | **Agrees** → P1-ADM-01/02.                                                                                                                                                                                                                   |
| P1: Session retention, liveness-only health                                                                                                    | Adopted → P1-OPS-05.                                                                                                                                                                                                                         |
| P1: Migration safety on populated data unverified                                                                                              | Adopted into P1-OPS-03 (fresh install plus populated upgrade rehearsal).                                                                                                                                                                     |
| P1: Knowledge Hub byline missing                                                                                                               | Adopted → P1-CNT-02.                                                                                                                                                                                                                         |
| P2: Flutter protected flows unavailable under Better Auth (bearer rejected, `auth.guards.ts:64`)                                               | **Confirmed by Claude.** Corrects §4: public discovery is Flutter-ready; protected native flows need a token contract → P2-MOB-01 (before any Flutter work).                                                                                 |
| P2: OWNER/EDITOR permission inconsistency                                                                                                      | Merged into P1-STU-03.                                                                                                                                                                                                                       |
| P2: CTAEvent records confirmation, not the outbound click                                                                                      | Adopted: label the metric "contact confirmed" in P1-STU-05 and P1-ADM-04.                                                                                                                                                                    |
| P2: Demo artefacts (snapshot, design-lab, preview, seed wording)                                                                               | **Agrees** → P1-RATE-01, P2-MKT-04, P0-TAX-01 (no demo wording in production taxonomy).                                                                                                                                                      |
| P3: Compare tray can go stale; homepage fails whole on one category error                                                                      | Adopted as P3 items.                                                                                                                                                                                                                         |

Not adopted: nothing was rejected outright. Codex's findings are static and unexecuted. Each must be reproduced by a failing test before it is fixed.

Additional P2 task: **P2-MOB-01**, a native auth token contract (issue, renew, revoke) for Better Auth, with OpenAPI security schemes aligned (`configure-app.ts:36`).

## S81 progress against this backlog (16 December 2026)

Details and evidence: `docs/95_S81_CORE_PLATFORM_HARDENING.md`. "Done locally" means verified by automated tests on the disposable database and in browsers; nothing is production-verified.

| Item       | Status after S81                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P0-AUTH-01 | Done locally. Better Auth is the sole provider; Supabase code and dependencies removed; native token contract added.                      |
| P0-AUTH-02 | Done locally (mock-verified). Production SMTP delivery, fail-closed configuration. Live delivery unverified (no credentials used).        |
| P0-AUTH-03 | Foundation only. Production SMS stays unavailable until the provider contract, DLT IDs, template, sender ID and response codes exist.     |
| P0-EVD-01  | Partial. Scanner readiness and verdicts hardened; production evidence still closed pending D-16 (storage vendor, Open).                   |
| P0-OPS-01  | Partial. Domains decided and enforced; hosting and managed PostgreSQL still deferred.                                                     |
| P0-OPS-02  | Done locally. Lint and format pass; the full integration suite passed twice consecutively in one run each (116/116).                      |
| P0-TAX-01  | Done locally. `db:bootstrap-taxonomy` (dry run / confirmed).                                                                              |
| P1-DB-01   | Done. Reference-rate migration applied with backup, rehearsal and fingerprints; two further additive S81 migrations applied the same way. |
| P1-RATE-01 | Done. Snapshot removed; empty states kept.                                                                                                |
| P1-RATE-02 | Open (D-11, D-12).                                                                                                                        |
| P1-RATE-03 | Done locally. Route-scoped 2 MB body for CSV import; boundary tests; 413/400 instead of 500 elsewhere.                                    |
| P1-MOD-01  | Partial. Audited quote takedown done; owner disable of a single contact channel not done.                                                 |
| P1-MED-01  | Done locally. EXIF/GPS stripped on upload and on serve; verified independently with sharp on synthetic fixtures.                          |
| P1-STU-06  | Done locally. Reproduced, then fixed with row lock and conditional update.                                                                |
| P1-CON-02  | Done locally. Per-tab continuation across sign-in (API and Chromium/WebKit tests).                                                        |
| P1-OPS-05  | Done locally. `auth:prune-expired` command; scheduling deferred with hosting.                                                             |
| P1-CNT-02  | Done locally. Byline from the stored revision author.                                                                                     |
| Others     | Unchanged by S81.                                                                                                                         |

## Roadmap superseded (26 December 2026)

The owner's S82 continuation brief made this the authoritative roadmap. It replaces section 10.1's S82–S85 sequence and the S82–S85 rows of section 11. Those sections are kept unchanged above as the historical S80 plan.

| Phase | Scope                                              |
| ----- | -------------------------------------------------- |
| S78   | Marketplace                                        |
| S79   | Executive presentation                             |
| S80   | Recovery and audit                                 |
| S81   | Core hardening                                     |
| S82   | Buyer accounts, account security and notifications |
| S83   | Manufacturer Studio completion                     |
| S84   | Admin platform completion                          |
| S85   | Marketplace content, legal pages and final UI/UX   |
| S86   | Live integrations and staging infrastructure       |
| S87   | Security, accessibility, performance and launch QA |
| S88   | Real supplier onboarding and production launch     |

Where the old S82 items went:

- **Account settings and notifications** (P1-BUY-02, P1-NOT-01) stayed in S82.
- **Studio analytics and team invitations** (P1-STU-05, P1-STU-03) moved to S83.
- **Admin analytics, users, audit logs and settings** (P1-ADM-04, -01, -02, -05) moved to S84.

The section 11 S82 criterion "no 'Later' placeholders remain in Admin navigation" therefore moves to S84.

Where the old S83–S85 items went:

- Old S83 content and legal moved to S85.
- Its decisions (D-11/D-12/D-15) are prerequisites for the phases that need them.
- Old S84 staging became S86.
- Old S85 launch QA and cohort split into S87 and S88.

See `docs/97_S82_BUYER_ACCOUNTS_AND_NOTIFICATIONS_COMPLETION.md`.
