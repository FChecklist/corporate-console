# Requirement traceability matrix: corporate-console (12 Dec 2026)

| Requirement (plain) | Evidence (link, not copy) | Status |
|---|---|---|
| Terms and Privacy links (Account and sign-in) are built from the console Terms address, and the console host forwards /terms and /privacy to it; the Home site page itself and game origins are not checked here | tests/terms-privacy-routes.test.ts; public/_redirects | LIVE (0.4.17) |
| Version shown and in releases | tests/release-*.test.ts (per version); releases.json | LIVE |
| Sitemap lists the three public pages | tests/sitemap-content.test.ts; tests/seo.test.ts | LIVE |
| Console error-free in browser | not tested here (Cloudflare script; see Home DEC-P05-014) | NOT MET (owner accepted) |
| Payment OFF | billing screen; owner decision | owner decision |
| Consent before storage | public/core/consent.js; tests | LIVE |

Open: signed-in screens need a test account (owner item).
