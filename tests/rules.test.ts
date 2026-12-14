/**
 * Unit tests for the pure business rules (lib/rules.ts + lib/seed.ts).
 * Run with: npm test
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeBookings,
  averageRating,
  balanceOf,
  bookSession,
  cancelBooking,
  completeBooking,
  createOffer,
  filterOffers,
  isFullyBooked,
  ledgerSum,
  openSlots,
  rateBooking,
  refundFor,
} from "../lib/rules";
import { buildSeed } from "../lib/seed";
import type { AppState } from "../lib/types";

const NOW = new Date("2026-12-14T09:00:00.000Z");
const seed = (): AppState => buildSeed(NOW);
const offer = (s: AppState, id: string) => s.offers.find((o) => o.id === id)!;
const openSlotId = (s: AppState, offerId: string) =>
  openSlots(s, offer(s, offerId), NOW)[0].id;

test("seed: >=12 offers, 5 members, fully-booked offer exists", () => {
  const s = seed();
  assert.ok(s.offers.length >= 12);
  assert.equal(s.members.length, 5);
  assert.ok(isFullyBooked(s, offer(s, "offer-portfolio"), NOW));
  for (const o of s.offers) {
    assert.ok(o.creditCost >= 1 && o.creditCost <= 5);
    assert.ok([30, 60].includes(o.durationMin));
    assert.ok(o.slots.length >= 1);
  }
});

test("seed: every balance reconciles and nobody breaks the rules", () => {
  const s = seed();
  for (const m of s.members) {
    assert.equal(balanceOf(s, m.id), 10 + ledgerSum(s, m.id), m.name);
    assert.ok(balanceOf(s, m.id) >= 0, m.name);
    assert.ok(activeBookings(s, m.id).length <= 3, m.name);
  }
  // Known demo balances
  assert.equal(balanceOf(s, "m-aarav"), 6);
  assert.equal(balanceOf(s, "m-priya"), 11);
  assert.equal(balanceOf(s, "m-rohan"), 4);
  assert.equal(balanceOf(s, "m-sneha"), 6);
  assert.equal(balanceOf(s, "m-kabir"), 3);
  assert.equal(activeBookings(s, "m-kabir").length, 3);
  assert.equal(activeBookings(s, "m-aarav").length, 1);
});

test("booking success: deducts immediately, ledger entry, unique ID", () => {
  const s = seed();
  const slotId = openSlotId(s, "offer-excel"); // Kabir, 2 credits
  const r = bookSession(s, "m-aarav", "offer-excel", slotId, NOW);
  assert.ok(r.ok);
  assert.equal(balanceOf(r.value.state, "m-aarav"), 4);
  const entry = r.value.state.ledger.at(-1)!;
  assert.equal(entry.type, "booking");
  assert.equal(entry.amount, -2);
  assert.equal(entry.bookingId, r.value.booking.id);
  assert.ok(!s.bookings.some((b) => b.id === r.value.booking.id));
});

test("block 1: insufficient credits (Rohan has 4, Data Structures costs 5)", () => {
  const s = seed();
  const r = bookSession(s, "m-rohan", "offer-ds", openSlotId(s, "offer-ds"), NOW);
  assert.ok(!r.ok && r.code === "insufficient-credits");
});

test("block 2: slot taken (fully booked portfolio)", () => {
  const s = seed();
  const taken = offer(s, "offer-portfolio").slots[0];
  const r = bookSession(s, "m-kabir", "offer-portfolio", taken.id, NOW);
  // Kabir is at the limit too, but "taken" is checked first.
  assert.ok(!r.ok && r.code === "slot-taken");
});

test("block 3: slot in the past", () => {
  const s = seed();
  const past = offer(s, "offer-python").slots[0]; // started 30 min ago
  const r = bookSession(s, "m-sneha", "offer-python", past.id, NOW);
  assert.ok(!r.ok && r.code === "slot-past");
});

test("block 4: already 3 active bookings (Kabir)", () => {
  const s = seed();
  const r = bookSession(s, "m-kabir", "offer-hindi", openSlotId(s, "offer-hindi"), NOW);
  assert.ok(!r.ok && r.code === "booking-limit");
});

test("block 5: overlap with an existing session", () => {
  const s = seed();
  // Aarav books Data Structures at +6h, then ML at +6h must clash.
  const ds = bookSession(s, "m-aarav", "offer-ds", offer(s, "offer-ds").slots[1].id, NOW);
  assert.ok(ds.ok);
  const ml = bookSession(ds.value.state, "m-aarav", "offer-ml", offer(s, "offer-ml").slots[0].id, NOW);
  assert.ok(!ml.ok && ml.code === "overlap");
});

test("block 6: booking your own offer", () => {
  const s = seed();
  const r = bookSession(s, "m-aarav", "offer-react", openSlotId(s, "offer-react"), NOW);
  assert.ok(!r.ok && r.code === "own-offer");
});

test("refund rule: full >=2h, 50% rounded down inside 2h", () => {
  const in5h = new Date(NOW.getTime() + 5 * 3600e3).toISOString();
  const in1h = new Date(NOW.getTime() + 1 * 3600e3).toISOString();
  const exactly2h = new Date(NOW.getTime() + 2 * 3600e3).toISOString();
  assert.equal(refundFor(3, in5h, NOW), 3);
  assert.equal(refundFor(3, exactly2h, NOW), 3);
  assert.equal(refundFor(3, in1h, NOW), 1); // floor(3/2)
  assert.equal(refundFor(1, in1h, NOW), 0);
  assert.equal(refundFor(5, in1h, NOW), 2);
});

test("cancel >=2h: full refund, slot reopens, ledger entry", () => {
  const s = seed(); // Sneha -> Guitar in exactly 5h, cost 3
  const r = cancelBooking(s, "B-1003", "m-sneha", NOW);
  assert.ok(r.ok);
  assert.equal(r.value.refund, 3);
  assert.equal(balanceOf(r.value.state, "m-sneha"), 9);
  assert.ok(openSlots(r.value.state, offer(r.value.state, "offer-guitar"), NOW)
    .some((slot) => slot.id === "offer-guitar-slot-2"));
  // Someone else can now take the freed slot.
  const rebook = bookSession(r.value.state, "m-priya", "offer-guitar", "offer-guitar-slot-2", NOW);
  assert.ok(rebook.ok);
});

test("cancel <2h: 50% refund rounded down (Rohan, cost 3 -> 1)", () => {
  const s = seed();
  const r = cancelBooking(s, "B-1002", "m-rohan", NOW);
  assert.ok(r.ok);
  assert.equal(r.value.refund, 1);
  assert.equal(balanceOf(r.value.state, "m-rohan"), 5);
});

test("cancel Completed / already Cancelled is blocked", () => {
  const s = seed();
  const completed = cancelBooking(s, "B-1011", "m-aarav", NOW);
  assert.ok(!completed.ok && completed.code === "already-completed");
  const cancelled = cancelBooking(s, "B-1013", "m-sneha", NOW);
  assert.ok(!cancelled.ok && cancelled.code === "already-cancelled");
});

test("completion: mentor earns only after start time", () => {
  const s = seed();
  // Python B-1001 started 30 min ago -> Priya can complete and earns 2.
  const before = balanceOf(s, "m-priya");
  const done = completeBooking(s, "B-1001", "m-priya", NOW);
  assert.ok(done.ok);
  assert.equal(balanceOf(done.value.state, "m-priya"), before + 2);
  assert.equal(done.value.state.ledger.at(-1)!.type, "earning");
  // Completing again is blocked.
  const again = completeBooking(done.value.state, "B-1001", "m-priya", NOW);
  assert.ok(!again.ok);
});

test("completion blocked before start and for Cancelled sessions", () => {
  const s = seed();
  const future = completeBooking(s, "B-1007", "m-aarav", NOW); // React in 6h
  assert.ok(!future.ok && future.code === "not-started");
  const cancelled = completeBooking(s, "B-1013", "m-priya", NOW);
  assert.ok(!cancelled.ok && cancelled.code === "cancelled");
  const wrongMentor = completeBooking(s, "B-1001", "m-rohan", NOW);
  assert.ok(!wrongMentor.ok && wrongMentor.code === "not-mentor");
});

test("credits do not move at booking time", () => {
  const s = seed();
  const mentorBefore = balanceOf(s, "m-kabir");
  const r = bookSession(s, "m-aarav", "offer-excel", openSlotId(s, "offer-excel"), NOW);
  assert.ok(r.ok);
  assert.equal(balanceOf(r.value.state, "m-kabir"), mentorBefore);
});

test("rating: once only, average updates, blocked before completion", () => {
  const s = seed();
  const done = completeBooking(s, "B-1001", "m-priya", NOW);
  assert.ok(done.ok);
  const avgBefore = averageRating(offer(done.value.state, "offer-python"));
  const rated = rateBooking(done.value.state, "B-1001", "m-aarav", 5);
  assert.ok(rated.ok);
  const python = offer(rated.value.state, "offer-python");
  assert.equal(python.ratingCount, 6);
  assert.ok(Math.abs(averageRating(python) - 29 / 6) < 1e-9);
  assert.notEqual(averageRating(python), avgBefore);
  const second = rateBooking(rated.value.state, "B-1001", "m-aarav", 1);
  assert.ok(!second.ok && second.code === "already-rated");
  // Seeded already-rated session (Rohan's completed DS session)
  const seeded = rateBooking(s, "B-1010", "m-rohan", 3);
  assert.ok(!seeded.ok && seeded.code === "already-rated");
  // Default member's seeded Completed session starts unrated, rates once
  const spanish = rateBooking(s, "B-1011", "m-aarav", 5);
  assert.ok(spanish.ok);
  assert.equal(offer(spanish.value.state, "offer-spanish").ratingCount, 5);
  // Cancelled sessions carry no rating and cannot be rated;
  // cancelling a booked session never creates a rating
  const cancelledRate = rateBooking(s, "B-1013", "m-sneha", 5);
  assert.ok(!cancelledRate.ok && cancelledRate.code === "not-completed");
  const cancelled = cancelBooking(s, "B-1003", "m-sneha", NOW);
  assert.ok(cancelled.ok);
  assert.equal(cancelled.value.booking.rating, null);
  // Booked (not completed) session cannot be rated
  const early = rateBooking(s, "B-1003", "m-sneha", 5);
  assert.ok(!early.ok && early.code === "not-completed");
});

test("create offer: valid offer appears; invalid inputs rejected", () => {
  const s = seed();
  const future = new Date(NOW.getTime() + 48 * 3600e3).toISOString();
  const base = {
    title: "Chess Openings", category: "Academics", level: "Beginner" as const,
    durationMin: 30, creditCost: 2, slotStartsAt: [future], description: "",
  };
  const ok = createOffer(s, "m-aarav", base, NOW);
  assert.ok(ok.ok);
  assert.equal(ok.value.state.offers.length, s.offers.length + 1);

  const cases: Array<[Partial<typeof base>, string]> = [
    [{ title: "  " }, "invalid-title"],
    [{ category: "Nope" }, "invalid-category"],
    [{ creditCost: 0 }, "invalid-cost"],
    [{ creditCost: 6 }, "invalid-cost"],
    [{ durationMin: 45 }, "invalid-duration"],
    [{ slotStartsAt: [] }, "no-slots"],
    [{ slotStartsAt: [""] }, "invalid-slot"],
    [{ slotStartsAt: [new Date(NOW.getTime() - 3600e3).toISOString()] }, "past-slot"],
    [{ slotStartsAt: [future, future] }, "duplicate-slot"],
    [{ slotStartsAt: [new Date(NOW.getTime() + 8 * 24 * 3600e3).toISOString()] }, "slot-too-far"],
  ];
  for (const [patch, code] of cases) {
    const r = createOffer(s, "m-aarav", { ...base, ...patch }, NOW);
    assert.ok(!r.ok && r.code === code, `expected ${code}`);
  }
});

test("marketplace: search + category + level + sort compose", () => {
  const s = seed();
  const byMentor = filterOffers(s, { query: "priya", category: "All", level: "All", sort: "recommended" }, NOW);
  assert.ok(byMentor.length >= 3 && byMentor.every((o) => o.mentorId === "m-priya"));

  const combo = filterOffers(s, { query: "", category: "Programming", level: "Advanced", sort: "cost-asc" }, NOW);
  assert.deepEqual(combo.map((o) => o.id).sort(), ["offer-ds", "offer-ml"]);

  const cheapFirst = filterOffers(s, { query: "", category: "All", level: "All", sort: "cost-asc" }, NOW);
  for (let i = 1; i < cheapFirst.length; i++)
    assert.ok(cheapFirst[i].creditCost >= cheapFirst[i - 1].creditCost);

  const topRated = filterOffers(s, { query: "", category: "All", level: "All", sort: "rating-desc" }, NOW);
  for (let i = 1; i < topRated.length; i++)
    assert.ok(averageRating(topRated[i]) <= averageRating(topRated[i - 1]));

  const none = filterOffers(s, { query: "zzzz", category: "All", level: "All", sort: "recommended" }, NOW);
  assert.equal(none.length, 0);
});

test("full journey keeps every wallet reconciled", () => {
  let s = seed();
  const step = (r: { ok: boolean; value?: { state: AppState } }) => {
    assert.ok(r.ok);
    s = r.value!.state;
    for (const m of s.members)
      assert.equal(balanceOf(s, m.id), 10 + ledgerSum(s, m.id));
  };
  step(bookSession(s, "m-aarav", "offer-excel", openSlotId(s, "offer-excel"), NOW));
  step(cancelBooking(s, "B-1002", "m-rohan", NOW));
  step(completeBooking(s, "B-1001", "m-priya", NOW));
  const rated = rateBooking(s, "B-1001", "m-aarav", 4);
  assert.ok(rated.ok);
});

test("seed timings: 30m-ago completion, 45m 50%-refund, 5h full-refund, past slot, overlap pair", () => {
  const s = seed();
  const mins = (iso: string) => (new Date(iso).getTime() - NOW.getTime()) / 60000;
  const byId = (id: string) => s.bookings.find((b) => b.id === id)!;
  assert.equal(mins(byId("B-1001").startsAt), -30); // complete immediately
  assert.equal(byId("B-1001").status, "Booked");
  assert.equal(mins(byId("B-1002").startsAt), 45); // <2h refund test
  assert.equal(byId("B-1002").creditCost, 3);
  assert.equal(mins(byId("B-1003").startsAt), 300); // 5h full-refund test
  assert.equal(byId("B-1003").creditCost, 3);
  // Unbooked past slot exactly 1 hour ago (Excel)
  const pastSlot = offer(s, "offer-excel").slots[0];
  assert.equal(mins(pastSlot.startsAt), -60);
  const r = bookSession(s, "m-aarav", "offer-excel", pastSlot.id, NOW);
  assert.ok(!r.ok && r.code === "slot-past");
  // Overlapping pair: Data Structures and ML share a start time
  assert.equal(offer(s, "offer-ds").slots[1].startsAt, offer(s, "offer-ml").slots[0].startsAt);
  // Every offer has a slot within the next 7 days; default member can book now
  for (const o of s.offers)
    assert.ok(o.slots.some((sl) => mins(sl.startsAt) > 0 && mins(sl.startsAt) <= 7 * 24 * 60), o.id);
  assert.ok(activeBookings(s, "m-aarav").length < 3);
  // No learner overlaps among seeded active bookings
  for (const m of s.members) {
    const act = activeBookings(s, m.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    for (let i = 1; i < act.length; i++) {
      const prevEnd = new Date(act[i - 1].startsAt).getTime() + act[i - 1].durationMin * 60000;
      assert.ok(new Date(act[i].startsAt).getTime() >= prevEnd, m.name);
    }
  }
});

test("scenario 1: new member with 10 credits books 3-credit session -> 7 + ledger", () => {
  const s0 = seed();
  const s: AppState = {
    ...s0,
    members: [...s0.members, { id: "m-fresh", name: "Fresh Member", headline: "", initials: "FM" }],
  };
  assert.equal(balanceOf(s, "m-fresh"), 10);
  const slotId = openSlotId(s, "offer-figma"); // 3 credits
  const r = bookSession(s, "m-fresh", "offer-figma", slotId, NOW);
  assert.ok(r.ok);
  assert.equal(balanceOf(r.value.state, "m-fresh"), 7);
  const entry = r.value.state.ledger.at(-1)!;
  assert.equal(entry.type, "booking");
  assert.equal(entry.amount, -3);
  assert.equal(entry.bookingId, r.value.booking.id);
  assert.ok(entry.note.includes("Figma"));
  // Slot is now taken for everyone else
  const again = bookSession(r.value.state, "m-priya", "offer-figma", slotId, NOW);
  assert.ok(!again.ok && again.code === "slot-taken");
});
