// match strength drawn as the fan, and the score's working

export const BLADES = [
  "M1.73 8.84C1.64 8.6 1.71 8.33 1.9 8.17L5.54 5.09C5.6 5.04 5.69 5.05 5.74 5.11C5.77 5.14 5.78 5.18 5.77 5.22L4.85 13.85C4.78 14.47 3.91 14.59 3.69 14L1.73 8.84Z",
  "M6.96 3.52C7 3.13 7.4 2.89 7.77 3.02L11.81 4.55C12.16 4.68 12.3 5.1 12.11 5.42L7 13.88C6.67 14.43 5.82 14.15 5.89 13.51L6.96 3.52Z",
  "M13.05 7.36C13.23 7.11 13.57 7.04 13.83 7.19L17.94 9.53C18.2 9.68 18.31 10 18.2 10.28L16.75 13.79C16.68 13.96 16.54 14.09 16.36 14.14L7.57 16.62C7.02 16.77 6.59 16.14 6.93 15.68L13.05 7.36Z",
];

export const TIER_LABELS = { 1: "Fair match", 2: "Good match", 3: "Strong match" };

// one lit blade per band
export function fanTier(score) {
  const value = Number(score) || 0;
  if (value >= 140) return 3;
  if (value >= 100) return 2;
  return 1;
}

export function fanMarkup(tier, className = "fan-mark") {
  return `<svg class="${className}" data-tier="${tier}" viewBox="0 0 20 20" aria-hidden="true">${BLADES.map((d) => `<path d="${d}"/>`).join("")}</svg>`;
}

const AGE_LABELS = ["Posted today", "Posted yesterday"];

function line(key, label, icon, value) {
  return { key, label, icon, value };
}

// keys come from filters.score_breakdown
export function scoreLedger(job) {
  const detail = job?.score_detail && typeof job.score_detail === "object" ? job.score_detail : {};
  const lines = [];
  for (const [key, raw] of Object.entries(detail)) {
    const value = Number(raw);
    if (!Number.isFinite(value) || value === 0 || typeof raw === "boolean") continue;
    if (key === "role_named") lines.push(line(key, "Target role", "target", value));
    else if (key === "role_hinted") lines.push(line(key, "Related role", "target", value));
    else if (key === "off_target_discipline") lines.push(line(key, "Different field", "alert", value));
    else if (key === "co_op") lines.push(line(key, "Co-op", "briefcase", value));
    else if (key === "internship") lines.push(line(key, "Internship", "briefcase", value));
    else if (key === "wanted_term") lines.push(line(key, String(job.terms || "").split(/[,;]/)[0].trim() || "Wanted term", "graduationCap", value));
    else if (key === "stale_term") lines.push(line(key, "Past term", "graduationCap", value));
    else if (key === "fresh") lines.push(line(key, AGE_LABELS[job.age_days] || "Posted this week", "clock", value));
    else lines.push(line(key, key.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase()), "sliders", value));
  }
  const boost = Number(job?.rule_boost) || 0;
  if (boost) lines.push(line("rule_boost", "Your rules", "sliders", boost));
  const total = (Number(job?.score) || 0) + boost;
  return { lines, total };
}

export function signedPoints(value) {
  const number = new Intl.NumberFormat().format(Math.abs(value));
  return value < 0 ? `\u2212${number}` : `+${number}`;
}

// the brand color of a logo, so the company name can wear it
// rgba is canvas image data, returns #rrggbb or "" for a mono mark
export function dominantTint(rgba, { minShare = 0.04 } = {}) {
  const bins = new Map();
  let opaque = 0;
  for (let index = 0; index < rgba.length; index += 4) {
    if (rgba[index + 3] < 200) continue;
    opaque += 1;
    const r = rgba[index] / 255;
    const g = rgba[index + 1] / 255;
    const b = rgba[index + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const light = (max + min) / 2;
    const chroma = max - min;
    if (chroma < 0.22 || light < 0.12 || light > 0.9) continue;
    let hue;
    if (max === r) hue = ((g - b) / chroma) % 6;
    else if (max === g) hue = (b - r) / chroma + 2;
    else hue = (r - g) / chroma + 4;
    const bin = Math.round((hue * 60 + 360) % 360 / 15) % 24;
    const entry = bins.get(bin) || { weight: 0, r: 0, g: 0, b: 0 };
    entry.weight += chroma;
    entry.r += rgba[index] * chroma;
    entry.g += rgba[index + 1] * chroma;
    entry.b += rgba[index + 2] * chroma;
    bins.set(bin, entry);
  }
  let best = null;
  for (const entry of bins.values()) if (!best || entry.weight > best.weight) best = entry;
  if (!best || !opaque || best.weight / opaque < minShare) return "";
  const hex = (channel) => Math.round(channel / best.weight).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}
