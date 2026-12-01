# Phase 3 S2c: protected contact settings

Date: 25 November 2026. Status: local slice verified.

An organization owner can save WhatsApp, phone, email or website destinations through versioned NestJS Studio routes. The API validates destination syntax, encrypts values with the existing AES-GCM vault and returns only channel type, status and availability. It never returns plaintext to the Studio page. Every new or changed channel is disabled and returned to DRAFT for review. Changing a destination updates the channel revision, making earlier contact intents unusable. Other members can view channel status, while only an OWNER can change a destination. The Next.js contact settings page is noindex and uses the narrow same-origin proxy.

Verification: PostgreSQL health passed at 127.0.0.1:5433; four migrations current. OpenAPI and shared TypeScript contracts regenerated. 45 isolated integration tests passed, including invalid phone, encrypted storage, no response leakage, foreign-account denial, EDITOR write denial and stale-intent invalidation after replacement. Strict typecheck, lint, formatting, production build and 40 unit tests passed. A full 70-test Chromium/iPhone WebKit regression suite passed, including contact settings guest state at 320, 360, 375, 390, 430, 768, 1024 and 1440px with no horizontal overflow and loaded brand fonts.

No production contact destination was added or exposed. Contact-channel approval, moderation, and real-provider end-to-end acceptance remain outstanding. This slice does not complete Phase 3.
