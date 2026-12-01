# Phase 5 S5 public Knowledge Hub verification

28 November 2026. Public Knowledge Hub functionality is implemented and locally verified. Phase 5 production acceptance remains open.

## Marketplace and API

- `/learn` includes search, category and tag filters, pagination with query preservation, article cards, and an empty state for the unpopulated CMS. The marketplace navigation links to the directory.
- `/learn/[slug]` displays the approved title and summary, review date, category and tags, optional cover, structured text, sources and related articles from the same category. Article links load a fresh document so WebKit replaces the previous page's canonical metadata.

| API endpoint                             | Purpose                                                          |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `GET /v1/knowledge/articles`             | Paginated title and summary search and published taxonomy facets |
| `GET /v1/knowledge/articles/:slug`       | Approved article and related articles                            |
| `GET /v1/knowledge/articles/:slug/cover` | Revalidated JPEG or PNG cover                                    |
| `GET /v1/knowledge/sitemap`              | Eligible article slugs and review dates                          |

## Eligibility, privacy and SEO

Public reads require an unarchived article with a current approved publication pointer and effective publication and review dates. The directory, filters, related links, detail and sitemap all follow that pointer. Pending and rejected edits preserve the approved page. Private and archived slugs return 404. Responses expose public content and dates, with no editorial account identifiers, notes or historical versions.

The public API validates stored source URLs again and discards unsupported schemes and credentialed links. Article blocks render as text, and source links use `noopener noreferrer`. Cover delivery rechecks article, media, supplier and any applicable product eligibility. The same-origin cover route omits storage identifiers and verifies image bytes through the existing media adapter.

Articles provide a canonical URL, title, approved summary, Open Graph metadata and escaped Article structured data. No public byline is inferred from account records. The marketplace had no sitemap route, so S5 adds `/sitemap.xml` for the directory and eligible articles. Robots advertises it in production. Public API and cover responses use no-store, article pages read fresh data, and the sitemap requires revalidation.

## Verification and database

- Nine focused PostgreSQL integration tests passed for the CMS and public API. They covered the empty CMS, published visibility, search and taxonomy, pagination, pending and rejected revisions, slug stability, source filtering, cover withdrawal, archive and response privacy.
- Two targeted browser checks passed in Chromium and iPhone WebKit with a loopback API fixture. They covered navigation, the empty directory, filter preservation, escaped content, canonical and Open Graph metadata, structured data, cover withdrawal and sitemap exclusion after archive. The article layout was checked at 320, 360, 375, 390, 430 and 1440 pixels.
- Scoped lint, formatting, API and marketplace typechecks and builds, and OpenAPI and TypeScript contract generation passed.
- No migration or seed was needed. The existing local database on port 5433 reports 17 current migrations. A read-only query confirmed 8 demo companies, 24 tea products and zero rows across the five CMS tables. Synthetic articles and covers were used only in isolated verification.

## Remaining acceptance and next milestone

On authorized staging, use human-reviewed content to verify publication, correction and archive through the deployed CMS, API and marketplace. Confirm cover delivery and withdrawal with configured staging storage, canonical URLs and staging noindex, and fresh responses through any reverse proxy or CDN.

The next development milestone is **Phase 6 hardening, pilot and launch readiness**, after the staging acceptance checkpoint for Phase 5.
