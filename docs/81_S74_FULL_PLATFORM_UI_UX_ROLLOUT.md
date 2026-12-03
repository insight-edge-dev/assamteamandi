# S74 full-platform UI/UX rollout

3 December 2026. Branch `s74/full-platform-ui-ux`, created from `a92bd7c` (S73). Local only: no deployment, VPS, DNS, provider calls, schema changes or demo-data changes. This is UI/UX work, not launch readiness.

## 1. Agents and skills: what actually happened

**Codex.**

- `/codex:setup` reported ready: CLI 0.172.0 installed, ChatGPT login active and verified, review gate off.
- Every task then failed before Codex started. The account rejected every model with "The '<model>' model is not supported when using Codex with a ChatGPT account".
- The config default `gpt-5.5` failed, and so did explicit `gpt-5.4`, `spark` (`gpt-5.3-codex-spark`) and `gpt-5-codex`.
- **Delegations attempted:**
  1. A read-only critique of the S73 screens.
  2. An Admin case-layout implementation, with file ownership, acceptance criteria and tests.
- Both returned without running and changed nothing.
- The user's Codex config (`model = "gpt-5.5"`) was not edited.
- **Result:** Codex executed **no** review or implementation in S74. All design, code and review below is Claude's. The Admin work planned for Codex was done by Claude.
- **Next step for the owner:** confirm which Codex models this ChatGPT plan allows (or sign in with an account that has Codex model access), then rerun `/codex:review` or `/codex:adversarial-review` on this branch.

**Skills.**

- **Installed and applied:** `redesign-existing-projects`, read and applied as the audit checklist:
  - rules instead of generic cards;
  - sentence-case plain titles instead of slogans;
  - tabular figures;
  - designed empty states;
  - no dead filter forms when there is nothing to filter;
  - press and hover feedback.
- **Installed, not loaded:** `design-taste-frontend`, because its landing-page focus overlaps the S73 direction already in place.
- **Not installed on this machine:** `emil-design-eng`, `impeccable`, `better-typography`, `mobile-native`, `animate`, `review-animations` and `animation-performance`. They were not used.

## 2. Design system (unchanged foundation, extended)

**Kept:** the approved logo, forest and gold palette, Bricolage Grotesque headings, Instrument Sans interface, Phosphor icons and `--ds-*` tokens.

**Composition systems:**

- **Marketplace (editorial):** full-bleed photographic bands. The S73 homepage and profile, plus the new shared band on the directory, catalog, Knowledge Hub and rates. Ruled sections, specification rows, product grids.
- **Studio (workspace):** a company-led overview, plain workspace titles (area name, with the sidebar group as eyebrow), a single divided surface per task, numbered steps for multi-part flows, and a "Currently live" rail on revisions.
- **Admin (workstation):** the workload band, dense queues with relative age, and the **case layout** on every review detail. The comparison and evidence sit in the main column; case facts, the decision and history sit in a sticky rail.

## 3. What changed in S74

### Marketplace

- **Directory `/companies` and catalog `/teas`:** the shared `Discovery` header is now a full-bleed editorial band, with:
  - a licensed estate photograph as a dimmed texture;
  - a kicker ("Supplier directory" or "Tea catalog") and a large display title;
  - a floating search bar and gold-on-forest quick filters.
    Results stay on the light canvas.
- **Catalog card titles:** they render as `h2` on `/teas` and were unstyled because the rule targeted only `h3`. Fixed.
- **Tea detail:**
  - Fixed an alt-text bug: `/s+/` instead of `/\s+/` removed every letter "s" from the artwork description.
  - Specifications no longer repeat type, grade, processing and origin, which are already in the key facts.
  - "More from {supplier}" shows that supplier's other real published teas.
- **Knowledge Hub `/learn` and rates `/rates`:**
  - Both use the new `EditorialBand` component (`components/marketplace/editorial-band.tsx`).
  - The Knowledge Hub hides its filter form when nothing is published, as the rates page already did.
- **Unchanged after review:** the homepage and supplier profile (S73), category and region landings (photo header, real counts), sign-in and registration (split layout with licensed photography) and the buyer account.

### Studio

- **Plain workspace titles on every route:** "Your businesses", "Business profile", "Specializations", "Contact methods", "Profile changes", "Tea catalog", "Media and brochures", "Wholesale rates" and "Evidence and verification", each with its sidebar group as eyebrow. This replaces slogans such as "Shape your business profile.".
- **Business list:** the subheading is "Businesses", so it no longer duplicates the H1.
- **Evidence and verification:**
  - Three numbered steps: private documents, optional business verification, publication review.
  - The document slots are side by side, and the publication status is a toned chip.
  - The page has no outer card and no `max-width` cut-off.
- **Profile changes:** a two-column revision workspace. The proposal form is on the left; a sticky **Currently live** rail shows the approved name, legal name, city, description and capabilities, and explains how revisions work.

### Admin (done by Claude; Codex was blocked)

- The **case layout** now covers application, profile and contact change, product (S73), media, rate and verification reviews.
- **Manufacturers detail (suspend and reactivate), previously PARTIAL:**
  - The main column covers what the action does (hides the profile and cancels enquiries; nothing is deleted; reactivation restores eligible listings) and the status history.
  - The rail holds company facts and the action form.
  - Field names, the confirmation checkbox, required reason, labels and the server action are unchanged.
- **Knowledge categories and tags, previously PARTIAL:** two management panels, each with a create row, active and total counts, and an editable term list. Labels, buttons and server actions are unchanged.

## 4. Route inventory

_See `docs/82_S74_FINAL_VISUAL_ACCEPTANCE.md`._
