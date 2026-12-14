/**
 * SkillSwap business rules — pure functions, no UI, no storage.
 *
 * Every state change (booking, cancellation, completion, rating, offer
 * creation) goes through this file, so the wallet and the ledger can never
 * disagree: a member's balance is always DERIVED as
 *   STARTING_CREDITS + sum(their ledger entries)
 * and is never stored separately.
 *
 * All functions are immutable: they return a brand-new AppState.
 */
import {
  FULL_REFUND_WINDOW_MS,
  MAX_ACTIVE_BOOKINGS,
  STARTING_CREDITS,
} from "./config";
import type {
  AppState,
  Booking,
  LedgerEntry,
  LedgerType,
  Level,
  Offer,
  OfferInput,
  Result,
  Slot,
} from "./types";

const fail = (code: string, message: string): Result<never> => ({
  ok: false,
  code,
  message,
});
const succeed = <T>(value: T): Result<T> => ({ ok: true, value });

/* ------------------------------------------------------------------ */
/* Wallet / ledger                                                     */
/* ------------------------------------------------------------------ */

export function ledgerFor(state: AppState, memberId: string): LedgerEntry[] {
  return state.ledger
    .filter((e) => e.memberId === memberId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function ledgerSum(state: AppState, memberId: string): number {
  return state.ledger
    .filter((e) => e.memberId === memberId)
    .reduce((sum, e) => sum + e.amount, 0);
}

/** Balance is derived, never stored — reconciliation holds by construction. */
export function balanceOf(state: AppState, memberId: string): number {
  return STARTING_CREDITS + ledgerSum(state, memberId);
}

export function reconciles(state: AppState, memberId: string): boolean {
  return balanceOf(state, memberId) === STARTING_CREDITS + ledgerSum(state, memberId);
}

function appendLedger(
  state: AppState,
  memberId: string,
  type: LedgerType,
  amount: number,
  bookingId: string,
  note: string,
  now: Date,
): AppState {
  const entry: LedgerEntry = {
    id: `L-${state.nextLedgerSeq}`,
    memberId,
    type,
    amount,
    bookingId,
    createdAt: now.toISOString(),
    note,
  };
  return {
    ...state,
    ledger: [...state.ledger, entry],
    nextLedgerSeq: state.nextLedgerSeq + 1,
  };
}

export function ledgerToCsv(state: AppState, memberId: string): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [
    ["Entry ID", "Date", "Type", "Amount (credits)", "Booking ID", "Note"],
    ...ledgerFor(state, memberId)
      .slice()
      .reverse()
      .map((e) => [e.id, e.createdAt, e.type, e.amount, e.bookingId, e.note]),
  ];
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}

/* ------------------------------------------------------------------ */
/* Offers / slots                                                      */
/* ------------------------------------------------------------------ */

export function averageRating(offer: Offer): number {
  return offer.ratingCount === 0 ? 0 : offer.ratingSum / offer.ratingCount;
}

/** A slot is taken while a Booked or Completed booking holds it. */
export function slotBooking(
  state: AppState,
  slotId: string,
): Booking | undefined {
  return state.bookings.find(
    (b) => b.slotId === slotId && b.status !== "Cancelled",
  );
}

export type SlotState = "open" | "taken" | "past";

export function slotState(state: AppState, slot: Slot, now: Date): SlotState {
  if (new Date(slot.startsAt).getTime() <= now.getTime()) return "past";
  if (slotBooking(state, slot.id)) return "taken";
  return "open";
}

export function openSlots(state: AppState, offer: Offer, now: Date): Slot[] {
  return offer.slots.filter((s) => slotState(state, s, now) === "open");
}

export function isFullyBooked(
  state: AppState,
  offer: Offer,
  now: Date,
): boolean {
  return openSlots(state, offer, now).length === 0;
}

export type SortKey = "recommended" | "cost-asc" | "cost-desc" | "rating-desc";

export interface MarketplaceFilters {
  query: string;
  category: string; // "All" or a category name
  level: string; // "All" or a Level
  sort: SortKey;
}

/** Search + category + level + sort all compose (AND semantics). */
export function filterOffers(
  state: AppState,
  filters: MarketplaceFilters,
  now: Date,
): Offer[] {
  const q = filters.query.trim().toLowerCase();
  const memberName = (id: string) =>
    state.members.find((m) => m.id === id)?.name.toLowerCase() ?? "";

  const matched = state.offers.filter((offer) => {
    if (filters.category !== "All" && offer.category !== filters.category)
      return false;
    if (filters.level !== "All" && offer.level !== filters.level)
      return false;
    if (
      q &&
      !offer.title.toLowerCase().includes(q) &&
      !memberName(offer.mentorId).includes(q)
    )
      return false;
    return true;
  });

  const byRating = (a: Offer, b: Offer) =>
    averageRating(b) - averageRating(a) || b.ratingCount - a.ratingCount;
  switch (filters.sort) {
    case "cost-asc":
      return matched.sort((a, b) => a.creditCost - b.creditCost || byRating(a, b));
    case "cost-desc":
      return matched.sort((a, b) => b.creditCost - a.creditCost || byRating(a, b));
    case "rating-desc":
      return matched.sort(byRating);
    default:
      // Recommended: bookable offers first, then best rated.
      return matched.sort((a, b) => {
        const aFull = isFullyBooked(state, a, now) ? 1 : 0;
        const bFull = isFullyBooked(state, b, now) ? 1 : 0;
        return aFull - bFull || byRating(a, b);
      });
  }
}

/* ------------------------------------------------------------------ */
/* Booking                                                             */
/* ------------------------------------------------------------------ */

export function activeBookings(state: AppState, learnerId: string): Booking[] {
  return state.bookings.filter(
    (b) => b.learnerId === learnerId && b.status === "Booked",
  );
}

function overlaps(
  startA: number,
  durationA: number,
  startB: number,
  durationB: number,
): boolean {
  const endA = startA + durationA * 60000;
  const endB = startB + durationB * 60000;
  return startA < endB && startB < endA; // touching endpoints do not clash
}

/**
 * Validation order (most specific cause first, so the message always
 * explains the real reason):
 *   1. offer/slot exists   2. own offer        3. slot in the past
 *   4. slot taken          5. 3-booking limit  6. time overlap
 *   7. insufficient credits
 */
export function validateBooking(
  state: AppState,
  learnerId: string,
  offerId: string,
  slotId: string,
  now: Date,
): Result<{ offer: Offer; slot: Slot }> {
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) return fail("offer-not-found", "That offer no longer exists.");
  const slot = offer.slots.find((s) => s.id === slotId);
  if (!slot) return fail("slot-not-found", "That time slot no longer exists.");

  if (offer.mentorId === learnerId)
    return fail(
      "own-offer",
      "You cannot book your own offer. Switch to another demo member to book this session.",
    );

  const startsAt = new Date(slot.startsAt).getTime();
  if (startsAt <= now.getTime())
    return fail(
      "slot-past",
      "That slot is in the past. Please pick a future slot.",
    );

  if (slotBooking(state, slot.id))
    return fail(
      "slot-taken",
      "That slot is already taken by another learner. Please pick a different slot.",
    );

  const active = activeBookings(state, learnerId);
  if (active.length >= MAX_ACTIVE_BOOKINGS)
    return fail(
      "booking-limit",
      `Booking limit reached: you already have ${MAX_ACTIVE_BOOKINGS} active bookings. Cancel or complete one before booking another.`,
    );

  const clash = active.find((b) =>
    overlaps(
      startsAt,
      offer.durationMin,
      new Date(b.startsAt).getTime(),
      b.durationMin,
    ),
  );
  if (clash)
    return fail(
      "overlap",
      `That time overlaps your existing session ${clash.id}. Please pick a slot that does not clash.`,
    );

  const balance = balanceOf(state, learnerId);
  if (balance < offer.creditCost)
    return fail(
      "insufficient-credits",
      `Not enough credits: this session costs ${offer.creditCost} credits but your balance is ${balance}. Earn credits by teaching, or pick a cheaper session.`,
    );

  return succeed({ offer, slot });
}

