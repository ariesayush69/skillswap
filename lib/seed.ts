/**
 * Demo seed data. Slot times are generated relative to the first-load
 * moment, so every demonstration scenario (a session that just started,
 * a <2-hour cancellation, a fully booked offer, ...) is testable
 * immediately, whenever the evaluator opens the app. "Reset demo"
 * rebuilds this seed relative to the new current time.
 *
 * Seeded bookings obey every rule: nobody exceeds 3 active bookings,
 * nobody has overlapping active sessions, nobody books their own offer,
 * and the ledger is generated FROM the bookings so every balance
 * reconciles (balance = 10 + sum of ledger entries).
 */
import type {
  AppState,
  Booking,
  BookingStatus,
  LedgerEntry,
  Level,
  Member,
  Offer,
} from "./types";

const HOUR = 60 * 60 * 1000;

export const MEMBERS: Member[] = [
  { id: "m-aarav", name: "Aarav Mehta", headline: "Teaches React & public speaking", initials: "AM" },
  { id: "m-priya", name: "Priya Sharma", headline: "Teaches Python & data structures", initials: "PS" },
  { id: "m-rohan", name: "Rohan Verma", headline: "Teaches guitar & machine learning", initials: "RV" },
  { id: "m-sneha", name: "Sneha Iyer", headline: "Teaches Figma, photography & editing", initials: "SI" },
  { id: "m-kabir", name: "Kabir Singh", headline: "Teaches Spanish, Excel & calculus", initials: "KS" },
];

interface OfferSeed {
  id: string;
  title: string;
  mentorId: string;
  category: string;
  level: Level;
  durationMin: 30 | 60;
  creditCost: number;
  ratingSum: number;
  ratingCount: number;
  description: string;
  /** Slot start offsets in hours from seed time (negative = past). */
  slotHours: number[];
}

