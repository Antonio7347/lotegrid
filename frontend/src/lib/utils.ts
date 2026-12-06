import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const mxnFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMxn(value: number | string | null | undefined): string {
  const num = typeof value === "string" ? Number(value) : value ?? 0;
  if (Number.isNaN(num)) return "$0.00";
  return mxnFormatter.format(num);
}

export function formatNumber(value: number | string | null | undefined, decimals = 0): string {
  const num = typeof value === "string" ? Number(value) : value ?? 0;
  if (Number.isNaN(num)) return "0";
  return num.toLocaleString("es-MX", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCountdown(deadlineIso: string, nowMs: number): {
  label: string;
  urgent: boolean;
  expired: boolean;
} {
  const target = new Date(deadlineIso).getTime();
  const diff = target - nowMs;
  if (diff <= 0) {
    return { label: "CERRADO", urgent: false, expired: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  if (days > 0) {
    return {
      label: `${days}d ${pad(hours)}h ${pad(mins)}m`,
      urgent: false,
      expired: false,
    };
  }
  return {
    label: `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`,
    urgent: totalSec < 6 * 3600,
    expired: false,
  };
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getApiErrorMessage(err: unknown, fallback = "Ocurrió un error al procesar la solicitud"): string {
  if (typeof err === "object" && err !== null && "response" in err) {
    const resp = (err as { response?: { data?: { detail?: string; message?: string; errors?: Record<string, string> } } }).response;
    if (resp?.data?.errors) {
      const first = Object.entries(resp.data.errors)[0];
      if (first) return `${first[0]}: ${first[1]}`;
    }
    if (resp?.data?.detail) return resp.data.detail;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