/** Books a slot: credits are deducted immediately with a ledger entry. */
export function bookSession(
  state: AppState,
  learnerId: string,
  offerId: string,
  slotId: string,
  now: Date,
): Result<{ state: AppState; booking: Booking }> {
  const check = validateBooking(state, learnerId, offerId, slotId, now);
  if (!check.ok) return check;
  const { offer, slot } = check.value;

  const booking: Booking = {
    id: `B-${state.nextBookingSeq}`,
    offerId: offer.id,
    slotId: slot.id,
    learnerId,
    mentorId: offer.mentorId,
    startsAt: slot.startsAt,
    durationMin: offer.durationMin,
    creditCost: offer.creditCost,
    status: "Booked",
    rating: null,
    createdAt: now.toISOString(),
  };

  let next: AppState = {
    ...state,
    bookings: [...state.bookings, booking],
    nextBookingSeq: state.nextBookingSeq + 1,
  };
  next = appendLedger(
    next,
    learnerId,
    "booking",
    -offer.creditCost,
    booking.id,
    `Booked "${offer.title}"`,
    now,
  );
  return succeed({ state: next, booking });
}

/* ------------------------------------------------------------------ */
/* Cancellation + refund                                               */
/* ------------------------------------------------------------------ */

/**
 * 2-hour rule: cancelling at least 2 hours before the start refunds the
 * full cost; inside 2 hours it refunds 50% rounded DOWN (cost 3 -> 1).
 */
