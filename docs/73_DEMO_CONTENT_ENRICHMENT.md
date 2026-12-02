# S70 demo content enrichment

**Database changes: none.** No record, publication state, media row, account, grant, migration or reservation was created, changed or deleted in the main or demo database.

## What changed

- **Display-only demo marks:** `apps/web/src/lib/demo-identities.ts` maps the 8 verified demo organisation IDs and slugs to the SVG marks in `apps/web/public/demo-media/suppliers/`.
- **Where they appear:**
  - directory rows;
  - profile headers;
  - tea-card supplier marks;
  - tea detail;
  - the homepage featured supplier.
- **Gating:** only records flagged `isDemo`, and only when the deployment is not production.
- **Placeholder logos:** for demo records the mark replaces the seeded initials-monogram placeholder. That placeholder is itself demo artwork; its approved media row remains and still appears under Public media.
- **Real suppliers:** the training company (Local Demo · Riverbank Tea Works, not a demo record) keeps its initials. Real suppliers always show their own approved logo.
- **Unchanged:** the Demo badges, the "Contact unavailable" panels and the disabled contact.

## Not changed (deliberately)

- **Descriptions, capabilities, tea texts and metadata:** changing them would need database writes, which require a separately approved, idempotent local enrichment script.
- **Per-tea artwork and supplier covers:** these are pending (see doc 70).
- **Reusable demo states:** the five demo identities, the approved and pending training companies, the Admin grant and the 4 diagnostic reservations are unchanged.

## Proposed next step (needs approval)

An opt-in, idempotent `demo:enrich --confirm=…` script, limited to the guarded local demo database. It would update only `isDemo` organisation descriptions, capabilities and tea descriptions, with fictional text and no claims, and it would report every field it changes.

## Session 2: enrichment implemented (owner-authorised)

**Script:** `apps/api/scripts/demo-enrich.ts` (`pnpm --filter @assam/api demo:enrich`).

**Guards** (all must hold, or the script refuses to run):

- `NODE_ENV` and `DEPLOYMENT_ENV` are `development`, and `ASSAM_LOCAL_DEMO=enabled`.
- An explicit `--confirm=ENRICH_LOCAL_DEMO_CONTENT` flag (or `--rollback --confirm=ROLLBACK_LOCAL_DEMO_CONTENT`).
- The project `.env` points at local port 5433.
- The target is the S61B demo database (`assam_tea_mandi_s61b_<hex>`) from the private session file, never `assam_tea_mandi`.
- The database ownership marker matches.
- Each of the 8 organisation IDs matches its slug and `isDemo = true`.
- Exactly 24 demo teas exist.

**Fields changed** (one transaction):

- `Organization.description` and `Organization.capabilities` on the 8 demo organisations.
- `TeaProduct.description` and `TeaProduct.specifications` (Format, Leaf style, Packaging, Availability, Storage) on their 24 teas.
- Text is derived from each record's own type, grade, processing and origin. Nothing else changes: slugs, taxonomy, publication, review, verification, media, accounts, grants and the training companies stay as they were.

**Content rules:** every description states the business is fictional, holds no registrations or certifications, and cannot be contacted. There are no prices, laboratory results, awards, testimonials, contacts or real factories.

**Rollback:**

- Original values are journaled in the private fixture folder (`tmp/local-ui-demo/enrichment-journal.json`, mode 600).
- `--rollback` restores them, but leaves alone any organisation edited since enrichment.

**Verified on 2 December 2026** against `assam_tea_mandi_s61b_29ee0b7e1d7d6dbf`:

- Missing confirmation and missing demo flag were refused.
- The first run made 32 changes (8 organisations, 24 teas); the second run was "already up to date".
- Rollback restored 32 records to their originals; re-enrichment then made 32 changes again.
- Invariants held: 24 teas, 9 public companies, 19 migrations, 4 reservations.

**Display assets (no database writes):**

- Supplier marks, 8 cover banners and 24 tea illustrations are mapped by verified IDs (manifest `s70-2`).
- They are shown only for `isDemo` records outside production; tea art appears only when no product photo is published.
