# Security, Privacy, Trust and Moderation

## Identity and privacy

- Store a single identity per person; enforce validated tokens/sessions and account status.
- Full name, email and phone are required for normal-user signup. Purpose required before first company connection; company/city optional.
- Owner decision 18 November 2026: Supabase Auth must confirm both email and phone SMS OTP on the same user before application registration/contact completion. Use authenticated phone update and phone-change confirmation; never create a separate phone account or trust editable metadata/generic confirmed_at as proof.
- Supabase owns password/OTP generation, expiry and verification. NestJS enforces local authorization, suspension, purpose and contact policy. The configurable SMS hook handles delivery only. Strong recovery, resend/attempt limits, raw-body webhook signatures and spending limits remain required; M1 local mocks cannot grant real verification.
- Do not publish user email/phone or automatically forward it to manufacturers on contact clicks.
- Protect personal data with retention rules, account deletion/export policies as legally required, and appropriate access logs.
- Review jurisdiction-specific privacy, advertising and marketplace obligations before public launch; do not treat these notes as legal approval.

## Organization isolation

- Require active organization membership for every private company read/write.
- Admin routes require explicit admin permission; no trust of client-supplied role.
- Public APIs expose only published/approved fields.
- Sensitive verification documents and contact destination resolutions require server authorization.
- Use structured audit records for approvals, suspensions, verification and role changes.

## Contact security

- Never embed protected channel destinations in unauthenticated HTML/JSON and assume a hidden button protects them.
- Check org active/approved status, channel validity, user status and one-time professional-profile requirement on resolve.
- Limit contact-intent lifetime; prevent open redirects and malformed phone or WhatsApp URLs.
- Record a click only as a click, not a delivered message or lead.

## Media, file and content safety

- Validate file type, signature, size and image dimensions; restrict executable uploads.
- Malware scan documents and store private evidence separately from public brochures.
- Use safe filenames/object keys, controlled signed uploads and least-privileged storage access.
- Moderate claims and verify certificates only through a defined evidence workflow.
- Distinguish editorial content and paid placements; cite sources for factual market claims.

## Rate listing integrity

- Required seller identity, normalized grade and update/validity context.
- Optional pricing must not appear as 0 or imply an actual offer.
- Track rate changes and expiration; stale quotes must not masquerade as current.
- Prevent unsubstantiated universal claims such as 'lowest market price'.
- Show supplier-posted and tax/transport conditions with meaningful disclaimers.

## Abuse and spam

- Rate limits for signups, login, contact intents, search and upload.
- Duplicate company detection and ownership/verification dispute process.
- User report mechanism for fake business, abusive listing, copied media, incorrect prices or unsafe advice.
- Admin suspension, correction, evidence record and appeal/escalation path.

## Operational safety

- Restrict database/media access by environment and role.
- Do not put secrets into repository, client bundle, screenshots, fixtures or logs.
- Separate local, staging and production.
- Automated backups and a tested recovery procedure.
- Monitor authentication abuse, API failures and suspicious submission spikes.
- Maintain a vulnerability-update process and dependent-service security review.
