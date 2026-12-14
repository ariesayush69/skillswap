import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** shadcn/ui class-name helper. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  // One consistent 12-hour format everywhere: "Fri, Dec 18, 1:43 PM".
  return d.toLocaleString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function relativeLabel(iso: string, now: Date): string {
  const diffMs = new Date(iso).getTime() - now.getTime();
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  if (absMin < 60) {
    return diffMs >= 0 ? `in ${absMin} min` : `${absMin} min ago`;
  }
  const hours = Math.round(absMin / 60);
  if (hours < 48) {
    return diffMs >= 0 ? `in ${hours} hr` : `${hours} hr ago`;
  }
  const days = Math.round(hours / 24);
  return diffMs >= 0 ? `in ${days} days` : `${days} days ago`;
}
