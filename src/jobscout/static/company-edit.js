import { isEmptyQuery, parseQuery, scoreFields } from "./search.js";

export const COMPANY_FILTERS = [
  ["all", "All companies"],
  ["applied", "With applications"],
  ["contacts", "With contacts"],
  ["manual", "Added by hand"],
  ["hidden", "Hidden"],
];

// company: covers merged names too
const NAME_SCOPES = { company: ["company", "aliases"] };

const filterTests = {
  all: (company) => !company.hidden,
  applied: (company) => !company.hidden && company.applications.length > 0,
  contacts: (company) => !company.hidden && company.contacts_count > 0,
  manual: (company) => !company.hidden && company.manual,
  hidden: (company) => company.hidden,
};

export function companyFilter(value) {
  return Object.hasOwn(filterTests, value) ? value : "all";
}

// merged names still find it
export function filterCompanies(companies, { query = "", show = "all" } = {}) {
  const parsed = parseQuery(query);
  const test = filterTests[companyFilter(show)];
  return companies.filter((company) => test(company)
    && (isEmptyQuery(parsed) || scoreFields(parsed, { company: company.name, aliases: (company.aliases || []).join(" ") }, NAME_SCOPES) !== null));
}

export function mergeTargets(companies, source) {
  return companies.filter((company) => company.key !== source.key && !company.hidden)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function counted(count, one, many) {
  const rule = new Intl.PluralRules("en-US").select(count);
  return `${new Intl.NumberFormat().format(count)} ${rule === "one" ? one : many}`;
}

function listed(parts) {
  return new Intl.ListFormat("en-US", { type: "conjunction" }).format(parts);
}

// names both sides and what moves
export function mergeCopy(source, target) {
  const moving = [
    counted(source.postings.length, "job", "jobs"),
    ...(source.contacts_count ? [counted(source.contacts_count, "contact", "contacts")] : []),
    ...(source.saved_links_count ? [counted(source.saved_links_count, "link", "links")] : []),
  ];
  const notes = source.has_note ? ` ${source.name}'s notes are added below ${target.name}'s.` : "";
  return {
    title: `Merge ${source.name} into ${target.name}?`,
    body: `${listed(moving)} ${moving.length === 1 && source.postings.length === 1 ? "moves" : "move"} to ${target.name}, and later scout results for ${source.name} land there too. ${target.name} keeps its name, ATS account and logo.${notes} You can undo only right after.`,
  };
}

// stored urls predate the check
export function linkHref(url) {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" && parsed.hostname ? parsed.href : "";
  } catch { return ""; }
}

export function linkLabel(link) {
  if (link.label) return link.label;
  try { return new URL(link.url).hostname; } catch { return link.url; }
}

// furthest along first, rejections sink below strangers
const STANDING = ["offer", "interviewing", "applying", "applied", "queued"];
const TRACKED = new Set(["applying", "applied", "interviewing", "offer", "rejected"]);
const MOVED = { interviewing: "Interviewing", offer: "Offer", rejected: "Rejected" };

export const COMPANY_SORTS = [
  ["standing", "Status"],
  ["recent", "Recent activity"],
  ["name", "Name"],
  ["open", "Open roles"],
];

export function companySort(value) {
  return COMPANY_SORTS.some(([key]) => key === value) ? value : "standing";
}

function time(value) {
  const at = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(at) ? 0 : at;
}

function standingRank(status) {
  const rank = STANDING.indexOf(status);
  if (rank >= 0) return rank;
  return status === "rejected" ? STANDING.length + 1 : -1;
}

// the role that speaks for the company
export function standingJob(company) {
  let best = null;
  for (const job of company.postings || []) {
    const rank = standingRank(job.status);
    if (rank < 0) continue;
    const held = best ? standingRank(best.status) : Infinity;
    if (rank < held || (rank === held && time(job.application_updated_at) > time(best.application_updated_at))) best = job;
  }
  return best;
}

// still open and not already yours
export function openRoles(company) {
  return (company.postings || [])
    .filter((job) => !job.closed && !TRACKED.has(job.status) && job.status !== "archived")
    .sort((left, right) => time(right.first_seen) - time(left.first_seen));
}

// closed or dismissed, kept for the record
export function pastRoles(company) {
  return (company.postings || [])
    .filter((job) => !TRACKED.has(job.status) && (job.closed || job.status === "archived"))
    .sort((left, right) => time(right.first_seen) - time(left.first_seen));
}

// live applications first, the newest move on top
export function byStanding(left, right) {
  return standingRank(left.status) - standingRank(right.status)
    || time(right.application_updated_at) - time(left.application_updated_at);
}

