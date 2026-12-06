import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(
  amount: number | string | null | undefined,
  options?: { compact?: boolean; symbol?: boolean }
) {
  const value = Number(amount ?? 0);
  const formatter = new Intl.NumberFormat("en-NG", {
    style: options?.symbol === false ? "decimal" : "currency",
    currency: "NGN",
    notation: options?.compact ? "compact" : "standard",
    maximumFractionDigits: options?.compact ? 1 : 2,
    minimumFractionDigits: options?.compact ? 0 : 0,
  });
  return formatter.format(value);
}

export function formatDate(
  value: string | Date | null | undefined,
  opts?: Intl.DateTimeFormatOptions
) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...opts,
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  return formatDate(value, { hour: "numeric", minute: "2-digit" });
}

export function timeRemaining(value: string | Date | null | undefined, closedLabel = "Voting closed") {
  if (!value) return "—";
  const end = new Date(value).getTime();
  const diff = end - Date.now();
  if (diff <= 0) return closedLabel;
  if (diff < 60_000) return `${Math.ceil(diff / 1000)}s left`;
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h left`;
  }
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

export function initials(name?: string | null) {
  if (!name) return "C";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function truncate(value: string, length = 80) {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function percent(value: number, total: number) {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

export function generateReference(prefix = "CLV") {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${stamp}-${random}`;
}

/** "5 minutes", "1 hour", "90 minutes": the project runtime on the accelerated clock. */
export function formatRuntime(minutes: number | null | undefined) {
  const value = Number(minutes ?? 0);
  if (!value) return "—";
  if (value < 60) return `${value} min`;
  if (value % 60 === 0) return `${value / 60} hr`;
  return `${Math.floor(value / 60)} hr ${value % 60} min`;
}
