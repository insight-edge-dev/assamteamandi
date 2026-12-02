# Local UI and UX testing guide

## Quick reference (manual demo)

| Surface             | URL                                                                |
| ------------------- | ------------------------------------------------------------------ |
| Marketplace         | [http://127.0.0.1:3100/](http://127.0.0.1:3100/)                   |
| Buyer account       | [http://127.0.0.1:3100/account](http://127.0.0.1:3100/account)     |
| Manufacturer Studio | [http://127.0.0.1:3100/studio](http://127.0.0.1:3100/studio)       |
| Admin               | [http://localhost:3101/login](http://localhost:3101/login)         |
| API health          | [http://127.0.0.1:4100/v1/health](http://127.0.0.1:4100/v1/health) |

The credentials are in `tmp/local-ui-demo/credentials.json`, which is Git-ignored and stays on this machine. Each entry has a `role`: `buyer`, `unverified-buyer`, `approved-owner`, `pending-owner` or `admin`. Keep `localhost` for Admin and `127.0.0.1` for the Marketplace. The separate hosts keep the two session cookies apart.

To repeat the automated role check while the demo is running, use `node tmp/s61b/manual-access.cjs` and `node tmp/s61b/admin-coverage.cjs`. The API limits authentication to 20 requests per minute per client. The role check pauses between browser engines for that reason. If sign-in shows "Too many attempts", wait a minute.

For the public Marketplace, check these routes at 320, 390, 430, 768 and 1440 px: home, companies, a profile (for example `/companies/borpathar-leaf-works`), teas, a tea, rates, a region (`/regions/assam`), a category (`/categories/black`), the Knowledge Hub and an unknown address (not-found). [The Gate 2 report](67_S65_GATE_2_MARKETPLACE_COMPLETION.md) lists the expected states. The local database has no published rates or articles, so `/rates` and `/learn` show their empty states; that is expected.

To review populated rate and article layouts without touching any database, start the demo, then run `node tmp/s61b-b/visual-fixture.cjs` (synthetic records on 4199, labelled "Visual fixture"). Next, from `apps/web`, start a second Marketplace on 3199 with `API_BASE_URL` and `NEXT_PUBLIC_API_BASE_URL` set to `http://127.0.0.1:4199`. Stop both when you finish. The automated Gate 2 checks are `node tmp/s67/qa-matrix.cjs`, `node tmp/s67/keyboard.cjs` and `node tmp/s67/screens.cjs`.

Run these commands from the repository root in Windows PowerShell. Docker Desktop must be running first; the launcher needs it for PostgreSQL on 5433. This workspace uses Node.js 24, pnpm 11.9 and Docker Desktop with the PostgreSQL Compose service.

## Start PostgreSQL and build the apps

```powershell
docker compose up -d --wait postgres
docker compose ps postgres
pnpm db:generate
pnpm --filter @assam/api build
pnpm --filter @assam/web build
pnpm --filter @assam/admin build
```

The project database is `assam_tea_mandi` on localhost port 5433. The manual demo command creates and migrates a separate PostgreSQL database on the same local service. Its name starts with `assam_tea_mandi_s61b_` and includes a random identifier. It seeds the eight fictional companies and 24 teas there, then uses account verification and publication workflows to prepare two clearly labeled training companies.

## Check ports

```powershell
Get-NetTCPConnection -State Listen |
  Where-Object LocalPort -in 3000, 3001, 3100, 3101, 4000, 4100, 5433 |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

The ordinary application commands are `pnpm --filter @assam/api dev` for port 4000, `pnpm --filter @assam/web dev` for port 3000 and `pnpm --filter @assam/admin dev` for port 3001. They use the existing environment and project database. Manual demo access uses the launcher below. It starts all three apps with a dedicated environment and leaves ports 3000, 3001 and 4000 available. Resolve a conflict on 3100, 3101 or 4100 by identifying and stopping only the process you own.

## Provision and start the manual demo

```powershell
$env:NODE_ENV='development'
$env:DEPLOYMENT_ENV='development'
$env:ASSAM_LOCAL_DEMO='enabled'
pnpm --filter @assam/api demo:local provision --confirm=LOCAL_S61B_DEMO
pnpm --filter @assam/api demo:local start --confirm=LOCAL_S61B_DEMO
```

Use the provision command once. Repeating it reuses the same local accounts and credentials. Start runs the NestJS API on [127.0.0.1:4100](http://127.0.0.1:4100/v1/health), Marketplace on [127.0.0.1:3100](http://127.0.0.1:3100/), Studio on [127.0.0.1:3100/studio](http://127.0.0.1:3100/studio) and Admin on [localhost:3101/dashboard](http://localhost:3101/dashboard). Use the exact hostnames for the separate sessions and origin checks. The launcher uses the existing compiled NestJS application and the existing Next.js server commands.

Open `tmp/local-ui-demo/credentials.json` locally. It is Git-ignored and stored in a directory with owner-only access on Windows. The `role` field identifies each entry. Keep the file and any verification messages on this machine.

## Gate 3 account and contact review

- **Demo buyer accounts:** the `buyer` entry has confirmed email and phone but no professional purpose yet, so its dashboard shows 2 of 3 steps. Adding a purpose there changes the reusable demo account; skip it if you want to keep the original state. The `unverified-buyer` entry lands on phone verification.
- **Demo supplier pages** (for example `/companies/borpathar-leaf-works`) should show **Contact unavailable** with a Demo listing badge and no contact buttons.
- **Eligible contact journey:** no local supplier has approved contact channels, so it appears only in the isolated acceptance screenshots under `tmp/s68/acceptance/`. To repeat it, run `pnpm --filter @assam/api test:acceptance`, which uses a disposable database and offline delivery and includes the Gate 3 test.
- **Gate 3 automated checks against the running demo:**
  - `node tmp/s68/qa-matrix.cjs`: layout matrix. It stubs only the read-only auth status and context calls.
  - `node tmp/s68/visual.cjs desktop`, then about a minute later `node tmp/s68/visual.cjs mobile`: screenshots. They sign in twice per engine, so space them for the 20-per-minute authentication limit.

## S70 Studio and Admin review

- **Studio:** sign in as `approved-owner` and open [Studio](http://127.0.0.1:3100/studio). Each business opens its **Overview**, with separate publication and verification badges, real counts and next steps. Use the sidebar for every page; on a phone, use **Menu**. `pending-owner` shows the in-review journey.
- **Admin:** sign in at [Admin](http://localhost:3101/login). The dashboard lists real pending counts per queue; locally it shows 1 application. On a phone, use **Sections**.
- **Demo suppliers:** they show distinct demonstration marks in the directory, on profiles and on tea cards. The marks are display-only and appear only outside production.
- **Automated S70 checks while the demo runs:**
  - `node tmp/s70/workspace-matrix.cjs`: Studio and Admin at 8 widths.
  - `node tmp/s70/studio-shots.cjs desktop` (or `mobile`) and `node tmp/s70/admin-shots.cjs desktop` (or `mobile`): screenshots. Leave about a minute between sign-in-heavy scripts.

## S71 Admin review pages

- **Sign in:** sign in at [Admin](http://localhost:3101/login) with the `admin` entry.
- **What the demo shows:** only the pending **Local Demo · Hillpath Tea Works** application has review data. The product, media, rate, verification and Knowledge queues show their empty states.
- **Application review:** each review page has a summary header, grouped panels, a **Decision** panel and the history.
  - Pressing **Reject application** opens a confirmation dialog.
  - **Cancel** or Escape closes it, and focus returns to the button.
  - Cancel if you want to keep the training application pending.
- **Populated reviews:** these come from the Admin fixture specs, which use synthetic data in-process.
  - In `apps/admin`, run `pnpm exec playwright test`.
  - Screenshots go to `tmp/s71/fixtures/`.
- **Automated S71 checks while the demo runs** (leave about a minute between sign-in scripts):
  - `node tmp/s71/keyboard-pass.cjs`: keyboard-only checks; nothing is submitted.
  - `node tmp/s71/cross-shots.cjs desktop|mobile`: Marketplace and buyer screens.
  - `node tmp/s70/admin-shots.cjs desktop|mobile tmp/s71/admin`: Admin screens.
  - `node tmp/s71/admin-perf.cjs`: Admin measurements.
- **If the demo stops during database setup:** start Docker Desktop, then run `docker compose up -d postgres` (port 5433) and start the demo again.

## S70 final completion review

- **Your businesses** ([Studio](http://127.0.0.1:3100/studio)):
  - As `approved-owner`, each business is a card. It shows location, business types, separate publication and verification badges, tea and live-contact counts, a next step and **Manage business**.
  - **Add business** opens the create form; nothing is created until **Create private draft**.
  - As `buyer`, the first-time onboarding state appears instead. **Create business** reveals the grouped form; submitting it empty shows inline errors and focuses the first field.
- **Tea editor** (**Tea catalog**):
  - Section links show completion ticks.
  - The **Card preview** updates as you type. It is local to your browser and is not saved or published.
  - On a phone, **Save tea draft** stays pinned at the bottom of the editor.
- **Contact methods:** each channel opens one private form at a time. Saved destinations are never shown.
- **Wholesale rates:** the demo has no rates, by design; the empty state and the grouped editor appear. The populated view comes from the fixture-only spec `test/studio-rates-visual.spec.ts`.
- **Admin:**
  - Every queue uses the same filter bar, table (cards on phones), status chips and pager.
  - Application and change reviews show a record header, grouped panels, a separate **Decision** panel and the history.
  - The dashboard lists queues that need attention first.
- **Automated checks while the demo runs** (leave about a minute between sign-in scripts):
  - `node tmp/s70/workspace-matrix.cjs`: public, Studio and Admin pages at 8 widths in Chromium and WebKit.
  - `node tmp/s70/business-shots.cjs desktop|mobile`, `node tmp/s70/editor-shots.cjs desktop|mobile`, `node tmp/s70/public-shots.cjs desktop|mobile` and `node tmp/s70/admin-shots.cjs desktop|mobile tmp/s70/final/admin`: screenshots into `tmp/s70/final/`.
  - `node tmp/s70/perf.cjs`: local production-build measurements into `tmp/s70/final/perf.txt`.
- **Fixture rate view:** with the demo stopped (ports 3100 and 4100 free), run `PLAYWRIGHT_UPSTREAM=fixture pnpm exec playwright test test/studio-rates-visual.spec.ts` in `apps/web`.

## Demo content enrichment (optional, local only)

From PowerShell at the repository root, with the demo provisioned, set `$env:NODE_ENV='development'`, `$env:DEPLOYMENT_ENV='development'` and `$env:ASSAM_LOCAL_DEMO='enabled'`, then run:

- `pnpm --filter @assam/api demo:enrich --dry-run` to preview every change without writing anything.
- `pnpm --filter @assam/api demo:enrich --confirm=ENRICH_LOCAL_DEMO_CONTENT` to enrich the eight demo companies and their 24 teas.
- `pnpm --filter @assam/api demo:enrich --rollback --confirm=ROLLBACK_LOCAL_DEMO_CONTENT` to undo it.

The script refuses any database other than the S61B demo database and changes only description, capability and specification text.

To regenerate the demo artwork, run `node apps/web/scripts/generate-demo-art.mjs`.

## Manual acceptance checklist

Use separate browser profiles or private windows when comparing roles. Signing out of one profile is also enough when testing sequentially.

### Buyer and Marketplace

- [ ] Open [Marketplace sign-in](http://127.0.0.1:3100/login) and use the `buyer` entry. Visit [Account](http://127.0.0.1:3100/account). Confirm that both verification steps are complete and inspect the contact-eligibility state.
- [ ] Sign out and repeat with `unverified-buyer`. This account has confirmed email and still needs phone verification. The phone screen should appear and protected actions should remain restricted. Clear any unrelated browser sessions before checking the restriction.
- [ ] Browse suppliers, teas, rates and the Knowledge Hub as a guest. Standard demo suppliers are fictional and have contact disabled. Studio and Admin changes in this environment only affect the isolated database.
- [ ] In browser developer tools, try the 320, 390, 430 and 768 px presets. Check header navigation, touch targets, keyboard focus, and long forms and tables.

### Manufacturer Studio

- [ ] Sign in through the Marketplace as `approved-owner` and open [Studio](http://127.0.0.1:3100/studio). Open **Local Demo · Riverbank Tea Works**. Check its publication status, company details and tea catalog. An empty company tea catalog is ready for a first draft.
- [ ] Sign out and use `pending-owner`. Open **Local Demo · Hillpath Tea Works** and confirm its initial application is under review. Its public profile should remain private until Admin approval.
- [ ] Try to open the other owner’s Studio address. The application should deny access. Sign out when finished.
- [ ] To submit an additional local application, use the two files in `tmp/local-ui-demo/training-documents`. The demo scanner accepts the exact generated synthetic files and rejects other uploads. Never use real evidence or supplier contact details.

### Admin

- [ ] Open [Admin sign-in](http://localhost:3101/login) and use the `admin` entry. Open [Applications](http://localhost:3101/applications) and find **Local Demo · Hillpath Tea Works**.
- [ ] Inspect the evidence and publication review. Approving changes that training company’s status in the isolated database. Stop before approval if you want to keep the original pending case.
- [ ] Sign out and try the Admin URL with a buyer or owner credential. It must reject access. Marketplace sessions and Admin sessions use different hosts.
- [ ] Reopen a protected Admin URL after sign-out and confirm it leads to login.

## Local verification messages

The launcher injects the offline delivery adapter only into its own NestJS process after checking the explicit command and database. It accepts `s61b-*@fixture.example` and synthetic phone numbers ending in `0160` through `0169`. When a flow asks for an email link or phone code, open the corresponding file under `tmp/local-ui-demo/messages` locally. The app still validates the link or code. This tests local authorization and delivery integration. Live JSK and Resend acceptance is separate.

## Stop and remove the demo

Press Ctrl+C in the terminal that started the manual demo. It stops the two frontend processes and NestJS. To remove only the demo database after the servers stop, use a separate confirmation command.

```powershell
$env:NODE_ENV='development'
$env:DEPLOYMENT_ENV='development'
$env:ASSAM_LOCAL_DEMO='enabled'
pnpm --filter @assam/api demo:local cleanup --confirm=REMOVE_S61B_DEMO
```

Cleanup checks the provisioned database name and ownership marker. It does not target the project database. Use `docker compose stop postgres` when no local workflows need the shared database service.
