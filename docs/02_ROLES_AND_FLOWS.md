# Roles, Permissions, and Core User Journeys

## Roles and abilities

| Role            | Browse | Direct CTA         | Save items | Manage company    | Review listings | Platform config |
| --------------- | ------ | ------------------ | ---------- | ----------------- | --------------- | --------------- |
| Guest           | Yes    | No                 | No         | No                | No              | No              |
| Normal user     | Yes    | Yes, after purpose | Yes        | No                | No              | No              |
| Company Owner   | Yes    | Yes                | Yes        | Own org           | No              | No              |
| Company Editor  | Yes    | Yes                | Yes        | Assigned org only | No              | No              |
| Admin/Moderator | Yes    | Permission based   | Yes        | Moderation only   | Yes             | Limited         |
| Super Admin     | Yes    | Permission based   | Yes        | Policy-controlled | Yes             | Yes             |

Important: company and normal-user accounts share one identity model; one person may be a buyer and company representative. Authorization derives from membership and role, never only from client-supplied user type.

## Flow A: Guest discovery to direct contact

1. Explore homepage, directory, filters, public company and product.
2. Select contact method and capture a short-lived, validated contact intent (company, optional product, channel, source).
3. If unauthenticated, display login/quick registration.
4. Collect full name, email and phone. Verify according to approved policy; no contact data leak.
5. Ask purpose on first contact, with optional company/city; persist completion.
6. Validate destination again on server; record CTA click without interpreting it as a message or lead.
7. Open WhatsApp with editable prefilled text, phone dialer, mail client or approved external website.
8. If contact method was removed, show an honest message and alternative verified channels.

Edge cases: session expiry, stale product, suspended organization, duplicate clicks, invalid phone/WhatsApp URL, denied consent, cancelled auth, mobile deep link fallback.

## Flow B: Manufacturer onboarding

1. Representative registers and creates organization.
2. Enters legal/public names, roles, address and capabilities.
3. Uploads logo/cover; creates products/media/brochures/certificates and contact channels.
4. Sees profile completeness checklist and preview; saves draft.
5. Submits. Backend locks submission version and creates approval record.
6. Admin requests corrections/rejects/approves. Company receives status and reasons.
7. If approved, public profile and allowed teas become discoverable.
8. Owner edits content and sees views, product interest and CTA clicks; changes requiring reapproval are queued.

Edge cases: duplicate organization, abandoned draft, invalid contact channels, rejected media, owner ownership dispute, suspended business, changed public claims.

## Flow C: Admin moderation

1. Admin opens pending submissions queue.
2. Checks required structured fields, business claims and media for violations.
3. Approves, requests corrections with actionable notes, or rejects with reason.
4. Separately reviews identity/registration evidence for verification badge.
5. Maintains categories/regions and feature placement.
6. Responds to abuse reports and can suspend a business or individual rate item.
7. Logs acting admin, action, previous/new status and reason.

## Flow D: Wholesale rates

1. Approved company owner/editor enters tea grade/SKU, optional public price, unit, MOQ, validity and conditions.
2. Validate nonnegative fields, company authorization and listing status.
3. Publish according to moderation policy; show company identity and updated date.
4. Guest browses grade/price/MOQ filters.
5. Logged-in user clicks Enquire; same protected contact flow as other company CTAs.
6. When rate expires, exclude it from current pricing results or label historical according to approved product policy.

## Flow E: Educational article

1. Authorized platform editor drafts article with author, topic, source links, images and SEO metadata.
2. Responsible reviewer checks technical claims, originality and relevant references.
3. Approves and publishes, or returns for correction.
4. Public page can suggest related grade glossary items, categories, and relevant manufacturers.
5. Editor periodically reviews, corrects and archives outdated advice; maintain visible updated/verified dates.

## Source-of-truth states

- Organization: draft, submitted, changes_requested, rejected, approved, suspended, archived.
- Verification: unverified, pending, verified, expired, revoked.
- Product/rate/article: draft, pending_review, published, rejected, archived.
- Contact intent: created, ready, opened, expired, cancelled (opened does not mean successfully contacted).

These status names are proposed API conventions and may be refined before migration.
