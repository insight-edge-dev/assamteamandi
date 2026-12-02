# S70 Gate 5: Admin modernization

## Shell (`apps/admin/src/components/admin-shell.tsx`, `admin-shell.module.css`)

- **Official logo:** `reverse.png` on the logo field colour, copied byte-identical (same SHA-1) into `apps/admin/public/brand/assam-tea-mandi/`.
- **Grouped icon navigation:**
  - Overview, Review queues, and Directory and content.
  - Active state shown with a gold icon.
  - Users, Audit Logs and Settings remain disabled and are marked "Later". No new powers were added.
- **Top bar:** breadcrumb, administrator initials and name, and a Sign out form action (unchanged server action).
- **Mobile:** logo bar plus the "Sections" disclosure. The panel drops in and the caret rotates; both are motion-safe.
- **Type:** Admin now uses Bricolage Grotesque and Instrument Sans. The Phosphor and font packages were added from the existing lockfile versions with an offline install.

## Dashboard (real workload)

- **New helper:** `adminQueueTotal()` in `lib/admin-session.ts` reads the `total` of each pending queue the administrator can already open, using the same session token and API authorisation. It never redirects, and any failure shows "Unavailable" rather than a guess.
- **Queues counted:**
  - new applications;
  - profile revisions plus contact proposals;
  - teas;
  - media;
  - rates;
  - verification cases;
  - Knowledge Hub articles in review.
- **Summary line:** "N items are waiting for review", or a clear-queue illustration when every queue is empty.
- **Local demo result:** 1 pending application (Local Demo · Hillpath Tea Works); every other queue is 0.

## Review pages

- **Global theme:** points at the design-system palette and type.
- **Notices:** side-stripe notices and evidence rows became bordered cards.
- **Controls:** inputs, selects, textareas and buttons are rounded, with press feedback.
- **Queue lists:** shown as cards.
- **Unchanged:** decision forms, confirmations, evidence downloads and audited grants.

## Sign-in

- The brand panel uses the official logo.
- The domain text is corrected to `admin.assamteamandi.com`, and the marketplace link to `https://assamteamandi.com`. They previously read assammandi.com.

## Tests

- **Admin suite:** 14/14 in Chromium and WebKit.
- **Dashboard queue labels:** distinct from the sidebar labels, so role queries stay unambiguous.
- **Smoke test race fixed:** it now waits for the contacts queue URL before choosing a company, which appears in both queues. It passed 4/4 on repeat.

**Screenshots:** `tmp/s70/admin/`, desktop and mobile. They cover sign-in, the dashboard, every queue, an application detail and the open Sections panel.

## Not yet done

- Before/after diff views beyond those the API already returns.
- Table redesigns for each queue.
- An 8-width matrix for Admin.
