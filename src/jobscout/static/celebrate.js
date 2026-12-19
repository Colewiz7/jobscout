// finish flourishes: a paper plane when an application goes out, a fan burst
// for an offer, a logo that flies into the queue. the math up top runs in node

import { solve, toPhysics } from "./motion.js";
import { BLADES } from "./job-marks.js";

export const GRAVITY = 1600; // px/s², what the burst falls with
export const PLANE_RESPONSE = 0.55; // seconds, a throw that eases into the nav
export const LOGO_RESPONSE = 0.4;
export const BURST_MS = 1100;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// lifts straight off the press, then bends over toward the target
export function flightPath(from, to) {
  const lift = clamp(Math.hypot(to.x - from.x, to.y - from.y) * 0.35, 48, 180);
  return [
    from,
    { x: from.x, y: from.y - lift },
    { x: to.x + (from.x - to.x) * 0.35, y: Math.min(from.y, to.y) - lift / 2 },
    to,
  ];
}

export function pointAt([a, b, c, d], t) {
  const u = 1 - t;
  const wa = u * u * u, wb = 3 * u * u * t, wc = 3 * u * t * t, wd = t * t * t;
  return { x: wa * a.x + wb * b.x + wc * c.x + wd * d.x, y: wa * a.y + wb * b.y + wc * c.y + wd * d.y };
}

// degrees, 0 is due right and 90 straight down
export function headingAt([a, b, c, d], t) {
  const u = 1 - t;
  const dx = 3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x);
  const dy = 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

// keeps each turn within half a turn of the last, so a heading crossing due left doesn't spin
export function unwrapAngles(angles) {
  let last = null;
  return angles.map((angle) => {
    const near = last === null ? angle : angle + Math.round((last - angle) / 360) * 360;
    last = near;
    return near;
  });
}

// how far a critically damped spring has come after t seconds
export function springProgress(t, response = 0.4) {
  const { stiffness, damping, mass } = toPhysics({ duration: response, bounce: 0 });
  return 1 - solve(stiffness, damping, mass, 1, 0, t).x;
}

// seconds until it's close enough to call it landed
export function springSettle(response = 0.4, within = 0.004) {
  let t = 0;
  while (t < 3 && 1 - springProgress(t, response) > within) t += 0.005;
  return t;
}

// a critically damped spring as a css easing, and how long it runs
export function springCurve(response = 0.3, points = 20) {
  const settle = springSettle(response);
  const stops = Array.from({ length: points + 1 }, (_, index) => (index === points ? 1 : springProgress((index / points) * settle, response)));
  return { duration: Math.round(settle * 1000), easing: `linear(${stops.map((value) => Number(value.toFixed(3))).join(", ")})` };
}

// how far along a spring flight is at each of steps + 1 even ticks, ending on 1
export function flightTicks(response, steps = 30) {
  const settle = springSettle(response);
  return Array.from({ length: steps + 1 }, (_, index) => (index === steps ? 1 : springProgress((index / steps) * settle, response)));
}

// a kick that rings out around 1, for a badge as something lands
export function tickScales(steps = 24, { response = 0.3, ratio = 0.6, kick = 7 } = {}) {
  const { stiffness, damping, mass } = toPhysics({ duration: response, bounce: 1 - ratio });
  const span = response * 2.4;
  const scales = Array.from({ length: steps + 1 }, (_, index) => 1 + solve(stiffness, damping, mass, 0, kick, (index / steps) * span).x);
  scales[steps] = 1;
  return scales;
}

// random comes in so tests can pin the spread
export function burstBlades(count = 14, random = Math.random) {
  return Array.from({ length: count }, (_, index) => {
    const angle = ((index + random() * 0.6) / count) * Math.PI * 2;
    const speed = 360 + random() * 380;
    return {
      shape: index % BLADES.length,
      x: 0,
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 420, // up first, then it falls
      angle: random() * 360,
      spin: (random() - 0.5) * 1080,
      tumble: random() * Math.PI * 2,
      tumbleRate: 7 + random() * 7,
      size: 11 + random() * 6,
    };
  });
}

// air slows it, gravity pulls it down, it keeps turning
export function stepBlade(blade, dt, { gravity = GRAVITY, drag = 2.2 } = {}) {
  const keep = Math.exp(-drag * dt);
  const vx = blade.vx * keep;
  const vy = blade.vy * keep + gravity * dt;
  return {
    ...blade, vx, vy,
    x: blade.x + vx * dt,
    y: blade.y + vy * dt,
    angle: blade.angle + blade.spin * dt,
    tumble: blade.tumble + blade.tumbleRate * dt,
  };
}

