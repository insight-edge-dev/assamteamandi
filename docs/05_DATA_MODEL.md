# Initial Domain Data Model (Conceptual)

## Implemented Phase 2 local schema (23 November 2026 review)

The owner subsequently authorized additive local implementation. Migrations `202611180001_identity_sessions` and `202611180002_contact_intents` add AppUser, ProfessionalProfile, WebSession, AuthCredential, PhoneVerificationReservation, ContactChannel, ContactIntent and CTAEvent. AppUser is created/reconciled only from an authoritative provider user with both confirmations. Session JSON contains onboarding context/CSRF, while AES-GCM encrypted provider credentials are stored separately to serialize refresh safely.

Contact destinations are encrypted and private. Composite channel/product relationships enforce supplier scoping. An intent stores an expiring random-proof hash, optional bound issuer/subject, selected channel revision and canonical target UUIDs. Authentication binds ownership with one conditional update; later accounts cannot take over an existing selection. One unique CTAEvent per resolved intent records a click only. No production contact channels or test suppliers were seeded locally. Phone reservations do not prove uniqueness inside Supabase and do not enable the blocked phone-change path.

Both migrations passed in isolated databases before application locally. All 15 pre-existing domain-table fingerprints match the pre-Phase-2 backup; 8 organizations/24 teas remain. Supabase-managed schemas are untouched. See docs/20_PHASE_2_LOCAL_WEB_VERIFICATION.md; the inventory below includes future, unimplemented entities.

This is the expected entity inventory and constraints. Phase 2 owner decision on 18 November 2026 selects Supabase Auth and mandatory email/phone verification; this does not authorize migrations in Milestone 1. Prisma owns only application tables. Keep a unique logical `(Supabase issuer, user UUID)` identity map to a separate application UUID; no FK/trigger into Supabase-managed `auth.users`, so local Docker application PostgreSQL stays independent. See docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md for the proposed additive schema and production strategy. Do not reset, reseed or replace existing data.

Phase 1 exception approved by the owner on 17 November 2026: discovery entities may be migrated with UUID identifiers, separate publication/verification states and no identity integration or private verification cases. Identity, memberships and verification workflows remain deferred. Product URLs are supplier-scoped; slug history preserves redirects. Demo organizations stay unverified and must be excluded from production public queries.

## Users and permissions

### User

id, full_name, email_normalized (unique), phone_e164 (required), identity_provider_subject (unique), email_verified_at, phone_verified_at (nullable), status, created_at, updated_at.

### ProfessionalProfile

user_id (unique FK), purpose (required before contact), company_name (optional), city (optional), completed_at, updated_at.

### OrganizationMembership

id, user_id, organization_id, role (owner/editor/analyst), status (invited/active/revoked), invited_by, created_at.
Unique active membership per user and organization. Permission check requires an active membership.

### Favorite / RecentView

user_id, target_type (organization/product), target_id, timestamps; no duplicate favorites. Recently viewed is optional post-MVP and must support privacy deletion.

## Organizations and identity

### Organization

id, legal_name, public_name, slug (unique), description, address fields, locality/city/state/country, website, media_logo_id, media_cover_id, capabilities, profile_status, created_by_user_id, approved_at, published_at, updated_at.

### OrganizationRole

organization_id, business_role_taxonomy_id (many-to-many). One company can have several roles.

### Brand

id, organization_id, public_name, slug scoped to organization, description, media_id, status. Optional; prevents duplicate legal company listings for multiple brands.

### VerificationCase

id, organization_id, status (unverified/pending/verified/expired/revoked), reviewer_user_id, reviewed_at, expiry_at, reason, private_evidence_asset_ids.

Private evidence is forbidden in public profile API responses.

## Products and offers

### TeaProduct

id, organization_id, brand_id (optional), slug, title, tea_type_id, grade_id, origin_region_id, description, specification_json (validated), status, created_at, updated_at, published_at.
Unique slug within organization and stable public identifier.

### TeaProductMedia

product_id, media_asset_id, sort_order, alt_text.

### WholesaleRate

id, organization_id, product_id (optional), grade_id, sku (supplier-scoped), currency (default INR), price_per_kg_decimal (nullable), price_visibility, min_quantity_kg_decimal (nullable), available_quantity_kg_decimal (nullable; distinct from MOQ), packaging_notes, conditions, tax_included (nullable), delivery_included (nullable), valid_from, valid_until, last_confirmed_at, status, created_at, updated_at.

Constraints: price and quantities cannot be negative; valid_until >= valid_from; currency/unit explicit; no public display as current after validity cutoff; price may be omitted without blocking enquiry.

### ContactChannel

id, organization_id, type (whatsapp/phone/email/website/social), destination_private_or_protected, is_active, priority, updated_at. Normalize and validate destinations before access.

## Media and education

### MediaAsset

id, organization_id (nullable for platform editor assets), storage_key, visibility (public/private), mime_type, byte_size, width/height, alt_text, scan_status, moderation_status, uploaded_by, created_at.

### Brochure / Certification

id, organization_id, media_asset_id, title, claim_type, public_visibility, evidence_review_status, expiry_at (optional).

### Article

id, slug (unique), title, excerpt, body_structured, author_user_id, reviewer_user_id, category_id, cover_media_id, seo_title, seo_description, status, published_at, last_reviewed_at, updated_at.

### ArticleSource / ArticleTag

article_id, source_title, source_url, accessed_at, citation_text; article_id, tag_id.

No copying of competing site text. Editorial content must be original, source checked and appropriately attributed.

## Moderation, discovery and analytics

### ApprovalCase

id, target_type, target_id, submission_version, submitted_by, status, reviewer_id, decision_reason, reviewed_at, created_at. An approved version should not be confused with the current unapproved edit draft.

### BusinessRole / TeaType / Grade / Region / Category

Controlled taxonomy IDs, labels, slugs, status, display order, optional parent_id. Do not hardcode user-supplied categories as a single uncontrolled free-text field.

### FeaturePlacement

id, entity_type, entity_id, placement_type (editorial/paid), label, starts_at, ends_at, created_by. Sponsored placement must be visibly disclosed.

### ContactIntent

id, user_id (nullable until login), organization_id, product_id (optional), rate_id (optional), channel_type, source_path, opaque_session_reference, expires_at, status. Do not store raw sensitive destination in client-visible intent.

### CTAEvent / ProfileView / SearchEvent

id, pseudonymous_actor_id (nullable), organization_id, target_id, event_type, created_at. Define privacy retention. Clicks do not prove message delivery.

### AbuseReport / AuditEvent

Reports include reporter, target, reason, state and resolution. Audit events include actor, action, entity, timestamp and minimal before/after metadata. Never log passwords, OTPs or private evidence contents.

## Indexing and constraints

- Index organization status/region/role and products by tea type/grade/origin/status.
- Composite index for rate status/grade/validity and organization.
- Unique normalized email, organization slug, article slug and org-scoped SKU where appropriate.
- Foreign keys enforce organization ownership; service authorization enforces tenant access.
- Soft/archive states for published content needing moderation history; privacy deletion handled through dedicated retention policy.
- Avoid storing real sensitive documents in seed/demo fixtures.
