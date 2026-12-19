import assert from "node:assert/strict";
import test from "node:test";

import {
  DISPLAY_DEFAULTS, agendaDays, ageStep, dayLabel, daysBetween, hourRange, laneOf, lanesFor,
  layoutDay, readDisplay, snoozeTimes, stackByCompany, weekDays, weekGroups, weekStart,
} from "../src/jobscout/static/tracker-board.js";

// wednesday jan 13 2027, 10:40 local
const now = new Date(2027, 0, 13, 10, 40).getTime();
const daysAgo = (days, hour = 12) => new Date(2027, 0, 13 - days, hour).toISOString();

test("days count calendar days, not 24 hour blocks", () => {
  assert.equal(daysBetween(new Date(2027, 0, 12, 23, 30), new Date(2027, 0, 13, 0, 30)), 1);
  assert.equal(daysBetween(new Date(2027, 0, 13, 1), new Date(2027, 0, 13, 23)), 0);
  assert.equal(daysBetween(new Date(2027, 0, 15), now), -2);
});

test("quiet applications become no reply unless something is planned", () => {
  assert.equal(laneOf({ status: "applied", applied_at: daysAgo(31) }, { now }), "no_reply");
  assert.equal(laneOf({ status: "applied", applied_at: daysAgo(29) }, { now }), "applied");
  assert.equal(laneOf({ status: "applied", applied_at: daysAgo(45), next_step: "Email the recruiter" }, { now }), "applied");
  assert.equal(laneOf({ status: "applied", applied_at: daysAgo(45), next_step: "   " }, { now }), "no_reply");
  assert.equal(laneOf({ status: "applied", applied_at: daysAgo(10) }, { now, quietDays: 7 }), "no_reply");
  assert.equal(laneOf({ status: "applied", applied_at: null }, { now }), "applied");
  assert.equal(laneOf({ status: "interviewing", applied_at: daysAgo(60) }, { now }), "interviewing");
});

test("lanes keep every known status and skip unknown ones", () => {
  const lanes = lanesFor([
    { status: "applied", applied_at: daysAgo(2) },
    { status: "applied", applied_at: daysAgo(40) },
    { status: "offer" },
    { status: "archived" },
  ], { now });
  assert.deepEqual([...lanes.keys()], ["applying", "applied", "interviewing", "offer", "no_reply", "rejected"]);
  assert.equal(lanes.get("applied").length, 1);
  assert.equal(lanes.get("no_reply").length, 1);
  assert.equal(lanes.get("offer").length, 1);
  assert.equal([...lanes.values()].flat().length, 3);
});

test("fading steps up as an application waits", () => {
  assert.equal(ageStep({ applied_at: daysAgo(0) }, { now }), 0);
  assert.equal(ageStep({ applied_at: daysAgo(8) }, { now }), 1);
  assert.equal(ageStep({ applied_at: daysAgo(16) }, { now }), 2);
  assert.equal(ageStep({ applied_at: daysAgo(90) }, { now }), 3);
  assert.equal(ageStep({ applied_at: null }, { now }), 0);
});

test("weeks start on monday", () => {
  assert.equal(weekStart(new Date(2027, 0, 17, 22)).getTime(), new Date(2027, 0, 11).getTime());
  assert.equal(weekStart(new Date(2027, 0, 11, 0, 5)).getTime(), new Date(2027, 0, 11).getTime());
  assert.deepEqual(weekDays(now).map((day) => day.getDate()), [11, 12, 13, 14, 15, 16, 17]);
});

test("week groups read like a person would say them, newest first", () => {
  const jobs = [
    { id: "a", applied_at: daysAgo(1) },
    { id: "b", applied_at: daysAgo(2) },
    { id: "c", applied_at: daysAgo(6) },
    { id: "d", applied_at: daysAgo(12) },
    { id: "e", applied_at: daysAgo(20) },
    { id: "f", applied_at: null },
  ];
  const groups = weekGroups(jobs, { now, locale: "en-US" });
  assert.deepEqual(groups.map((group) => group.label), ["This week", "Last week", "Dec 28 – Jan 3", "Dec 21 – 27", "No date"]);
  assert.deepEqual(groups[0].jobs.map((job) => job.id), ["a", "b"]);
  assert.deepEqual(groups.at(-1).jobs.map((job) => job.id), ["f"]);
});

