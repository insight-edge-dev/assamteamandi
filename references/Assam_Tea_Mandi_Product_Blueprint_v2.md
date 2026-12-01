# ASSAM TEA MANDI
## Product Definition, Complete Feature Inventory, Improvements & Delivery Plan

**Version:** 2.0 working blueprint  
**Date:** 17 November 2026  
**Project:** ASSAM TEA MANDI WEB  
**Source:** *Tea_Industry_Marketplace_Workflow_and_Features.pdf*, dated 10 November 2026, and the project decisions already established in discussion.  
**Decision labels:** **Confirmed** means explicitly agreed or in the source PDF; **Proposed** means recommended for management approval; **Open** means not yet decided.

---

## 1. What Assam Tea Mandi Is

**Assam Tea Mandi is a B2B tea-industry discovery and direct-connection platform.** It brings tea manufacturers, tea estates, factories, tea brands, wholesalers, bulk suppliers, distributors and exporters together into a searchable digital marketplace. Businesses create and maintain one standardized professional company profile, publish tea catalogs and company capabilities, and provide direct contact options. Visitors can research the industry without an account, but must create or sign into a normal-user account to initiate direct contact.

The platform aims to solve three problems:

1. **Fragmented discovery:** Serious buyers struggle to find and compare credible tea businesses, origins, capabilities, products and contact routes in one place.
2. **Limited digital visibility:** Tea businesses need a reliable online presence without having to build and maintain individual websites.
3. **Low-trust introductions:** Structured profiles, centralized moderation and distinct business-verification status help users judge whether a company is worth approaching.

**Critical scope boundary (Confirmed):** Assam Tea Mandi is **not an e-commerce checkout platform**. It will not support platform shopping carts, purchase orders, tea payments, shipping, logistics, fulfillment or platform-managed negotiations. A clicked CTA opens direct contact with the company; any actual trade is handled by the parties outside the platform. The platform's metrics must not mistake a CTA click for a message, lead acceptance, sale or order.

**Working brand:** Assam Tea Mandi. The original PDF left final naming open; this project is now using Assam Tea Mandi as its working name.

## 2. Users, Roles and Permissions

| Role | Purpose | Capabilities | Constraints |
| --- | --- | --- | --- |
| **Guest** | Explore and discover | Browse homepage, tea categories, regions, featured businesses, directories, public profiles, teas, photos, brochures and approved capability information; search/filter | Cannot trigger protected company contact destinations or use account features |
| **Registered normal user** | Research and connect | Everything a guest can do, plus account dashboard, favorites, recently viewed items, contact-action history, privacy/account settings and protected CTAs | Must provide full name, email and phone on quick signup; purpose before first contact |
| **Company member** | Maintain one company's public presence | Manage authorized organization profile, products, gallery, brochures, contact routes, drafts and aggregate analytics | Access restricted to their own organization; publication subject to approval |
| **Moderator/Admin** | Keep listings safe and accurate | Review companies, products and media; handle reports/corrections; manage categories, regions and listings subject to granted role | Actions are permission-checked and audit-logged |
| **Super Admin** | Govern the whole platform | Organization approval and suspension, business verification, accounts, policies, discovery placement and global analytics | Highest-privilege actions restricted and auditable |

**Proposed permission improvement:** Explicitly distinguish organization **Owner** (legal/primary representative), **Manager/Editor** (profile/catalog changes), and **Analyst** (read-only stats) rather than granting every company member identical privileges. The initial MVP can have Owner and Editor only.

## 3. Complete Public Marketplace Features (PDF)

### 3.1 Homepage and exploration

- Landing page explaining the marketplace and industry.
- Browse tea categories and regions.
- Explore featured tea companies and profiles.
- Public directory of companies, manufacturers and tea products.
- Read company capabilities and approved business information.
- Open public company profile pages, individual tea/product pages, galleries and public brochures without signing in.

### 3.2 Search and filters

- Search companies by **name**.
- Filter by **location/region**, **business role**, **specialization** and **business-verification status**.
- Navigate tea categories and catalogs.

**Proposed improvement:** Search both companies **and products**, adding tea type (CTC, orthodox, green, white, specialty), region, grade and offered business capability where actual data exists. Support clear empty states, mobile filters, saved URL filters, typos and relevant ranking. Do not surface unverified claims as fact.

### 3.3 Public company profile

