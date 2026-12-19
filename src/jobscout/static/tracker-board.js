// grouping for the tracker: lanes, weeks, stacks, the agenda and the week grid

const DAY = 86400000;

export const LANES = ["applying", "applied", "interviewing", "offer", "no_reply", "rejected"];

export const LANE_LABELS = {
  applying: "Applying", applied: "Applied", interviewing: "Interviewing",
  offer: "Offer", no_reply: "No reply", rejected: "Rejected",
};

export const DISPLAY_DEFAULTS = {
  subgroup: "week", density: "auto", stack: true, fade: true,
  emptyLanes: false, fold: ["no_reply", "rejected"], quietDays: 30,
};

// bad or missing values fall back one at a time
export function readDisplay(raw) {
  let saved = {};
  try { saved = JSON.parse(raw || "{}") || {}; } catch { saved = {}; }
  const pick = (name, test) => (test(saved[name]) ? saved[name] : DISPLAY_DEFAULTS[name]);
  return {
    subgroup: pick("subgroup", (value) => ["week", "none"].includes(value)),
    density: pick("density", (value) => ["roomy", "auto", "compact"].includes(value)),
    stack: pick("stack", (value) => typeof value === "boolean"),
    fade: pick("fade", (value) => typeof value === "boolean"),
    emptyLanes: pick("emptyLanes", (value) => typeof value === "boolean"),
    fold: pick("fold", (value) => Array.isArray(value) && value.every((lane) => LANES.includes(lane))),
    quietDays: pick("quietDays", (value) => Number.isInteger(value) && value >= 7 && value <= 120),
  };
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

// calendar days, so 11pm to 1am is one day
export function daysBetween(from, to = Date.now()) {
  return Math.round((startOfDay(to) - startOfDay(from)) / DAY);
}

// quiet for a month with nothing planned reads as no reply
export function laneOf(job, { quietDays = DISPLAY_DEFAULTS.quietDays, now = Date.now() } = {}) {
  if (job.status === "applied" && job.applied_at && !String(job.next_step || "").trim() && daysBetween(job.applied_at, now) >= quietDays) return "no_reply";
  return job.status;
}

export function lanesFor(jobs, options = {}) {
  const lanes = new Map(LANES.map((lane) => [lane, []]));
  for (const job of jobs) lanes.get(laneOf(job, options))?.push(job);
  return lanes;
}

// older applications fade in four steps
export function ageStep(job, { quietDays = DISPLAY_DEFAULTS.quietDays, now = Date.now() } = {}) {
  if (!job.applied_at) return 0;
  const days = daysBetween(job.applied_at, now);
  return Math.min(3, Math.floor((days / quietDays) * 4));
}

// weeks start monday
export function weekStart(value) {
  const date = startOfDay(value);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

function isoDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function weekLabel(start, now = Date.now(), locale = undefined) {
  const weeks = Math.round((weekStart(now) - start) / (7 * DAY));
  if (weeks === 0) return "This week";
  if (weeks === 1) return "Last week";
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const month = new Intl.DateTimeFormat(locale, { month: "short" });
  const left = `${month.format(start)} ${start.getDate()}`;
  const right = start.getMonth() === end.getMonth() ? `${end.getDate()}` : `${month.format(end)} ${end.getDate()}`;
  return `${left} – ${right}`;
}

// newest week first, newest application first inside it
export function weekGroups(jobs, { now = Date.now(), locale = undefined } = {}) {
  const groups = new Map();
  const undated = [];
  for (const job of jobs) {
    if (!job.applied_at) { undated.push(job); continue; }
    const start = weekStart(job.applied_at);
    const key = isoDay(start);
    if (!groups.has(key)) groups.set(key, { key, start, jobs: [] });
    groups.get(key).jobs.push(job);
  }
  const ordered = [...groups.values()].sort((left, right) => right.start - left.start).map((group) => ({
    key: group.key,
    label: weekLabel(group.start, now, locale),
    jobs: group.jobs.sort((left, right) => new Date(right.applied_at) - new Date(left.applied_at)),
  }));
  if (undated.length) ordered.push({ key: "undated", label: "No date", jobs: undated });
  return ordered;
}

// three or more from one company fold into a stack where the first one was
export function stackByCompany(jobs, { min = 3, name = (job) => job.company } = {}) {
  const counts = new Map();
  for (const job of jobs) counts.set(name(job), (counts.get(name(job)) || 0) + 1);
  const stacks = new Map();
  const items = [];
  for (const job of jobs) {
    const company = name(job);
    if (counts.get(company) < min) { items.push({ type: "job", job }); continue; }
    if (!stacks.has(company)) {
      const stack = { type: "stack", company, jobs: [] };
      stacks.set(company, stack);
      items.push(stack);
    }
    stacks.get(company).jobs.push(job);
  }
  return items;
}

// --- agenda ---

function reminderAt(reminder) {
  return new Date(reminder.status === "snoozed" && reminder.snoozed_until ? reminder.snoozed_until : reminder.due_at);
}

// what's owed, by day. anything overdue sits in today
export function agendaDays(reminders, interviews, { now = Date.now(), horizon = 21 } = {}) {
  const today = startOfDay(now);
  const last = new Date(today);
  last.setDate(last.getDate() + horizon);
  const items = [
    ...reminders.map((reminder) => ({ kind: "reminder", at: reminderAt(reminder), reminder })),
    ...interviews.filter((item) => !item.cancelled_at && new Date(item.ends_at || item.starts_at) >= new Date(now))
      .map((interview) => ({ kind: "interview", at: new Date(interview.starts_at), interview })),
  ].filter((item) => item.at < last).sort((left, right) => left.at - right.at);
  const days = new Map();
  for (const item of items) {
    const day = item.at < today ? today : startOfDay(item.at);
    const key = isoDay(day);
    if (!days.has(key)) days.set(key, { key, day, offset: daysBetween(today, day), items: [] });
    days.get(key).items.push({ ...item, overdue: item.at < today });
  }
  return [...days.values()];
}

export function dayLabel(day, now = Date.now(), locale = undefined) {
  const offset = daysBetween(now, day);
  if (offset === 0) return "Today";
  if (offset === 1) return "Tomorrow";
  return new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(day);
}

// --- snooze ---

function at(base, days, hour) {
  const date = startOfDay(base);
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

// later today only while there's a today left
export function snoozeTimes(now = Date.now()) {
  const date = new Date(now);
  const weekday = date.getDay();
  const times = [];
  if (date.getHours() < 17) times.push({ id: "later", label: "Later today", at: at(date, 0, 18) });
  times.push({ id: "tomorrow", label: "Tomorrow", at: at(date, 1, 9) });
  if (weekday >= 1 && weekday <= 4) times.push({ id: "weekend", label: "This weekend", at: at(date, 6 - weekday, 9) });
  // on a sunday next monday is already tomorrow
  const monday = at(date, ((8 - weekday) % 7) || 7, 9);
  if (!times.some((time) => time.at.getTime() === monday.getTime())) times.push({ id: "week", label: "Next week", at: monday });
  return times;
}

// --- week grid ---

export function weekDays(anchor) {
  const start = weekStart(anchor);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return day;
  });
}

// the grid shows working hours, stretched to fit anything outside them
export function hourRange(events, { from = 8, to = 18 } = {}) {
  let first = from;
  let last = to;
  for (const event of events) {
    const start = new Date(event.start);
    const end = new Date(event.end || event.start);
    first = Math.min(first, start.getHours());
    last = Math.max(last, end.getHours() + (end.getMinutes() ? 1 : 0));
  }
  return { from: first, to: Math.min(24, Math.max(last, first + 1)) };
}

// overlapping events share their day's width, side by side
export function layoutDay(events, { from = 8 } = {}) {
  const sorted = [...events].map((event) => {
    const start = new Date(event.start);
    const end = event.end ? new Date(event.end) : new Date(start.getTime() + 45 * 60000);
    return { event, start, end: end > start ? end : new Date(start.getTime() + 30 * 60000) };
  }).sort((left, right) => left.start - right.start || right.end - left.end);
  const placed = [];
  let cluster = [];
  let clusterEnd = 0;
  const close = () => {
    const width = Math.max(1, ...cluster.map(({ entry }) => entry.column + 1));
    cluster.forEach(({ entry }) => { entry.columns = width; });
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) close();
    const taken = new Set(cluster.filter((other) => other.end > item.start).map(({ entry }) => entry.column));
    let column = 0;
    while (taken.has(column)) column += 1;
    const minutes = (item.start.getHours() - from) * 60 + item.start.getMinutes();
    const entry = { event: item.event, column, columns: 1, top: minutes, height: Math.max(20, (item.end - item.start) / 60000) };
    cluster.push({ entry, end: item.end });
    placed.push(entry);
    clusterEnd = Math.max(clusterEnd, item.end.getTime());
  }
  close();
  return placed;
}
