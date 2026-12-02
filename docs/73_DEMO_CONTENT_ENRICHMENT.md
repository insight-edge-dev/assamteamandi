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