A **fixed, standardized company template** displays:

- Identity: approved public name, logo, cover/banner, location and categories/business roles.
- About: company background, history, story, operations, services, production/supply capabilities and tea specializations.
- Catalog: individual tea items with photos, descriptions, tea type, grade, origin and relevant specifications.
- Evidence: gallery, public PDF brochures/catalogs and certifications where relevant.
- Contact: WhatsApp, phone, email, official website and social links.
- Verification indicator, **only when separately verified**.

**Confirmed:** There is no custom website builder, free-form layout editor, theme editor or custom HTML/CSS. Companies enter structured data; the platform renders a consistent, professional template. Premium offerings, if later adopted, must not change this rule.

**Proposed improvement:** Each company gets a canonical, shareable URL and SEO-friendly metadata. Clearly label the **legal organization**, **public trading name**, and **brands** when they differ. Display a visible last-updated date and optionally an admin-reviewed verification summary.

## 4. Visitor, Signup and Contact Journey (PDF)

### 4.1 Guest-to-contact sequence

1. Visitor browses the company directory and tea catalog for free.
2. Visitor chooses a company/product and selects **WhatsApp, Call, Email or Website** (or an enabled enquiry form).
3. The destination is protected until the user signs in or creates an account.
4. Quick registration collects **full name, email and phone number** (mandatory).
5. Before first business connection, user completes a **one-time professional-details step**: **purpose of contact** required; **company** and **city/location** optional.
6. After authentication and required details, the application returns the user to the **exact CTA originally selected** and launches its destination.
7. The user and company communicate directly; Assam Tea Mandi does not manage the negotiation or sale.

**Important:** A phone number is mandatory at initial signup. Whether it must be verified via SMS OTP remains **Open**. Email verification, account recovery and anti-spam measures are in scope.

### 4.2 Contact action behaviors

| CTA | Expected action |
| --- | --- |
| **WhatsApp** | Opens the company's WhatsApp conversation with an editable, prefilled enquiry |
| **Call** | Opens the phone dialer with the company's number |
| **Email** | Opens the user's mail client to the company's address |
| **Website** | Opens the organization's official external website |
| **Optional enquiry form** | If enabled, sends an enquiry directly to the company; no platform negotiation thread is implied |

**Confirmed privacy rule:** Clicking WhatsApp/phone/email/website **must not automatically share the registered user's stored phone or email with a manufacturer**. The user chooses what to share in the external application or form.

**Confirmed tracking rule:** Contact history records **CTA clicks**, not confirmed phone calls, delivered WhatsApp messages, negotiations or transactions.

**Proposed improvements:**

- Save the selected company, product, CTA and source page securely as a short-lived **contact intent** so login never loses the user's action.
- Generate useful editable WhatsApp text including the company/product context, without automatically inserting private user details.
- Capture source/intent at CTA level for accurate aggregate analytics; never claim a click was a completed lead.
- Debate whether official **website** links should remain login-gated; the PDF gates them, but this can reduce public discovery and SEO value. Keep gated until management changes this requirement.
- Display a neutral confirmation before leaving the platform when appropriate; clearly distinguish platform pages from external destinations.

## 5. Registered User Features (PDF)

- Quick signup/login with **name, email and phone**; additional purpose before first connection.
- User dashboard and profile/account settings.
- Save/bookmark favorite companies and tea products.
- See recently viewed businesses/products.
- Review previously clicked contact actions/history.
- Account verification, password/account recovery, logout and privacy controls.
- Navigate back to the selected protected contact action after login.
- Remove or manage saved data under clear privacy controls.

**Proposed improvement:** Treat favorites, recent views and contact history as user conveniences, not evidence of real transactions; provide a clear way to delete browsing/contact history.

## 6. Tea Business Onboarding & Studio (PDF)

### 6.1 Registration and launch sequence

1. Representative creates a business account and organization with **legal name**, **public name** and representative details.
2. Select one or more business roles (manufacturer, estate, factory, tea brand, wholesaler, distributor, exporter, bulk supplier, etc.).
3. Complete the **fixed public profile**: logo, cover, location/address, story, history, company capabilities and services.
4. Create tea product catalog with category, images and specifications: tea type, grade, origin, description and any relevant details.
5. Upload gallery images, PDF brochures and relevant certificates.
6. Configure WhatsApp, call, email, official website and social links.
7. Preview profile, save drafts and **submit for admin review**.
8. Admin **approves**, **requests corrections**, or **rejects**. Approved profile goes live.
9. Organization representatives update catalog/media/contact info and view aggregate engagement in the dashboard.