// solid, then gone over the last third
export function bladeOpacity(elapsed, total = BURST_MS) {
  return clamp((total - elapsed) / (total * 0.35), 0, 1);
}

// --- the stage ---

const SVG = "http://www.w3.org/2000/svg";
let stage = null;
let playing = 0;
let lastPress = null;

const reduced = (doc) => doc.documentElement.dataset.motion === "reduce";
const popovers = typeof HTMLElement === "function" && "showPopover" in HTMLElement.prototype;

export function centerOf(node) {
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

// remembers where the last press let go, so effects start under the finger
export function trackPresses(doc = document) {
  doc.addEventListener("pointerup", (event) => { lastPress = { x: event.clientX, y: event.clientY, at: performance.now() }; }, true);
  doc.addEventListener("keydown", (event) => {
    if ((event.key !== "Enter" && event.key !== " ") || !(event.target instanceof Element)) return;
    lastPress = { ...centerOf(event.target), at: performance.now() };
  }, true);
}

export function pressPoint(maxAge = 800) {
  return lastPress && performance.now() - lastPress.at <= maxAge ? { x: lastPress.x, y: lastPress.y } : null;
}

// the top layer, so it clears open menus and dialogs. never takes a click
function enter(doc) {
  if (!stage?.isConnected) {
    stage = doc.createElement("div");
    stage.className = "fx-layer";
    stage.setAttribute("aria-hidden", "true");
    if (popovers) stage.popover = "manual";
    doc.body.append(stage);
  }
  if (popovers && !stage.matches(":popover-open")) stage.showPopover();
  playing += 1;
  return stage;
}

function leave(...nodes) {
  nodes.forEach((node) => node.remove());
  playing = Math.max(0, playing - 1);
  if (!playing && popovers && stage?.matches(":popover-open")) stage.hidePopover();
}

const place = (point, extra = "") => `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)${extra}`;

// a paper plane lifts off the button and arcs into the target
export function flyPlane({ from, to, markup, onLand = null, doc = document }) {
  const root = enter(doc);
  const path = flightPath(from, to);
  const plane = doc.createElement("span");
  plane.className = "fx-plane";
  plane.innerHTML = markup;
  // a dotted comet tail rides behind it
  const trail = doc.createElementNS(SVG, "svg");
  trail.classList.add("fx-trail");
  const id = `fx-trail-${Math.random().toString(36).slice(2)}`;
  const d = `M${path[0].x} ${path[0].y}C${path[1].x} ${path[1].y} ${path[2].x} ${path[2].y} ${path[3].x} ${path[3].y}`;
  trail.innerHTML = `<mask id="${id}" maskUnits="userSpaceOnUse"><path d="${d}" pathLength="1"/></mask><path class="fx-trail-dots" d="${d}" mask="url(#${id})"/>`;
  root.append(trail, plane);
  const steps = 36;
  const along = flightTicks(PLANE_RESPONSE, steps);
  const duration = springSettle(PLANE_RESPONSE) * 1000;
  const points = along.map((progress) => pointAt(path, progress));
  // distance flown so far, so the tail can trail the plane
  const lengths = points.map((point, index) => (index ? Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y) : 0));
  for (let index = 1; index < lengths.length; index += 1) lengths[index] += lengths[index - 1];
  const total = lengths[steps] || 1;
  // the icon's nose points up and to the right
  const turns = unwrapAngles(along.map((progress) => headingAt(path, Math.min(progress, 0.995)) + 45));
  const landing = along.findIndex((progress) => progress >= 0.92);
  const frames = along.map((progress, index) => {
    const scale = progress < 0.2 ? 1 + progress * 1.5 : 1.3 - (progress - 0.2) * 0.75;
    return { offset: index / steps, transform: place(points[index], ` rotate(${turns[index]}deg) scale(${scale})`), opacity: progress > 0.88 ? Math.max(0, (1 - progress) / 0.12) : 1 };
  });
  const tail = lengths.map((length, index) => ({ offset: index / steps, strokeDashoffset: `${0.3 - length / total}` }));
  const flight = plane.animate(frames, { duration, easing: "linear", fill: "forwards" });
  trail.querySelector("mask path").animate(tail, { duration, easing: "linear", fill: "forwards" });
  trail.animate([{ opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration, easing: "ease-out", fill: "forwards" });
  if (onLand) setTimeout(onLand, ((landing < 0 ? steps : landing) / steps) * duration);
  const done = () => leave(plane, trail);
  flight.finished.then(done, done);
}

// clay blades burst out, tumble like paper, and fall away
export function burstFan({ at, count = 14, doc = document, random = Math.random }) {
  const root = enter(doc);
  let blades = burstBlades(count, random);
  const nodes = blades.map((blade) => {
    const node = doc.createElementNS(SVG, "svg");
    node.classList.add("fx-blade");
    node.dataset.shape = String(blade.shape);
    node.innerHTML = `<path d="${BLADES[blade.shape]}"/>`;
    root.append(node);
    const box = node.firstChild.getBBox();
    node.setAttribute("viewBox", `${box.x} ${box.y} ${box.width} ${box.height}`);
    node.style.width = `${blade.size * (box.width / Math.max(box.width, box.height))}px`;
    node.style.height = `${blade.size * (box.height / Math.max(box.width, box.height))}px`;
    return node;
  });
  const start = performance.now();
  let last = start;
  const frame = (now) => {
    const elapsed = now - start;
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    blades = blades.map((blade) => stepBlade(blade, dt));
    const fade = bladeOpacity(elapsed);
    blades.forEach((blade, index) => {
      nodes[index].style.transform = place({ x: at.x + blade.x, y: at.y + blade.y }, ` rotate(${blade.angle}deg) scaleX(${Math.cos(blade.tumble).toFixed(3)})`);
      nodes[index].style.opacity = String(fade);
    });
    if (elapsed < BURST_MS) requestAnimationFrame(frame);
    else leave(...nodes);
  };
  requestAnimationFrame(frame);
}

// what reduced motion gets for an offer: a clay glow, no particles
export function glowAt({ at, doc = document }) {
  const root = enter(doc);
  const glow = doc.createElement("span");
  glow.className = "fx-glow";
  glow.style.transform = place(at);
  root.append(glow);
  const run = glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 700, easing: "ease-out" });
  const done = () => leave(glow);
  run.finished.then(done, done);
}

