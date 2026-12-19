import assert from "node:assert/strict";
import test from "node:test";

import { applicationsOf, byStanding, companyFilter, companySort, companyTimeline, filterCompanies, isApplication, lastActivity, linkHref, linkLabel, mainLocation, mergeCopy, placeLabel, mergeTargets, openRoles, pastRoles, sortCompanies, standingJob } from "../src/jobscout/static/company-edit.js";

const company = (name, extra = {}) => ({
  key: name.toLowerCase(), name, applications: [], postings: [], contacts_count: 0,
  saved_links_count: 0, has_note: false, hidden: false, manual: false, aliases: [], ...extra,
});

const companies = [
  company("Acme", { applications: [{}], aliases: ["Globex"] }),
  company("Initech", { manual: true, contacts_count: 2 }),
  company("Hooli", { hidden: true, applications: [{}] }),
];

test("the default filter leaves hidden companies out", () => {
  assert.deepEqual(filterCompanies(companies).map((item) => item.name), ["Acme", "Initech"]);
});

test("each filter keeps its own companies", () => {
  const names = (show) => filterCompanies(companies, { show }).map((item) => item.name);
  assert.deepEqual(names("applied"), ["Acme"]);
  assert.deepEqual(names("contacts"), ["Initech"]);
  assert.deepEqual(names("manual"), ["Initech"]);
  assert.deepEqual(names("hidden"), ["Hooli"]);
});

test("search matches names and merged names", () => {
  assert.deepEqual(filterCompanies(companies, { query: " ini " }).map((item) => item.name), ["Initech"]);
  assert.deepEqual(filterCompanies(companies, { query: "GLOB" }).map((item) => item.name), ["Acme"]);
  assert.deepEqual(filterCompanies(companies, { query: "hoo" }), []);
  assert.deepEqual(filterCompanies(companies, { query: "hoo", show: "hidden" }).map((item) => item.name), ["Hooli"]);
});

test("search folds accents and ands words in any order", () => {
  const list = [company("Société Générale", { aliases: ["SocGen"] }), company("General Motors"), company("Motorola")];
  const names = (query) => filterCompanies(list, { query }).map((item) => item.name);
  assert.deepEqual(names("societe"), ["Société Générale"]);
  assert.deepEqual(names("motors general"), ["General Motors"]);
  assert.deepEqual(names("gen -motors"), ["Société Générale"]);
  assert.deepEqual(names("socgen"), ["Société Générale"]);
  assert.deepEqual(names("mtr"), []);
});

test("company scope and its negation cover merged names", () => {
  const names = (query) => filterCompanies(companies, { query }).map((item) => item.name);
  assert.deepEqual(names("company:globex"), ["Acme"]);
  assert.deepEqual(names("-company:globex"), ["Initech"]);
  assert.deepEqual(names("company:acme -company:globex"), []);
  assert.deepEqual(names("title:globex"), []);
});

test("unknown filters fall back to all", () => {
  assert.equal(companyFilter("everything"), "all");
  assert.equal(companyFilter("__proto__"), "all");
  assert.equal(companyFilter("hidden"), "hidden");
});

test("merge targets skip the source and hidden companies", () => {
  const zeta = company("Zeta");
  assert.deepEqual(mergeTargets([zeta, ...companies], companies[0]).map((item) => item.name), ["Initech", "Zeta"]);
});

test("merge copy names both companies and the counts that move", () => {
  const source = company("Globex", { postings: [{}, {}], contacts_count: 1, saved_links_count: 0, has_note: true });
  const copy = mergeCopy(source, company("Acme"));
  assert.equal(copy.title, "Merge Globex into Acme?");
  assert.match(copy.body, /^2 jobs and 1 contact move to Acme/);
  assert.match(mergeCopy(company("Globex", { postings: [{}] }), company("Acme")).body, /^1 job moves to Acme/);
  assert.match(mergeCopy(company("Globex", { saved_links_count: 3, contacts_count: 2 }), company("Acme")).body, /^0 jobs, 2 contacts, and 3 links move/);
  assert.match(copy.body, /Acme keeps its name, ATS account and logo\./);
  assert.match(copy.body, /Globex's notes are added below Acme's\./);
  assert.doesNotMatch(mergeCopy(company("Globex"), company("Acme")).body, /notes/);
});