test("three roles at one company fold into a stack where the first one sat", () => {
  const jobs = ["Amazon", "Tesla", "Amazon", "Stripe", "Amazon", "Tesla"].map((company, index) => ({ company, id: index }));
  const items = stackByCompany(jobs);
  assert.deepEqual(items.map((item) => item.type === "stack" ? `stack:${item.company}:${item.jobs.length}` : item.job.id),
    ["stack:Amazon:3", 1, 3, 5]);
  assert.equal(stackByCompany(jobs, { min: 2 }).filter((item) => item.type === "stack").length, 2);
});

test("agenda puts overdue work in today and follows snoozes", () => {
  const reminders = [
    { id: 1, status: "pending", due_at: daysAgo(4) },
    { id: 2, status: "snoozed", due_at: daysAgo(3), snoozed_until: new Date(2027, 0, 14, 9).toISOString() },
    { id: 3, status: "pending", due_at: new Date(2027, 0, 19, 17).toISOString() },
    { id: 4, status: "pending", due_at: new Date(2027, 2, 1).toISOString() },
  ];
  const interviews = [
    { id: 9, starts_at: new Date(2027, 0, 13, 14).toISOString(), ends_at: new Date(2027, 0, 13, 14, 45).toISOString() },
    { id: 8, starts_at: new Date(2027, 0, 12, 14).toISOString() },
    { id: 7, starts_at: new Date(2027, 0, 15, 10).toISOString(), cancelled_at: daysAgo(1) },
  ];
  const days = agendaDays(reminders, interviews, { now });
  assert.deepEqual(days.map((day) => day.offset), [0, 1, 6]);
  assert.deepEqual(days[0].items.map((item) => [item.kind, item.overdue]), [["reminder", true], ["interview", false]]);
  assert.equal(days[1].items[0].reminder.id, 2);
  assert.equal(days[2].items[0].reminder.id, 3);
  assert.equal(dayLabel(days[0].day, now), "Today");
  assert.equal(dayLabel(days[1].day, now), "Tomorrow");
  assert.equal(dayLabel(days[2].day, now, "en-US"), "Tue, Jan 19");
});

test("snooze offers what still makes sense for the moment", () => {
  const stamp = (time) => [time.id, time.at.getDay(), time.at.getDate(), time.at.getHours()];
  assert.deepEqual(snoozeTimes(now).map(stamp), [
    ["later", 3, 13, 18], ["tomorrow", 4, 14, 9], ["weekend", 6, 16, 9], ["week", 1, 18, 9],
  ]);
  assert.deepEqual(snoozeTimes(new Date(2027, 0, 15, 19)).map(stamp), [["tomorrow", 6, 16, 9], ["week", 1, 18, 9]]);
  assert.deepEqual(snoozeTimes(new Date(2027, 0, 17, 8)).map(stamp), [["later", 0, 17, 18], ["tomorrow", 1, 18, 9]]);
});

test("saved display settings fall back one field at a time", () => {
  assert.deepEqual(readDisplay(null), DISPLAY_DEFAULTS);
  assert.deepEqual(readDisplay("{not json"), DISPLAY_DEFAULTS);
  const mixed = readDisplay(JSON.stringify({ density: "compact", stack: false, fold: ["nope"], quietDays: 3 }));
  assert.equal(mixed.density, "compact");
  assert.equal(mixed.stack, false);
  assert.deepEqual(mixed.fold, DISPLAY_DEFAULTS.fold);
  assert.equal(mixed.quietDays, DISPLAY_DEFAULTS.quietDays);
  assert.equal(readDisplay(JSON.stringify({ quietDays: 45 })).quietDays, 45);
});

test("the week grid stretches past working hours when it has to", () => {
  assert.deepEqual(hourRange([]), { from: 8, to: 18 });
  assert.deepEqual(hourRange([{ start: new Date(2027, 0, 13, 7, 30), end: new Date(2027, 0, 13, 19, 15) }]), { from: 7, to: 20 });
});

test("overlapping events split their day and the rest keep full width", () => {
  const at = (hour, minute = 0) => new Date(2027, 0, 13, hour, minute);
  const placed = layoutDay([
    { id: "a", start: at(9), end: at(10) },
    { id: "b", start: at(9, 30), end: at(10, 30) },
    { id: "c", start: at(13) },
  ], { from: 8 });
  const byId = Object.fromEntries(placed.map((item) => [item.event.id, item]));
  assert.deepEqual([byId.a.column, byId.a.columns], [0, 2]);
  assert.deepEqual([byId.b.column, byId.b.columns], [1, 2]);
  assert.deepEqual([byId.c.column, byId.c.columns, byId.c.top, byId.c.height], [0, 1, 300, 45]);
  assert.equal(byId.a.top, 60);
});
