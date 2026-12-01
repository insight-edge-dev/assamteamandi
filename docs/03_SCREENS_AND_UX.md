# Information Architecture and Screen Specifications

## Public route map

| Page                 | Suggested path                            | Content and key actions                                                                                         |
| -------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Home                 | /                                         | Search hero, industry explainer, categories, featured businesses, current rates preview, educational highlights |
| Company directory    | /companies                                | Search, business role, region, verification and tea specialty filters                                           |
| Company profile      | /companies/:slug                          | Identity, capabilities, tea catalog, gallery, brochures, certificates, rates, direct contact                    |
| Tea products         | /teas                                     | Discover products by tea type, grade, origin and supplier                                                       |
| Tea detail           | /companies/:companySlug/teas/:productSlug | Product pictures/specs, manufacturer link, protected enquiry                                                    |
| Tea categories       | /categories/:slug                         | Explanation and discoverable related teas/suppliers                                                             |
| Regions              | /regions/:slug                            | Region description and matching businesses/teas                                                                 |
| Wholesale rate board | /wholesale-rates                          | Supplier-owned grade, SKU, optional INR/kg, MOQ, updated/valid-until filters                                    |
| Rate detail          | /wholesale-rates/:id                      | Conditions, validity, seller profile, protected direct enquiry                                                  |
| Knowledge Hub        | /learn                                    | Browse articles by topic, featured guides and search                                                            |
| Knowledge article    | /learn/:slug                              | Author, last reviewed, sources, related topics, supplier discovery links                                        |
| How it works         | /how-it-works                             | Guest, buyer and business workflows                                                                             |
| Auth                 | /sign-in, /sign-up                        | Quick registration and resume contact intent                                                                    |
| Policy/support       | /privacy, /terms, /contact, /help         | Core information and trust policies                                                                             |

Routes are proposals; do not lock them until the first sitemap review.

## Normal-user area

- /dashboard: profile and account summary.
- /dashboard/saved: bookmarked companies/products.
- /dashboard/recent: recently viewed listings.
- /dashboard/contacts: recorded contact-button clicks, accurately labeled.
- /dashboard/settings: personal details, purpose, privacy, history controls, verification, security.

## Manufacturer Studio

- /studio: onboarding progress and overview.
- /studio/company: legal/trading names, roles, addresses, about, capabilities.
- /studio/teas: list/add/edit/archive tea products.
- /studio/rates: list/add/edit/archive supplier rates, expiration and last-updated indicators.
- /studio/media: gallery, brochures, public certificates, asset status.
- /studio/contact: WhatsApp, phone, email, website, social links.
- /studio/publishing: preview, submit, correction notes, approval status.
- /studio/analytics: profile/product/rate views and CTA clicks.
- /studio/team: organization members, invitation, permissions (may launch after MVP).

## Admin

- /admin: KPIs and moderation queue.
- /admin/organizations: profiles and lifecycle states.
- /admin/reviews: pending corrections, products, rate listings and media.
- /admin/verification: private evidence and badge states.
- /admin/users: accounts and restrictions.
- /admin/taxonomy: business categories, tea grades, types, regions.
- /admin/featured: editorial and visibly labeled sponsored placements.
- /admin/content: knowledge article editor, review, publishing, sources.
- /admin/reports: user abuse/content reports, audit records.
- /admin/analytics: privacy-aware platform metrics.

## Components and interaction rules

### Header

Search entry, Marketplace, Wholesale Rates, Learn Tea, For Businesses, account/login. Mobile nav uses compact accessible menu. Persistent language support is optional; launch content in English unless localization approved.

### Directory cards

Logo/image, company title, city/state, role chips, tea specializations, verified badge if earned. Link entire card to detail. Avoid fabricated star ratings and imaginary reviews.

### Company detail

Show company name, approved identity information, relevant categories, verified badge only with actual evidence, update date, about/capabilities, catalog, image gallery, certificates and accessible CTA bar. On mobile use a clear sticky contact button only when it does not obscure content.

### Rate board

Desktop: table with Grade, SKU, Supplier, Price/kg (optional), MOQ, Valid Until, Action. Mobile: responsive rate cards or horizontally accessible table with meaningful labels. Always display unit/currency, updated timestamp and seller identity. Differentiate rate not disclosed from expired.

### Knowledge Hub

Topic navigation; article cards with title, short excerpt, editor/reviewer and review date. Article detail contains table of contents for long guides, cited links, related glossary items and related manufacturer discovery (clearly separated from editorial text).

### States

Every interactive screen requires initial/loading/empty/error/success cases. Suspended/unpublished profiles never appear as live. Search zero-results explains how to broaden filters. Permission errors are informative but do not expose protected data.

## Design direction

- Premium but trustworthy industry utility, not flashy e-commerce.
- Restrained Assam-tea palette: deep botanical green, warm cream, dark charcoal, limited accent gold; finalize brand colors after logo selection.
- Use authentic licensed tea garden, factory and leaf photos; avoid fake manufacturer facilities.
- Crisp readable sans-serif UI and accessible data tables; use typography hierarchy for long guides.
- No gratuitous animations that affect product-search performance.
- Real mobile tests at 320, 360, 375, 390, 430 px and desktop, including iPhone Safari and Android Chrome.
- Color contrast, keyboard support, descriptive image alt text, touch targets, visible focus and reduced-motion behavior.

## Suggested navigation and homepage sequence

1. Hero and one prominent marketplace search.
2. Browse by company type and tea category.
3. Approved/featured manufacturers.
4. Wholesale rate preview with freshness badge.
5. Region discovery.
6. Tea education/article highlights.
7. How the marketplace works for buyer/company.
8. Manufacturer registration CTA.
9. Footer with policies and contact/support.
