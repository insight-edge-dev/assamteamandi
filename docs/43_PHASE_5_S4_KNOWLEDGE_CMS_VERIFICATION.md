# Phase 5 S4 Knowledge Hub CMS verification

28 November 2026. The private Admin editorial CMS is implemented and verified locally. Phase 5 remains open.

## Admin screens

- `/knowledge` lists articles with pagination, title or slug search, and category and workflow-status filters. `/knowledge/new` creates a draft. `/knowledge/:id` edits the working revision, previews current and historical versions privately, shows the approved revision, and handles submission, decisions and archive.
- Articles contain a title, summary, heading and paragraph blocks, source links, category, optional tags and an optional approved public image reference. Private previews show the cover reference.
- `/knowledge/taxonomy` creates, renames, deactivates and reactivates categories and tags. Article and taxonomy slugs stay stable after creation. Deactivation preserves existing references and prevents use of inactive terms in new saves and approvals.

## API

All endpoints are under `/v1/admin/knowledge` and use the existing admin bridge and session.

| Endpoints                                                                      | Purpose                                                     |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `GET /articles`, `POST /articles`                                              | List or create articles                                     |
| `GET /articles/:id`, `GET /articles/:id/revisions/:version`                    | Read the current or historical private preview              |
| `POST /articles/:id/edit`, `POST /articles/:id/submit`                         | Save a draft or submit a version for review                 |
| `POST /articles/:id/decision`, `POST /articles/:id/archive`                    | Approve, request corrections, reject, or archive an article |
| `GET /taxonomy/:kind`, `POST /taxonomy/:kind`, `POST /taxonomy/:kind/:id/edit` | Manage categories and tags                                  |

## Editorial security

Every request requires a current explicit `AdminAccess` grant. Writes recheck the grant in the database transaction. Approval requires an independent administrator who neither contributed to nor submitted the reviewed version. A submitted revision is fixed. Concurrent or stale writes fail with a conflict, and corrections and rejections require a reason.

The publication pointer changes only after approval. Drafts, pending revisions and rejected edits leave the approved version intact. Archive removes future discovery eligibility and keeps historical content and decisions. History records authors, submitters, reviewers, reasons, dates and archive actors.

The API rejects markup and unsupported source URLs. Previews render text blocks and validated HTTP(S) links. The CMS never fetches source links. Submission requires article content and at least one source. The optional cover must reference an eligible, approved public image at save and approval.

## Migration and preservation

`202611280011_knowledge_cms` adds five tables for articles, versions, categories, tags and revision-tag associations. Foreign keys, unique slugs and version constraints protect referential integrity.

A fresh backup restored all 42 original tables, including migration history, to an isolated database. The migration passed rehearsal and was applied only to the project database on PostgreSQL port 5433. All 41 pre-existing data-table fingerprints matched after rehearsal and local application, preserving the 8 demo companies and 24 tea products. All 17 migrations are current. The five CMS tables are empty.

Backup `tmp/phase5-s4-before-3111a0cdb0b7.dump`, 150,242 bytes, SHA-256 `3e281d85750c155a3fe9657262ac8b65b7b9a14603068527d36662acf6b37f27`.

## Tests passed

- Six focused PostgreSQL integration tests exercised real Admin login with isolated identities, draft privacy, article and taxonomy changes, duplicate slugs, unsafe content and URL validation, independent approval, revoked grants, concurrency, audit history, published-version preservation and archive.
- Two targeted Admin tests passed in Chromium and WebKit with a loopback API fixture. They exercised draft creation, structured inputs, private preview, submission, filters and reviewer feedback at widths of 320, 360, 375, 390, 430 and 1440 pixels.
- Scoped lint and formatting, Prisma validation, OpenAPI and TypeScript contract generation, and API and Admin typechecks and builds passed.

## Next task

Implement **Phase 5 S5 public Knowledge Hub discovery**. Use the approved-revision eligibility predicate to build the public API and `/learn` index and article pages with category and tag discovery, editorial provenance, source links and search metadata. Recheck cover eligibility at delivery and verify that archived articles and private revisions are excluded. Publish initial articles only through human editorial review.
