# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Submitted by: Ayush Kumar · Roll Number: 2601070055** (also displayed clearly on the landing page hero and footer; the single source is `ROLL_NUMBER` in [`lib/config.ts`](lib/config.ts)).

Students teach what they know, learn what they need, and pay each other in **time credits instead of money**. Every member starts with **10 credits**. Booking deducts credits immediately; credits reach the mentor **only when the session is completed**; every movement is written to a ledger, so a balance always equals `10 + sum(ledger entries)`.

No login is required: switch between 5 fictional demo members from the header dropdown to test both sides of every session. All data persists in `localStorage` and survives a page refresh.

**Logo:** Ayush's black/white SKILL/SWAP arrow logo, built in code as an inline SVG React component (`components/Logo.tsx`, favicon `app/icon.svg`) — arrows and text only, no box, transparent background — is the brand mark in the header and footer — the written brand name is not shown in the UI. Design direction: bold monochrome editorial (paper background, ink-black type, one signal-yellow accent, arrow motifs, hard offset shadows, Apple-style frosted-glass surfaces — translucent blurred header/cards/inputs over soft ambient glows, with solid fallbacks) built with UI UX Pro Max rules, shadcn/ui components, Tailwind CSS and one Juice-1 design generation adapted into the real app.

## Stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript**
- **Tailwind CSS** with **shadcn/ui** components/patterns (vendored in `components/ui/`: Button, Badge, Card, Input) and Lucide icons
- Design follows UI UX Pro Max rules: clear hierarchy, consistent spacing, accessible contrast, labelled fields, visible focus, responsive at mobile/tablet/desktop with no horizontal scroll
- No backend needed (per the problem statement): state lives in `localStorage`; seed slot times are generated relative to first load so every demo scenario is testable immediately
- **Pure business rules** in [`lib/rules.ts`](lib/rules.ts), fully separated from the UI and covered by unit tests