test("only https links get an href", () => {
  assert.equal(linkHref("https://acme.example/careers"), "https://acme.example/careers");
  assert.equal(linkHref("http://acme.example"), "");
  assert.equal(linkHref("javascript:alert(1)"), "");
  assert.equal(linkHref("not a url"), "");
  assert.equal(linkHref(null), "");
});

test("a link without a label shows its host", () => {
  assert.equal(linkLabel({ label: "Careers", url: "https://acme.example/jobs" }), "Careers");
  assert.equal(linkLabel({ label: "", url: "https://jobs.acme.example/x" }), "jobs.acme.example");
  assert.equal(linkLabel({ label: "", url: "nonsense" }), "nonsense");
});

const job = (key, status, extra = {}) => ({ dedupe_key: key, title: `Role ${key}`, status, closed: false, ...extra });

test("the furthest status speaks for the company", () => {
  const acme = company("Acme", { postings: [job("a", "rejected"), job("b", "applied"), job("c", "interviewing"), job("d", "new")] });
  assert.equal(standingJob(acme).dedupe_key, "c");
  assert.equal(standingJob(company("Quiet", { postings: [job("e", "new"), job("f", "archived")] })), null);
  assert.equal(standingJob(company("Done", { postings: [job("g", "rejected")] })).dedupe_key, "g");
});

test("a tie goes to the newer update", () => {
  const acme = company("Acme", { postings: [
    job("a", "applied", { application_updated_at: "2026-01-02T00:00:00Z" }),
    job("b", "applied", { application_updated_at: "2026-02-02T00:00:00Z" }),
  ] });
  assert.equal(standingJob(acme).dedupe_key, "b");
});

test("open roles skip closed, dismissed and tracked postings, newest first", () => {
  const acme = company("Acme", { postings: [
    job("a", "new", { first_seen: "2026-01-01T00:00:00Z" }),
    job("b", "saved", { first_seen: "2026-03-01T00:00:00Z" }),
    job("c", "new", { closed: true }),
    job("d", "archived"),
    job("e", "applied"),
    job("f", "queued", { first_seen: "2026-02-01T00:00:00Z" }),
  ] });
  assert.deepEqual(openRoles(acme).map((item) => item.dedupe_key), ["b", "f", "a"]);
});

test("unknown sorts fall back to status", () => {
  assert.equal(companySort("open"), "open");
  assert.equal(companySort("shoe size"), "standing");
  assert.equal(companySort(null), "standing");
});

test("status sort puts live pipelines first and rejections last", () => {
  const list = [
    company("Zed", { postings: [job("z", "rejected")] }),
    company("Yonder", { postings: [job("y", "new")] }),
    company("Xeno", { postings: [job("x", "offer")] }),
    company("Wren", { postings: [job("w", "queued")] }),
  ];
  assert.deepEqual(sortCompanies(list).map((item) => item.name), ["Xeno", "Wren", "Yonder", "Zed"]);
});

test("the other sorts order by activity, name and open roles", () => {
  const list = [
    company("Bravo", { postings: [job("b1", "new", { first_seen: "2026-01-05T00:00:00Z" })] }),
    company("alpha", { postings: [job("a1", "new", { first_seen: "2026-01-01T00:00:00Z" }), job("a2", "new"), job("a3", "new")] }),
    company("Charlie", { postings: [job("c1", "applied", { applied_at: "2026-02-01T00:00:00Z" })] }),
  ];
  assert.deepEqual(sortCompanies(list, "recent").map((item) => item.name), ["Charlie", "Bravo", "alpha"]);
  assert.deepEqual(sortCompanies(list, "name").map((item) => item.name), ["alpha", "Bravo", "Charlie"]);
  assert.deepEqual(sortCompanies(list, "open").map((item) => item.name), ["alpha", "Bravo", "Charlie"]);
  assert.equal(lastActivity(company("Empty")), 0);
  assert.notEqual(sortCompanies(list), list, "sorting copies");
});

test("the main location is the most common one", () => {
  const acme = company("Acme", { postings: [job("a", "new", { location: "Austin, TX" }), job("b", "new", { location: " Remote " }), job("c", "new", { location: "Remote" }), job("d", "new")] });
  assert.equal(mainLocation(acme), "Remote");
  assert.equal(mainLocation(company("Empty")), "");
});