const OFFER_SEEDS: OfferSeed[] = [
  {
    id: "offer-python", title: "Python for Beginners", mentorId: "m-priya",
    category: "Programming", level: "Beginner", durationMin: 60, creditCost: 2,
    ratingSum: 24, ratingCount: 5,
    description: "Variables, loops, functions and your first small project — zero experience needed.",
    slotHours: [-0.5, 5, 29, 53, 101],
  },
  {
    id: "offer-react", title: "React Components Deep Dive", mentorId: "m-aarav",
    category: "Programming", level: "Intermediate", durationMin: 60, creditCost: 4,
    ratingSum: 49, ratingCount: 10,
    description: "Props, state, hooks and component patterns with live code reviews.",
    slotHours: [6, 30, 54, 102],
  },
  {
    id: "offer-figma", title: "Figma UI Design Basics", mentorId: "m-sneha",
    category: "Design", level: "Beginner", durationMin: 60, creditCost: 3,
    ratingSum: 47, ratingCount: 10,
    description: "Frames, auto-layout and components: design your first app screen together.",
    slotHours: [0.75, 25, 49, 73],
  },
  {
    id: "offer-spanish", title: "Conversational Spanish", mentorId: "m-kabir",
    category: "Language", level: "Beginner", durationMin: 30, creditCost: 2,
    ratingSum: 19, ratingCount: 4,
    description: "Everyday phrases and pronunciation practice in a relaxed conversation.",
    slotHours: [-50, 7, 31, 55, 79],
  },
  {
    id: "offer-guitar", title: "Guitar Chords & Strumming", mentorId: "m-rohan",
    category: "Music", level: "Beginner", durationMin: 60, creditCost: 3,
    ratingSum: 23, ratingCount: 5,
    description: "The five chords behind hundreds of songs, plus strumming patterns that groove.",
    slotHours: [-30, 5, 50, 98],
  },
  {
    id: "offer-ds", title: "Data Structures Interview Prep", mentorId: "m-priya",
    category: "Programming", level: "Advanced", durationMin: 60, creditCost: 5,
    ratingSum: 49, ratingCount: 10,
    description: "Trees, graphs and dynamic programming drills with mock-interview feedback.",
    slotHours: [-26, 6, 32, 56, 104],
  },
  {
    id: "offer-excel", title: "Excel for Data Analysis", mentorId: "m-kabir",
    category: "Business", level: "Intermediate", durationMin: 30, creditCost: 2,
    ratingSum: 18, ratingCount: 4,
    description: "Pivot tables, VLOOKUP/XLOOKUP and charts that tell a story.",
    slotHours: [-1, 8, 32.5, 57, 81],
  },
  {
    id: "offer-photo", title: "Photography Composition", mentorId: "m-sneha",
    category: "Creative", level: "Intermediate", durationMin: 60, creditCost: 3,
    ratingSum: 24, ratingCount: 5,
    description: "Rule of thirds, light and leading lines — bring photos for feedback.",
    slotHours: [9, 33, 81, 105],
  },
  {
    id: "offer-speaking", title: "Public Speaking Confidence", mentorId: "m-aarav",
    category: "Communication", level: "Beginner", durationMin: 30, creditCost: 2,
    ratingSum: 33, ratingCount: 7,
    description: "Structure a talk, calm the nerves, and practise with kind, honest feedback.",
    slotHours: [11, 35, 50, 83],
  },
  {
    id: "offer-ml", title: "Machine Learning Foundations", mentorId: "m-rohan",
    category: "Programming", level: "Advanced", durationMin: 60, creditCost: 5,
    ratingSum: 43, ratingCount: 9,
    description: "Regression, classification and model evaluation — the maths made friendly.",
    slotHours: [6, 30, 54, 106],
  },
  {
    id: "offer-hindi", title: "Hindi Poetry & Writing", mentorId: "m-priya",
    category: "Language", level: "Intermediate", durationMin: 30, creditCost: 2,
    ratingSum: 23, ratingCount: 5,
    description: "Read classic and modern Hindi poetry, then draft a poem of your own.",
    slotHours: [12, 36, 74, 108],
  },
  {
    id: "offer-calculus", title: "Calculus Problem Solving", mentorId: "m-kabir",
    category: "Academics", level: "Intermediate", durationMin: 60, creditCost: 4,
    ratingSum: 28, ratingCount: 6,
    description: "Limits, derivatives and integrals, solved step by step at your pace.",
    slotHours: [13, 37, 61, 109],
  },
  {
    id: "offer-video", title: "Video Editing with CapCut", mentorId: "m-sneha",
    category: "Creative", level: "Beginner", durationMin: 30, creditCost: 2,
    ratingSum: 27, ratingCount: 6,
    description: "Cuts, captions and transitions for reels that people actually finish.",
    slotHours: [14, 38, 62, 110],
  },
  {
    id: "offer-portfolio", title: "Intro Portfolio Review", mentorId: "m-aarav",
    category: "Design", level: "Intermediate", durationMin: 30, creditCost: 1,
    ratingSum: 39, ratingCount: 8,
    description: "A quick, honest review of your portfolio with three concrete fixes.",
    // All three slots are seeded as taken -> this offer is Fully Booked.
    slotHours: [10, 34, 58],
  },
];

interface BookingSeed {
  offerId: string;
  /** Index into the offer's slotHours array. */
  slotIndex: number;
  learnerId: string;
  status: BookingStatus;
  rating: number | null;
}

/**
 * Demo scenario map (also shown in the in-app Demo guide):
 * - B-1001 Aarav -> Python (started 30 min ago): Priya completes it in
 *   Mentor Desk and earns 2 credits; Aarav can then rate it.
 * - B-1002 Rohan -> Figma (starts in 45 min, cost 3): cancelling now
 *   refunds 1 credit (50% rounded down).
 * - B-1003 Sneha -> Guitar (starts in 5 hr, cost 3): cancelling now
 *   refunds the full 3 credits and frees the slot.
 * - B-1004..B-1006 fill every Intro Portfolio Review slot (Fully Booked).
 * - Kabir holds 3 active bookings (B-1007..B-1009): a 4th is blocked.
 * - Rohan's balance is 4: booking a 5-credit offer is blocked.
 * - B-1011 is Completed and UNRATED: Aarav rates it himself (once only);
 *   cancelling it is blocked. Cancelled sessions never carry a rating.
 * - Excel has an unbooked slot 1 hour in the past (past-slot block).
 * - B-1013 is Cancelled: Priya cannot mark it Completed, and its slot
 *   is open again for someone else.
 */
