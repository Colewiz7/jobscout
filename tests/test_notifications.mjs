import assert from "node:assert/strict";
import test from "node:test";
import { agoShort, buildNotifications } from "../src/jobscout/static/notifications.js";

process.env.TZ = "America/New_York";

const now = new Date(2026, 11, 19, 9, 0).getTime();
const hours = (count) => new Date(now - count * 3600000).toISOString();

const job = (overrides) => ({ dedupe_key: "k1", company: "Waymo", title: "SRE Intern", status: "new", score: 160, first_seen: hours(2), ...overrides });

test("a strong new match since the last visit rings the bell", () => {
  const items = buildNotifications({ jobs: [job()], now, lastVisit: hours(5) });
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, "match");
  assert.equal(items[0].title, "Strong match at Waymo");
});

test("weak or already seen matches stay quiet", () => {
  assert.equal(buildNotifications({ jobs: [job({ score: 90 })], now }).length, 0);
  assert.equal(buildNotifications({ jobs: [job()], now, lastVisit: hours(1) }).length, 0);
  assert.equal(buildNotifications({ jobs: [job({ first_seen: hours(80) })], now }).length, 0);
});

test("deadlines within three days are listed for open jobs only", () => {
  const items = buildNotifications({ jobs: [job({ score: 10, deadline: "2026-12-20" })], now });
  assert.deepEqual(items.map((item) => item.title), ["Waymo closes tomorrow"]);
  assert.equal(buildNotifications({ jobs: [job({ score: 10, status: "applied", deadline: "2026-12-20" })], now }).length, 0);
  assert.equal(buildNotifications({ jobs: [job({ score: 10, deadline: "2026-12-30" })], now }).length, 0);
});

test("due follow ups and near interviews come from the tracker", () => {
  const tracker = {
    reminders: [
      { id: 4, kind: "follow_up", status: "open", due_at: hours(48), company: "Snowflake", dedupe_key: "k2", revision: 1 },
      { id: 5, kind: "follow_up", status: "done", due_at: hours(48), company: "Done Co", dedupe_key: "k3" },
      { id: 6, kind: "follow_up", status: "open", due_at: hours(-24), company: "Later Co", dedupe_key: "k4" },
    ],
    interviews: [
      { id: 9, company: "NVIDIA", title: "Systems Intern", starts_at: new Date(now + 26 * 3600000).toISOString(), dedupe_key: "k5" },
      { id: 10, company: "Gone", starts_at: new Date(now + 3600000).toISOString(), cancelled_at: hours(1) },
    ],
  };
  const items = buildNotifications({ tracker, now });
  assert.deepEqual(items.map((item) => item.kind).sort(), ["follow_up", "interview"]);
  assert.equal(items.find((item) => item.kind === "follow_up").detail, "No reply in 9 days");
});

test("read state comes from the last time the bell was opened", () => {
  const [item] = buildNotifications({ jobs: [job()], now, readAt: now });
  assert.equal(item.unread, false);
  const [fresh] = buildNotifications({ jobs: [job()], now, readAt: now - 5 * 3600000 });
  assert.equal(fresh.unread, true);
});

test("short ages read like a feed", () => {
  assert.equal(agoShort(now - 30 * 1000, now), "1m");
  assert.equal(agoShort(now - 5 * 3600000, now), "5h");
  assert.equal(agoShort(now - 2 * 86400000, now), "2d");
  assert.equal(agoShort(now - 20 * 86400000, now), "Nov 29");
});
