"use strict";

// read before first paint, so nothing flashes
const root = document.documentElement;
root.dataset.accent = localStorage.getItem("jobseer-accent") || "clay";
const savedTheme = localStorage.getItem("jobseer-theme");
if (savedTheme === "light" || savedTheme === "dark") root.dataset.theme = savedTheme;
const savedDensity = localStorage.getItem("jobseer-density");
if (savedDensity === "roomy" || savedDensity === "compact") root.dataset.density = savedDensity;
// mid-size windows start on the rail, phones keep their tab labels
const sidebarRail = matchMedia("(min-width: 600px) and (max-width: 999px)").matches;
const sidebarPhone = matchMedia("(max-width: 599px)").matches;
if (!sidebarPhone && (sidebarRail || localStorage.getItem("jobseer-sidebar") === "collapsed")) root.dataset.sidebar = "collapsed";

function motionMode(reduce) {
  return reduce ? "reduce" : "full";
}

// no motion flash on load
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
root.dataset.motion = motionMode(motionQuery.matches);
motionQuery.addEventListener("change", (event) => { root.dataset.motion = motionMode(event.matches); });
