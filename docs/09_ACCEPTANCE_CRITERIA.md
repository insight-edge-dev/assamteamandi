# Product Acceptance and Test Matrix

These are cross-phase outcomes. Each build plan selects the applicable subset.

## Identity and roles

- Guest can load public company/product/grade/article/rate listings without login.
- Direct contact destination is not retrievable by guest; server returns appropriate auth requirement.
- Quick signup validates required name, email and phone.
- First contact requests purpose; company/city remain optional.
- Auth flow preserves selected organization/product/rate/channel through redirect and cancellation/retry.
- User A cannot see/change User B's personal details.
- Member of Org A cannot read/update private Org B resources even by guessing IDs.
- Normal user cannot access admin endpoints.

## Public marketplace

- Only approved/published organizations and products appear in public search.
- Company filters return correct roles, locations, specializations and verification badge states.
- Product details show correct category, grade, origin and supplier.
- Empty search, loading, invalid slug and suspended company states are useful and safe.
- Public contact channels are shown as options, while gated destinations follow policy.

## Manufacturers and moderation

- Business creates a draft, previews, submits, receives request for correction and resubmits.
- Admin can approve/reject/request changes and must provide a reason where appropriate.
- An approved company can remain published without automatically receiving 'Verified'.
- Unauthorized company cannot edit another's rates, teas, media or contact channels.
- Sensitive profile edits follow approved re-review policy.
- Moderation actions are audit logged.

## Rate board

- Rate table/card shows grade, SKU, supplier, price if provided, unit, MOQ and validity.
- Withheld price reads 'Request price', not 0.
- Negative quantities/prices and invalid validity intervals rejected.
- Expired rate not presented as a current price.
- Enquire action resolves seller's selected contact after registration and never starts an order.

## Knowledge Hub

- Draft/unapproved articles never appear publicly.
- Published article has author, dates, article body, categories, relevant source links.
- Article edit and review history maintained; private drafts inaccessible publicly.
- Content routes have appropriate canonical/SEO metadata.
- Editorial review can reject unsubstantiated claims.

## Privacy and metrics

- A CTA-click event appears as click in dashboard, not as confirmed WhatsApp message/order.
- User phone/email not automatically shared from registration state.
- Sensitive evidence never appears in public API responses.
- Privacy controls and retention behavior work as defined.

## Accessibility, performance, SEO

- Tested widths 320/360/375/390/430 and desktop; no clipping, scroll traps or offscreen critical CTAs.
- Keyboard focus, labels, contrast, empty states and reduced-motion fallback checked.
- Public company/product/article routes render relevant metadata and canonical URLs.
- Unpublished/private dashboards are not indexed.
- Images optimized and media lazy-loaded appropriately.
- Lighthouse/performance checks recorded; no fabricated benchmark scores.

## Security/operational checks

- API input validation, rate limits and meaningful errors tested.
- Secrets excluded from git and browser bundles.
- Database migrations reversible or rollback documented.
- Local/staging backup and restore simulation demonstrated before production.
- Build, typecheck, lint and relevant automated tests pass for each phase.
