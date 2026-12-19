import assert from "node:assert/strict";
import test from "node:test";
import { dominantTint, fanMarkup, fanTier, scoreLedger, signedPoints } from "../src/jobscout/static/job-marks.js";

test("fan tiers follow the score bands", () => {
  assert.equal(fanTier(160), 3);
  assert.equal(fanTier(140), 3);
  assert.equal(fanTier(139), 2);
  assert.equal(fanTier(100), 2);
  assert.equal(fanTier(99), 1);
  assert.equal(fanTier(-40), 1);
  assert.equal(fanTier(undefined), 1);
});

test("the fan draws three blades and names its tier", () => {
  const svg = fanMarkup(2);
  assert.equal((svg.match(/<path/g) || []).length, 3);
  assert.match(svg, /data-tier="2"/);
  assert.match(svg, /aria-hidden="true"/);
});

test("the ledger explains the score in filter order", () => {
  const { lines, total } = scoreLedger({
    score: 160, terms: "Summer 2027, Fall 2027", age_days: 0,
    score_detail: { role_named: 100, wanted_term: 30, internship: 20, fresh: 10 },
  });
  assert.deepEqual(lines.map((item) => [item.label, item.value]), [
    ["Target role", 100], ["Summer 2027", 30], ["Internship", 20], ["Posted today", 10],
  ]);
  assert.equal(total, 160);
});

test("rules join the ledger and the total", () => {
  const { lines, total } = scoreLedger({ score: 50, rule_boost: 25, score_detail: { role_hinted: 25, internship: 20, fresh: 5 } });
  assert.equal(lines.at(-1).label, "Your rules");
  assert.equal(total, 75);
});

test("penalties stay negative and junk keys are skipped", () => {
  const { lines } = scoreLedger({ score: -60, score_detail: { off_target_discipline: -60, fixture: true, empty: 0 } });
  assert.deepEqual(lines.map((item) => item.key), ["off_target_discipline"]);
  assert.equal(signedPoints(-60), "\u221260");
  assert.equal(signedPoints(30), "+30");
});

test("a missing breakdown is an empty ledger", () => {
  assert.deepEqual(scoreLedger({ score: 12 }), { lines: [], total: 12 });
  assert.deepEqual(scoreLedger(null), { lines: [], total: 0 });
});

function image(pixels) {
  return Uint8ClampedArray.from(pixels.flatMap(([r, g, b, a = 255]) => [r, g, b, a]));
}

test("a brand color wins over white and black", () => {
  const teal = Array.from({ length: 30 }, () => [0, 191, 179]);
  const white = Array.from({ length: 50 }, () => [255, 255, 255]);
  const black = Array.from({ length: 20 }, () => [10, 10, 10]);
  assert.equal(dominantTint(image([...teal, ...white, ...black])), "#00bfb3");
});

test("a mono logo has no tint", () => {
  const gray = Array.from({ length: 100 }, (_, index) => [index * 2, index * 2, index * 2]);
  assert.equal(dominantTint(image(gray)), "");
});

test("transparent pixels are ignored", () => {
  const ghost = Array.from({ length: 90 }, () => [255, 0, 0, 0]);
  const blue = Array.from({ length: 10 }, () => [30, 90, 220]);
  assert.equal(dominantTint(image([...ghost, ...blue])), "#1e5adc");
});
