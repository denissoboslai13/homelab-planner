export const COLOR_PRESETS = [
  { hex: "#7B6CF0", name: "Violet" },
  { hex: "#1696A8", name: "Teal" },
  { hex: "#4A9A2E", name: "Green" },
  { hex: "#FF8000", name: "Papaya" },
  { hex: "#E05A7A", name: "Rose" },
  { hex: "#5B8FE0", name: "Blue" },
  { hex: "#C084FC", name: "Orchid" },
  { hex: "#D9A326", name: "Amber" },
];

export const MS_PER_DAY = 86_400_000;

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso) {
  if (!iso) return null;
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function diffDays(dateA, dateB) {
  const utcA = Date.UTC(dateA.getFullYear(), dateA.getMonth(), dateA.getDate());
  const utcB = Date.UTC(dateB.getFullYear(), dateB.getMonth(), dateB.getDate());
  return Math.round((utcA - utcB) / MS_PER_DAY);
}

export function daysUntil(iso) {
  const target = parseISODate(iso);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return diffDays(target, today);
}

export function formatShortDate(iso) {
  const d = parseISODate(iso);
  if (!d) return "";
  const now = new Date();
  const opts =
    d.getFullYear() === now.getFullYear()
      ? { month: "short", day: "numeric" }
      : { month: "short", day: "numeric", year: "numeric" };
  return d.toLocaleDateString("en-US", opts);
}

export function formatRelativeDue(iso) {
  const diff = daysUntil(iso);
  if (diff === null) return { text: "No due date", tone: "muted" };
  if (diff < 0) {
    const abs = Math.abs(diff);
    return { text: `${abs}d overdue`, tone: "overdue" };
  }
  if (diff === 0) return { text: "Due today", tone: "soon" };
  if (diff === 1) return { text: "Due tomorrow", tone: "soon" };
  if (diff <= 4) return { text: `${diff}d left`, tone: "soon" };
  return { text: `${diff}d left`, tone: "normal" };
}
