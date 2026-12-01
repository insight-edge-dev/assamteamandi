# Phase 05 - Wholesale Rate Board and Tea Knowledge Hub

## Goal

Extend directory discovery with meaningful supplier-declared pricing information and editorial education, without enabling marketplace commerce.

## Scope: wholesale rate board

- Company rate CRUD for grade, SKU, product association, optional INR/kg price, MOQ, validity, conditions, last confirmed.
- Public searchable rates with supplier identity and transparent freshness.
- Enquire CTA integrated with protected contact flow.
- Automatic expiration behavior and company renewal/editing workflow.
- Admin moderation and rate change audit.

## Scope: knowledge content

- Admin/editor CMS for articles, categories, tags and structured content.
- Draft, review, publish, correct and archive states.
- Author/reviewer, publication/last-reviewed dates and source links.
- Public /learn index and article pages with SEO metadata, accessible longform layouts and related directory links.
- Initial articles should be original and human fact-reviewed; no unsourced generated market facts.

## Acceptance

- Rate with blank price displays Request price, not free/zero.
- Invalid validity/negative prices/MOQ rejected.
- Expired listing not shown as current and cannot be represented as lowest market price.
- Rate CTA preserves supplier/rate intent after login; does not create order/payment.
- Draft article remains private; published article includes provenance and review date.
- Articles are independent editorial content, not copied competitor text or covert sponsored material.

## Dependencies

Phases 00-04, especially organization identity, protected contact and moderation.