const BOOKING_SEEDS: BookingSeed[] = [
  { offerId: "offer-python", slotIndex: 0, learnerId: "m-aarav", status: "Booked", rating: null },
  { offerId: "offer-figma", slotIndex: 0, learnerId: "m-rohan", status: "Booked", rating: null },
  { offerId: "offer-guitar", slotIndex: 1, learnerId: "m-sneha", status: "Booked", rating: null },
  { offerId: "offer-portfolio", slotIndex: 0, learnerId: "m-priya", status: "Booked", rating: null },
  { offerId: "offer-portfolio", slotIndex: 1, learnerId: "m-rohan", status: "Booked", rating: null },
  { offerId: "offer-portfolio", slotIndex: 2, learnerId: "m-sneha", status: "Booked", rating: null },
  { offerId: "offer-react", slotIndex: 0, learnerId: "m-kabir", status: "Booked", rating: null },
  { offerId: "offer-figma", slotIndex: 1, learnerId: "m-kabir", status: "Booked", rating: null },
  { offerId: "offer-speaking", slotIndex: 2, learnerId: "m-kabir", status: "Booked", rating: null },
  { offerId: "offer-ds", slotIndex: 0, learnerId: "m-rohan", status: "Completed", rating: 5 },
  { offerId: "offer-spanish", slotIndex: 0, learnerId: "m-aarav", status: "Completed", rating: null },
  { offerId: "offer-guitar", slotIndex: 0, learnerId: "m-priya", status: "Completed", rating: 4 },
  { offerId: "offer-hindi", slotIndex: 2, learnerId: "m-sneha", status: "Cancelled", rating: null },
];

export function buildSeed(now: Date): AppState {
  const at = (hoursFromNow: number) =>
    new Date(now.getTime() + hoursFromNow * HOUR).toISOString();

  const offers: Offer[] = OFFER_SEEDS.map((seed) => ({
    id: seed.id,
    title: seed.title,
    mentorId: seed.mentorId,
    category: seed.category,
    level: seed.level,
    durationMin: seed.durationMin,
    creditCost: seed.creditCost,
    ratingSum: seed.ratingSum,
    ratingCount: seed.ratingCount,
    description: seed.description,
    slots: seed.slotHours.map((h, i) => ({
      id: `${seed.id}-slot-${i + 1}`,
      startsAt: at(h),
    })),
  }));

  const bookings: Booking[] = [];
  const ledger: LedgerEntry[] = [];
  let ledgerSeq = 1001;

  BOOKING_SEEDS.forEach((seed, index) => {
    const offer = offers.find((o) => o.id === seed.offerId)!;
    const slot = offer.slots[seed.slotIndex];
    const bookingId = `B-${1001 + index}`;
    // Bookings were "made" a day before the slot, or an hour ago for
    // near-future slots — always in the past, like real history.
    const createdAt = new Date(
      Math.min(now.getTime() - HOUR, new Date(slot.startsAt).getTime() - 24 * HOUR),
    ).toISOString();

    bookings.push({
      id: bookingId,
      offerId: offer.id,
      slotId: slot.id,
      learnerId: seed.learnerId,
      mentorId: offer.mentorId,
      startsAt: slot.startsAt,
      durationMin: offer.durationMin,
      creditCost: offer.creditCost,
      status: seed.status,
      rating: seed.rating,
      createdAt,
    });

    // Credits were deducted at booking time...
    ledger.push({
      id: `L-${ledgerSeq++}`,
      memberId: seed.learnerId,
      type: "booking",
      amount: -offer.creditCost,
      bookingId,
      createdAt,
      note: `Booked "${offer.title}"`,
    });
    // ...moved to the mentor only on completion...
    if (seed.status === "Completed") {
      ledger.push({
        id: `L-${ledgerSeq++}`,
        memberId: offer.mentorId,
        type: "earning",
        amount: offer.creditCost,
        bookingId,
        createdAt: new Date(
          new Date(slot.startsAt).getTime() + offer.durationMin * 60000,
        ).toISOString(),
        note: `Earned for teaching "${offer.title}"`,
      });
    }
    // ...and refunded in full for the seeded early cancellation.
    if (seed.status === "Cancelled") {
      ledger.push({
        id: `L-${ledgerSeq++}`,
        memberId: seed.learnerId,
        type: "refund",
        amount: offer.creditCost,
        bookingId,
        createdAt: at(-2),
        note: `Refund for cancelled "${offer.title}" (${offer.creditCost} of ${offer.creditCost} credits)`,
      });
    }
  });

  return {
    version: 2,
    seededAt: now.toISOString(),
    currentMemberId: "m-aarav",
    members: MEMBERS,
    offers,
    bookings,
    ledger,
    nextBookingSeq: 1001 + BOOKING_SEEDS.length,
    nextLedgerSeq: ledgerSeq,
    nextOfferSeq: 2001,
  };
}
