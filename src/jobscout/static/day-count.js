// local days match how people count
const WAITING = new Set(["applied", "interviewing"]);
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function localDay(value) {
  const only = typeof value === "string" ? DATE_ONLY.exec(value) : null;
  const date = only ? new Date(Number(only[1]), Number(only[2]) - 1, Number(only[3])) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  // utc math skips dst hour shifts
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dayCount(status, appliedAt, now = new Date()) {
  if (!WAITING.has(status) || !appliedAt) return null;
  const start = localDay(appliedAt);
  const today = localDay(now);
  if (start === null || today === null) return null;
  return Math.max(0, Math.round((today - start) / 86400000));
}

export function dayCountLabel(days) {
  if (days === 0) return "Applied today";
  return `Applied ${new Intl.NumberFormat().format(days)} ${days === 1 ? "day" : "days"} ago`;
}

export function dayCountMarkup(status, appliedAt, now = new Date()) {
  const days = dayCount(status, appliedAt, now);
  if (days === null) return "";
  return `<span class="day-count" aria-hidden="true">Day ${new Intl.NumberFormat().format(days)}</span><span class="visually-hidden">${dayCountLabel(days)}</span>`;
}

// days until a posting closes, same local day math
export function daysLeft(deadline, now = new Date()) {
  if (!deadline) return null;
  const end = localDay(deadline);
  const today = localDay(now);
  if (end === null || today === null) return null;
  return Math.round((end - today) / 86400000);
}

export function deadlineDate(deadline, options = { month: "short", day: "numeric" }) {
  const day = deadline ? localDay(deadline) : null;
  if (day === null) return "";
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(new Date(day));
}

// big number readout, the date sits above it
export function daysLeftMarkup(deadline, now = new Date()) {
  const days = daysLeft(deadline, now);
  if (days === null) return "";
  const date = deadlineDate(deadline).toUpperCase();
  const spoken = deadlineDate(deadline, { month: "long", day: "numeric" });
  const top = `<span class="days-left-date" aria-hidden="true">${date}</span>`;
  if (days < 0) return `<div class="days-left" data-state="closed">${top}<span class="days-left-word" aria-hidden="true">Closed</span><span class="visually-hidden">Closed ${spoken}</span></div>`;
  if (days === 0) return `<div class="days-left" data-state="today">${top}<span class="days-left-word" aria-hidden="true">Today</span><span class="visually-hidden">Closes today</span></div>`;
  const count = new Intl.NumberFormat().format(days);
  const unit = days === 1 ? "day" : "days";
  return `<div class="days-left" data-state="counting">${top}<span class="days-left-readout" aria-hidden="true"><span class="days-left-count">${count}</span><span class="days-left-unit">${unit}<br>left</span></span><span class="visually-hidden">${count} ${unit} left, closes ${spoken}</span></div>`;
}