**Confirmed:** Organization registration **does not automatically mean verified**. Publication approval and a verification badge are separate decisions.

### 6.2 Manufacturer dashboard modules

| Module | Functions |
| --- | --- |
| **Company profile** | Public brand/company identity, story/history, operating details, address and capabilities |
| **Product manager** | Add, edit, draft, archive tea items; photos, type/grade/origin and specifications |
| **Contact settings** | Maintain direct CTA destinations and links |
| **Media & brochures** | Organize gallery photographs and public PDF catalogs/certificates |
| **Publishing** | Draft, preview, submit, correction workflow, status, authorized team access |
| **Analytics** | Profile views, product interest, CTA-click counts and aggregate engagement |

**Proposed improvements:**

- Use **Organization -> Brand(s) -> Product(s)** relationships where needed, while keeping one standardized organization-profile template. Multiple brands must not create duplicate company identities by accident.
- Store optional product attributes (harvest/season, grade, packaging sizes, bulk availability, MOQ/capacity, certificates) only if useful for actual buyers; no checkout, pricing, or procurement workflow is required.
- Preserve an approved live version during review of material edits. Require re-review for sensitive changes (company name, verification evidence, contact identity, high-impact claims), while allowing ordinary catalog corrections under defined moderation rules.
- Offer upload constraints (file type/size), media compression, malware checks, meaningful alt text, and duplicate company detection.

## 7. Admin, Moderation, Verification & Safety (PDF)

### 7.1 Admin dashboard capabilities

- **User accounts:** view accounts, manage restrictions, handle misuse and reports.
- **Organization approvals:** review new submissions, approve, reject, request corrections and suspend.
- **Business verification:** review documentary evidence independently of registration and publication.
- **Listings/content:** moderate tea products, galleries, claims, brochures and profile edits.
- **Discovery management:** manage categories, tea regions, business types, featured and sponsored placement.
- **Platform reporting:** registered users, published companies, searches, profile visits, CTA clicks and activity trends.

### 7.2 Mandatory technical/security controls

- One secure identity system with role-based authorization.
- Strict **organization-level data isolation**: company A can never view/edit company B's private data.
- Protected contact destinations and permissions checked **on the server**, not merely hidden in client buttons.
- Email verification, required phone capture, anti-spam and rate limits.
- Safe file uploads, moderation rules and abuse reporting.
- Audit logs for sensitive admin/company actions.
- Routine backup and recovery procedures.
- Privacy-aware metrics, with no misleading attribution of sales to clicks.

**Proposed improvements:**

- Define a simple state machine: **draft -> submitted -> changes requested / rejected / approved-published -> suspended/archived**.
- Separate **Profile Approval** from **Business Verification**. A business can be published but not verified; badge must reflect actual evidence and review state.
- Build an evidence review log with reviewer, date, decision, expiration/reverification needs, without exposing sensitive evidence publicly.
- Provide an abuse-report button, duplicate-business process, change history and emergency contact deactivation.
- Establish a data-retention/deletion policy and obtain specialist review of the applicable privacy and communication obligations before launch.

## 8. Public and Internal Data Model (Proposed Architecture)

At minimum, plan these entities, keeping public information separate from private identity/evidence:

1. **User:** name, email, phone, verification, status, account settings.
2. **ProfessionalContactProfile:** purpose, optional company and city, completion status.
3. **Organization:** legal name, trading name, role(s), business description, address, moderation status.
4. **OrganizationMembership:** user, organization, role, invitation and audit data.
5. **Brand:** optional brand associated with organization.
6. **TeaProduct:** organization/brand, title, tea category, grade, origin, description, images, status.
7. **MediaAsset / Brochure / Certification:** file metadata, visibility, moderation and evidence status.
8. **ContactChannel:** channel, destination, company association, public/private/gated policy.
9. **ApprovalCase / VerificationCase:** reviewer, evidence links, reason, decision and timestamps.
10. **Favorite / RecentlyViewed / ContactIntent / CTAEvent:** distinct records for user utilities and honest analytics.
11. **Category / Region / Placement:** controlled discovery taxonomy and featured/sponsored placement.
12. **AuditEvent / AbuseReport:** accountable operations and moderation.