export function refundFor(
  creditCost: number,
  startsAt: string,
  now: Date,
): number {
  const msUntilStart = new Date(startsAt).getTime() - now.getTime();
  return msUntilStart >= FULL_REFUND_WINDOW_MS
    ? creditCost
    : Math.floor(creditCost / 2);
}

export function cancelBooking(
  state: AppState,
  bookingId: string,
  learnerId: string,
  now: Date,
): Result<{ state: AppState; booking: Booking; refund: number }> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return fail("not-found", "That booking no longer exists.");
  if (booking.learnerId !== learnerId)
    return fail("not-yours", "You can only cancel your own bookings.");
  if (booking.status === "Completed")
    return fail(
      "already-completed",
      "This session is already Completed and cannot be cancelled.",
    );
  if (booking.status === "Cancelled")
    return fail("already-cancelled", "This booking is already Cancelled.");

  const refund = refundFor(booking.creditCost, booking.startsAt, now);
  // Cancelling never creates or keeps a rating.
  const updated: Booking = { ...booking, status: "Cancelled", rating: null };
  let next: AppState = {
    ...state,
    bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
  };
  // A refund entry is recorded even when the refund rounds down to 0,
  // so the ledger tells the whole story. Cancelling frees the slot
  // because slotBooking() ignores Cancelled bookings.
  const offer = state.offers.find((o) => o.id === booking.offerId);
  next = appendLedger(
    next,
    learnerId,
    "refund",
    refund,
    booking.id,
    `Refund for cancelled "${offer?.title ?? "session"}" (${refund} of ${booking.creditCost} credits)`,
    now,
  );
  return succeed({ state: next, booking: updated, refund });
}

/* ------------------------------------------------------------------ */
/* Completion + rating                                                 */
/* ------------------------------------------------------------------ */

/**
 * Credits reach the mentor ONLY here — at completion, never at booking.
 * A session can be completed only by its mentor, only while Booked, and
 * only once its start time has passed.
 */
export function completeBooking(
  state: AppState,
  bookingId: string,
  mentorId: string,
  now: Date,
): Result<{ state: AppState; booking: Booking }> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return fail("not-found", "That booking no longer exists.");
  if (booking.mentorId !== mentorId)
    return fail(
      "not-mentor",
      "Only the mentor of this session can mark it Completed.",
    );
  if (booking.status === "Cancelled")
    return fail(
      "cancelled",
      "A Cancelled session cannot be marked Completed.",
    );
  if (booking.status === "Completed")
    return fail("already-completed", "This session is already Completed.");
  if (now.getTime() < new Date(booking.startsAt).getTime())
    return fail(
      "not-started",
      "This session has not started yet. It can be marked Completed only after its start time.",
    );

  const updated: Booking = { ...booking, status: "Completed" };
  let next: AppState = {
    ...state,
    bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
  };
  const offer = state.offers.find((o) => o.id === booking.offerId);
  next = appendLedger(
    next,
    mentorId,
    "earning",
    booking.creditCost,
    booking.id,
    `Earned for teaching "${offer?.title ?? "session"}"`,
    now,
  );
  return succeed({ state: next, booking: updated });
}

/** One rating per completed session; the offer average updates at once. */
export function rateBooking(
  state: AppState,
  bookingId: string,
  learnerId: string,
  rating: number,
): Result<{ state: AppState; booking: Booking }> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking) return fail("not-found", "That booking no longer exists.");
  if (booking.learnerId !== learnerId)
    return fail("not-yours", "You can only rate your own sessions.");
  if (booking.status !== "Completed")
    return fail(
      "not-completed",
      "You can rate this session only after the mentor marks it Completed.",
    );
  if (booking.rating !== null)
    return fail(
      "already-rated",
      `You already rated this session ${booking.rating}/5. Each session can be rated only once.`,
    );
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return fail("invalid-rating", "Please choose a rating from 1 to 5 stars.");

  const updated: Booking = { ...booking, rating };
  const next: AppState = {
    ...state,
    bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
    offers: state.offers.map((o) =>
      o.id === booking.offerId
        ? { ...o, ratingSum: o.ratingSum + rating, ratingCount: o.ratingCount + 1 }
        : o,
    ),
  };
  return succeed({ state: next, booking: updated });
}

/* ------------------------------------------------------------------ */
/* Mentor desk: create offer                                           */
/* ------------------------------------------------------------------ */

