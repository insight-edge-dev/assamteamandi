# Product Requirements Document

Status: working specification. Confirmed features from original six-page Tea Industry Marketplace PDF (10 Nov 2026) and subsequent Assam Tea Mandi discussions. New improvements and phasing proposals are marked as recommended.

## 1. Core product

Build a searchable non-transactional tea-industry marketplace. Businesses self-register organizations, build fixed-format professional profiles, catalog their teas and publish approved contact destinations. Guests explore for free. Registered users complete progressive registration and connect directly with suppliers. Admins govern listing quality and verification.

### Audience

- Tea manufacturers, processing factories, estates/gardens and brands.
- Wholesalers, distributors, bulk suppliers and exporters.
- Buyers, traders, professional users and other people researching tea businesses.
- Editors, moderators, admins and superadmins.

### Non-goals

No cart, checkout, order creation, marketplace payment, commissions on trade, logistics, shipping, fulfillment, managed negotiations, custom company-site builder or guaranteed lead conversion.

## 2. Guest discovery requirements

- Homepage featuring search, tea category/region exploration and selected approved companies.
- Company directory with pagination, active/approved-only results and search by name, location, business role, tea specialization and verified status.
- Public company profile with logo, cover, name, location, roles, history, capabilities, tea catalog, gallery, public brochures/certificates and contact CTA choices.
- Public tea product pages and category listings. Product records include name, tea type, grade, origin, images, descriptions and specifications.
- Explore featured manufacturers, relevant regions and publicly approved business facts.
- Public SEO pages for listings, tea categories, regions and educational articles.

Recommended extensions: product search across company and tea attributes; multi-role business categorization; readable URLs, freshness indicators, breadcrumb navigation and relevant filters.

## 3. Registered user requirements

- Quick registration: full name, email and phone number, all mandatory.
- Sign-in, secure logout, recovery and email verification.
- Before first company contact: required purpose, optional company name and city/location; collect once, allow future editing.
- Contact-gated destination access and exact-action resume after registration/login.
- Dashboard for profile/account settings, favorites of companies and tea products, recently viewed listings and contact-click history.
- Privacy controls and ability to manage history and saved items.
- Stored phone and email not automatically disclosed to suppliers on CTA clicks.

Contact-click history records only triggered contact actions, not a confirmed WhatsApp send, call, delivered email, sale or trade.

## 4. Manufacturer and organization requirements

- Representative registers organization with legal and public/trading names, business roles and representative details.
- Single standardized public profile template with logo, banner, story, location, operations, capabilities, services and contact channels.
- Tea catalog add/edit/archive: categories, grade, origin, images, descriptions, specifications.
- Media gallery, PDF catalogs and relevant public certifications.
- Contact settings: editable WhatsApp, phone, email, official website and social links.
- Draft/preview/submit/review/corrections/rejection/approval workflow before public launch.
- Dashboard with profile, product manager, media manager, contact channels, publishing status, team access and aggregate engagement analytics.
- Team members can only manage allowed organizations.

Recommended: organizations can optionally own multiple brands, while a single standard organization profile remains the main public identity. Risky edits reenter review; published current profile can remain visible until new version is approved.

## 5. Contact behavior

All destinations are protected by server authorization after registered-user authentication and purpose completion, as per original PDF.

- WhatsApp: open editable prefilled company/product enquiry.
- Call: launch device dialer.
- Email: launch mail client.
- Website: open company's external site.
- Optional form: send enquiry to company if enabled. Does not create a platform-negotiation inbox.

Do not share user registration contact data automatically. Log privacy-minimized CTA-event metadata and preserve action context across signup.

## 6. Admin and trust requirements

- Dashboard to view/manage users and misuse reports.
- Organization approval, correction, rejection, suspension and reinstatement.
- Separate documentary business verification process and badge status.
- Moderation of companies, tea products, gallery, brochures and company claims.
- Category, region, featured/sponsored listing configuration.
- Analytics of registrations, approved/published companies, search usage, profile views, product interest and CTA clicks.
- Role-based permissions, organization isolation, protected contact endpoints, email verification, anti-spam/rate limits, safe uploads, audit records, backups and recovery.

Verification badge does not guarantee product quality or future trade performance. Sponsored placement must never imply verification.

## 7. Wholesale Tea Rate Board - newly requested

Supplier-maintained informational listings, such as grade, SKU, optional price/kg, minimum quantity, packaging, origin, availability status, price validity, last update and contact action. Guest can inspect public rates; contacting the seller follows normal signup rules. Company dashboard can edit/unpublish rates. Admin can moderate false, stale or misleading listings.

No cart, online order or payment. Price is indicative or supplier-posted, not a guaranteed transaction offer. The quote may explicitly exclude tax/transport and become unavailable after expiration. Do not claim a global market rate from a single seller's listing.

## 8. Tea Knowledge Hub - newly requested

SEO-friendly, mobile-first educational pages and timely industry articles edited by platform staff. Categories: getting started, tea grades and types, sourcing, buying, auctions, manufacturing, quality testing, blending, storage, packaging, branding, marketing, regional heritage, market analysis, terminology and regulatory explainers.

Each article has headline, slug, excerpt, author/reviewer, publication date, last verified date, body, categories, tags, sources/citations and editorial status. Subject-matter review required for factual, technical or legal assertions. Use original writing, not reused competitor copy. Link to appropriate public category and manufacturer listings where useful.

## 9. Key quality measures

- Approved complete business profiles, product coverage and searchable categories.
- Search-to-profile engagement.
- Contact-intent and completed CTA-click conversion; never claim these are transactions.
- Signup and first-contact completion rates.
- Company profile setup and approval turnaround.
- Public rate freshness and percentage with known validity.
- Article engagement and review freshness.
- Spam/abuse response time, accessibility, performance and error rates.

## 10. Scope and feature sequencing

MVP: core identity, public search/profile/catalog, manufacturer self-service and approvals, direct contact, admin safety, basic rate board, initial admin-curated knowledge articles.

Follow-up: favorites, recently viewed, contact history UI, detailed analytics, advanced filters, team roles, richer content, industry education.

Later: premium listing/media upgrades, sponsored placement, advanced insights, subscriptions and more industry services without crossing the no-checkout boundary.

All PDF features remain in the product backlog even when proposed for post-MVP.