export function isApplication(job) {
  return TRACKED.has(job.status);
}

// postings carry the live status, the applications list is a snapshot
export function applicationsOf(company) {
  return (company.postings || []).filter(isApplication).sort(byStanding);
}

export function lastActivity(company) {
  let latest = 0;
  for (const job of company.postings || []) {
    latest = Math.max(latest, time(job.application_updated_at), time(job.applied_at), time(job.first_seen));
  }
  return latest;
}

export function sortCompanies(companies, sort = "standing") {
  const facts = new Map(companies.map((company) => {
    const job = standingJob(company);
    return [company, { rank: job ? standingRank(job.status) : STANDING.length, recent: lastActivity(company), open: openRoles(company).length }];
  }));
  const name = (left, right) => left.name.localeCompare(right.name);
  const of = (company) => facts.get(company);
  const compare = {
    standing: (left, right) => of(left).rank - of(right).rank || of(right).recent - of(left).recent || name(left, right),
    recent: (left, right) => of(right).recent - of(left).recent || name(left, right),
    name,
    open: (left, right) => of(right).open - of(left).open || name(left, right),
  }[companySort(sort)];
  return [...companies].sort(compare);
}

// where most of its roles are
export function mainLocation(company) {
  const counts = new Map();
  for (const job of company.postings || []) {
    const place = String(job.location || "").trim();
    if (place) counts.set(place, (counts.get(place) || 0) + 1);
  }
  let best = "";
  for (const [place, count] of counts) if (!best || count > counts.get(best)) best = place;
  return best;
}

// tidy one feed's place string for display: "US, CA, Santa Clara, United States" reads "Santa Clara, CA"
const US_TAIL = /,\s*(united states( of america)?|usa|us)\s*$/i;
const WORKDAY_US = /^(?:US|USA)\s*,\s*([A-Z]{2})\s*,\s*(.+)$/;

function tidyPlace(place) {
  let text = place.replace(/\s+/g, " ").trim().replace(US_TAIL, "").trim();
  const workday = WORKDAY_US.exec(text);
  if (workday) text = `${workday[2].trim()}, ${workday[1]}`;
  // feeds sometimes send "annapolis, Maryland"
  return text.split(",").map((part) => part.trim().replace(/^[a-z]/, (letter) => letter.toUpperCase())).filter(Boolean).join(", ");
}

export function placeLabel(location) {
  const seen = new Set();
  const places = [];
  for (const raw of String(location || "").split(";")) {
    const place = tidyPlace(raw);
    if (place && !seen.has(place.toLowerCase())) {
      seen.add(place.toLowerCase());
      places.push(place);
    }
  }
  return places.join("; ");
}

// open items on top, soonest first, then the past newest first
export function companyTimeline(company, { interviews = [], reminders = [], now = Date.now() } = {}) {
  const postings = company.postings || [];
  const titles = new Map(postings.map((job) => [job.dedupe_key, job.title]));
  const open = [];
  const past = [];
  for (const job of postings) {
    if (job.applied_at) past.push({ kind: "applied", at: time(job.applied_at), label: `Applied · ${job.title}` });
    if (MOVED[job.status] && time(job.application_updated_at) > time(job.applied_at)) {
      past.push({ kind: job.status, at: time(job.application_updated_at), label: `${MOVED[job.status]} · ${job.title}` });
    }
  }
  for (const interview of interviews) {
    if (!titles.has(interview.dedupe_key) || interview.cancelled_at) continue;
    const label = String(interview.notes || "").split("\n").map((line) => line.trim()).find(Boolean) || "Interview";
    const event = { kind: "interview", at: time(interview.starts_at), label, timed: true };
    (event.at >= now ? open : past).push(event);
  }
  // a follow-up stays open until it is done
  for (const reminder of reminders) {
    if (!titles.has(reminder.dedupe_key) || reminder.status === "done") continue;
    open.push({ kind: "reminder", at: time(reminder.snoozed_until || reminder.due_at), label: reminder.note || `Follow up · ${titles.get(reminder.dedupe_key)}` });
  }
  for (const contact of company.contacts || []) {
    if (contact.source === "linkedin_csv" || !contact.created_at) continue;
    past.push({ kind: "contact", at: time(contact.created_at), label: `Added ${contact.name}` });
  }
  return [
    ...open.filter((event) => event.at).sort((left, right) => left.at - right.at).map((event) => ({ ...event, open: true })),
    ...past.filter((event) => event.at).sort((left, right) => right.at - left.at),
  ];
}