export const CATEGORIES = [
  "Programming",
  "Design",
  "Music",
  "Language",
  "Academics",
  "Communication",
  "Creative",
  "Business",
] as const;

export const LEVELS: Level[] = ["Beginner", "Intermediate", "Advanced"];

export function validateOfferInput(
  input: OfferInput,
  now: Date,
): Result<OfferInput> {
  if (input.title.trim().length < 3)
    return fail("invalid-title", "Please give your offer a title of at least 3 characters.");
  if (!(CATEGORIES as readonly string[]).includes(input.category))
    return fail("invalid-category", "Please choose a category.");
  if (!LEVELS.includes(input.level))
    return fail("invalid-level", "Please choose a level: Beginner, Intermediate or Advanced.");
  if (input.durationMin !== 30 && input.durationMin !== 60)
    return fail("invalid-duration", "Duration must be 30 or 60 minutes.");
  if (
    !Number.isInteger(input.creditCost) ||
    input.creditCost < 1 ||
    input.creditCost > 5
  )
    return fail("invalid-cost", "Credit cost must be a whole number between 1 and 5.");
  if (input.slotStartsAt.length === 0)
    return fail("no-slots", "Add at least one time slot for your offer.");

  const seen = new Set<number>();
  for (const iso of input.slotStartsAt) {
    const t = new Date(iso).getTime();
    if (!iso || Number.isNaN(t))
      return fail("invalid-slot", "One of the time slots is empty or invalid. Please set a date and time for every slot.");
    if (t <= now.getTime())
      return fail("past-slot", "Every time slot must be in the future. Please fix the slot that is in the past.");
    if (t > now.getTime() + 7 * 24 * 3600e3)
      return fail("slot-too-far", "Time slots must be within the next 7 days. Please pick an earlier slot.");
    const minute = Math.floor(t / 60000);
    if (seen.has(minute))
      return fail("duplicate-slot", "Two slots have the same date and time. Please remove the duplicate slot.");
    seen.add(minute);
  }
  return succeed({ ...input, title: input.title.trim() });
}

export function createOffer(
  state: AppState,
  mentorId: string,
  input: OfferInput,
  now: Date,
): Result<{ state: AppState; offer: Offer }> {
  const check = validateOfferInput(input, now);
  if (!check.ok) return check;
  const valid = check.value;

  const offer: Offer = {
    id: `offer-${state.nextOfferSeq}`,
    title: valid.title,
    mentorId,
    category: valid.category,
    level: valid.level,
    durationMin: valid.durationMin as 30 | 60,
    creditCost: valid.creditCost,
    ratingSum: 0,
    ratingCount: 0,
    description:
      valid.description.trim() ||
      "A friendly peer-to-peer session. Bring your questions!",
    slots: valid.slotStartsAt
      .slice()
      .sort()
      .map((iso, i) => ({
        id: `offer-${state.nextOfferSeq}-slot-${i + 1}`,
        startsAt: new Date(iso).toISOString(),
      })),
  };

  return succeed({
    state: {
      ...state,
      offers: [offer, ...state.offers],
      nextOfferSeq: state.nextOfferSeq + 1,
    },
    offer,
  });
}

/* ------------------------------------------------------------------ */
/* Differentiators: recommendations + leaderboard                      */
/* ------------------------------------------------------------------ */

/** Suggests open offers in categories the member has booked before. */
export function recommendations(
  state: AppState,
  memberId: string,
  now: Date,
  limit = 3,
): Offer[] {
  const bookedCategories = new Set(
    state.bookings
      .filter((b) => b.learnerId === memberId && b.status !== "Cancelled")
      .map((b) => state.offers.find((o) => o.id === b.offerId)?.category)
      .filter(Boolean) as string[],
  );
  if (bookedCategories.size === 0) return [];
  return state.offers
    .filter(
      (o) =>
        o.mentorId !== memberId &&
        bookedCategories.has(o.category) &&
        !isFullyBooked(state, o, now),
    )
    .sort((a, b) => averageRating(b) - averageRating(a))
    .slice(0, limit);
}

export interface MentorStanding {
  memberId: string;
  completed: number;
  earned: number;
}

export function leaderboard(state: AppState): MentorStanding[] {
  return state.members
    .map((m) => ({
      memberId: m.id,
      completed: state.bookings.filter(
        (b) => b.mentorId === m.id && b.status === "Completed",
      ).length,
      earned: state.ledger
        .filter((e) => e.memberId === m.id && e.type === "earning")
        .reduce((s, e) => s + e.amount, 0),
    }))
    .sort((a, b) => b.completed - a.completed || b.earned - a.earned);
}
