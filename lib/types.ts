export type Level = "Beginner" | "Intermediate" | "Advanced";
export type BookingStatus = "Booked" | "Completed" | "Cancelled";
export type LedgerType = "booking" | "refund" | "earning";

export interface Member {
  id: string;
  name: string;
  headline: string;
  initials: string;
}

export interface Slot {
  id: string;
  /** ISO timestamp of the session start. */
  startsAt: string;
}

export interface Offer {
  id: string;
  title: string;
  mentorId: string;
  category: string;
  level: Level;
  durationMin: 30 | 60;
  creditCost: number; // 1..5
  /** Aggregate of every rating ever received (seeded history + in-app ratings). */
  ratingSum: number;
  ratingCount: number;
  slots: Slot[];
  description: string;
}

export interface Booking {
  id: string;
  offerId: string;
  slotId: string;
  learnerId: string;
  mentorId: string;
  /** Snapshot of the slot start, so history survives offer edits. */
  startsAt: string;
  durationMin: number;
  creditCost: number;
  status: BookingStatus;
  rating: number | null;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  type: LedgerType;
  /** Signed: booking is negative, refund/earning positive. */
  amount: number;
  bookingId: string;
  createdAt: string;
  note: string;
}

export interface AppState {
  version: 2;
  seededAt: string;
  currentMemberId: string;
  members: Member[];
  offers: Offer[];
  bookings: Booking[];
  ledger: LedgerEntry[];
  /** Monotonic counters keep every generated ID unique. */
  nextBookingSeq: number;
  nextLedgerSeq: number;
  nextOfferSeq: number;
}

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; message: string };

export interface OfferInput {
  title: string;
  category: string;
  level: Level;
  durationMin: number;
  creditCost: number;
  /** ISO timestamps, one per slot. */
  slotStartsAt: string[];
  description: string;
}