**Modeling rules:** Organizations and products need stable IDs/slugs; memberships own permission checks; private evidence is never included in public API responses; CTA event data should be privacy-minimized; use status fields rather than unsafe hard deletion for content requiring audit history.

## 9. Suggested Information Architecture and Web Pages

**Public:** Home; Marketplace/Companies; Tea Products; Tea Categories; Regions; Company Profile; Tea Product Detail; About/How It Works; Sign In/Sign Up; Privacy/Terms/Help.

**Normal-user account:** Dashboard; Profile; Saved Companies/Products; Recently Viewed; Contact Activity; Settings/Privacy.

**Business studio:** Overview; Organization Profile; Tea Catalog; Media & Brochures; Contact Settings; Publishing/Approval Status; Analytics; Team/Permissions (phase dependent).

**Admin:** Platform Overview; Approval Queue; Verification Queue; Organizations; Products/Media; Users; Reports/Moderation; Categories/Regions; Featured/Sponsored; Analytics; Audit Log.

**Proposed mobile-first requirement:** Thorough testing at 320, 360, 375, 390 and 430px plus desktop; make discovery filters, onboarding, contact CTAs and forms usable on real mid-range phones and constrained connections.

## 10. Technical Direction: API First, Ready for a Future Mobile App

**Confirmed architecture goal:** Reuse the **same backend** when a Flutter/other mobile app is built later. Do not bury the business rules only in Next.js UI handlers.

**Proposed stack:**

- **Web:** Next.js App Router + TypeScript + Tailwind CSS, with server-rendered public directory/profile pages for discoverability and performance.
- **Backend:** A standalone **NestJS REST API** (TypeScript), organized by domain (Auth, Users, Organizations, Catalog, Discovery, Contact, Moderation, Analytics). Publish an **OpenAPI contract**.
- **Database:** PostgreSQL with migrations and indexed company/product filters. Start with database-powered search; introduce a dedicated search service if real search volume/relevance needs justify it.
- **Media:** S3-compatible object storage + CDN/image transformation for logos, product imagery, catalogs and galleries.
- **Authentication:** A managed or carefully implemented identity solution with verified email, secure sessions/token flows, recoverability and optional SMS OTP after management decides.
- **Jobs/operations:** background processing for media, notifications and counters; monitoring, automated backups and restore testing.
- **Mobile later:** Flutter consumes the same versioned backend endpoints, authorization policies, taxonomy and data model as web.

Do not commit to vendors or cost-heavy distributed services prematurely. An API-first modular monolith is adequate for an initial release, while preserving the ability to split services later if usage demands it.

## 11. Feature Priorities and Release Plan (Improved)

The original PDF presents five development sequences. The following specifies **what must ship first** versus what can follow, without dropping any original feature from the overall backlog.

### MVP / Phase 1 - Must Have

1. **Foundation:** identity, required name/email/phone, user and business roles, organizational isolation, API, database, media, security, operational backups.
2. **Public discovery:** landing page, company/tea directories, categories/regions, search and core filters, public profiles/product pages.
3. **Manufacturer Studio:** standardized organization profile, catalog/media, editable CTAs, drafts/preview, approval workflow.
4. **Buyer contact:** sign-in gate, required professional contact purpose, resume exact CTA, direct WhatsApp/call/email/website, honest CTA analytics.
5. **Admin and launch:** approval/correction/rejection/suspension, essential business verification, basic moderation, core analytics, mobile accessibility/SEO/performance QA.

### Phase 1.1 - Strong Follow-Up

- User favorites, recently viewed items, contact-click history and richer account privacy settings.
- Improved search ranking/filters, more product attributes, quality dashboards, activity trends.
- More granular company team permissions, verification renewal reminders, content-reporting refinement.

### Phase 2 - Optional Growth Features from PDF

- Higher profile/catalog limits, larger media allowances, advanced organization analytics.
- Featured and clearly labeled sponsored placements.
- Premium subscriptions (only after value and fairness are tested).
- Additional tea-industry information/services that remain distinct from trade checkout.

**Boundary remains fixed at every phase:** No custom company-site builder and no platform-managed orders/payment/fulfillment.

## 12. End-to-End Workflows

### Visitor / buyer

