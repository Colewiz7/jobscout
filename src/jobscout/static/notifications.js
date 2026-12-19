// what the bell lists, pure so node can test it

const DAY = 86400000;
const HOUR = 3600000;
const OPEN = new Set(["new", "saved", "queued"]);

export const STRONG_SCORE = 140; // the fan's top tier

function time(value) {
  const at = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(at) ? null : at;
}

// deadlines are dates, they close at the end of the day
function deadlineAt(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? time(`${value}T23:59:59`) : time(value);
}

function closesLabel(at, now) {
  const days = Math.floor((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return "closes today";
  if (days === 1) return "closes tomorrow";
  return `closes ${new Date(at).toLocaleDateString(undefined, { weekday: "long" })}`;
}

function startsLabel(at, now) {
  const days = Math.floor((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);
  const clock = new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${days <= 0 ? "today" : days === 1 ? "tomorrow" : new Date(at).toLocaleDateString(undefined, { weekday: "long" })}, ${clock}`;
}

export function buildNotifications({ jobs = [], tracker = null, now = Date.now(), lastVisit = null, readAt = 0 } = {}) {
  const items = [];
  const seen = lastVisit ? time(lastVisit) : null;
  for (const job of jobs) {
    if (!job?.dedupe_key) continue;
    const first = time(job.first_seen);
    if (job.status === "new" && Number(job.score) >= STRONG_SCORE && first && (seen === null || first > seen) && now - first < 3 * DAY) {
      items.push({ id: `match:${job.dedupe_key}`, kind: "match", key: job.dedupe_key, title: `Strong match at ${job.company}`, detail: job.title, at: first });
    }
    const closes = deadlineAt(job.deadline);
    if (OPEN.has(job.status) && closes && closes >= now && closes - now <= 3 * DAY) {
      items.push({ id: `deadline:${job.dedupe_key}:${job.deadline}`, kind: "deadline", key: job.dedupe_key, title: `${job.company} ${closesLabel(closes, now)}`, detail: job.title, at: closes - 3 * DAY });
    }
  }
  for (const reminder of tracker?.reminders || []) {
    const due = time(reminder.snoozed_until || reminder.due_at);
    if (reminder.kind !== "follow_up" || reminder.status === "done" || !due || due > now) continue;
    const quiet = Math.max(1, Math.round((now - due) / DAY) + 7);
    items.push({ id: `follow:${reminder.id}:${reminder.revision ?? 0}`, kind: "follow_up", key: reminder.dedupe_key, title: `Follow up with ${reminder.company}`, detail: `No reply in ${quiet} days`, at: due });
  }
  for (const interview of tracker?.interviews || []) {
    const starts = time(interview.starts_at);
    if (interview.cancelled_at || !starts || starts < now || starts - now > 2 * DAY) continue;
    items.push({ id: `interview:${interview.id}`, kind: "interview", key: interview.dedupe_key, title: `${interview.company} interview ${startsLabel(starts, now)}`, detail: interview.title, at: starts - 2 * DAY });
  }
  items.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
  for (const item of items) item.unread = item.at > readAt;
  return items.slice(0, 20);
}

export function agoShort(at, now = Date.now()) {
  const gap = Math.max(0, now - at);
  if (gap < HOUR) return `${Math.max(1, Math.round(gap / 60000))}m`;
  if (gap < DAY) return `${Math.round(gap / HOUR)}h`;
  if (gap < 7 * DAY) return `${Math.round(gap / DAY)}d`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
