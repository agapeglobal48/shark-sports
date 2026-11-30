# Mako Sports – build plan

Based on *MAKO Sports – Screen-by-Screen Functional Specification v1.0* (26 Nov 2026).
Phases follow section 15 of that document. Section numbers (§) point back to it.

Status key: ✅ done · 🟡 partly done · ⬜ not started

Look and feel: the original dark Mako theme (black/navy, cyan, Anton headings).
Surridge Sport is a reference for layout and flow only. Their wording, photos,
logos, range names and claims are not copied.

---

## What already exists

| Area | Status | Notes |
|---|---|---|
| Storefront shell, header, mega menu, footer | 🟡 | No CMS control yet (§4.1, §7.18) |
| Catalogue: categories, brands, products, colours, variants, media | 🟡 | No sport/audience/range/collection, no draft/scheduled states (§7.3–7.4) |
| Shop listing, filters, search | 🟡 | Size and price filters only; no SKU search (§4.2–4.3) |
| Product page with variant picker | 🟡 | No related products or per-product size chart link (§4.4) |
| Size guides (15 products) | 🟡 | Measurements still to be supplied (§4.5) |
| Register, log in, log out | 🟡 | No password reset, email verification or consent records (§4.6) |
| Cart (browser) and Stripe checkout | 🟡 | No promo codes, delivery methods or server cart (§4.9–4.11) |
| My orders | 🟡 | No order detail page, invoice or tracking (§4.12–4.13) |
| Admin: dashboard, products, taxonomy, orders | 🟡 | Only one admin role; no audit log (§7.1–7.7, §7.20, §7.22) |
| Kit Builder front end (sport → product → design → colourway → customise, Locker Room) | 🟡 | Saved in the browser only; not stored on the server or reviewable by staff (§6) |

---

## Phase 1 – Foundation ✅
Exit: products can be published and browsed; core roles work.
Done 28 Nov 2026. Email sending needs RESEND_API_KEY and EMAIL_FROM on Railway (see server/.env.example); until then staff invitations show a link to copy, and password-reset emails are not sent.

| Step | Work | Spec |
|---|---|---|
| ✅ 1.1 | Catalogue taxonomy: sport, audience (men/women/youth), range, collections. Product status: draft, scheduled, published, archived. Short description and SEO fields | §7.3, §7.4 |
| ✅ 1.2 | Shop filters for sport, audience, range and colour; pagination; SKU search | §4.2, §4.3 |
| ✅ 1.3 | Product page: per-product size guide, care and related products | §4.4, §4.5 |
| ✅ 1.4 | Accounts: forgot/reset password, email verification, terms and marketing consent records, rate limits | §4.6 |
| ✅ 1.5 | Staff roles and permissions (product, inventory, order, sales, support, super admin) | §2, §7.1, §7.20 |
| ✅ 1.6 | Audit log of admin actions | §7.22 |
| ✅ 1.7 | CMS: homepage banners/slides, content pages, menu and footer links | §4.1, §7.18 |

## Phase 2 – B2C commerce ✅
Exit: a customer can complete and track a purchase end to end.

| Step | Work | Spec |
|---|---|---|
| ✅ 2.1 | Address book and profile editing | §4.7 |
| ✅ 2.2 | Wishlist | §4.8 |
| ✅ 2.3 | Server-side cart, guest-cart merge, promo codes | §4.9 |
| ✅ 2.4 | Delivery methods and charges at checkout | §4.10 |
| ✅ 2.5 | Separate order, payment and shipment statuses; order detail, invoice, tracking | §4.11–4.13, §8.4 |
| ✅ 2.6 | Transactional emails (order, payment, dispatch) | §9 |
| ✅ 2.7 | Contact form with reference numbers; newsletter sign-up with consent | §4.15, §4.16 |

## Phase 3 – Admin operations ✅
Exit: the team can run the store day to day.

| Step | Work | Spec |
|---|---|---|
| ✅ 3.1 | Inventory: stock movements with reasons, low-stock alerts | §7.6 |
| ✅ 3.2 | Fulfilment: shipments, carriers, tracking | §7.15 |
| ✅ 3.3 | Payments and refunds through Stripe | §7.8 |
| ✅ 3.4 | Returns and exchanges (customer request + admin processing) | §4.14, §7.16 |
| ✅ 3.5 | Promotions and discount codes | §7.17 |
| ✅ 3.6 | Customer management | §7.9 |
| ✅ 3.7 | Dashboard KPIs, reports and CSV export | §7.2, §7.19, §12 |

## Phase 4 – B2B (clubs, schools, organisations) ✅
Exit: an organisation can submit and accept a quote and create an order.

| Step | Work | Spec |
|---|---|---|
| ✅ 4.1 | Organisation application and admin approval | §5.1, §7.10 |
| ✅ 4.2 | Organisation dashboard, users and invitations | §5.2, §5.3 |
| ✅ 4.3 | Teams and rosters (with spreadsheet import) | §5.4, §7.11 |
| ✅ 4.4 | Bulk order requests | §5.5 |
| ✅ 4.5 | Quotations: build, issue, accept, convert to order | §5.6, §7.14 |
| ✅ 4.6 | Organisation orders | §5.7 |

## Phase 5 – Custom Kit Builder (server side) ✅
Exit: a team can submit a versioned kit design and take it through to a quote and order.

| Step | Work | Spec |
|---|---|---|
| ✅ 5.1 | Save designs to the account (drafts, versions) instead of the browser | §6.1–6.3, §6.7 |
| ✅ 5.2 | Artwork upload to secure storage with review status | §6.4 |
| ✅ 5.3 | Roster, personalisation and size/quantity matrix | §6.5, §6.6 |
| ✅ 5.4 | Submission and status tracking for the customer | §6.8, §8.3 |
| ✅ 5.5 | Admin: kit templates and options | §7.12 |
| ✅ 5.6 | Admin: request review, artwork approval, send to quote | §7.13 |

## Phase 6 – Optimisation
Advanced analytics, multi-warehouse, automation, better 3D preview, ERP (only if needed).

---

## Decisions needed from Mako (§14.2)

| Decision | Needed before | Current assumption |
|---|---|---|
| Email provider (e.g. Resend, SendGrid, Postmark) | 1.4, 2.6 | None set up |
| Target market and currency | ✅ 2.4 | UK, GBP |
| Payment provider | ✅ 2.5 | Stripe (already in use) |
| Delivery services and prices | 2.4, 3.2 | Not set |
| Returns policy and window | ✅ 3.4 | Not set (see `client/src/content/business.js`) |
| Custom kit pricing and minimum quantities | 4.5, 5.x | "Prices on request" |
| B2B payment terms (upfront, deposit, invoice) | ✅ 4.5 | Upfront |
| How organisations are verified | ✅ 4.1 | Manual review |
| Whether youth roster details are stored | 4.3, 5.3 | Name, number and size only |
| Business details (legal name, address, email) | Launch | Placeholders in `business.js` |