// a copy of the logo arcs on a critically damped spring into the target
export function flyLogo({ clone, box, to, onLand = null, doc = document }) {
  const root = enter(doc);
  clone.classList.add("fx-logo");
  Object.assign(clone.style, { width: `${box.width}px`, height: `${box.height}px` });
  root.append(clone);
  const target = to.getBoundingClientRect();
  const path = flightPath({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { x: target.left + target.width / 2, y: target.top + target.height / 2 });
  const end = clamp(Math.min(target.width, target.height) / Math.max(box.width, 1), 0.2, 1);
  const steps = 30;
  const along = flightTicks(LOGO_RESPONSE, steps);
  const duration = springSettle(LOGO_RESPONSE) * 1000;
  const landing = along.findIndex((progress) => progress >= 0.95);
  const frames = along.map((progress, index) => ({ offset: index / steps, transform: place(pointAt(path, progress), ` scale(${1 + (end - 1) * progress})`), opacity: progress > 0.9 ? Math.max(0, (1 - progress) / 0.1) : 1 }));
  const run = clone.animate(frames, { duration, easing: "linear", fill: "forwards" });
  if (onLand) setTimeout(onLand, ((landing < 0 ? steps : landing) / steps) * duration);
  const done = () => leave(clone);
  run.finished.then(done, done);
}

// the badge rings as something lands; reduced motion gets a tint instead
export function tick(node, { doc = document } = {}) {
  if (!node) return;
  if (reduced(doc)) { tint(node); return; }
  const scales = tickScales();
  node.animate(scales.map((value, index) => ({ offset: index / (scales.length - 1), scale: `${value}` })), { duration: 720, easing: "linear" });
}

// color only, so it still plays when motion is reduced
export function tint(node, { doc = document } = {}) {
  if (!node) return;
  const accent = getComputedStyle(doc.documentElement).getPropertyValue("--accent-solid").trim() || "currentColor";
  const wash = (amount) => `inset 0 0 0 100vmax color-mix(in srgb, ${accent} ${amount}%, transparent)`;
  node.animate([{ boxShadow: wash(0) }, { boxShadow: wash(24), offset: 0.3 }, { boxShadow: wash(0) }], { duration: 600, easing: "ease-out" });
}
