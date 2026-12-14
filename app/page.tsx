"use client";

/**
 * SkillSwap single-page app.
 * All business rules live in lib/rules.ts (pure, unit-tested); this file
 * only renders state and forwards user actions to those rules. State is
 * persisted to localStorage so everything survives a refresh.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Users,
  Moon,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/Logo";
import {
  ROLL_NUMBER,
  STARTING_CREDITS,
  STORAGE_KEY,
  STUDENT_NAME,
} from "@/lib/config";
import {
  CATEGORIES,
  LEVELS,
  activeBookings,
  averageRating,
  balanceOf,
  bookSession,
  cancelBooking,
  completeBooking,
  createOffer,
  filterOffers,
  isFullyBooked,
  leaderboard,
  ledgerFor,
  ledgerSum,
  ledgerToCsv,
  openSlots,
  rateBooking,
  recommendations,
  refundFor,
  slotState,
  type SortKey,
} from "@/lib/rules";
import { buildSeed } from "@/lib/seed";
import type { AppState, Booking, Level, Offer } from "@/lib/types";
import { cn, formatDate, formatDateTime, relativeLabel } from "@/lib/utils";

type View = "marketplace" | "wallet" | "sessions" | "mentor";

interface Toast {
  id: number;
  kind: "success" | "error";
  message: string;
}

const selectClass =
  "h-10 w-full rounded-lg border border-white/70 bg-white/65 px-3 text-sm font-medium text-slate-900 shadow-inner backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500";
const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700";

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Home() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<View>("marketplace");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmation, setConfirmation] = useState<Booking | null>(null);
  const [bookTarget, setBookTarget] = useState<{ offerId: string; slotId: string } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [dark, setDark] = useState(false);
  // Animation C (Word Morph): rotating hero word.
  const morphWords = ["Python", "Guitar", "Design", "Spanish", "React"];
  const [morphIndex, setMorphIndex] = useState(0);
  const [morphOut, setMorphOut] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let swap: ReturnType<typeof setTimeout> | undefined;
    const cycle = setInterval(() => {
      setMorphOut(true);
      swap = setTimeout(() => {
        setMorphIndex((i) => (i + 1) % morphWords.length);
        setMorphOut(false);
      }, 380);
    }, 1700);
    return () => { clearInterval(cycle); if (swap) clearTimeout(swap); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [now, setNow] = useState(() => new Date());
  const toastSeq = useRef(0);

  // Marketplace controls
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [level, setLevel] = useState("All");
  const [sort, setSort] = useState<SortKey>("recommended");

  // Rating drafts per booking
  const [ratingDraft, setRatingDraft] = useState<Record<string, number>>({});

  // Create-offer form
  const [form, setForm] = useState({
    title: "",
    category: "Programming",
    level: "Beginner" as Level,
    durationMin: 60,
    creditCost: 2,
    description: "",
    slots: [""],
  });

  /* Theme: light default; inline script already applied any saved choice. */
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("skillswap-theme", next ? "dark" : "light");
    } catch {
      /* storage unavailable: theme still applies for this visit */
    }
  };

  /* Load persisted state (or seed on first visit) */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed.version === 2 && parsed.members?.length && parsed.offers?.length) {
          setState(parsed);
          return;
        }
      }
    } catch {
      /* corrupted storage falls through to a fresh seed */
    }
    setState(buildSeed(new Date()));
  }, []);

  /* Persist every change */
  useEffect(() => {
    if (state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  /* Keep "past / in 2 hours" labels honest while the page sits open */
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  /* Escape closes any open dialog */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmation(null);
        setBookTarget(null);
        setCancelTarget(null);
        setResetOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toast = useCallback((kind: Toast["kind"], message: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) =>
      prev.some((x) => x.kind === kind && x.message === message)
        ? prev
        : [...prev.slice(-1), { id, kind, message }],
    );
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 6000);
  }, []);

  const member = state?.members.find((m) => m.id === state.currentMemberId);
  const memberName = useCallback(
    (id: string) => state?.members.find((m) => m.id === id)?.name ?? "Unknown",
    [state],
  );
  const offerById = useCallback(
    (id: string) => state?.offers.find((o) => o.id === id),
    [state],
  );

  const visibleOffers = useMemo(
    () =>
      state
        ? filterOffers(state, { query, category, level, sort }, now)
        : [],
    [state, query, category, level, sort, now],
  );

  if (!state || !member) {
    // Static landing shell: rendered on the server too, so the roll number,
    // name and module overview are present in the first HTML paint while
    // the interactive app hydrates and loads localStorage state.
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <section className="relative overflow-hidden glass-dark rounded-[2rem] px-5 py-8 text-white shadow-[8px_8px_0_rgba(255,237,0,0.9)] sm:px-8 sm:py-10">
          <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-brand-500/25 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -left-20 bottom-0 size-64 rounded-full bg-white/10 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -right-4 top-2 select-none text-[9rem] font-black leading-none text-white/5">→</span>
          <span aria-hidden className="pointer-events-none absolute -left-4 bottom-0 select-none text-[9rem] font-black leading-none text-white/5">←</span>
          <div className="relative flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-5xl">
                Teach what you know.{" "}
                <span className="text-brand-500">Learn what you need.</span>
              </h1>
              <p className="mt-3 max-w-xl text-base text-slate-300">
                Start with {STARTING_CREDITS} credits. Book to learn, teach to
                earn — every credit tracked in the ledger.
              </p>
              <p className="mt-4 text-sm text-slate-300">Loading…</p>
            </div>
            <div className="info-card-tilt w-full max-w-xs self-start rounded-2xl border border-slate-900/70 bg-white/90 p-5 shadow-lg backdrop-blur-xl dark:border-white/30 dark:bg-slate-900/70">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-600 dark:text-blue-400">Roll Number</p>
              <p className="mt-1.5 text-3xl font-black tracking-tight text-slate-900 dark:text-white">{ROLL_NUMBER}</p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{STUDENT_NAME} · PW Institute of Innovation, Lucknow</p>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const balance = balanceOf(state, member.id);
  const myActive = activeBookings(state, member.id).length;

  /* ---------------------------- actions ---------------------------- */

  const attemptBook = (offer: Offer, slotId: string) => {
    const result = bookSession(state, member.id, offer.id, slotId, new Date());
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setState(result.value.state);
    setConfirmation(result.value.booking);
    toast(
      "success",
      `Booked "${offer.title}" — ${offer.creditCost} credits deducted. Booking ID: ${result.value.booking.id}`,
    );
  };

  // Clean slot rows: details move into a confirm dialog. Taken/past and
  // own offers skip the dialog so the rule error shows immediately.
  const openBooking = (offer: Offer, slotId: string, status: string) => {
    if (status !== "open" || offer.mentorId === member.id) {
      attemptBook(offer, slotId);
      return;
    }
    setBookTarget({ offerId: offer.id, slotId });
  };

  const confirmBooking = () => {
    if (!bookTarget) return;
    const offer = offerById(bookTarget.offerId);
    setBookTarget(null);
    if (offer) attemptBook(offer, bookTarget.slotId);
  };

  const attemptCancel = (booking: Booking) => {
    if (booking.status !== "Booked") {
      // Let the rules produce the specific error message.
      const result = cancelBooking(state, booking.id, member.id, new Date());
      if (!result.ok) toast("error", result.message);
      return;
    }
    setCancelTarget(booking);
  };

  const confirmCancel = () => {
    if (!cancelTarget) return;
    const result = cancelBooking(state, cancelTarget.id, member.id, new Date());
    setCancelTarget(null);
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setState(result.value.state);
    toast(
      "success",
      `Booking ${result.value.booking.id} cancelled. ${result.value.refund} credit${result.value.refund === 1 ? "" : "s"} refunded and the slot is open again.`,
    );
  };

  const attemptComplete = (booking: Booking) => {
    const result = completeBooking(state, booking.id, member.id, new Date());
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setState(result.value.state);
    toast(
      "success",
      `Session ${booking.id} marked Completed. ${booking.creditCost} credits added to your wallet.`,
    );
  };

  const attemptRate = (booking: Booking) => {
    const rating = ratingDraft[booking.id] ?? booking.rating ?? 0;
    const result = rateBooking(state, booking.id, member.id, rating);
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setState(result.value.state);
    toast("success", `Thanks! You rated this session ${rating}/5. The offer's average rating has updated.`);
  };

  const submitOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const result = createOffer(
      state,
      member.id,
      {
        title: form.title,
        category: form.category,
        level: form.level,
        durationMin: form.durationMin,
        creditCost: form.creditCost,
        description: form.description,
        slotStartsAt: form.slots.map((s) =>
          s ? new Date(s).toISOString() : "",
        ),
      },
      new Date(),
    );
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setState(result.value.state);
    setForm({
      title: "",
      category: "Programming",
      level: "Beginner",
      durationMin: 60,
      creditCost: 2,
      description: "",
      slots: [""],
    });
    toast(
      "success",
      `Your offer "${result.value.offer.title}" is live in the Marketplace with ${result.value.offer.slots.length} slot${result.value.offer.slots.length === 1 ? "" : "s"}.`,
    );
  };

  const resetDemo = () => {
    // Fresh seed relative to now; the persist effect overwrites localStorage.
    setState(buildSeed(new Date()));
    setResetOpen(false);
    setView("marketplace");
    setRatingDraft({});
    setQuery("");
    setCategory("All");
    setLevel("All");
    setSort("recommended");
    setConfirmation(null);
    setCancelTarget(null);
    toast("success", "Demo data reset.");
  };

  const exportCsv = () => {
    const blob = new Blob([ledgerToCsv(state, member.id)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `skillswap-ledger-${member.name.replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("success", "Ledger exported as CSV.");
  };

  const navItems: Array<{ view: View; label: string; icon: React.ReactNode }> = [
    { view: "marketplace", label: "Marketplace", icon: <BookOpen aria-hidden /> },
    { view: "wallet", label: "Wallet", icon: <Wallet aria-hidden /> },
    { view: "sessions", label: "My Sessions", icon: <CalendarCheck aria-hidden /> },
    { view: "mentor", label: "Mentor Desk", icon: <Presentation aria-hidden /> },
  ];

  const categories = ["All", ...Array.from(new Set(state.offers.map((o) => o.category))).sort()];
  const recommended = recommendations(state, member.id, now);
  const standings = leaderboard(state);

  const mySessions = state.bookings
    .filter((b) => b.learnerId === member.id)
    .sort((a, b) => {
      const rank = (x: Booking) => (x.status === "Booked" ? 0 : 1);
      return rank(a) - rank(b) || a.startsAt.localeCompare(b.startsAt);
    });
  const mentorBookings = state.bookings
    .filter((b) => b.mentorId === member.id)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const myOffers = state.offers.filter((o) => o.mentorId === member.id);
  const myLedger = ledgerFor(state, member.id);
  const myLedgerSum = ledgerSum(state, member.id);

  /* ----------------------------- render ----------------------------- */

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="glass-header sticky top-0 z-40">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView("marketplace")}
            className="flex items-center gap-2 text-left"
            aria-label="SkillSwap home"
          >
            <Logo className="h-11" />
            <span className="block text-xs font-medium leading-tight text-slate-600 sm:hidden">
              {STUDENT_NAME} · Roll Number: {ROLL_NUMBER}
            </span>
          </button>

          <nav aria-label="Main" className="order-3 flex w-full flex-wrap gap-1 sm:order-none sm:w-auto sm:flex-1 sm:justify-center">
            {navItems.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => setView(item.view)}
                aria-current={view === item.view ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors [&_svg]:size-4",
                  view === item.view
                    ? "bg-slate-900/90 text-white shadow backdrop-blur-xl"
                    : "text-slate-700 backdrop-blur-xl hover:bg-white/60",
                )}
              >
                {item.icon}
                {item.label}
                {item.view === "sessions" && myActive > 0 && (
                  <span className="rounded-full bg-brand-500 px-1.5 text-xs font-bold text-slate-900">
                    {myActive}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={dark}
              className="inline-flex size-10 items-center justify-center rounded-full border border-white/70 bg-white/60 text-slate-900 shadow backdrop-blur-xl transition-colors hover:bg-brand-500/90"
            >
              {dark ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
            </button>
            <button
              type="button"
              onClick={() => setView("wallet")}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/90 px-3 py-1.5 text-sm font-bold text-slate-900 shadow ring-1 ring-inset ring-white/60 backdrop-blur-xl hover:bg-brand-100/90"
              aria-label={`Your balance is ${balance} credits. Open wallet.`}
            >
              <Coins className="size-4" aria-hidden />
              {balance} credits
            </button>
            <div>
              <label htmlFor="member-switcher" className="sr-only">
                Switch demo member
              </label>
              <select
                id="member-switcher"
                value={member.id}
                onChange={(e) => {
                  setState({ ...state, currentMemberId: e.target.value });
                  toast(
                    "success",
                    `Now viewing as ${memberName(e.target.value)}. Wallet, sessions and mentor desk updated.`,
                  );
                }}
                className="h-10 rounded-full border border-white/70 bg-white/65 px-3 text-sm font-semibold text-slate-900 shadow backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        {view === "marketplace" && (
          <>
            {/* Landing hero */}
            <section className="relative mt-6 overflow-hidden glass-dark rounded-[2rem] px-5 py-8 text-white shadow-[8px_8px_0_rgba(255,237,0,0.9)] sm:px-8 sm:py-10">
              <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-brand-500/25 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -left-20 bottom-0 size-64 rounded-full bg-white/10 blur-3xl" />
          <span aria-hidden className="pointer-events-none absolute -right-4 top-2 select-none text-[9rem] font-black leading-none text-white/5">→</span>
          <span aria-hidden className="pointer-events-none absolute -left-4 bottom-0 select-none text-[9rem] font-black leading-none text-white/5">←</span>
          <div className="relative flex flex-wrap items-start justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/90 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-900 ring-1 ring-inset ring-white/50 backdrop-blur-xl">
                    <Sparkles className="size-3.5" aria-hidden />
                    Peer skill exchange · Time credits
                  </p>
                  <h1 className="mt-4 text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-5xl">
                    Teach what you know.
                    <br />
                    <span className="text-brand-500">Learn</span>{" "}
                    <span className="morph-pill" aria-label={morphWords[morphIndex]}>
                      <span aria-hidden className={morphOut ? "morph-word morph-out" : "morph-word morph-in"}>
                        {morphWords[morphIndex]}
                      </span>
                    </span>
                    <span aria-hidden className="hero-underline" />
                  </h1>
                  <p className="mt-3 max-w-xl text-base text-slate-300">
                    Start with {STARTING_CREDITS} credits. Book to learn, teach
                    to earn — every credit tracked in the ledger.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button
                      size="lg"
                      className="bg-brand-500/90 font-bold text-slate-900 shadow backdrop-blur-xl hover:bg-white/90"
                      onClick={() =>
                        document
                          .getElementById("marketplace")
                          ?.scrollIntoView({ behavior: "smooth" })
                      }
                    >
                      Browse {state.offers.length} skill offers
                      <ArrowRight aria-hidden />
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      className="border-white/50 bg-white/10 text-white backdrop-blur-xl hover:bg-brand-500/90 hover:text-slate-900"
                      onClick={() => setView("mentor")}
                    >
                      Offer a skill
                    </Button>
                  </div>
                </div>

                {/* Submission identity — required on the landing page */}
                <div className="info-card-tilt w-full max-w-xs self-start rounded-2xl border border-slate-900/70 bg-white/90 p-5 shadow-lg backdrop-blur-xl dark:border-white/30 dark:bg-slate-900/70">
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-600 dark:text-blue-400">Roll Number</p>
                  <p className="mt-1.5 text-3xl font-black tracking-tight text-slate-900 dark:text-white">{ROLL_NUMBER}</p>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{STUDENT_NAME} · PW Institute of Innovation, Lucknow</p>
                </div>
              </div>
            </section>

            {/* Leaderboard */}
            <section aria-labelledby="top-mentors-heading" className="mt-6">
              <Card className="glass-dark text-white">
                <CardHeader>
                  <CardTitle id="top-mentors-heading" className="flex items-center gap-2 uppercase">
                    <Trophy className="size-5 text-brand-500" aria-hidden />
                    Top mentors
                  </CardTitle>
                  <p className="text-sm text-slate-400">Completed sessions</p>
                </CardHeader>
                <CardContent>
                  <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {standings.map((row, i) => (
                      <li
                        key={row.memberId}
                        className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-black", i === 0 ? "bg-brand-500 text-slate-900" : "bg-white text-slate-900")}>
                            {state.members.find((m) => m.id === row.memberId)?.initials}
                          </span>
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold leading-tight" title={memberName(row.memberId)}>
                              {memberName(row.memberId)}
                            </span>
                            {row.memberId === member.id && <Badge className="shrink-0 px-1.5 text-[10px]">You</Badge>}
                          </span>
                        </div>
                        <p className="mt-2.5 whitespace-nowrap text-xs text-slate-400">
                          {row.completed} completed ·{" "}
                          <span className="font-bold text-brand-500">{row.earned} credits earned</span>
                        </p>
                      </li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            </section>

            {/* Recommendations */}
            {recommended.length > 0 && (
              <section aria-labelledby="recommended-heading" className="mt-8">
                <h2 id="recommended-heading" className="flex items-center gap-2 text-xl font-black uppercase tracking-tight">
                  <Sparkles className="size-5 text-slate-900" aria-hidden />
                  Recommended for {member.name.split(" ")[0]}
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {recommended.map((offer) => (
                    <button
                      key={offer.id}
                      type="button"
                      onClick={() =>
                        document
                          .getElementById(`offer-${offer.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "center" })
                      }
                      className="rounded-full border border-white/70 bg-white/60 px-4 py-2 text-sm font-semibold text-slate-900 shadow backdrop-blur-xl transition-colors hover:bg-brand-500/90"
                    >
                      {offer.title} · {offer.creditCost} credit{offer.creditCost === 1 ? "" : "s"} · ★ {averageRating(offer).toFixed(1)}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Marketplace */}
            <section id="marketplace" aria-labelledby="marketplace-heading" className="mt-10 scroll-mt-24">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 id="marketplace-heading" className="text-2xl font-black uppercase tracking-tight">
                    Skill Marketplace
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {visibleOffers.length} of {state.offers.length} offers · Next 7 days · One learner per slot
                  </p>
                </div>
                <p className="flex items-center gap-1.5 text-sm text-slate-600">
                  <Users className="size-4" aria-hidden />
                  Viewing as {member.name}
                </p>
              </div>

              <div className="glass-panel mt-4 grid gap-3 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="search" className={labelClass}>Search title or mentor</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
                    <Input
                      id="search"
                      type="search"
                      placeholder="e.g. Python or Priya"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="filter-category" className={labelClass}>Category</label>
                  <select id="filter-category" className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c === "All" ? "All categories" : c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="filter-level" className={labelClass}>Level</label>
                  <select id="filter-level" className={selectClass} value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="All">All levels</option>
                    {LEVELS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sort" className={labelClass}>Sort by</label>
                  <select id="sort" className={selectClass} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                    <option value="recommended">Recommended</option>
                    <option value="cost-asc">Credit cost: low to high</option>
                    <option value="cost-desc">Credit cost: high to low</option>
                    <option value="rating-desc">Rating: high to low</option>
                  </select>
                </div>
              </div>

              {visibleOffers.length === 0 ? (
                <Card className="mt-4">
                  <CardContent className="py-10 text-center">
                    <Search className="mx-auto size-8 text-slate-400" aria-hidden />
                    <p className="mt-3 font-semibold">No offers match your search</p>
                    <p className="mt-1 text-sm text-slate-600">
                      Try a different title or mentor, or clear the filters.
                    </p>
                    <Button
                      className="mt-4"
                      variant="outline"
                      onClick={() => { setQuery(""); setCategory("All"); setLevel("All"); }}
                    >
                      Clear search &amp; filters
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibleOffers.map((offer) => {
                    const open = openSlots(state, offer, now);
                    const fullyBooked = open.length === 0;
                    const own = offer.mentorId === member.id;
                    return (
                      <Card key={offer.id} id={`offer-${offer.id}`} className="flex scroll-mt-28 flex-col transition-all hover:-translate-y-0.5 hover:bg-white/80">
                        <CardHeader className="pb-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge>{offer.category}</Badge>
                            <Badge variant="secondary">{offer.level}</Badge>
                            {own && <Badge variant="warning">Your offer</Badge>}
                            {fullyBooked && <Badge variant="danger">Fully Booked</Badge>}
                          </div>
                          <CardTitle className="pt-1">{offer.title}</CardTitle>
                          <p className="text-sm text-slate-600">
                            with <span className="font-medium text-slate-800">{memberName(offer.mentorId)}</span>
                          </p>
                          <p className="text-sm leading-relaxed text-slate-600">{offer.description}</p>
                        </CardHeader>
                        <CardContent className="flex flex-1 flex-col">
                          <dl className="grid grid-cols-4 gap-2 border-y border-slate-200 py-3">
                            <div className="flex flex-col-reverse">
                              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Credits</dt>
                              <dd className="text-xl font-black">{offer.creditCost}</dd>
                            </div>
                            <div className="flex flex-col-reverse">
                              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Length</dt>
                              <dd className="text-xl font-black">{offer.durationMin} min</dd>
                            </div>
                            <div className="flex flex-col-reverse">
                              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Rating</dt>
                              <dd className="text-xl font-black">
                                {offer.ratingCount > 0
                                  ? `★ ${averageRating(offer).toFixed(1)}`
                                  : "New"}
                              </dd>
                            </div>
                            <div className="flex flex-col-reverse">
                              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Open</dt>
                              <dd className="text-xl font-black">{open.length}</dd>
                            </div>
                          </dl>
                          <p className="mt-2 text-xs text-slate-500">
                            {offer.ratingCount > 0
                              ? `Average of ${offer.ratingCount} rating${offer.ratingCount === 1 ? "" : "s"}`
                              : "No ratings yet — be the first to review"}
                          </p>

                          <div className="mt-3 flex-1">
                            <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                              <CalendarClock className="size-4 text-slate-900" aria-hidden />
                              Pick a slot to book
                            </p>
                            <ul className="mt-2 space-y-1.5">
                              {offer.slots
                                .slice()
                                .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                                .map((slot) => {
                                  const status = slotState(state, slot, now);
                                  return (
                                    <li key={slot.id}>
                                      <button
                                        type="button"
                                        disabled={fullyBooked}
                                        onClick={() => openBooking(offer, slot.id, status)}
                                        aria-label={`Book ${offer.title} on ${formatDateTime(slot.startsAt)} (${status})`}
                                        className={cn(
                                          "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                                          status === "open" &&
                                            "border-white/70 bg-white/60 font-semibold text-slate-900 shadow-sm backdrop-blur-md hover:bg-brand-50/90",
                                          status === "taken" &&
                                            "border-white/60 bg-white/40 text-slate-500 backdrop-blur-md hover:bg-white/70",
                                          status === "past" &&
                                            "border-white/70 bg-white/55 text-slate-600 backdrop-blur-md hover:bg-white/85",
                                        )}
                                      >
                                        <span>{formatDateTime(slot.startsAt)}</span>
                                        <span className={cn(
                                          "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                                          status === "open" && "bg-brand-500 text-slate-900 ring-1 ring-inset ring-slate-900",
                                          status === "taken" && "bg-slate-900 text-white",
                                          status === "past" && "bg-slate-100 text-slate-500",
                                        )}>
                                          {status === "open" ? "Book" : status === "taken" ? "Taken" : "Past"}
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                            </ul>
                            {fullyBooked && (
                              <p className="mt-3 rounded-lg border border-dashed border-slate-300 py-2 text-center text-xs font-bold uppercase tracking-widest text-slate-500">
                                Fully Booked
                              </p>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {view === "wallet" && (
          <section aria-labelledby="wallet-heading" className="mt-8">
            <h2 id="wallet-heading" className="text-2xl font-black uppercase tracking-tight">Credit Wallet</h2>
            <p className="mt-1 text-sm text-slate-600">
              {member.name} · {member.headline}
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Card className="glass-dark text-white">
                <CardContent className="pt-5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <Coins className="size-4 text-brand-500" aria-hidden /> Current balance
                  </p>
                  <p className="mt-1 text-4xl font-black text-brand-500">{balance} <span className="text-base font-bold">credits</span></p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-sm font-medium text-slate-600">Starting credits</p>
                  <p className="mt-1 text-4xl font-bold">{STARTING_CREDITS}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-sm font-medium text-slate-600">Ledger total</p>
                  <p className="mt-1 text-4xl font-bold">{myLedgerSum > 0 ? `+${myLedgerSum}` : myLedgerSum}</p>
                </CardContent>
              </Card>
            </div>

            <p className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900" role="status">
              <BadgeCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              {STARTING_CREDITS} starting {myLedgerSum >= 0 ? "+" : "−"} {Math.abs(myLedgerSum)} ledger = {balance} credits.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-black uppercase tracking-tight">Transaction ledger</h3>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={exportCsv} disabled={myLedger.length === 0}>
                  <Download aria-hidden /> Export CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => setResetOpen(true)}>
                  <RotateCcw aria-hidden /> Reset Demo Data
                </Button>
              </div>
            </div>

            {myLedger.length === 0 ? (
              <Card className="mt-3">
                <CardContent className="py-10 text-center">
                  <Wallet className="mx-auto size-8 text-slate-400" aria-hidden />
                  <p className="mt-3 font-semibold">No transactions yet</p>
                  <p className="mt-1 text-sm text-slate-600">Book or teach a session to see entries here.</p>
                  <Button className="mt-4" onClick={() => setView("marketplace")}>Browse the marketplace</Button>
                </CardContent>
              </Card>
            ) : (
              <div className="glass-panel mt-3 overflow-x-auto rounded-2xl">
                <table className="w-full table-fixed text-left text-[13px] sm:min-w-[640px] sm:table-auto sm:text-sm">
                  <caption className="sr-only">Credit ledger for {member.name}</caption>
                  <thead>
                    <tr className="border-b border-white/60 bg-white/40 text-xs uppercase tracking-wide text-slate-500">
                      <th scope="col" className="w-[62px] px-2.5 py-3 text-[10px] font-semibold tracking-normal sm:w-auto sm:px-4 sm:text-xs sm:tracking-wide">Date &amp; time</th>
                      <th scope="col" className="w-[78px] px-2.5 py-3 text-[10px] font-semibold tracking-normal sm:w-auto sm:px-4 sm:text-xs sm:tracking-wide">Type</th>
                      <th scope="col" className="px-2.5 py-3 text-[10px] font-semibold tracking-normal sm:px-4 sm:text-xs sm:tracking-wide">Details</th>
                      <th scope="col" className="w-[56px] px-2.5 py-3 text-[10px] font-semibold tracking-normal sm:w-auto sm:px-4 sm:text-xs sm:tracking-wide"><span className="sm:hidden">ID</span><span className="hidden sm:inline">Booking</span></th>
                      <th scope="col" className="w-[54px] px-2.5 py-3 text-right text-[10px] font-semibold tracking-normal sm:w-auto sm:px-4 sm:text-xs sm:tracking-wide">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myLedger.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-2.5 py-3 text-xs text-slate-600 sm:whitespace-nowrap sm:px-4 sm:text-sm">{formatDate(entry.createdAt)}</td>
                        <td className="px-2.5 py-3 sm:px-4">
                          <Badge className="px-1.5 text-[10px] sm:px-2.5 sm:text-[11px]" variant={entry.type === "booking" ? "warning" : "success"}>
                            {entry.type === "booking" ? "Booking" : entry.type === "refund" ? "Refund" : "Earning"}
                          </Badge>
                        </td>
                        <td className="break-words px-2.5 py-3 sm:px-4">{entry.note}</td>
                        <td className="whitespace-nowrap px-2.5 py-3 font-mono text-[11px] text-slate-600 sm:px-4 sm:text-xs">{entry.bookingId}</td>
                        <td className={cn("px-2.5 py-3 text-right font-bold sm:whitespace-nowrap sm:px-4", entry.amount < 0 ? "text-red-700" : "text-emerald-700")}>
                          {entry.amount > 0 ? `+${entry.amount}` : entry.amount} credits
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {view === "sessions" && (
          <section aria-labelledby="sessions-heading" className="mt-8">
            <h2 id="sessions-heading" className="text-2xl font-black uppercase tracking-tight">My Sessions</h2>
            <p className="mt-1 text-sm text-slate-600">
              {member.name} · {myActive} active (max 3) · Full refund ≥2 hr before, else 50% rounded down.
            </p>

            {/* Upcoming schedule — next 7 days, grouped by day */}
            <Card className="mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base uppercase tracking-tight">
                  <CalendarClock className="size-5" aria-hidden /> Upcoming schedule
                </CardTitle>
                <p className="text-sm text-slate-600">Your booked sessions over the next 7 days.</p>
              </CardHeader>
              <CardContent>
                {(() => {
                  const upcoming = mySessions
                    .filter((b) => b.status === "Booked" && new Date(b.startsAt).getTime() >= now.getTime() - b.durationMin * 60000 && new Date(b.startsAt).getTime() <= now.getTime() + 7 * 24 * 3600e3)
                    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
                  if (upcoming.length === 0)
                    return <p className="text-sm text-slate-600">Nothing booked in the next 7 days. Book a slot in the marketplace.</p>;
                  const byDay = new Map<string, Booking[]>();
                  for (const b of upcoming) {
                    const day = new Date(b.startsAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
                    byDay.set(day, [...(byDay.get(day) ?? []), b]);
                  }
                  return (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {[...byDay.entries()].map(([day, items]) => (
                        <div key={day} className="rounded-xl bg-slate-50 p-3">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{day}</p>
                          <ul className="mt-2 space-y-2">
                            {items.map((b) => (
                              <li key={b.id} className="text-sm">
                                <span className="font-semibold">{formatDateTime(b.startsAt)}</span>
                                <span className="block text-slate-600">{offerById(b.offerId)?.title ?? "Session"} · with {memberName(b.mentorId)} · {b.durationMin} min</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {mySessions.length === 0 ? (
              <Card className="mt-4">
                <CardContent className="py-10 text-center">
                  <CalendarCheck className="mx-auto size-8 text-slate-400" aria-hidden />
                  <p className="mt-3 font-semibold">No sessions yet</p>
                  <p className="mt-1 text-sm text-slate-600">Book a slot in the marketplace.</p>
                  <Button className="mt-4" onClick={() => setView("marketplace")}>Browse the marketplace</Button>
                </CardContent>
              </Card>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {mySessions.map((booking) => {
                  const offer = offerById(booking.offerId);
                  const draft = ratingDraft[booking.id] ?? booking.rating ?? 0;
                  return (
                    <Card key={booking.id}>
                      <CardHeader className="pb-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={booking.status === "Booked" ? "default" : booking.status === "Completed" ? "success" : "danger"}>
                            {booking.status}
                          </Badge>
                          <span className="font-mono text-xs text-slate-500">{booking.id}</span>
                        </div>
                        <CardTitle className="pt-1">{offer?.title ?? "Session"}</CardTitle>
                        <p className="text-sm text-slate-600">Mentor: {memberName(booking.mentorId)}</p>
                      </CardHeader>
                      <CardContent>
                        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                          <div>
                            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">When</dt>
                            <dd className="font-semibold">{formatDateTime(booking.startsAt)}</dd>
                            <dd className="text-xs text-slate-500">{relativeLabel(booking.startsAt, now)}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Length</dt>
                            <dd className="font-semibold">{booking.durationMin} min</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Credits</dt>
                            <dd className="font-semibold">{booking.creditCost} credits</dd>
                          </div>
                        </dl>

                        {booking.status === "Booked" && (
                          <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-600">
                            <Clock className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                            Cancelling now refunds {refundFor(booking.creditCost, booking.startsAt, now)} of {booking.creditCost} credits
                            {new Date(booking.startsAt).getTime() - now.getTime() >= 2 * 3600e3
                              ? " (full refund — more than 2 hours to go)."
                              : " (50% rounded down — inside 2 hours)."}
                          </p>
                        )}

                        {booking.status === "Completed" && (
                          <div className="mt-4 border-t border-slate-100 pt-4">
                            {booking.rating !== null ? (
                              <>
                                <p className="text-sm font-medium text-slate-800">
                                  Your rating: {booking.rating}/5
                                </p>
                                <div className="mt-2 flex items-center gap-1" aria-label={`Rated ${booking.rating} out of 5`}>
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      aria-hidden
                                      className={cn("size-6", star <= (booking.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-slate-300")}
                                    />
                                  ))}
                                </div>
                              </>
                            ) : (
                              <>
                                <p className="text-sm font-medium text-slate-800" id={`rate-label-${booking.id}`}>
                                  Rate this session
                                </p>
                                <div className="mt-2 flex items-center gap-1" role="group" aria-labelledby={`rate-label-${booking.id}`}>
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      aria-label={`Rate ${star} out of 5`}
                                      aria-pressed={draft === star}
                                      onClick={() => setRatingDraft((d) => ({ ...d, [booking.id]: star }))}
                                      className="rounded-md p-1 hover:bg-amber-50"
                                    >
                                      <Star
                                        aria-hidden
                                        className={cn("size-6", star <= draft ? "fill-amber-400 text-amber-400" : "text-slate-300")}
                                      />
                                    </button>
                                  ))}
                                  <Button size="sm" className="ml-2" onClick={() => attemptRate(booking)}>
                                    Submit rating
                                  </Button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                        {booking.status === "Booked" && (
                          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                            <Button size="sm" variant="destructive" onClick={() => attemptCancel(booking)}>
                              Cancel session
                            </Button>
                            <span className="text-xs text-slate-500">Rating after completion</span>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === "mentor" && (
          <section aria-labelledby="mentor-heading" className="mt-8">
            <h2 id="mentor-heading" className="text-2xl font-black uppercase tracking-tight">Mentor Desk</h2>
            <p className="mt-1 text-sm text-slate-600">
              {member.name} · Credits arrive only on completion, never at booking.
            </p>

            <div className="mt-4 grid items-start gap-4 lg:grid-cols-5">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Create a skill offer</CardTitle>
                  <p className="text-sm text-slate-600">Invalid entries are rejected with a reason.</p>
                </CardHeader>
                <CardContent>
                  <form onSubmit={submitOffer} noValidate>
                    <div>
                      <label htmlFor="offer-title" className={labelClass}>Title</label>
                      <Input
                        id="offer-title"
                        placeholder="e.g. Chess Openings for Beginners"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                      />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="offer-category" className={labelClass}>Category</label>
                        <select id="offer-category" className={selectClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="offer-level" className={labelClass}>Level</label>
                        <select id="offer-level" className={selectClass} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as Level })}>
                          {LEVELS.map((l) => (
                            <option key={l} value={l}>{l}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="offer-duration" className={labelClass}>Duration</label>
                        <select id="offer-duration" className={selectClass} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })}>
                          <option value={30}>30 minutes</option>
                          <option value={60}>60 minutes</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="offer-cost" className={labelClass}>Credit cost</label>
                        <select id="offer-cost" className={selectClass} value={form.creditCost} onChange={(e) => setForm({ ...form, creditCost: Number(e.target.value) })}>
                          {[1, 2, 3, 4, 5].map((c) => (
                            <option key={c} value={c}>{c} credit{c === 1 ? "" : "s"}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="mt-3">
                      <label htmlFor="offer-description" className={labelClass}>Description (optional)</label>
                      <textarea
                        id="offer-description"
                        rows={2}
                        placeholder="What will the learner get from this session?"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        className="w-full rounded-lg border border-white/70 bg-white/65 px-3 py-2 text-sm text-slate-900 shadow-inner backdrop-blur-xl placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      />
                    </div>

                    <fieldset className="mt-4">
                      <legend className="text-sm font-medium text-slate-800">
                        Time slots (at least one, all in the future)
                      </legend>
                      {form.slots.length === 0 && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
                          No slots added yet — an offer needs at least one slot.
                        </p>
                      )}
                      <ul className="mt-2 space-y-2">
                        {form.slots.map((slot, i) => (
                          <li key={i} className="flex items-center gap-2">
                            <label htmlFor={`offer-slot-${i}`} className="sr-only">
                              Slot {i + 1} date and time
                            </label>
                            <Input
                              id={`offer-slot-${i}`}
                              type="datetime-local"
                              value={slot}
                              onChange={(e) => {
                                const slots = form.slots.slice();
                                slots[i] = e.target.value;
                                setForm({ ...form, slots });
                              }}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Remove slot ${i + 1}`}
                              onClick={() => setForm({ ...form, slots: form.slots.filter((_, j) => j !== i) })}
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() =>
                          setForm({
                            ...form,
                            slots: [
                              ...form.slots,
                              toLocalInputValue(new Date(Date.now() + 24 * 3600e3)),
                            ],
                          })
                        }
                      >
                        <Plus aria-hidden /> Add a slot
                      </Button>
                    </fieldset>

                    <Button type="submit" className="mt-5 w-full">
                      Publish offer
                    </Button>
                  </form>

                  {myOffers.length > 0 && (
                    <div className="mt-6 border-t border-slate-100 pt-4">
                      <h3 className="text-sm font-bold">Your live offers ({myOffers.length})</h3>
                      <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                        {myOffers.map((offer) => (
                          <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>{offer.title}</span>
                            <span className="text-xs text-slate-500">
                              {offer.creditCost} credits · ★ {offer.ratingCount ? averageRating(offer).toFixed(1) : "new"} · {openSlots(state, offer, now).length} open
                              {isFullyBooked(state, offer, now) ? " · Fully Booked" : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-3">
                <CardHeader>
                  <CardTitle>Bookings on your offers</CardTitle>
                  <p className="text-sm text-slate-600">
                    Sorted by start time. Complete only after start.
                  </p>
                </CardHeader>
                <CardContent>
                  {mentorBookings.length === 0 ? (
                    <div className="py-8 text-center">
                      <Presentation className="mx-auto size-8 text-slate-400" aria-hidden />
                      <p className="mt-3 font-semibold">No bookings on your offers yet</p>
                      <p className="mt-1 text-sm text-slate-600">
                        Publish an offer and book it as another member.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {mentorBookings.map((booking) => {
                        const offer = offerById(booking.offerId);
                        const started = now.getTime() >= new Date(booking.startsAt).getTime();
                        return (
                          <li key={booking.id} className="flex flex-col items-start gap-2 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="flex flex-wrap items-center gap-1.5 font-medium">
                                {offer?.title ?? "Session"}
                                <Badge variant={booking.status === "Booked" ? "default" : booking.status === "Completed" ? "success" : "danger"}>
                                  {booking.status}
                                </Badge>
                                <span className="font-mono text-xs font-normal text-slate-500">{booking.id}</span>
                              </p>
                              <p className="mt-0.5 text-sm text-slate-600">
                                {memberName(booking.learnerId)} · {formatDateTime(booking.startsAt)} ({relativeLabel(booking.startsAt, now)}) · {booking.durationMin} min · {booking.creditCost} credits
                                {booking.rating !== null && ` · rated ${booking.rating}/5`}
                              </p>
                              {booking.status === "Booked" && (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {started
                                    ? "This session has started — you can mark it Completed to earn the credits."
                                    : "Not started yet — completing now will be blocked."}
                                </p>
                              )}
                            </div>
                            {booking.status === "Booked" && (
                              <Button
                                size="sm"
                                variant={started ? "default" : "outline"}
                                onClick={() => attemptComplete(booking)}
                              >
                                <CheckCircle2 aria-hidden /> Mark completed
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </section>
        )}
      </main>

      <footer className="glass-header border-b-0 border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-slate-600 sm:px-6">
          <p className="flex items-center gap-2">
            <Logo className="h-9" />
            <span>{STUDENT_NAME} · Roll Number: <strong className="text-slate-900">{ROLL_NUMBER}</strong></span>
          </p>
          <p>Fictional demo data · Saved in your browser</p>
          <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)}>
            <RotateCcw aria-hidden /> Reset Demo Data
          </Button>
        </div>
      </footer>

      {/* Confirm booking — slot details shown here, not repeated on the card */}
      {bookTarget && (() => {
        const offer = offerById(bookTarget.offerId);
        const slot = offer?.slots.find((sl) => sl.id === bookTarget.slotId);
        if (!offer || !slot) return null;
        const after = balance - offer.creditCost;
        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center" role="presentation">
            <div role="dialog" aria-modal="true" aria-labelledby="book-heading" className="glass-panel w-full max-w-md rounded-3xl bg-white/85 p-6">
              <div className="flex items-start justify-between gap-3">
                <h2 id="book-heading" className="flex items-center gap-2 text-lg font-bold">
                  <CalendarClock className="size-6 text-slate-900" aria-hidden />
                  Confirm booking
                </h2>
                <button type="button" aria-label="Close booking confirmation" onClick={() => setBookTarget(null)} className="rounded-md p-1 text-slate-500 hover:bg-white/70">
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <dl className="mt-4 space-y-2 rounded-2xl border border-white/60 bg-white/50 p-4 text-sm backdrop-blur-md">
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Skill</dt><dd className="text-right font-medium">{offer.title}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Mentor</dt><dd className="font-medium">{memberName(offer.mentorId)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">When</dt><dd className="text-right font-medium">{formatDateTime(slot.startsAt)} ({relativeLabel(slot.startsAt, now)})</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Duration</dt><dd className="font-medium">{offer.durationMin} min</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Credit cost</dt><dd className="font-medium">{offer.creditCost} credits</dd></div>
                <div className="flex justify-between gap-3 border-t border-white/70 pt-2"><dt className="text-slate-500">Your balance</dt><dd className="font-medium">{balance} credits</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Balance after booking</dt><dd className={after < 0 ? "font-bold text-red-700" : "font-bold"}>{after} credits</dd></div>
              </dl>
              <p className="mt-3 text-sm text-slate-600">
                Credits are deducted now; the mentor is paid on completion.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={confirmBooking}>Confirm booking</Button>
                <Button variant="outline" onClick={() => setBookTarget(null)}>Cancel</Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Booking confirmation */}
      {confirmation && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="confirmation-heading" className="glass-panel w-full max-w-md rounded-3xl bg-white/85 p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 id="confirmation-heading" className="flex items-center gap-2 text-lg font-bold">
                <CheckCircle2 className="size-6 text-emerald-600" aria-hidden />
                Booking confirmed
              </h2>
              <button type="button" aria-label="Close confirmation" onClick={() => setConfirmation(null)} className="rounded-md p-1 text-slate-500 hover:bg-slate-100">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <dl className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Booking ID</dt><dd className="font-mono font-bold">{confirmation.id}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Skill</dt><dd className="text-right font-medium">{offerById(confirmation.offerId)?.title}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Mentor</dt><dd className="font-medium">{memberName(confirmation.mentorId)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">When</dt><dd className="text-right font-medium">{formatDateTime(confirmation.startsAt)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Credits deducted</dt><dd className="font-medium">{confirmation.creditCost}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">New balance</dt><dd className="font-bold">{balance} credits</dd></div>
            </dl>
            <p className="mt-3 text-sm text-slate-600">
              Mentor is paid on completion.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={() => { setConfirmation(null); setView("sessions"); }}>View My Sessions</Button>
              <Button variant="outline" onClick={() => setConfirmation(null)}>Keep browsing</Button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation with refund preview */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="cancel-heading" className="glass-panel w-full max-w-md rounded-3xl bg-white/85 p-6">
            <h2 id="cancel-heading" className="text-lg font-bold">Cancel this session?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              <strong>{offerById(cancelTarget.offerId)?.title}</strong> with {memberName(cancelTarget.mentorId)} on {formatDateTime(cancelTarget.startsAt)} (booking {cancelTarget.id}).
            </p>
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
              Refund: {refundFor(cancelTarget.creditCost, cancelTarget.startsAt, new Date())} of {cancelTarget.creditCost} credits
              {new Date(cancelTarget.startsAt).getTime() - Date.now() >= 2 * 3600e3
                ? " — full refund, because the session starts at least 2 hours from now."
                : " — 50% rounded down, because the session starts in less than 2 hours."}{" "}
              The slot will open up for another learner.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="destructive" onClick={confirmCancel}>Yes, cancel session</Button>
              <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep my booking</Button>
            </div>
          </div>
        </div>
      )}

      {/* Reset confirmation */}
      {resetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="reset-heading" className="glass-panel w-full max-w-md rounded-3xl bg-white/85 p-6">
            <h2 id="reset-heading" className="text-lg font-bold">Reset Demo Data?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Restores the original seed, timed from now. Your changes will be cleared.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="destructive" onClick={resetDemo}>Yes, reset</Button>
              <Button variant="outline" onClick={() => setResetOpen(false)}>Keep my data</Button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={cn(
              "toast-in pointer-events-auto flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ring-1 ring-inset",
              t.kind === "success"
                ? "bg-emerald-700/90 text-white ring-white/30 backdrop-blur-xl"
                : "bg-red-700/90 text-white ring-white/30 backdrop-blur-xl",
            )}
          >
            {t.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="rounded-md p-0.5 hover:bg-white/20"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
