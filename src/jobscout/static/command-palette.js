export function fuzzyScore(candidate, query) {
  const text = candidate.toLowerCase();
  const needle = query.trim().toLowerCase();
  if (!needle) return 1;
  let score = 0;
  let position = -1;
  for (const character of needle) {
    const next = text.indexOf(character, position + 1);
    if (next === -1) return -1;
    score += next === position + 1 ? 3 : 1;
    position = next;
  }
  return score - position / 100;
}

// the verb picks the icon, first match wins
const VERB_ICONS = [
  [/^(add|remove) tag/i, "tag"],
  [/^copy link/i, "link"],
  [/^copy/i, "copy"],
  [/^open (original|link|linkedin)/i, "external"],
  [/^open company/i, "companies"],
  [/^open\b/i, "go"],
  [/^(apply|mark applied)/i, "send"],
  [/^(add interview|pick a date)/i, "calendar"],
  [/^add link/i, "link"],
  [/^(edit|rename|change)/i, "pencil"],
  [/^save\b/i, "bookmark"],
  [/^(back to )?queue\b/i, "queue"],
  [/^(dismiss|remove|cancel)/i, "close"],
  [/^restore/i, "undo"],
  [/^(select|deselect)\b/i, "circleCheck"],
  [/^hide/i, "eyeOff"],
  [/^show\b/i, "eye"],
  [/^move to (top|start)/i, "toTop"],
  [/^move to (bottom|end)/i, "toBottom"],
  [/^move (up|down|left|right)\b/i, "sort"],
  [/^move to /i, "go"],
  [/^(later|snooze)/i, "hourglass"],
  [/^remind/i, "alarm"],
  [/^delete/i, "trash"],
  [/^archive/i, "archive"],
  [/^done\b/i, "check"],
  [/^email/i, "mail"],
  [/^export/i, "download"],
  [/eligibility/i, "shieldCheck"],
  [/default resume/i, "fileText"],
];

export function verbIcon(label, fallback = "more") {
  return VERB_ICONS.find(([pattern]) => pattern.test(label))?.[1] || fallback;
}

// one list feeds menu and palette
export function menuCommands(items, { prefix, detail, icon = "more", format = (spec) => spec }) {
  return items.filter((item) => !item.disabled && item.checked !== true).map((item, index) => {
    // a status row reads as a move
    const label = item.checked === false ? `Move to ${item.label}` : item.label;
    return { id: `${prefix}:${index}`, icon: verbIcon(label, icon), detail, run: item.run, label, shortcut: item.shortcut ? format(item.shortcut) : "" };
  });
}

// ties keep the subject first
export function rankCommands(entries, query) {
  return entries.map((entry, order) => ({ entry, order, score: fuzzyScore(`${entry.label} ${entry.detail}`, query) }))
    .filter((item) => item.score >= 0)
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .map((item) => item.entry);
}