**Browse freely -> search/filter -> view company/product -> choose CTA -> sign in or quick signup -> complete one-time purpose -> resume exact contact action -> communicate externally.**

Registered users can separately bookmark companies/products, revisit history and manage settings.

### Company

**Register representative + organization -> fill fixed profile -> add teas/media/contact channels -> preview -> submit -> admin review -> correct if needed -> approved profile publishes -> maintain catalog and review engagement.**

### Admin

**Receive submission -> check completeness and claims -> request changes/reject/approve -> optionally verify evidence separately -> publish and monitor -> respond to reports or suspend if necessary.**

## 13. Measurement and Quality Gates (Proposed)

### Product KPIs

- Number of **approved, complete** organization profiles (not just signups).
- Number of active tea catalogs and relevant products.
- Search success: searches that lead to profile/product views.
- Browse-to-contact-intent and contact-CTA-click conversion (clearly labeled as clicks).
- Signup completion after a contact gate and drop-off by step.
- Business onboarding completion, average review turnaround, correction rate.
- Profile freshness, duplicate/rejected/suspended rates and moderation turnaround.

### Release QA

- Public pages indexed appropriately; private dashboards and sensitive routes excluded from search.
- Correct original CTA restored after sign-in, back-navigation and failed signup.
- Server denies unauthorized organization access and protected contact destination reads.
- No stored personal phone/email leaks into company analytics or public responses.
- WhatsApp/call/email/website links validated, with safe external-link behavior.
- Upload constraints, rate limits, malicious file controls and abuse workflows tested.
- Responsive layout and accessible keyboard/touch navigation; performance tested on low-bandwidth mobile connections.
- Restore drills and logging/alerts for critical failures.

## 14. Management Decisions Still Needed

These were open in the original PDF or follow from its unfinished operating policies:

| Decision | Suggested default, not yet approved |
| --- | --- |
| **Launch geography** | Assam/India-first directory and onboarding, with data fields ready for international expansion |
| **Launch cohort** | Invite a small, credible mixture of estates, manufacturers, factories, brands, bulk suppliers, exporters and distributors before a public push |
| **Business onboarding evidence** | Basic verified representative and business identity; define which documents are required and kept private |
| **Publication vs badge criteria** | Every public profile admin-approved; a separate, higher-evidence process awards a verification badge |
| **Phone OTP** | Require phone number immediately; decide OTP after weighing deliverability, fraud, and expense |
| **Free profile/product/media limits** | Begin with a fair free allocation, then base increases on observed usage and moderation cost |
| **Paid visibility** | Defer subscriptions; if introduced, sponsor labels must be unambiguous and not imply verification |
| **Website CTA gating** | PDF says gated; reconsider whether external website should be public, but do not silently change current requirement |
| **Enquiry form** | Optional; if used, define consent, anti-spam, delivery and data-retention rules |
| **Brand policy** | One standardized organization profile; define how multiple brands/factories and duplicate names relate |
| **Legal/privacy policy** | Obtain jurisdiction-specific review before collecting evidence and processing personal/contact data |

## 15. Recommended Immediate Next Steps

1. **Approve the MVP boundary and management decisions** above. Assign a named product owner for exceptions.
2. **Design three core journeys first:** guest-to-contact, company onboarding-to-approval, and admin review.
3. **Create the entity schema and permission matrix**, including state transitions, exact CTA gating, privacy and approval policies.
4. **Develop public discovery and core onboarding together**, testing with realistic profiles and product catalogs.
5. **Pilot with a representative group of tea businesses and buyers**, and refine filters, verification friction and contact flows before public launch.

## 16. One-Paragraph Management Summary

**Assam Tea Mandi** is a mobile-first, searchable B2B directory and connection network for the complete tea industry. Businesses manage a standardized company profile and product catalog, subject to admin approval, while visitors browse for free and registered users connect directly through WhatsApp, phone, email or approved links. The platform protects contact actions, supports professional signup with required phone numbers, maintains separate business verification, and provides manufacturer/admin dashboards with privacy-aware analytics. It does **not** manage commerce, orders, payments or fulfillment. An API-first backend supports the web application now and a future mobile app, with growth features added only after a focused pilot validates the core marketplace.

---

*This is a working reference and decision log. “Proposed” sections are recommendations, not accepted scope or commitments. The uploaded six-page PDF remains the baseline source of the confirmed feature inventory.*