test("the timeline puts open items first and the past newest first", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");
  const acme = company("Acme", {
    postings: [
      job("a", "interviewing", { title: "Ground Software", applied_at: "2026-02-01T00:00:00Z", application_updated_at: "2026-02-20T00:00:00Z" }),
      job("b", "applied", { title: "Test Automation", applied_at: "2026-02-10T00:00:00Z", application_updated_at: "2026-02-10T00:00:00Z" }),
    ],
    contacts: [
      { name: "Marcus Bell", source: "manual", created_at: "2026-01-15T00:00:00Z" },
      { name: "Imported Person", source: "linkedin_csv", created_at: "2026-01-16T00:00:00Z" },
    ],
  });
  const interviews = [
    { dedupe_key: "a", starts_at: "2026-03-12T19:00:00Z", notes: "Technical screen\nbring notes" },
    { dedupe_key: "a", starts_at: "2026-02-25T19:00:00Z", notes: "" },
    { dedupe_key: "a", starts_at: "2026-03-11T19:00:00Z", cancelled_at: "2026-03-01T00:00:00Z" },
    { dedupe_key: "elsewhere", starts_at: "2026-03-11T19:00:00Z" },
  ];
  const reminders = [
    { dedupe_key: "b", due_at: "2026-03-09T00:00:00Z", status: "pending", note: "" },
    { dedupe_key: "b", due_at: "2026-03-01T00:00:00Z", status: "done", note: "" },
  ];
  const events = companyTimeline(acme, { interviews, reminders, now });
  assert.deepEqual(events.map((event) => [event.label, Boolean(event.open)]), [
    ["Follow up · Test Automation", true],
    ["Technical screen", true],
    ["Interview", false],
    ["Interviewing · Ground Software", false],
    ["Applied · Test Automation", false],
    ["Applied · Ground Software", false],
    ["Added Marcus Bell", false],
  ]);
});

test("a timeline needs nothing but the company", () => {
  assert.deepEqual(companyTimeline(company("Empty")), []);
});

test("past roles keep closed and dismissed postings that were never tracked", () => {
  const acme = company("Acme", { postings: [
    job("a", "new", { closed: true, first_seen: "2026-01-01T00:00:00Z" }),
    job("b", "archived", { first_seen: "2026-02-01T00:00:00Z" }),
    job("c", "rejected", { closed: true }),
    job("d", "new"),
  ] });
  assert.deepEqual(pastRoles(acme).map((item) => item.dedupe_key), ["b", "a"]);
});

test("applications order live ones first and rejections last", () => {
  const list = [
    job("a", "rejected", { application_updated_at: "2026-03-01T00:00:00Z" }),
    job("b", "applied", { application_updated_at: "2026-01-01T00:00:00Z" }),
    job("c", "applied", { application_updated_at: "2026-02-01T00:00:00Z" }),
    job("d", "interviewing"),
  ];
  assert.deepEqual([...list].sort(byStanding).map((item) => item.dedupe_key), ["d", "c", "b", "a"]);
});

test("applications come from the postings' live statuses", () => {
  const acme = company("Acme", { applications: [job("stale", "applied")], postings: [job("a", "new"), job("b", "applied"), job("c", "offer"), job("d", "queued")] });
  assert.deepEqual(applicationsOf(acme).map((item) => item.dedupe_key), ["c", "b"]);
  assert.equal(isApplication(job("x", "rejected")), true);
  assert.equal(isApplication(job("x", "queued")), false);
});

test("place labels drop the US tail, flip workday order and fix lowercase cities", () => {
  assert.equal(placeLabel("New Bremen, Ohio, United States"), "New Bremen, Ohio");
  assert.equal(placeLabel("US, CA, Santa Clara, United States of America"), "Santa Clara, CA");
  assert.equal(placeLabel("annapolis, Maryland, United States"), "Annapolis, Maryland");
  assert.equal(placeLabel("Lenexa, Kansas, United States; Houston, Texas, United States"), "Lenexa, Kansas; Houston, Texas");
  assert.equal(placeLabel("Toronto, Ontario, Canada"), "Toronto, Ontario, Canada");
  assert.equal(placeLabel("Remote in USA"), "Remote in USA");
  assert.equal(placeLabel("Austin, TX; austin, TX"), "Austin, TX");
  assert.equal(placeLabel(""), "");
});
