# S60 real cross-application acceptance

30 November 2026. This checkpoint runs the marketplace, Admin and NestJS together on loopback. Playwright uses separate buyer, owner, reviewer and guest browser contexts. Better Auth and Prisma use a disposable PostgreSQL database on port 5433, and decisions go through the existing application endpoints. The only seeded records are taxonomy terms.

## Run the journey

From the repository root, build the API, marketplace and Admin workspaces as needed, then run `pnpm --filter @assam/api test:acceptance`. Each browser gets a fresh NestJS instance, a separate database and fresh throttling counters. The runner checks port 5433, applies existing migrations to a randomly named test database and verifies its removal afterward.

The runner injects offline SMTP capture and SMS delivery into its own NestJS instance. The browser follows the actual rendered verification link. Private evidence uses the existing encrypted local store in a temporary directory and a scanner fixture limited to the two synthetic documents. Captured delivery and temporary evidence are removed after execution. The ordinary API startup contains no test wiring.

## Application fixes

- The confirm-email and reset-password pages now consume a valid verification fragment when the currently open page receives a new link. Previously, the page only read the fragment during its initial status request. The journey opens the captured link in the same tab, checks that the fragment is removed, and confirms that the original identity becomes verified through the real handler.

## Acceptance results

| Check                         | Result | Evidence                                                                                                                                                                                                                                    |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REAL_BUYER_REGISTRATION       | PASS   | Registration through the marketplace creates a real Better Auth identity. Login establishes an opaque session and leads to phone verification.                                                                                              |
| REAL_EMAIL_VERIFICATION       | PASS   | The delivered fixture contains the application's verification URL. Confirmation verifies the original PostgreSQL identity and leaves sign-in as a separate step.                                                                            |
| REAL_PHONE_VERIFICATION       | PASS   | Real OTP endpoints use offline SMS. The matching identity records the verified phone, and the application account is linked.                                                                                                                |
| REAL_MANUFACTURER_APPLICATION | PASS   | The verified owner enters the profile and classifications, uploads both required documents, submits for review, and sees the approval afterward. Buyers and guests are denied private access.                                               |
| REAL_ADMIN_APPROVAL           | PASS   | The reviewer is denied before the existing CLI records an explicit grant. The Admin application uses a real session and records the reviewer, decision time and reviewed evidence IDs. Anonymous document downloads are denied.             |
| REAL_PUBLICATION_VISIBILITY   | PASS   | The company and product are absent before their respective approvals. The company appears in public search after approval. Contact stays unavailable until its separate approval, and the approved product then appears on its public page. |
| REAL_PROTECTED_CONTACT        | PASS   | The enquiry requires verified phone and sourcing purpose and resumes the same supplier, product and channel. The API records one contact click and returns the destination to the eligible buyer.                                           |
| SESSION_AND_ROLE_ISOLATION    | PASS   | Four browser contexts exercise role boundaries, separate Admin and marketplace cookies, foreign-origin and missing-CSRF rejection, and denial when the signed-out buyer reuses the invalidated session.                                     |

## Browser and regression checks

- Chromium desktop and iPhone-profile WebKit each passed the full Playwright journey, including the real Admin review of evidence, contact and product.
- The existing email verification and password recovery browser regression passed in both engines. One focused Better Auth PostgreSQL integration case also passed through the shared disposable database helper.
- Scoped ESLint, Prettier and API and marketplace strict TypeScript passed. The marketplace production-mode build passed after the account-form fix. The journey ran the existing API and Admin builds.

## Data preservation

The development database on port 5433 retained 8 demo manufacturers, 24 demo teas and 19 applied migrations. All four consumed diagnostic reservations retained their original timestamps and sizes. Supplier, product, user and grant writes took place in disposable test databases.

## Local defects and UI readiness

No unresolved defect blocked the tested journey. Studio saved an initial phone draft privately. The owner then submitted a contact proposal after company approval, and an independent reviewer approved it before contact became available. This journey is ready to serve as a regression check for the local UI/UX overhaul.

## External acceptance

Resend inbox delivery and JSK handset delivery were previously confirmed for diagnostic messages. Live Better Auth verification and recovery still require authorized acceptance. JSK still needs verified gateway response semantics and approved DLT mapping. Approved staging storage, ClamAV and deployment remain separate checkpoints. VPS hosting, public staging and deployment remain postponed at the owner's request.