## Run / test / deploy

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # 22 unit tests for the business rules
npm run build   # production build
npm start       # serve the production build
```

Deploy: import the repo/ZIP into **Vercel** (framework preset: Next.js, no environment variables needed) or run `vercel --prod`. The site opens publicly with no sign-in. Verify the live link in a private/incognito window, then run the demo scenarios below.

## Features (all 5 required modules)

### A. Skill Marketplace
- 14 seeded offers (≥12 required), each with title, mentor, category, level (Beginner/Intermediate/Advanced), duration (30/60 min), credit cost (1–5), average rating + rating count, and open-slot count
- Search by title **or** mentor, category filter, level filter, sorting by credit cost (both ways) and rating — all compose together
- Fully Booked offers (Intro Portfolio Review) are badged with booking disabled; taken/past slots on other offers stay clickable and explain exactly why they are blocked; booking your own offer is blocked with a clear message
- Recommendations based on categories the member has booked before, plus a top-mentor leaderboard (optional differentiators)

### B. Credit Wallet
- Every member starts with 10 credits; balance is **derived**, never stored: `balance = 10 + sum(ledger)`
- Full ledger: booking / refund / earning, with date, signed amount, note and related booking ID
- On-screen reconciliation line, and **CSV export** of the ledger

### C. Session Booking
- Several slots per offer over the next 7 days, one learner per slot; immediate deduction + ledger entry; confirmation dialog shows the unique booking ID
- All five blocks enforced with specific messages (see validation order below): insufficient credits, slot taken, slot in the past, already 3 active bookings, overlapping session, own offer

### D. My Sessions
- Booking ID, skill, mentor, time, duration, credits, status (Booked → Completed / Booked → Cancelled)
- Cancel only while Booked, with a refund preview: **≥2 hours before start = full refund; <2 hours = 50% rounded down** (cost 3 → refund 1). Cancelling frees the slot and records a refund ledger entry (even if it rounds to 0)
- After completion the learner rates 1–5 **once**; a second rating is blocked and the offer's average rating updates immediately

### E. Mentor Desk
- Create an offer (title, category, level, duration, credit cost 1–5, one or more future slots via date-time inputs, add/remove slots); empty/invalid/past/duplicate slots and invalid fields are rejected with specific errors
- Bookings on your offers sorted by start time; mark Booked → Completed **only after the start time** (before = blocked, Cancelled = blocked, already Completed = blocked); on completion the mentor's wallet is credited with a ledger entry

### Throughout
- Demo member switcher; wallet/sessions/mentor desk always follow the selected member, state stays consistent across switching
- Persistence in `localStorage`; **Reset Demo Data** button (Wallet view and footer) re-seeds relative to `Date.now()`
- Success/error toasts (`aria-live`), helpful empty states, semantic HTML, SEO/OpenGraph metadata

## Demo scenarios (for the evaluator)

Seeded balances: Aarav 6 · Priya 11 · Rohan 4 · Sneha 6 · Kabir 3 (each = 10 + their ledger; the Wallet shows the reconciliation).

| Scenario | How to see it |
|---|---|
| Successful booking | As **Aarav Mehta** (default), click any open slot → confirmation with booking ID, balance drops, ledger entry appears |
| Own offer blocked | As Aarav, click a slot on **React Components Deep Dive** |
| Complete + earn + rate | Switch to **Priya Sharma** → Mentor Desk → complete **B-1001** (Python, started 30 min ago) → +2 credits. Switch back to Aarav → My Sessions → rate it; rating again is blocked |
| 50% refund (cost 3 → 1) | Switch to **Rohan Verma** → My Sessions → cancel **B-1002** (Figma, starts in 45 min) |
| Full refund + slot reopens | Switch to **Sneha Iyer** → cancel **B-1003** (Guitar, starts in 5 hr) → full 3 credits back, slot reopens |
| Booking limit (3 active) | **Kabir Singh** already holds 3 active bookings — any 4th booking is blocked |
| Insufficient credits | **Rohan** has 4 credits — a 5-credit **Data Structures** slot is blocked |
| Fully Booked / taken / past | **Intro Portfolio Review** is Fully Booked; taken and past slots explain why they cannot be booked |
| Overlap | As Aarav, book **Data Structures**, then try **Machine Learning** at the same time |
| Cancel Completed blocked | As Aarav, the Completed Spanish session **B-1011** cannot be cancelled; it starts unrated — rate it once in My Sessions |
| Complete before start blocked | As Aarav → Mentor Desk → try completing Kabir's future React booking |
| Complete Cancelled blocked | As Priya → Mentor Desk → try completing cancelled **B-1013** (its Hindi Poetry slot is open again) |
| Invalid offer rejected | Mentor Desk → publish with an empty title, no slot (remove the slot row), a past slot, or two identical slots |
| Persistence | Refresh the page — balances, bookings, ratings and offers remain |

Note: the seeded demo members already have history, so their balances differ from 10; the "starts with 10" rule is visible in every wallet's reconciliation line (`10 + ledger sum = balance`).

## Logic explanation (for the demo/explanation marks)

- **Credit integrity:** balances are never stored. `balanceOf()` in `lib/rules.ts` computes `STARTING_CREDITS + sum(ledger)`, and the only functions that can change state (`bookSession`, `cancelBooking`, `completeBooking`) append the matching ledger entry in the same immutable update. Credits therefore cannot be created, lost, or disagree with the ledger. Booking moves credits out of the learner; they sit "in escrow" (in no wallet) until completion pays the mentor, or cancellation refunds the learner.
- **Validation order** (most specific cause first, so the message explains the real reason): offer/slot exists → own offer → slot in the past → slot taken → 3-active-booking limit → time overlap → insufficient credits.
- **Refund rule:** `refundFor()` returns the full cost when the start is at least 2 hours away, otherwise `Math.floor(cost / 2)` — cost 3 refunds 1, cost 1 refunds 0 (still recorded in the ledger).
- **Slot freeing:** a slot counts as taken only while a Booked/Completed booking holds it, so cancelling automatically reopens it.
- **Rating:** stored on the booking (once only) and folded into the offer's `ratingSum`/`ratingCount`, so the average updates everywhere at once.
- **Time:** all past/future/2-hour checks use the real current time; seed slots are relative to first load, and Reset demo re-seeds relative to now.
- **IDs:** monotonic counters in state keep booking (`B-…`), ledger (`L-…`) and offer IDs unique.

## Project structure

```
app/
  layout.tsx        SEO metadata, root layout
  page.tsx          UI: hero, Marketplace, Wallet, My Sessions, Mentor Desk
  globals.css       Tailwind + focus/toast styles
components/ui/      shadcn/ui Button, Badge, Card, Input
lib/
  config.ts         ROLL_NUMBER, student name, credit constants
  types.ts          typed models (Member, Offer, Booking, LedgerEntry, …)
  rules.ts          pure business rules (booking, refund, ledger, rating, …)
  seed.ts           fictional demo data + scenario map
  utils.ts          cn() + date formatting
tests/
  rules.test.ts     22 unit tests (npm test)
components/
  Logo.tsx          SKILL/SWAP arrow logo drawn in code (inline SVG)
```

## Submission note

- **Completed features:** all five required modules (Marketplace, Credit Wallet, Session Booking, My Sessions, Mentor Desk), localStorage persistence, demo member switching, reset-demo control, plus optional differentiators: recommendations, top-mentor leaderboard, CSV ledger export, an upcoming-sessions schedule view (next 7 days, grouped by day, in My Sessions) and dark mode (light glass by default).
- **AI tools used:** Muse (Anthropic) for implementation/testing and Juice-1 (Tryjuice) for one UI/UX design generation, adapted into the app — both explicitly allowed by the problem statement. No invented claims or numbers from the design generation were carried over.
- **Known issues:** data is demo-only and stored per browser in `localStorage` (no shared backend, so different devices see different data); seeded slot times are relative to first load, so after several days use **Reset Demo Data** to refresh them; the roll number/name live in `lib/config.ts` (`ROLL_NUMBER = "2601070055"`, Ayush Kumar) and are shown on the landing hero.
