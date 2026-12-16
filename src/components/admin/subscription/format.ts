/**
 * Formatting and labels shared by the Subscription & billing screens.
 */

export const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const daysUntil = (iso?: string | null) =>
  iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null;

/** Rupees, whole when whole. */
export const rupees = (amount?: number | null) =>
  amount === undefined || amount === null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: amount % 1 ? 2 : 0,
      }).format(amount);

/** Integer paise as rupees. */
export const paise = (minor?: number | null) =>
  minor === undefined || minor === null
    ? "—"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(minor / 100);

/** A plan limit as text: −1 is unlimited, 0 is "not included". */
export const limitText = (v?: number | null) =>
  v === undefined || v === null ? "—" : v < 0 ? "Unlimited" : v === 0 ? "Not included" : v.toLocaleString("en-IN");

export type Tone = "slate" | "brand" | "green" | "amber" | "red" | "sky";

/** What each subscription, invoice, payment and request status reads as. */
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  trialing: { label: "Free trial", tone: "sky" },
  active: { label: "Active", tone: "green" },
  past_due: { label: "Payment overdue", tone: "amber" },
  suspended: { label: "On hold", tone: "red" },
  cancelled: { label: "Cancelled", tone: "slate" },
  expired: { label: "Expired", tone: "slate" },
  draft: { label: "Awaiting invoice", tone: "sky" },
  issued: { label: "Due", tone: "amber" },
  paid: { label: "Paid", tone: "green" },
  void: { label: "Cancelled", tone: "slate" },
  open: { label: "With the platform team", tone: "amber" },
  resolved: { label: "Done", tone: "green" },
  declined: { label: "Declined", tone: "slate" },
  confirmed: { label: "Received", tone: "green" },
  failed: { label: "Failed", tone: "red" },
};

export const ORDER_KIND: Record<string, string> = {
  new: "First purchase",
  renewal: "Renewal",
  upgrade: "Upgrade",
  downgrade: "Downgrade",
};

/** A plan's price for an interval, or null when it has none. */
export function priceFor(
  price: { monthly?: number; annual?: number } | undefined,
  interval: "monthly" | "annual",
): number | null {
  const v = interval === "annual" ? price?.annual : price?.monthly;
  return typeof v === "number" && v > 0 ? v : null;
}
