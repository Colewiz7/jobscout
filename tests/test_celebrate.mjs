import assert from "node:assert/strict";
import test from "node:test";
import { BURST_MS, bladeOpacity, burstBlades, flightPath, flightTicks, headingAt, pointAt, springCurve, springProgress, springSettle, stepBlade, tickScales, unwrapAngles } from "../src/jobscout/static/celebrate.js";

const near = (actual, expected, label, within = 0.001) => assert.ok(Math.abs(actual - expected) <= within, `${label}: ${actual} vs ${expected}`);

// park-miller, so a burst can be pinned
function seeded(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

test("a flight lifts off the press and lands on the target", () => {
  const from = { x: 600, y: 400 };
  const to = { x: 40, y: 120 };
  const path = flightPath(from, to);
  assert.deepEqual(pointAt(path, 0), from);
  assert.deepEqual(pointAt(path, 1), to);
  near(headingAt(path, 0), -90, "takeoff");
  assert.ok(Array.from({ length: 21 }, (_, index) => pointAt(path, index / 20).y).some((y) => y < Math.min(from.y, to.y)), "arcs over both ends");
});

test("the lift scales with distance but stays in bounds", () => {
  assert.equal(400 - flightPath({ x: 600, y: 400 }, { x: 40, y: 120 })[1].y, 180);
  assert.equal(0 - flightPath({ x: 0, y: 0 }, { x: 20, y: 0 })[1].y, 48);
  near(0 - flightPath({ x: 0, y: 0 }, { x: 300, y: 0 })[1].y, 105, "in between");
});

test("headings unwrap across due left", () => {
  assert.deepEqual(unwrapAngles([170, -170, -160]), [170, 190, 200]);
  assert.deepEqual(unwrapAngles([-170, 170]), [-170, -190]);
  assert.deepEqual(unwrapAngles([10, 20, 30]), [10, 20, 30]);
  assert.deepEqual(unwrapAngles([]), []);
});

test("a critically damped spring never overshoots and settles", () => {
  near(springProgress(0, 0.3), 0, "start");
  near(springProgress(5, 0.3), 1, "rest");
  let last = 0;
  for (let step = 0; step <= 100; step += 1) {
    const progress = springProgress(step / 100, 0.4);
    assert.ok(progress >= last - 1e-12 && progress <= 1 + 1e-9, `t=${step / 100}: ${progress}`);
    last = progress;
  }
  const settle = springSettle(0.3);
  assert.ok(1 - springProgress(settle, 0.3) <= 0.004);
  assert.ok(1 - springProgress(settle - 0.005, 0.3) > 0.004);
  assert.ok(springSettle(0.55) > springSettle(0.3));
});

test("the css curve is the same spring", () => {
  const curve = springCurve(0.3);
  assert.equal(curve.duration, Math.round(springSettle(0.3) * 1000));
  assert.match(curve.easing, /^linear\(0, [\d., ]+, 1\)$/);
  assert.equal(curve.easing.split(",").length, 21);
  const middle = Number(curve.easing.slice(7, -1).split(", ")[10]);
  near(middle, springProgress(springSettle(0.3) / 2, 0.3), "midpoint", 0.001);
});

test("flight ticks front load the trip and end on 1", () => {
  const ticks = flightTicks(0.55, 36);
  assert.equal(ticks.length, 37);
  near(ticks[0], 0, "start");
  assert.equal(ticks.at(-1), 1);
  for (let index = 1; index < ticks.length; index += 1) assert.ok(ticks[index] >= ticks[index - 1]);
  assert.ok(ticks[12] > 0.5, "most of the way by a third of the time");
});

test("a badge tick kicks out and rings back to rest", () => {
  const scales = tickScales();
  assert.equal(scales.length, 25);
  assert.equal(scales[0], 1);
  assert.equal(scales.at(-1), 1);
  const peak = Math.max(...scales);
  assert.ok(peak > 1.05 && peak < 1.4, `peak ${peak}`);
  assert.ok(Math.min(...scales) < 1, "rings past rest");
});

test("a burst spreads every blade shape around the circle and leans up", () => {
  const blades = burstBlades(14, seeded());
  assert.equal(blades.length, 14);
  assert.deepEqual([...new Set(blades.map((blade) => blade.shape))].sort(), [0, 1, 2]);
  const quadrant = (blade) => Math.floor((((Math.atan2(blade.vy + 420, blade.vx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)));
  assert.equal(new Set(blades.map(quadrant)).size, 4);
  assert.ok(blades.reduce((sum, blade) => sum + blade.vy, 0) / blades.length < -250);
  assert.deepEqual(burstBlades(14, seeded()), blades);
});

test("a blade slows, falls and keeps turning", () => {
  const blade = { shape: 0, x: 0, y: 0, vx: 300, vy: -400, angle: 0, spin: 360, tumble: 0, tumbleRate: 10, size: 12 };
  const next = stepBlade(blade, 0.016);
  assert.ok(next.vx < blade.vx && next.vx > 0);
  assert.ok(next.vy > blade.vy);
  near(next.angle, 360 * 0.016, "spin");
  near(next.tumble, 10 * 0.016, "tumble");
  assert.equal(blade.x, 0);
  let later = blade;
  for (let frame = 0; frame < 60; frame += 1) later = stepBlade(later, 1 / 60);
  assert.ok(later.vy > 0, "falling after a second");
});

test("blades hold, then fade out at the end", () => {
  assert.equal(bladeOpacity(0), 1);
  assert.equal(bladeOpacity(BURST_MS * 0.6), 1);
  near(bladeOpacity(BURST_MS * 0.825), 0.5, "halfway out");
  assert.equal(bladeOpacity(BURST_MS), 0);
  assert.equal(bladeOpacity(BURST_MS * 2), 0);
});
