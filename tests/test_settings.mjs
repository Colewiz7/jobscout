import assert from "node:assert/strict";
import test from "node:test";

import {
  ALERT_KINDS, documentDetail, documentSource, filterAlerts, identity, rankPoints, rankRules, readAccent, readAlerts,
  readStart, readTheme, rowOrder, ruleSentence, shortDate, storyWords, wordCount, youFields,
} from "../src/jobscout/static/settings.js";

const NOW = new Date("2026-12-19T12:00:00").getTime();

test("theme, accent and start fall back to defaults", () => {
  assert.equal(readTheme("light"), "light");
  assert.equal(readTheme("dark"), "dark");
  assert.equal(readTheme(null), "system");
  assert.equal(readTheme("sepia"), "system");
  assert.equal(readAccent("sage"), "sage");
  assert.equal(readAccent("neon"), "clay");
  assert.equal(readStart("/tracker"), "/tracker");
  assert.equal(readStart("/profile"), "/inbox");
  assert.equal(readStart("https://example.com"), "/inbox");
});

test("alerts stay on unless turned off", () => {
  assert.deepEqual(readAlerts(null), Object.fromEntries(ALERT_KINDS.map(([kind]) => [kind, true])));
  assert.equal(readAlerts('{"deadline":false}').deadline, false);
  assert.equal(readAlerts('{"deadline":false}').match, true);
  assert.equal(readAlerts("not json").match, true);
  assert.equal(readAlerts("[false]").match, true);
});

test("filterAlerts drops the kinds turned off", () => {
  const items = [{ kind: "match" }, { kind: "deadline" }, { kind: "interview" }];
  assert.deepEqual(filterAlerts(items, readAlerts('{"deadline":false}')).map((item) => item.kind), ["match", "interview"]);
});

const profile = {
  name: "Fallback Name",
  fields: [
    { key: "name", value: "Sam Rivera" },
    { key: "email", label: "Email", value: "sam.rivera@example.com" },
    { key: "phone", label: "Phone", value: "  " },
    { key: "school", value: "Northfield University" },
    { key: "degree", value: "B.S. Computer Science" },
    { key: "graduation", value: "May 2028" },
    { key: "github", label: "GitHub", value: "github.com/samr-builds" },
  ],
};

test("identity reads the header fields", () => {
  assert.deepEqual(identity(profile), { name: "Sam Rivera", line: "Northfield University · B.S. Computer Science · May 2028", initials: "SR" });
  assert.equal(identity({ name: "Ada", fields: [] }).initials, "A");
  assert.equal(identity({ fields: [{ key: "name", value: "Émile van der Berg" }] }).initials, "ÉB");
  assert.deepEqual(identity(null), { name: "", line: "", initials: "" });
});

test("youFields skips the header and blanks", () => {
  assert.deepEqual(youFields(profile).map((field) => field.key), ["email", "github"]);
});

test("word counts", () => {
  assert.equal(wordCount("  one two\nthree "), 3);
  assert.equal(wordCount(""), 0);
  assert.equal(storyWords({ situation: "a b", task: "c", action: "", result: "d e f" }), 6);
});

test("dates read short, with the year only when it differs", () => {
  assert.match(shortDate("2026-09-01", NOW), /Sep/);
  assert.doesNotMatch(shortDate("2026-09-01", NOW), /2026/);
  assert.match(shortDate("2025-09-01", NOW), /2025/);
  assert.equal(shortDate("", NOW), "");
  assert.equal(shortDate("someday", NOW), "");
});

test("document sources read as their last piece", () => {
  assert.equal(documentSource("https://files.example.com/resumes/sre%20resume.pdf"), "sre resume.pdf");
  assert.equal(documentSource("https://example.com/"), "example.com");
  assert.equal(documentSource("~/Documents/resume.pdf"), "resume.pdf");
  assert.equal(documentSource("C:\\cv\\general.docx"), "general.docx");
  assert.equal(documentSource(""), "");
  assert.match(documentDetail({ date: "2026-09-01", url: "resume.pdf" }, NOW), /Sep 1 · resume\.pdf/);
  assert.equal(documentDetail({}, NOW), "");
});

const rules = [
  { id: 1, kind: "boost_company", pattern: "Waymo", value: "25" },
  { id: 2, kind: "archive_title", pattern: "senior", value: "" },
  { id: 3, kind: "boost_company", pattern: "Apex Staffing", value: "-40" },
  { id: 4, kind: "tag_title", pattern: "firmware", value: "Embedded" },
];

test("rankRules splits chips from rows", () => {
  const { boosts, buries, rows } = rankRules(rules);
  assert.deepEqual(boosts.map((rule) => rule.id), [1]);
  assert.deepEqual(buries.map((rule) => rule.id), [3]);
  assert.deepEqual(rows.map((rule) => rule.id), [2, 4]);
});

test("rule sentences", () => {
  assert.equal(ruleSentence(rules[0]), "Lift Waymo by 25");
  assert.equal(ruleSentence(rules[1]), "Archive titles with “senior”");
  assert.equal(ruleSentence(rules[2]), "Sink Apex Staffing by 40");
  assert.equal(ruleSentence(rules[3]), "Tag “Embedded” when a title has “firmware”");
});

test("rows move among rows and chips trail them", () => {
  assert.deepEqual(rowOrder(rules, 4, 0), [4, 2, 1, 3]);
  assert.deepEqual(rowOrder(rules, 2, 1), [4, 2, 1, 3]);
  assert.deepEqual(rowOrder(rules, 1, 0), [1, 2, 3, 4]);
});

test("rank points take a plain number and the row's sign", () => {
  assert.equal(rankPoints("25", false), 25);
  assert.equal(rankPoints("25", true), -25);
  assert.equal(rankPoints("-25", false), 25);
  assert.equal(rankPoints(" 7 ", true), -7);
  assert.equal(rankPoints("0", false), null);
  assert.equal(rankPoints("101", false), null);
  assert.equal(rankPoints("lots", true), null);
  assert.equal(rankPoints("", true), null);
});
