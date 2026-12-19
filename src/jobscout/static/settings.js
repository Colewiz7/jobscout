// what the profile page reads and writes, pure so node can test it

import { moveId } from "./inbox-edit.js";

export const THEMES = [["dark", "Dark"], ["light", "Light"], ["system", "System"]];
export const ACCENTS = [["clay", "Clay"], ["oxblood", "Oxblood"], ["sage", "Sage"], ["ink", "Ink"], ["brass", "Brass"], ["plum", "Plum"]];
export const START_ROUTES = [["/inbox", "Inbox"], ["/queue", "Queue"], ["/tracker", "Tracker"], ["/companies", "Companies"]];

// the bell's kinds, in the order the bell sorts them
export const ALERT_KINDS = [
  ["match", "Strong new match"],
  ["deadline", "Deadline within 3 days"],
  ["follow_up", "Follow-up due"],
  ["interview", "Interview within 2 days"],
];

export function readTheme(raw) {
  return raw === "dark" || raw === "light" ? raw : "system";
}

export function readAccent(raw) {
  return ACCENTS.some(([value]) => value === raw) ? raw : "clay";
}

export function readStart(raw) {
  return START_ROUTES.some(([route]) => route === raw) ? raw : "/inbox";
}

// everything stays on unless turned off
export function readAlerts(raw) {
  let saved = {};
  try { saved = JSON.parse(raw || "{}") || {}; } catch { saved = {}; }
  if (typeof saved !== "object" || Array.isArray(saved)) saved = {};
  return Object.fromEntries(ALERT_KINDS.map(([kind]) => [kind, saved[kind] !== false]));
}

export function filterAlerts(items, alerts) {
  return items.filter((item) => alerts[item.kind] !== false);
}

// the header shows these, so the field list skips them
const HEAD_KEYS = new Set(["name", "school", "degree", "graduation"]);

function fieldValue(fields, key) {
  return String(fields.find((field) => field.key === key)?.value || "").trim();
}

export function identity(profile) {
  const fields = profile?.fields || [];
  const name = fieldValue(fields, "name") || String(profile?.name || "").trim();
  const line = ["school", "degree", "graduation"].map((key) => fieldValue(fields, key)).filter(Boolean).join(" · ");
  const words = name.split(/\s+/).filter(Boolean);
  // spread, so an accent or emoji stays whole
  const first = (word) => [...word][0] || "";
  const initials = words.length ? `${first(words[0])}${words.length > 1 ? first(words.at(-1)) : ""}`.toUpperCase() : "";
  return { name, line, initials };
}

export function youFields(profile) {
  return (profile?.fields || []).filter((field) => !HEAD_KEYS.has(field.key) && String(field.value || "").trim());
}

export function wordCount(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function storyWords(story) {
  return ["situation", "task", "action", "result", "reflection"].reduce((sum, part) => sum + wordCount(story?.[part]), 0);
}

// a bare date is local, not utc
export function shortDate(value, now = Date.now()) {
  const text = String(value || "");
  const at = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00`) : new Date(text);
  if (Number.isNaN(at.getTime())) return "";
  const sameYear = at.getFullYear() === new Date(now).getFullYear();
  return at.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

// a path or url reads as its last piece
export function documentSource(url) {
  const text = String(url || "").trim();
  if (!text) return "";
  // a drive letter parses as a scheme, so only web links go through URL
  if (/^https?:\/\//i.test(text)) {
    try {
      const parsed = new URL(text);
      const last = parsed.pathname.split("/").filter(Boolean).at(-1);
      return decodeURIComponent(last || parsed.hostname);
    } catch { /* falls through to the plain split */ }
  }
  return text.split(/[\\/]/).filter(Boolean).at(-1) || text;
}

export function documentDetail(document, now = Date.now()) {
  return [shortDate(document?.date, now), documentSource(document?.url)].filter(Boolean).join(" · ");
}

// chips for companies, rows for titles
export function rankRules(rules = []) {
  const boosts = [];
  const buries = [];
  const rows = [];
  for (const rule of rules) {
    if (rule.kind !== "boost_company") rows.push(rule);
    else if (Number(rule.value) < 0) buries.push(rule);
    else boosts.push(rule);
  }
  return { boosts, buries, rows };
}

export function ruleSentence(rule) {
  if (rule.kind === "archive_title") return `Archive titles with “${rule.pattern}”`;
  if (rule.kind === "tag_title") return `Tag “${rule.value}” when a title has “${rule.pattern}”`;
  const points = Number(rule.value) || 0;
  return points < 0 ? `Sink ${rule.pattern} by ${-points}` : `Lift ${rule.pattern} by ${points}`;
}

// rows move among themselves, chips keep their order after them
export function rowOrder(rules, id, to) {
  const rows = rules.filter((rule) => rule.kind !== "boost_company").map((rule) => rule.id);
  const chips = rules.filter((rule) => rule.kind === "boost_company").map((rule) => rule.id);
  if (!rows.includes(id)) return rules.map((rule) => rule.id);
  return [...moveId(rows, id, to), ...chips];
}

// points come in plain, the sign comes from the row
export function rankPoints(raw, bury) {
  const points = Math.round(Math.abs(Number(String(raw ?? "").trim())));
  if (!Number.isFinite(points) || points < 1 || points > 100) return null;
  return bury ? -points : points;
}
