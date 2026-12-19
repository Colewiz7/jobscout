"use strict";

import { bindObjectMenus, toggleMenu } from "./action-menu.js";
import { inboxCopyText } from "./copy-text.js";
import { countLabel } from "./counts.js";
import { dayCount, dayCountMarkup, daysLeft, daysLeftMarkup, deadlineDate } from "./day-count.js";
import { LANE_LABELS, LANES, ageStep, agendaDays, dayLabel, daysBetween, hourRange, laneOf, lanesFor, layoutDay, readDisplay, snoozeTimes, stackByCompany, weekDays, weekGroups, weekStart } from "./tracker-board.js";
import { initialsTone } from "./initials-tone.js";
import { dominantTint, fanMarkup, fanTier, scoreLedger, signedPoints, TIER_LABELS } from "./job-marks.js";
import { agoShort, buildNotifications } from "./notifications.js";
import { findPostingHighlights, HIGHLIGHT_LABELS } from "./highlight-terms.js";
import { ariaKeyshortcuts, formatShortcut, isTextEntry, matchShortcut } from "./shortcuts.js";
import { Countdown, EditSessions, UndoStack, closedUndoIds, exitDelay, mergeSnackbar, snackbarDuration, textChange, withdrawSnackbar } from "./undo-stack.js";
import { menuCommands, rankCommands } from "./command-palette.js";
import { createSearchTimer, highlightRanges, isEmptyQuery, parseQuery, scoreRow } from "./search.js";
import { createScanController, focusTarget, scanMarkup } from "./scan-run.js";
import { recordedAs, restoreUnsaved, routeIndex, saveStep, sessionFromServer, sessionLists, sessionPatch, staleRead, stepAfter, stepUndo, undoStep, undoUnsaved, withRecord } from "./apply-session.js";
import { bindDrag, flip, flipKeyed, placeNodes } from "./drag.js";
import { boardUndoOrders, cancelAnnouncement, columnKeys, createLoadGate, createOrderSaver, liftAnnouncement, moveAnnouncement, moveKey, placeKey, positionedKeys, restoreOrder, sortedInsertIndex, trackerCompare } from "./drag-logic.js";
import { adoptIds, applyOp, eligibilityWarning, fieldKey, itemId, limitReason, mergeDocuments, newId, opKeys, PROFILE_KINDS, referenceWarning, renameOverrides, restoredMessage, withOrder } from "./profile-edit.js";
import { conflictMessage, createSaveQueue } from "./save-queue.js";
import { changedFields, fromLocalInput, pickFields, toLocalInput } from "./record-edit.js";
import { COMPANY_FILTERS, COMPANY_SORTS, applicationsOf, companyFilter, companySort, companyTimeline, filterCompanies, isApplication, linkHref, linkLabel, mainLocation, mergeCopy, mergeTargets, placeLabel, openRoles, pastRoles, sortCompanies, standingJob } from "./company-edit.js";
import { cleanTag, hasTag, moveId, nextStepPayload, paneJob, removableTags, ruleValueHelp, tagOptions, withManualTag } from "./inbox-edit.js";
import { ACCENTS, ALERT_KINDS, START_ROUTES, THEMES, documentDetail, filterAlerts, identity, rankPoints, rankRules, readAccent, readAlerts, readStart, readTheme, rowOrder, ruleSentence, storyWords, wordCount, youFields } from "./settings.js";
import { burstFan, centerOf, flyLogo, flyPlane, glowAt, pressPoint, springCurve, tick, tint, trackPresses } from "./celebrate.js";
import { companyDismissTargets, companyLabel, eligibilityVerdict, fitActions, loadLatest, moveGroup, pruneKeys, rangeSelection, restoreSlots, selectAllVisible, splitEligible, stepKey, toggleKey, visibleSelection } from "./selection.js";

const routeView = document.querySelector("#route-view");
const commandDialog = document.querySelector("#command-dialog");
const commandInput = document.querySelector("#command-input");
const commandResults = document.querySelector("#command-results");
const filterDialog = document.querySelector("#filter-dialog");
const filterForm = document.querySelector("#filter-form");
const sourceOptions = document.querySelector("#source-options");
const remoteFilter = document.querySelector("#remote-filter");
const tagGroup = document.querySelector("#tag-filter-group");
const tagOptionsList = document.querySelector("#tag-options");
const savedViewName = document.querySelector("#saved-view-name");
const snackbarRegion = document.querySelector("#snackbar-region");
const assertiveRegion = document.querySelector("#assertive-region");
const reorderRegion = document.querySelector("#reorder-region");
const quickFillTrigger = document.querySelector("#quick-fill-trigger");
const searchField = document.querySelector(".search-field");
const searchTrigger = document.querySelector(".search-trigger");
const quickFillSheet = document.querySelector("#quick-fill-sheet");
const captureDialog = document.querySelector("#capture-dialog");
const confirmDialog = document.querySelector("#confirm-dialog");
const editDialog = document.querySelector("#edit-dialog");
const editForm = document.querySelector("#edit-form");
const captureForm = document.querySelector("#capture-form");
const captureError = document.querySelector("#capture-error");
const offlineState = document.querySelector("#offline-state");
const notificationsPanel = document.querySelector("#notifications");
const bellTrigger = document.querySelector("#bell-trigger");

const ROW_HEIGHT = 76;
const DIVIDER_HEIGHT = 32;
const LAST_VISIT_KEY = "jobseer.inboxLastVisit";
const ALERTS_KEY = "jobseer.alerts";
const START_KEY = "jobseer.start";
const AI_SUMMARIES_KEY = "jobseer.aiSummaries";
const CELEBRATE_KEY = "jobseer.celebrate";
const allowedStatuses = new Set(["all", "new", "saved", "queued", "applying", "applied", "interviewing", "offer", "rejected", "archived"]);
const allowedSorts = new Set(["score", "newest", "company"]);
const boardStatuses = ["applying", "applied", "interviewing", "offer", "rejected"];
const blankQuickFillFields = [
  ["name", "Identity", "Full name", true],
  ["email", "Contact", "Email", true],
  ["phone", "Contact", "Phone"],
  ["location", "Contact", "Location"],
  ["linkedin", "Links", "LinkedIn"],
  ["github", "Links", "GitHub"],
  ["portfolio", "Links", "Portfolio"],
  ["school", "Education", "School"],
  ["degree", "Education", "Degree"],
  ["graduation", "Education", "Graduation date"],
  ["gpa", "Education", "GPA"],
  ["work_authorization", "Work authorization", "Work authorization"],
  ["availability", "Availability", "Availability"],
].map(([key, group, label, pinned], index) => ({ key, group, label, value: "", pinned: Boolean(pinned), sort_order: (index + 1) * 10 }));

// lucide icons, isc license
const icons = {
  inbox: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11"/></svg>',
  queue: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/></svg>',
  tracker: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/></svg>',
  companies: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 12h4"/><path d="M10 8h4"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/></svg>',
  profile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg>',
  filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/></svg>',
  sort: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
  hourglass: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>',
  go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/></svg>',
  archive: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h.01"/><path d="M3 12h.01"/><path d="M3 19h.01"/><path d="M8 5h13"/><path d="M8 12h13"/><path d="M8 19h13"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  users: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/></svg>',
  banknote: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>',
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
  graduationCap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>',
  briefcase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01"/><path d="M12 13h.01"/><path d="M16 13h.01"/><path d="M8 17h.01"/><path d="M12 17h.01"/><path d="M16 17h.01"/></svg>',
  tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  toTop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14"/><path d="m18 13-6-6-6 6"/><path d="M12 7v14"/></svg>',
  toBottom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/></svg>',
  mapPin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>',
  grip: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>',
  circleCheck: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
  history: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  chevronRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  fileText: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  alarm: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M6.38 18.7 4 21"/><path d="M17.64 18.67 20 21"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></svg>',
  mailX: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h9"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><path d="m17 17 4 4"/><path d="m21 17-4 4"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>',
  shieldCheck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  listChecks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/></svg>',
  arrowUpRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>',
  timer: '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
  upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>',
  radar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/></svg>',
  userPlus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/></svg>',
};

const pages = {
  queue: ["Queue", "Apply with a clear desk.", "Queued roles will be ordered for focused, one-at-a-time application sessions.", "Find roles", "/inbox"],
  tracker: ["Tracker", "Keep the next step visible.", "Applications, interviews, and outcomes will stay together here.", "Open inbox", "/inbox"],
  companies: ["Companies", "Remember every conversation.", "Company pages will collect roles, applications, contacts, notes, and account details.", "Open inbox", "/inbox"],
  profile: ["Profile", "Write it once. Use it calmly.", "Your fields, documents, answer templates, rules, and notification settings will live here.", "Open inbox", "/inbox"],
};

const commands = [
  { id: "inbox", label: "Go to Inbox", detail: "Triage new roles", route: "/inbox", shortcut: "G I" },
  { id: "queue", label: "Go to Queue", detail: "Apply one job at a time", route: "/queue", shortcut: "G Q" },
  { id: "tracker", label: "Go to Tracker", detail: "Track and learn", route: "/tracker", shortcut: "G T" },
  { id: "companies", label: "Go to Companies", detail: "Open company history", route: "/companies", shortcut: "G C" },
  { id: "profile", label: "Go to Profile", detail: "Manage reusable application data", route: "/profile", shortcut: "G P" },
  { id: "archived", label: "Go to Archived", detail: "Restore dismissed jobs", route: "/inbox?status=archived", icon: "inbox" },
  { id: "saved-later", label: "Go to Later", detail: "Jobs set aside from the queue", route: "/queue?show=saved", icon: "queue" },
  { id: "add-job", label: "Add job", detail: "Add a posting by its link", action: "capture", icon: "inbox" },
  { id: "new-view", label: "New saved view", detail: "Save the current Inbox filters", action: "new-view", icon: "filter" },
];

const state = {
  jobs: [], loaded: false, loading: false, error: "", csrf: "", refreshedAt: null,
  query: "", status: "new", sort: "score", source: "", remote: false, tag: "", focus: false,
  selectedKey: "", selectedKeys: new Set(), rangeAnchor: "", rangeBase: new Set(), copySelectionMode: false,
  rowSelection: { queue: { keys: new Set(), anchor: "", base: new Set(), focus: "" }, tracker: { keys: new Set(), anchor: "", base: new Set(), focus: "" } }, scrollTop: 0,
  entries: [], totalHeight: 0, lastVisit: readStoredDate(LAST_VISIT_KEY), savedViews: [], savedViewsOrderRevision: 0,
  pending: new Set(), notesTimer: null, notesDraft: null, skeletonAt: 0, descriptions: new Map(),
  manualDescriptionDrafts: new Map(), manualDescriptionSaving: new Set(),
  aiOverviewEnabled: false, overviews: new Map(), overviewCacheAttempted: new Set(), overviewPollTimers: new Map(),
  eligibility: new Map(),
  quickFillEnabled: false, quickFillOpen: false, quickFillProfile: null,
  quickFillError: "", quickFillQuery: "", quickFillSearch: false, quickFillItems: [], atsOrdering: {},
  copiedByJob: new Map(), copiedKey: "", quickFillPopout: null,
  quickFillEdit: false, quickFillSaveState: "", quickFillSaveTimer: null,
  quickFillSetupSaving: false,
  quickFillSaveVersion: 0, quickFillImportVersion: -1, quickFillSavedProfile: null,
  quickFillAliases: {}, quickFillProfileError: null,
  quickFillContextKey: "", quickFillContextPendingKey: "", quickFillContextLoadVersion: 0,
  quickFillSavedContext: null,
  sessionStarting: false, statusSaving: new Set(),
  applySession: null, sessionLoad: "",
  trackerData: null, trackerLoading: false, trackerError: "", trackerShowLoader: false,
  trackerView: "list", trackerStatus: "all", trackerSort: "last_activity",
  trackerQuery: "", trackerSearchOpen: false, trackerDisplay: null, trackerWeeks: new Map(), trackerStacks: new Set(),
  trackerWeek: null, calendarHidden: new Set(), calendarAllDayOpen: false, calendarDay: null,
  companiesData: null, companyLoadedName: null, companiesLoading: false,
  companiesError: "", companiesShowLoader: false, companyNoteTimer: null, companyNoteDraft: null, companyNoteLocal: null, companyNoteShown: null,
  companiesReload: false, companiesFocusPending: false, companyQuery: "", companyShow: "all",
  companySort: "standing", companySearchOpen: false, companyTimelineAll: false, companyFolds: new Set(["past"]),
  rules: null, rulesLoading: false, rulesError: "", rulesOrderRevision: 0,
  companyLogos: {}, companyIconKeys: new Set(),
  people: new Map(), peopleEpoch: 0, scanEnabled: false,
  profileEdit: false, profileHashPending: "", aiOverviewFeature: false,
};

let commandSelection = 0;
let paletteEntries = [];
let commandMatches = commands;
let dialogTrigger = null;
let editor = null;
let goChordUntil = 0;
let loadingTimer = null;
let snackbarCurrent = null;
const snackbarQueue = [];
const undoStack = new UndoStack(20);
const textSessions = new EditSessions();
// hide tokens expire with the bar
const closingUndos = new Set();
let jobViewTransition = null;
let sessionCheckedAt = 0;
let sessionCheckPromise = null;
let inboxRetryTimer = null;
let sessionRetryTimer = null;
let lastNetworkNoticeAt = 0;
let inboxLoadedAt = 0;
let queuePayObserver = null;

function authRecovery() {
  if (!navigator.onLine) return;
  // A full navigation lets the Authentik proxy renew its browser session.
  // Throttle it so a misconfigured proxy cannot trap the user in a reload loop.
  const key = "jobseer.lastAuthRecovery";
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 30000) return;
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
}

async function refreshSession({ force = false } = {}) {
  if (!navigator.onLine) return null;
  if (!force && Date.now() - sessionCheckedAt < 60000) return null;
  if (sessionCheckPromise) return sessionCheckPromise;
  sessionCheckPromise = (async () => {
    let response;
    try {
      response = await fetch("/api/v1/session", {
        credentials: "same-origin", cache: "no-store", redirect: "manual",
        headers: { Accept: "application/json" },
      });
    } catch {
      throw new Error("Connection interrupted. Retrying shortly…");
    }
    if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403
        || !response.headers.get("Content-Type")?.includes("application/json")) {
      authRecovery();
      throw new Error("Session expired. Reconnecting through Authentik…");
    }
    if (!response.ok) throw new Error("The server is temporarily unavailable. Retrying…");
    const session = await response.json();
    state.csrf = session.csrf_token || "";
    sessionCheckedAt = Date.now();
    return session;
  })().finally(() => { sessionCheckPromise = null; });
  return sessionCheckPromise;
}

async function secureWrite(url, init) {
  await refreshSession();
  const send = () => fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { ...init.headers, "X-CSRF-Token": state.csrf },
  });
  let response = await send();
  if (response.status === 403) {
    const error = (await response.clone().json().catch(() => ({}))).error || "";
    if (/security token|expired/i.test(error)) {
      await refreshSession({ force: true });
      response = await send();
    }
  }
  if (response.redirected || response.type === "opaqueredirect") authRecovery();
  noticeHidden(response);
  return response;
}

// another tab hid this job
function noticeHidden(response) {
  if (response.status !== 410) return;
  reloadJobs();
  if (state.trackerData) loadTrackerData({ background: true });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[character]);
}

function readStoredDate(key) {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? new Date(raw) : null;
    return value && !Number.isNaN(value.valueOf()) ? value : null;
  } catch { return null; }
}

function routeRoot(pathname = window.location.pathname) {
  return pathname.split("/").filter(Boolean)[0] || "inbox";
}

function selectedKeyFromPath() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  if (parts[0] !== "inbox" || parts.length < 2) return "";
  try { return decodeURIComponent(parts.slice(1).join("/")); } catch { return ""; }
}

function parseInboxUrl() {
  const params = new URLSearchParams(window.location.search);
  state.query = params.get("q") || "";
  state.status = allowedStatuses.has(params.get("status")) ? params.get("status") : "new";
  state.sort = allowedSorts.has(params.get("sort")) ? params.get("sort") : "score";
  state.source = params.get("source") || "";
  state.remote = params.get("remote") === "1";
  state.tag = params.get("tag") || "";
  state.focus = params.get("focus") === "1";
  state.selectedKey = selectedKeyFromPath();
}

function inboxUrl(selectedKey = state.selectedKey) {
  const path = selectedKey ? `/inbox/${encodeURIComponent(selectedKey)}` : "/inbox";
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.status !== "new") params.set("status", state.status);
  if (state.sort !== "score") params.set("sort", state.sort);
  if (state.source) params.set("source", state.source);
  if (state.remote) params.set("remote", "1");
  if (state.tag) params.set("tag", state.tag);
  if (state.focus) params.set("focus", "1");
  return `${path}${params.size ? `?${params}` : ""}`;
}

function syncInboxUrl({ replace = false } = {}) {
  history.replaceState({ ...(history.state || {}), inboxScroll: state.scrollTop }, "", window.location.href);
  history[replace ? "replaceState" : "pushState"]({ inboxScroll: state.scrollTop }, "", inboxUrl());
}

function navigate(url, { replace = false } = {}) {
  const destination = new URL(url, window.location.origin);
  if (destination.origin !== window.location.origin) return;
  if (routeRoot() === "inbox") history.replaceState({ ...(history.state || {}), inboxScroll: state.scrollTop }, "", window.location.href);
  history[replace ? "replaceState" : "pushState"]({}, "", `${destination.pathname}${destination.search}${destination.hash}`);
  renderRoute({ focus: true });
  if (routeRoot() !== "inbox") routeView.scrollTop = 0;
}

// the inbox tab that holds it
function jobHref(key) {
  const status = state.jobs.find((job) => job.dedupe_key === key)?.status || "all";
  return `/inbox/${encodeURIComponent(key)}${status === "new" ? "" : `?status=${status}`}`;
}

function roleLinkMarkup(key, title) {
  return `<a class="role-link" href="${escapeHtml(jobHref(key))}" data-route>${escapeHtml(title)}</a>`;
}

function statusLabel(status) {
  return `${status.slice(0, 1).toUpperCase()}${status.slice(1)}`;
}

function sourceList(job) {
  return String(job.sources || "").split(",").map((item) => item.trim()).filter(Boolean);
}

const SOURCE_NAMES = {
  greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workday: "Workday", icims: "iCIMS", phenom: "Phenom",
  amazon: "Amazon Jobs", careerconnect: "CareerConnect", manual: "Added by you", "simplify-s27": "Simplify", "simplify-off": "Simplify",
};
const sourceName = (source) => SOURCE_NAMES[source] || source;

function applicationUrl(job) {
  return job.public_apply_url || (job.nonpublic_site ? "" : job.url || "");
}

function isRemote(job) { return /\bremote\b/i.test(job.location || ""); }

function isNewSinceVisit(job) {
  if (!state.lastVisit || !job.first_seen) return false;
  const firstSeen = new Date(job.first_seen);
  return !Number.isNaN(firstSeen.valueOf()) && firstSeen > state.lastVisit;
}

function formatDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.valueOf())) return "";
  const now = new Date();
  const days = Math.floor((now - date) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${new Intl.NumberFormat().format(days)}d ago`;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) }).format(date);
}

function formatAbsolute(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.valueOf())) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusCounts() {
  const counts = { all: state.jobs.length };
  for (const job of state.jobs) counts[job.status] = (counts[job.status] || 0) + 1;
  return counts;
}

let parsedCache = { text: null, parsed: null };

const searchTimer = createSearchTimer({ run: () => refreshInboxResults(), canRun: () => routeRoot() === "inbox" });

function parsedQuery() {
  if (parsedCache.text !== state.query) parsedCache = { text: state.query, parsed: parseQuery(state.query) };
  return parsedCache.parsed;
}

function isSearching() {
  return !isEmptyQuery(parsedQuery());
}

function passesFilters(job) {
  return (state.status === "all" || job.status === state.status)
    && (!state.source || sourceList(job).includes(state.source))
    && (!state.remote || isRemote(job))
    && (!state.tag || hasTag(job, state.tag));
}

function filteredJobs() {
  const parsed = parsedQuery();
  const searching = !isEmptyQuery(parsed);
  const matches = [];
  for (const job of state.jobs) {
    const rank = searching ? scoreRow(parsed, job) : 0;
    if (rank !== null && passesFilters(job)) matches.push({ job, rank });
  }
  matches.sort((left, right) => {
    if (searching && right.rank !== left.rank) return right.rank - left.rank;
    if (state.sort === "company") return `${left.job.company} ${left.job.title}`.localeCompare(`${right.job.company} ${right.job.title}`);
    if (state.sort === "newest") return new Date(right.job.first_seen || 0) - new Date(left.job.first_seen || 0);
    return rankingScore(right.job) - rankingScore(left.job)
      || (Number(left.job.age_days) || 0) - (Number(right.job.age_days) || 0);
  });
  const jobs = matches.map(({ job }) => job);
  if (searching) return jobs; // new rows must not outrank matches
  const fresh = jobs.filter(isNewSinceVisit);
  return fresh.length ? [...fresh, ...jobs.filter((job) => !isNewSinceVisit(job))] : jobs;
}

function searchMatchCount() {
  const parsed = parsedQuery();
  return state.jobs.filter((job) => scoreRow(parsed, job) !== null).length;
}

function rankingScore(job) {
  return (Number(job?.score) || 0) + (Number(job?.rule_boost) || 0);
}

function buildEntries(jobs) {
  const entries = [];
  let offset = 0;
  const freshCount = isSearching() ? 0 : jobs.filter(isNewSinceVisit).length;
  if (freshCount) {
    entries.push({ type: "divider", offset, height: DIVIDER_HEIGHT, count: freshCount });
    offset += DIVIDER_HEIGHT;
  }
  jobs.forEach((job, index) => {
    if (freshCount && index === freshCount) {
      entries.push({ type: "seen-divider", offset, height: DIVIDER_HEIGHT });
      offset += DIVIDER_HEIGHT;
    }
    entries.push({ type: "job", job, jobIndex: index, offset, height: ROW_HEIGHT });
    offset += ROW_HEIGHT;
  });
  state.entries = entries;
  state.totalHeight = offset;
}

const STATUS_TABS = [["new", "New", "inbox"], ["saved", "Saved", "bookmark"], ["queued", "Queued", "queue"], ["archived", "Archived", "archive"], ["all", "All", "list"]];

function visibleStatusTabs() {
  const counts = statusCounts();
  return STATUS_TABS.filter(([value]) => value !== "queued" || state.status === "queued").map(([value, label, icon]) => {
    const current = state.status === value;
    const count = value === "all" ? "" : `<span class="count" data-count-for="${value}">${new Intl.NumberFormat().format(counts[value] || 0)}</span>`;
    return `<button class="status-tab interactive" type="button" role="tab" data-status-tab="${value}" aria-selected="${current}" tabindex="${current ? "0" : "-1"}" title="${label}">${icons[icon]}<span class="visually-hidden">${label}</span>${count}</button>`;
  }).join("");
}

function activeFilterChips() {
  const chips = [];
  if (state.query) chips.push(["query", `Search: ${state.query}`]);
  if (state.source) chips.push(["source", state.source]);
  if (state.remote) chips.push(["remote", "Remote"]);
  if (state.tag) chips.push(["tag", `Tag: ${state.tag}`]);
  return chips.map(([key, label]) => `<button class="filter-chip interactive" type="button" data-clear-filter="${key}" aria-label="Remove ${escapeHtml(label)} filter"><span>${escapeHtml(label)}</span>${icons.close}</button>`).join("");
}

function savedViewsMarkup() {
  if (!state.savedViews.length) return "";
  const chip = (view, index) => `<li class="saved-view-wrap" data-saved-view-id="${view.id}"><button class="saved-view-handle drag-handle interactive" type="button" data-drag-handle aria-label="Reorder ${escapeHtml(view.name)}" title="Reorder ${escapeHtml(view.name)}">${icons.grip}</button><button class="saved-view interactive" type="button" data-saved-view="${index}">${escapeHtml(view.name)}</button>${moreButtonMarkup(`${view.name} view`)}</li>`;
  return `<div class="saved-views"><span id="saved-views-label">Views</span><ul class="saved-view-list" aria-labelledby="saved-views-label">${state.savedViews.map(chip).join("")}</ul></div>`;
}

function initials(company) {
  return String(company || "Job").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

const lightLogoTiles = new Set([
  "amd", "cesiumastro", "costar group", "dv trading", "ge aerospace",
  "micron", "rtx", "the aerospace corporation", "vertiv",
]);

const LOGO_TINTS_KEY = "jobseer.logoTints";
const logoTints = (() => {
  try {
    const saved = Object.entries(JSON.parse(localStorage.getItem(LOGO_TINTS_KEY) || "{}"));
    return new Map(saved.filter(([, tint]) => tint === "" || /^#[0-9a-f]{6}$/i.test(tint)));
  } catch { return new Map(); }
})();

function tintAttributes(company) {
  const key = normalizeCompany(company);
  return ` data-tint-key="${escapeHtml(key)}"`;
}

function paintTint(node) {
  const tint = logoTints.get(node.dataset.tintKey);
  if (!tint) return;
  node.style.setProperty("--logo", tint);
  node.dataset.tinted = "";
}

// csp drops style attributes, so cached tints and fan timing go on through cssom as nodes land
new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.dataset?.tintKey !== undefined) paintTint(node);
      for (const child of node.querySelectorAll("[data-tint-key]")) paintTint(child);
      for (const fan of node.matches(".fan-mark.is-opening") ? [node] : node.querySelectorAll(".fan-mark.is-opening")) resumeFan(fan);
    }
  }
}).observe(document.body, { childList: true, subtree: true });

function sampleLogoTint(img, key = img.parentElement?.dataset.logoKey) {
  if (!key || logoTints.has(key)) return;
  let tint = "";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(img, 0, 0, 24, 24);
    tint = dominantTint(context.getImageData(0, 0, 24, 24).data);
  } catch { return; } // tainted canvas, try again next load
  logoTints.set(key, tint);
  try { localStorage.setItem(LOGO_TINTS_KEY, JSON.stringify(Object.fromEntries(logoTints))); } catch { /* storage is optional */ }
  if (!tint) return;
  for (const node of document.querySelectorAll(`[data-tint-key="${CSS.escape(key)}"]`)) paintTint(node);
}

function logoSource(company) {
  const key = normalizeCompany(company);
  const filename = state.companyLogos[key];
  return filename ? `/static/company-logos/${encodeURIComponent(filename)}`
    : state.companyIconKeys.has(key) ? `/api/v1/company-icons/${encodeURIComponent(company)}` : "";
}

// the calendar shows no logos, so fetch their colours quietly
function warmTints(companies) {
  for (const company of new Set(companies)) {
    const key = normalizeCompany(company);
    const source = logoSource(company);
    if (logoTints.has(key) || !source) continue;
    const img = new Image();
    img.decoding = "async";
    img.addEventListener("load", () => { if (img.naturalWidth) sampleLogoTint(img, key); }, { once: true });
    img.src = source;
  }
}

// logos that already loaded once, so a repaint doesn't flash their initials
const shownLogos = new Set();

function companyLogoMarkup(company, className = "job-logo") {
  const key = normalizeCompany(company);
  const source = logoSource(company);
  const tile = lightLogoTiles.has(key) ? " data-logo-light" : "";
  const loading = className === "company-monogram" ? "lazy" : "eager";
  const seen = Boolean(source) && shownLogos.has(source);
  const shown = seen ? ` has-logo${tile ? " logo-needs-light" : ""}` : "";
  return `<span class="${className}${shown}"${source ? tile : ""} data-tone="${initialsTone(key)}" data-logo-key="${escapeHtml(key)}" aria-hidden="true"><span class="logo-initials">${escapeHtml(initials(company))}</span>${source ? `<img src="${source}" width="64" height="64" loading="${loading}" decoding="${seen ? "sync" : "async"}" alt="">` : ""}</span>`;
}

function highlightMarkup(text, field) {
  const value = String(text ?? "");
  const ranges = isSearching() ? highlightRanges(parsedQuery(), value, field) : [];
  let html = "";
  let at = 0;
  for (const [start, end] of ranges) {
    html += `${escapeHtml(value.slice(at, start))}<mark>${escapeHtml(value.slice(start, end))}</mark>`;
    at = end;
  }
  return html + escapeHtml(value.slice(at));
}

// soon reads as a weekday, later as a date
function deadlineSignal(job) {
  const days = daysLeft(job.deadline);
  if (days === null || days < 0) return "";
  const shown = days === 0 ? "Today" : days < 7 ? deadlineDate(job.deadline, { weekday: "short" }) : deadlineDate(job.deadline);
  const spoken = days === 0 ? "Closes today" : `Closes ${deadlineDate(job.deadline, { weekday: "long", month: "long", day: "numeric" })}`;
  return `<span class="row-signal${days < 7 ? " is-soon" : ""}" title="${escapeHtml(spoken)}">${icons.clock}<span aria-hidden="true">${escapeHtml(shown)}</span><span class="visually-hidden">${escapeHtml(spoken)}</span></span>`;
}

function jobRowMarkup(entry) {
  const job = entry.job;
  const selected = job.dedupe_key === state.selectedKey;
  const bulkSelected = state.selectedKeys.has(job.dedupe_key);
  const tier = fanTier(rankingScore(job));
  const people = job.connections_count ? countLabel(job.connections_count, "connection") : "";
  const location = job.location ? `<span class="row-dot" aria-hidden="true">·</span><span class="row-location">${escapeHtml(placeLabel(job.location))}</span>` : "";
  const site = job.nonpublic_site ? `<span class="row-signal is-soon" title="Check the apply site">${icons.alert}<span class="visually-hidden">Check the apply site</span></span>` : "";
  const contacts = people ? `<span class="row-signal" title="${escapeHtml(people)}">${icons.users}<span aria-hidden="true">${new Intl.NumberFormat().format(job.connections_count)}</span><span class="visually-hidden">${escapeHtml(people)}</span></span>` : "";
  const seen = Date.parse(job.first_seen || "");
  const age = Number.isFinite(seen) ? `<time class="row-age" datetime="${escapeHtml(job.first_seen)}" title="${escapeHtml(formatAbsolute(job.first_seen))}">${escapeHtml(agoShort(seen))}</time>` : "";
  const ghost = job.ghost_job ? `<span class="row-warning" title="Repeated posting pattern">${icons.alert}<span class="visually-hidden">Repeated posting pattern</span></span>` : "";
  return `<button class="job-row interactive" type="button" role="option" data-offset="${entry.offset}" data-job-key="${escapeHtml(job.dedupe_key)}" data-job-index="${entry.jobIndex}" aria-selected="${bulkSelected}"${selected ? ' aria-current="true"' : ""} tabindex="${selected ? "0" : "-1"}">
    ${companyLogoMarkup(job.company)}
    ${isNewSinceVisit(job) ? '<span class="unread-dot"><span class="visually-hidden">Unread</span></span>' : ""}
    <span class="job-row-copy"><span class="job-row-title" title="${escapeHtml(job.title)}">${ghost}${highlightMarkup(job.title, "title")}</span><span class="job-row-meta"><span class="company-name"${tintAttributes(job.company)}>${highlightMarkup(job.company, "company")}</span>${location}</span></span>
    <span class="job-row-end">${fanMarkup(tier)}<span class="visually-hidden">${TIER_LABELS[tier]}</span><span class="row-trail">${site}${deadlineSignal(job)}${contacts}${age}</span></span>
    <span class="row-more" data-menu-trigger aria-hidden="true">${icons.more}</span>
    ${bulkSelected ? `<span class="selection-check" aria-hidden="true">${icons.check}</span>` : ""}
  </button>`;
}

function renderVirtualRows() {
  const viewport = document.querySelector("#job-viewport");
  const layer = document.querySelector("#job-list-layer");
  if (!viewport || !layer) return;
  const top = viewport.scrollTop;
  const bottom = top + viewport.clientHeight;
  const visible = state.entries.filter((entry) => entry.offset + entry.height >= top - ROW_HEIGHT * 4 && entry.offset <= bottom + ROW_HEIGHT * 4);
  layer.style.height = `${state.totalHeight}px`;
  const offsets = new Set(visible.map((entry) => String(entry.offset)));
  for (const item of [...layer.children]) {
    if (!offsets.has(item.dataset.offset)) item.remove();
  }
  const mounted = new Map([...layer.children].map((item) => [item.dataset.offset, item]));
  let next = layer.firstElementChild;
  for (const entry of visible) {
    let item = mounted.get(String(entry.offset));
    if (!item) {
      const template = document.createElement("template");
      template.innerHTML = entry.type === "divider"
        ? `<div class="new-divider" data-offset="${entry.offset}"><span>New since last visit</span><span>${entry.count}</span></div>`
        : entry.type === "seen-divider"
          ? `<div class="new-divider seen" data-offset="${entry.offset}"><span>Seen earlier</span></div>`
          : jobRowMarkup(entry);
      item = template.content.firstElementChild;
      item.style.transform = `translateY(${entry.offset}px)`;
    }
    if (item !== next) layer.insertBefore(item, next);
    next = item.nextElementSibling;
  }
  placeRowSlab();
}

// scroll timelines keep the slab glued to the rows off the main thread
const slabTimeline = typeof ScrollTimeline === "function";
let slabKey = "";
let slabOffset = 0;
let slabStyle = "";
let slabGlide = null;
let slabTrack = null;
let slabTrackKey = "";

// the current row's fill, melded into the reading card
function placeRowSlab() {
  const page = document.querySelector(".inbox-page");
  const slab = page?.querySelector(".row-slab");
  if (!slab) return;
  const viewport = page.querySelector("#job-viewport");
  const pane = page.querySelector("#inbox-reading-pane")?.getBoundingClientRect();
  const list = viewport?.getBoundingClientRect();
  const entry = state.entries.find((item) => item.type === "job" && item.job.dedupe_key === state.selectedKey);
  if (!entry || !list?.height || !pane?.width || pane.left < list.right) {
    slab.dataset.meld = "false";
    slabKey = "";
    return;
  }
  const bar = slab.firstElementChild;
  if (slabKey && slabKey !== state.selectedKey && slab.dataset.meld === "true" && document.documentElement.dataset.motion !== "reduce") {
    const moving = slabGlide?.playState === "running" ? new DOMMatrixReadOnly(getComputedStyle(bar).transform).m42 : 0;
    slabGlide?.cancel();
    slabGlide = bar.animate([{ transform: `translateY(${slabOffset - entry.offset + moving}px)` }, { transform: "translateY(0)" }], { duration: 340, easing: "cubic-bezier(.23, 1, .32, 1)" });
  }
  const box = page.getBoundingClientRect();
  const style = `left: ${list.left - box.left}px; top: ${list.top - box.top}px; width: ${pane.left - list.left + 2}px; height: ${viewport.clientHeight}px`;
  if (style !== slabStyle || !slab.style.cssText) {
    slab.style.cssText = style;
    slabStyle = style;
  }
  const range = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  bar.style.translate = `0 ${entry.offset - (slabTimeline ? 0 : viewport.scrollTop)}px`;
  const track = `${entry.offset}:${range}`;
  if (slabTimeline && range && track !== slabTrackKey) {
    slabTrack?.cancel();
    slabTrack = bar.animate([{ translate: `0 ${entry.offset}px` }, { translate: `0 ${entry.offset - range}px` }], { timeline: new ScrollTimeline({ source: viewport, axis: "block" }), fill: "both" });
    slabTrackKey = track;
  } else if (!range && slabTrack) {
    slabTrack.cancel();
    slabTrack = null;
    slabTrackKey = "";
  }
  slab.dataset.meld = "true";
  slabKey = state.selectedKey;
  slabOffset = entry.offset;
}

const slabSizes = typeof ResizeObserver === "function" ? new ResizeObserver(() => placeRowSlab()) : null;

function otherFiltersActive() {
  return Boolean(state.source || state.remote || state.tag || state.status !== "all");
}

function searchStatusText(count) {
  const query = state.query.trim();
  if (!query || !isSearching()) return "";
  return count ? `${new Intl.NumberFormat().format(count)} ${count === 1 ? "role" : "roles"}` : `No roles match “${query}”`;
}

function emptyListMarkup() {
  const archive = state.status === "archived" && !state.query && !state.source && !state.remote && !state.tag;
  if (archive) return '<div class="list-empty"><h2>Nothing archived.</h2><p>Roles you dismiss wait here in case you change your mind.</p></div>';
  const filtered = Boolean(state.query || state.source || state.remote || state.tag || state.status !== "new");
  const query = state.query.trim();
  if (query && isSearching()) {
    const filters = otherFiltersActive();
    const hidden = filters ? searchMatchCount() : 0;
    const note = hidden ? `${new Intl.NumberFormat().format(hidden)} match without them.` : "Try fewer words, or part of a company name.";
    return `<div class="list-empty"><h2>No roles match “${escapeHtml(query)}”${filters ? " with these filters" : ""}.</h2><p>${note}</p><button class="tonal-button interactive" type="button" data-clear-all-filters>Clear filters</button></div>`;
  }
  return `<div class="list-empty"><h2>${filtered ? "No roles match this view." : "Your inbox is clear."}</h2><p>${filtered ? "Change or clear the active filters." : "New roles will appear here when the scout finds them."}</p>${filtered ? '<button class="tonal-button interactive" type="button" data-clear-all-filters>Clear filters</button>' : ""}</div>`;
}

async function copyInboxJobs(jobs, { finishSelection = false } = {}) {
  if (!jobs.length) return;
  const contents = inboxCopyText(jobs);
  try {
    await navigator.clipboard.writeText(contents);
    if (finishSelection) {
      state.copySelectionMode = false;
      state.selectedKeys.clear();
      renderInbox();
    }
    showSnackbar(`Copied ${new Intl.NumberFormat().format(jobs.length)} ${jobs.length === 1 ? "job" : "jobs"}.`);
  } catch {
    showSnackbar("Couldn't copy the list. Check clipboard permission and retry.");
  }
}

function copyInboxScope(scope) {
  const jobs = filteredJobs();
  if (scope === "multiple") {
    state.copySelectionMode = true;
    state.rangeAnchor = "";
    renderInbox();
    document.querySelector("#job-viewport")?.focus({ preventScroll: true });
    return;
  }
  const targets = scope === "new" ? jobs.filter((job) => job.status === "new")
    : scope === "single" ? jobs.filter((job) => job.dedupe_key === state.selectedKey)
      : jobs;
  copyInboxJobs(targets);
}

function factItem(label, value) {
  return value ? `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>` : "";
}

function queuePayValue(job) {
  if (job.pay) return job.pay;
  const detail = state.descriptions.get(job.dedupe_key);
  if (detail?.error || detail?.value?.description_error) return "Unavailable";
  if (job.pay_checked || detail?.value?.description_text) return "Not stated";
  return "Checking…";
}

// the amount when stated; once the posting is read, say when it isn't
function queuePayMarkup(job) {
  const value = queuePayValue(job);
  if (value === "Checking…") return "";
  const dot = '<span class="row-dot" aria-hidden="true">·</span>';
  if (job.pay) return `${dot}<span>${escapeHtml(job.pay)}</span>`;
  if (value === "Unavailable") return "";
  return `${dot}<span class="pay-unstated">Pay not stated</span>`;
}

function payFact(job) {
  const value = queuePayValue(job);
  if (value === "Checking…" || value === "Unavailable") return null;
  return ["banknote", "Pay", value];
}

function deadlineLabel(value) {
  if (!value) return "";
  const date = new Date(`${value}T23:59:59`);
  if (Number.isNaN(date.valueOf())) return "";
  const formatted = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
  const days = Math.ceil((date - new Date()) / 86400000);
  return days >= 0 && days < 7 ? `${formatted} (${days === 0 ? "today" : `${days}d left`})` : formatted;
}

function highlightPostingText(value, seen, used) {
  const text = String(value || "");
  let html = "";
  let previous = 0;
  for (const match of findPostingHighlights(text, { seen })) {
    used.add(match.category);
    html += escapeHtml(text.slice(previous, match.start));
    html += `<mark class="posting-highlight posting-highlight--${match.category}" aria-label="${escapeHtml(HIGHLIGHT_LABELS[match.category])}: ${escapeHtml(match.text)}">${escapeHtml(match.text)}</mark>`;
    previous = match.end;
  }
  return html + escapeHtml(text.slice(previous));
}

function descriptionMarkup(job, { compact = false, briefed = false, open = null } = {}) {
  const detail = state.descriptions.get(job.dedupe_key);
  if (!detail) return "";
  if (detail.loading && detail.showLoader) return '<section class="detail-section description-skeleton skeleton" aria-label="Loading posting description"></section>';
  if (detail.error) return `<section class="detail-section inline-error" role="alert"><div><h2>Description unavailable</h2><p>${escapeHtml(detail.error)}</p><details class="manual-description" ${state.manualDescriptionDrafts.has(job.dedupe_key) ? "open" : ""}><summary>Paste the description from the original posting</summary><label for="manual-description-text">Posting text</label><textarea id="manual-description-text" rows="8" placeholder="Paste the job description here">${escapeHtml(state.manualDescriptionDrafts.get(job.dedupe_key) || "")}</textarea><button class="tonal-button interactive" type="button" data-save-manual-description ${state.manualDescriptionSaving.has(job.dedupe_key) ? "disabled" : ""}>Save description</button></details></div><button class="text-button interactive" type="button" data-retry-description>Retry</button></section>`;
  const value = detail.value || {};
  const sections = Array.isArray(value.sections) ? value.sections.filter((section) => section?.text) : [];
  const labels = { about: "About the company", role: "The role", responsibilities: "What you'll do", requirements: "What you'll need", nice_to_have: "Nice to have", benefits: "Benefits", logistics: "Practical details" };
  const order = { role: 0, responsibilities: 1, requirements: 2, logistics: 3, nice_to_have: 4, benefits: 5, about: 6 };
  const sorted = [...sections].sort((left, right) => (order[left.key] ?? 7) - (order[right.key] ?? 7));
  const usedHighlights = new Set();
  const parsed = sorted.map((section) => {
    const seen = new Set();
    const lines = String(section.text).split(/\n+/).map((line) => line.trim()).filter(Boolean);
    const content = lines.map((line) => `<p${line.includes(":") ? ' class="posting-colon-line"' : ""}>${highlightPostingText(line.replace(/^[-*•]\s*/, ""), seen, usedHighlights)}</p>`).join("");
    const title = section.title && section.title !== "Overview" ? section.title : labels[section.key] || "Details";
    return `<details class="parsed-section" data-section-key="${escapeHtml(section.key)}" ${(open || (!compact && !briefed ? ["role", "responsibilities", "requirements"] : [])).includes(section.key) ? "open" : ""}><summary>${escapeHtml(title)}</summary><div>${content}</div></details>`;
  }).join("");
  const legend = [...usedHighlights].map((kind) => `<span class="highlight-key-item highlight-key-item--${kind}">${escapeHtml(HIGHLIGHT_LABELS[kind])}</span>`).join("");
  const original = value.description_text ? `<details class="parsed-section original-posting"><summary>Original posting</summary><div class="original-text">${escapeHtml(value.description_text)}</div></details>` : "";
  const correct = compact ? "" : '<button class="text-button interactive" type="button" data-edit-posting="description">Correct description</button>';
  return parsed || original ? `<section class="detail-section posting-sections" aria-labelledby="description-heading"><div class="section-head"><h2 id="description-heading">Posting</h2>${legend ? `<div class="highlight-key" aria-label="Highlight key">${legend}</div>` : ""}</div>${parsed}${original}${correct}</section>` : "";
}

function overviewMarkup(job) {
  if (!state.aiOverviewEnabled) return "";
  const entry = state.overviews.get(job.dedupe_key);
  const unreadable = state.descriptions.get(job.dedupe_key)?.error;
  if (!entry && unreadable) return "";
  if (!entry) return `<section class="detail-section ai-overview overview-resolved"><div class="overview-heading"><h2>AI overview</h2></div><button class="tonal-button interactive" type="button" data-generate-overview>Generate overview</button></section>`;
  if (entry.checking) return `<section class="detail-section ai-overview overview-checking" aria-label="Checking for a saved AI overview"><div class="overview-heading"><h2>AI overview</h2><span>Checking saved overview</span></div><div class="overview-placeholder${entry.showSkeleton ? " skeleton" : ""}" aria-hidden="true"></div></section>`;
  const shown = entry.regenerating && entry.items?.length;
  if (!shown && (entry.loading || entry.status === "queued" || entry.status === "running")) return `<section class="detail-section ai-overview overview-checking" data-overview-section tabindex="-1" aria-live="polite"><div class="overview-heading"><h2>AI overview</h2><span>${entry.status === "queued" ? "Queued for the next run" : "Reading the posting"}</span></div><div class="overview-placeholder skeleton" aria-hidden="true"></div></section>`;
  if (entry.error) return `<section class="detail-section overview-error"><h2>AI overview</h2><p>${escapeHtml(entry.error)}</p><button class="text-button interactive" type="button" data-retry-overview>Retry overview</button></section>`;
  if (entry.dismissed && entry.items?.length) return `<section class="detail-section ai-overview overview-dismissed" data-overview-section tabindex="-1" aria-labelledby="ai-overview-heading"><div class="overview-heading"><h2 id="ai-overview-heading">AI overview</h2><span>Dismissed for this job</span></div><button class="text-button interactive" type="button" data-restore-overview>Show overview</button></section>`;
  if (!entry.items?.length) return `<section class="detail-section overview-error"><h2>AI overview</h2><p>There isn't enough readable posting detail for an overview. Open the original posting or paste its description, then retry.</p><button class="text-button interactive" type="button" data-retry-overview>Retry overview</button></section>`;
  const labels = { work: "Responsibilities", skills: "Skills", required: "Required", preferred: "Preferred", pay: "Pay", location: "Location & work mode", dates: "Dates & duration" };
  const usedHighlights = new Set();
  const groups = Object.entries(labels).map(([kind, label]) => {
    const items = entry.items.filter((item) => item.kind === kind);
    const terms = [...new Set(items.flatMap((item) => Array.isArray(item.terms) && item.terms.length ? item.terms : [item.text]).filter(Boolean))];
    const listed = ["work", "required", "preferred", "dates"].includes(kind) && terms.length > 1;
    const highlighted = (term) => highlightPostingText(term, new Set(), usedHighlights);
    const value = listed
      ? `<ul class="overview-terms">${terms.map((term) => `<li>${highlighted(term)}</li>`).join("")}</ul>`
      : terms.map(highlighted).join(", ");
    return terms.length ? `<div class="overview-cell" data-overview-kind="${kind}"><dt>${label}</dt><dd>${value}</dd></div>` : "";
  }).join("");
  const fallback = entry.source === "posting";
  const legend = [...usedHighlights].map((kind) => `<span class="highlight-key-item highlight-key-item--${kind}">${escapeHtml(HIGHLIGHT_LABELS[kind])}</span>`).join("");
  return `<section class="detail-section ai-overview overview-resolved" data-overview-section tabindex="-1" aria-labelledby="ai-overview-heading"><div class="overview-heading"><h2 id="ai-overview-heading">${fallback ? "Posting overview" : "AI overview"}</h2>${shown ? '<span aria-live="polite">Regenerating. This one stays until the new one is ready.</span>' : `<span>${fallback ? "Model response incomplete; showing source-checked facts" : "Only facts stated in the posting"}</span><div class="overview-actions"><button class="text-button interactive" type="button" data-regenerate-overview>Regenerate</button><button class="text-button interactive" type="button" data-dismiss-overview>Dismiss</button></div>`}</div>${legend ? `<div class="highlight-key overview-highlight-key" aria-label="Highlight key">${legend}</div>` : ""}<dl class="overview-grid">${groups}</dl></section>`;
}

function atGlanceMarkup(job, limit = 5) {
  const overview = state.overviews.get(job.dedupe_key);
  if (state.aiOverviewEnabled && overview?.items?.length && !overview.dismissed) return "";
  const value = state.descriptions.get(job.dedupe_key)?.value || {};
  const sections = Array.isArray(value.sections) ? value.sections : [];
  const bullets = [];
  for (const key of ["role", "responsibilities", "requirements", "logistics", "about"]) {
    if (key === "about" && bullets.length >= 3) break;
    for (const section of sections.filter((item) => item?.key === key)) {
      for (const line of String(section.text).split(/\n+|(?<=[.!?])\s+/)) {
      const clean = line.trim().replace(/^[-*•]\s*/, "");
      if (clean.length >= 5 && clean.length <= 240 && !bullets.includes(clean)) bullets.push(clean);
      if (bullets.length >= 5) break;
      }
      if (bullets.length >= 5) break;
    }
    if (bullets.length >= 5) break;
  }
  if (bullets.length < 2) return "";
  return `<section class="detail-section at-glance" aria-labelledby="at-glance-heading"><h2 id="at-glance-heading">At a glance</h2><ul>${bullets.slice(0, limit).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>`;
}

function eligibilityMarkup(job) {
  if (!state.quickFillEnabled) return "";
  const entry = state.eligibility.get(job.dedupe_key);
  if (!entry || entry.loading || entry.error) return "";
  const result = entry.value;
  if (!result) return "";
  const active = (result.blockers || []).filter((item) => !item.overridden);
  const findings = active.length ? active : result.warnings || [];
  if (!findings.length && !result.overridden) return "";
  const heading = active.length ? "Do not apply" : result.overridden ? "Override recorded" : "Check eligibility";
  const intro = active.length
    ? "Profile conflicts with an explicit requirement in this posting."
    : result.overridden ? "The original blocker stays on record, and revoking brings it back." : "Confirm these details before applying.";
  const evidence = (active.length ? active : result.overridden ? result.blockers : findings).map((item) => `
    <li><span aria-hidden="true">${item.overridden ? "✓" : "!"}</span><div><strong>${escapeHtml(item.label)}</strong><p>${escapeHtml(item.evidence)}</p><small>${escapeHtml(item.comparison)} · ${escapeHtml(item.provenance)}</small></div></li>`).join("");
  const notes = active.length ? [] : [...new Set((result.overrides || []).map((item) => item.note).filter(Boolean))];
  const noteMarkup = notes.map((note) => `<p class="override-note"><span>Your note</span>${escapeHtml(note)}</p>`).join("");
  const action = active.length
    ? '<button class="outlined-button interactive" type="button" data-override-eligibility>Override verdict</button>'
    : (result.overrides || []).length ? '<button class="text-button interactive" type="button" data-revoke-override>Revoke override</button>' : "";
  return `<section class="eligibility-banner${active.length ? " is-blocked" : ""}" aria-labelledby="eligibility-heading"><div><p class="banner-label">Eligibility</p><h2 id="eligibility-heading" tabindex="-1"><span aria-hidden="true">${active.length ? "!" : "✓"}</span>${heading}</h2><p>${intro}</p></div><ul>${evidence}</ul>${noteMarkup}${action ? `<div class="eligibility-actions">${action}</div>` : ""}</section>`;
}

function jobHasActiveBlocker(job) {
  return state.eligibility.get(job?.dedupe_key)?.value?.verdict === "do_not_apply";
}

const SKILL_NAMES = {
  ".net": ".NET", "node.js": "Node.js", typescript: "TypeScript", javascript: "JavaScript", golang: "Go", php: "PHP",
  aws: "AWS", gcp: "GCP", sql: "SQL", postgresql: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB", github: "GitHub",
  gitlab: "GitLab", "ci/cd": "CI/CD", rest: "REST", graphql: "GraphQL", api: "API",
};
const skillName = (skill) => SKILL_NAMES[skill] || String(skill).replace(/(^|\s)\S/g, (head) => head.toUpperCase());

function skillMatchMarkup(job) {
  if (!state.quickFillEnabled) return "";
  const requirements = state.eligibility.get(job.dedupe_key)?.value?.requirements || [];
  const matched = requirements.filter((item) => item.matched);
  const missing = requirements.filter((item) => item.required && !item.matched);
  if (!matched.length && !missing.length) return "";
  const chip = (item, gap) => `<li class="skill-chip${gap ? " is-missing" : ""}" title="${escapeHtml(gap ? item.evidence || "Required" : item.provenance || "In your profile")}">${gap ? icons.alert : icons.check}${escapeHtml(skillName(item.skill))}${gap ? '<span class="visually-hidden">, missing</span>' : ""}</li>`;
  return `<section class="detail-section skill-match" aria-labelledby="skill-match-heading"><h2 class="visually-hidden" id="skill-match-heading">Skills</h2><ul class="skill-chips">${matched.map((item) => chip(item, false)).join("")}${missing.map((item) => chip(item, true)).join("")}</ul></section>`;
}

const FAN_OPEN_MS = 530;
let shownFan = { signature: "", at: 0 };

// a fan opens when a new one shows up, not on every repaint
function openingFan(tier, signature) {
  const now = performance.now();
  if (signature !== shownFan.signature) shownFan = { signature, at: now };
  return fanMarkup(tier, now - shownFan.at < FAN_OPEN_MS ? "fan-mark is-opening" : "fan-mark");
}

// a repaint mid-open picks the fan up where the last one was
function resumeFan(fan) {
  fan.style.setProperty("--fan-at", `${Math.round(shownFan.at - performance.now())}ms`);
}

// why it ranks where it does, read like a receipt
function ledgerMarkup(job) {
  const { lines, total } = scoreLedger(job);
  if (!lines.length) return "";
  const tier = fanTier(total);
  const number = new Intl.NumberFormat();
  return `<aside class="score-ledger" aria-labelledby="ledger-heading"><h2 class="visually-hidden" id="ledger-heading">Score</h2><ul>${lines.map((line) => `<li>${icons[line.icon] || icons.sliders}<span>${escapeHtml(line.label)}</span><b${line.value < 0 ? ' class="is-penalty"' : ""}>${signedPoints(line.value)}</b></li>`).join("")}</ul><p class="ledger-total">${openingFan(tier, `ledger:${job.dedupe_key}`)}<span class="visually-hidden">${TIER_LABELS[tier]}, total </span><b>${number.format(total)}</b></p></aside>`;
}

const DECISION_LABELS = { saved: "Saved", queued: "Queued", archived: "Dismissed", new: "Restored" };
const TRACKED_STATUSES = new Set(["applied", "interviewing", "offer", "rejected"]);

function dossierActions(job) {
  const key = escapeHtml(job.dedupe_key);
  const pending = state.pending.has(job.dedupe_key);
  const saving = pending || state.statusSaving.has(job.dedupe_key);
  const blocked = jobHasActiveBlocker(job);
  const url = applicationUrl(job);
  const off = (flag) => (flag ? ' aria-disabled="true"' : "");
  const iconButton = (attributes, icon, label, extra = "") => `<button class="icon-button interactive" type="button" ${attributes} aria-label="${label}" title="${label}"${extra}>${icon}</button>`;
  const open = url ? iconButton("data-open-posting", icons.external, "Open posting") : "";
  const focus = state.focus ? '<button class="text-button interactive" type="button" data-exit-focus>Show list</button>' : "";
  if (job.status === "applying") {
    return `<button class="filled-button interactive" type="button" data-mark-applied="${key}" ${saving ? "disabled" : ""}>${icons.send}Mark applied</button><button class="secondary-button interactive" type="button" data-move-to-queue="${key}" ${saving ? "disabled" : ""}>Back to queue</button><span class="action-spacer"></span>${open}${focus}`;
  }
  if (TRACKED_STATUSES.has(job.status)) {
    return `<button class="secondary-button interactive" type="button" data-move-to-queue="${key}" ${saving ? "disabled" : ""}>Back to queue</button><span class="action-spacer"></span>${open}${focus}`;
  }
  const lead = job.status === "queued"
    ? `<button class="filled-button interactive" type="button" data-apply-now${off(!url || pending || blocked)}>Apply</button><button class="secondary-button interactive" type="button" data-status-action="saved"${off(pending)}>Save for later</button>`
    : `<button class="filled-button interactive" type="button" data-status-action="queued"${off(pending || blocked)}>Queue</button><button class="secondary-button interactive" type="button" data-apply-now${off(!url || pending || blocked)}>Apply</button>`;
  const saved = job.status === "saved";
  const save = job.status === "queued" ? "" : iconButton(`data-status-action="${saved ? "new" : "saved"}"`, icons.bookmark, "Save", ` aria-pressed="${saved}"${off(pending)}`);
  const dismiss = job.status === "archived"
    ? iconButton('data-status-action="new"', icons.undo, "Restore", off(pending))
    : iconButton('data-status-action="archived"', icons.close, "Dismiss", off(pending));
  return `${lead}<span class="action-spacer"></span>${save}${dismiss}${open}${focus}`;
}

function detailMarkup(job) {
  if (!job && !state.entries.some((entry) => entry.type === "job")) return ""; // the list already explains why
  if (!job) return `<div class="reading-empty">${openingFan(3, "reading-empty")}<h2>Choose a role to read.</h2></div>`;
  const sources = sourceList(job);
  const otherRoles = state.jobs.filter((candidate) => candidate.dedupe_key !== job.dedupe_key && candidate.company === job.company).slice(0, 5);
  const recentDate = formatDate(job.recent_company_application_at);
  const recentWhen = recentDate === "Today" ? "today" : recentDate === "Yesterday" ? "yesterday" : recentDate;
  const recentCompanyWarning = recentWhen
    ? `<p class="company-warning">${icons.alert}<span>You applied to another ${escapeHtml(job.company)} role ${escapeHtml(recentWhen)}.</span></p>` : "";
  const pending = state.pending.has(job.dedupe_key);
  const description = state.descriptions.get(job.dedupe_key)?.value;
  const deadline = job.deadline || description?.deadline || "";
  const visibleStatus = job.liveness_status === "closed" ? "Posting closed" : statusLabel(job.status || "new");
  const history = (state.trackerData?.history || []).filter((item) => item.dedupe_key === job.dedupe_key).slice(-6).reverse();
  const interviews = (state.trackerData?.interviews || []).filter((item) => item.dedupe_key === job.dedupe_key);
  const activityDetails = history.length ? `<div class="activity-timeline">${history.map((item) => `<div data-activity-id="${item.id}">${statusMarkup(item.to_status)}<span class="activity-end"><time datetime="${escapeHtml(item.changed_at)}">${escapeHtml(formatAbsolute(item.changed_at))}</time>${item.id ? `<button class="icon-button interactive activity-dismiss" type="button" data-dismiss-activity="${item.id}" aria-label="Dismiss ${escapeHtml(statusLabel(item.to_status))} from ${escapeHtml(formatAbsolute(item.changed_at))}" title="Dismiss from the timeline">${icons.close}</button>` : ""}</span></div>`).join("")}</div>` : "";
  const interviewDetails = interviews.length ? `<div class="activity-interviews">${interviews.map((item) => `<div><strong>${item.cancelled_at ? "Cancelled interview" : "Interview"}</strong><time datetime="${escapeHtml(item.starts_at)}">${escapeHtml(formatAbsolute(item.starts_at))}</time>${item.location ? `<span>${escapeHtml(item.location)}</span>` : ""}</div>`).join("")}</div>` : "";
  const repostWarning = job.ghost_job ? `<p class="company-warning repost-warning">${icons.alert}<span>This title has appeared ${new Intl.NumberFormat().format(job.repost_count)} times in 90 days: ${job.repost_dates.map((value) => escapeHtml(value)).join(", ")}. An observation, not a claim about the employer.</span></p>` : "";
  const ruleNotice = job.archived_by_rule ? `<div class="rule-notice"><div><strong>Archived by rule</strong><p>${escapeHtml(job.archived_by_rule)}</p></div><button class="text-button interactive" type="button" data-undo-rule-action="${job.rule_action_id}">Undo</button></div>` : "";
  const siteWarning = job.nonpublic_site ? `<p class="company-warning">${icons.alert}<span>This link came from a non-public Workday site. ${job.public_apply_url ? "Apply opens the verified public RTX posting." : "No exact public posting was verified. Find it on the employer’s public careers site before applying."}</span></p>` : "";
  const facts = [
    payFact(job),
    sources.length ? ["globe", sources.length > 1 ? "Sources" : "Source", [...new Set(sources.map(sourceName))].join(", ")] : null,
    job.connections_count ? ["users", "Connections", new Intl.NumberFormat().format(job.connections_count)] : null,
  ].filter(Boolean);
  const ledger = scoreLedger(job);
  const seenOnce = formatAbsolute(job.first_seen) === formatAbsolute(job.last_seen);
  const termInLedger = ledger.lines.some((line) => line.key === "wanted_term" || line.key === "stale_term");
  const glance = atGlanceMarkup(job, 3);
  const overview = state.overviews.get(job.dedupe_key);
  const briefed = Boolean(glance || (state.aiOverviewEnabled && overview?.items?.length && !overview.dismissed));
  const brief = `${overviewMarkup(job)}${glance}`;
  const scores = ledgerMarkup(job);
  const original = job.url && job.url !== applicationUrl(job) ? `<a class="original-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer">Original posting ${icons.external}</a>` : "";
  return `<article class="job-detail" aria-labelledby="job-title">
    <header class="dossier-head">
      <button class="detail-back icon-button interactive" type="button" data-back-to-list aria-label="Back to inbox" title="Back to inbox">${icons.back}</button>
      ${companyLogoMarkup(job.company, "detail-company-logo")}
      <div class="dossier-heading"><h1 id="job-title" tabindex="-1">${escapeHtml(job.title)}</h1><p class="dossier-byline"><a class="company-name" href="/companies/${encodeURIComponent(job.company || "")}" data-route${tintAttributes(job.company)}>${escapeHtml(job.company)}</a>${job.location ? `<span class="row-dot" aria-hidden="true">·</span><span>${escapeHtml(placeLabel(job.location))}</span>` : ""}</p>${facts.length ? `<ul class="dossier-facts">${facts.map(([icon, label, value]) => `<li title="${label}">${icons[icon]}<span class="visually-hidden">${label}: </span>${escapeHtml(value)}</li>`).join("")}</ul>` : ""}</div>
      ${daysLeftMarkup(deadline)}
    </header>
    <div class="detail-actions" aria-label="Job actions">${dossierActions(job)}</div>
    <div class="job-detail-body">
      ${eligibilityMarkup(job)}
      ${ruleNotice}
      ${siteWarning}
      ${repostWarning}
      ${brief || scores ? `<div class="dossier-brief${scores ? "" : " no-ledger"}${brief ? "" : " no-brief"}">${brief ? `<div class="brief-main">${brief}</div>` : ""}${scores}</div>` : ""}
      ${skillMatchMarkup(job)}
      ${descriptionMarkup(job, { briefed })}
      ${peopleMarkup(job)}
      ${recentCompanyWarning || otherRoles.length ? `<section class="detail-section also-at" aria-labelledby="company-history-heading"><h2 id="company-history-heading">Also at ${escapeHtml(job.company)}</h2>${recentCompanyWarning}${otherRoles.length ? `<ul class="company-roles">${otherRoles.map((other) => `<li><button class="company-role interactive" type="button" data-job-key="${escapeHtml(other.dedupe_key)}"><span>${escapeHtml(other.title)}</span><span class="leader" aria-hidden="true"></span><span>${escapeHtml(statusLabel(other.status || "new"))}</span></button></li>`).join("")}</ul>` : ""}</section>` : ""}
      <section class="detail-section notes-pad" aria-labelledby="notes-heading"><h2 id="notes-heading">Notes</h2><textarea id="job-notes" rows="5" aria-labelledby="notes-heading" placeholder="Add context for your next step">${escapeHtml(job.notes || "")}</textarea><small id="notes-state" aria-live="polite"></small></section>
      <section class="detail-section activity" aria-labelledby="activity-heading"><h2 id="activity-heading" tabindex="-1">Activity</h2><div class="status-line">${visibleStatus === statusLabel(job.status || "new") ? "" : `<span class="status-dot" data-status="${escapeHtml(job.status || "new")}" aria-hidden="true"></span><strong>${escapeHtml(visibleStatus)}</strong>`}${dayCountMarkup(job.status, job.applied_at)}${job.application_updated_at ? `<time datetime="${escapeHtml(job.application_updated_at)}" title="${escapeHtml(formatAbsolute(job.application_updated_at))}">${escapeHtml(formatDate(job.application_updated_at))}</time>` : ""}${statusSelectMarkup(job, "data-job-status-select")}</div>${activityDetails}${interviewDetails}${job.resume_name ? `<p class="resume-sent"><span>Resume sent</span><strong>${escapeHtml(job.resume_name)}</strong></p>` : ""}</section>
      <section class="detail-section fine-print" aria-labelledby="posting-details-heading"><h2 id="posting-details-heading">Fine print</h2><dl class="detail-facts">${factItem(seenOnce ? "Seen" : "First seen", formatAbsolute(job.first_seen))}${seenOnce ? "" : factItem("Last seen", formatAbsolute(job.last_seen))}${termInLedger ? "" : factItem("Term", job.terms)}${factItem("Tags", (job.manual_tags || []).join(", "))}${factItem("Rule tags", (job.rule_tags || []).join(", "))}</dl><div class="posting-detail-actions">${original}<button class="text-button interactive" type="button" data-edit-posting ${pending ? 'aria-disabled="true"' : ""}>${icons.pencil}Edit posting</button><button class="text-button interactive" type="button" data-add-tag>${icons.tag}Add tag</button></div></section>
    </div>
  </article>`;
}

// people you know there, fetched once per company and kept until contacts change
function peopleKey(job) {
  return job?.company_key || (job?.company || "").trim().toLowerCase();
}

async function loadPeople(job) {
  const key = peopleKey(job);
  const entry = state.people.get(key);
  if (!key || entry?.loading || entry?.epoch === state.peopleEpoch) return;
  const epoch = state.peopleEpoch;
  state.people.set(key, { ...entry, loading: true });
  try {
    const response = await fetch(`/api/v1/companies?${new URLSearchParams({ name: job.company })}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("people");
    const { company } = await response.json();
    state.people.set(key, { contacts: company?.contacts || [], epoch });
  } catch {
    // the next render asks again
    if (entry) state.people.set(key, entry); else state.people.delete(key);
    return;
  }
  const shown = JSON.stringify(entry?.contacts || []);
  if (shown !== JSON.stringify(state.people.get(key).contacts) && routeRoot() === "inbox" && peopleKey(currentJob()) === key) renderSelectedJob();
}

function peopleMarkup(job) {
  const contacts = [...(state.people.get(peopleKey(job))?.contacts || [])]
    .sort((a, b) => (a.source === "linkedin_csv") - (b.source === "linkedin_csv") || !a.title - !b.title);
  if (!contacts.length) return "";
  const companyHref = `/companies/${encodeURIComponent(job.company || "")}`;
  const chip = (contact) => {
    const linkedin = safeHttpsUrl(contact.linkedin_url);
    const role = contact.title || (contact.source === "linkedin_csv" ? "LinkedIn connection" : "");
    const inner = `<span class="person-avatar" aria-hidden="true">${escapeHtml(initials(contact.name))}</span><span class="person-text"><strong>${escapeHtml(contact.name)}</strong>${role ? `<span>${escapeHtml(role)}</span>` : ""}</span>`;
    return linkedin
      ? `<li><a class="person-chip interactive" href="${escapeHtml(linkedin)}" target="_blank" rel="noopener noreferrer" title="Open LinkedIn">${inner}</a></li>`
      : `<li><a class="person-chip interactive" href="${companyHref}" data-route>${inner}</a></li>`;
  };
  const more = contacts.length - 4;
  return `<section class="detail-section people" aria-labelledby="people-heading"><h2 id="people-heading">People you know</h2><ul class="people-chips">${contacts.slice(0, 4).map(chip).join("")}${more > 0 ? `<li><a class="person-chip person-more interactive" href="${companyHref}" data-route aria-label="${more} more at ${escapeHtml(job.company)}">+${more}</a></li>` : ""}</ul></section>`;
}

// one table for bar and More
const bulkActions = {
  "inbox-save": { label: "Save", icon: "bookmark", shortcut: "s", run: () => performDecision("saved", "Saved") },
  "inbox-queue": { label: "Queue", icon: "queue", shortcut: "q", run: () => queueSelection() },
  "inbox-dismiss": { label: "Dismiss", icon: "close", shortcut: "x", run: () => performDecision("archived", "Dismissed") },
  "inbox-company": { label: "Dismiss company", icon: "companies", run: () => dismissSelectedCompanies() },
  "inbox-restore": { label: "Restore", icon: "undo", run: () => performDecision("new", "Restored") },
  "inbox-tags": { label: "Tag", icon: "tag", menu: () => tagMenuItems([...state.selectedKeys]) },
  "inbox-hide": { label: "Hide…", icon: "eyeOff", run: (trigger) => hideInboxJobs([...state.selectedKeys], trigger) },
  "queue-save": { label: "Later", icon: "hourglass", shortcut: "s", run: () => dequeueRows(selectedRows("queue")) },
  "queue-top": { label: "To top", icon: "toTop", run: () => moveRowsToEdge(selectedRows("queue"), "top") },
  "queue-bottom": { label: "To bottom", icon: "toBottom", run: () => moveRowsToEdge(selectedRows("queue"), "bottom") },
  "queue-apply": { label: "Apply", icon: "play", run: () => startApplySession(selectedRows("queue")) },
  "queue-tags": { label: "Tag", icon: "tag", menu: () => tagMenuItems(selectedRows("queue")) },
  "queue-hide": { label: "Hide…", icon: "eyeOff", run: (trigger) => hideRows("queue", trigger) },
  "tracker-status": { label: "Move to", icon: "go", menu: () => trackerStatusItems(selectedRows("tracker")) },
  "tracker-follow": { label: "Follow up", icon: "alarm", menu: () => followUpItems(selectedRows("tracker")) },
  "tracker-tags": { label: "Tag", icon: "tag", menu: () => tagMenuItems(selectedRows("tracker")) },
  "tracker-archive": { label: "Archive", icon: "archive", run: () => bulkTrackerStatus(selectedRows("tracker"), "archived") },
  "tracker-hide": { label: "Hide…", icon: "eyeOff", run: (trigger) => hideRows("tracker", trigger) },
};

function bulkButton(id) {
  const { label, icon, shortcut, menu } = bulkActions[id];
  const popup = menu ? ' aria-haspopup="menu" aria-expanded="false"' : "";
  const hint = shortcut ? ` aria-keyshortcuts="${ariaKeyshortcuts(shortcut)}"` : "";
  return `<button class="bulk-button interactive" type="button" data-bulk="${id}" data-bulk-fold${popup}${hint}>${icons[icon] || ""}<span>${label}</span></button>`;
}

function bulkBarShell(name, count, ids, clearLabel = "Clear selection") {
  return `<div class="bulk-bar" role="group" data-bulk-bar="${name}" aria-label="Bulk actions"><span class="bulk-count">${new Intl.NumberFormat().format(count)} selected</span><div class="bulk-actions">${ids.map(bulkButton).join("")}<button class="bulk-button interactive" type="button" data-bulk-more aria-haspopup="menu" aria-expanded="false" hidden>${icons.more}<span>More</span></button></div><button class="icon-button interactive" type="button" data-clear-selection="${name}" aria-label="${clearLabel}" aria-keyshortcuts="Escape" title="${clearLabel}">${icons.close}</button></div>`;
}

function bulkBarMarkup() {
  const count = state.selectedKeys.size;
  if (state.copySelectionMode) return `<div class="bulk-bar copy-selection-bar" aria-label="Copy selection"><span><strong>${new Intl.NumberFormat().format(count)}</strong> selected · Click jobs, or Shift-click for a range</span><button class="tonal-button interactive" type="button" data-copy-selected ${count ? "" : "disabled"}>Copy selected</button><button class="text-button interactive" type="button" data-cancel-copy-selection>Cancel</button></div>`;
  if (!count) return "";
  const actions = selectionArchived() ? ["inbox-restore"] : ["inbox-save", "inbox-queue", "inbox-dismiss", "inbox-company"];
  return bulkBarShell("inbox", count, [...actions, "inbox-tags", "inbox-hide"]);
}

function runBulk(id, trigger) {
  const action = bulkActions[id];
  if (!action) return;
  if (action.menu) toggleMenu(trigger, action.menu(), { label: action.label });
  else action.run(trigger);
}

// folded menus lose their anchor
function bulkMoreItems(bar, more) {
  let grouped = false;
  return [...bar.querySelectorAll("[data-bulk-fold][hidden]")].flatMap((button) => {
    const action = bulkActions[button.dataset.bulk];
    const after = grouped;
    grouped = Boolean(action.menu);
    if (!action.menu) return [{ label: action.label, shortcut: action.shortcut, divider: after, run: () => action.run(more) }];
    return action.menu().map((item, index) => ({ ...item, divider: index === 0 }));
  });
}

// floating bars hug their buttons, so they watch the page they float over
const bulkBarSizes = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const bars = target.matches(".bulk-bar") ? [target] : [...target.querySelectorAll(".bulk-bar[data-bulk-bar]")];
    if (target.isConnected && bars.length) bars.forEach(fitBulkBar); else bulkBarSizes.unobserve(target);
  }
  liftSnackbars();
}) : null;

// carrel: overflow, never sideways scroll
function fitBulkBar(bar) {
  const group = bar.querySelector(".bulk-actions");
  const more = bar.querySelector("[data-bulk-more]");
  if (!group || !more) return;
  const buttons = [...group.querySelectorAll("[data-bulk-fold]")];
  buttons.forEach((button) => { button.hidden = false; });
  more.hidden = false;
  const gap = parseFloat(getComputedStyle(group).columnGap) || 0;
  const count = fitActions(buttons.map((button) => button.offsetWidth), group.clientWidth, more.offsetWidth, gap);
  buttons.forEach((button, index) => { button.hidden = index >= count; });
  more.hidden = count === buttons.length;
}

function mountBulkBars() {
  for (const bar of document.querySelectorAll(".bulk-bar[data-bulk-bar]")) {
    fitBulkBar(bar);
    bulkBarSizes?.observe(bar.dataset.bulkBar === "inbox" ? bar : bar.closest(".route-view") || bar);
  }
  liftSnackbars();
}

// snackbars stack above the bar
function liftSnackbars() {
  const tops = [...document.querySelectorAll(".bulk-bar")].map((bar) => bar.getBoundingClientRect()).filter((box) => box.height && box.top < window.innerHeight && box.bottom > window.innerHeight / 2).map((box) => box.top);
  const lift = tops.length ? Math.max(0, window.innerHeight - Math.min(...tops)) : 0;
  document.documentElement.style.setProperty("--bulk-clearance", `${Math.round(lift)}px`);
}

function selectionArchived() {
  return state.selectedKeys.size > 0 && [...state.selectedKeys].every((key) => state.jobs.find((job) => job.dedupe_key === key)?.status === "archived");
}

function copyMenuMarkup() {
  return `<button class="icon-button interactive copy-menu" type="button" data-copy-menu aria-haspopup="menu" aria-expanded="false" aria-label="Copy jobs" title="Copy">${icons.copy}</button>`;
}

const SORT_LABELS = { score: "Best match", newest: "Newest", company: "Company" };

function sortMenuItems() {
  return Object.entries(SORT_LABELS).map(([value, label]) => ({ label, checked: state.sort === value, run: () => setInboxSort(value) }));
}

function setInboxSort(value) {
  if (state.sort === value) return;
  state.sort = value;
  state.scrollTop = 0;
  syncInboxUrl();
  renderInbox();
  document.querySelector("[data-sort-menu]")?.focus({ preventScroll: true });
}

function copyMenuItems() {
  const jobs = filteredJobs();
  const format = (value) => new Intl.NumberFormat().format(value);
  const newCount = jobs.filter((job) => job.status === "new").length;
  return [
    { label: "All in view", hint: format(jobs.length), disabled: !jobs.length, run: () => copyInboxScope("all") },
    { label: "New in view", hint: format(newCount), disabled: !newCount, run: () => copyInboxScope("new") },
    { label: "Current job", disabled: !jobs.some((job) => job.dedupe_key === state.selectedKey), run: () => copyInboxScope("single") },
    { label: "Select multiple…", run: () => copyInboxScope("multiple") },
  ];
}

function settleSelection(jobs) {
  buildEntries(jobs);
  state.selectedKeys = visibleSelection(state.selectedKeys, jobs); // else bulk acts on hidden jobs
  if (!state.selectedKey || !state.jobs.some((job) => job.dedupe_key === state.selectedKey)) state.selectedKey = jobs[0]?.dedupe_key || "";
  return paneJob(state.jobs, jobs.length, state.selectedKey);
}

function inboxMarkup() {
  const jobs = filteredJobs();
  const selectedJob = settleSelection(jobs);
  const chips = activeFilterChips();
  const sort = SORT_LABELS[state.sort] || SORT_LABELS.score;
  return `<section class="inbox-page${state.focus ? " is-focus" : ""}${jobs.length && selectedKeyFromPath() ? " has-route-selection" : ""}">
    <span class="row-slab" aria-hidden="true" data-meld="false"><span class="row-slab-bar"></span></span>
    <aside class="inbox-list" aria-label="Job inbox"><div class="list-header"><h1 class="visually-hidden" tabindex="-1">Inbox</h1>${savedViewsMarkup()}<p class="visually-hidden" id="job-search-status" role="status" aria-live="polite">${escapeHtml(searchStatusText(jobs.length))}</p><div class="list-tools"><div class="status-tabs" role="tablist" aria-label="Job status">${visibleStatusTabs()}</div><div class="list-actions"><button class="icon-button interactive" type="button" data-open-filters aria-label="Filter jobs" title="Filter">${icons.filter}</button>${copyMenuMarkup()}<button class="icon-button interactive" type="button" data-sort-menu aria-haspopup="menu" aria-expanded="false" aria-label="Sort jobs, ${sort}" title="Sort: ${sort}">${icons.sort}</button></div></div>${chips ? `<div class="active-filters">${chips}</div>` : ""}</div>
      <div class="job-viewport" id="job-viewport" ${jobs.length ? 'role="listbox" aria-multiselectable="true" aria-label="Jobs"' : ""} ${state.copySelectionMode ? 'tabindex="-1"' : ""}>${jobs.length ? '<div class="job-list-layer" id="job-list-layer"></div>' : emptyListMarkup()}</div>${bulkBarMarkup()}</aside>
    <div class="reading-stack"><section class="reading-pane" id="inbox-reading-pane" aria-label="Role detail">${detailMarkup(selectedJob)}</section></div>
  </section>`;
}

function loadingMarkup() {
  const row = '<div class="skeleton-row skeleton"><span></span><span></span><span></span></div>';
  return `<section class="inbox-page loading-view" aria-label="Loading inbox"><aside class="inbox-list"><div class="list-header"><div class="skeleton-tabs skeleton"></div></div><div class="skeleton-rows">${row.repeat(9)}</div></aside><div class="reading-stack"><div class="reading-pane"><div class="skeleton-detail skeleton"><span></span><span></span><span></span><span></span></div></div></div></section>`;
}

function errorMarkup(message) {
  return `<section class="page-shell"><div class="empty-state error-state"><h1>Couldn't load the inbox.</h1><p>${escapeHtml(message)} Open JobSeer through Authentik, then retry.</p><button class="tonal-button interactive" type="button" data-retry-jobs>Retry</button></div></section>`;
}

async function loadDescription(key, { force = false } = {}) {
  if (!key || state.descriptions.has(key)) return;
  const loading = { loading: true, showLoader: false, value: null, error: "" };
  state.descriptions.set(key, loading);
  const indicator = setTimeout(() => {
    loading.showLoader = true;
    loading.shownAt = performance.now();
    if (state.selectedKey === key && routeRoot() === "inbox") renderSelectedJob();
    if (state.selectedKey === key && window.location.pathname.startsWith("/queue/session/")) renderApplySession();
  }, 300);
  try {
    const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/description${force ? "?retry=1" : ""}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The source did not return a description.");
    const payload = await response.json();
    const value = payload.description || {};
    const hold = loading.shownAt ? Math.max(0, 500 - (performance.now() - loading.shownAt)) : 0;
    if (hold) await new Promise((resolve) => setTimeout(resolve, hold));
    state.descriptions.set(key, {
      loading: false,
      showLoader: false,
      value,
      error: value.description_error || "",
    });
    const job = state.jobs.find((item) => item.dedupe_key === key);
    if (job) {
      job.pay = value.pay || job.pay || "";
      job.pay_checked ||= Boolean(value.description_text);
    }
    if (value.description_text) showCachedOverview(key);
  } catch (error) {
    const hold = loading.shownAt ? Math.max(0, 500 - (performance.now() - loading.shownAt)) : 0;
    if (hold) await new Promise((resolve) => setTimeout(resolve, hold));
    state.descriptions.set(key, { loading: false, showLoader: false, value: null, error: error instanceof Error ? error.message : "The source did not return a description." });
  } finally {
    clearTimeout(indicator);
    if (state.quickFillEnabled) loadEligibility(key);
    if (state.selectedKey === key && routeRoot() === "inbox") renderSelectedJob();
    if (state.selectedKey === key && window.location.pathname.startsWith("/queue/session/")) renderApplySession();
    if (routeRoot() === "queue" && !window.location.pathname.startsWith("/queue/session/")) {
      const card = Array.from(document.querySelectorAll(".queue-card")).find((item) => (item.dataset.queueKey || item.dataset.savedKey) === key);
      const job = state.jobs.find((item) => item.dedupe_key === key);
      const pay = card?.querySelector(".queue-pay");
      if (pay && job) pay.innerHTML = queuePayMarkup(job);
    }
  }
}

async function loadOverview(key, { force = false } = {}) {
  if (!state.aiOverviewEnabled || !key || (!force && state.overviews.get(key)?.items?.length)) return;
  state.overviews.set(key, { loading: true, status: "running", items: [], error: "" });
  updateOverviewUI(key);
  try {
    const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/overview`, {
      method: "POST", credentials: "same-origin",
      headers: { Accept: "application/json", "X-CSRF-Token": state.csrf },
    });
    noticeHidden(response);
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The overview could not be queued.");
    const payload = await response.json();
    applyOverviewPayload(key, payload);
  } catch (error) {
    state.overviews.set(key, { loading: false, items: [], error: error instanceof Error ? error.message : "The overview could not be queued." });
  }
  updateOverviewUI(key);
}

function updateOverviewUI(key) {
  if (state.selectedKey !== key) return;
  if (routeRoot() === "inbox") renderSelectedJob();
  if (window.location.pathname.startsWith("/queue/session/")) renderApplySession();
}

function scheduleOverviewPoll(key) {
  if (state.overviewPollTimers.has(key)) return;
  const timer = setTimeout(async () => {
    state.overviewPollTimers.delete(key);
    if (state.selectedKey !== key) return;
    try {
      const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/overview?cached=1`, {
        credentials: "same-origin", headers: { Accept: "application/json" },
      });
      if (response.ok) applyOverviewPayload(key, await response.json());
    } catch { /* Keep the previous state; a later view can retry. */ }
    updateOverviewUI(key);
  }, 5000);
  state.overviewPollTimers.set(key, timer);
}

function applyOverviewPayload(key, payload) {
  // a regenerate keeps its old items
  if (["queued", "running"].includes(payload?.status)) {
    const current = state.overviews.get(key);
    // the server keeps the last ready one
    const kept = payload.items?.length ? { items: payload.items, source: payload.source || "ai" }
      : current?.regenerating && current.items?.length ? { items: current.items, source: current.source } : null;
    state.overviews.set(key, kept
      ? { loading: false, status: payload.status, error: "", regenerating: true, dismissed: false, ...kept }
      : { loading: false, status: payload.status, items: [], error: "" });
    scheduleOverviewPoll(key);
  } else if (payload?.items?.length) {
    state.overviews.set(key, { loading: false, items: payload.items, source: payload.source || "ai", error: "", dismissed: Boolean(payload.dismissed) });
    const timer = state.overviewPollTimers.get(key);
    if (timer) clearTimeout(timer);
    state.overviewPollTimers.delete(key);
  } else if (payload?.status === "failed") {
    state.overviews.set(key, { loading: false, items: [], error: payload.error || "This overview could not be completed." });
  } else {
    state.overviews.delete(key);
  }
}

async function showCachedOverview(key) {
  if (!state.aiOverviewEnabled || state.overviews.has(key) || state.overviewCacheAttempted.has(key)) return;
  state.overviewCacheAttempted.add(key);
  const checking = { checking: true, showSkeleton: false, skeletonAt: 0 };
  state.overviews.set(key, checking);
  const update = () => {
    if (routeRoot() === "inbox" && state.selectedKey === key) renderSelectedJob();
    if (window.location.pathname.startsWith("/queue/session/") && state.selectedKey === key) renderApplySession();
  };
  update();
  const indicator = setTimeout(() => {
    if (state.overviews.get(key) !== checking) return;
    checking.showSkeleton = true;
    checking.skeletonAt = performance.now();
    update();
  }, 300);
  try {
    const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/overview?cached=1`, {
      credentials: "same-origin", headers: { Accept: "application/json" },
    });
    const payload = response.ok ? await response.json() : null;
    const hold = checking.skeletonAt ? Math.max(0, 500 - (performance.now() - checking.skeletonAt)) : 0;
    if (hold) await new Promise((resolve) => setTimeout(resolve, hold));
    if (state.overviews.get(key) !== checking) return;
    applyOverviewPayload(key, payload);
  } catch {
    if (state.overviews.get(key) === checking) state.overviews.delete(key);
  } finally {
    clearTimeout(indicator);
    update();
  }
}

function overviewPath(key, action) {
  return `/api/v1/jobs/${encodeURIComponent(key)}/overview/${action}`;
}

function overviewFocus(selector) {
  return () => (document.querySelector(selector) || document.querySelector("[data-overview-section]"))?.focus({ preventScroll: true });
}

async function setOverviewDismissed(key, dismissed, { offer = true } = {}) {
  const entry = state.overviews.get(key);
  if (!entry?.items?.length) return;
  const refocus = overviewFocus(dismissed ? "[data-restore-overview]" : "[data-dismiss-overview]");
  entry.dismissed = dismissed;
  updateOverviewUI(key);
  refocus();
  const { status, error } = await companyWrite(overviewPath(key, dismissed ? "dismiss" : "restore"), { method: "POST", body: "{}" }, "Couldn't change the overview.");
  // another tab got there first
  if (status === 409) { showSnackbar(dismissed ? "Already dismissed in another tab." : "Already shown in another tab."); return; }
  if (error) {
    entry.dismissed = !dismissed;
    updateOverviewUI(key);
    overviewFocus(dismissed ? "[data-dismiss-overview]" : "[data-restore-overview]")();
    assertiveRegion.textContent = `${error} Change undone.`;
    showSnackbar(`${error} Change undone.`);
    return;
  }
  if (offer) offerUndoSnackbar(dismissed ? "Overview dismissed." : "Overview shown again.", [`overview:${key}`], () => setOverviewDismissed(key, !dismissed, { offer: false }));
  else showSnackbar(dismissed ? "Overview dismissed again." : "Overview shown again.");
}

async function regenerateOverview(key) {
  const before = state.overviews.get(key);
  state.overviews.set(key, before?.items?.length
    ? { ...before, regenerating: true, dismissed: false, status: "running" }
    : { loading: true, status: "running", items: [], error: "" });
  updateOverviewUI(key);
  overviewFocus("[data-overview-section]")();
  const { body, error } = await companyWrite(overviewPath(key, "regenerate"), { method: "POST", body: "{}" }, "Couldn't regenerate the overview.");
  if (error) {
    if (before) state.overviews.set(key, before); else state.overviews.delete(key);
    updateOverviewUI(key);
    assertiveRegion.textContent = error;
    showSnackbar(error);
    return;
  }
  applyOverviewPayload(key, body);
  updateOverviewUI(key);
  if (document.activeElement === document.body) overviewFocus("[data-regenerate-overview]")();
  // only a saved overview has a past
  if (body.can_undo && body.revision != null) offerUndoSnackbar("Regenerating the overview.", [`overview:${key}`], () => undoRegenerate(key, body.revision));
  else showSnackbar("Overview regenerated.");
}

async function undoRegenerate(key, revision) {
  const { body, error } = await companyWrite(overviewPath(key, "regenerate/undo"), { method: "POST", body: JSON.stringify({ expected_revision: revision }) }, "Couldn't undo the regenerate.");
  if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
  applyOverviewPayload(key, body);
  updateOverviewUI(key);
  showSnackbar("Previous overview restored.");
}

async function saveManualDescription() {
  const key = state.selectedKey;
  const text = document.querySelector("#manual-description-text")?.value || "";
  if (!key || state.manualDescriptionSaving.has(key)) return;
  state.manualDescriptionDrafts.set(key, text);
  state.manualDescriptionSaving.add(key);
  const button = document.querySelector("[data-save-manual-description]");
  if (button) button.disabled = true;
  try {
    const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/description`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({ text }),
    });
    noticeHidden(response);
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't save that description.");
    const value = (await response.json()).description || {};
    state.descriptions.set(key, { loading: false, showLoader: false, value, error: "" });
    const job = state.jobs.find((item) => item.dedupe_key === key);
    if (job) {
      job.pay = value.pay || "";
      job.pay_checked = Boolean(value.description_text);
    }
    state.manualDescriptionDrafts.delete(key);
    state.overviews.delete(key);
    state.overviewCacheAttempted.delete(key);
    showCachedOverview(key);
    if (state.selectedKey === key && routeRoot() === "inbox") renderSelectedJob();
    showSnackbar("Description saved from the original posting.");
  } catch (error) {
    showSnackbar(error instanceof Error ? error.message : "Couldn't save that description.");
  } finally {
    state.manualDescriptionSaving.delete(key);
    if (button?.isConnected) button.disabled = false;
  }
}

async function loadEligibility(key, { force = false } = {}) {
  if (!state.quickFillEnabled || !key) return;
  const written = await loadLatest(state.eligibility, key, fetchEligibility, force);
  if (written && routeRoot() === "inbox" && state.selectedKey === key) renderSelectedJob();
}

async function fetchEligibility(key) {
  try {
    const response = await fetch(`/api/v1/jobs/${encodeURIComponent(key)}/eligibility`, {
      credentials: "same-origin", headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Eligibility did not respond.");
    return { loading: false, value: (await response.json()).eligibility, error: "" };
  } catch (error) {
    return { loading: false, value: null, error: error instanceof Error ? error.message : "Eligibility did not respond." };
  }
}

// in order, not document order
function eligibilityFocus() {
  const target = ["[data-revoke-override]", "[data-override-eligibility]", "#eligibility-heading", "#job-title"].map((selector) => document.querySelector(selector)).find(Boolean);
  target?.focus({ preventScroll: true });
}

function applyEligibility(key, value) {
  state.eligibility.set(key, { loading: false, value, error: "" });
  if (routeRoot() === "inbox" && state.selectedKey === key) renderSelectedJob();
  else renderJobSurface();
}

function overrideEligibility(key = state.selectedKey, trigger = null) {
  const active = (state.eligibility.get(key)?.value?.blockers || []).filter((item) => !item.overridden);
  if (!key || !active.length) return;
  const named = new Intl.ListFormat("en-US", { type: "conjunction" }).format(active.map((item) => item.label));
  openEditor({
    title: "Override the eligibility verdict?",
    intro: `${named} will stop blocking this job, so you can queue and apply. The blocker stays on record, and you can revoke the override later.`,
    trigger, focusBack: eligibilityFocus, submit: "Override", always: true,
    fields: [{ name: "note", label: "Why it's fine to apply", value: "", optional: true, rows: 3, maxlength: 1000, help: "Kept with the override, like what a recruiter told you." }],
    save: ({ note = "" }) => saveOverride(key, note),
  });
}

async function saveOverride(key, note) {
  const { body, error } = await companyWrite(`/api/v1/jobs/${encodeURIComponent(key)}/eligibility/override`, { method: "POST", body: JSON.stringify({ note }) }, "The override could not be recorded.");
  if (error) return error;
  applyEligibility(key, body.eligibility);
  offerUndoSnackbar("Eligibility override recorded.", [`override:${key}`], () => changeOverride(key, body.override_ids, false, { undone: "Override undone." }));
  return "";
}

// undo goes by override id
async function changeOverride(key, ids, restore, { undone = "", offer = false } = {}) {
  const url = `/api/v1/jobs/${encodeURIComponent(key)}/eligibility/override${restore ? "/restore" : ""}`;
  const init = restore ? { method: "POST", body: JSON.stringify({ ids }) } : { method: "DELETE", ...(ids ? { body: JSON.stringify({ ids }) } : {}) };
  const inBanner = Boolean(document.activeElement?.closest(".eligibility-banner"));
  const { status, body, error } = await companyWrite(url, init, "Couldn't change the override. Retry shortly.");
  // show what the other tab saved
  if (status === 409 && body.eligibility) { applyEligibility(key, body.eligibility); showSnackbar("The override changed in another tab, so it now shows that version."); return; }
  if (error) { assertiveRegion.textContent = error; showSnackbar(offer ? error : `Couldn't undo. ${error}`); return; }
  applyEligibility(key, body.eligibility);
  if (inBanner || document.activeElement === document.body) eligibilityFocus();
  if (offer) offerUndoSnackbar("Override revoked. The verdict blocks this job again.", [`override:${key}`], () => changeOverride(key, body.ids, true, { undone: "Override restored." }));
  else showSnackbar(undone);
}

function revokeOverride(key = state.selectedKey) {
  if (key) changeOverride(key, null, false, { offer: true });
}

function bindViewportScroll(viewport) {
  if (viewport.dataset.scrollBound) return;
  viewport.dataset.scrollBound = "true";
  viewport.addEventListener("scroll", () => {
    if (!viewport.isConnected || document.querySelector("#job-viewport") !== viewport) return;
    state.scrollTop = viewport.scrollTop;
    renderVirtualRows();
  }, { passive: true });
}

// avoid rebuilding the input
function refreshInboxResults() {
  if (routeRoot() !== "inbox") return;
  updateQueueCount();
  const viewport = document.querySelector("#job-viewport");
  if (!viewport || !state.loaded || state.error) { renderInbox(); return; }
  const jobs = filteredJobs();
  const wasEmpty = !viewport.querySelector("#job-list-layer");
  const previousKey = state.selectedKey;
  settleSelection(jobs);
  const counts = statusCounts();
  for (const count of document.querySelectorAll(".status-tab [data-count-for]")) count.textContent = new Intl.NumberFormat().format(counts[count.dataset.countFor] || 0);
  const status = document.querySelector("#job-search-status");
  if (status) status.textContent = searchStatusText(jobs.length);
  const chips = activeFilterChips();
  const strip = document.querySelector(".active-filters");
  if (strip && chips) strip.innerHTML = chips;
  else if (strip) strip.remove();
  else if (chips) document.querySelector(".list-header .list-tools")?.insertAdjacentHTML("afterend", `<div class="active-filters">${chips}</div>`);
  if (jobs.length) {
    viewport.setAttribute("role", "listbox");
    viewport.setAttribute("aria-multiselectable", "true");
    viewport.setAttribute("aria-label", "Jobs");
    viewport.innerHTML = '<div class="job-list-layer" id="job-list-layer"></div>';
    viewport.scrollTop = 0;
    bindViewportScroll(viewport);
    renderVirtualRows();
  } else {
    for (const name of ["role", "aria-multiselectable", "aria-label"]) viewport.removeAttribute(name);
    viewport.innerHTML = emptyListMarkup();
  }
  if (!jobs.length) document.querySelector(".inbox-page")?.classList.remove("has-route-selection");
  if (previousKey !== state.selectedKey || wasEmpty !== !jobs.length) {
    renderSelectedJob();
    const pane = document.querySelector("#inbox-reading-pane");
    if (pane) pane.dataset.jobKey = state.selectedKey;
  } else syncVisibleJobSelection();
}

function renderInbox({ focus = false } = {}) {
  searchTimer.cancel();
  updateQueueCount();
  if (state.error) routeView.innerHTML = errorMarkup(state.error);
  else if (!state.loaded) routeView.innerHTML = state.skeletonAt ? loadingMarkup() : "";
  else routeView.innerHTML = inboxMarkup();
  document.title = "Inbox · JobSeer";
  const search = document.querySelector("#job-search");
  if (search && search !== document.activeElement && search.value !== state.query) search.value = state.query;
  slabKey = "";
  slabStyle = "";
  slabTrack = null;
  slabTrackKey = "";
  slabSizes?.disconnect();
  for (const node of document.querySelectorAll(".inbox-page, #job-viewport")) slabSizes?.observe(node);
  const pane = document.querySelector("#inbox-reading-pane");
  if (pane) pane.dataset.jobKey = state.selectedKey;
  const viewport = document.querySelector("#job-viewport");
  if (viewport && state.entries.length) {
    viewport.scrollTop = Math.min(state.scrollTop, Math.max(0, state.totalHeight - viewport.clientHeight));
    bindViewportScroll(viewport);
    renderVirtualRows();
  }
  if (state.loaded && state.selectedKey) loadDescription(state.selectedKey);
  if (state.loaded && state.selectedKey) showCachedOverview(state.selectedKey);
  if (state.loaded && state.selectedKey) loadPeople(currentJob());
  if (state.quickFillEnabled && (state.quickFillOpen || state.quickFillPopout)) {
    const job = currentJob();
    const contextKey = job ? `${job.dedupe_key}\u0000${job.company}` : "";
    if (contextKey && contextKey !== state.quickFillContextKey) loadQuickFillContext(); else renderQuickFill();
  }
  mountBulkBars();
  placeRowSlab();
  if (focus) document.querySelector("#job-title, .inbox-list h1")?.focus({ preventScroll: true });
}

function syncVisibleJobSelection() {
  for (const row of document.querySelectorAll("#job-list-layer .job-row")) {
    const selected = row.dataset.jobKey === state.selectedKey;
    const bulkSelected = state.selectedKeys.has(row.dataset.jobKey);
    row.setAttribute("aria-selected", String(bulkSelected));
    if (selected) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
    row.tabIndex = selected ? 0 : -1;
    const check = row.querySelector(".selection-check");
    if (bulkSelected && !check) row.insertAdjacentHTML("beforeend", `<span class="selection-check" aria-hidden="true">${icons.check}</span>`);
    if (!bulkSelected) check?.remove();
  }
  const list = document.querySelector(".inbox-list");
  const oldBar = list?.querySelector(".bulk-bar");
  const nextBar = bulkBarMarkup();
  if (oldBar) oldBar.outerHTML = nextBar;
  else if (nextBar) list?.insertAdjacentHTML("beforeend", nextBar);
  mountBulkBars();
  placeRowSlab();
}

function renderSelectedJob() {
  const pane = document.querySelector("#inbox-reading-pane");
  if (!pane) { renderInbox(); return; }
  const sameJob = pane.dataset.jobKey === state.selectedKey;
  const note = pane.querySelector("#job-notes");
  const noteDraft = sameJob ? note?.value : null;
  const noteFocused = note === document.activeElement;
  const noteStart = noteFocused ? note.selectionStart : null;
  const noteEnd = noteFocused ? note.selectionEnd : null;
  const previousScroll = pane.scrollTop;
  const job = paneJob(state.jobs, state.entries.length, state.selectedKey);
  pane.innerHTML = detailMarkup(job);
  document.querySelector(".inbox-page")?.classList.toggle("has-route-selection", Boolean(selectedKeyFromPath()));
  pane.dataset.jobKey = state.selectedKey;
  pane.scrollTop = sameJob ? previousScroll : 0;
  const restored = pane.querySelector("#job-notes");
  if (noteDraft != null && restored) restored.value = noteDraft; // empty pane has no notes
  if (noteFocused) {
    const replacement = pane.querySelector("#job-notes");
    replacement?.focus({ preventScroll: true });
    replacement?.setSelectionRange(noteStart, noteEnd);
  }
  syncVisibleJobSelection();
  if (state.loaded && state.selectedKey) loadDescription(state.selectedKey);
  if (state.loaded && state.selectedKey) showCachedOverview(state.selectedKey);
  if (state.loaded && job) loadPeople(job);
  if (state.quickFillEnabled && (state.quickFillOpen || state.quickFillPopout)) renderQuickFill();
}

function renderPlaceholder(root, { focus = false } = {}) {
  const page = pages[root] || pages.queue;
  const isSession = root === "queue" && window.location.pathname.startsWith("/queue/session/");
  const headline = isSession ? "Application sessions start here." : page[1];
  const description = isSession ? "Choose jobs from the queue before beginning a focused session." : page[2];
  const action = isSession ? ["Return to queue", "/queue"] : [page[3], page[4]];
  routeView.innerHTML = `<section class="page-shell" aria-labelledby="page-title"><div class="empty-state"><div class="empty-mark" aria-hidden="true">${icons[root] || icons.inbox}</div><h1 id="page-title" tabindex="-1">${escapeHtml(headline)}</h1><p>${escapeHtml(description)}</p><a class="tonal-button interactive" href="${action[1]}" data-route>${escapeHtml(action[0])}</a></div></section>`;
  document.title = `${isSession ? "Session" : page[0]} · JobSeer`;
  if (focus) document.querySelector("#page-title")?.focus({ preventScroll: true });
}

function queueJobs() {
  return state.jobs.filter((job) => job.status === "queued").sort((left, right) => {
    const leftPosition = Number.isInteger(left.queue_position) ? left.queue_position : null;
    const rightPosition = Number.isInteger(right.queue_position) ? right.queue_position : null;
    if (leftPosition !== null || rightPosition !== null) {
      if (leftPosition === null) return 1;
      if (rightPosition === null) return -1;
      if (leftPosition !== rightPosition) return leftPosition - rightPosition;
    }
    const leftDeadline = left.deadline || "9999-12-31";
    const rightDeadline = right.deadline || "9999-12-31";
    return leftDeadline.localeCompare(rightDeadline) || rankingScore(right) - rankingScore(left)
      || String(left.company).localeCompare(String(right.company));
  });
}

// is the posting still open: icon plus word, never a bare dot
function postingCheckMarkup(job) {
  const check = {
    live: ["live", icons.circleCheck, "Live", "Posting is live"],
    closed: ["closed", icons.alert, "Closed", "Posting closed"],
    unknown: ["unverified", icons.alert, "Unverified", "Couldn’t verify the posting"],
  }[job.liveness_status];
  return check ? `<span class="posting-check" data-tone="${check[0]}" title="${check[3]}">${check[1]}<span>${check[2]}</span></span>` : "";
}

function queueMetaMarkup(job) {
  const dot = '<span class="row-dot" aria-hidden="true">·</span>';
  return `<p class="queue-meta"><span class="company-name"${tintAttributes(job.company)}>${escapeHtml(job.company)}</span>${job.location ? `${dot}<span>${escapeHtml(placeLabel(job.location))}</span>` : ""}<span class="queue-pay">${queuePayMarkup(job)}</span></p>`;
}

function rowActionMarkup(attr, key, icon, label, title) {
  return `<button class="icon-button interactive" type="button" ${attr}="${key}" aria-label="${escapeHtml(label)}, ${escapeHtml(title)}" title="${escapeHtml(label)}">${icons[icon]}</button>`;
}

function queueCard(job) {
  const key = escapeHtml(job.dedupe_key);
  return `<article class="queue-card" data-queue-key="${key}">
    <button class="queue-drag-handle drag-handle interactive" type="button" data-drag-handle aria-label="Reorder ${escapeHtml(job.title)}" title="Drag to reorder">${icons.grip}</button>
    <span class="queue-mark">${companyLogoMarkup(job.company)}${rowSelectMarkup("queue", job)}</span>
    <div class="queue-card-copy"><h2>${roleLinkMarkup(job.dedupe_key, job.title)}</h2>${queueMetaMarkup(job)}</div>
    <div class="queue-card-actions">${rowActionMarkup("data-queue-apply", key, "play", "Apply now", job.title)}${rowActionMarkup("data-queue-applied", key, "check", "Mark applied", job.title)}${rowActionMarkup("data-queue-remove", key, "hourglass", "Later", job.title)}${rowActionMarkup("data-queue-out", key, "close", "Remove from queue", job.title)}${moreButtonMarkup(job.title)}</div>
    ${postingCheckMarkup(job)}<span class="queue-deadline">${daysLeftMarkup(job.deadline)}</span>
  </article>`;
}

function savedJobs() {
  return state.jobs.filter((job) => job.status === "saved").sort((left, right) =>
    (left.deadline || "9999-12-31").localeCompare(right.deadline || "9999-12-31")
    || String(left.company).localeCompare(String(right.company)));
}

function savedCard(job) {
  const key = escapeHtml(job.dedupe_key);
  return `<article class="queue-card is-later" data-saved-key="${key}">
    <span class="queue-mark">${companyLogoMarkup(job.company)}</span>
    <div class="queue-card-copy"><h3>${roleLinkMarkup(job.dedupe_key, job.title)}</h3>${queueMetaMarkup(job)}</div>
    <div class="queue-card-actions">${rowActionMarkup("data-saved-queue", key, "queue", "Back to queue", job.title)}${rowActionMarkup("data-saved-out", key, "close", "Remove from Later", job.title)}${moreButtonMarkup(job.title)}</div>
    <span class="queue-deadline">${daysLeftMarkup(job.deadline)}</span>
  </article>`;
}

// the fan with a line or two, for lists with nothing left in them
function clearStateMarkup(title, detail, action = "") {
  return `<div class="clear-state">${openingFan(3, `clear:${title}`)}<h2 tabindex="-1">${title}</h2>${detail ? `<p>${detail}</p>` : ""}${action}</div>`;
}

async function queueSavedJob(key) {
  const job = state.jobs.find((item) => item.dedupe_key === key);
  if (!job || state.pending.has(key)) return;
  const previous = job.status;
  job.status = "queued";
  renderQueue();
  try {
    job.status = (await patchJob(job, "queued")).status;
    jobsWriteLanded();
    offerUndoSnackbar("Back in the queue.", [key], async () => {
      try { job.status = (await patchJob(job, previous)).status; renderQueue(); showSnackbar("Moved to Later again."); }
      catch (error) { showSnackbar(error.message || "Couldn't undo."); }
    });
  } catch (error) {
    job.status = previous;
    renderQueue();
    showSnackbar(`${error.message} Change undone.`);
  }
}

function renderQueue({ focus = false } = {}) {
  document.title = "Queue · JobSeer";
  updateQueueCount();
  const later = new URLSearchParams(window.location.search).get("show") === "saved";
  if (state.error) {
    routeView.innerHTML = errorMarkup(state.error);
  } else if (!state.loaded) {
    routeView.innerHTML = state.skeletonAt ? '<section class="page-shell"><div class="queue-skeleton skeleton"></div></section>' : "";
  } else {
    const jobs = queueJobs();
    const saved = savedJobs();
    const held = heldRowSelect();
    const fresh = state.jobs.filter((job) => (job.status || "new") === "new").length;
    const start = jobs.length ? `<button class="filled-button interactive" type="button" data-start-session ${state.sessionStarting ? 'aria-disabled="true" aria-busy="true"' : ""}>${icons.play}${state.sessionStarting ? "Checking postings…" : "Start session"}</button>` : "";
    const list = jobs.length
      ? `<div class="queue-list" aria-label="Queued jobs">${jobs.map(queueCard).join("")}</div>`
      : clearStateMarkup("Queue clear", fresh ? `${new Intl.NumberFormat().format(fresh)} new in Inbox` : "", `<a class="secondary-button interactive" href="/inbox" data-route>${icons.inbox}Open Inbox</a>`);
    const laterGroup = saved.length ? `<section class="queue-later" aria-labelledby="later-title"><h2 id="later-title" tabindex="-1">${icons.hourglass}<span>Later</span><span class="count-badge">${new Intl.NumberFormat().format(saved.length)}</span></h2><div class="saved-list">${saved.map(savedCard).join("")}</div></section>` : "";
    routeView.innerHTML = `<section class="queue-page" aria-labelledby="queue-title"><header class="queue-heading"><h1 class="visually-hidden" id="queue-title" tabindex="-1">Queue</h1>${start}</header>${list}${laterGroup}</section>`;
    syncRowSelection("queue");
    if (held && !focus) focusRowSelect("queue", held);
  }
  if (focus) {
    const target = (later && document.querySelector("#later-title")) || document.querySelector("#queue-title");
    target?.focus({ preventScroll: !later });
    if (later) target?.scrollIntoView({ block: "start" });
  }
  queuePayObserver?.disconnect();
  if (state.loaded && !state.error && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const key = entry.target.dataset.queueKey || entry.target.dataset.savedKey;
        const job = state.jobs.find((item) => item.dedupe_key === key);
        if (job && !job.pay && !state.descriptions.has(key)) void loadDescription(key);
      }
    }, { rootMargin: "180px" });
    queuePayObserver = observer;
    document.querySelectorAll(".queue-card").forEach((card) => observer.observe(card));
  }
}

function statusMarkup(status) {
  const symbols = {
    applying: "↗", applied: "✓", interviewing: "◉", offer: "★", rejected: "×",
    queued: "→", saved: "+", archived: "—", new: "•",
  };
  return `<span class="status-word status-${escapeHtml(status)}"><span aria-hidden="true">${symbols[status] || "•"}</span>${escapeHtml(statusLabel(status))}</span>`;
}

const statusOptions = ["new", "saved", "queued", "applying", "applied", "interviewing", "offer", "rejected", "archived"];

function moreButtonMarkup(name) {
  return `<button class="icon-button interactive more-button" type="button" data-menu-trigger aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${escapeHtml(name)}" aria-keyshortcuts="Shift+F10">${icons.more}</button>`;
}

function statusSelectMarkup(job, attribute) {
  const options = statusOptions;
  return `<label class="status-editor"><span class="visually-hidden">Change status for ${escapeHtml(job.title)}</span><select ${attribute}="${escapeHtml(job.dedupe_key)}" aria-label="Change status for ${escapeHtml(job.title)}" ${state.statusSaving.has(job.dedupe_key) ? "disabled" : ""}>${options.map((status) => `<option value="${status}" ${status === job.status ? "selected" : ""}>${escapeHtml(statusLabel(status))}</option>`).join("")}</select></label>`;
}

// --- tracker ---

const TRACKER_DISPLAY_KEY = "jobseer.trackerDisplay";
const TRACKER_VIEWS = [["list", "List", "list"], ["board", "Board", "tracker"], ["calendar", "Calendar", "calendar"]];
const LIST_LANES = ["offer", "interviewing", "applying", "applied", "no_reply", "rejected"];
const BOARD_LANES = ["applying", "applied", "interviewing", "offer", "no_reply", "rejected"];
// busy lanes go compact on auto
const BUSY_LANES = new Set(["applied", "no_reply", "rejected"]);
const MOVE_STATUSES = ["applied", "interviewing", "offer", "rejected"];
const laneIcons = { applying: "play", applied: "send", interviewing: "users", offer: "star", no_reply: "mailX", rejected: "close" };
const trackerSorts = [["last_activity", "Last activity"], ["applied", "Date applied"], ["company", "Company"], ["manual", "Manual"]];
const CALENDAR_KINDS = [["interview", "Interviews"], ["reminder", "Follow-ups"], ["deadline", "Closing dates"]];
const HOUR = 64;

function trackerDisplay() {
  if (!state.trackerDisplay) {
    let raw = null;
    try { raw = localStorage.getItem(TRACKER_DISPLAY_KEY); } catch { /* storage is optional */ }
    state.trackerDisplay = readDisplay(raw);
  }
  return state.trackerDisplay;
}

function saveTrackerDisplay(change) {
  state.trackerDisplay = { ...trackerDisplay(), ...change };
  try { localStorage.setItem(TRACKER_DISPLAY_KEY, JSON.stringify(state.trackerDisplay)); } catch { /* storage is optional */ }
}

function parseTrackerUrl() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view");
  const sort = params.get("sort");
  state.trackerView = TRACKER_VIEWS.some(([value]) => value === view) ? view : "list";
  state.trackerStatus = LANES.includes(params.get("status")) ? params.get("status") : "all";
  state.trackerSort = trackerSorts.some(([value]) => value === sort) ? sort : "last_activity";
  state.trackerQuery = params.get("q") || "";
}

function syncTrackerUrl({ replace = false } = {}) {
  const params = new URLSearchParams();
  if (state.trackerView !== "list") params.set("view", state.trackerView);
  if (state.trackerStatus !== "all") params.set("status", state.trackerStatus);
  if (state.trackerSort !== "last_activity") params.set("sort", state.trackerSort);
  if (state.trackerQuery) params.set("q", state.trackerQuery);
  history[replace ? "replaceState" : "pushState"]({}, "", `/tracker${params.size ? `?${params}` : ""}`);
}

function trackerLane(job) {
  return laneOf(job, { quietDays: trackerDisplay().quietDays });
}

function trackerApplications() {
  const parsed = parseQuery(state.trackerQuery);
  const applications = [...(state.trackerData?.applications || [])].filter((job) =>
    (state.trackerStatus === "all" || trackerLane(job) === state.trackerStatus)
    && (isEmptyQuery(parsed) || scoreRow(parsed, job) !== null)
  );
  applications.sort(trackerCompare(state.trackerSort));
  return applications;
}

function jobReminders(key) {
  return (state.trackerData?.reminders || []).filter((item) => item.dedupe_key === key);
}

// an unanswered follow-up tints the day count
function followUpDue(key) {
  const now = Date.now();
  return jobReminders(key).some((item) => item.kind === "follow_up" && item.status === "pending" && new Date(item.due_at) <= now);
}

function nextInterview(key) {
  const now = Date.now();
  return (state.trackerData?.interviews || []).find((item) => item.dedupe_key === key && !item.cancelled_at && new Date(item.ends_at || item.starts_at) >= now) || null;
}

function shortDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  const year = date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" };
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...year }).format(date);
}

function clockTime(value) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

// 2:00 – 2:45 PM, not PM twice
function clockRange(start, end) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).formatRange(new Date(start), new Date(end));
}

// this week reads as a weekday, later as a date
function soonLabel(value) {
  const date = new Date(value);
  const days = daysBetween(Date.now(), date);
  const minute = date.getMinutes() ? { minute: "2-digit" } : {};
  if (days >= 0 && days < 6) return new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", ...minute }).format(date);
  return shortDate(date);
}

function timeHint(at) {
  const days = daysBetween(Date.now(), at);
  return new Intl.DateTimeFormat(undefined, { ...(days === 0 ? {} : { weekday: "short" }), hour: "numeric", minute: "2-digit" }).format(at);
}

function firstLine(text) {
  return String(text || "").split("\n").map((line) => line.trim()).find(Boolean) || "";
}

function laneTitle(lane, count) {
  return `${icons[laneIcons[lane]]}<span class="lane-label">${LANE_LABELS[lane]}</span><span class="lane-count">${new Intl.NumberFormat().format(count)}</span>`;
}

// --- toolbar ---

function trackerToolbarMarkup() {
  const view = state.trackerView;
  const tabs = TRACKER_VIEWS.map(([value, label, icon]) => `<button class="view-tab interactive" type="button" data-tracker-view="${value}" aria-pressed="${view === value}" aria-label="${label}" title="${label}">${icons[icon]}</button>`).join("");
  const tool = (attr, icon, label, extra = "") => `<button class="icon-button interactive" type="button" ${attr} aria-label="${label}" title="${label}"${extra}>${icons[icon]}</button>`;
  const menu = ' aria-haspopup="menu" aria-expanded="false"';
  if (view === "calendar") {
    const shown = weekStart(state.trackerWeek || Date.now()).getTime() === weekStart(Date.now()).getTime();
    const filtered = state.calendarHidden.size > 0;
    return `<div class="tracker-bar"><div class="view-tabs" role="group" aria-label="View">${tabs}</div><h2 class="calendar-title" id="calendar-title" aria-live="polite">${escapeHtml(calendarTitle())}</h2>
      <div class="tracker-tools"><button class="secondary-button interactive" type="button" data-calendar-today${shown ? ' aria-disabled="true"' : ""}>Today</button>${tool('data-calendar-step="-1"', "chevronLeft", "Previous week")}${tool('data-calendar-step="1"', "chevronRight", "Next week")}<span class="tool-gap" aria-hidden="true"></span>${tool(`data-tracker-filter${filtered ? ' data-on=""' : ""}`, "filter", "Filter", menu)}<a class="icon-button interactive" href="/api/v1/interviews.ics" aria-label="Export interviews" title="Export interviews">${icons.download}</a></div></div>`;
  }
  const searching = state.trackerSearchOpen || Boolean(state.trackerQuery);
  const filtered = state.trackerStatus !== "all";
  const order = view === "list"
    ? tool("data-tracker-sort-menu", "sort", "Sort", menu)
    : tool("data-tracker-display", "sliders", "Display", ' aria-haspopup="dialog" aria-expanded="false" aria-controls="tracker-display"');
  const search = searching ? `<label class="tracker-search"><input id="tracker-search" type="search" placeholder="Search applications" value="${escapeHtml(state.trackerQuery)}" aria-label="Search applications" autocomplete="off"></label>` : "";
  return `<div class="tracker-bar"><div class="view-tabs" role="group" aria-label="View">${tabs}</div>${search}
    <div class="tracker-tools">${tool("data-tracker-search", "search", "Search", ` aria-pressed="${searching}"`)}${tool(`data-tracker-filter${filtered ? ' data-on=""' : ""}`, "filter", filtered ? `Filter, ${LANE_LABELS[state.trackerStatus]}` : "Filter", menu)}${order}${tool("data-export-tracker", "download", "Export CSV")}</div></div>`;
}

function trackerFilterItems() {
  if (state.trackerView === "calendar") {
    return CALENDAR_KINDS.map(([kind, label]) => ({
      label, checked: !state.calendarHidden.has(kind),
      run: () => { if (!state.calendarHidden.delete(kind)) state.calendarHidden.add(kind); renderTracker(); },
    }));
  }
  const counts = new Map();
  for (const job of state.trackerData?.applications || []) counts.set(trackerLane(job), (counts.get(trackerLane(job)) || 0) + 1);
  const total = state.trackerData?.applications?.length || 0;
  return [["all", "All", total], ...LIST_LANES.map((lane) => [lane, LANE_LABELS[lane], counts.get(lane) || 0])].map(([value, label, count], index) => ({
    label, hint: new Intl.NumberFormat().format(count), checked: state.trackerStatus === value, divider: index === 1,
    run: () => { state.trackerStatus = value; syncTrackerUrl(); renderTracker(); },
  }));
}

function trackerSortItems() {
  return trackerSorts.map(([value, label]) => ({
    label, checked: state.trackerSort === value,
    run: () => { state.trackerSort = value; syncTrackerUrl(); renderTracker(); },
  }));
}

// --- list ---

function appliedCellMarkup(job) {
  if (!job.applied_at) return "";
  const due = followUpDue(job.dedupe_key);
  return `<time datetime="${escapeHtml(job.applied_at)}">${escapeHtml(shortDate(job.applied_at))}</time>${dayCountMarkup(job.status, job.applied_at)}${due ? '<span class="visually-hidden">, follow-up due</span>' : ""}`;
}

function trackerRowMarkup(job) {
  const key = escapeHtml(job.dedupe_key);
  const due = job.applied_at && followUpDue(job.dedupe_key);
  return `<tr class="tracker-row" data-tracker-key="${key}">
    <td class="role-cell"><div class="role-line"><span class="tracker-mark">${companyLogoMarkup(job.company)}${rowSelectMarkup("tracker", job)}</span><span class="role-copy">${roleLinkMarkup(job.dedupe_key, job.title)}<span class="company-name"${tintAttributes(job.company)}>${escapeHtml(job.company)}</span></span></div></td>
    <td class="applied-cell${due ? " is-due" : ""}">${appliedCellMarkup(job)}</td>
    <td class="next-cell"><input class="next-step-input" type="text" maxlength="1000" value="${escapeHtml(job.next_step || "")}" placeholder="Add next step" aria-label="Next step for ${escapeHtml(job.title)}" data-next-step="${key}"></td>
    <td class="row-menu-cell">${moreButtonMarkup(job.title)}</td>
  </tr>`;
}

function trackerListMarkup(applications) {
  const display = trackerDisplay();
  const lanes = lanesFor(applications, { quietDays: display.quietDays });
  const groups = LIST_LANES.filter((lane) => lanes.get(lane).length).map((lane) => {
    const jobs = lanes.get(lane);
    // a filter to one lane shows it open
    const pinned = state.trackerStatus === lane;
    const open = pinned || !display.fold.includes(lane);
    const head = pinned
      ? `<span class="lane-toggle">${laneTitle(lane, jobs.length)}</span>`
      : `<button class="lane-toggle interactive" type="button" data-tracker-fold="${lane}" aria-expanded="${open}">${icons.chevronDown}${laneTitle(lane, jobs.length)}</button>`;
    return `<tbody class="lane-group" data-lane="${lane}"><tr class="lane-row"><th colspan="4" scope="rowgroup">${head}</th></tr>${open ? jobs.map(trackerRowMarkup).join("") : ""}</tbody>`;
  }).join("");
  return `<table class="tracker-list"><thead><tr><th class="role-head"><label class="row-select select-all"><input type="checkbox" data-row-select-all="tracker" aria-label="Select all shown applications"><span class="row-select-box" aria-hidden="true"></span></label>Role</th><th>Applied</th><th>Next step</th><th><span class="visually-hidden">Actions</span></th></tr></thead>${groups}</table>`;
}

// --- agenda ---

function agendaItemMarkup(item) {
  if (item.kind === "interview") {
    const interview = item.interview;
    const detail = [firstLine(interview.notes), interview.location].filter(Boolean).join(" · ");
    return `<li class="agenda-item is-interview" data-interview-id="${interview.id}">
      <span class="agenda-icon"${tintAttributes(interview.company)} aria-hidden="true">${icons.calendar}</span>
      <span class="agenda-copy"><a class="agenda-title" href="${escapeHtml(jobHref(interview.dedupe_key))}" data-route>${escapeHtml(interview.company)}</a>${detail ? `<span class="agenda-detail">${escapeHtml(detail)}</span>` : ""}</span>
      <time class="agenda-when" datetime="${escapeHtml(interview.starts_at)}">${escapeHtml(clockTime(interview.starts_at))}</time>
      ${moreButtonMarkup(`${interview.company} interview`)}
    </li>`;
  }
  const reminder = item.reminder;
  const title = reminderTitle(reminder);
  const job = trackedJob(reminder.dedupe_key);
  const quiet = reminder.kind === "follow_up" && job?.applied_at ? daysBetween(job.applied_at) : null;
  const detail = quiet !== null ? `No reply in ${countLabel(quiet, "day")}` : reminder.kind === "follow_up" ? reminder.title : reminder.company;
  return `<li class="agenda-item${item.overdue ? " is-overdue" : ""}" data-reminder-id="${reminder.id}">
    <button class="agenda-check interactive" type="button" data-reminder-done="${reminder.id}" aria-label="Done, ${escapeHtml(title)}" title="Done">${icons.check}</button>
    <span class="agenda-copy"><a class="agenda-title" href="${escapeHtml(jobHref(reminder.dedupe_key))}" data-route>${escapeHtml(title)}</a><span class="agenda-detail">${escapeHtml(detail)}</span></span>
    ${item.overdue ? `<time class="agenda-when" datetime="${escapeHtml(reminder.due_at)}">${escapeHtml(shortDate(reminder.due_at))}</time>` : ""}
    <button class="icon-button agenda-snooze interactive" type="button" data-reminder-snooze="${reminder.id}" aria-haspopup="menu" aria-expanded="false" aria-label="Snooze, ${escapeHtml(title)}" title="Snooze">${icons.alarm}</button>
  </li>`;
}

function agendaMarkup() {
  const data = state.trackerData || {};
  const days = agendaDays(data.reminders || [], data.interviews || []);
  const body = days.length
    ? days.map((day) => `<section class="agenda-day${day.offset === 0 ? " is-today" : ""}" aria-labelledby="agenda-day-${day.key}"><h3 id="agenda-day-${day.key}">${escapeHtml(dayLabel(day.day))}</h3><ul>${day.items.map(agendaItemMarkup).join("")}</ul></section>`).join("")
    : '<p class="agenda-clear">Nothing due</p>';
  return `<aside class="agenda" aria-labelledby="agenda-title"><h2 class="visually-hidden" id="agenda-title" tabindex="-1">Agenda</h2><button class="icon-button agenda-add interactive" type="button" data-agenda-add aria-haspopup="menu" aria-expanded="false" aria-label="Add to agenda" title="Add">${icons.plus}</button>${body}</aside>`;
}

// --- board ---

function cardMarkup(job, compact, display) {
  const key = escapeHtml(job.dedupe_key);
  const age = display.fade && BUSY_LANES.has(trackerLane(job)) ? ageStep(job, { quietDays: display.quietDays }) : 0;
  const mark = `<span class="card-mark">${companyLogoMarkup(job.company)}${rowSelectMarkup("tracker", job)}</span>`;
  const tools = `<span class="card-tools"><button class="board-drag-handle drag-handle interactive" type="button" data-drag-handle aria-label="Move ${escapeHtml(job.title)}" title="Drag to move">${icons.grip}</button>${moreButtonMarkup(job.title)}</span>`;
  if (compact) {
    return `<article class="board-card is-compact" data-tracker-key="${key}" data-age="${age}">${mark}<span class="card-title">${roleLinkMarkup(job.dedupe_key, job.title)}</span><span class="card-day">${dayCountMarkup(job.status, job.applied_at)}</span>${tools}</article>`;
  }
  const interview = nextInterview(job.dedupe_key);
  const due = trackerLane(job) === "offer" ? jobReminders(job.dedupe_key).find((item) => item.status !== "done") : null;
  const when = interview ? `<span class="card-when">${icons.alarm}<time datetime="${escapeHtml(interview.starts_at)}">${escapeHtml(soonLabel(interview.starts_at))}</time></span>` : "";
  const foot = due ? daysLeftMarkup(due.snoozed_until || due.due_at) : `${dayCountMarkup(job.status, job.applied_at)}${when}`;
  return `<article class="board-card" data-tracker-key="${key}" data-age="${age}">
    <div class="card-company">${mark}<span class="company-name"${tintAttributes(job.company)}>${escapeHtml(job.company)}</span></div>
    <h3 class="card-title">${roleLinkMarkup(job.dedupe_key, job.title)}</h3>${foot ? `<div class="card-meta">${foot}</div>` : ""}${tools}
  </article>`;
}

// stack id -> its keys, so one box can pick the lot
const stackKeys = new Map();

function stackMarkup(stack, id, compact, display) {
  const open = state.trackerStacks.has(id);
  stackKeys.set(id, stack.jobs.map((job) => job.dedupe_key));
  const newest = Math.min(...stack.jobs.map((job) => dayCount(job.status, job.applied_at) ?? Infinity));
  const day = Number.isFinite(newest) ? `<span class="card-day"><span class="day-count" aria-hidden="true">Day ${new Intl.NumberFormat().format(newest)}</span></span>` : "";
  const head = `<button class="stack-row interactive${open ? " is-open" : ""}" type="button" data-tracker-stack="${escapeHtml(id)}" aria-expanded="${open}">${open ? "" : '<span class="stack-sheets" aria-hidden="true"></span>'}<span class="card-mark">${companyLogoMarkup(stack.company)}</span><span class="stack-label">${new Intl.NumberFormat().format(stack.jobs.length)} ${escapeHtml(stack.company)} roles</span>${open ? icons.chevronDown : day}</button>`;
  if (open) return head + stack.jobs.map((job) => cardMarkup(job, compact, display)).join("");
  const label = `Select ${new Intl.NumberFormat().format(stack.jobs.length)} ${stack.company} roles`;
  return `<div class="stack-wrap">${head}<label class="row-select stack-select"><input type="checkbox" data-stack-select="${escapeHtml(id)}" aria-label="${escapeHtml(label)}" tabindex="-1"><span class="row-select-box" aria-hidden="true"></span></label></div>`;
}

function selectStack(id) {
  const keys = stackKeys.get(id) || [];
  state.trackerStacks.add(id);
  renderTracker();
  setRowSelection("tracker", new Set([...state.rowSelection.tracker.keys, ...keys]), keys[0]);
  anchorRows("tracker", keys[0]);
}

function weekGroupsMarkup(lane, jobs, compact, display) {
  return weekGroups(jobs).map((group, index) => {
    const id = `${lane}:${group.key}`;
    const open = state.trackerWeeks.has(id) ? state.trackerWeeks.get(id) : index < 2;
    const items = display.stack ? stackByCompany(group.jobs) : group.jobs.map((job) => ({ type: "job", job }));
    const cards = open ? items.map((item) => item.type === "stack" ? stackMarkup(item, `${id}:${normalizeCompany(item.company)}`, compact, display) : cardMarkup(item.job, compact, display)).join("") : "";
    return `<section class="week-group" aria-labelledby="week-${escapeHtml(id.replace(":", "-"))}"><h3 class="week-head" id="week-${escapeHtml(id.replace(":", "-"))}"><button class="week-toggle interactive" type="button" data-tracker-week="${escapeHtml(id)}" aria-expanded="${open}">${icons.chevronDown}<span>${escapeHtml(group.label)}</span><span class="lane-count">${new Intl.NumberFormat().format(group.jobs.length)}</span></button></h3><div class="board-list"${open ? "" : " hidden"}>${cards}</div></section>`;
  }).join("");
}

function boardLaneMarkup(lane, jobs, display) {
  const status = lane === "no_reply" ? "applied" : lane;
  const count = new Intl.NumberFormat().format(jobs.length);
  const pinned = state.trackerStatus === lane;
  // empty lanes fold so they still take drops
  if (!pinned && (display.fold.includes(lane) || (!jobs.length && !display.emptyLanes))) {
    const strip = display.fold.includes(lane)
      ? `<button class="lane-strip interactive" type="button" data-tracker-fold="${lane}" aria-expanded="false" aria-label="${LANE_LABELS[lane]}, ${count}" title="Unfold">${laneTitle(lane, jobs.length)}</button>`
      : `<h2 class="lane-strip" aria-label="${LANE_LABELS[lane]}, ${count}">${laneTitle(lane, jobs.length)}</h2>`;
    return `<section class="board-lane is-folded" data-lane="${lane}" data-board-status="${status}" data-sorted="date">${strip}<div class="board-list"></div></section>`;
  }
  const compact = display.density === "compact" || (display.density === "auto" && BUSY_LANES.has(lane));
  const grouped = display.subgroup === "week" && BUSY_LANES.has(lane) && jobs.length > 0;
  const body = grouped ? weekGroupsMarkup(lane, jobs, compact, display) : `<div class="board-list">${jobs.map((job) => cardMarkup(job, compact, display)).join("")}</div>`;
  return `<section class="board-lane${compact ? " is-compact" : ""}" data-lane="${lane}" data-board-status="${status}" data-sorted="${grouped || lane === "no_reply" ? "date" : "order"}" aria-labelledby="lane-${lane}"><h2 class="lane-head" id="lane-${lane}">${pinned ? `<span class="lane-toggle">${laneTitle(lane, jobs.length)}</span>` : `<button class="lane-toggle interactive" type="button" data-tracker-fold="${lane}" aria-expanded="true" title="Fold">${laneTitle(lane, jobs.length)}</button>`}</h2><div class="lane-body">${body}</div></section>`;
}

function trackerBoardMarkup(applications) {
  const display = trackerDisplay();
  const lanes = lanesFor(applications, { quietDays: display.quietDays });
  return `<div class="tracker-board">${BOARD_LANES.map((lane) => boardLaneMarkup(lane, lanes.get(lane), display)).join("")}</div>`;
}

// --- display options ---

let displayPanel = null;

function displayPanelMarkup() {
  const display = trackerDisplay();
  const select = (name, options, value) => `<select data-display="${name}">${options.map(([option, label]) => `<option value="${option}"${String(option) === String(value) ? " selected" : ""}>${label}</option>`).join("")}</select>`;
  const toggle = (name, label, on) => `<label class="display-switch"><span>${label}</span><input type="checkbox" role="switch" data-display="${name}"${on ? " checked" : ""}></label>`;
  const densities = [["roomy", "Roomy"], ["auto", "Auto"], ["compact", "Compact"]];
  return `<form class="display-form" aria-label="Display">
    <label class="display-row"><span>Sub-group</span>${select("subgroup", [["week", "Week applied"], ["none", "None"]], display.subgroup)}</label>
    <label class="display-row"><span>Order</span>${select("sort", trackerSorts, state.trackerSort)}</label>
    <fieldset class="display-row"><legend>Density</legend><span class="segmented">${densities.map(([value, label]) => `<label><input type="radio" name="density" value="${value}" data-display="density"${display.density === value ? " checked" : ""}><span>${label}</span></label>`).join("")}</span></fieldset>
    <div class="display-switches">${toggle("stack", "Stack same company", display.stack)}${toggle("fade", "Fade as they wait", display.fade)}${toggle("foldEmpty", "Fold empty lanes", !display.emptyLanes)}</div>
    <fieldset class="display-row is-stacked"><legend>Fold</legend><span class="fold-chips">${BOARD_LANES.map((lane) => `<label class="fold-chip"><input type="checkbox" data-display="fold" value="${lane}"${display.fold.includes(lane) ? " checked" : ""}><span>${LANE_LABELS[lane]}</span></label>`).join("")}</span></fieldset>
    <label class="display-row"><span>No reply after</span>${select("quietDays", [14, 21, 30, 45, 60].map((days) => [days, countLabel(days, "day")]), display.quietDays)}</label>
  </form>`;
}

function toggleDisplayPanel(trigger, byKeyboard = true) {
  if (!displayPanel) {
    displayPanel = document.createElement("div");
    displayPanel.className = "display-panel";
    displayPanel.id = "tracker-display";
    displayPanel.popover = "auto";
    displayPanel.addEventListener("change", (event) => changeDisplay(event.target));
    displayPanel.addEventListener("toggle", (event) => {
      document.querySelector("[data-tracker-display]")?.setAttribute("aria-expanded", String(event.newState === "open"));
    });
    document.body.append(displayPanel);
  }
  if (displayPanel.matches(":popover-open")) { displayPanel.hidePopover(); return; }
  displayPanel.innerHTML = displayPanelMarkup();
  displayPanel.showPopover();
  const box = trigger.getBoundingClientRect();
  const left = Math.max(8, Math.min(box.right - displayPanel.offsetWidth, window.innerWidth - displayPanel.offsetWidth - 8));
  displayPanel.style.left = `${left}px`;
  displayPanel.style.top = `${box.bottom + 6}px`;
  // a click lands on the panel, not a ringed control
  if (byKeyboard) displayPanel.querySelector("select, input")?.focus();
  else { displayPanel.tabIndex = -1; displayPanel.focus({ preventScroll: true }); }
}

function changeDisplay(control) {
  const name = control.dataset.display;
  if (!name) return;
  if (name === "sort") { state.trackerSort = control.value; syncTrackerUrl(); }
  else if (name === "fold") saveTrackerDisplay({ fold: [...displayPanel.querySelectorAll('[data-display="fold"]:checked')].map((box) => box.value) });
  else if (name === "foldEmpty") saveTrackerDisplay({ emptyLanes: !control.checked });
  else if (name === "quietDays") saveTrackerDisplay({ quietDays: Number(control.value) });
  else if (control.type === "checkbox") saveTrackerDisplay({ [name]: control.checked });
  else saveTrackerDisplay({ [name]: control.value });
  renderTracker();
}

// lanes fold from the board and the list alike
function toggleFold(lane) {
  const fold = trackerDisplay().fold;
  saveTrackerDisplay({ fold: fold.includes(lane) ? fold.filter((item) => item !== lane) : [...fold, lane] });
  renderTracker();
}

// --- calendar ---

function calendarTitle() {
  const days = weekDays(state.trackerWeek || Date.now());
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(days[3]);
}

// everything dated this week, overdue follow-ups land on today
function calendarEvents(days) {
  const first = days[0];
  const end = new Date(days[6]);
  end.setDate(end.getDate() + 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const inWeek = (date) => date >= first && date < end;
  const dayKey = (date) => days.findIndex((day) => daysBetween(day, date) === 0);
  const allDay = days.map(() => []);
  const timed = days.map(() => []);
  if (!state.calendarHidden.has("interview")) {
    for (const interview of state.trackerData?.interviews || []) {
      const start = new Date(interview.starts_at);
      if (interview.cancelled_at || !inWeek(start)) continue;
      timed[dayKey(start)].push({ start, end: interview.ends_at ? new Date(interview.ends_at) : null, interview });
    }
  }
  if (!state.calendarHidden.has("reminder")) {
    for (const reminder of state.trackerData?.reminders || []) {
      const due = new Date(reminder.status === "snoozed" && reminder.snoozed_until ? reminder.snoozed_until : reminder.due_at);
      const at = due < today ? today : due;
      if (inWeek(at)) allDay[dayKey(at)].push({ kind: "reminder", reminder, overdue: due < today });
    }
  }
  if (!state.calendarHidden.has("deadline")) {
    for (const job of state.jobs) {
      if (!["saved", "queued"].includes(job.status) || !job.deadline) continue;
      const [year, month, date] = String(job.deadline).split("-").map(Number);
      const at = new Date(year, month - 1, date);
      if (inWeek(at)) allDay[dayKey(at)].push({ kind: "deadline", job });
    }
  }
  return { allDay, timed };
}

function calendarChipMarkup(chip) {
  if (chip.kind === "deadline") {
    return `<a class="calendar-chip is-deadline interactive" href="${escapeHtml(jobHref(chip.job.dedupe_key))}" data-route title="${escapeHtml(`${chip.job.title}, ${chip.job.company}`)}">${icons.clock}<span>${escapeHtml(chip.job.company)} closes</span></a>`;
  }
  const reminder = chip.reminder;
  return `<button class="calendar-chip interactive${chip.overdue ? " is-overdue" : ""}" type="button" data-reminder-id="${reminder.id}" data-calendar-reminder="${reminder.id}" data-menu-trigger${tintAttributes(reminder.company)} aria-haspopup="menu" aria-expanded="false" title="${escapeHtml(reminderTitle(reminder))}">${icons.alarm}<span>${escapeHtml(reminder.company)}</span></button>`;
}

function calendarEventMarkup(entry, now) {
  const { interview } = entry.event;
  const start = new Date(interview.starts_at);
  const end = interview.ends_at ? new Date(interview.ends_at) : null;
  const time = end ? clockRange(start, end) : clockTime(start);
  const past = (end || start) < now;
  const detail = firstLine(interview.notes) || interview.location;
  return `<button class="calendar-event interactive${past ? " is-past" : ""}${entry.height < 40 ? " is-short" : ""}" type="button" data-interview-id="${interview.id}" data-menu-trigger aria-haspopup="menu" aria-expanded="false" data-top="${entry.top}" data-height="${entry.height}" data-column="${entry.column}" data-columns="${entry.columns}"${tintAttributes(interview.company)} aria-label="${escapeHtml(`${interview.company} interview, ${time}${detail ? `, ${detail}` : ""}`)}"><span class="event-title">${escapeHtml(interview.company)}${detail ? ` <span class="event-detail">${escapeHtml(detail)}</span>` : ""}</span><span class="event-time">${escapeHtml(time)}</span></button>`;
}

function calendarMarkup() {
  const days = weekDays(state.trackerWeek || Date.now());
  const now = new Date();
  const { allDay, timed } = calendarEvents(days);
  const range = hourRange(timed.flat().map((event) => ({ start: event.start, end: event.end })), { from: 8, to: 18 });
  const todayIndex = days.findIndex((day) => daysBetween(day, now) === 0);
  // a phone shows one day at a time under a strip of the week
  const pick = state.calendarDay ?? Math.max(todayIndex, 0);
  const picked = (index) => (index === pick ? " is-picked" : "");
  const strip = days.map((day, index) => {
    const busy = allDay[index].length + timed[index].length > 0;
    return `<button class="strip-day interactive${index === todayIndex ? " is-today" : ""}" type="button" data-calendar-day="${index}" aria-pressed="${index === pick}" aria-label="${escapeHtml(new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(day))}"><span>${escapeHtml(new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(day))}</span><strong>${day.getDate()}</strong><span class="strip-dot${busy ? " is-busy" : ""}"></span></button>`;
  }).join("");
  const head = days.map((day, index) => `<div class="calendar-day-head${index === todayIndex ? " is-today" : ""}${index > 4 ? " is-weekend" : ""}"><span>${escapeHtml(new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(day))}</span><strong>${day.getDate()}</strong></div>`).join("");
  warmTints([...allDay.flat().map((chip) => chip.kind === "deadline" ? chip.job.company : chip.reminder.company), ...timed.flat().map((event) => event.interview.company)]);
  const crowded = allDay.some((list) => list.length > 3);
  const open = crowded && state.calendarAllDayOpen;
  const chips = allDay.map((list, index) => {
    const shown = crowded && !open && list.length > 3 ? list.slice(0, 2) : list;
    const more = shown.length < list.length ? `<button class="calendar-more interactive" type="button" data-calendar-more aria-expanded="false">${new Intl.NumberFormat().format(list.length - shown.length)} more</button>` : "";
    return `<div class="calendar-all-day-cell${index > 4 ? " is-weekend" : ""}${picked(index)}">${shown.map(calendarChipMarkup).join("")}${more}</div>`;
  }).join("");
  const fold = open ? `<button class="calendar-fold icon-button interactive" type="button" data-calendar-more aria-expanded="true" aria-label="Show fewer" title="Show fewer">${icons.chevronDown}</button>` : "";
  const hours = Array.from({ length: range.to - range.from - 1 }, (_, index) => {
    const hour = range.from + index + 1;
    const label = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(new Date(2000, 0, 1, hour));
    return `<span class="calendar-hour" data-top="${(index + 1) * 60}">${escapeHtml(label)}</span>`;
  }).join("");
  const minutes = (now.getHours() - range.from) * 60 + now.getMinutes();
  const nowLine = todayIndex >= 0 && minutes >= 0 && minutes <= (range.to - range.from) * 60;
  const columns = timed.map((events, index) => `<div class="calendar-column${index > 4 ? " is-weekend" : ""}${index === todayIndex ? " is-today" : ""}${picked(index)}">${layoutDay(events, { from: range.from }).map((entry) => calendarEventMarkup(entry, now)).join("")}${index === todayIndex && nowLine ? `<span class="now-line" data-top="${minutes}" aria-hidden="true"></span>` : ""}</div>`).join("");
  const badge = nowLine ? `<span class="now-badge" data-top="${minutes}" aria-hidden="true">${escapeHtml(clockTime(now).replace(/\s?[AP]M$/i, ""))}</span>` : "";
  return `<div class="tracker-calendar" aria-labelledby="calendar-title">
    <div class="calendar-strip" role="group" aria-label="Day">${strip}</div>
    <div class="calendar-head"><span class="calendar-gutter"></span>${head}</div>
    <div class="calendar-all-day"><span class="calendar-gutter"><span class="visually-hidden">All day</span>${fold}</span>${chips}</div>
    <div class="calendar-grid" data-hours="${range.to - range.from}"><div class="calendar-gutter">${hours}${badge}</div>${columns}</div>
  </div>`;
}

// csp keeps positions out of the markup
function placeCalendar() {
  for (const node of routeView.querySelectorAll(".tracker-calendar [data-top]")) {
    node.style.setProperty("--top", `${(Number(node.dataset.top) / 60) * HOUR}px`);
    if (node.dataset.height) node.style.setProperty("--height", `${(Number(node.dataset.height) / 60) * HOUR}px`);
    if (node.dataset.columns) {
      node.style.setProperty("--column", node.dataset.column);
      node.style.setProperty("--columns", node.dataset.columns);
    }
  }
  const grid = routeView.querySelector(".calendar-grid");
  grid?.style.setProperty("--grid-height", `${Number(grid.dataset.hours) * HOUR}px`);
}

let calendarClock = 0;

function tickCalendar() {
  clearInterval(calendarClock);
  calendarClock = 0;
  if (routeRoot() !== "tracker" || state.trackerView !== "calendar") return;
  calendarClock = setInterval(() => {
    if (routeRoot() !== "tracker" || state.trackerView !== "calendar") { clearInterval(calendarClock); calendarClock = 0; return; }
    if (!routeView.contains(document.activeElement) || document.activeElement === routeView) renderTracker();
  }, 60000);
}

function stepCalendar(step) {
  const anchor = new Date(state.trackerWeek || Date.now());
  if (step) anchor.setDate(anchor.getDate() + step * 7);
  state.trackerWeek = step ? anchor.getTime() : null;
  if (!step) state.calendarDay = null;
  renderTracker();
}

// --- page ---

function trackerEmptyMarkup(applications) {
  if (!state.trackerData.applications.length) {
    return clearStateMarkup("No applications yet", "Mark a job applied and it shows up here.", `<a class="secondary-button interactive" href="/queue" data-route>${icons.queue}Open Queue</a>`);
  }
  if (!applications.length) {
    return clearStateMarkup("Nothing matches", "", '<button class="secondary-button interactive" type="button" data-tracker-clear>Clear filters</button>');
  }
  return "";
}

function trackerMarkup() {
  const view = state.trackerView;
  const applications = view === "calendar" ? [] : trackerApplications();
  const empty = view === "calendar" ? "" : trackerEmptyMarkup(applications);
  const body = view === "calendar" ? calendarMarkup() : empty || (view === "board" ? trackerBoardMarkup(applications) : trackerListMarkup(applications));
  const agenda = view === "list" ? agendaMarkup() : "";
  return `<section class="tracker-page" data-view="${view}" aria-labelledby="tracker-title"><h1 class="visually-hidden" id="tracker-title" tabindex="-1">Tracker</h1><div class="tracker-main">${trackerToolbarMarkup()}${body}</div>${agenda}</section>`;
}

// controls that survive a rerender
const TRACKER_FOCUS = ["data-calendar-day", "data-calendar-more", "data-tracker-view", "data-tracker-fold", "data-tracker-week", "data-tracker-stack", "data-reminder-snooze", "data-calendar-step", "data-calendar-reminder", "data-interview-id"];

function heldTrackerFocus() {
  const active = document.activeElement;
  if (!active || active === routeView || !routeView.contains(active)) return "";
  if (active.id) return `#${CSS.escape(active.id)}`;
  for (const name of ["data-tracker-filter", "data-tracker-sort-menu", "data-tracker-display", "data-tracker-search", "data-calendar-today", "data-agenda-add", "data-export-tracker"]) {
    if (active.hasAttribute(name)) return `[${name}]`;
  }
  const name = TRACKER_FOCUS.find((attr) => active.hasAttribute(attr));
  return name ? `${active.tagName.toLowerCase()}[${name}="${CSS.escape(active.getAttribute(name))}"]` : "";
}

function renderTracker({ focus = false } = {}) {
  document.title = "Tracker · JobSeer";
  parseTrackerUrl();
  if (state.trackerError) routeView.innerHTML = `<section class="page-shell"><div class="empty-state error-state"><h1>Couldn't load the tracker.</h1><p>${escapeHtml(state.trackerError)}</p><button class="tonal-button interactive" type="button" data-retry-tracker>Retry</button></div></section>`;
  else if (!state.trackerData) routeView.innerHTML = state.trackerShowLoader ? '<section class="page-shell"><div class="tracker-skeleton skeleton"></div></section>' : "";
  else {
    // status saves rerender the board
    const held = document.activeElement?.closest?.(".board-card[data-tracker-key]") && document.activeElement.matches(".board-drag-handle") ? document.activeElement.closest(".board-card").dataset.trackerKey : "";
    const box = heldRowSelect();
    const kept = heldTrackerFocus();
    const scroller = routeView.querySelector(".tracker-board");
    const scrollLeft = scroller?.scrollLeft || 0;
    routeView.innerHTML = trackerMarkup();
    routeView.querySelector(".tracker-board")?.scrollTo({ left: scrollLeft });
    if (state.trackerView === "calendar") placeCalendar();
    if (held && !focus) document.querySelector(`.board-card[data-tracker-key="${CSS.escape(held)}"] .board-drag-handle`)?.focus({ preventScroll: true });
    else if (kept && !focus && !box) {
      const node = routeView.querySelector(kept);
      if (node) { node.focus({ preventScroll: true }); if (node.id === "tracker-search") node.setSelectionRange(node.value.length, node.value.length); }
    }
    syncRowSelection("tracker");
    if (box && !focus) focusRowSelect("tracker", box);
  }
  tickCalendar();
  if (focus) document.querySelector("#tracker-title, .error-state h1")?.focus({ preventScroll: true });
}

// --- reminders ---

function reminderById(id) {
  return state.trackerData?.reminders?.find((item) => String(item.id) === String(id)) || null;
}

function reminderTitle(reminder) {
  if (reminder.kind === "follow_up") return `Follow up with ${reminder.company}`;
  return firstLine(reminder.note) || `Check in with ${reminder.company}`;
}

function reminderNoun(reminder) {
  return reminder.kind === "follow_up" ? "Follow-up" : "Reminder";
}

// done ones leave the agenda but stay reopenable
function placeReminder(reminder) {
  const data = state.trackerData;
  if (!data) return;
  data.reminders = (data.reminders || []).filter((item) => item.id !== reminder.id);
  data.done_reminders = (data.done_reminders || []).filter((item) => item.id !== reminder.id);
  if (reminder.status === "done") data.done_reminders.unshift(reminder);
  else data.reminders.push(reminder);
  const at = (item) => new Date(item.status === "snoozed" && item.snoozed_until ? item.snoozed_until : item.due_at);
  data.reminders.sort((left, right) => at(left) - at(right) || left.id - right.id);
}

function dropReminder(id) {
  const data = state.trackerData;
  if (!data) return;
  data.reminders = (data.reminders || []).filter((item) => item.id !== id);
  data.done_reminders = (data.done_reminders || []).filter((item) => item.id !== id);
}

function remindersChanged() {
  updateNotifications();
  if (routeRoot() === "tracker") renderTracker();
  trackerWriteLanded();
}

async function writeReminder(reminder, payload) {
  const response = await secureWrite(`/api/v1/reminders/${reminder.id}`, { method: "PUT", headers: jsonHeaders, body: JSON.stringify({ ...payload, expected_revision: reminder.revision }) });
  const body = await response.json().catch(() => ({}));
  // show what the other tab saved
  if (response.status === 409 && body.reminder) { placeReminder(body.reminder); remindersChanged(); throw new Error("It changed in another tab, so it now shows that version."); }
  if (response.status === 404) { dropReminder(reminder.id); remindersChanged(); throw new Error("Already deleted in another tab."); }
  if (!response.ok) throw new Error(body.error || "Couldn't update the follow-up. Retry shortly.");
  return body;
}

async function changeReminder(reminder, payload, message, undoPayload, undone) {
  let body;
  try { body = await writeReminder(reminder, payload); }
  catch (error) { if (routeRoot() === "tracker") renderTracker(); showSnackbar(error.message); return error.message; }
  placeReminder(body.reminder);
  remindersChanged();
  offerUndoSnackbar(message, [`reminder:${reminder.id}`], async () => {
    try {
      const back = await writeReminder(body.reminder, undoPayload(body.previous));
      placeReminder(back.reminder);
      remindersChanged();
      showSnackbar(undone);
    } catch (error) { showSnackbar(`Couldn't undo. ${error.message}`); }
  }, { latest: `reminder:${reminder.id}` });
  return "";
}

async function completeReminder(id) {
  const reminder = reminderById(id);
  const node = document.querySelector(`.agenda-item[data-reminder-id="${CSS.escape(String(id))}"]`);
  if (!reminder || node?.classList.contains("is-done")) return;
  node?.classList.add("is-done");
  // the tick lands before the row goes
  await new Promise((resolve) => setTimeout(resolve, document.documentElement.dataset.motion === "reduce" ? 0 : 240));
  const noun = reminderNoun(reminder);
  const error = await changeReminder(reminder, { action: "done" }, `${noun} done.`, () => ({ action: "reopen" }), `${noun} reopened.`);
  if (error) node?.classList.remove("is-done");
  else document.querySelector(".agenda-item:not(.is-done) .agenda-check, #agenda-title")?.focus({ preventScroll: true });
}

function snoozeReminder(reminder, until) {
  const noun = reminderNoun(reminder);
  return changeReminder(reminder, { action: "snooze", until: until.toISOString() }, `${noun} snoozed until ${timeHint(until)}.`,
    (previous) => previous.status === "snoozed" && previous.snoozed_until ? { action: "snooze", until: previous.snoozed_until } : { action: "unsnooze" },
    "Snooze undone.");
}

function pickDate({ title, submit, value, save }) {
  openEditor({
    title, submit, always: true,
    fields: [{ name: "at", label: "Date and time", type: "datetime-local", value: toLocalInput(value.toISOString()), required: true }],
    async save() {
      const at = fromLocalInput(editForm.elements.at.value);
      if (!at) return "Enter a valid date and time.";
      if (new Date(at) <= new Date()) return "Pick a time that hasn't passed.";
      return save(new Date(at));
    },
  });
}

function snoozeItems(reminder) {
  const items = snoozeTimes().map((time) => ({ label: time.label, hint: timeHint(time.at), run: () => snoozeReminder(reminder, time.at) }));
  items.push({ label: "Pick a date…", divider: true, run: () => pickDate({ title: `Snooze ${reminderNoun(reminder).toLowerCase()}`, submit: "Snooze", value: snoozeTimes().find((time) => time.id === "tomorrow").at, save: (at) => snoozeReminder(reminder, at) }) });
  if (reminder.status === "snoozed") {
    items.push({ label: "Unsnooze", divider: true, run: () => changeReminder(reminder, { action: "unsnooze" }, `${reminderNoun(reminder)} unsnoozed.`, (previous) => ({ action: "snooze", until: previous.snoozed_until }), "Snoozed again.") });
  }
  return items;
}

function openSnoozeMenu(reminder) {
  const anchor = document.querySelector(`[data-reminder-snooze="${reminder.id}"], [data-calendar-reminder="${reminder.id}"]`);
  if (anchor) toggleMenu(anchor, snoozeItems(reminder), { label: "Snooze" });
}

async function createReminder(key, due, note = "") {
  const response = await secureWrite("/api/v1/reminders", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ dedupe_key: key, due_at: due.toISOString(), note }) });
  noticeHidden(response);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Couldn't add the reminder.");
  placeReminder(body.reminder);
  return body.reminder;
}

async function removeReminder(reminder) {
  const response = await secureWrite(`/api/v1/reminders/${reminder.id}`, { method: "DELETE", headers: { Accept: "application/json" } });
  if (!response.ok && response.status !== 404) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't delete the reminder.");
  dropReminder(reminder.id);
}

// undo deletes what was just added
async function addReminders(keys, due, note = "") {
  const settled = await Promise.allSettled(keys.map((key) => createReminder(key, due, note)));
  const added = settled.filter((result) => result.status === "fulfilled").map((result) => result.value);
  const failed = settled.find((result) => result.status === "rejected");
  remindersChanged();
  if (!added.length) return failed?.reason?.message || "Couldn't add the reminder.";
  const what = added.length === 1 ? "Reminder" : `${new Intl.NumberFormat().format(added.length)} reminders`;
  const missed = failed ? ` ${new Intl.NumberFormat().format(keys.length - added.length)} couldn't be added.` : "";
  offerUndoSnackbar(`${what} set for ${timeHint(due)}.${missed}`, added.map((item) => `reminder:${item.id}`), async () => {
    const results = await Promise.allSettled(added.map(removeReminder));
    remindersChanged();
    showSnackbar(results.some((result) => result.status === "rejected") ? "Couldn't undo every reminder." : `${what} removed.`);
  });
  return "";
}

function remindMe(keys, { focusBack = null } = {}) {
  const job = keys.length === 1 ? trackedJob(keys[0]) : null;
  openEditor({
    title: job ? `Remind me about ${job.company}` : `Remind me about ${countLabel(keys.length, "application")}`,
    submit: "Add reminder", always: true, focusBack,
    fields: [
      { name: "due_at", label: "When", type: "datetime-local", value: toLocalInput(snoozeTimes().find((time) => time.id === "tomorrow").at.toISOString()), required: true },
      { name: "note", label: "Note", optional: true, maxlength: 500, value: "" },
    ],
    save() {
      const due = fromLocalInput(editForm.elements.due_at.value);
      if (!due) return Promise.resolve("Enter a valid date and time.");
      return addReminders(keys, new Date(due), editForm.elements.note.value.trim());
    },
  });
}

function followUpItems(keys) {
  const items = snoozeTimes().map((time) => ({ label: time.label, hint: timeHint(time.at), run: () => addReminders(keys, time.at).then((error) => { if (error) showSnackbar(error); }) }));
  items.push({ label: "Pick a date…", divider: true, run: () => remindMe(keys) });
  return items;
}

async function deleteReminder(reminder) {
  try { await removeReminder(reminder); }
  catch (error) { showSnackbar(error.message); return; }
  remindersChanged();
  offerUndoSnackbar("Reminder deleted.", [`reminder:${reminder.id}`], async () => {
    try {
      const due = new Date(reminder.status === "snoozed" && reminder.snoozed_until ? reminder.snoozed_until : reminder.due_at);
      await createReminder(reminder.dedupe_key, due, reminder.note || "");
      remindersChanged();
      showSnackbar("Reminder restored.");
    } catch (error) { showSnackbar(`Couldn't undo. ${error.message}`); }
  });
}

// --- interviews ---

async function createInterview(payload) {
  try {
    const response = await secureWrite("/api/v1/interviews", { method: "POST", headers: jsonHeaders, body: JSON.stringify(payload) });
    noticeHidden(response);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "The interview could not be saved.");
    const list = state.trackerData?.interviews;
    if (list) { list.push(body.interview); list.sort((left, right) => new Date(left.starts_at) - new Date(right.starts_at)); }
    remindersChanged();
    offerUndoSnackbar("Interview added.", [`interview:${body.interview.id}`], () => deleteInterview(body.interview, { confirmed: true }));
    return "";
  } catch (error) { return error instanceof Error ? error.message : "The interview could not be saved."; }
}

function addInterview(key = "", { focusBack = null } = {}) {
  const job = key ? trackedJob(key) : null;
  const choices = (state.trackerData?.applications || []).map((item) => [item.dedupe_key, `${item.company}, ${item.title}`]);
  openEditor({
    title: job ? `Add ${job.company} interview` : "Add interview",
    submit: "Add interview", always: true, focusBack,
    fields: [
      ...(job ? [] : [{ name: "dedupe_key", label: "Application", options: [["", "Choose application"], ...choices], required: true, value: "" }]),
      { name: "starts_at", label: "Starts", type: "datetime-local", value: "", required: true },
      { name: "ends_at", label: "Ends", type: "datetime-local", value: "", optional: true },
      { name: "location", label: "Location", value: "", optional: true, maxlength: 500 },
      { name: "notes", label: "Notes", value: "", optional: true, rows: 3, maxlength: 20000 },
    ],
    save() {
      const form = editForm.elements;
      const starts = fromLocalInput(form.starts_at.value);
      const ends = fromLocalInput(form.ends_at.value);
      if (!starts || ends === undefined) return Promise.resolve("Enter a valid interview date and time.");
      if (ends && new Date(ends) <= new Date(starts)) return Promise.resolve("The end has to come after the start.");
      return createInterview({ dedupe_key: key || form.dedupe_key.value, starts_at: starts, ends_at: ends, location: form.location.value, notes: form.notes.value });
    },
  });
}

function agendaAddItems() {
  return [
    { label: "Add interview…", run: () => addInterview() },
    { label: "Add reminder…", run: () => {
      const choices = (state.trackerData?.applications || []).map((item) => [item.dedupe_key, `${item.company}, ${item.title}`]);
      openEditor({
        title: "Add reminder", submit: "Add reminder", always: true,
        fields: [
          { name: "dedupe_key", label: "Application", options: [["", "Choose application"], ...choices], required: true, value: "" },
          { name: "due_at", label: "When", type: "datetime-local", value: toLocalInput(snoozeTimes().find((time) => time.id === "tomorrow").at.toISOString()), required: true },
          { name: "note", label: "Note", optional: true, maxlength: 500, value: "" },
        ],
        save() {
          const due = fromLocalInput(editForm.elements.due_at.value);
          if (!due) return Promise.resolve("Enter a valid date and time.");
          return addReminders([editForm.elements.dedupe_key.value], new Date(due), editForm.elements.note.value.trim());
        },
      });
    } },
  ];
}

const trackerLoads = createLoadGate();

// older reads miss this write
function trackerWriteLanded() {
  if (trackerLoads.invalidate()) loadTrackerData({ background: true });
}

// newest fetch wins, polls never skip
async function loadTrackerData({ background = false } = {}) {
  const generation = trackerLoads.start();
  state.trackerLoading = true; state.trackerError = "";
  let timer;
  if (!background) timer = setTimeout(() => { state.trackerShowLoader = true; if (routeRoot() === "tracker") renderTracker(); }, 300);
  try {
    const response = await fetch("/api/v1/tracker", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (response.redirected || !response.headers.get("Content-Type")?.includes("application/json")) {
      authRecovery();
      throw new Error("Session expired. Reconnecting through Authentik…");
    }
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The tracker did not respond.");
    const data = await response.json();
    if (!trackerLoads.current(generation)) return;
    state.trackerData = data;
    overlayUnsavedOrders();
  } catch (error) {
    if (!trackerLoads.current(generation)) return;
    const message = error instanceof Error ? error.message : "The tracker did not respond.";
    if (!state.trackerData) state.trackerError = message;
    else if (Date.now() - lastNetworkNoticeAt > 60000) {
      showSnackbar(`${message} Keeping the last loaded tracker; retrying shortly.`);
      lastNetworkNoticeAt = Date.now();
    }
  } finally {
    clearTimeout(timer);
    trackerLoads.finish(generation);
  }
  if (trackerLoads.current(generation)) {
    state.trackerLoading = false; state.trackerShowLoader = false;
    updateNotifications();
    if (routeRoot() === "tracker") renderTracker();
    else if (routeRoot() === "inbox" && state.loaded) renderInbox();
    else if (routeRoot() === "companies") refreshCompanyTimeline();
  }
}

const NOTIFICATIONS_READ_KEY = "jobseer.notificationsReadAt";
const notificationIcons = {
  match: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z"/></svg>',
  deadline: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  follow_up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 12a8.5 8.5 0 1 1-3-6.5"/><path d="M20.5 4v4.5H16"/></svg>',
  interview: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4m8-4v4M3.5 10.5h17"/></svg>',
};

function notificationItems() {
  const items = buildNotifications({ jobs: state.jobs, tracker: state.trackerData, lastVisit: state.lastVisit, readAt: Number(localStorage.getItem(NOTIFICATIONS_READ_KEY)) || 0 });
  return filterAlerts(items, readAlerts(storedValue(ALERTS_KEY)));
}

function updateNotifications() {
  const items = notificationItems();
  const unread = items.filter((item) => item.unread).length;
  bellTrigger.querySelector(".bell-dot").hidden = !unread;
  bellTrigger.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
  if (!notificationsPanel.matches(":popover-open")) return;
  const now = Date.now();
  notificationsPanel.querySelector("[data-notifications-read]").hidden = !unread;
  notificationsPanel.querySelector("#notifications-unread").textContent = unread ? `${unread} unread` : "";
  notificationsPanel.querySelector("#notification-list").innerHTML = items.length
    ? items.map((item) => `<a class="notification-row${item.unread ? " is-unread" : ""}" href="${escapeHtml(item.kind === "follow_up" || item.kind === "interview" ? "/tracker" : jobHref(item.key))}" data-route data-notification="${escapeHtml(item.id)}"><span class="notification-icon" data-kind="${item.kind}">${notificationIcons[item.kind]}</span><span class="notification-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail || "")}</span></span><time>${escapeHtml(agoShort(item.at, now))}</time></a>`).join("")
    : '<p class="notification-empty">Nothing needs you right now.</p>';
}

function placeNotifications() {
  const bell = bellTrigger.getBoundingClientRect();
  notificationsPanel.style.top = `${Math.round(bell.bottom + 8)}px`;
  notificationsPanel.style.right = `${Math.max(8, Math.round(window.innerWidth - bell.right))}px`;
}

notificationsPanel.addEventListener("beforetoggle", (event) => {
  if (event.newState !== "open") return;
  placeNotifications();
});
notificationsPanel.addEventListener("toggle", (event) => {
  if (event.newState === "open") updateNotifications();
});
notificationsPanel.addEventListener("click", (event) => {
  if (event.target.closest("[data-notifications-read]")) {
    localStorage.setItem(NOTIFICATIONS_READ_KEY, String(Date.now()));
    updateNotifications();
    bellTrigger.focus();
    return;
  }
  if (event.target.closest("[data-notification]")) notificationsPanel.hidePopover();
});

// the panel-colored tab slides between items
function placeNavHighlight() {
  const highlight = document.querySelector(".nav-highlight");
  const current = document.querySelector('.nav-item[aria-current="page"]');
  if (!highlight) return;
  highlight.hidden = !current || current.offsetParent === null;
  if (highlight.hidden) return;
  highlight.style.transform = `translateY(${current.offsetTop}px)`;
  highlight.style.height = `${current.offsetHeight}px`;
  // the first placement should not travel
  requestAnimationFrame(() => { highlight.dataset.ready = "true"; });
}

let queueCountHeld = 0;

function updateQueueCount() {
  const badge = document.querySelector("#queue-count");
  if (!badge || queueCountHeld) return;
  const queued = state.jobs.filter((job) => job.status === "queued").length;
  badge.hidden = !queued;
  badge.textContent = queued ? new Intl.NumberFormat().format(queued) : "";
  badge.closest(".nav-item").setAttribute("aria-label", queued ? `Queue, ${countLabel(queued, "job")}` : "Queue");
}

const SIDEBAR_KEY = "jobseer-sidebar";
// mid-size windows get the rail, phones the tab bar; only wide windows remember
const railQuery = matchMedia("(min-width: 600px) and (max-width: 999px)");
const phoneQuery = matchMedia("(max-width: 599px)");

function setSidebar(collapsed, { save = true } = {}) {
  document.documentElement.dataset.sidebar = collapsed ? "collapsed" : "open";
  if (save && !railQuery.matches && !phoneQuery.matches) localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "open");
  const toggle = document.querySelector("[data-sidebar-toggle]");
  toggle?.setAttribute("aria-expanded", String(!collapsed));
  toggle?.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
  placeNavHighlight();
}

function placeSidebar() {
  setSidebar(!phoneQuery.matches && (railQuery.matches || localStorage.getItem(SIDEBAR_KEY) === "collapsed"), { save: false });
}

placeSidebar();
railQuery.addEventListener("change", placeSidebar);
phoneQuery.addEventListener("change", placeSidebar);
document.querySelector("[data-sidebar-toggle]")?.addEventListener("click", () => setSidebar(document.documentElement.dataset.sidebar !== "collapsed"));

function companyNameFromRoute() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  if (parts[0] === "companies" && parts[1]) {
    try { return decodeURIComponent(parts.slice(1).join("/")); } catch { return ""; }
  }
  return new URLSearchParams(window.location.search).get("company") || "";
}

function normalizeCompany(value) {
  const suffixes = new Set(["co", "company", "corp", "corporation", "inc", "incorporated", "llc", "ltd", "limited"]);
  const parts = String(value || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts[0] === "the") parts.shift();
  while (parts.length > 1 && suffixes.has(parts.at(-1))) parts.pop();
  return parts.join(" ");
}

function parseCompaniesUrl() {
  const params = new URLSearchParams(window.location.search);
  state.companyQuery = params.get("q") || "";
  state.companyShow = companyFilter(params.get("show"));
  state.companySort = companySort(params.get("sort"));
}

function syncCompaniesUrl() {
  const params = new URLSearchParams();
  if (state.companyQuery) params.set("q", state.companyQuery);
  if (state.companyShow !== "all") params.set("show", state.companyShow);
  if (state.companySort !== "standing") params.set("sort", state.companySort);
  history.replaceState(history.state, "", `/companies${params.size ? `?${params}` : ""}`);
}

// tabs for the usual views, the filter menu for the rest
const COMPANY_TABS = [["all", "All companies", "companies"], ["applied", "With applications", "send"], ["hidden", "Hidden", "eyeOff"]];
const COMPANY_NARROW = ["contacts", "manual"];
const standingIcons = { ...laneIcons, queued: "queue", saved: "bookmark" };

function standingPillMarkup(job) {
  if (!job) return "";
  const lane = job.status === "applied" ? trackerLane(job) : job.status;
  return `<span class="standing-pill" data-lane="${escapeHtml(lane)}">${icons[standingIcons[lane]] || ""}<span>${escapeHtml(LANE_LABELS[lane] || statusLabel(lane))}</span></span>`;
}

function companyCardMarkup(company) {
  const lead = standingJob(company);
  const open = openRoles(company);
  const role = lead || open[0];
  const people = company.contacts_count || 0;
  const number = new Intl.NumberFormat();
  const badge = company.hidden ? `<span class="standing-pill" data-lane="hidden">${icons.eyeOff}<span>Hidden</span></span>` : standingPillMarkup(lead);
  const met = people ? `<span>${icons.users}${number.format(people)}<span class="visually-hidden"> ${people === 1 ? "person" : "people"} you know</span></span>` : "";
  return `<article class="company-card${company.hidden ? " is-hidden" : ""}" data-company-key="${escapeHtml(company.key)}"><div class="company-card-top">${companyLogoMarkup(company.name, "company-monogram")}${badge}${moreButtonMarkup(company.name)}</div><h2 class="company-card-name"><a class="company-card-link company-name" href="/companies/${encodeURIComponent(company.name)}" data-route${tintAttributes(company.name)}>${escapeHtml(company.name)}</a></h2><p class="company-card-role">${role ? escapeHtml(role.title) : ""}</p><p class="company-card-foot">${open.length ? `<span>${icons.inbox}${number.format(open.length)} open</span>` : ""}${met}</p></article>`;
}

function shownCompanies(all, show = state.companyShow) {
  return filterCompanies(all, { query: state.companyQuery, show });
}

function companyResultsMarkup(all) {
  const companies = sortCompanies(shownCompanies(all), state.companySort);
  if (companies.length) return `<div class="company-grid">${companies.map(companyCardMarkup).join("")}</div>`;
  const query = state.companyQuery.trim();
  const shown = COMPANY_FILTERS.find(([value]) => value === state.companyShow)[1];
  const title = query ? `No results for “${escapeHtml(query)}”` : state.companyShow === "hidden" ? "No hidden companies." : `No companies match “${escapeHtml(shown)}”.`;
  const detail = query && state.companyShow !== "all" ? `Only ${escapeHtml(shown.toLowerCase())} are searched.` : "";
  return clearStateMarkup(title, detail, '<button class="secondary-button interactive" type="button" data-clear-company-filters>Clear filters</button>');
}

function companyTabsMarkup(all) {
  const number = new Intl.NumberFormat();
  const active = COMPANY_NARROW.includes(state.companyShow) ? "all" : state.companyShow;
  return COMPANY_TABS.map(([value, label, icon]) => `<button class="view-tab company-tab interactive" type="button" data-company-show="${value}" aria-pressed="${active === value}" title="${label}"><span class="visually-hidden">${label}, </span>${icons[icon]}<span class="tab-count" data-company-tally="${value}">${number.format(shownCompanies(all, value).length)}</span></button>`).join("");
}

function companyToolbarMarkup(all) {
  const searching = state.companySearchOpen || Boolean(state.companyQuery);
  const narrowed = COMPANY_NARROW.includes(state.companyShow);
  const tool = (attr, icon, label, extra = "") => `<button class="icon-button interactive" type="button" ${attr} aria-label="${label}" title="${label}"${extra}>${icons[icon]}</button>`;
  const menu = ' aria-haspopup="menu" aria-expanded="false"';
  const search = searching ? `<label class="tracker-search"><input id="company-search" type="search" placeholder="Search companies" value="${escapeHtml(state.companyQuery)}" aria-label="Search companies" aria-describedby="company-count" autocomplete="off"></label>` : "";
  const filter = narrowed ? `Filter, ${COMPANY_FILTERS.find(([value]) => value === state.companyShow)[1]}` : "Filter";
  return `<div class="tracker-bar company-bar"><div class="view-tabs company-tabs" role="group" aria-label="Show">${companyTabsMarkup(all)}</div>${search}<div class="tracker-tools">${tool("data-company-search", "search", "Search", ` aria-pressed="${searching}"`)}${tool(`data-company-filter${narrowed ? ' data-on=""' : ""}`, "filter", filter, menu)}${tool("data-company-sort", "sort", "Sort", menu)}${tool("data-company-more", "more", "More", menu)}</div></div>`;
}

function companyFilterItems() {
  return COMPANY_FILTERS.filter(([value]) => COMPANY_NARROW.includes(value)).map(([value, label]) => ({
    label, checked: state.companyShow === value,
    run: () => showCompanies(state.companyShow === value ? "all" : value),
  }));
}

function companySortItems() {
  return COMPANY_SORTS.map(([value, label]) => ({
    label, checked: state.companySort === value,
    run: () => { state.companySort = value; syncCompaniesUrl(); renderCompanyResults(); },
  }));
}

function companyMoreItems() {
  const items = [
    { label: "Add company…", icon: icons.plus, run: () => addCompany(document.querySelector("[data-company-more]")) },
    { label: "Import LinkedIn connections…", icon: icons.userPlus, run: () => document.querySelector("#linkedin-csv")?.click() },
  ];
  // narrow bars fold the sort button in here
  if (document.querySelector("[data-company-sort]")?.getClientRects().length) return items;
  return [...items, ...companySortItems().map((item, index) => ({ ...item, label: `Sort by ${item.label.toLowerCase()}`, divider: index === 0 }))];
}

function showCompanies(show) {
  state.companyShow = companyFilter(show);
  syncCompaniesUrl();
  renderCompanies();
}

const LINKEDIN_INPUT = '<input id="linkedin-csv" type="file" accept=".csv,text/csv" hidden>';

function companyListMarkup(companies) {
  const title = '<h1 class="visually-hidden" id="companies-title" tabindex="-1">Companies</h1>';
  if (!companies.length) return `<section class="companies-page" aria-labelledby="companies-title">${title}${clearStateMarkup("No companies yet.", "They show up once the scout finds a posting.", `<div class="clear-actions"><button class="secondary-button interactive" type="button" data-add-company>${icons.plus}Add company</button><button class="ghost-button interactive" type="button" data-import-linkedin>${icons.userPlus}<span>Import LinkedIn</span></button></div>`)}${LINKEDIN_INPUT}</section>`;
  return `<section class="companies-page" aria-labelledby="companies-title">${title}${companyToolbarMarkup(companies)}<p class="visually-hidden" id="company-count" aria-live="polite">${companyCountText(shownCompanies(companies).length)}</p><div id="company-results">${companyResultsMarkup(companies)}</div>${LINKEDIN_INPUT}</section>`;
}

function companyCountText(count) {
  return `${new Intl.NumberFormat().format(count)} ${count === 1 ? "company" : "companies"}`;
}

// typing keeps the search focused
function renderCompanyResults() {
  const all = state.companiesData?.companies;
  const results = document.querySelector("#company-results");
  if (!all || !results) return;
  results.innerHTML = companyResultsMarkup(all);
  for (const [value] of COMPANY_TABS) {
    const tally = document.querySelector(`[data-company-tally="${value}"]`);
    if (tally) tally.textContent = new Intl.NumberFormat().format(shownCompanies(all, value).length);
  }
  document.querySelector("#company-count").textContent = companyCountText(shownCompanies(all).length);
}

function contactMarkup(contact) {
  const detail = [contact.title, contact.source === "linkedin_csv" ? "LinkedIn" : ""].filter(Boolean).join(" · ");
  // stored urls predate the check
  const linkedin = safeHttpsUrl(contact.linkedin_url);
  const name = escapeHtml(contact.name);
  const reach = linkedin ? `<a class="icon-button interactive" href="${escapeHtml(linkedin)}" target="_blank" rel="noopener noreferrer" aria-label="${name} on LinkedIn" title="LinkedIn">${icons.arrowUpRight}</a>`
    : contact.email ? `<a class="icon-button interactive" href="mailto:${encodeURIComponent(contact.email)}" aria-label="Email ${name}" title="${escapeHtml(contact.email)}">${icons.mail}</a>` : "";
  return `<li class="contact-row" data-contact-id="${contact.id}"><span class="contact-avatar" data-tone="${initialsTone(contact.name)}" aria-hidden="true">${escapeHtml(initials(contact.name))}</span><span class="contact-copy"><strong>${name}</strong>${detail ? `<span>${escapeHtml(detail)}</span>` : ""}</span>${reach}${moreButtonMarkup(contact.name)}</li>`;
}

function companyLinkMarkup(link) {
  const href = linkHref(link.url);
  const label = linkLabel(link);
  const body = href
    ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${icons.link}<span>${escapeHtml(label)}</span></a>`
    : `<span class="company-link-plain">${icons.link}<span>${escapeHtml(label)}</span><small>Not linked because it isn't https</small></span>`;
  return `<li class="company-link-row" data-link-id="${link.id}">${body}${moreButtonMarkup(label)}</li>`;
}

function companyGroupMarkup(id, icon, label, rows) {
  const open = !state.companyFolds.has(id);
  return `<section class="company-group" aria-labelledby="company-${id}-title"><h2 class="company-group-head" id="company-${id}-title"><button class="lane-toggle interactive" type="button" data-company-group="${id}" aria-expanded="${open}">${icons.chevronDown}${icons[icon]}<span class="lane-label">${label}</span><span class="lane-count">${new Intl.NumberFormat().format(rows.length)}</span></button></h2><ul class="company-jobs"${open ? "" : " hidden"}>${rows.join("")}</ul></section>`;
}

function companyApplicationMarkup(job) {
  const when = job.applied_at ? `<time datetime="${escapeHtml(job.applied_at)}" title="${escapeHtml(formatAbsolute(job.applied_at))}">${escapeHtml(shortDate(job.applied_at))}</time>${dayCountMarkup(job.status, job.applied_at)}` : "";
  return `<li class="company-job is-application" data-company-job="${escapeHtml(job.dedupe_key)}"><span class="company-job-copy">${roleLinkMarkup(job.dedupe_key, job.title)}</span><span class="company-job-when">${when}</span><span class="company-job-next">${escapeHtml(job.next_step || "")}</span><span class="company-job-end">${standingPillMarkup(job)}</span>${moreButtonMarkup(job.title)}</li>`;
}

function companyRoleMarkup(job) {
  const seen = Date.parse(job.first_seen || "");
  const tier = fanTier(rankingScore(job));
  const age = Number.isFinite(seen) ? `<time class="row-age" datetime="${escapeHtml(job.first_seen)}" title="${escapeHtml(formatAbsolute(job.first_seen))}">${escapeHtml(agoShort(seen))}</time>` : "";
  const gone = job.closed ? "Closed" : job.status === "archived" ? "Dismissed" : "";
  const end = gone ? `<span class="role-gone">${gone}</span>` : `${["queued", "saved"].includes(job.status) ? standingPillMarkup(job) : ""}${fanMarkup(tier)}<span class="visually-hidden">${TIER_LABELS[tier]}</span>${age}`;
  return `<li class="company-job${gone ? " is-gone" : ""}" data-company-job="${escapeHtml(job.dedupe_key)}"><span class="company-job-copy">${roleLinkMarkup(job.dedupe_key, job.title)}<span class="company-job-place">${escapeHtml(placeLabel(job.location) || "Location not listed")}</span></span><span class="company-job-end">${end}</span>${moreButtonMarkup(job.title)}</li>`;
}

const TIMELINE_LIMIT = 6;

function companyTimelineMarkup(company) {
  const events = companyTimeline(company, { interviews: state.trackerData?.interviews || [], reminders: state.trackerData?.reminders || [] });
  if (!events.length) return '<p class="rail-empty">Nothing yet.</p>';
  const shown = state.companyTimelineAll ? events : events.slice(0, TIMELINE_LIMIT);
  const when = (event) => event.timed ? soonLabel(event.at) : shortDate(event.at);
  const rows = shown.map((event) => `<li class="timeline-item${event.open ? " is-open" : ""}" data-kind="${event.kind}"><span class="timeline-dot" aria-hidden="true"></span><span class="timeline-copy"><span>${escapeHtml(event.label)}</span><time datetime="${new Date(event.at).toISOString()}">${escapeHtml(when(event))}</time></span></li>`).join("");
  const more = events.length > TIMELINE_LIMIT ? `<button class="text-button interactive timeline-more" type="button" data-timeline-more aria-expanded="${state.companyTimelineAll}">${state.companyTimelineAll ? "Show less" : `${new Intl.NumberFormat().format(events.length - TIMELINE_LIMIT)} more`}</button>` : "";
  return `<ol class="timeline">${rows}</ol>${more}`;
}

// tracker data lands after the page, so only the timeline redraws
function refreshCompanyTimeline() {
  const company = state.companiesData?.company;
  const box = document.querySelector("#company-timeline");
  if (company && box) box.innerHTML = companyTimelineMarkup(company);
}

function railHeadMarkup(id, icon, label, action = "") {
  return `<div class="rail-head"><h2 id="${id}" tabindex="-1">${icons[icon]}<span>${label}</span></h2>${action}</div>`;
}

function companyDetailMarkup(company) {
  const account = company.account;
  const accountMarkup = company.account_protected
    ? '<p class="rail-empty">Unavailable until protected profile access is on.</p>'
    : account ? `<dl class="company-facts">${factItem("Account", account.account_exists === true ? "Exists" : account.account_exists === false ? "Does not exist" : "Unknown")}${factItem("Sign-in email", account.sign_in_email)}${account.password_manager_url ? `<div><dt>Password manager</dt><dd><a href="${escapeHtml(account.password_manager_url)}" target="_blank" rel="noopener noreferrer">Open entry ${icons.external}</a></dd></div>` : ""}</dl>` : "";
  const number = new Intl.NumberFormat();
  const place = mainLocation(company);
  const people = company.contacts?.length || 0;
  const meta = [
    place ? `<span>${icons.mapPin}${escapeHtml(place)}</span>` : "",
    people ? `<span>${icons.users}${number.format(people)} you know</span>` : "",
    company.aliases?.length ? `<span title="Also matches jobs posted as ${escapeHtml(new Intl.ListFormat("en-US", { type: "conjunction" }).format(company.aliases))}">${icons.tag}${escapeHtml(company.aliases.join(", "))}</span>` : "",
  ].join("");
  const hidden = company.hidden ? `<p class="company-warning company-hidden-note">${icons.eyeOff}<span>Hidden from Companies. Its jobs still show everywhere else.</span><button class="text-button interactive" type="button" data-restore-company>Show in Companies</button></p>` : "";
  const applications = applicationsOf(company).map(companyApplicationMarkup);
  const open = openRoles(company).map(companyRoleMarkup);
  const past = pastRoles(company).map(companyRoleMarkup);
  const groups = [
    applications.length ? companyGroupMarkup("applications", "send", "Applications", applications) : "",
    open.length ? companyGroupMarkup("open", "inbox", "Open roles", open) : "",
    past.length ? companyGroupMarkup("past", "archive", "Closed or dismissed", past) : "",
  ].join("");
  const links = company.saved_links || [];
  const contacts = company.contacts || [];
  return `<article class="company-detail" aria-labelledby="company-title"><a class="icon-button interactive company-back" href="/companies" data-route aria-label="All companies" title="All companies">${icons.chevronLeft}</a>
    <header class="company-detail-heading" data-company-key="${escapeHtml(company.key)}">${companyLogoMarkup(company.name, "company-monogram")}<div class="company-hero-copy"><h1 class="company-name" id="company-title" tabindex="-1"${tintAttributes(company.name)}>${escapeHtml(company.name)}</h1>${meta ? `<p class="company-hero-meta">${meta}</p>` : ""}</div><div class="company-hero-actions"><button class="icon-button interactive" type="button" data-company-hide aria-pressed="${company.hidden}" aria-label="${company.hidden ? "Show in Companies" : "Hide from Companies"}" title="${company.hidden ? "Show in Companies" : "Hide from Companies"}">${icons[company.hidden ? "eye" : "eyeOff"]}</button>${moreButtonMarkup(company.name)}</div></header>${hidden}
    <div class="company-detail-grid"><div class="company-main">${groups || clearStateMarkup("No roles yet.", "They show up here once the scout finds one.")}</div>
    <aside class="company-rail" aria-label="About ${escapeHtml(company.name)}">
      <section class="rail-section" aria-labelledby="company-contacts-title">${railHeadMarkup("company-contacts-title", "users", "People")}${contacts.length ? `<ul class="contact-list">${contacts.map(contactMarkup).join("")}</ul>` : ""}<details class="contact-add"><summary class="text-button interactive">${icons.userPlus}<span>Add person</span></summary><form id="contact-form"><input type="hidden" name="company" value="${escapeHtml(company.name)}"><label>Name<input name="name" type="text" required maxlength="500" autocomplete="name"></label><label>Role <span>(optional)</span><input name="title" type="text" maxlength="500" autocomplete="organization-title"></label><label>Email <span>(optional)</span><input name="email" type="email" maxlength="500" autocomplete="email"></label><label>LinkedIn URL <span>(optional)</span><input name="linkedin_url" type="url" maxlength="2000" inputmode="url" placeholder="https://"></label><button class="secondary-button interactive" type="submit">Save</button></form></details></section>
      <section class="rail-section" aria-labelledby="company-notes-title">${railHeadMarkup("company-notes-title", "note", "Notes", '<small class="note-state" id="company-note-state" aria-live="polite"></small>')}<label class="company-notes"><span class="visually-hidden">Notes about ${escapeHtml(company.name)}</span><textarea id="company-note" rows="4" maxlength="20000" placeholder="Who you met, what they said">${escapeHtml(state.companyNoteLocal?.key === company.key ? state.companyNoteLocal.body : company.note?.body || "")}</textarea></label></section>
      <section class="rail-section" aria-labelledby="company-timeline-title">${railHeadMarkup("company-timeline-title", "history", "Timeline")}<div id="company-timeline">${companyTimelineMarkup(company)}</div></section>
      <section class="rail-section" aria-labelledby="company-links-title">${railHeadMarkup("company-links-title", "link", "Links", `<button class="icon-button interactive" type="button" data-add-company-link aria-label="Add link" title="Add link">${icons.plus}</button>`)}${links.length ? `<ul class="company-links">${links.map(companyLinkMarkup).join("")}</ul>` : '<p class="rail-empty">None saved.</p>'}</section>
      ${accountMarkup ? `<section class="rail-section" aria-labelledby="company-account-title">${railHeadMarkup("company-account-title", "shieldCheck", "ATS account")}${accountMarkup}</section>` : ""}
    </aside></div></article>`;
}

// rerenders must keep focus
const COMPANY_TOOLS = ["data-company-show", "data-company-search", "data-company-filter", "data-company-sort", "data-company-more", "data-company-hide", "data-company-group", "data-timeline-more"];

function companyFocusPath() {
  const active = document.activeElement;
  if (!active || active === document.body || !routeView.contains(active)) return null;
  // checkboxes have no selection
  const selection = active.matches("textarea, input:not([type=checkbox])") ? [active.selectionStart, active.selectionEnd] : null;
  if (active.id) return { selector: `#${CSS.escape(active.id)}`, selection };
  const tool = COMPANY_TOOLS.find((name) => active.hasAttribute(name));
  if (tool) return { selector: `[${tool}="${CSS.escape(active.getAttribute(tool))}"]`, selection };
  const holder = active.closest("[data-company-key], [data-link-id], [data-contact-id], [data-rule-id]");
  const attr = holder && ["data-company-key", "data-link-id", "data-contact-id", "data-rule-id"].find((name) => holder.hasAttribute(name));
  if (!attr) return null;
  const role = active.matches("[data-menu-trigger]") ? " [data-menu-trigger]" : active.matches("a") ? " a" : active.matches("[data-rule-toggle]") ? " [data-rule-toggle]" : "";
  return { selector: `[${attr}="${CSS.escape(holder.getAttribute(attr))}"]${role}`, selection };
}

function restoreCompanyFocus(kept) {
  const node = kept && document.querySelector(kept.selector);
  if (!node) return;
  node.focus({ preventScroll: true });
  if (kept.selection && node.setSelectionRange) node.setSelectionRange(...kept.selection);
}

function renderCompanies({ focus = false } = {}) {
  document.title = `${state.companiesData?.company?.name || companyNameFromRoute() || "Companies"} · JobSeer`;
  if (!companyNameFromRoute()) parseCompaniesUrl();
  const kept = focus ? null : companyFocusPath();
  if (state.companiesError) routeView.innerHTML = `<section class="page-shell"><div class="empty-state error-state"><h1>Couldn't load companies.</h1><p>${escapeHtml(state.companiesError)}</p><button class="tonal-button interactive" type="button" data-retry-companies>Retry</button></div></section>`;
  else if (!state.companiesData) routeView.innerHTML = state.companiesShowLoader ? '<section class="page-shell"><div class="companies-skeleton skeleton"></div></section>' : "";
  else if (state.companiesData.company === null) routeView.innerHTML = '<section class="page-shell"><div class="empty-state"><h1>Company not found.</h1><p>This company is not in the current posting history.</p><a class="tonal-button interactive" href="/companies" data-route>All companies</a></div></section>';
  else if (state.companiesData.company) routeView.innerHTML = companyDetailMarkup(state.companiesData.company);
  else routeView.innerHTML = companyListMarkup(state.companiesData.companies || []);
  if (focus) document.querySelector("#companies-title, #company-title, .empty-state h1")?.focus({ preventScroll: true });
  else restoreCompanyFocus(kept);
}

// --- profile ---

const PROFILE_SECTIONS = [["you", "You", "profile"], ["scan", "Scan", "radar"], ["ranking", "Ranking", "sort"], ["tidy", "Tidy", "timer"], ["alerts", "Alerts", "bell"], ["look", "Look", "palette"], ["data", "Data", "download"]];
const THEME_COLORS = { dark: "#0e0c0a", light: "#ebe6de" };
const DENSITIES = [["roomy", "Roomy"], ["auto", "Auto"], ["compact", "Compact"]];
const TITLE_RULE_KINDS = [["archive_title", "Archive the job"], ["tag_title", "Tag the job"]];
const profileOpenRole = { documents: '[data-profile-property="name"]', answer_templates: '[data-profile-property="name"]', stories: '[data-profile-property="title"]', fields: '[data-profile-property="value"]' };

function storedValue(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function storeValue(key, value) {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  } catch { /* storage is optional */ }
}

function settingCopy(title, detail, id) {
  return `<span class="setting-copy"><span class="setting-title" id="${id}-title">${escapeHtml(title)}</span>${detail ? `<span class="setting-detail" id="${id}-detail">${escapeHtml(detail)}</span>` : ""}</span>`;
}

// the whole row flips the switch
function switchRow({ id, title, detail = "", checked, data }) {
  return `<label class="setting-row" for="${id}">${settingCopy(title, detail, id)}<input class="switch" id="${id}" type="checkbox" role="switch" ${data} aria-labelledby="${id}-title"${detail ? ` aria-describedby="${id}-detail"` : ""}${checked ? " checked" : ""}></label>`;
}

function selectRow({ id, title, detail = "", options, value, data }) {
  const list = options.map(([option, label]) => `<option value="${escapeHtml(option)}"${String(option) === String(value) ? " selected" : ""}>${escapeHtml(label)}</option>`).join("");
  return `<div class="setting-row">${settingCopy(title, detail, id)}<span class="setting-select"><select id="${id}" ${data} aria-labelledby="${id}-title"${detail ? ` aria-describedby="${id}-detail"` : ""}>${list}</select>${icons.chevronDown}</span></div>`;
}

function segmentRow({ id, title, detail = "", options, value, data }) {
  const radios = options.map(([option, label]) => `<label><input type="radio" id="${id}-${option}" name="${id}" value="${option}" ${data}${option === value ? " checked" : ""}><span>${escapeHtml(label)}</span></label>`).join("");
  return `<div class="setting-row">${settingCopy(title, detail, id)}<span class="segmented" role="radiogroup" aria-labelledby="${id}-title">${radios}</span></div>`;
}

function actionRow({ title, detail, icon, data }) {
  return `<button class="setting-row setting-action interactive" type="button" ${data}><span class="setting-copy"><span class="setting-title">${escapeHtml(title)}</span><span class="setting-detail">${escapeHtml(detail)}</span></span><span class="setting-icon" aria-hidden="true">${icon}</span></button>`;
}

function settingsSection(id, title, body) {
  return `<section class="settings-section" id="${id}" aria-labelledby="${id}-heading" data-settings-section><h2 class="settings-heading" id="${id}-heading" tabindex="-1">${title}</h2>${body}</section>`;
}

function settingsTrouble(title, detail, button) {
  return `<div class="settings-box"><div class="setting-row"><span class="setting-copy"><span class="setting-title">${escapeHtml(title)}</span>${detail ? `<span class="setting-detail">${escapeHtml(detail)}</span>` : ""}</span>${button}</div></div>`;
}

// --- profile: you ---

function youItemMarkup(kind, row, title, detail, pill = "") {
  const name = title || PROFILE_KINDS[kind].one;
  return `<article class="profile-item you-item" data-profile-ref="${escapeHtml(`${kind}:${itemId(kind, row)}`)}"><button class="you-item-main interactive" type="button" data-you-open><span class="setting-title">${escapeHtml(name)}</span>${detail ? `<span class="setting-detail">${escapeHtml(detail)}</span>` : ""}</button>${pill}${moreButtonMarkup(name)}</article>`;
}

function youFieldMarkup(field) {
  const label = field.label || field.key;
  return `<button class="you-field interactive" type="button" data-you-copy="${escapeHtml(field.key)}"><span class="you-field-label"><span class="visually-hidden">Copy </span>${escapeHtml(label)}</span><span class="you-field-value">${escapeHtml(field.value)}</span><span class="you-field-icon" aria-hidden="true">${icons.copy}${icons.check}</span></button>`;
}

function youMarkup() {
  const profile = state.quickFillProfile;
  if (!profile) {
    if (state.quickFillError) return settingsTrouble("Couldn't load your profile.", state.quickFillError, '<button class="secondary-button interactive" type="button" data-you-retry>Retry</button>');
    return '<div class="you-loading skeleton" aria-hidden="true"></div>';
  }
  if (state.profileEdit) {
    return `<div class="you-edit-bar"><span class="quick-fill-save-state" role="status">${escapeHtml(state.quickFillSaveState || "Changes save automatically")}</span><button class="secondary-button interactive" type="button" data-you-done>Done</button></div>${quickFillEditorMarkup("page", { job: null, data: false })}`;
  }
  const who = identity(profile);
  const head = `<header class="you-head"><span class="you-monogram" aria-hidden="true">${who.initials ? escapeHtml(who.initials) : icons.profile}</span><div class="you-who"><p class="you-name${who.name ? "" : " is-empty"}">${escapeHtml(who.name || "Your name")}</p>${who.line ? `<p class="you-line">${escapeHtml(who.line)}</p>` : ""}</div><button class="icon-button interactive" type="button" data-you-edit aria-label="Edit profile" title="Edit">${icons.pencil}</button></header>`;
  const fields = youFields(profile);
  const setup = profile.fields?.length
    ? '<button class="secondary-button interactive" type="button" data-you-edit>Fill in</button>'
    : `<button class="secondary-button interactive" type="button" data-quick-fill-setup${state.quickFillSetupSaving || state.quickFillContextPendingKey ? " disabled" : ""}>Set up</button>`;
  const fieldBox = fields.length
    ? `<div class="settings-box you-fields">${fields.map(youFieldMarkup).join("")}</div>`
    : settingsTrouble(profile.fields?.length ? "Nothing filled in yet." : "No details yet.", "What you paste into applications, one click to copy.", setup);
  const now = Date.now();
  const documents = (profile.documents || []).map((document) => youItemMarkup("documents", document, document.name, documentDetail(document, now), document.default ? '<span class="settings-pill">Default</span>' : ""));
  const answers = [
    ...(profile.answer_templates || []).map((template) => youItemMarkup("answer_templates", template, template.name, `Template · ${countLabel(wordCount(template.body), "word")}`)),
    ...(profile.stories || []).map((story) => youItemMarkup("stories", story, story.title, `Story · ${countLabel(storyWords(story), "word")}`)),
  ];
  const box = (rows) => rows.length ? `<div class="settings-box you-items">${rows.join("")}</div>` : "";
  const adds = `<div class="you-adds">${[["documents", "Add resume"], ["answer_templates", "Add answer"], ["stories", "Add story"]].map(([kind, label]) => `<button class="ghost-button interactive" type="button" data-you-add="${kind}">${icons.plus}<span>${label}</span></button>`).join("")}</div>`;
  return `${head}${fieldBox}${box(documents)}${box(answers)}${adds}`;
}

function renderProfileYou() {
  const surface = document.querySelector("#profile-quick-fill");
  if (!surface) return;
  keepSurface(surface, () => { surface.innerHTML = youMarkup(); });
}

function setProfileEdit(on) {
  state.profileEdit = on;
  renderProfileYou();
  const surface = document.querySelector("#profile-quick-fill");
  if (on) { surface?.querySelector("[data-profile-kind]")?.focus({ preventScroll: true }); return; }
  surface?.querySelector("[data-you-edit]")?.focus({ preventScroll: true });
  document.querySelector("#you")?.scrollIntoView({ block: "nearest" });
}

function addFromProfile(kind) {
  state.profileEdit = true;
  renderProfileYou();
  const input = document.querySelector(`#profile-quick-fill [data-profile-add-input="${kind}"]`);
  input?.focus({ preventScroll: true });
  input?.scrollIntoView({ block: "center" });
}

function openFromProfile(item) {
  const c = item && profileContext(item);
  if (c) openProfileItem(c, profileOpenRole[c.kind]);
}

let copyFlashTimer = 0;

async function copyYouField(button) {
  const field = (state.quickFillProfile?.fields || []).find((item) => item.key === button.dataset.youCopy);
  if (!field) return;
  const label = field.label || field.key;
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    const manual = copyTextFallback(field.value);
    if (manual) {
      manual.setAttribute("aria-label", `${label}; press Control C to copy`);
      showSnackbar("Couldn't copy. Text selected.");
      setTimeout(() => manual.remove(), 6000);
      return;
    }
  }
  clearTimeout(copyFlashTimer);
  routeView.querySelectorAll(".you-field.is-copied").forEach((node) => node.classList.remove("is-copied"));
  button.classList.add("is-copied");
  announce(`${label} copied.`);
  copyFlashTimer = setTimeout(() => button.classList.remove("is-copied"), 1600);
}

// --- profile: ranking ---

function autoRuleName(rule) {
  return ruleSentence(rule).slice(0, 120);
}

function rankChipMarkup(rule) {
  const points = Math.abs(Number(rule.value) || 0);
  return `<span class="rank-chip${rule.enabled ? "" : " is-paused"}" data-rule-id="${rule.id}"><button class="rank-chip-main interactive" type="button" data-menu-trigger aria-haspopup="menu" aria-expanded="false" title="${escapeHtml(ruleSentence(rule))}">${companyLogoMarkup(rule.pattern, "company-monogram rank-logo")}<span class="rank-chip-name">${escapeHtml(rule.pattern)}</span><span class="visually-hidden">, ${points} points${rule.enabled ? "" : ", paused"}</span></button><button class="rank-chip-remove interactive" type="button" data-rule-remove="${rule.id}" aria-label="Remove ${escapeHtml(rule.pattern)}" title="Remove">${icons.close}</button></span>`;
}

function ruleRowMarkup(rule) {
  const own = rule.name && rule.name !== autoRuleName(rule) ? rule.name : "";
  const id = `rule-${rule.id}`;
  return `<div class="setting-row rule-row${rule.enabled ? "" : " is-paused"}" data-rule-id="${rule.id}">${settingCopy(ruleSentence(rule), own, id)}<input class="switch" id="${id}-on" type="checkbox" role="switch" data-rule-toggle="${rule.id}" aria-labelledby="${id}-title"${rule.enabled ? " checked" : ""}>${moreButtonMarkup(rule.name)}</div>`;
}

function rankingMarkup() {
  if (state.rulesError) return settingsSection("ranking", "Ranking", settingsTrouble("Couldn't load ranking rules.", state.rulesError, '<button class="secondary-button interactive" type="button" data-retry-rules>Retry</button>'));
  if (!state.rules) return settingsSection("ranking", "Ranking", '<div class="settings-loading skeleton" aria-hidden="true"></div>');
  const { boosts, buries, rows } = rankRules(state.rules);
  const group = (kind, title, detail, list) => `<div class="setting-row is-stacked">${settingCopy(title, detail, kind)}<div class="rank-chips" role="group" aria-labelledby="${kind}-title">${list.map(rankChipMarkup).join("")}<button class="rank-add interactive" id="rank-add-${kind}" type="button" data-rank-add="${kind}">${icons.plus}<span>Add<span class="visually-hidden"> to ${title}</span></span></button></div></div>`;
  const ruleBox = rows.length ? `<div class="settings-box">${rows.map(ruleRowMarkup).join("")}</div>` : "";
  return settingsSection("ranking", "Ranking", `<div class="settings-box">${group("boost", "Boost", "Float these to the top", boosts)}${group("bury", "Bury", "Sink these to the bottom", buries)}</div>${ruleBox}<button class="ghost-button interactive settings-add" id="rule-add" type="button" data-rule-add>${icons.plus}<span>Add rule</span></button>`);
}

async function createRule(payload) {
  const { body, error } = await companyWrite("/api/v1/rules", { method: "POST", body: JSON.stringify(payload) }, "Couldn't add the rule.");
  if (error) return { error };
  jobsWriteLanded();
  state.rules = [...(state.rules || []), body.rule];
  if (routeRoot() === "profile") renderProfile();
  state.loaded = false;
  loadInbox();
  return { rule: body.rule };
}

function companyChoices() {
  return [...new Set(state.jobs.map((job) => job.company).filter(Boolean))].sort((a, b) => a.localeCompare(b)).slice(0, 400);
}

// one company, one spot; two rules would stack their points
function rankedRule(pattern, except = null) {
  const key = String(pattern).trim().toLowerCase();
  return (state.rules || []).find((rule) => rule.kind === "boost_company" && rule.id !== except && String(rule.pattern).trim().toLowerCase() === key) || null;
}

function addRankRule(bury) {
  const kind = bury ? "bury" : "boost";
  let added = null;
  openEditor({
    title: bury ? "Bury a company" : "Boost a company", submit: "Add", always: true,
    focusBack: () => (added ? ruleFocus(added)() : document.querySelector(`#rank-add-${kind}`)?.focus({ preventScroll: true })),
    fields: [
      { name: "pattern", label: "Company", value: "", required: true, maxlength: 120, list: companyChoices() },
      { name: "points", label: "Points", value: "25", type: "number", min: 1, max: 100, required: true, inputmode: "numeric", help: bury ? "How far it sinks, 1 to 100." : "How far it rises, 1 to 100." },
    ],
    async save(changes) {
      const pattern = String(changes.pattern ?? "").trim();
      const value = rankPoints(changes.points ?? "25", bury);
      if (!pattern) return "Enter a company.";
      if (value === null) return "Points must be a whole number from 1 to 100.";
      const taken = rankedRule(pattern);
      if (taken) return `${taken.pattern} is already in ${Number(taken.value) < 0 ? "Bury" : "Boost"}.`;
      const rule = { kind: "boost_company", pattern, value: String(value) };
      const result = await createRule({ ...rule, name: autoRuleName(rule) });
      if (result.error) return result.error;
      added = result.rule.id;
      showSnackbar(`${pattern} added to ${bury ? "Bury" : "Boost"}.`);
      return "";
    },
  });
}

function addTitleRule() {
  let added = null;
  openEditor({
    title: "Add rule", submit: "Add", always: true,
    focusBack: () => (added ? ruleFocus(added)() : document.querySelector("#rule-add")?.focus({ preventScroll: true })),
    fields: [
      { name: "kind", label: "When a title has a phrase", value: "archive_title", options: TITLE_RULE_KINDS },
      { name: "pattern", label: "Phrase", value: "", required: true, maxlength: 120, help: "Matches ignore case." },
      { name: "value", label: "Tag", value: "", optional: true, maxlength: 40, help: ruleValueHelp("archive_title") },
    ],
    async save(changes) {
      const kind = changes.kind || "archive_title";
      const pattern = String(changes.pattern ?? "").trim();
      const value = kind === "tag_title" ? String(changes.value ?? "").trim() : "";
      if (!pattern) return "Enter a phrase.";
      if (kind === "tag_title" && !value) return "Enter the tag to add.";
      const rule = { kind, pattern, value };
      const result = await createRule({ ...rule, name: autoRuleName(rule) });
      if (result.error) return result.error;
      added = result.rule.id;
      showSnackbar("Rule added.");
      return "";
    },
  });
}

// an untouched name follows the rule
function renamedRule(rule, payload) {
  const next = { ...rule, ...payload };
  if (rule.name === autoRuleName(rule) && autoRuleName(next) !== rule.name) payload.name = autoRuleName(next);
  return payload;
}

function editRule(rule) {
  if (rule.kind === "boost_company") { editRankRule(rule); return; }
  openEditor({
    title: "Edit rule", intro: "Changes apply from now on. Jobs it already archived stay archived.",
    focusBack: ruleFocus(rule.id),
    fields: [
      { name: "kind", label: "When a title has a phrase", value: rule.kind, options: TITLE_RULE_KINDS },
      { name: "pattern", label: "Phrase", value: rule.pattern, required: true, maxlength: 120 },
      { name: "value", label: "Tag", value: rule.value, optional: true, maxlength: 40, help: ruleValueHelp(rule.kind) },
    ],
    save(changes) {
      const kind = changes.kind ?? rule.kind;
      if (kind === "tag_title" && !String(changes.value ?? rule.value ?? "").trim()) return Promise.resolve("Enter the tag to add.");
      return saveRuleEdit(rule.id, renamedRule(rule, { ...changes }), { message: "Rule updated.", undone: "Rule edit undone." });
    },
  });
}

function editRankRule(rule) {
  const bury = Number(rule.value) < 0;
  openEditor({
    title: `Edit ${rule.pattern}`, focusBack: ruleFocus(rule.id),
    fields: [
      { name: "pattern", label: "Company", value: rule.pattern, required: true, maxlength: 120, list: companyChoices() },
      { name: "points", label: "Points", value: String(Math.abs(Number(rule.value) || 0)), type: "number", min: 1, max: 100, required: true, inputmode: "numeric", help: bury ? "How far it sinks, 1 to 100." : "How far it rises, 1 to 100." },
    ],
    save(changes) {
      const payload = {};
      if (changes.pattern !== undefined) payload.pattern = changes.pattern.trim();
      if (changes.points !== undefined) {
        const value = rankPoints(changes.points, bury);
        if (value === null) return Promise.resolve("Points must be a whole number from 1 to 100.");
        payload.value = String(value);
      }
      if (payload.pattern === "") return Promise.resolve("Enter a company.");
      const taken = payload.pattern && rankedRule(payload.pattern, rule.id);
      if (taken) return Promise.resolve(`${taken.pattern} is already in ${Number(taken.value) < 0 ? "Bury" : "Boost"}.`);
      return saveRuleEdit(rule.id, renamedRule(rule, payload), { message: "Rule updated.", undone: "Rule edit undone." });
    },
  });
}

async function flipRankRule(rule) {
  const value = String(-Number(rule.value));
  const error = await saveRuleEdit(rule.id, renamedRule(rule, { value }), { message: `${rule.pattern} moved to ${Number(value) < 0 ? "Bury" : "Boost"}.`, undone: "Move undone." });
  if (error) showSnackbar(error);
  else ruleFocus(rule.id)();
}

// --- profile: tidy, alerts, look, data ---

function tidyMarkup() {
  const display = trackerDisplay();
  const days = [14, 21, 30, 45, 60];
  if (!days.includes(display.quietDays)) days.push(display.quietDays);
  const fold = `<div class="setting-row is-stacked">${settingCopy("Fold lanes", "Keeps the board about what's still open", "tidy-fold")}<span class="fold-chips" role="group" aria-labelledby="tidy-fold-title">${BOARD_LANES.map((lane) => `<label class="fold-chip"><input type="checkbox" id="tidy-fold-${lane}" data-tidy="fold" value="${lane}"${display.fold.includes(lane) ? " checked" : ""}><span>${escapeHtml(LANE_LABELS[lane])}</span></label>`).join("")}</span></div>`;
  return settingsSection("tidy", "Tidy", `<div class="settings-box">${[
    selectRow({ id: "tidy-quiet", title: "Move to No reply", detail: "After this long with no next step", options: days.sort((a, b) => a - b).map((value) => [value, countLabel(value, "day")]), value: display.quietDays, data: 'data-tidy="quietDays"' }),
    fold,
    switchRow({ id: "tidy-fade", title: "Fade cards as they wait", detail: "Quiet applications dim on the board", checked: display.fade, data: 'data-tidy="fade"' }),
    switchRow({ id: "tidy-stack", title: "Stack same company", checked: display.stack, data: 'data-tidy="stack"' }),
    switchRow({ id: "tidy-empty", title: "Fold empty lanes", checked: !display.emptyLanes, data: 'data-tidy="foldEmpty"' }),
    segmentRow({ id: "tidy-density", title: "Card density", options: DENSITIES, value: display.density, data: 'data-tidy="density"' }),
  ].join("")}</div>`);
}

function changeTidy(control) {
  const name = control.dataset.tidy;
  if (name === "fold") saveTrackerDisplay({ fold: [...routeView.querySelectorAll('[data-tidy="fold"]:checked')].map((box) => box.value) });
  else if (name === "foldEmpty") saveTrackerDisplay({ emptyLanes: !control.checked });
  else if (name === "quietDays") saveTrackerDisplay({ quietDays: Number(control.value) });
  else if (control.type === "checkbox") saveTrackerDisplay({ [name]: control.checked });
  else saveTrackerDisplay({ [name]: control.value });
}

function alertsMarkup() {
  const alerts = readAlerts(storedValue(ALERTS_KEY));
  return settingsSection("alerts", "Alerts", `<div class="settings-box">${ALERT_KINDS.map(([kind, label]) => switchRow({ id: `alert-${kind}`, title: label, checked: alerts[kind], data: `data-alert="${kind}"` })).join("")}</div>`);
}

function saveAlert(kind, on) {
  storeValue(ALERTS_KEY, JSON.stringify({ ...readAlerts(storedValue(ALERTS_KEY)), [kind]: on }));
  updateNotifications();
}

function lookMarkup() {
  const accent = readAccent(document.documentElement.dataset.accent);
  const swatches = `<span class="swatches" role="radiogroup" aria-labelledby="look-accent-title">${ACCENTS.map(([value, label]) => `<label class="swatch" data-swatch="${value}" title="${label}"><input type="radio" id="look-accent-${value}" name="look-accent" value="${value}" data-look="accent" aria-label="${label}"${accent === value ? " checked" : ""}><span aria-hidden="true"></span></label>`).join("")}</span>`;
  return settingsSection("look", "Look", `<div class="settings-box">${[
    segmentRow({ id: "look-theme", title: "Theme", options: THEMES, value: readTheme(storedValue("jobseer-theme")), data: 'data-look="theme"' }),
    `<div class="setting-row">${settingCopy("Accent", "", "look-accent")}${swatches}</div>`,
    selectRow({ id: "look-start", title: "Start on", options: START_ROUTES, value: readStart(storedValue(START_KEY)), data: 'data-look="start"' }),
    switchRow({ id: "look-celebrate", title: "Celebrations", detail: "Paper plane on apply, fan burst on offer", checked: storedValue(CELEBRATE_KEY) !== "off", data: 'data-look="celebrate"' }),
    state.aiOverviewFeature ? switchRow({ id: "look-ai", title: "AI summaries", detail: "A short read on each posting", checked: storedValue(AI_SUMMARIES_KEY) !== "off", data: 'data-look="ai"' }) : "",
  ].join("")}</div>`);
}

function applyTheme(theme) {
  const root = document.documentElement;
  const change = () => {
    if (theme === "system") delete root.dataset.theme; else root.dataset.theme = theme;
    // the browser chrome follows a forced theme too
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.content = THEME_COLORS[theme === "system" ? (meta.media.includes("light") ? "light" : "dark") : theme];
    }
  };
  // a crossfade, not a flash
  if (document.startViewTransition && root.dataset.motion !== "reduce") document.startViewTransition(change);
  else change();
  storeValue("jobseer-theme", theme === "system" ? null : theme);
}

function changeLook(control) {
  const name = control.dataset.look;
  if (name === "theme") applyTheme(readTheme(control.value));
  else if (name === "accent") {
    document.documentElement.dataset.accent = readAccent(control.value);
    storeValue("jobseer-accent", readAccent(control.value));
  } else if (name === "start") storeValue(START_KEY, readStart(control.value) === "/inbox" ? null : readStart(control.value));
  else if (name === "celebrate") storeValue(CELEBRATE_KEY, control.checked ? null : "off");
  else if (name === "ai") {
    storeValue(AI_SUMMARIES_KEY, control.checked ? null : "off");
    state.aiOverviewEnabled = state.aiOverviewFeature && control.checked;
  }
}

function dataMarkup() {
  return settingsSection("data", "Data", `<div class="settings-box">${[
    actionRow({ title: "Import LinkedIn connections", detail: "Shows who you know at each company", icon: icons.upload, data: "data-import-linkedin" }),
    actionRow({ title: "Export applications", detail: "Every application as a CSV", icon: icons.download, data: "data-profile-export-tracker" }),
    state.quickFillEnabled ? actionRow({ title: "Back up profile", detail: "Details, resumes, answers and stories as JSON", icon: icons.download, data: "data-you-export" }) : "",
    state.quickFillEnabled ? actionRow({ title: "Restore profile", detail: "From a JSON backup", icon: icons.upload, data: "data-you-import" }) : "",
  ].join("")}</div>${LINKEDIN_INPUT}<input id="profile-json" type="file" accept="application/json,.json" hidden>`);
}

async function exportAllApplications() {
  if (!state.trackerData) await loadTrackerData({ background: true });
  if (!state.trackerData) { showSnackbar(state.trackerError || "Couldn't load applications."); return; }
  exportTrackerCsv(state.trackerData.applications || []);
}

async function importConnections(file) {
  if (!file) return;
  if (!state.companiesData?.companies) await loadCompanies("");
  if (!state.companiesData?.companies) { showSnackbar(state.companiesError || "Couldn't load companies."); return; }
  importLinkedInCsv(file);
}

// --- profile: page ---

function profileNavMarkup(ids) {
  const links = ids.map((id) => {
    const [, label, icon] = PROFILE_SECTIONS.find(([key]) => key === id);
    return `<li><a class="settings-nav-item interactive" href="/profile#${id}" data-settings-jump="${id}">${icons[icon]}<span>${label}</span></a></li>`;
  }).join("");
  return `<nav class="settings-nav" aria-label="Profile sections" data-ids="${ids.join(" ")}"><ul>${links}</ul></nav>`;
}

function markSettingsNav(id) {
  for (const link of routeView.querySelectorAll("[data-settings-jump]")) {
    if (link.dataset.settingsJump !== id) { link.removeAttribute("aria-current"); continue; }
    link.setAttribute("aria-current", "true");
    // the phone strip scrolls sideways, so keep the current one in view
    const strip = link.closest(".settings-nav");
    if (strip && strip.scrollWidth > strip.clientWidth) {
      const left = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
      strip.scrollTo({ left: Math.max(0, left), behavior: document.documentElement.dataset.motion === "reduce" ? "auto" : "smooth" });
    }
  }
}

// sections come and go with features
function syncProfileNav() {
  const page = routeView.querySelector(".settings-page");
  if (!page) return;
  const ids = [...page.querySelectorAll("[data-settings-section]")].map((section) => section.id);
  const nav = page.querySelector(".settings-nav");
  if (nav?.dataset.ids === ids.join(" ")) return;
  if (nav) nav.outerHTML = profileNavMarkup(ids);
  else page.querySelector(".settings-column")?.insertAdjacentHTML("beforebegin", profileNavMarkup(ids));
  const id = ids.includes(settingsPin) ? settingsPin : currentSetting();
  if (id) markSettingsNav(id);
}

// a jump owns the highlight until the reader scrolls on their own
let settingsPin = "";
let settingsSpyFrame = 0;

function jumpToSetting(id, { smooth = true } = {}) {
  const section = document.getElementById(id);
  if (!section?.matches("[data-settings-section]")) return;
  settingsPin = id;
  markSettingsNav(id);
  section.scrollIntoView({ block: "start", behavior: smooth && document.documentElement.dataset.motion !== "reduce" ? "smooth" : "auto" });
  history.replaceState(history.state, "", `/profile#${id}`);
  section.querySelector(".settings-heading, h2")?.focus({ preventScroll: true });
}

function currentSetting() {
  const sections = [...routeView.querySelectorAll("[data-settings-section]")];
  if (!sections.length) return "";
  const line = routeView.getBoundingClientRect().top + 120;
  let current = sections[0];
  for (const section of sections) if (section.getBoundingClientRect().top <= line) current = section;
  // the last short sections never reach the line
  if (routeView.scrollTop > 0 && routeView.scrollTop + routeView.clientHeight >= routeView.scrollHeight - 2) current = sections.at(-1);
  return current.id;
}

function spySettings() {
  settingsSpyFrame = 0;
  if (settingsPin || routeRoot() !== "profile") return;
  const id = currentSetting();
  if (id && !routeView.querySelector(`[data-settings-jump="${id}"][aria-current]`)) markSettingsNav(id);
}

routeView.addEventListener("scroll", () => {
  if (!settingsSpyFrame && routeRoot() === "profile") settingsSpyFrame = requestAnimationFrame(spySettings);
}, { passive: true });

// a deep link waits for its section
function consumeProfileHash() {
  const id = state.profileHashPending;
  if (!id || !document.getElementById(id)?.matches("[data-settings-section]")) return;
  state.profileHashPending = "";
  requestAnimationFrame(() => { jumpToSetting(id, { smooth: false }); holdSetting(id); });
}

// sections above a deep link still load, so keep it in place until the reader moves
const settingHold = { id: "", until: 0, observer: null };

function holdSetting(id, until = performance.now() + 3000) {
  releaseSettingHold();
  const column = routeView.querySelector(".settings-column");
  if (!column || typeof ResizeObserver !== "function" || performance.now() > until) return;
  settingHold.id = id;
  settingHold.until = until;
  settingHold.observer = new ResizeObserver(() => {
    const section = document.getElementById(settingHold.id);
    if (!section || routeRoot() !== "profile" || performance.now() > settingHold.until) { releaseSettingHold(); return; }
    section.scrollIntoView({ block: "start" });
  });
  settingHold.observer.observe(column);
}

function releaseSettingHold() {
  settingHold.observer?.disconnect();
  settingHold.observer = null;
  settingHold.id = "";
}

for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
  routeView.addEventListener(type, () => { releaseSettingHold(); settingsPin = ""; }, { passive: true });
}

// partial, so a save elsewhere keeps the editor and its focus
function refreshProfile() {
  const kept = companyFocusPath();
  const ranking = document.querySelector("#ranking");
  if (ranking) ranking.outerHTML = rankingMarkup();
  renderProfileYou();
  syncProfileNav();
  restoreCompanyFocus(kept);
  consumeProfileHash();
}

function renderProfile({ focus = false } = {}) {
  document.title = "Profile · JobSeer";
  const page = routeView.querySelector(":scope > .settings-page");
  if (page && !focus && Boolean(page.querySelector("#you")) === state.quickFillEnabled) { refreshProfile(); return; }
  // a fresh load or back/forward has no focus flag but still names a section
  if (focus || !page) state.profileHashPending = decodeURIComponent(window.location.hash.slice(1));
  const kept = focus ? null : companyFocusPath();
  const you = state.quickFillEnabled ? `<section class="settings-section you-section" id="you" aria-labelledby="you-heading" data-settings-section><h2 class="visually-hidden" id="you-heading" tabindex="-1">You</h2><div class="you-surface" id="profile-quick-fill">${youMarkup()}</div></section>` : "";
  routeView.innerHTML = `<section class="settings-page profile-page" aria-labelledby="profile-title"><h1 class="visually-hidden" id="profile-title" tabindex="-1">Profile</h1><div class="settings-column">${you}${scanMarkup(scan.view())}${rankingMarkup()}${tidyMarkup()}${alertsMarkup()}${lookMarkup()}${dataMarkup()}</div></section>`;
  const surface = document.querySelector("#profile-quick-fill");
  if (surface) bindQuickFillSurface(surface);
  if (focus) settingsPin = "";
  syncProfileNav();
  // the old column went with the old markup
  if (settingHold.id) holdSetting(settingHold.id, settingHold.until);
  if (!focus) restoreCompanyFocus(kept);
  else if (!document.getElementById(state.profileHashPending)?.matches("[data-settings-section]")) document.querySelector("#profile-title")?.focus({ preventScroll: true });
  consumeProfileHash();
  openScan();
}

routeView.addEventListener("click", (event) => {
  if (routeRoot() !== "profile") return;
  const target = event.target;
  const jump = target.closest("[data-settings-jump]");
  if (jump) { event.preventDefault(); jumpToSetting(jump.dataset.settingsJump); return; }
  const copy = target.closest("[data-you-copy]");
  if (copy) { copyYouField(copy); return; }
  if (target.closest("[data-you-edit]")) { setProfileEdit(true); return; }
  if (target.closest("[data-you-done]")) { setProfileEdit(false); return; }
  if (target.closest("[data-you-retry]")) { state.quickFillError = ""; renderProfileYou(); loadQuickFillData(); return; }
  const add = target.closest("[data-you-add]");
  if (add) { addFromProfile(add.dataset.youAdd); return; }
  const open = target.closest("[data-you-open]");
  if (open) { openFromProfile(open.closest(".profile-item")); return; }
  const rank = target.closest("[data-rank-add]");
  if (rank) { addRankRule(rank.dataset.rankAdd === "bury"); return; }
  if (target.closest("[data-rule-add]")) { addTitleRule(); return; }
  const remove = target.closest("[data-rule-remove]");
  if (remove) {
    const rule = (state.rules || []).find((item) => String(item.id) === remove.dataset.ruleRemove);
    if (rule) deleteRule(rule);
    return;
  }
  if (target.closest("[data-profile-export-tracker]")) { exportAllApplications(); return; }
  if (target.closest("[data-you-export]")) { exportQuickFillProfile(); return; }
  if (target.closest("[data-you-import]")) document.querySelector("#profile-json")?.click();
});

routeView.addEventListener("change", (event) => {
  if (routeRoot() !== "profile") return;
  const control = event.target;
  if (control.matches("[data-tidy]")) changeTidy(control);
  else if (control.matches("[data-alert]")) saveAlert(control.dataset.alert, control.checked);
  else if (control.matches("[data-look]")) changeLook(control);
  else if (control.id === "profile-json" && control.files?.[0]) {
    const [file] = control.files;
    control.value = "";
    importQuickFillProfile(file);
  }
});

// --- manual scan ---

// the sidebar's scan line: running now, the next scheduled run, or the last one
const scanFooter = document.querySelector("#scan-footer");
let scanFooterTimer = 0;

async function refreshScanFooter() {
  clearTimeout(scanFooterTimer);
  if (!scanFooter || !state.scanEnabled || document.hidden) return;
  let data = null;
  try {
    const response = await fetch("/api/v1/scan-runs", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
    if (response.ok) data = await response.json();
  } catch {}
  paintScanFooter(data);
  scanFooterTimer = setTimeout(refreshScanFooter, data?.running ? 15000 : 60000);
}

function paintScanFooter(data) {
  const now = Date.now();
  const next = Date.parse(data?.next_scheduled_at || "");
  const last = Date.parse((data?.runs || []).find((run) => run.state !== "running" && run.finished_at)?.finished_at || "");
  // agoShort measures a gap, so next-scan time is the gap from now to then
  const [text, label] = data?.running ? ["Scanning", "Scan running"]
    : next > now ? [`in ${agoShort(now, next)}`, `Next scan in ${agoShort(now, next)}`]
    : last ? [`${agoShort(last, now)} ago`, `Last scan ${agoShort(last, now)} ago`]
    : ["", ""];
  scanFooter.hidden = !text;
  scanFooter.toggleAttribute("data-running", Boolean(data?.running));
  scanFooter.querySelector("#scan-footer-text").textContent = text;
  scanFooter.setAttribute("aria-label", label);
  scanFooter.title = label;
}

const scan = createScanController({
  fetchEnabled: async () => {
    const response = await fetch("/api/v1/session", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
    return response.ok && Boolean((await response.json()).features?.scan_run);
  },
  fetchRuns: async (signal) => {
    const response = await fetch("/api/v1/scan-runs", { signal, credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("scan status unavailable");
    return response.json();
  },
  startRun: async () => {
    const response = await fetch("/api/v1/scan-runs", {
      method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": state.csrf, Accept: "application/json" },
    });
    const body = [202, 429].includes(response.status) ? await response.json().catch(() => ({})) : {};
    return { status: response.status, retryAfter: response.headers.get("Retry-After"), retryAfterBody: body.retry_after, runId: body.run?.id };
  },
  onChange: () => { paintScan(); if (scan.view().running !== scanFooter?.hasAttribute("data-running")) refreshScanFooter(); },
  announce: (message) => announce(message),
  isOpen: () => routeRoot() === "profile",
});
let scanOpened = false;

function openScan() {
  if (scanOpened) return;
  scanOpened = true;
  scan.open();
}

function closeScan() {
  if (!scanOpened) return;
  scanOpened = false;
  scan.close();
}

// swap only this section
function paintScan() {
  if (routeRoot() !== "profile") return;
  const html = scanMarkup(scan.view());
  const host = document.querySelector("#scan");
  const active = host?.contains(document.activeElement) ? document.activeElement : null;
  const held = active?.getAttributeNames().find((name) => name.startsWith("data-scan-")) || null;
  const heldId = active?.id || "";
  if (host) {
    if (html) host.outerHTML = html; else host.remove();
  } else if (html) {
    const you = document.querySelector("#you");
    if (you) you.insertAdjacentHTML("afterend", html);
    else document.querySelector(".settings-column")?.insertAdjacentHTML("afterbegin", html);
  }
  syncProfileNav();
  consumeProfileHash();
  const wanted = { confirm: "[data-scan-confirm]", start: "[data-scan-start]" }[scan.consumeFocus()] || (held && `[${held}]`);
  if (!wanted) {
    // a repaint keeps the heading a deep link focused
    if (heldId && document.activeElement === document.body) document.getElementById(heldId)?.focus({ preventScroll: true });
    return;
  }
  // a disabled button cannot hold focus
  const usable = (selector) => { const node = document.querySelector(`#scan ${selector}`); return Boolean(node) && !node.disabled; };
  const target = focusTarget(wanted, usable);
  if (target) document.querySelector(`#scan ${target}`).focus({ preventScroll: true });
}

routeView.addEventListener("click", (event) => {
  if (event.target.closest("[data-scan-start]")) scan.askConfirm();
  else if (event.target.closest("[data-scan-confirm]")) scan.confirm();
  else if (event.target.closest("[data-scan-cancel]")) scan.cancel();
  else if (event.target.closest("[data-scan-retry]")) scan.retry();
});
routeView.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && event.target.closest(".scan-confirm")) { event.preventDefault(); scan.cancel(); }
});

async function loadRules() {
  if (state.rulesLoading) return;
  state.rulesLoading = true; state.rulesError = "";
  try {
    const response = await fetch("/api/v1/rules", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Rules did not respond.");
    const body = await response.json();
    state.rules = body.rules || [];
    state.rulesOrderRevision = body.order_revision ?? 0;
  } catch (error) {
    state.rulesError = error instanceof Error ? error.message : "Rules did not respond.";
  } finally {
    state.rulesLoading = false;
    if (routeRoot() === "profile") renderProfile();
  }
}

async function toggleRule(id, enabled) {
  try {
    const response = await fetch(`/api/v1/rules/${id}`, {
      method: "PUT", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The rule could not be updated.");
    jobsWriteLanded();
    const saved = (await response.json()).rule;
    state.rules = (state.rules || []).map((rule) => rule.id === saved.id ? saved : rule);
    renderProfile(); state.loaded = false; await loadInbox();
    showSnackbar(enabled ? "Rule enabled." : "Rule paused.");
  } catch (error) { renderProfile(); showSnackbar(error instanceof Error ? error.message : "The rule could not be updated."); }
}

async function undoRuleAction(id) {
  try {
    const response = await fetch(`/api/v1/rule-actions/${id}/undo`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The rule action could not be undone.");
    jobsWriteLanded();
    const job = state.jobs.find((item) => item.rule_action_id === Number(id));
    if (job) Object.assign(job, { status: "new", archived_by_rule: null, rule_action_id: null });
    renderInbox({ focus: true }); showSnackbar("Rule archive undone.");
  } catch (error) { showSnackbar(error instanceof Error ? error.message : "The rule action could not be undone."); }
}

// --- rules ---

function ruleFocus(id) {
  return recordFocus(`:is(.rule-row, .rank-chip)[data-rule-id="${id}"]`, "#ranking-heading");
}

// next in its own group, else that group's add button
function ruleRemovalFocus(rule) {
  const { boosts, buries, rows } = rankRules(state.rules || []);
  const chip = rule.kind === "boost_company";
  const bury = chip && Number(rule.value) < 0;
  const group = chip ? (bury ? buries : boosts) : rows;
  return focusAfterRemoval(group.map((item) => String(item.id)), [String(rule.id)], chip ? ".rank-chip" : ".rule-row", "data-rule-id", chip ? `#rank-add-${bury ? "bury" : "boost"}` : "#rule-add");
}

function placeRule(rule) {
  const list = state.rules || [];
  const index = list.findIndex((item) => item.id === rule.id);
  if (index >= 0) list[index] = rule;
  if (routeRoot() === "profile") renderProfile();
}

// undo sends the old rule back
async function saveRuleEdit(id, payload, { message = "", undone = "", offer = true, aliasFrom = null } = {}) {
  const { status, body, error } = await companyWrite(`/api/v1/rules/${id}`, { method: "PATCH", body: JSON.stringify(payload) }, "Couldn't save the rule. Retry shortly.");
  if (status === 404) return "This rule was deleted in another tab.";
  // show what the other tab saved
  if (status === 409 && body.rule) { placeRule(body.rule); return "It changed in another tab, so it now shows that version."; }
  if (error) return error;
  placeRule(body.rule);
  jobsWriteLanded();
  if (aliasFrom !== null) revisionAliases.set(`rule:${id}@${aliasFrom}`, body.rule.revision);
  if (offer) {
    // a kind change clears the value
    const restore = pickFields(body.previous, ["name", "kind", "pattern", "value"]);
    const after = body.rule.revision;
    offerUndoSnackbar(message, [`rule:${id}`], async () => {
      restore.expected_revision = currentRevision(`rule:${id}`, after);
      const failed = await saveRuleEdit(id, restore, { offer: false, aliasFrom: body.previous.revision });
      showSnackbar(failed ? `Couldn't undo. ${failed}` : undone);
    }, { latest: `rule:${id}` });
  }
  return "";
}

async function saveRuleOrder(order, before, rule, { offer = true } = {}) {
  const byId = new Map((state.rules || []).map((item) => [item.id, item]));
  // chips and rows count apart
  const group = order.filter((id) => (byId.get(id)?.kind === "boost_company") === (rule.kind === "boost_company"));
  const position = group.indexOf(rule.id) + 1;
  state.rules = order.map((id) => byId.get(id)).filter(Boolean);
  renderProfile();
  ruleFocus(rule.id)();
  announce(`${rule.name} moved to position ${position} of ${group.length}.`);
  // a stale tab gets a 409
  const { status, body, error } = await companyWrite("/api/v1/rules/order", { method: "PUT", body: JSON.stringify({ ids: order, expected_revision: state.rulesOrderRevision }) }, "Couldn't reorder the rules.");
  if (error) {
    const text = status === 409 ? "The rules changed in another tab, so they've reloaded." : `${error} Change undone.`;
    state.rules = before.map((id) => byId.get(id)).filter(Boolean);
    if (status === 409) { state.rules = null; loadRules(); } else { renderProfile(); ruleFocus(rule.id)(); }
    assertiveRegion.textContent = text;
    showSnackbar(text);
    return false;
  }
  state.rulesOrderRevision = body.order_revision;
  jobsWriteLanded();
  if (offer) offerUndoSnackbar(`Moved ${rule.name} to position ${position}.`, ["rules-order"], async () => {
    if (await saveRuleOrder(before, order, rule, { offer: false })) showSnackbar("Move undone.");
  }, { latest: "rules-order" });
  return true;
}

function moveRule(c, to) {
  const before = (state.rules || []).map((item) => item.id);
  const order = rowOrder(state.rules || [], c.rule.id, to);
  if (order.join() !== before.join()) saveRuleOrder(order, before, c.rule);
}

async function deleteRule(rule) {
  const list = state.rules || [];
  const index = list.findIndex((item) => item.id === rule.id);
  if (index < 0) return;
  // carrel: next in the group, else previous
  const focus = ruleRemovalFocus(rule);
  list.splice(index, 1);
  renderProfile();
  focus();
  const { status, error } = await companyWrite(`/api/v1/rules/${rule.id}`, { method: "DELETE" }, "Couldn't delete the rule.");
  // another tab got there first
  if (status === 404) { showSnackbar("Already deleted in another tab."); return; }
  if (error) {
    list.splice(index, 0, rule);
    renderProfile();
    ruleFocus(rule.id)();
    assertiveRegion.textContent = `${error} Change undone.`;
    showSnackbar(`${error} Change undone.`);
    return;
  }
  jobsWriteLanded();
  offerUndoSnackbar(rule.kind === "boost_company" ? `${rule.pattern} removed.` : "Rule deleted.", [`rule:${rule.id}`, "rules-order"], () => restoreRule(rule));
}

async function restoreRule(rule) {
  const { status, error } = await companyWrite(`/api/v1/rules/${rule.id}/restore`, { method: "POST", body: "{}" }, "Couldn't restore the rule.");
  if (status === 404) { showSnackbar("Already restored in another tab."); return; }
  if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
  // its old place comes back
  state.rules = null;
  await loadRules();
  if (document.activeElement === document.body || !routeView.contains(document.activeElement)) ruleFocus(rule.id)();
  jobsWriteLanded();
  showSnackbar(rule.kind === "boost_company" ? `${rule.pattern} restored.` : "Rule restored.");
}

async function loadCompanies(name = companyNameFromRoute()) {
  // a write landed mid load
  if (state.companiesLoading) { state.companiesReload = true; return; }
  state.peopleEpoch += 1;
  state.companiesLoading = true; state.companiesError = ""; state.companyLoadedName = name;
  const timer = setTimeout(() => { state.companiesShowLoader = true; if (routeRoot() === "companies") renderCompanies(); }, 300);
  try {
    const params = name ? `?${new URLSearchParams({ name })}` : "";
    const response = await fetch(`/api/v1/companies${params}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Companies did not respond.");
    const data = await response.json();
    // the route moved on mid load
    if (name === companyNameFromRoute()) state.companiesData = data;
    else state.companiesReload = true;
  } catch (error) {
    state.companiesError = error instanceof Error ? error.message : "Companies did not respond.";
  } finally {
    clearTimeout(timer); state.companiesLoading = false; state.companiesShowLoader = false;
    if (state.companiesReload) { state.companiesReload = false; loadCompanies(); }
    else if (routeRoot() === "companies") {
      const focus = state.companiesFocusPending;
      state.companiesFocusPending = false;
      renderCompanies({ focus });
    }
  }
}

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted && character === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { row.push(field); field = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field); if (row.some((value) => value.trim())) rows.push(row); row = []; field = "";
    } else field += character;
  }
  row.push(field); if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

async function importLinkedInCsv(file) {
  if (!file || !state.companiesData?.companies) return;
  try {
    const rows = parseCsv(await file.text());
    if (rows.length < 2) throw new Error("The CSV has no connection rows.");
    const headerRow = rows.findIndex((values) => {
      const headers = values.map((value) => value.trim().toLowerCase());
      return (headers.includes("company") || headers.includes("company name"))
        && (headers.includes("name") || headers.includes("first name"));
    });
    if (headerRow < 0) throw new Error("The CSV needs Company and Name columns.");
    const headers = rows[headerRow].map((value) => value.trim().toLowerCase());
    const indexOf = (...names) => names.map((name) => headers.indexOf(name)).find((index) => index >= 0) ?? -1;
    const companyIndex = indexOf("company", "company name");
    const firstIndex = indexOf("first name"); const lastIndex = indexOf("last name");
    const nameIndex = indexOf("name"); const titleIndex = indexOf("position", "title");
    const urlIndex = indexOf("url", "linkedin url"); const emailIndex = indexOf("email address", "email");
    if (companyIndex < 0 || (nameIndex < 0 && firstIndex < 0)) throw new Error("The CSV needs Company and Name columns.");
    const companies = new Map(state.companiesData.companies.flatMap((company) => (company.match_keys || [company.key]).map((key) => [key, company.name])));
    const dataRows = rows.slice(headerRow + 1);
    const contacts = dataRows.map((values) => {
      const company = companies.get(normalizeCompany(values[companyIndex] || ""));
      const name = nameIndex >= 0 ? values[nameIndex] : `${values[firstIndex] || ""} ${values[lastIndex] || ""}`.trim();
      return company && name ? { company, name, title: values[titleIndex] || "", linkedin_url: values[urlIndex] || "", email: values[emailIndex] || "" } : null;
    }).filter(Boolean);
    let imported = 0;
    for (let index = 0; index < contacts.length; index += 100) {
      const response = await fetch("/api/v1/connections/import", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
        body: JSON.stringify({ contacts: contacts.slice(index, index + 100) }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Connections could not be imported.");
      imported += (await response.json()).imported || 0;
    }
    const unmatched = dataRows.length - contacts.length;
    state.companiesData = null; await loadCompanies("");
    state.loaded = false; await loadInbox();
    showSnackbar(`Imported ${imported} matched ${imported === 1 ? "connection" : "connections"}${unmatched ? `; ${unmatched} unmatched kept out` : ""}.`);
  } catch (error) {
    showSnackbar(error instanceof Error ? error.message : "Connections could not be imported.");
  }
}

function writeNextStep(key, value, expected = null, reopen = null) {
  return companyWrite(`/api/v1/applications/${encodeURIComponent(key)}/next-step`, { method: "PUT", body: JSON.stringify(nextStepPayload(value, expected, reopen)) }, "The next step could not be saved.");
}

function placeNextStep(key, value, { force = false } = {}) {
  const job = state.trackerData?.applications?.find((item) => item.dedupe_key === key);
  if (job) job.next_step = value;
  const input = document.querySelector(`[data-next-step="${CSS.escape(key)}"]`);
  if (input && (force || input !== document.activeElement)) input.value = value;
}

// one write per job at a time
const nextStepSaves = new Map();

function queueNextStep(key, write) {
  const run = (nextStepSaves.get(key) || Promise.resolve()).then(write);
  nextStepSaves.set(key, run);
  return run;
}

function saveTrackerNextStep(key, value, input) {
  return queueNextStep(key, async () => {
    // the model only holds committed steps
    const previous = state.trackerData?.applications?.find((item) => item.dedupe_key === key)?.next_step || "";
    if (value.trim() === previous) return;
    input?.setAttribute("aria-busy", "true");
    const { status, body, error } = await writeNextStep(key, value, previous);
    input?.removeAttribute("aria-busy");
    if (status === 409) {
      placeNextStep(key, body.next_step ?? "", { force: true });
      showSnackbar("The next step changed elsewhere, so it now shows that version.");
      return;
    }
    if (error) {
      placeNextStep(key, previous, { force: true });
      showSnackbar(`${error} Previous value restored.`);
      return;
    }
    const saved = body.next_step ?? value.trim();
    const closed = body.closed_follow_ups || [];
    placeNextStep(key, saved);
    const message = `${saved ? "Next step saved" : "Next step cleared"}.`;
    // a stale undo gets a 409
    offerUndoSnackbar(message, [`next-step:${key}`], () => undoNextStep(key, previous, saved, closed), { latest: `next-step:${key}` });
    loadTrackerData({ background: true });
  });
}

function undoNextStep(key, before, after, closed = []) {
  return queueNextStep(key, async () => {
    // an empty list skips closing
    const { status, body, error } = await writeNextStep(key, before, after, closed);
    if (status === 409) {
      placeNextStep(key, body.next_step ?? after, { force: true });
      showSnackbar("Couldn't undo. The next step changed elsewhere, so it now shows that version.");
      return;
    }
    if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
    placeNextStep(key, body.next_step ?? before, { force: true });
    showSnackbar("Next step change undone.");
    loadTrackerData({ background: true });
  });
}

async function writeTrackerStatus(key, job, tracked, status) {
  if (status === "applied") {
    const response = await secureWrite(`/api/v1/applications/${encodeURIComponent(key)}/applied`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ document_id: null }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The status could not be saved.");
    jobsWriteLanded();
    const snapshot = (await response.json()).snapshot;
    Object.assign(job, { applied_at: snapshot.captured_at, resume_document_id: snapshot.resume_document_id, resume_name: snapshot.resume_name, queue_position: null });
  } else {
    const result = await patchJob(job, status);
    job.status = result.status;
    if (tracked) tracked.status = result.status;
    if (result.liveness) Object.assign(job, { liveness_status: result.liveness.status, liveness_evidence: result.liveness.evidence });
  }
}

// --- finish flourishes ---

trackPresses();

const motionReduced = () => document.documentElement.dataset.motion === "reduce";
const EASE_OUT = "cubic-bezier(.23, 1, .32, 1)";

// starts under the finger, else on the focused control, else on the job itself
function effectOrigin(key = "") {
  const press = pressPoint();
  if (press) return press;
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && active.getClientRects().length) return centerOf(active);
  const node = key ? [...document.querySelectorAll("[data-job-key], [data-tracker-key]")].find((item) => (item.dataset.jobKey || item.dataset.trackerKey) === key && item.getClientRects().length) : null;
  return node ? centerOf(node) : { x: innerWidth / 2, y: innerHeight / 2 };
}

// a nav icon on screen, or nothing while its bar is hidden
function navIcon(name) {
  const icon = document.querySelector(`.nav-item[data-nav="${name}"] svg`);
  return icon?.getClientRects().length ? icon : null;
}

// a first application gets a paper plane into the tracker, an offer a fan burst
function celebrate(status, previous, origin) {
  if (!origin || storedValue(CELEBRATE_KEY) === "off") return;
  const before = [previous].flat();
  if (status === "applied" && before.some((value) => !TRACKED_STATUSES.has(value))) {
    const target = navIcon("tracker");
    if (motionReduced()) { tint(target?.closest(".nav-item")); return; }
    flyPlane({ from: origin, to: target ? centerOf(target) : { x: innerWidth - 32, y: -32 }, markup: icons.send, onLand: () => tick(target) });
  } else if (status === "offer" && before.some((value) => value !== "offer")) {
    if (motionReduced()) glowAt({ at: origin }); else burstFan({ at: origin });
  }
}

// the badge waits for the logo flying into it
function holdQueueCount() {
  queueCountHeld += 1;
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    queueCountHeld -= 1;
    updateQueueCount();
  };
  setTimeout(release, 1500);
  return release;
}

function rowIdentity(node) {
  if (node.dataset.jobKey) return node.dataset.jobKey;
  if (node.classList.contains("new-divider")) return node.classList.contains("seen") ? "seen-divider" : "new-divider";
  return "";
}

// where the inbox rows sat before a decision repaints the list
function listSnapshot(keys, status) {
  const layer = document.querySelector("#job-list-layer");
  if (!layer || routeRoot() !== "inbox") return null;
  const rows = new Map();
  for (const node of layer.children) {
    const id = rowIdentity(node);
    if (id) rows.set(id, { node, top: node.getBoundingClientRect().top });
  }
  const view = document.querySelector("#job-viewport")?.getBoundingClientRect();
  const shown = (box) => box.width > 0 && view && box.top >= view.top && box.bottom <= view.bottom;
  const logos = keys.map((key) => rows.get(key)?.node.querySelector(".job-logo")).filter(Boolean)
    .map((logo) => ({ logo, box: logo.getBoundingClientRect() })).filter(({ box }) => shown(box));
  const pane = document.querySelector("#inbox-reading-pane");
  const paneLogo = keys.includes(pane?.dataset.jobKey) ? pane.querySelector(".detail-company-logo") : null;
  if (!logos.length && paneLogo?.getClientRects().length) logos.push({ logo: paneLogo, box: paneLogo.getBoundingClientRect() });
  const flying = status === "queued" && !motionReduced() && logos.length > 0 && Boolean(navIcon("queue"));
  return { keys, rows, logos, release: flying ? holdQueueCount() : null };
}

// rows that left slide off, the rest close the gap, a queued logo flies home
function playDecision(before, status) {
  if (!before) return;
  const reduce = motionReduced();
  const layer = document.querySelector("#job-list-layer");
  const now = new Map(layer ? [...layer.children].map((node) => [rowIdentity(node), node]) : []);
  const slots = [];
  for (const key of layer ? before.keys : []) {
    const old = before.rows.get(key);
    if (!old || now.has(key)) continue;
    const ghost = old.node;
    for (const name of ["data-offset", "data-job-key", "aria-current", "role"]) ghost.removeAttribute(name);
    ghost.tabIndex = -1;
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("row-ghost");
    ghost.classList.toggle("is-lifting", Boolean(before.release));
    // under the rest, so rows closing the gap draw over it
    layer.prepend(ghost);
    const box = ghost.getBoundingClientRect();
    const shift = `${old.top - box.top}px`;
    slots.push([old.top, old.top + box.height]);
    const away = reduce ? 0 : status === "queued" ? -24 : 24;
    ghost.animate([{ translate: `0 ${shift}` }, { translate: `${away}px ${shift}` }], { duration: 160, easing: EASE_OUT, fill: "forwards" });
    const exit = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "linear", fill: "forwards" });
    const drop = () => ghost.remove();
    exit.finished.then(drop, drop);
  }
  // the rest close the gap on a spring, starting as the ghost thins out.
  // reduced motion skips the travel and cross-fades whatever lands on a ghost
  const close = springCurve(0.3);
  for (const [id, node] of now) {
    const old = before.rows.get(id);
    const box = node.getBoundingClientRect();
    const shift = old ? old.top - box.top : 0;
    if (Math.abs(shift) < 1) continue;
    if (!reduce) node.animate([{ translate: `0 ${shift}px` }, { translate: "0 0" }], { ...close, delay: 70, fill: "backwards" });
    else if (slots.some(([top, bottom]) => box.top < bottom && box.bottom > top)) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "linear", fill: "backwards" });
  }
  if (status === "queued") {
    const badge = document.querySelector("#queue-count");
    const count = () => (badge && !badge.hidden && badge.getClientRects().length ? badge : null);
    const ring = () => tick(count() || navIcon("queue"));
    if (!before.release) { ring(); return; }
    // drops into the count it bumps, or the icon while the queue is empty
    const target = count() || navIcon("queue");
    let landed = false;
    const land = () => {
      if (landed) return;
      landed = true;
      before.release();
      ring();
    };
    // the loaded logo itself flies, a fresh copy would blink while its image reloads
    before.logos.slice(0, 3).forEach(({ logo, box }, index) => {
      const launch = () => {
        logo.replaceWith(logo.cloneNode(true));
        flyLogo({ clone: logo, box, to: target, onLand: land });
      };
      if (index) setTimeout(launch, index * 40); else launch();
    });
  } else if (status === "saved") {
    const tab = document.querySelector('[data-status-tab="saved"]');
    if (!tab?.getClientRects().length) return;
    dropRibbon(tab.querySelector("svg"));
    tick(tab.querySelector(".count"));
  }
}

// the saved tab's bookmark fills top down and drops into place, then lets go
function dropRibbon(svg) {
  const outline = svg?.querySelector("path");
  if (!outline) return;
  const fill = outline.cloneNode();
  fill.setAttribute("class", "ribbon-fill");
  svg.prepend(fill);
  const reduce = motionReduced();
  const frames = reduce
    ? [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .7 }, { opacity: 0 }]
    : [{ clipPath: "inset(0 0 100% 0)", easing: EASE_OUT }, { clipPath: "inset(0 0 0% 0)", offset: .2 }, { clipPath: "inset(0 0 0% 0)", opacity: 1, offset: .7 }, { clipPath: "inset(0 0 0% 0)", opacity: 0 }];
  const run = fill.animate(frames, { duration: 900 });
  if (!reduce) svg.animate([{ translate: "0 -2px" }, { translate: "0 0" }], { duration: 180, easing: EASE_OUT });
  const done = () => fill.remove();
  run.finished.then(done, done);
}

async function setTrackerStatus(key, status, { offerUndo = true, fallback = null, afterSave = null, onFail = null, undo = null, undoKeys = null } = {}) {
  const tracked = state.trackerData?.applications?.find((item) => item.dedupe_key === key);
  const job = state.jobs.find((item) => item.dedupe_key === key) || tracked || fallback;
  if (!job || job.status === status || state.statusSaving.has(key)) return;
  const previous = job.status;
  const origin = offerUndo ? effectOrigin(key) : null;
  state.statusSaving.add(key);
  job.status = status;
  if (tracked) tracked.status = status;
  if (routeRoot() === "tracker") renderTracker();
  if (routeRoot() === "inbox") renderSelectedJob();
  if (routeRoot() === "queue" && !state.applySession) renderQueue();
  celebrate(status, previous, origin);
  const settle = () => {
    state.statusSaving.delete(key);
    if (routeRoot() === "tracker") renderTracker();
    if (routeRoot() === "inbox") renderSelectedJob();
    if (routeRoot() === "queue" && !state.applySession) renderQueue();
  };
  try {
    await writeTrackerStatus(key, job, tracked, status);
    trackerWriteLanded();
  } catch (error) {
    job.status = previous; if (tracked) tracked.status = previous;
    onFail?.();
    settle();
    showSnackbar(`${error.message} Status restored.`);
    return;
  }
  // the server keeps the new status
  const placed = afterSave ? await afterSave().then(() => true, () => false) : true;
  await loadTrackerData({ background: true });
  settle();
  const offBoard = routeRoot() === "tracker" && !boardStatuses.includes(job.status);
  const moved = job.status === "archived" ? "Archived" : `Moved to ${statusLabel(job.status)}${offBoard ? ", off the tracker" : ""}`;
  const message = job.status === "archived" && status === "queued" ? "Posting closed; it cannot be queued." : placed ? `${moved}.` : `${moved}, but couldn't save its position.`;
  const plainUndo = () => setTrackerStatus(key, previous, { offerUndo: false, fallback: job });
  // closed postings leave both lists
  if (offerUndo) offerUndoSnackbar(message, placed ? undoKeys || [key] : [key], placed && undo ? undo : plainUndo);
  else showSnackbar(message);
}

function exportTrackerCsv(applications = trackerApplications()) {
  const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const header = ["Company", "Role", "Status", "Applied date", "Last activity", "Next step", "Resume version", "Source"];
  const rows = applications.map((job) => [
    job.company, job.title, LANE_LABELS[trackerLane(job)], job.applied_at || "",
    job.application_updated_at || "", job.next_step || "", job.resume_name || "",
    sourceList(job).join(", "),
  ]);
  const blob = new Blob([[header, ...rows].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n"], { type: "text/csv" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a");
  link.href = url; link.download = "jobseer-applications.csv"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0); showSnackbar("Tracker CSV exported.");
}

const companyNoteSaves = new Map();

function queueCompanyNote(key, company, body) {
  const run = (companyNoteSaves.get(key) || Promise.resolve()).then(() => saveCompanyNote(key, company, body));
  companyNoteSaves.set(key, run);
  return run;
}

function shownCompany(key) {
  const company = state.companiesData?.company;
  return company?.key === key ? company : null;
}

async function saveCompanyNote(key, company, body) {
  const status = document.querySelector("#company-note-state");
  if (status) status.textContent = "Saving…";
  const { body: result, error } = await companyWrite("/api/v1/companies/note", { method: "PUT", body: JSON.stringify({ company, body }) }, "The company note could not be saved.");
  if (error) {
    if (status) status.textContent = "Not saved";
    showSnackbar(error);
    return;
  }
  const shown = shownCompany(key);
  if (shown) shown.note = result.note;
  if (state.companyNoteLocal?.key === key && state.companyNoteLocal.body === result.note?.body) state.companyNoteLocal = null;
  const note = document.querySelector("#company-note-state");
  if (shown && note) {
    note.textContent = "Saved";
    clearTimeout(state.companyNoteShown);
    state.companyNoteShown = setTimeout(() => { if (note.textContent === "Saved") note.textContent = ""; }, 2000);
  }
}

async function settleCompanyNote(key, company) {
  const before = textSessions.end(`company-note:${key}`);
  if (state.companyNoteDraft?.key === key) {
    clearTimeout(state.companyNoteTimer);
    queueCompanyNote(key, company, state.companyNoteDraft.body);
    state.companyNoteDraft = null;
  }
  await companyNoteSaves.get(key);
  // unsaved typing isnt undoable
  const shown = shownCompany(key);
  const change = shown && textChange(before, shown.note?.body || "");
  if (!change) return;
  offerUndoSnackbar(change.after ? "Company note saved." : "Company note cleared.", [`company-note:${key}`], () => undoCompanyNote(key, company, change), { latest: `company-note:${key}` });
}

async function undoCompanyNote(key, company, { before, after }) {
  const { status, body, error } = await companyWrite("/api/v1/companies/note", { method: "PUT", body: JSON.stringify({ company, body: before, expected_body: after }) }, "The company note could not be saved.");
  if (status === 409 && body.note) {
    placeCompanyNote(key, body.note);
    showSnackbar("Couldn't undo. The note changed in another tab, so it now shows that version.");
    return;
  }
  if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
  placeCompanyNote(key, body.note);
  showSnackbar("Company note change undone.");
}

function placeCompanyNote(key, note) {
  const shown = shownCompany(key);
  if (!shown) return;
  shown.note = { ...shown.note, ...note };
  if (state.companyNoteLocal?.key === key) state.companyNoteLocal = null;
  const field = document.querySelector("#company-note");
  if (field && field !== document.activeElement) field.value = shown.note.body || "";
}

async function submitContact(form) {
  const payload = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch("/api/v1/contacts", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The contact could not be saved.");
    state.companiesData = null; await loadCompanies(payload.company);
    showSnackbar("Contact added.");
  } catch (error) { showSnackbar(error instanceof Error ? error.message : "The contact could not be saved."); }
}

const queueSaver = createOrderSaver({
  send: async (keys) => {
    const response = await fetch("/api/v1/queue/order", {
      method: "PUT", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({ dedupe_keys: keys }),
    });
    noticeHidden(response);
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The queue order could not be saved.");
  },
  onLanded: () => jobsWriteLanded(),
  // another tab may have reordered
  onRevert: (keys, error) => {
    reloadJobs();
    showSnackbar(`${error.message.replace(/\.?$/, ".")} Reloading the queue.`);
  },
});

const jobLoads = createLoadGate();

function adoptJobs(jobs) {
  state.jobs = Array.isArray(jobs) ? jobs : [];
  for (const job of state.jobs) {
    job.pay ||= state.descriptions.get(job.dedupe_key)?.value?.pay || "";
    job.pay_checked ||= Boolean(state.descriptions.get(job.dedupe_key)?.value?.description_text);
  }
  // this read predates the save
  if (!queueSaver.unsaved) return;
  const queued = new Set(state.jobs.filter((job) => job.status === "queued").map((job) => job.dedupe_key));
  queueSaver.prune((key) => queued.has(key));
  applyQueueOrder(queueSaver.unsaved);
}

async function reloadJobs() {
  const read = jobLoads.start();
  try {
    const response = await fetch("/api/v1/jobs", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The job list did not respond.");
    const payload = await response.json();
    if (!jobLoads.current(read)) return;
    adoptJobs(payload.jobs);
    refreshJobView();
  } catch (error) {
    if (jobLoads.current(read)) showSnackbar(error instanceof Error ? error.message : "The job list did not respond.");
  } finally {
    jobLoads.finish(read);
  }
}

// older reads miss this write
function jobsWriteLanded() {
  if (jobLoads.invalidate()) reloadJobs();
}

function announce(message) {
  // same text twice wouldnt be read
  reorderRegion.textContent = reorderRegion.textContent === message ? `${message}\u00a0` : message;
}

function applyQueueOrder(keys) {
  keys.forEach((key, position) => {
    const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
    if (job && job.status === "queued") job.queue_position = position;
  });
}

// rebuilding the list loses focus
function arrangeQueue(anchorKey = "") {
  const list = document.querySelector(".queue-list");
  if (!list || routeRoot() !== "queue" || window.location.pathname.startsWith("/queue/session/")) return;
  const jobs = queueJobs();
  const cards = new Map([...list.querySelectorAll(":scope > .queue-card[data-queue-key]")].map((card) => [card.dataset.queueKey, card]));
  if (cards.size !== jobs.length || jobs.some((job) => !cards.has(job.dedupe_key))) { renderQueue(); return; }
  const nodes = jobs.map((job) => cards.get(job.dedupe_key));
  const active = document.activeElement;
  flip(nodes.filter((node) => !node.classList.contains("is-lifted")), () => placeNodes(list, nodes, cards.get(anchorKey) || null));
  // moving a node drops its focus
  if (active instanceof HTMLElement && list.contains(active) && active !== document.activeElement) active.focus({ preventScroll: true });
}

// quiet hands back the undo for a caller that offers its own
function reorderQueue(key, targetIndex, { quiet = false } = {}) {
  const keys = queueJobs().map((job) => job.dedupe_key);
  const from = keys.indexOf(key);
  const to = Math.max(0, Math.min(keys.length - 1, targetIndex));
  if (from < 0 || from === to) return null;
  if (!queueSaver.busy) queueSaver.reset(keys);
  const order = moveKey(keys, key, to);
  const touched = keys.slice(Math.min(from, to), Math.max(from, to) + 1);
  applyQueueOrder(order);
  arrangeQueue(key);
  const saved = queueSaver.save(order);
  if (quiet) return () => undoQueueMove(keys, touched);
  offerMoveSnackbar(moveAnnouncement(to, order.length), "queue-move", { message: "Queue move", keys: touched, run: () => undoQueueMove(keys, touched) }, saved);
  return null;
}

// a full restore undoes later moves
function undoQueueMove(previous, touched) {
  const current = queueJobs().map((job) => job.dedupe_key);
  const slots = current.map((key, index) => touched.includes(key) ? index : -1).filter((index) => index >= 0);
  const restored = restoreOrder(previous.filter((key) => touched.includes(key)), current.filter((key) => touched.includes(key)));
  const order = [...current];
  slots.forEach((slot, index) => { order[slot] = restored[index]; });
  if (!queueSaver.busy) queueSaver.reset(current);
  applyQueueOrder(order);
  arrangeQueue();
  queueSaver.save(order).then((error) => { if (!error) showSnackbar("Queue move undone."); }); // failures report themselves
}

// out of the queue without losing it: Later keeps it here, Inbox sends it back
function removeFromQueue(key) {
  return moveOutOfQueue(key, "saved", "Moved to Later.");
}

function backToInbox(key) {
  return moveOutOfQueue(key, "new", "Back in Inbox.");
}

function applyNow(key) {
  startApplySession(queueJobs().map((job) => job.dedupe_key), { at: key });
}

async function moveOutOfQueue(key, status, message) {
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  if (!job || job.status === status) return;
  const previous = job.status;
  job.status = status;
  renderQueue();
  try {
    const result = await patchJob(job, status);
    job.status = result.status;
    offerUndoSnackbar(message, [key], async () => {
      try { const restored = await patchJob(job, previous); job.status = restored.status; refreshJobView(); showSnackbar("Back in the queue."); }
      catch (error) { showSnackbar(error.message || "Couldn't restore the queued job."); }
    });
  } catch (error) {
    job.status = previous;
    renderQueue();
    showSnackbar(`${error.message} Change undone.`);
  }
}

// --- hiding jobs ---
// the scout never shows them again

// --- activity ---

// only the timeline loses it
async function setActivityDismissed(entry, dismissed, { offer = true, order = [] } = {}) {
  const data = state.trackerData;
  if (!data) return;
  // carrel: next entry, else previous
  const rest = order.filter((id) => id !== String(entry.id));
  const next = rest[Math.min(Math.max(0, order.indexOf(String(entry.id))), rest.length - 1)];
  data.history = dismissed ? data.history.filter((item) => item.id !== entry.id)
    : [...data.history.filter((item) => item.id !== entry.id), entry].sort((left, right) => new Date(left.changed_at) - new Date(right.changed_at) || left.id - right.id);
  renderJobSurface();
  if (dismissed) (document.querySelector(`[data-dismiss-activity="${next}"]`) || document.querySelector("#activity-heading"))?.focus({ preventScroll: true });
  const { status, error } = await companyWrite(`/api/v1/activity/${entry.id}/${dismissed ? "dismiss" : "restore"}`, { method: "POST", body: "{}" }, "Couldn't change the activity entry.");
  if (status === 409) { showSnackbar(dismissed ? "Already dismissed in another tab." : "Already back in another tab."); return; }
  if (error) {
    trackerWriteLanded();
    assertiveRegion.textContent = `${error} Change undone.`;
    showSnackbar(`${error} Change undone.`);
    return;
  }
  if (offer) offerUndoSnackbar(`${statusLabel(entry.to_status)} dismissed from the timeline.`, [`activity:${entry.id}`], () => setActivityDismissed(entry, false, { offer: false }));
  else showSnackbar("Activity entry restored.");
}

// --- tags ---

function tagFocus(keys) {
  return recordFocus(`#job-list-layer .job-row[data-job-key="${CSS.escape(keys[0])}"]`, ".inbox-list h1, #tracker-title");
}

function tagMenuItems(keys) {
  const jobs = keys.map(trackedJob).filter(Boolean);
  return [
    { label: "Add tag…", run: () => addTag(keys) },
    { label: "Remove tag…", disabled: !removableTags(jobs).length, run: () => removeTag(keys) },
  ];
}

function addTag(keys, trigger = null) {
  const count = keys.length;
  const known = tagOptions(state.jobs);
  openEditor({
    title: count > 1 ? `Tag ${new Intl.NumberFormat().format(count)} jobs` : "Add tag",
    intro: "Rules never take off a tag you add here.", trigger, focusBack: tagFocus(keys), submit: "Add tag",
    fields: [{ name: "tag", label: "Tag", value: "", required: true, maxlength: 40, help: known.length ? `In use: ${known.slice(0, 8).join(", ")}` : "" }],
    save: ({ tag }) => saveTags(keys, cleanTag(tag), false),
  });
}

function removeTag(keys, trigger = null) {
  const options = removableTags(keys.map(trackedJob).filter(Boolean));
  if (!options.length) return;
  const format = new Intl.NumberFormat();
  openEditor({
    title: keys.length > 1 ? "Remove a tag from these jobs" : "Remove tag", intro: "Tags from rules stay. Edit or pause the rule to change those.",
    trigger, focusBack: tagFocus(keys), submit: "Remove tag", always: true,
    fields: [{ name: "tag", label: "Tag", value: options[0].tag, options: options.map((item) => [item.tag, keys.length > 1 ? `${item.tag} (${format.format(item.count)})` : item.tag]) }],
    save: (changes) => saveTags(keys, changes.tag ?? options[0].tag, true),
  });
}

// undo reverts only these rows
async function saveTags(keys, tag, remove) {
  if (!tag) return "Add a tag of up to 40 characters.";
  const jobs = keys.flatMap((key) => [state.jobs.find((job) => job.dedupe_key === key), state.trackerData?.applications?.find((job) => job.dedupe_key === key)]).filter(Boolean);
  const before = jobs.map((job) => [job, { manual_tags: job.manual_tags, tags: job.tags }]);
  for (const job of jobs) Object.assign(job, withManualTag(job, tag, remove));
  renderJobSurface();
  const { body, error } = await companyWrite("/api/v1/job-tags", { method: "POST", body: JSON.stringify({ dedupe_keys: keys, tag, remove }) }, "Couldn't save the tag. Retry shortly.");
  if (error) {
    for (const [job, old] of before) Object.assign(job, old);
    renderJobSurface();
    return error;
  }
  jobsWriteLanded(); trackerWriteLanded();
  const changed = body.changed;
  const count = new Intl.NumberFormat().format(changed.length);
  const many = keys.length > 1;
  if (!changed.length) { showSnackbar(remove ? `No job had “${body.tag}” any more.` : `Already tagged “${body.tag}”.`); return ""; }
  const message = remove
    ? many ? `Removed “${body.tag}” from ${count} ${changed.length === 1 ? "job" : "jobs"}.` : `Removed “${body.tag}”.`
    : many ? `Tagged ${count} ${changed.length === 1 ? "job" : "jobs"} “${body.tag}”.` : `Tagged “${body.tag}”.`;
  offerUndoSnackbar(message, changed.map((key) => `tags:${key}`), () => undoTags(body.ids, body.tag, !remove));
  return "";
}

// another tab may have retagged
async function undoTags(ids, tag, remove) {
  const { status, body, error } = await companyWrite("/api/v1/job-tags/undo", { method: "POST", body: JSON.stringify({ ids, remove }) }, "Couldn't undo the tag.");
  if (error && status !== 409) { showSnackbar(`Couldn't undo. ${error}`); return; }
  for (const key of body.changed || []) {
    for (const job of [state.jobs.find((item) => item.dedupe_key === key), state.trackerData?.applications?.find((item) => item.dedupe_key === key)]) {
      if (job) Object.assign(job, withManualTag(job, tag, remove));
    }
  }
  renderJobSurface();
  jobsWriteLanded(); trackerWriteLanded();
  if (status === 409) showSnackbar("Couldn't undo. These tags changed in another tab.");
  else showSnackbar(remove ? "Tag removed." : "Tag restored.");
}

function hideInboxJobs(keys, trigger) {
  const order = filteredJobs().map((job) => job.dedupe_key);
  hideJobs(keys, { trigger, focus: focusAfterRemoval(order, keys, "#job-list-layer .job-row", "data-job-key", "[data-clear-all-filters], .inbox-list h1") });
}

// a refetch could beat the write
function renderJobSurface() {
  if (routeRoot() === "inbox") renderInbox();
  else if (routeRoot() === "queue" && !window.location.pathname.startsWith("/queue/session/")) renderQueue();
  else if (routeRoot() === "tracker") renderTracker();
  else if (routeRoot() === "companies" && state.companiesData) renderCompanies();
}

// carrel: next item, else previous
function focusAfterRemoval(order, keys, selector, attr, fallback) {
  const index = Math.max(0, order.findIndex((key) => keys.includes(key)));
  const rest = order.filter((key) => !keys.includes(key));
  const next = rest[Math.min(index, rest.length - 1)];
  return () => {
    const node = next && document.querySelector(`${selector}[${attr}="${CSS.escape(next)}"]`);
    const target = node ? (node.matches(".job-row, [data-menu-trigger]") ? node : node.querySelector("button[data-menu-trigger]")) : null;
    (target || document.querySelector(fallback))?.focus({ preventScroll: true });
  };
}

function hideCopy(jobs) {
  if (jobs.length === 1) return {
    title: `Hide “${jobs[0].title}” at ${jobs[0].company}?`,
    body: "It won't come back, even if the scout finds it again on another site. Its notes and history are kept but never shown. You can undo only right after.",
  };
  return {
    title: `Hide ${new Intl.NumberFormat().format(jobs.length)} jobs?`,
    body: "They won't come back, even if the scout finds them again on another site. Their notes and history are kept but never shown. You can undo only right after.",
  };
}

async function hideJobs(keys, { trigger = null, focus = null, confirmed = false } = {}) {
  const known = (key) => state.jobs.find((job) => job.dedupe_key === key) || state.trackerData?.applications?.find((job) => job.dedupe_key === key);
  const jobs = keys.map(known).filter(Boolean);
  if (!jobs.length || jobs.some((job) => state.pending.has(job.dedupe_key))) return;
  if (!confirmed && !await confirmDelete({ ...hideCopy(jobs), action: "Hide", trigger })) return;
  const hidden = new Set(jobs.map((job) => job.dedupe_key));
  const removed = { jobs: state.jobs.filter((job) => hidden.has(job.dedupe_key)), tracked: (state.trackerData?.applications || []).filter((job) => hidden.has(job.dedupe_key)) };
  const nextKey = hidden.has(state.selectedKey) ? nextKeyAfter([...hidden]) : state.selectedKey;
  const restore = (keep = hidden) => {
    for (const job of removed.jobs) if (keep.has(job.dedupe_key) && !state.jobs.includes(job)) state.jobs.push(job);
    if (state.trackerData) for (const job of removed.tracked) if (keep.has(job.dedupe_key) && !state.trackerData.applications.includes(job)) state.trackerData.applications.push(job);
  };
  state.jobs = state.jobs.filter((job) => !hidden.has(job.dedupe_key));
  if (state.trackerData) state.trackerData.applications = state.trackerData.applications.filter((job) => !hidden.has(job.dedupe_key));
  for (const key of hidden) state.selectedKeys.delete(key);
  if (routeRoot() === "inbox") { state.selectedKey = nextKey; syncInboxUrl(); }
  renderJobSurface();
  focus?.();
  let created, undoToken;
  try {
    const response = await secureWrite("/api/v1/hidden", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ dedupe_keys: [...hidden] }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't hide the job.");
    ({ hidden: created = [], undo_token: undoToken } = await response.json());
  } catch (error) {
    restore();
    renderJobSurface();
    assertiveRegion.textContent = `${error.message} Change undone.`;
    showSnackbar(`${error.message} Change undone.`);
    return;
  }
  jobsWriteLanded(); trackerWriteLanded();
  // another tab hid these first
  if (!created.length) { showSnackbar("Already hidden in another tab."); return; }
  const mine = new Set(created.map((entry) => entry.dedupe_key));
  const message = mine.size === 1 ? "Role hidden." : `${new Intl.NumberFormat().format(mine.size)} roles hidden.`;
  offerUndoSnackbar(message, [...mine], () => unhideJobs(undoToken, () => restore(mine)), { untilClosed: true });
}

async function unhideJobs(undoToken, restore) {
  try {
    const response = await secureWrite("/api/v1/hidden/undo", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ undo_token: undoToken }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't undo.");
  } catch (error) {
    showSnackbar(`${error.message} The role stays hidden.`);
    return;
  }
  restore();
  jobsWriteLanded(); trackerWriteLanded();
  renderJobSurface();
  showSnackbar("Hide undone.");
}

function sessionPathKey() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  if (parts[0] !== "queue" || parts[1] !== "session" || !parts[2] || parts[2] === "summary") return "";
  try { return decodeURIComponent(parts.slice(2).join("/")); } catch { return ""; }
}

// same session keeps its checks
function adoptSession(row, documents = null) {
  const current = state.applySession?.id === row.id ? state.applySession : null;
  const session = Object.assign(current || { documents: [], index: 0, awaitingReturn: "", openedAt: 0, checkedKeys: new Set(), checkingKey: "", checkError: "", checks: new Map(), precheck: null }, sessionFromServer(row));
  if (documents) session.documents = documents;
  state.applySession = session;
  return session;
}

function sessionScope(session) { return `session:${session.id}`; }

// whole lists need their own revision
async function writeSession(session, lists, expected) {
  const response = await secureWrite(`/api/v1/queue/session/${session.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ expected_revision: expected, ...sessionPatch(lists) }),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 409 && body.session) {
    adoptSession(body.session);
    throw Object.assign(new Error(body.error || "The session changed in another tab."), { conflict: true });
  }
  if (!response.ok) throw new Error(body.error || "Couldn't save the session.");
  sessionLoads.invalidate(); // reads from before this lose
  return adoptSession(body.session);
}

const sessionLoads = createLoadGate();

async function startApplySession(keys = null, { at = "", replace = false } = {}) {
  if (state.sessionStarting) return;
  state.sessionStarting = true;
  if (!at) renderQueue();
  try {
    const response = await fetch("/api/v1/queue/session", {
      method: "POST", credentials: "same-origin",
      headers: { "X-CSRF-Token": state.csrf, Accept: "application/json", ...(keys ? { "Content-Type": "application/json" } : {}) },
      ...(keys ? { body: JSON.stringify({ dedupe_keys: keys }) } : {}),
    });
    noticeHidden(response);
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The session could not start.");
    const payload = await response.json();
    for (const incoming of payload.jobs || []) {
      const existing = state.jobs.find((job) => job.dedupe_key === incoming.dedupe_key);
      if (existing) Object.assign(existing, incoming);
    }
    if (!payload.session) {
      state.applySession = null;
      renderQueue();
      showSnackbar("No queued jobs are ready. Add a role from Inbox first.");
      return;
    }
    if (keys && !at) state.rowSelection.queue.keys.clear();
    const session = adoptSession(payload.session, payload.documents || []);
    session.index = routeIndex(session, at);
    state.selectedKey = session.keys[session.index];
    navigate(`/queue/session/${encodeURIComponent(state.selectedKey)}`, { replace });
    precheckSession(session);
  } catch (error) {
    showSnackbar(error instanceof Error ? error.message : "The session could not start.");
    if (at) { state.sessionLoad = "missing"; renderApplySession(); } else renderQueue();
  } finally {
    state.sessionStarting = false;
  }
}

// a reload resumes the saved session
async function loadApplySession() {
  if (state.sessionLoad === "loading") return;
  state.sessionLoad = "loading";
  let fallback = "";
  try {
    const response = await fetch("/api/v1/queue/session", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't load the session.");
    const { session, documents } = await response.json();
    const key = sessionPathKey();
    const summary = window.location.pathname.endsWith("/summary");
    if (session && (summary || (!session.ended_at && session.keys.includes(key)))) {
      const restored = adoptSession(session, documents);
      restored.index = summary ? restored.keys.length : routeIndex(restored, key);
      if (state.jobs.find((job) => job.dedupe_key === key)?.status === "applying") restored.awaitingReturn = "prompt";
      state.sessionLoad = "";
      if (!summary) precheckSession(restored);
    } else if (key && queueJobs().some((job) => job.dedupe_key === key)) fallback = key;
    else state.sessionLoad = "missing";
  } catch (error) {
    state.sessionLoad = error instanceof Error ? error.message : "Couldn't load the session.";
  }
  if (fallback) { state.sessionLoad = ""; await startApplySession(queueJobs().map((job) => job.dedupe_key), { at: fallback, replace: true }); return; }
  if (window.location.pathname.startsWith("/queue/session")) renderApplySession({ focus: true });
}

function sessionPromptMarkup(job) {
  const session = state.applySession;
  if (recordedAs(session, job.dedupe_key) === "applied") return `<p class="session-check-state is-done">${icons.circleCheck}<span>Applied in this session.</span></p>`;
  if (!session.checkedKeys.has(job.dedupe_key)) {
    return session.checkError
      ? `<div class="session-check-state is-error" role="alert">${icons.alert}<span>${escapeHtml(session.checkError)}</span><button class="secondary-button interactive" type="button" data-session-retry-check>Retry</button></div>`
      : `<p class="session-check-state" role="status"><span class="check-pulse" aria-hidden="true"></span><span>Checking the posting is still open…</span></p>`;
  }
  if (session.awaitingReturn !== "prompt") return `<button class="filled-button interactive" type="button" data-session-apply ${!applicationUrl(job) ? "disabled" : ""}>${icons.external}${job.status === "applying" ? "Reopen application" : "Apply"}</button>`;
  const documents = session.documents || [];
  const options = documents.map((document) => {
    const date = document.date ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${document.date}T00:00:00`)) : "";
    return `<option value="${escapeHtml(document.id)}" ${document.default ? "selected" : ""}>${escapeHtml(document.name)}${date ? `, ${escapeHtml(date)}` : ""}</option>`;
  }).join("");
  const resume = documents.length ? `<label class="resume-select">${icons.fileText}<span class="visually-hidden">Resume sent</span><select id="session-resume"><option value="">No resume recorded</option>${options}</select>${icons.chevronDown}</label>` : "";
  return `<section class="submission-prompt" aria-labelledby="submission-title"><h2 id="submission-title" tabindex="-1">Did you submit?</h2>${resume}<div class="submission-answers"><button class="filled-button interactive" type="button" data-session-applied>${icons.check}Applied</button><button class="secondary-button interactive" type="button" data-session-not-yet>Not yet</button><button class="ghost-button interactive" type="button" data-session-closed>Posting closed</button></div></section>`;
}

// pay, term, where it came from, who you know, and whether it's still up
function sessionFactsMarkup(job) {
  const sources = sourceList(job);
  const check = postingCheckMarkup(job);
  const facts = [
    payFact(job),
    job.terms ? ["calendar", "Term", job.terms] : null,
    sources.length ? ["globe", sources.length > 1 ? "Sources" : "Source", [...new Set(sources.map(sourceName))].join(", ")] : null,
    job.connections_count ? ["users", "Connections", new Intl.NumberFormat().format(job.connections_count)] : null,
  ].filter(Boolean);
  if (!facts.length && !check) return "";
  return `<ul class="dossier-facts session-facts">${facts.map(([icon, label, value]) => `<li title="${label}">${icons[icon]}<span class="visually-hidden">${label}: </span>${escapeHtml(value)}</li>`).join("")}${check ? `<li>${check}</li>` : ""}</ul>`;
}

function applySessionMarkup(job) {
  const session = state.applySession;
  const key = job.dedupe_key;
  const recorded = recordedAs(session, key);
  const deadline = job.deadline || state.descriptions.get(key)?.value?.deadline || "";
  const places = placeLabel(job.location).split(";").map((place) => place.trim()).filter(Boolean);
  const where = places.length ? `<span class="row-dot" aria-hidden="true">·</span><span${places.length > 1 ? ` title="${escapeHtml(places.join("; "))}"` : ""}>${escapeHtml(places[0])}${places.length > 1 ? ` +${places.length - 1}` : ""}</span>` : "";
  const siteWarning = job.nonpublic_site ? `<p class="company-warning">${icons.alert}<span>${job.public_apply_url ? "Apply opens the verified public posting." : "No public apply link verified. Find this role on the employer’s public careers site."}</span></p>` : "";
  const uncertain = job.liveness_status === "unknown" ? `<p class="company-warning">${icons.alert}<span>Couldn’t confirm this posting is open: ${escapeHtml(job.liveness_evidence || "the provider did not respond")}. Check before submitting.</span></p>` : "";
  const glance = atGlanceMarkup(job, 3);
  const overview = state.overviews.get(key);
  const briefed = Boolean(glance || (state.aiOverviewEnabled && overview?.items?.length && !overview.dismissed));
  const brief = `${overviewMarkup(job)}${glance}`;
  const tray = state.quickFillEnabled
    ? `<aside class="session-tray" id="session-quick-fill" aria-label="Quick-fill">${state.quickFillProfile ? quickFillInnerMarkup({ embedded: true }) : '<p class="quick-fill-empty">Loading Quick-fill…</p>'}</aside>`
    : "";
  const forward = recorded
    ? `<button class="icon-button interactive" type="button" data-session-next aria-label="Next job" title="Next">${icons.chevronRight}</button>`
    : `<button class="icon-button interactive" type="button" data-session-skip aria-label="Skip this job" title="Skip">${icons.chevronRight}</button>`;
  const stepOut = recorded === "applied" ? "" : `<button class="ghost-button interactive" type="button" data-session-save-later title="Move to Later">${icons.hourglass}<span>Later</span></button><button class="ghost-button interactive" type="button" data-session-remove title="Back to Inbox">${icons.close}<span>Remove</span></button>`;
  return `<section class="apply-session${tray ? "" : " no-tray"}" aria-labelledby="session-job-title">
    <header class="session-bar">
      <div class="session-position"><button class="icon-button interactive" type="button" data-session-previous aria-label="Previous job" title="Previous" ${session.index === 0 ? "disabled" : ""}>${icons.chevronLeft}</button><span class="session-count"><strong>${session.index + 1}</strong> of ${session.keys.length}</span>${forward}<span class="visually-hidden" id="session-precheck" role="status">${escapeHtml(precheckLabel(session))}</span></div>
      <div class="session-actions">${stepOut}<button class="icon-button interactive" type="button" data-session-more aria-haspopup="menu" aria-expanded="false" aria-label="More for this job" title="More">${icons.more}</button><button class="secondary-button interactive" type="button" data-session-end>End session</button></div>
    </header>
    <div class="session-columns">
      <main class="session-job" data-job-key="${escapeHtml(key)}">
        <header class="dossier-head">${companyLogoMarkup(job.company, "detail-company-logo")}<div class="dossier-heading"><h1 id="session-job-title" tabindex="-1">${escapeHtml(job.title)}</h1><p class="dossier-byline"><a class="company-name" href="/companies/${encodeURIComponent(job.company || "")}" data-route${tintAttributes(job.company)}>${escapeHtml(job.company)}</a>${where}</p></div>${daysLeftMarkup(deadline)}</header>
        ${sessionFactsMarkup(job)}
        ${siteWarning}${uncertain}
        <div class="session-primary-action">${sessionPromptMarkup(job)}</div>
        <hr class="session-rule">
        ${eligibilityMarkup(job)}
        ${brief ? `<div class="brief-main">${brief}</div>` : ""}
        ${skillMatchMarkup(job)}
        ${descriptionMarkup(job, { compact: true, briefed, open: ["requirements"] })}
        <section class="detail-section notes-pad" aria-labelledby="notes-heading"><h2 id="notes-heading" tabindex="-1">Notes</h2><textarea id="job-notes" rows="4" aria-labelledby="notes-heading" placeholder="Add context for your next step">${escapeHtml(job.notes || "")}</textarea><small id="notes-state" aria-live="polite"></small></section>
      </main>
      ${tray}
    </div>
  </section>`;
}

// what you sent, nothing more
function sessionSummaryMarkup() {
  const session = state.applySession;
  const applied = session.applied.map((key) => state.jobs.find((job) => job.dedupe_key === key)).filter(Boolean);
  const row = (job) => `<li><a class="summary-row interactive" href="${escapeHtml(jobHref(job.dedupe_key))}" data-route>${companyLogoMarkup(job.company, "job-logo summary-logo")}<span><strong>${escapeHtml(job.title)}</strong><span${tintAttributes(job.company)} class="company-name">${escapeHtml(job.company)}</span></span></a></li>`;
  return `<section class="clear-state session-summary">${openingFan(3, "session-summary")}<h1 id="session-summary-title" tabindex="-1">${applied.length ? "Sent" : "Session over"}</h1>${applied.length ? `<ul class="summary-list">${applied.map(row).join("")}</ul>` : '<p>Nothing sent this time.</p>'}<div class="clear-actions"><a class="secondary-button interactive" href="/queue" data-route>${icons.queue}Queue</a>${applied.length ? `<a class="ghost-button interactive" href="/tracker" data-route>${icons.tracker}<span>Tracker</span></a>` : ""}</div></section>`;
}

function sessionMoreItems() {
  const session = state.applySession;
  const key = session?.keys[session.index];
  const job = key && state.jobs.find((item) => item.dedupe_key === key);
  if (!job) return [];
  const recorded = recordedAs(session, key);
  const url = applicationUrl(job);
  const sources = sourceList(job);
  // a phone bar has no room for Later and Remove, so they move in here
  const stepOut = recorded === "applied" || !window.matchMedia("(max-width: 599px)").matches ? [] : [
    { label: "Later", run: () => saveSessionJobForLater() },
    { label: "Remove from queue", run: () => removeSessionJob() },
  ];
  return [
    ...stepOut,
    { label: "Open posting", hint: sources.length ? sourceName(sources[0]) : "", divider: stepOut.length > 0, disabled: !url, run: () => openInNewTab(url) },
    { label: "Copy link", disabled: !job.url, run: () => copyJobField("posting link", job.url) },
    { label: "Mark applied", divider: true, disabled: recorded === "applied", run: () => markSessionApplied() },
    { label: "Posting closed", disabled: Boolean(recorded), run: () => closeSessionPosting() },
    { label: "Move to end of queue", disabled: Boolean(recorded), run: () => moveSessionJobToEnd() },
    { label: "Add note", divider: true, run: () => { const field = document.querySelector("#job-notes"); field?.scrollIntoView({ block: "center", behavior: document.documentElement.dataset.motion === "reduce" ? "auto" : "smooth" }); field?.focus({ preventScroll: true }); } },
    { label: "Hide permanently…", danger: true, divider: true, run: () => hideSessionJob(document.querySelector("[data-session-more]")) },
  ];
}

function renderApplySession({ focus = false } = {}) {
  document.title = "Apply session · JobSeer";
  if (!state.loaded) {
    routeView.innerHTML = '<section class="page-shell"><div class="queue-skeleton skeleton" aria-label="Loading application session"></div></section>';
    return;
  }
  const session = state.applySession;
  if (!session) {
    if (!state.sessionLoad) loadApplySession();
    if (state.sessionLoad === "loading" || state.sessionStarting) {
      routeView.innerHTML = '<section class="page-shell"><div class="queue-skeleton skeleton" aria-label="Loading application session"></div></section>';
      return;
    }
    if (state.sessionLoad !== "missing") {
      routeView.innerHTML = `<section class="page-shell"><div class="empty-state error-state"><h1 id="page-title" tabindex="-1">Couldn't load the session.</h1><p>${escapeHtml(state.sessionLoad)}</p><button class="tonal-button interactive" type="button" data-session-reload>Retry</button></div></section>`;
      return;
    }
    routeView.innerHTML = '<section class="page-shell"><div class="empty-state"><h1 id="page-title" tabindex="-1">That session has ended.</h1><p>Start a new focused pass from your current queue.</p><a class="tonal-button interactive" href="/queue" data-route>Return to queue</a></div></section>';
    if (focus) document.querySelector("#page-title")?.focus({ preventScroll: true });
    return;
  }
  if (window.location.pathname.endsWith("/summary") || session.index >= session.keys.length || session.endedAt) {
    routeView.innerHTML = sessionSummaryMarkup();
    if (focus) document.querySelector("#session-summary-title")?.focus({ preventScroll: true });
    return;
  }
  const routeKey = sessionPathKey();
  if (session.keys.includes(routeKey)) session.index = routeIndex(session, routeKey);
  const key = session.keys[session.index];
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  if (!job) {
    // removed or hidden since the session started: move on, do not end it
    const next = session.keys.findIndex((candidate, at) => at > session.index && state.jobs.some((item) => item.dedupe_key === candidate));
    if (next >= 0) showSessionJob(next); else endApplySession({ offerUndo: false });
    return;
  }
  state.selectedKey = key;
  if (recordedAs(session, key) === "applied") session.checkedKeys.add(key);
  routeView.innerHTML = applySessionMarkup(job);
  showCachedOverview(key);
  const surface = document.querySelector("#session-quick-fill");
  if (surface && state.quickFillEnabled && state.quickFillProfile) bindQuickFillSurface(surface);
  loadDescription(key);
  if (state.quickFillEnabled && state.quickFillProfile) {
    const contextKey = `${job.dedupe_key}\u0000${job.company}`;
    if (contextKey !== state.quickFillContextKey) loadQuickFillContext();
  }
  if (!session.checkedKeys.has(key) && !session.checkingKey && !session.checkError) verifySessionJob(key);
  if (focus) document.querySelector("#session-job-title")?.focus({ preventScroll: true });
}

// one request per posting, shared by the background pass and the arrival check
function sessionCheck(session, key) {
  if (!session.checks.has(key)) {
    const pending = (async () => {
      const response = await fetch("/api/v1/queue/check", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
        body: JSON.stringify({ dedupe_key: key }),
      });
      noticeHidden(response);
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't check this posting.");
      jobsWriteLanded(); // a closed posting gets archived
      return response.json();
    })();
    // a failure can be retried
    pending.catch(() => { if (session.checks.get(key) === pending) session.checks.delete(key); });
    session.checks.set(key, pending);
  }
  return session.checks.get(key);
}

const PRECHECK_WORKERS = 2;

function precheckLabel(session) {
  const run = session?.precheck;
  if (!run || !run.total) return "";
  if (run.done < run.total) return `Checking queue ${run.done}/${run.total}`;
  const notes = [run.closed ? `${run.closed} closed, will be skipped` : "", run.unknown ? `${run.unknown} unverified` : ""].filter(Boolean);
  return `Queue checked · ${notes.length ? notes.join(" · ") : "all open"}`;
}

function showPrecheck(session) {
  const status = document.querySelector("#session-precheck");
  if (status && state.applySession === session) status.textContent = precheckLabel(session);
}

// Check every queued posting up front, without holding back the first job. The
// arrival check reuses these answers, so a closed posting is skipped at once.
async function precheckSession(session) {
  if (!session || session.precheck || session.endedAt) return;
  const keys = session.keys.filter((key) => !recordedAs(session, key) && !session.checkedKeys.has(key));
  const run = { total: keys.length, done: 0, closed: 0, unknown: 0 };
  session.precheck = run;
  showPrecheck(session);
  let next = 0;
  const worker = async () => {
    while (next < keys.length && state.applySession === session && !session.endedAt) {
      const key = keys[next++];
      try {
        const result = await sessionCheck(session, key);
        const job = state.jobs.find((item) => item.dedupe_key === key);
        if (job) Object.assign(job, { liveness_status: result.status, liveness_evidence: result.evidence });
        if (result.status === "closed") {
          run.closed += 1;
          if (job) job.status = "archived";
        } else {
          if (result.status === "unknown") run.unknown += 1;
          session.checkedKeys.add(key);
        }
      } catch { /* checked again on arrival */ }
      run.done += 1;
      showPrecheck(session);
    }
  };
  await Promise.all(Array.from({ length: PRECHECK_WORKERS }, worker));
}

async function verifySessionJob(key) {
  const session = state.applySession;
  if (!session || session.checkingKey || session.checkedKeys.has(key)) return;
  session.checkingKey = key;
  session.checkError = "";
  try {
    const result = await sessionCheck(session, key);
    if (state.applySession !== session || session.keys[session.index] !== key) return;
    const job = state.jobs.find((item) => item.dedupe_key === key);
    if (job) Object.assign(job, { liveness_status: result.status, liveness_evidence: result.evidence });
    if (result.status === "closed") {
      if (job) job.status = "archived";
      session.checkingKey = "";
      recordSessionStep(key, "skipped", { reason: "Posting closed", message: "Posting closed; moved to the next role.", offerUndo: false });
      return;
    }
    session.checkedKeys.add(key);
    renderApplySession();
  } catch (error) {
    if (state.applySession === session && session.keys[session.index] === key) {
      session.checkError = error instanceof Error ? error.message : "Couldn't check this posting.";
      renderApplySession();
    }
  } finally {
    if (session.checkingKey === key) session.checkingKey = "";
  }
}

async function openSessionApplication() {
  const session = state.applySession;
  const job = session && state.jobs.find((candidate) => candidate.dedupe_key === session.keys[session.index]);
  if (!job || !session.checkedKeys.has(job.dedupe_key) || !applicationUrl(job) || session.awaitingReturn) return;
  openInNewTab(applicationUrl(job));
  const previous = job.status;
  job.status = "applying";
  session.awaitingReturn = "waiting";
  session.openedAt = Date.now();
  renderApplySession();
  try {
    const result = await patchJob(job, "applying");
    job.status = result.status;
  } catch (error) {
    job.status = previous;
    session.awaitingReturn = "";
    renderApplySession();
    showSnackbar(`${error.message} Change undone.`);
  }
}

function showSubmissionPrompt() {
  const session = state.applySession;
  if (!session || session.awaitingReturn !== "waiting" || Date.now() - session.openedAt < 300) return;
  session.awaitingReturn = "prompt";
  renderApplySession({ focus: true });
}

function showSessionJob(index) {
  const session = state.applySession;
  if (!session) return;
  Object.assign(session, { index, awaitingReturn: "", checkingKey: "", checkError: "" });
  if (index >= session.keys.length) { navigate("/queue/session/summary"); return; }
  state.selectedKey = session.keys[index];
  navigate(`/queue/session/${encodeURIComponent(state.selectedKey)}`);
}

// one undo entry per step
async function recordSessionStep(key, kind, { reason = "", message = "", offerUndo = true, job = null, status = "" } = {}) {
  const session = state.applySession;
  if (!session) return;
  const index = session.keys.indexOf(key);
  const step = stepAfter(session, index);
  const change = (lists) => ({ ...withRecord(lists, key, kind, reason), ended: step.ended });
  const outcome = await saveStep({ session, key, kind, change, write: writeSession, latest: () => state.applySession });
  if (outcome.ended || outcome.kept || outcome.error?.conflict) {
    const text = outcome.ended ? "The session was ended in another tab, so this step wasn't saved." : outcome.kept ? `That job was already marked ${outcome.kept} in another tab, so this tab now shows that session.` : "The session changed in another tab, so this tab now shows that version.";
    if (job && !outcome.kept) offerUndoSnackbar(`${text} The job is still applied.`, [key], () => undoUnsavedStep({ key, before: null, job, status }));
    else { assertiveRegion.textContent = text; showSnackbar(text); }
    if (outcome.ended) navigate("/queue/session/summary"); else renderApplySession({ focus: true });
    return;
  }
  if (!outcome.saved) {
    Object.assign(session, change(outcome.before), { endedAt: step.ended ? Date.now() : null });
  }
  showSessionJob(step.index);
  const text = outcome.saved ? message : `${message} Couldn't save the session, so a reload may lose this step.`.trim();
  const undo = offerUndo ? stepUndo(outcome, Boolean(job)) : "";
  const { revision } = session; // read now, a refresh moves it
  if (undo === "session") offerUndoSnackbar(text, [sessionScope(session), key], () => undoSessionStep({ key, before: outcome.before, revision, job, status }), { latest: sessionScope(session) });
  else if (undo === "job") offerUndoSnackbar(text, [sessionScope(session), key], () => undoUnsavedStep({ key, before: outcome.before, revision, job, status }), { latest: sessionScope(session) });
  else if (text) showSnackbar(text);
}

// the job saved, the session didnt
async function undoUnsavedStep({ key, before, revision, job, status }) {
  const session = state.applySession;
  const outcome = await undoUnsaved({
    revertJob: async () => { job.status = (await patchJob(job, status, null, { expected: "applied" })).status; },
    saveSession: async () => {
      if (!session || !before) return;
      await restoreUnsaved({ session, before, revision, key, write: writeSession });
    },
  });
  if (!outcome.undone) {
    showSnackbar(outcome.error?.conflict ? `Couldn't undo. That job moved to ${statusLabel(outcome.error.conflict)} since.` : `${outcome.error?.message || "Couldn't undo."} It stays applied.`);
    return;
  }
  jobsWriteLanded();
  if (session && before) showSessionJob(Math.max(0, session.keys.indexOf(key)));
  else renderApplySession();
  showSnackbar(outcome.sessionError?.conflict ? "Job status undone. The session changed in another tab, so this tab now shows that version." : outcome.sessionError ? "Job status undone, but the session still couldn't be saved." : "Undone.");
}

async function undoSessionStep({ key, before, revision, job = null, status = "" }) {
  const session = state.applySession;
  if (!session) { showSnackbar("Couldn't undo. That session is gone."); return; }
  const outcome = await undoStep({
    saveSession: () => writeSession(session, before, revision),
    revertJob: job ? async () => { job.status = (await patchJob(job, status, null, { expected: "applied" })).status; } : null,
  });
  if (!outcome.undone) {
    showSnackbar(outcome.error?.conflict ? "Couldn't undo. The session changed in another tab, so nothing was changed." : `${outcome.error?.message || "Couldn't save the session."} The step stays.`);
    renderApplySession();
    return;
  }
  if (outcome.jobError) {
    const moved = outcome.jobError.conflict ? `it moved to ${statusLabel(outcome.jobError.conflict)} since` : outcome.jobError.message;
    const text = `The session step is undone, but the job is still applied: ${moved}. Reloaded the latest.`;
    assertiveRegion.textContent = text;
    showSnackbar(text);
    reloadJobs();
    showSessionJob(Math.max(0, session.keys.indexOf(key)));
    return;
  }
  showSessionJob(Math.max(0, session.keys.indexOf(key)));
  showSnackbar("Undone.");
}

// Later and Remove step past the job; undo brings it back to this spot
async function stepOutOfSession(status, reason, message) {
  const session = state.applySession;
  if (!session) return;
  const key = session.keys[session.index];
  const job = state.jobs.find((item) => item.dedupe_key === key);
  if (!job || state.pending.has(key)) return;
  const previous = job.status;
  try {
    job.status = (await patchJob(job, status)).status;
  } catch (error) {
    showSnackbar(error.message || "Couldn't move it.");
    return;
  }
  const before = sessionLists(session);
  await recordSessionStep(key, "skipped", { reason, message: "", offerUndo: false });
  // a step another tab beat still moved the job, so undo covers the job alone
  const stepped = state.applySession === session && recordedAs(session, key) === "skipped";
  const { revision } = session;
  offerUndoSnackbar(message, [sessionScope(session), key], async () => {
    try {
      job.status = (await patchJob(job, previous)).status;
    } catch (error) {
      showSnackbar(error.message || "Couldn't undo.");
      return;
    }
    if (stepped) await undoSessionStep({ key, before, revision });
    else { renderApplySession(); showSnackbar("Undone."); }
  }, { latest: sessionScope(session) });
}

function saveSessionJobForLater() {
  return stepOutOfSession("saved", "Moved to Later", "Moved to Later.");
}

// out of the queue for good, back where it came from
function removeSessionJob() {
  return stepOutOfSession("new", "Removed from queue", "Back in Inbox.");
}

// you saw it closed before the check did
function closeSessionPosting() {
  const job = state.jobs.find((item) => item.dedupe_key === state.applySession?.keys[state.applySession.index]);
  if (job) Object.assign(job, { liveness_status: "closed" });
  return stepOutOfSession("archived", "Posting closed", "Marked closed.");
}

// last in line next time, out of the way now. one undo puts both back
async function moveSessionJobToEnd() {
  const session = state.applySession;
  if (!session) return;
  const key = session.keys[session.index];
  const keys = queueJobs().map((job) => job.dedupe_key);
  const undoMove = reorderQueue(key, keys.length - 1, { quiet: true });
  const before = sessionLists(session);
  await recordSessionStep(key, "skipped", { reason: "Moved to end", message: "", offerUndo: false });
  const stepped = state.applySession === session && recordedAs(session, key) === "skipped";
  const { revision } = session;
  offerUndoSnackbar("Moved to the end of the queue.", [sessionScope(session), key], async () => {
    undoMove?.();
    if (stepped) await undoSessionStep({ key, before, revision });
    else renderApplySession();
  }, { latest: sessionScope(session) });
}

async function hideSessionJob(trigger) {
  const session = state.applySession;
  if (!session) return;
  const key = session.keys[session.index];
  const job = state.jobs.find((item) => item.dedupe_key === key);
  if (!job || state.pending.has(key)) return;
  if (!await confirmDelete({ ...hideCopy([job]), action: "Hide", trigger })) return;
  // step past it first: hiding takes it out of state.jobs
  await recordSessionStep(key, "skipped", { reason: "Hidden", message: "", offerUndo: false });
  hideJobs([key], { confirmed: true });
}

function advanceApplySession() {
  const session = state.applySession;
  if (!session) return;
  const key = session.keys[session.index];
  recordSessionStep(key, "skipped", { reason: "Skipped in session", message: "Skipped." });
}

function stepApplySession(delta) {
  const session = state.applySession;
  if (!session) return;
  let index = session.index + delta;
  // pass over jobs removed during the session, in the direction of travel
  while (index >= 0 && index < session.keys.length && !state.jobs.some((job) => job.dedupe_key === session.keys[index])) index += delta;
  if (index < 0) return;
  if (index >= session.keys.length) endApplySession();
  else showSessionJob(index);
}

async function markSessionApplied() {
  const session = state.applySession;
  if (!session) return;
  const key = session.keys[session.index];
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  const previous = job?.status || "applying";
  const origin = effectOrigin(key);
  const documentId = document.querySelector("#session-resume")?.value || null;
  try {
    const response = await secureWrite(`/api/v1/applications/${encodeURIComponent(key)}/applied`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ document_id: documentId }),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The application could not be saved.");
    jobsWriteLanded();
    const snapshot = (await response.json()).snapshot;
    if (job) Object.assign(job, { status: "applied", applied_at: snapshot.captured_at, resume_document_id: snapshot.resume_document_id, resume_name: snapshot.resume_name, queue_position: null });
  } catch (error) {
    showSnackbar(error instanceof Error ? error.message : "The application could not be saved.");
    return;
  }
  celebrate("applied", previous, origin);
  // a repeat mark has nothing to revert
  recordSessionStep(key, "applied", { message: "Marked applied.", ...(previous === "applied" ? {} : { job, status: previous }) });
}

async function endApplySession({ offerUndo = true } = {}) {
  const session = state.applySession;
  if (!session) return;
  if (session.endedAt) { navigate("/queue/session/summary"); return; }
  const key = session.keys[Math.min(session.index, session.keys.length - 1)];
  const before = sessionLists(session);
  try {
    await writeSession(session, { ...before, ended: true }, session.revision);
  } catch (error) {
    // still open, so stay here
    const text = error.conflict ? "The session changed in another tab, so this tab now shows that version." : `${error.message} The session is still open.`;
    assertiveRegion.textContent = text;
    showSnackbar(text);
    if (error.conflict || state.jobs.some((job) => job.dedupe_key === key)) renderApplySession();
    return;
  }
  navigate("/queue/session/summary");
  const { revision } = session;
  if (offerUndo) offerUndoSnackbar("Session ended.", [sessionScope(session)], () => undoSessionStep({ key, before, revision }), { latest: sessionScope(session) });
}

// another tab may have moved on
async function refreshApplySession() {
  const session = state.applySession;
  if (!session || !window.location.pathname.startsWith("/queue/session/")) return;
  const read = sessionLoads.start();
  try {
    const response = await fetch(`/api/v1/queue/session/${session.id}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const row = (await response.json()).session;
    if (!sessionLoads.current(read) || state.applySession !== session || staleRead(session, row)) return;
    adoptSession(row);
    renderApplySession();
  } catch {} finally {
    sessionLoads.finish(read);
  }
}

function updateNav(root) {
  searchField.hidden = root !== "inbox";
  searchTrigger.hidden = root === "inbox";
  document.querySelectorAll("[data-nav]").forEach((item) => {
    if (item.dataset.nav === root) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current");
  });
  placeNavHighlight();
  updateQueueCount();
}

function renderRoute({ focus = false } = {}) {
  searchTimer.cancel();
  const root = routeRoot();
  document.documentElement.dataset.applySession = String(root === "queue" && window.location.pathname.startsWith("/queue/session"));
  updateNav(root);
  if (root !== "profile") closeScan();
  if (root === "inbox") {
    parseInboxUrl();
    renderInbox({ focus });
    if (!state.loaded && !state.loading) loadInbox();
  } else if (root === "queue") {
    if (window.location.pathname.startsWith("/queue/session")) renderApplySession({ focus });
    else renderQueue({ focus });
    if (!state.loaded && !state.loading) loadInbox();
  } else if (root === "tracker") {
    renderTracker({ focus });
    if (!state.loaded && !state.loading) loadInbox();
    if (!state.trackerData && !state.trackerLoading) loadTrackerData();
  } else if (root === "companies") {
    const name = companyNameFromRoute();
    if (name !== state.companyLoadedName) state.companiesData = null;
    renderCompanies({ focus });
    if (!state.loaded && !state.loading) loadInbox();
    // the h1 arrives with the data
    if (!state.companiesData) { state.companiesFocusPending ||= focus; loadCompanies(name); }
    if (name && !state.trackerData && !state.trackerLoading) loadTrackerData({ background: true });
  } else if (root === "profile") {
    renderProfile({ focus });
    if (!state.loaded && !state.loading) loadInbox();
    if (!state.rules && !state.rulesLoading) loadRules();
  } else renderPlaceholder(root, { focus });
  mountBulkBars(); // a bar may have gone
}

async function loadInbox() {
  if (state.loading) return;
  state.loading = true;
  state.error = "";
  state.skeletonAt = 0;
  clearTimeout(loadingTimer);
  loadingTimer = setTimeout(() => {
    state.skeletonAt = performance.now();
    if (routeRoot() === "inbox") renderInbox();
    else if (routeRoot() === "queue") renderRoute();
  }, 300);
  const read = jobLoads.start();
  try {
    const session = navigator.onLine ? await refreshSession({ force: true }) : { csrf_token: "", features: {} };
    state.csrf = session.csrf_token || "";
    state.quickFillEnabled = Boolean(session.features?.quick_fill);
    state.aiOverviewFeature = Boolean(session.features?.ai_overview);
    state.aiOverviewEnabled = state.aiOverviewFeature && storedValue(AI_SUMMARIES_KEY) !== "off";
    state.scanEnabled = Boolean(session.features?.scan_run);
    refreshScanFooter();
    quickFillTrigger.hidden = !state.quickFillEnabled;
    quickFillSheet.hidden = !state.quickFillEnabled;
    if (state.quickFillEnabled && !state.quickFillProfile && !state.quickFillError) loadQuickFillData();
    if (!state.quickFillEnabled) closeQuickFill({ restoreFocus: false });
    const [jobsResponse, viewsResponse, logosResponse, iconKeysResponse] = await Promise.all([
      fetch("/api/v1/jobs", { credentials: "same-origin", headers: { Accept: "application/json" } }),
      fetch("/api/v1/saved-views", { credentials: "same-origin", headers: { Accept: "application/json" } }),
      fetch("/static/company-logos/manifest.json", { credentials: "same-origin", headers: { Accept: "application/json" } }),
      fetch("/api/v1/company-icons", { credentials: "same-origin", headers: { Accept: "application/json" } }),
    ]);
    if (jobsResponse.redirected || viewsResponse.redirected
        || !jobsResponse.headers.get("Content-Type")?.includes("application/json")
        || !viewsResponse.headers.get("Content-Type")?.includes("application/json")) {
      authRecovery();
      throw new Error("Session expired. Reconnecting through Authentik…");
    }
    if (!jobsResponse.ok) throw new Error((await jobsResponse.json().catch(() => ({}))).error || "The job list did not respond.");
    if (!viewsResponse.ok) throw new Error((await viewsResponse.json().catch(() => ({}))).error || "Saved views did not respond.");
    const [payload, viewsPayload] = await Promise.all([jobsResponse.json(), viewsResponse.json()]);
    const logos = logosResponse.ok ? await logosResponse.json().catch(() => ({})) : {};
    const iconKeys = iconKeysResponse.ok ? await iconKeysResponse.json().catch(() => ({})) : {};
    state.companyLogos = Object.fromEntries(Object.entries(logos).map(([name, filename]) => [normalizeCompany(name), filename]));
    state.companyIconKeys = new Set(Array.isArray(iconKeys.keys) ? iconKeys.keys : []);
    const wait = state.skeletonAt ? Math.max(0, 500 - (performance.now() - state.skeletonAt)) : 0;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    if (jobLoads.current(read) || !state.loaded) adoptJobs(payload.jobs); // a queue reload already won
    adoptSavedViews(viewsPayload);
    state.refreshedAt = payload.refreshed_at || null;
    state.loaded = true;
    inboxLoadedAt = Date.now();
    clearTimeout(inboxRetryTimer);
    inboxRetryTimer = null;
    updateNotifications();
    updateQueueCount();
    if (!state.trackerData && !state.trackerLoading) loadTrackerData({ background: true });
    try { localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString()); } catch { /* Storage is optional. */ }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The job list did not respond.";
    if (!state.loaded) state.error = message;
    else if (Date.now() - lastNetworkNoticeAt > 60000) {
      showSnackbar(`${message} Keeping the last loaded jobs; retrying shortly.`);
      lastNetworkNoticeAt = Date.now();
    }
    if (navigator.onLine && !inboxRetryTimer) {
      inboxRetryTimer = setTimeout(() => { inboxRetryTimer = null; loadInbox(); }, 15000);
    }
  } finally {
    jobLoads.finish(read);
    clearTimeout(loadingTimer);
    state.loading = false;
    renderRoute();
  }
}

function updateOfflineState() {
  offlineState.hidden = navigator.onLine;
  if (!navigator.onLine) {
    state.csrf = "";
    state.quickFillEnabled = false;
    quickFillTrigger.hidden = true;
    quickFillSheet.hidden = true;
  }
}

function currentJob() {
  return state.jobs.find((job) => job.dedupe_key === state.selectedKey) || null;
}

function detectedAts(job = currentJob()) {
  const known = new Set(["greenhouse", "lever", "ashby", "workday"]);
  try {
    const host = new URL(job?.url || "").hostname.toLowerCase();
    if (host.includes("greenhouse.io")) return "greenhouse";
    if (host.includes("lever.co")) return "lever";
    if (host.includes("ashbyhq.com")) return "ashby";
    if (host.includes("myworkdayjobs.com")) return "workday";
  } catch { /* Some imported jobs do not have a valid application URL yet. */ }
  return sourceList(job || {}).find((source) => known.has(source.toLowerCase()))?.toLowerCase() || "default";
}

function templateValue(body, job = currentJob()) {
  const values = {
    company: job?.company || "",
    role: job?.title || "",
    term: job?.terms || "",
    location: job?.location || "",
  };
  return String(body || "").replace(/\{(company|role|term|location)\}/g, (_, key) => values[key]);
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

// A plain new tab in every browser. window.open with a features string, even
// just "noopener", reads as a popup request to Firefox and its forks, and Zen
// shows popups as a small floating window instead of a tab.
function openInNewTab(url) {
  if (!url) return;
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}

const quickFillWords = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Every typed word has to match, in any order. Punctuation is ignored ("co-op",
// "coop", "co op"). Long answers are matched by name only, so a short query is
// not drowned in essay text.
function quickFillMatches(item, query) {
  const own = quickFillWords(`${item.label} ${item.group} ${item.detail || ""}`);
  const value = String(item.value).length <= 300 ? quickFillWords(item.value) : "";
  const haystack = `${own} ${value}`;
  const compact = haystack.replace(/ /g, "");
  return quickFillWords(query).split(" ").every((word) => word && (haystack.includes(word) || compact.includes(word)));
}

// Name matches come before value-only matches.
function quickFillRank(item, query) {
  const label = quickFillWords(item.label);
  const words = quickFillWords(query).split(" ");
  if (words.every((word) => label.split(" ").some((part) => part.startsWith(word)))) return 0;
  return words.every((word) => label.includes(word)) ? 1 : 2;
}

function quickFillGroups() {
  const profile = state.quickFillProfile || {};
  const query = state.quickFillQuery.trim().toLowerCase();
  const fields = (Array.isArray(profile.fields) ? profile.fields : [])
    .filter((field) => String(field.value || "").trim())
    .map((field) => ({
      key: `field:${field.key}`, label: field.label || field.key,
      value: String(field.value), group: field.group || "Identity", pinned: Boolean(field.pinned),
    }));
  const documents = (Array.isArray(profile.documents) ? profile.documents : [])
    .filter((document) => document?.name)
    .map((document) => ({
      key: `document:${document.name}`, label: document.name,
      value: String(document.url || document.name), group: "Documents",
      detail: document.date ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${document.date}T00:00:00`)) : "",
    }));
  const templates = (Array.isArray(profile.answer_templates) ? profile.answer_templates : [])
    .filter((template) => String(template?.body || "").trim())
    .map((template) => {
      const value = templateValue(profile.answer_overrides?.[template.name] ?? template.body);
      return { key: `template:${template.name}`, label: template.name, value, group: "Short answers", detail: `${new Intl.NumberFormat().format(value.length)} characters` };
    });
  const account = profile.company_account;
  const accountItems = account?.sign_in_email ? [{
    key: "account:email", label: "ATS sign-in email", value: account.sign_in_email,
    group: "ATS account", detail: account.account_exists === true ? "Account confirmed" : account.account_exists === false ? "No account yet" : "Account status unknown",
  }] : [];
  const stories = (Array.isArray(profile.stories) ? profile.stories : [])
    .filter((story) => story?.title)
    .map((story) => {
      const value = [
        ["Situation", story.situation], ["Task", story.task], ["Action", story.action],
        ["Result", story.result], ["Reflection", story.reflection],
      ].filter(([, text]) => String(text || "").trim()).map(([label, text]) => `${label}: ${text}`).join("\n");
      return {
        key: `story:${story.id}`, label: story.title, value, group: "Story bank",
        detail: (story.competencies || []).join(" · "),
      };
    }).filter((story) => story.value);
  const all = [...fields, ...documents, ...templates, ...stories, ...accountItems];
  const order = state.atsOrdering[detectedAts()] || state.atsOrdering.default || [];
  const groups = [];
  const candidates = [
    ["Pinned", fields.filter((item) => item.pinned)],
    ...order.filter((name) => name !== "Pinned").map((name) => [name, all.filter((item) => item.group === name && !item.pinned)]),
  ];
  for (const [name, items] of candidates) {
    const visible = query ? items.filter((item) => quickFillMatches(item, query)).sort((a, b) => quickFillRank(a, query) - quickFillRank(b, query)) : items;
    if (visible.length) groups.push({ name, items: visible });
  }
  state.quickFillItems = groups.flatMap((group) => group.items);
  return groups;
}

function editorField(label, value, attributes, {
  multiline = false, type = "text", inputmode = "", autocomplete = "",
  spellcheck = "", autocapitalize = "",
} = {}) {
  const nativeAttributes = `${inputmode ? ` inputmode="${inputmode}"` : ""}${autocomplete ? ` autocomplete="${autocomplete}"` : ""}${spellcheck ? ` spellcheck="${spellcheck}"` : ""}${autocapitalize ? ` autocapitalize="${autocapitalize}"` : ""}`;
  const control = multiline
    ? `<textarea rows="3" ${attributes}>${escapeHtml(value)}</textarea>`
    : `<input type="${type}" value="${escapeHtml(value)}"${nativeAttributes} ${attributes}>`;
  return `<label class="quick-fill-edit-field"><span>${escapeHtml(label)}</span>${control}</label>`;
}

// --- profile editor lists ---

const profileNames = { fields: (row) => row.label || row.key, documents: (row) => row.name, answer_templates: (row) => row.name, stories: (row) => row.title };
const profileAttrs = (kind, row, property) => `data-profile-kind="${kind}" data-profile-id="${escapeHtml(itemId(kind, row))}" data-profile-property="${property}"`;

function findProfileItem(kind, id) {
  const wanted = String(state.quickFillAliases[id] ?? id);
  return (state.quickFillProfile?.[kind] || []).find((row) => itemId(kind, row) === wanted) || null;
}

// unsaved ids resolve to saved ones
function canonicalRef(ref) {
  const [kind, ...rest] = String(ref).split(":");
  const id = rest.join(":");
  return `${kind}:${state.quickFillAliases[id] ?? id}`;
}

function profileItemMarkup(kind, row, body) {
  const name = profileNames[kind](row) || PROFILE_KINDS[kind].one;
  return `<article class="profile-item" data-profile-ref="${escapeHtml(`${kind}:${itemId(kind, row)}`)}"><button class="profile-drag-handle drag-handle interactive" type="button" data-drag-handle aria-label="Reorder ${escapeHtml(name)}" title="Reorder ${escapeHtml(name)}">${icons.grip}</button><div class="profile-item-body">${body}</div>${moreButtonMarkup(name)}</article>`;
}

function profileAddMarkup(kind, scope, { label, button, placeholder, maxlength, extra = "" }) {
  const reason = limitReason(kind, (state.quickFillProfile?.[kind] || []).length);
  const hint = `profile-limit-${scope}-${kind}`;
  return `<div class="profile-add"><label class="quick-fill-edit-field"><span>${escapeHtml(label)}</span><input type="text" maxlength="${maxlength}" placeholder="${escapeHtml(placeholder)}" data-profile-add-input="${kind}" ${reason ? `disabled aria-describedby="${hint}"` : ""}></label>${extra}<button class="tonal-button interactive" type="button" data-profile-add="${kind}" ${reason ? `disabled aria-describedby="${hint}"` : ""}>${escapeHtml(button)}</button>${reason ? `<p class="profile-limit" id="${hint}">${escapeHtml(reason)}</p>` : ""}</div>`;
}

function profileSectionMarkup(kind, title, rows, empty, add) {
  const error = state.quickFillProfileError?.kind === kind ? `<p class="profile-error" role="alert">${escapeHtml(state.quickFillProfileError.message)}</p>` : "";
  return `<section data-profile-section="${kind}"><h3>${escapeHtml(title)}</h3>${rows.length ? `<div class="profile-list" data-profile-list="${kind}">${rows.join("")}</div>` : `<p class="quick-fill-empty">${escapeHtml(empty)}</p>`}${error}${add}</section>`;
}

function storyMarkup(story) {
  const attrs = (property) => profileAttrs("stories", story, property);
  return profileItemMarkup("stories", story, `<details class="quick-fill-edit-card"><summary>${escapeHtml(story.title)}</summary>${editorField("Title", story.title || "", attrs("title"))}${editorField("Competencies", (story.competencies || []).join(", "), attrs("competencies"))}${["situation", "task", "action", "result", "reflection"].map((part) => editorField(statusLabel(part), story[part] || "", attrs(part), { multiline: true })).join("")}</details>`);
}

function templateMarkup(template) {
  const count = `${new Intl.NumberFormat().format(String(template.body || "").length)} characters before variables are replaced`;
  return profileItemMarkup("answer_templates", template, `<details class="quick-fill-edit-card"><summary>${escapeHtml(template.name)}</summary>${editorField("Name", template.name || "", `data-profile-rename="answer_templates" data-profile-id="${escapeHtml(itemId("answer_templates", template))}" data-profile-property="name" maxlength="120"`)}${editorField("Template", template.body || "", profileAttrs("answer_templates", template, "body"), { multiline: true })}<small>${count}</small></details>`);
}

function fieldMarkup(field, scope) {
  const rename = (property, max) => `data-profile-rename="fields" data-profile-id="${escapeHtml(itemId("fields", field))}" data-profile-property="${property}" maxlength="${max}"`;
  const value = editorField(field.label || field.key, field.value || "", `${profileAttrs("fields", field, "value")} maxlength="10000"`, {
    multiline: String(field.value || "").length > 120 || String(field.value || "").includes("\n"),
  });
  return profileItemMarkup("fields", field, `${value}<details class="quick-fill-edit-card"><summary>Label and group<span class="profile-badge">${escapeHtml(field.group || "")}</span></summary>${editorField("Label", field.label || "", rename("label", 120))}${editorField("Group", field.group || "", `${rename("group", 80)} list="profile-groups-${scope}"`)}</details>`);
}

function fieldAddMarkup(profile, scope) {
  const groups = [...new Set((profile.fields || []).map((field) => field.group).filter(Boolean))];
  const list = `<datalist id="profile-groups-${scope}">${groups.map((group) => `<option value="${escapeHtml(group)}"></option>`).join("")}</datalist>`;
  const group = `<label class="quick-fill-edit-field profile-add-group"><span>Group</span><input type="text" maxlength="80" placeholder="${escapeHtml(groups.at(-1) || "Other")}" list="profile-groups-${scope}" data-profile-add-extra="fields-group"></label>`;
  const setup = (profile.fields || []).length ? "" : `<button class="tonal-button interactive" type="button" data-quick-fill-setup ${state.quickFillContextPendingKey || state.quickFillSetupSaving ? "disabled" : ""}>Create blank fields</button>`;
  return `${setup}${profileAddMarkup("fields", scope, { label: "New field", button: "Add field", placeholder: "Portfolio", maxlength: 120, extra: group })}${list}`;
}

function documentMarkup(document) {
  const name = `data-profile-rename="documents" data-profile-id="${escapeHtml(itemId("documents", document))}" data-profile-property="name" maxlength="160"`;
  const badge = document.default ? '<span class="profile-badge">Default resume</span>' : "";
  return profileItemMarkup("documents", document, `<details class="quick-fill-edit-card"><summary>${escapeHtml(document.name)}${badge}</summary>${editorField("Name", document.name || "", name)}${editorField("Date", document.date || "", profileAttrs("documents", document, "date"), { type: "date" })}${editorField("Path or URL", document.url || "", `${profileAttrs("documents", document, "url")} maxlength="2000"`, { inputmode: "url", spellcheck: "false", autocapitalize: "off" })}</details>`);
}

function quickFillEditorMarkup(scope = "docked", { job = currentJob(), data = true } = {}) {
  const profile = state.quickFillProfile || {};
  const fields = profileSectionMarkup("fields", "Profile fields", (profile.fields || []).map((field) => fieldMarkup(field, scope)), "No fields yet. Start with blank labels, then enter only what you want to reuse.", fieldAddMarkup(profile, scope));
  const templates = profileSectionMarkup("answer_templates", "Short answers", (profile.answer_templates || []).map(templateMarkup), "No templates yet.", profileAddMarkup("answer_templates", scope, { label: "New template", button: "Add template", placeholder: "Why this company", maxlength: 120 }));
  const documents = profileSectionMarkup("documents", "Documents", (profile.documents || []).map(documentMarkup), "No documents yet. Add a resume version to pick it when you mark an application.", profileAddMarkup("documents", scope, { label: "New document", button: "Add document", placeholder: "Platform resume", maxlength: 160 }));
  const stories = profileSectionMarkup("stories", "Story bank", (profile.stories || []).map(storyMarkup), "No stories yet.", profileAddMarkup("stories", scope, { label: "New story", button: "Add story", placeholder: "Stabilized a failing service", maxlength: 160 }));
  const overrides = (profile.answer_templates || []).map((template) => `<label class="quick-fill-edit-field"><span>${escapeHtml(template.name)} override</span><textarea rows="3" placeholder="Use the global template" data-context-kind="override" data-context-key="${escapeHtml(template.name)}">${escapeHtml(profile.answer_overrides?.[template.name] || "")}</textarea></label>`).join("");
  const account = profile.company_account || {};
  const accountEditor = job ? `<section><h3>${escapeHtml(job.company)} ATS account</h3><label class="quick-fill-edit-field"><span>Account exists</span><select data-context-kind="account" data-context-property="account_exists"><option value="" ${account.account_exists == null ? "selected" : ""}>Not recorded</option><option value="yes" ${account.account_exists === true ? "selected" : ""}>Yes</option><option value="no" ${account.account_exists === false ? "selected" : ""}>No</option></select></label>${editorField("Sign-in email", account.sign_in_email || "", 'data-context-kind="account" data-context-property="sign_in_email"', { type: "email", autocomplete: "email" })}${editorField("Password manager link", account.password_manager_url || "", 'data-context-kind="account" data-context-property="password_manager_url"', { type: "url", inputmode: "url", autocomplete: "off", spellcheck: "false", autocapitalize: "off" })}<p class="quick-fill-privacy">JobSeer never stores passwords.</p></section>` : "";
  return `<div class="quick-fill-editor">${accountEditor}${job ? `<section><h3>Answers for this job</h3>${overrides || '<p class="quick-fill-empty">No templates yet.</p>'}</section>` : ""}${fields}${documents}${templates}${stories}${data ? '<div class="quick-fill-data-actions"><button class="outlined-button interactive" type="button" data-profile-export>Export JSON</button><button class="outlined-button interactive" type="button" data-profile-import-trigger>Import JSON</button><input class="visually-hidden" type="file" accept="application/json,.json" data-profile-import tabindex="-1"></div>' : ""}</div>`;
}

function quickFillInnerMarkup({ popout = false, embedded = false } = {}) {
  const groups = quickFillGroups();
  const ats = detectedAts();
  let itemIndex = 0;
  const jobKey = currentJob()?.dedupe_key || "none";
  const tracked = state.copiedByJob.get(jobKey) || new Set();
  const content = groups.map((group, groupIndex) => {
    const rows = group.items.map((item, index) => {
      const flatIndex = itemIndex;
      itemIndex += 1;
      const copied = state.copiedKey === item.key;
      const wasCopied = tracked.has(item.key);
      return `<button class="copy-row interactive${copied ? " is-copied" : ""}" type="button" data-copy-index="${flatIndex}" data-tracked="${wasCopied}" tabindex="${flatIndex === 0 ? "0" : "-1"}"><span class="copy-row-copy"><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(item.detail || item.value)}</span></span><span class="copy-row-icon" aria-hidden="true">${copied || wasCopied ? icons.check : icons.copy}</span></button>`;
    }).join("");
    return `<section class="quick-fill-group" aria-labelledby="quick-fill-group-${groupIndex}"><h3 class="visually-hidden" id="quick-fill-group-${groupIndex}">${escapeHtml(group.name)}</h3>${rows}</section>`;
  }).join("");
  const order = ats === "default" ? "Standard order" : `${ats.slice(0, 1).toUpperCase()}${ats.slice(1)} order`;
  const guidance = state.atsOrdering._guidance?.[ats] || state.atsOrdering._guidance?.default || "";
  const where = popout ? "popout" : embedded ? "session" : "docked";
  const searching = state.quickFillSearch || Boolean(state.quickFillQuery);
  const passwordManagerUrl = safeHttpsUrl(state.quickFillProfile?.company_account?.password_manager_url);
  const passwordManager = passwordManagerUrl
    ? `<a class="icon-button interactive quick-fill-password-link" href="${escapeHtml(passwordManagerUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Open password manager" title="Password manager">${icons.shieldCheck}</a>`
    : "";
  const emptySetup = `<div class="quick-fill-setup"><h3>Set up your copy fields.</h3><p>Start with blank labels for contact, links, education, and availability. No personal details are prefilled.</p><button class="tonal-button interactive" type="button" data-quick-fill-setup ${state.quickFillContextPendingKey || state.quickFillSetupSaving ? "disabled" : ""}>Create blank fields</button></div>`;
  const search = searching ? `<label class="quick-fill-search" for="quick-fill-search-${where}">${icons.search}<input id="quick-fill-search-${where}" type="search" value="${escapeHtml(state.quickFillQuery)}" placeholder="Search fields" aria-label="Search Quick-fill fields"></label>` : "";
  const body = state.quickFillEdit
    ? quickFillEditorMarkup(where)
    : `${search}<div class="quick-fill-groups">${state.quickFillError ? `<div class="quick-fill-empty" role="alert">${escapeHtml(state.quickFillError)}</div>` : content || (!state.quickFillProfile ? '<p class="quick-fill-empty">Loading fields…</p>' : state.quickFillProfile.fields?.length ? '<p class="quick-fill-empty">No filled fields match this search. Use Edit to add a value.</p>' : emptySetup)}</div>`;
  const title = state.quickFillEdit
    ? `<span class="quick-fill-save-state">${escapeHtml(state.quickFillSaveState || "Changes save automatically")}</span>`
    : `<span${guidance ? ` title="${escapeHtml(guidance)}"` : ""}>${escapeHtml(order)}</span>${guidance ? `<span class="visually-hidden">. ${escapeHtml(guidance)}</span>` : ""}`;
  const tools = state.quickFillEdit
    ? '<button class="secondary-button interactive quick-fill-done" type="button" data-quick-fill-edit>Done</button>'
    : `${passwordManager}<button class="icon-button interactive" type="button" data-quick-fill-search-toggle aria-pressed="${searching}" aria-label="Search fields" title="Search">${icons.search}</button><button class="icon-button interactive" type="button" data-quick-fill-edit aria-label="Edit fields" title="Edit">${icons.pencil}</button>`;
  return `<div class="quick-fill-header"><h2 class="quick-fill-title">${icons.listChecks}<span class="visually-hidden">Quick-fill, </span>${title}</h2><div class="quick-fill-tools">${tools}<button class="icon-button interactive" type="button" data-quick-fill-popout aria-label="Pop out Quick-fill" title="Pop out" ${popout ? "hidden" : ""}>${icons.external}</button><button class="icon-button interactive" type="button" data-quick-fill-close aria-label="Close Quick-fill" title="Close" ${embedded ? "hidden" : ""}>${icons.close}</button></div></div>${body}`;
}

function bindQuickFillSurface(root, { popout = false } = {}) {
  root.addEventListener("click", (event) => {
    const copy = event.target.closest("[data-copy-index]");
    if (copy) { copyQuickFillItem(Number(copy.dataset.copyIndex)); return; }
    if (event.target.closest("[data-quick-fill-popout]")) { popOutQuickFill(); return; }
    if (event.target.closest("[data-quick-fill-search-toggle]")) {
      const open = !(state.quickFillSearch || state.quickFillQuery);
      Object.assign(state, { quickFillSearch: open, quickFillQuery: open ? state.quickFillQuery : "" });
      renderQuickFillSurfaces();
      if (open) requestAnimationFrame(() => root.querySelector("[id^='quick-fill-search-']")?.focus());
      return;
    }
    if (event.target.closest("[data-quick-fill-setup]")) { setupBlankQuickFill(root); return; }
    if (event.target.closest("[data-quick-fill-edit]")) {
      state.quickFillEdit = !state.quickFillEdit; renderQuickFill();
      requestAnimationFrame(() => (state.quickFillEdit ? root.querySelector("[data-profile-kind]") : root.querySelector("[data-copy-index]"))?.focus());
      return;
    }
    const add = event.target.closest("[data-profile-add]");
    if (add) { addProfileItem(add.dataset.profileAdd, root); return; }
    if (event.target.closest("[data-profile-export]")) { exportQuickFillProfile(); return; }
    if (event.target.closest("[data-profile-import-trigger]")) { root.querySelector("[data-profile-import]")?.click(); return; }
    if (event.target.closest("[data-quick-fill-close]")) {
      if (popout) state.quickFillPopout?.close(); else closeQuickFill();
    }
  });
  root.addEventListener("focusin", (event) => {
    if (event.target.matches("[data-profile-kind]")) beginProfileTyping(event.target);
    else if (event.target.matches("[data-context-kind]")) beginContextTyping(event.target);
  });
  root.addEventListener("focusout", (event) => {
    if (event.target.matches("[data-profile-kind]")) settleProfileTyping(event.target);
    else if (event.target.matches("[data-context-kind]")) settleContextTyping(event.target);
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches("[data-context-kind]:not(select)")) {
      updateQuickFillContext(event.target);
      return;
    }
    if (event.target.matches("[data-profile-kind]")) {
      updateQuickFillProfile(event.target);
      return;
    }
    if (!event.target.matches("[id^='quick-fill-search-']")) return;
    if (event.isComposing) return;
    state.quickFillQuery = event.target.value;
    const { id, selectionStart, selectionEnd } = event.target;
    if (id === "quick-fill-search-session") renderSessionQuickFill(); else renderQuickFill();
    const search = (popout ? state.quickFillPopout?.document : document)?.querySelector(`#${id}`);
    search?.focus(); search?.setSelectionRange(selectionStart, selectionEnd);
  });
  root.addEventListener("change", (event) => {
    if (event.target.matches("select[data-context-kind]")) { updateQuickFillContext(event.target); return; }
    if (event.target.matches("[data-profile-rename]")) { commitProfileProperty(event.target); return; }
    if (event.target.matches("[data-profile-import]") && event.target.files?.[0]) {
      const [file] = event.target.files; event.target.value = ""; importQuickFillProfile(file);
    }
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("[data-profile-add-input]")) { event.preventDefault(); addProfileItem(event.target.dataset.profileAddInput, root); return; }
    if (event.target.matches("input[data-profile-rename]") && (event.key === "Enter" || event.key === "Escape")) {
      event.preventDefault();
      if (event.key === "Escape") event.target.value = findProfileItem(event.target.dataset.profileRename, event.target.dataset.profileId)?.[event.target.dataset.profileProperty] ?? event.target.value;
      else commitProfileProperty(event.target);
      return;
    }
    const row = event.target.closest("[data-copy-index]");
    if (!row) return;
    const rows = [...root.querySelectorAll("[data-copy-index]")];
    const index = rows.indexOf(row);
    const next = event.key === "ArrowDown" ? Math.min(rows.length - 1, index + 1)
      : event.key === "ArrowUp" ? Math.max(0, index - 1)
      : event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : -1;
    if (next >= 0) {
      event.preventDefault(); rows.forEach((item, cursor) => { item.tabIndex = cursor === next ? 0 : -1; }); rows[next].focus();
    } else if (event.key === "Enter") { event.preventDefault(); copyQuickFillItem(Number(row.dataset.copyIndex)); }
  });
}

function setQuickFillSaveState(value) {
  state.quickFillSaveState = value;
  document.querySelectorAll(".quick-fill-save-state").forEach((element) => { element.textContent = value; });
  if (state.quickFillPopout && !state.quickFillPopout.closed) {
    state.quickFillPopout.document.querySelectorAll(".quick-fill-save-state").forEach((element) => { element.textContent = value; });
  }
}

function profileDocument(profile = state.quickFillProfile) {
  return {
    fields: cloneJson(profile?.fields || []),
    documents: cloneJson(profile?.documents || []),
    answer_templates: cloneJson(profile?.answer_templates || []),
    stories: cloneJson(profile?.stories || []),
  };
}

function profileContextDocument(profile = state.quickFillProfile) {
  return {
    answer_overrides: cloneJson(profile?.answer_overrides || {}),
    company_account: cloneJson(profile?.company_account || {
      account_exists: null, sign_in_email: "", password_manager_url: "",
    }),
  };
}

// --- profile saves ---
// one in flight, latest revision
const profileSaves = createSaveQueue({ send: sendProfile, onConflict: reportProfileConflict });

function queueProfileSave(changes = 1) {
  return profileSaves.save(changes);
}

function cancelAutosave() {
  clearTimeout(state.quickFillSaveTimer);
  state.quickFillSaveTimer = null;
}

async function sendProfile() {
  const version = state.quickFillSaveVersion;
  const sent = { ...withOrder(profileDocument()), revision: state.quickFillProfile?.revision ?? 0 };
  const known = new Set(["documents", "answer_templates"].flatMap((kind) => (state.quickFillSavedProfile?.[kind] || []).map((row) => `${kind}:${row.id}`)));
  setQuickFillSaveState("Saving…");
  try {
    const response = await fetch("/api/v1/profile", {
      method: "PUT", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({ profile: sent, ...(version === state.quickFillImportVersion ? { import: true } : {}) }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 409 && body.profile) { adoptProfileConflict(body.profile); return Object.assign(new Error(body.error || "Your profile changed in another tab."), { conflict: true }); }
    if (!response.ok) throw new Error(body.error || "Quick-fill could not be saved.");
    const saved = Object.assign(body.profile, profileContextDocument());
    const aliases = adoptIds(sent, saved, known);
    Object.assign(state.quickFillAliases, aliases);
    state.quickFillSavedProfile = cloneJson(saved);
    if (version === state.quickFillSaveVersion) state.quickFillProfile = saved;
    else {
      // later edits need the real ids
      state.quickFillProfile.revision = saved.revision;
      for (const kind of ["documents", "answer_templates"]) for (const row of state.quickFillProfile[kind] || []) if (row.id in aliases) row.id = aliases[row.id];
    }
    state.eligibility.clear();
    if (state.selectedKey) loadEligibility(state.selectedKey);
    setQuickFillSaveState("Saved automatically");
    return null;
  } catch (error) {
    if (version === state.quickFillSaveVersion && state.quickFillSavedProfile) {
      state.quickFillProfile = cloneJson(state.quickFillSavedProfile);
      renderQuickFill();
      renderSessionQuickFill();
    }
    setQuickFillSaveState("Not saved");
    assertiveRegion.textContent = `${error.message} Changes rolled back.`;
    showSnackbar(`${error.message} Changes rolled back.`);
    return error;
  }
}

// never overwrite the other tab
function adoptProfileConflict(latest) {
  state.quickFillSaveVersion += 1;
  Object.assign(latest, profileContextDocument());
  state.quickFillProfile = latest;
  state.quickFillSavedProfile = cloneJson(latest);
  renderQuickFill();
  renderSessionQuickFill();
  setQuickFillSaveState("Reloaded");
}

// a waiting autosave is lost too
function reportProfileConflict(dropped) {
  const typing = state.quickFillSaveTimer ? 1 : 0;
  cancelAutosave();
  const message = conflictMessage(dropped + typing);
  assertiveRegion.textContent = message;
  showSnackbar(message);
}

async function setupBlankQuickFill(root = null) {
  if (!state.quickFillEnabled || !state.quickFillProfile || state.quickFillProfile.fields?.length || state.quickFillSetupSaving || state.quickFillContextPendingKey) return;
  state.quickFillSetupSaving = true;
  state.quickFillProfile.fields = cloneJson(blankQuickFillFields);
  state.quickFillSaveVersion += 1;
  const error = await queueProfileSave();
  state.quickFillSetupSaving = false;
  if (error) return;
  const page = root?.id === "profile-quick-fill";
  if (page) state.profileEdit = true; else state.quickFillEdit = true;
  renderQuickFill();
  renderSessionQuickFill();
  requestAnimationFrame(() => document.querySelector(page ? "#profile-quick-fill [data-profile-kind]" : "#quick-fill-sheet [data-profile-kind], #session-quick-fill [data-profile-kind]")?.focus());
  showSnackbar("Blank Quick-fill fields are ready. Add only details you want to reuse.");
}

// --- profile changes ---
// so undo reverts one action

function applyProfileOp(op) {
  const renamed = op.type === "update" && op.kind === "answer_templates" && op.patch.name !== undefined ? findProfileItem("answer_templates", op.id)?.name : undefined;
  const result = applyOp(state.quickFillProfile, op, state.quickFillAliases);
  // overrides are keyed by name
  if (result.inverse && renamed !== undefined && renamed !== op.patch.name) {
    state.quickFillProfile.answer_overrides = renameOverrides(state.quickFillProfile.answer_overrides, renamed, op.patch.name);
    if (state.quickFillSavedContext) state.quickFillSavedContext.answer_overrides = renameOverrides(state.quickFillSavedContext.answer_overrides, renamed, op.patch.name);
  }
  return result;
}

// pending typing rides this save
function saveProfileChange() {
  const typing = state.quickFillSaveTimer ? 1 : 0;
  state.quickFillSaveVersion += 1;
  cancelAutosave();
  return queueProfileSave(1 + typing);
}

function changeProfile(op, { message, undone, focus = null, flip: animate = false }) {
  if (!state.quickFillProfile) return false;
  const kind = op.kind || "documents";
  const keys = opKeys(state.quickFillProfile, op);
  const result = applyProfileOp(op);
  if (result.noop) return false;
  if (result.error) {
    state.quickFillProfileError = { kind, message: result.error };
    rerenderProfile();
    return false;
  }
  state.quickFillProfileError = null;
  rerenderProfile({ focus, animate: animate && focus?.surface });
  const entry = { message, keys, run: () => undoProfileChange(result.inverse, undone, focus?.surface, entry) };
  offerMoveSnackbar(message, `profile-${kind}`, entry, saveProfileChange());
  return true;
}

async function undoProfileChange(inverse, undone, surface, entry) {
  if (!state.quickFillProfile) return;
  const doomed = inverse.type === "remove" && findProfileItem(inverse.kind, inverse.id);
  if (doomed) {
    const trigger = surface && [...surface.querySelectorAll(".profile-item[data-profile-ref]")].find((node) => canonicalRef(node.dataset.profileRef) === canonicalRef(`${inverse.kind}:${inverse.id}`))?.querySelector("[data-menu-trigger]");
    // cancelled, so keep the undo
    if (!await confirmRemoval(inverse.kind, doomed, trigger)) { if (entry) undoStack.push(entry); return; }
  }
  const result = applyProfileOp(inverse);
  if (result.noop) return;
  if (result.error) { showSnackbar(`Couldn't undo. ${result.error}`); return; }
  state.quickFillProfileError = null;
  const ref = inverse.type === "add" ? `${inverse.kind}:${itemId(inverse.kind, inverse.item)}` : inverse.type === "default" ? "" : `${inverse.kind}:${inverse.id}`;
  rerenderProfile({ focus: ref && surface ? { surface, ref, role: "[data-menu-trigger]", soft: true } : null, animate: inverse.type === "move" && surface });
  saveProfileChange().then((error) => { if (!error) showSnackbar(undone); });
}

function focusRole(element) {
  if (element.matches("[data-drag-handle]")) return "[data-drag-handle]";
  if (element.matches("[data-menu-trigger]")) return "[data-menu-trigger]";
  if (element.matches("[data-you-open]")) return "[data-you-open]";
  if (element.matches("summary")) return "summary";
  return element.dataset.profileProperty ? `[data-profile-property="${element.dataset.profileProperty}"]` : "";
}

function rerenderProfile({ focus = null, animate = null } = {}) {
  const render = renderQuickFillSurfaces;
  if (animate) flipKeyed(`#${animate.id} .profile-item[data-profile-ref]`, (node) => canonicalRef(node.dataset.profileRef), render);
  else render();
  if (focus?.surface?.isConnected) focusProfileTarget(focus.surface, focus);
}

const keptAttrs = ["data-profile-add-input", "data-profile-add", "data-profile-add-extra", "data-context-key", "data-context-property", "data-quick-fill-edit", "data-you-copy", "data-you-add", "data-you-edit", "data-you-done", "data-you-retry"];

function keptSelector(element) {
  if (element.id) return `#${CSS.escape(element.id)}`;
  const attr = keptAttrs.find((name) => element.hasAttribute(name));
  return attr ? `[${attr}="${CSS.escape(element.getAttribute(attr))}"]` : "";
}

// keep open cards, scroll and focus
function keepSurface(surface, render) {
  if (!surface) { render(); return; }
  const doc = surface.ownerDocument;
  const active = surface.contains(doc.activeElement) ? doc.activeElement : null;
  const item = active?.closest(".profile-item");
  const open = new Set([...surface.querySelectorAll(".profile-item details[open]")].map((node) => canonicalRef(node.closest(".profile-item").dataset.profileRef)));
  const scroll = surface.querySelector(".quick-fill-editor")?.scrollTop || 0;
  const listScroll = surface.querySelector(".quick-fill-groups")?.scrollTop || 0;
  const adds = [...surface.querySelectorAll("[data-profile-add-input], [data-profile-add-extra]")].map((input) => [keptSelector(input), input.value]);
  const was = active && (item ? { ref: item.dataset.profileRef, role: focusRole(active) } : { selector: keptSelector(active) });
  const range = active && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
  render();
  for (const node of surface.querySelectorAll(".profile-item[data-profile-ref]")) if (open.has(canonicalRef(node.dataset.profileRef))) node.querySelector("details")?.setAttribute("open", "");
  for (const [selector, value] of adds) { const input = selector && surface.querySelector(selector); if (input && !input.disabled) input.value = value; }
  const editor = surface.querySelector(".quick-fill-editor");
  if (editor) editor.scrollTop = scroll;
  const list = surface.querySelector(".quick-fill-groups");
  if (list) list.scrollTop = listScroll;
  if (!was || surface.contains(doc.activeElement)) return;
  if (was.ref) focusProfileTarget(surface, was);
  else if (was.selector) surface.querySelector(was.selector)?.focus({ preventScroll: true });
  if (range && doc.activeElement?.setSelectionRange && doc.activeElement.type !== "email" && doc.activeElement.type !== "url") doc.activeElement.setSelectionRange(...range);
}

function focusProfileTarget(surface, target) {
  const doc = surface.ownerDocument;
  if (target.soft && surface.contains(doc.activeElement)) return;
  if (target.add) {
    const add = surface.querySelector(target.button ? `[data-profile-add="${target.add}"]:not(:disabled)` : `[data-profile-add-input="${target.add}"]:not(:disabled)`) || surface.querySelector(`[data-you-add="${target.add}"]`) || surface.querySelector(`[data-profile-section="${target.add}"] h3`);
    if (add && !add.matches("h3")) add.focus({ preventScroll: false });
    else { const heading = surface.querySelector(".quick-fill-header h2") || surface.closest("section")?.querySelector("h2"); heading?.setAttribute("tabindex", "-1"); heading?.focus(); }
    return;
  }
  const wanted = canonicalRef(target.ref);
  const item = [...surface.querySelectorAll(".profile-item[data-profile-ref]")].find((node) => canonicalRef(node.dataset.profileRef) === wanted);
  if (!item) return;
  if (target.open) item.querySelector("details")?.setAttribute("open", "");
  const control = (target.role && item.querySelector(target.role)) || item.querySelector("[data-menu-trigger]");
  if (control === doc.activeElement) return;
  control?.focus({ preventScroll: true });
  control?.scrollIntoView({ block: "nearest" });
}

function newProfileItem(kind, text, root) {
  const taken = (state.quickFillProfile?.[kind] || []).map((row) => itemId(kind, row));
  if (kind === "stories") return { id: newId("story", taken), title: text, situation: "", task: "", action: "", result: "", reflection: "", competencies: [] };
  if (kind === "answer_templates") return { id: newId("new-template", taken), name: text, body: "" }; // the server assigns the real id
  if (kind === "documents") return { id: newId("new-document", taken), name: text, date: "", url: "", default: false };
  if (kind === "fields") {
    const group = root.querySelector('[data-profile-add-extra="fields-group"]');
    return { key: fieldKey(text, taken), label: text, group: group?.value.trim() || group?.placeholder || "Other", value: "", pinned: false };
  }
  return null;
}

function addProfileItem(kind, root) {
  const input = root.querySelector(`[data-profile-add-input="${kind}"]`);
  if (!input || input.disabled) return;
  const { one } = PROFILE_KINDS[kind];
  const text = input.value.trim();
  const surface = root.closest("#quick-fill-sheet, #session-quick-fill") || root;
  if (!text) {
    state.quickFillProfileError = { kind, message: `Enter a name for the new ${one} first.` };
    rerenderProfile({ focus: { surface, add: kind } });
    return;
  }
  const item = newProfileItem(kind, text, root);
  const noun = `${one.slice(0, 1).toUpperCase()}${one.slice(1)}`;
  const ref = `${kind}:${itemId(kind, item)}`;
  const value = input.value;
  input.value = "";
  const added = changeProfile({ type: "add", kind, item }, { message: `${noun} added.`, undone: `${noun} removed.`, focus: { surface, ref, role: profileFirstInput[kind], open: true } });
  if (!added) { const again = surface.querySelector(`[data-profile-add-input="${kind}"]`); if (again) again.value = value; }
}

const profileFirstInput = { stories: '[data-profile-property="situation"]', answer_templates: '[data-profile-property="body"]', documents: '[data-profile-property="url"]', fields: '[data-profile-property="value"]' };

const renameCopy = {
  "answer_templates:name": { empty: "A template needs a name.", message: "Template renamed.", undone: "Rename undone." },
  "documents:name": { empty: "A document needs a name.", message: "Document renamed.", undone: "Rename undone." },
  "fields:label": { empty: "A field needs a label.", message: "Field renamed.", undone: "Rename undone." },
  "fields:group": { empty: "A field needs a group.", message: (group) => `Moved to ${group}.`, undone: "Group change undone." },
};

// one undo entry per rename
function commitProfileProperty(control) {
  const kind = control.dataset.profileRename;
  const property = control.dataset.profileProperty;
  const item = findProfileItem(kind, control.dataset.profileId);
  const copy = renameCopy[`${kind}:${property}`];
  if (!item || !copy) return;
  const value = control.value.trim();
  if (value === String(item[property] ?? "")) { control.value = value; return; }
  const surface = control.closest("#quick-fill-sheet, #session-quick-fill, #profile-quick-fill");
  const focus = surface && { surface, ref: `${kind}:${itemId(kind, item)}`, role: `[data-profile-property="${property}"]` };
  if (!value) {
    state.quickFillProfileError = { kind, message: copy.empty };
    rerenderProfile({ focus });
    return;
  }
  const changed = changeProfile({ type: "update", kind, id: itemId(kind, item), patch: { [property]: value } }, { message: typeof copy.message === "function" ? copy.message(value) : copy.message, undone: copy.undone, focus });
  if (changed || !focus) return;
  // keep their text beside the error
  const again = [...surface.querySelectorAll(`[data-profile-rename="${kind}"]`)].find((input) => input.dataset.profileProperty === property && canonicalRef(`${kind}:${input.dataset.profileId}`) === canonicalRef(focus.ref));
  if (again) { again.value = control.value; again.closest("details")?.setAttribute("open", ""); again.focus(); }
}

function profileContext(el) {
  const [kind, ...rest] = el.dataset.profileRef.split(":");
  const id = rest.join(":");
  const rows = state.quickFillProfile?.[kind];
  const item = findProfileItem(kind, id);
  if (!item || !rows) return null;
  return { el, kind, id: itemId(kind, item), item, index: rows.indexOf(item), count: rows.length, name: profileNames[kind](item), surface: el.closest("#quick-fill-sheet, #session-quick-fill, #profile-quick-fill") };
}

// pointer drops let the spring settle
function moveProfileItem(c, to, { role = "[data-menu-trigger]", pointer = false } = {}) {
  const target = Math.max(0, Math.min(c.count - 1, to));
  const focus = c.surface && !pointer ? { surface: c.surface, ref: `${c.kind}:${c.id}`, role } : null;
  const moved = changeProfile({ type: "move", kind: c.kind, id: c.id, to: target }, { message: moveAnnouncement(target, c.count), undone: "Move undone.", focus, flip: true });
  if (moved) announce(moveAnnouncement(target, c.count));
  return moved;
}

// the loaded count may be stale
async function documentReferences(id) {
  const wanted = String(state.quickFillAliases[id] ?? id);
  if (!(state.quickFillSavedProfile?.documents || []).some((row) => String(row.id) === wanted)) return 0; // unsaved, nothing points here
  const response = await fetch("/api/v1/profile", { credentials: "same-origin", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Couldn't check which applications use this document.");
  const latest = (await response.json()).profile;
  return Number(latest.documents?.find((row) => String(row.id) === wanted)?.application_count) || 0;
}

async function removalWarning(kind, item) {
  if (kind === "documents") {
    const count = await documentReferences(itemId(kind, item));
    return { count, text: referenceWarning(count) };
  }
  if (kind === "fields") return { count: 0, text: eligibilityWarning(String(item.key).toLowerCase(), state.quickFillProfile.eligibility_checks) };
  return { count: 0, text: "" };
}

// other records change, so carrel confirms
async function confirmRemoval(kind, item, trigger) {
  let warning;
  try {
    warning = await removalWarning(kind, item);
  } catch (error) {
    showSnackbar(`${error.message} Nothing was deleted.`);
    return null;
  }
  if (warning.text && !await confirmDelete({ title: `Delete “${profileNames[kind](item) || PROFILE_KINDS[kind].one}”?`, body: warning.text, trigger })) return null;
  return warning;
}

async function deleteProfileItem(c) {
  const checked = await confirmRemoval(c.kind, c.item, c.el.querySelector("[data-menu-trigger]"));
  if (!checked) return;
  const item = findProfileItem(c.kind, c.id);
  if (!item) return; // a reload removed it first
  const rows = state.quickFillProfile[c.kind];
  const index = rows.indexOf(item);
  const next = rows[index + 1] || rows[index - 1];
  const noun = `${PROFILE_KINDS[c.kind].one.slice(0, 1).toUpperCase()}${PROFILE_KINDS[c.kind].one.slice(1)}`;
  // carrel: next item, else add box
  const focus = c.surface && (next ? { surface: c.surface, ref: `${c.kind}:${itemId(c.kind, next)}`, role: "[data-menu-trigger]" } : { surface: c.surface, add: c.kind });
  const undone = c.kind === "documents" ? restoredMessage(checked.count) : `${noun} restored.`;
  changeProfile({ type: "remove", kind: c.kind, id: c.id }, { message: `${noun} deleted.`, undone, focus });
}

function setDefaultDocument(c, id) {
  const focus = c.surface && { surface: c.surface, ref: `documents:${c.id}`, role: "[data-menu-trigger]" };
  const copy = id == null
    ? { message: "No default resume. Apply sessions start with none picked.", undone: "Default resume restored." }
    : { message: `${c.name} is now the default resume.`, undone: "Default resume change undone." };
  changeProfile({ type: "default", id }, { ...copy, focus });
}

let confirmResolve = null;

// cancel is the default focus
function confirmDelete({ title, body, action = "Delete", cancel = "Cancel", trigger }) {
  if (confirmDialog.open) return Promise.resolve(false);
  confirmDialog.querySelector("#confirm-title").textContent = title;
  confirmDialog.querySelector("#confirm-body").textContent = body;
  confirmDialog.querySelector("[data-confirm-accept]").textContent = action;
  confirmDialog.querySelector("[data-confirm-cancel]").textContent = cancel;
  confirmDialog.returnValue = "";
  rememberDialogTrigger(trigger);
  confirmDialog.showModal();
  confirmDialog.querySelector("[data-confirm-cancel]").focus();
  return new Promise((resolve) => { confirmResolve = resolve; });
}

// --- record editors ---
// one dialog serves every record

function editFieldMarkup(field) {
  const id = `edit-${field.name}`;
  const attrs = [
    field.required ? "required" : "", field.maxlength ? `maxlength="${field.maxlength}"` : "",
    field.inputmode ? `inputmode="${field.inputmode}"` : "", `autocomplete="${field.autocomplete || "off"}"`,
    field.inputmode === "url" ? 'spellcheck="false" autocapitalize="off"' : "",
    field.min ? `min="${field.min}"` : "", field.max ? `max="${field.max}"` : "",
    field.help ? `aria-describedby="${id}-help"` : "", field.list?.length ? `list="${id}-list"` : "",
  ].filter(Boolean).join(" ");
  const control = field.options
    ? `<select id="${id}" name="${field.name}" ${attrs}>${field.options.map(([value, label]) => `<option value="${escapeHtml(value)}" ${value === (field.value ?? "") ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>`
    : field.rows
    ? `<textarea id="${id}" name="${field.name}" rows="${field.rows}" ${attrs}>${escapeHtml(field.value ?? "")}</textarea>`
    : `<input id="${id}" name="${field.name}" type="${field.type || "text"}" value="${escapeHtml(field.value ?? "")}" ${attrs}>`;
  const list = field.list?.length ? `<datalist id="${id}-list">${field.list.map((value) => `<option value="${escapeHtml(value)}"></option>`).join("")}</datalist>` : "";
  return `<label class="capture-field" for="${id}"><span>${escapeHtml(field.label)}${field.optional ? " <small>(optional)</small>" : ""}</span>${control}${list}${field.help ? `<small class="edit-help" id="${id}-help">${escapeHtml(field.help)}</small>` : ""}</label>`;
}

function openEditor({ title, intro = "", fields, save, key = "", trigger = null, focusBack = null, focus = "", submit = "Save", always = false }) {
  if (editDialog.open || confirmDialog.open) return;
  editor = {
    key, fields, save, focusBack, always, saving: false,
    trigger: trigger instanceof HTMLElement ? trigger : document.activeElement,
    original: Object.fromEntries(fields.map((field) => [field.name, field.value ?? ""])),
  };
  editDialog.querySelector("#edit-title").textContent = title;
  const introNode = editDialog.querySelector("#edit-intro");
  introNode.textContent = intro;
  introNode.hidden = !intro;
  editDialog.querySelector(".dialog-heading [data-edit-cancel]").setAttribute("aria-label", `Close ${title}`);
  editDialog.querySelector("#edit-fields").innerHTML = fields.map(editFieldMarkup).join("");
  editDialog.querySelector("#edit-submit").textContent = submit;
  showEditError("");
  editDialog.showModal();
  editForm.elements[focus || fields[0].name]?.focus();
}

function showEditError(message) {
  const node = editDialog.querySelector("#edit-error");
  node.textContent = message;
  node.hidden = !message;
}

function editorChanges() {
  const draft = Object.fromEntries(editor.fields.map((field) => [field.name, editForm.elements[field.name].value]));
  return changedFields(editor.original, draft);
}

async function submitEditor() {
  if (!editor || editor.saving) return;
  const changes = editorChanges();
  // a confirm can save as is
  if (!Object.keys(changes).length && !editor.always) { closeEditor(); return; }
  const button = editDialog.querySelector("#edit-submit");
  editor.saving = true;
  button.setAttribute("aria-disabled", "true");
  const error = await editor.save(changes);
  if (!editor) return;
  editor.saving = false;
  button.removeAttribute("aria-disabled");
  if (error) { showEditError(error); return; }
  closeEditor();
}

// the trigger may have rerendered
function closeEditor() {
  const current = editor;
  editor = null;
  if (editDialog.open) editDialog.close();
  if (current?.trigger?.isConnected) current.trigger.focus({ preventScroll: true });
  else current?.focusBack?.();
}

async function cancelEditor() {
  if (!editor || editor.saving) return;
  if (!Object.keys(editorChanges()).length) { closeEditor(); return; }
  const keep = !await confirmDelete({
    title: "Discard changes?", body: "Your edits here haven't been saved.",
    action: "Discard", cancel: "Keep editing", trigger: document.activeElement,
  });
  if (!keep) closeEditor();
}

// rows rerender after a save
function recordFocus(selector, fallback) {
  return () => {
    const node = document.querySelector(selector);
    const target = node ? (node.matches(".job-row, [data-menu-trigger]") ? node : node.querySelector("button[data-menu-trigger]")) : null;
    (target || document.querySelector(fallback))?.focus({ preventScroll: true });
  };
}

function trackedJob(key) {
  return state.jobs.find((job) => job.dedupe_key === key) || state.trackerData?.applications?.find((job) => job.dedupe_key === key);
}

function editPosting(key, { trigger = null, focusBack = null, focus = "" } = {}) {
  const job = trackedJob(key);
  if (!job || state.pending.has(key)) return;
  const text = state.descriptions.get(key)?.value?.description_text || "";
  openEditor({
    title: "Edit posting", intro: "Fix what the capture got wrong. Scout refreshes keep your changes.",
    key, trigger, focusBack, focus,
    fields: [
      { name: "company", label: "Company", value: job.posting_company ?? job.company, required: true, maxlength: 500, autocomplete: "organization", help: job.posting_company && job.posting_company !== job.company ? `Shown as ${job.company} because that company was renamed or merged.` : "" },
      { name: "title", label: "Role title", value: job.title, required: true, maxlength: 500 },
      { name: "url", label: "Posting URL", type: "url", inputmode: "url", value: job.url, required: Boolean(job.url), optional: !job.url, maxlength: 4096 },
      { name: "description", label: "Description", value: text, rows: 10, optional: true, maxlength: 100000, help: "Correct the posting text. Sections and highlights are read from it." },
    ],
    save: (changes) => savePostingEdit(key, changes),
  });
  // a late load still prefills
  if (!state.descriptions.has(key)) loadDescription(key).then(() => {
    // the dialog may hold another posting now
    const field = editor?.key === key && editForm.elements.description;
    const loaded = state.descriptions.get(key)?.value?.description_text || "";
    if (field && !field.value && loaded) { field.value = loaded; editor.original.description = loaded; }
  });
}

async function savePostingEdit(key, changes) {
  try {
    const response = await secureWrite(`/api/v1/jobs/${encodeURIComponent(key)}/posting`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(changes),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return body.error || "Couldn't save the posting. Retry shortly.";
    applyPostingResult(key, body);
    if (body.edit_id) offerUndoSnackbar("Posting updated.", [key, `posting:${key}`], () => undoPostingEdit(body.edit_id, key), { latest: `posting:${key}` });
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : "Couldn't save the posting. Retry shortly.";
  }
}

function applyPostingResult(key, { job, description }) {
  if (job) for (const found of [state.jobs.find((item) => item.dedupe_key === key), state.trackerData?.applications?.find((item) => item.dedupe_key === key)]) {
    if (found) Object.assign(found, { company: job.company, posting_company: job.posting_company, company_key: job.company_key, title: job.title, url: job.url });
  }
  if (description) {
    state.descriptions.set(key, { loading: false, showLoader: false, value: description, error: description.description_error || "" });
    const found = state.jobs.find((item) => item.dedupe_key === key);
    if (found) { found.pay = description.pay || ""; found.pay_checked = Boolean(description.description_text); }
    state.overviews.delete(key);
    state.overviewCacheAttempted.delete(key);
    showCachedOverview(key);
  }
  if (state.companiesData) state.companiesData = null;
  jobsWriteLanded(); trackerWriteLanded();
  if (routeRoot() === "companies") loadCompanies();
  renderJobSurface();
}

async function undoPostingEdit(id, key) {
  try {
    const response = await secureWrite(`/api/v1/posting-edits/${id}/undo`, { method: "POST", headers: { Accept: "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Couldn't undo the edit.");
    applyPostingResult(key, body);
  } catch (error) {
    showSnackbar(error instanceof Error ? error.message : "Couldn't undo the edit.");
    return;
  }
  showSnackbar("Posting edit undone.");
}

const jsonHeaders = { "Content-Type": "application/json", Accept: "application/json" };
const revisionAliases = new Map();

// our own undo isnt a conflict
function currentRevision(scope, revision) {
  let known = revision;
  while (revisionAliases.has(`${scope}@${known}`)) known = revisionAliases.get(`${scope}@${known}`);
  return known;
}

// keeps focus through a rerender
function rerenderRecords(focusBack) {
  state.peopleEpoch += 1;
  if (routeRoot() === "tracker") renderTracker();
  else if (routeRoot() === "companies") renderCompanies();
  else if (routeRoot() === "inbox" && state.loaded) renderSelectedJob();
  if (focusBack && (!document.activeElement || document.activeElement === document.body)) focusBack();
}

function interviewFocus(id) {
  return recordFocus(`:is(.agenda-item, .calendar-event)[data-interview-id="${id}"]`, "#tracker-title");
}

function editInterview(interview) {
  openEditor({
    title: `Edit ${interview.company} interview`,
    focusBack: interviewFocus(interview.id),
    fields: [
      { name: "starts_at", label: "Starts", type: "datetime-local", value: toLocalInput(interview.starts_at), required: true },
      { name: "ends_at", label: "Ends", type: "datetime-local", value: toLocalInput(interview.ends_at), optional: true },
      { name: "location", label: "Location", value: interview.location, optional: true, maxlength: 500 },
      { name: "notes", label: "Notes", value: interview.notes, optional: true, rows: 4, maxlength: 20000 },
    ],
    save(changes) {
      const payload = { ...changes };
      for (const name of ["starts_at", "ends_at"]) {
        if (!(name in payload)) continue;
        payload[name] = fromLocalInput(payload[name]);
        if (payload[name] === undefined) return Promise.resolve("Enter a valid interview date and time.");
      }
      return saveInterview(interview.id, payload, { message: "Interview updated.", undone: "Interview edit undone." });
    },
  });
}

async function setInterviewCancelled(interview, cancelled) {
  const error = await saveInterview(interview.id, { cancelled }, cancelled
    ? { message: "Interview cancelled.", undone: "Interview is scheduled again." }
    : { message: "Interview is scheduled again.", undone: "Interview cancelled again." });
  if (error) { assertiveRegion.textContent = error; showSnackbar(error); }
}

// undo sends the old values back
async function saveInterview(id, payload, { message = "", undone = "", offer = true, aliasFrom = null } = {}) {
  let body;
  const list = state.trackerData?.interviews;
  const place = (interview) => {
    const index = list ? list.findIndex((item) => item.id === id) : -1;
    if (index >= 0) list[index] = interview;
    rerenderRecords(interviewFocus(id));
  };
  try {
    const response = await secureWrite(`/api/v1/interviews/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(payload) });
    body = await response.json().catch(() => ({}));
    if (response.status === 404) throw new Error("This interview was deleted in another tab.");
    // show what the other tab saved
    if (response.status === 409 && body.interview) { place(body.interview); throw new Error("It changed in another tab, so it now shows that version."); }
    if (!response.ok) throw new Error(body.error || "Couldn't save the interview. Retry shortly.");
  } catch (error) {
    return error instanceof Error ? error.message : "Couldn't save the interview. Retry shortly.";
  }
  place(body.interview);
  if (aliasFrom !== null) revisionAliases.set(`interview:${id}@${aliasFrom}`, body.interview.revision);
  if (offer) {
    const restore = Object.fromEntries(Object.keys(payload).map((name) => [name, name === "cancelled" ? Boolean(body.previous.cancelled_at) : body.previous[name]]));
    const after = body.interview.revision;
    offerUndoSnackbar(message, [`interview:${id}`], async () => {
      restore.expected_revision = currentRevision(`interview:${id}`, after);
      const error = await saveInterview(id, restore, { offer: false, aliasFrom: body.previous.revision });
      showSnackbar(error ? `Couldn't undo. ${error}` : undone);
    }, { latest: `interview:${id}` });
  }
  return "";
}

async function deleteInterview(interview, { confirmed = false } = {}) {
  const when = formatAbsolute(interview.starts_at);
  if (!confirmed && !await confirmDelete({
    title: `Delete the ${interview.company} interview on ${when}?`,
    body: "It leaves the tracker and the calendar export. You can undo only right after. To keep a record of it, cancel it instead.",
    trigger: document.activeElement,
  })) return;
  const list = state.trackerData?.interviews || [];
  const index = list.findIndex((item) => item.id === interview.id);
  if (index < 0) return;
  const shown = [...document.querySelectorAll(":is(.agenda-item, .calendar-event)[data-interview-id]")].map((node) => node.dataset.interviewId);
  const focus = focusAfterRemoval(shown, [String(interview.id)], ":is(.agenda-item, .calendar-event)", "data-interview-id", "#tracker-title");
  const [removed] = list.splice(index, 1);
  rerenderRecords();
  focus();
  try {
    const response = await secureWrite(`/api/v1/interviews/${interview.id}`, { method: "DELETE", headers: { Accept: "application/json" } });
    // another tab got there first
    if (response.status === 404) { showSnackbar("Already deleted in another tab."); return; }
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't delete the interview.");
  } catch (error) {
    list.splice(index, 0, removed);
    rerenderRecords(interviewFocus(interview.id));
    assertiveRegion.textContent = `${error.message} Change undone.`;
    showSnackbar(`${error.message} Change undone.`);
    return;
  }
  offerUndoSnackbar("Interview deleted.", [`interview:${interview.id}`], () => restoreInterview(interview.id, index));
}

async function restoreInterview(id, index) {
  try {
    const response = await secureWrite(`/api/v1/interviews/${id}/restore`, { method: "POST", headers: { Accept: "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Couldn't restore the interview.");
    const list = state.trackerData?.interviews;
    if (list && !list.some((item) => item.id === id)) list.splice(Math.min(index, list.length), 0, body.interview);
  } catch (error) {
    showSnackbar(`Couldn't undo. ${error instanceof Error ? error.message : ""}`.trim());
    return;
  }
  rerenderRecords(interviewFocus(id));
  showSnackbar("Interview restored.");
}

function contactFocus(id) {
  return recordFocus(`.contact-row[data-contact-id="${id}"]`, "#company-contacts-title");
}

function companyContacts() {
  return state.companiesData?.company?.contacts || null;
}

function editContact(contact) {
  openEditor({
    title: `Edit ${contact.name}`,
    focusBack: contactFocus(contact.id),
    fields: [
      { name: "name", label: "Name", value: contact.name, required: true, maxlength: 500 },
      { name: "title", label: "Role", value: contact.title, optional: true, maxlength: 500 },
      { name: "email", label: "Email", type: "email", value: contact.email, optional: true, maxlength: 500 },
      { name: "linkedin_url", label: "LinkedIn URL", type: "url", inputmode: "url", value: contact.linkedin_url, optional: true, maxlength: 2000 },
    ],
    save: (changes) => saveContact(contact.id, changes, { message: "Contact updated.", undone: "Contact edit undone." }),
  });
}

async function saveContact(id, payload, { message = "", undone = "", offer = true, aliasFrom = null } = {}) {
  let body;
  const list = companyContacts();
  const place = (contact) => {
    const index = list ? list.findIndex((item) => item.id === id) : -1;
    if (index >= 0) list[index] = contact;
    rerenderRecords(contactFocus(id));
  };
  try {
    const response = await secureWrite(`/api/v1/contacts/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(payload) });
    body = await response.json().catch(() => ({}));
    if (response.status === 404) throw new Error("This contact was deleted in another tab.");
    // show what the other tab saved
    if (response.status === 409 && body.contact) { place(body.contact); throw new Error("It changed in another tab, so it now shows that version."); }
    if (!response.ok) throw new Error(body.error || "Couldn't save the contact. Retry shortly.");
  } catch (error) {
    return error instanceof Error ? error.message : "Couldn't save the contact. Retry shortly.";
  }
  place(body.contact);
  if (aliasFrom !== null) revisionAliases.set(`contact:${id}@${aliasFrom}`, body.contact.revision);
  if (offer) {
    const restore = pickFields(body.previous, Object.keys(payload));
    const after = body.contact.revision;
    offerUndoSnackbar(message, [`contact:${id}`], async () => {
      restore.expected_revision = currentRevision(`contact:${id}`, after);
      const error = await saveContact(id, restore, { offer: false, aliasFrom: body.previous.revision });
      showSnackbar(error ? `Couldn't undo. ${error}` : undone);
    }, { latest: `contact:${id}` });
  }
  return "";
}

// counts come from linkedin rows
function shiftConnections(contact, delta) {
  const company = state.companiesData?.company;
  if (company && contact.source === "linkedin_csv") company.connections_count = Math.max(0, (company.connections_count || 0) + delta);
  if (contact.source === "linkedin_csv") jobsWriteLanded();
}

async function deleteContact(contact) {
  const list = companyContacts();
  const index = list ? list.findIndex((item) => item.id === contact.id) : -1;
  if (index < 0) return;
  const focus = focusAfterRemoval(list.map((item) => String(item.id)), [String(contact.id)], ".contact-row", "data-contact-id", ".contact-add summary");
  const [removed] = list.splice(index, 1);
  shiftConnections(removed, -1);
  rerenderRecords();
  focus();
  try {
    const response = await secureWrite(`/api/v1/contacts/${contact.id}`, { method: "DELETE", headers: { Accept: "application/json" } });
    // another tab got there first
    if (response.status === 404) { showSnackbar("Already deleted in another tab."); return; }
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn't delete the contact.");
  } catch (error) {
    if (companyContacts() === list) list.splice(index, 0, removed);
    shiftConnections(removed, 1);
    rerenderRecords(contactFocus(contact.id));
    assertiveRegion.textContent = `${error.message} Change undone.`;
    showSnackbar(`${error.message} Change undone.`);
    return;
  }
  offerUndoSnackbar(`${contact.name} deleted.`, [`contact:${contact.id}`], () => restoreContact(removed, index, list));
}

async function restoreContact(contact, index, list) {
  try {
    const response = await secureWrite(`/api/v1/contacts/${contact.id}/restore`, { method: "POST", headers: { Accept: "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Couldn't restore the contact.");
    // another company may be open now
    if (companyContacts() === list && !list.some((item) => item.id === contact.id)) list.splice(Math.min(index, list.length), 0, body.contact);
  } catch (error) {
    showSnackbar(`Couldn't undo. ${error instanceof Error ? error.message : ""}`.trim());
    return;
  }
  shiftConnections(contact, 1);
  rerenderRecords(contactFocus(contact.id));
  showSnackbar(`${contact.name} restored.`);
}

// --- companies ---

function companyPath(company) {
  return `/api/v1/companies/${encodeURIComponent(company.key)}`;
}

async function companyWrite(url, init, fallback) {
  try {
    const response = await secureWrite(url, { headers: jsonHeaders, ...init });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body, error: response.ok ? "" : body.error || fallback };
  } catch (error) {
    return { status: 0, body: {}, error: error instanceof Error ? error.message : fallback };
  }
}

// job cards show company names
function companiesChanged() {
  jobsWriteLanded(); trackerWriteLanded();
  if (routeRoot() === "companies") loadCompanies();
  else state.companiesData = null;
}

function findCompany(key) {
  const data = state.companiesData;
  return data?.company?.key === key ? data.company : data?.companies?.find((item) => item.key === key) || null;
}

async function companyIndex() {
  if (state.companiesData?.companies) return state.companiesData.companies;
  try {
    const response = await fetch("/api/v1/companies", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    return (await response.json()).companies;
  } catch { return null; }
}

function addCompany(trigger) {
  openEditor({
    title: "Add company", intro: "Keep contacts and notes before the scout finds a job there. Its jobs join it once found.",
    trigger,
    fields: [{ name: "name", label: "Company name", value: "", required: true, maxlength: 500, autocomplete: "organization" }],
    async save({ name }) {
      const { body, error } = await companyWrite("/api/v1/companies", { method: "POST", body: JSON.stringify({ name }) }, "Couldn't add the company. Retry shortly.");
      if (error) return error;
      // after the editor hands focus back
      setTimeout(() => {
        state.companiesData = null;
        navigate(`/companies/${encodeURIComponent(body.company.name)}`);
        showSnackbar(body.created ? `${body.company.name} added.` : `${body.company.name} is already a company, so it's open now.`);
      }, 0);
      return "";
    },
  });
}

function companyFocus(key) {
  return recordFocus(`[data-company-key="${CSS.escape(key)}"]`, "#companies-title, #company-title");
}

function renameCompany(company) {
  openEditor({
    title: `Rename ${company.name}`, intro: "The scout keeps matching its jobs, even under the old name.",
    focusBack: companyFocus(company.key),
    fields: [{ name: "name", label: "Company name", value: company.name, required: true, maxlength: 500, autocomplete: "organization" }],
    save: ({ name }) => saveCompanyName(company.key, name, { message: `Renamed to ${name}.`, undone: "Rename undone." }),
  });
}

function placeCompany(key, company) {
  const found = findCompany(key);
  if (found) Object.assign(found, { name: company.name, revision: company.revision, hidden: company.hidden });
  // the url names the company
  if (state.companiesData?.company?.key === key) {
    state.companyLoadedName = company.name;
    history.replaceState(history.state, "", `/companies/${encodeURIComponent(company.name)}`);
  }
  if (routeRoot() === "companies") renderCompanies();
}

// undo sends the old name back
async function saveCompanyName(key, name, { message = "", undone = "", offer = true, expected = null, aliasFrom = null } = {}) {
  const payload = expected === null ? { name } : { name, expected_revision: expected };
  const { status, body, error } = await companyWrite(`/api/v1/companies/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify(payload) }, "Couldn't rename the company. Retry shortly.");
  if (status === 404) return "This company was merged into another in another tab.";
  // show what the other tab saved
  if (status === 409 && body.company) { placeCompany(key, body.company); return "It changed in another tab, so it now shows that version."; }
  if (error) return error;
  placeCompany(key, body.company);
  companiesChanged();
  if (aliasFrom !== null) revisionAliases.set(`company:${key}@${aliasFrom}`, body.company.revision);
  if (offer) {
    const after = body.company.revision;
    offerUndoSnackbar(message, [`company:${key}`], async () => {
      const failed = await saveCompanyName(key, body.previous.name, { offer: false, expected: currentRevision(`company:${key}`, after), aliasFrom: body.previous.revision });
      showSnackbar(failed ? `Couldn't undo. ${failed}` : undone);
    }, { latest: `company:${key}` });
  }
  return "";
}

async function pickMergeTarget(c) {
  const companies = await companyIndex();
  if (!companies) { showSnackbar("Couldn't load companies. Retry shortly."); return; }
  const source = companies.find((item) => item.key === c.company.key) || c.company;
  const targets = mergeTargets(companies, source);
  if (!targets.length) { showSnackbar("There's no other company to merge into."); return; }
  openEditor({
    title: `Merge ${source.name}`, intro: "The company you pick keeps its name, ATS account and logo.",
    focusBack: companyFocus(source.key),
    fields: [{ name: "target", label: "Merge into", value: "", required: true, options: [["", "Pick a company"], ...targets.map((item) => [item.key, item.name])] }],
    save({ target }) {
      const picked = targets.find((item) => item.key === target);
      if (!picked) return Promise.resolve("Pick a company to merge into.");
      setTimeout(() => confirmMerge(source, picked, c), 0);
      return Promise.resolve("");
    },
  });
}

async function confirmMerge(source, target, c) {
  const trigger = document.activeElement;
  if (!await confirmDelete({ ...mergeCopy(source, target), action: "Merge", trigger })) return;
  const list = state.companiesData?.companies;
  const order = list ? filterCompanies(list, { query: state.companyQuery, show: state.companyShow }).map((item) => item.key) : [];
  const { status, body, error } = await companyWrite(`${companyPath(source)}/merge`, { method: "POST", body: JSON.stringify({ target: target.key }) }, "Couldn't merge. Retry shortly.");
  if (error) {
    const message = status === 404 ? "One of these was merged into another company in another tab. Reload and retry." : error;
    assertiveRegion.textContent = message;
    showSnackbar(message);
    return;
  }
  if (c.detail) {
    state.companiesData = null;
    navigate(`/companies/${encodeURIComponent(body.company.name)}`, { replace: true });
  } else if (list) {
    // carrel: next card, else previous
    const focus = focusAfterRemoval(order, [source.key], ".company-card", "data-company-key", "[data-company-more]");
    list.splice(list.findIndex((item) => item.key === source.key), 1);
    renderCompanies();
    focus();
  }
  companiesChanged();
  const after = body.company.revision;
  offerUndoSnackbar(`Merged ${source.name} into ${target.name}.`, [`company:${target.key}`, `company:${source.key}`],
    () => undoMerge(body, source, target, after), { latest: `company:${target.key}` });
}

async function undoMerge(merged, source, target, after) {
  const expected = currentRevision(`company:${target.key}`, after);
  const { body, error } = await companyWrite(`/api/v1/company-merges/${merged.merge_id}/undo`, { method: "POST", body: JSON.stringify({ expected_revision: expected }) }, "Couldn't undo the merge.");
  if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
  // both match their pre-merge state
  revisionAliases.set(`company:${target.key}@${after - 1}`, body.target.revision);
  revisionAliases.set(`company:${source.key}@${merged.source.revision}`, body.company.revision);
  companiesChanged();
  showSnackbar(`${source.name} is its own company again.`);
}

async function setCompanyHidden(c, hidden, { offer = true } = {}) {
  const company = findCompany(c.company.key) || c.company;
  const list = state.companiesData?.companies;
  const leaving = !c.detail && list && state.companyShow !== (hidden ? "hidden" : "all");
  const order = leaving ? filterCompanies(list, { query: state.companyQuery, show: state.companyShow }).map((item) => item.key) : [];
  const focus = leaving ? focusAfterRemoval(order, [company.key], ".company-card", "data-company-key", "[data-company-more]") : null;
  company.hidden = hidden;
  renderCompanies();
  focus?.();
  const { status, error } = await companyWrite(`${companyPath(company)}/${hidden ? "hide" : "restore"}`, { method: "POST", body: "{}" }, "Couldn't save the change.");
  // another tab got there first
  if (status === 404) { showSnackbar(hidden ? "Already hidden in another tab." : "Already shown in another tab."); return; }
  if (error) {
    company.hidden = !hidden;
    renderCompanies();
    companyFocus(company.key)();
    assertiveRegion.textContent = `${error} Change undone.`;
    showSnackbar(`${error} Change undone.`);
    return;
  }
  if (!offer) return;
  offerUndoSnackbar(hidden ? `${company.name} hidden from Companies.` : `${company.name} is back in Companies.`, [`company-hidden:${company.key}`], async () => {
    await setCompanyHidden({ ...c, company }, !hidden, { offer: false });
    if (document.activeElement === document.body) companyFocus(company.key)();
  });
}

function linkFocus(id) {
  return recordFocus(`.company-link-row[data-link-id="${id}"]`, "[data-add-company-link]");
}

function companyLinks() {
  return state.companiesData?.company?.saved_links || null;
}

function linkFields(link) {
  return [
    { name: "url", label: "URL", type: "url", inputmode: "url", value: link.url, required: true, maxlength: 2000, help: "Only https:// addresses are saved." },
    { name: "label", label: "Label", value: link.label, optional: true, maxlength: 200, help: "Shown instead of the address." },
  ];
}

function addCompanyLink(trigger) {
  const company = state.companiesData?.company;
  if (!company) return;
  openEditor({
    title: `Add a ${company.name} link`, trigger, fields: linkFields({ url: "", label: "" }),
    async save(changes) {
      const { body, error } = await companyWrite(`${companyPath(company)}/links`, { method: "POST", body: JSON.stringify({ url: changes.url, label: changes.label || "" }) }, "Couldn't add the link. Retry shortly.");
      if (error) return error;
      const list = companyLinks();
      if (list && state.companiesData.company.key === company.key) list.push(body.link);
      rerenderRecords();
      // carrel: added items take focus
      setTimeout(() => linkFocus(body.link.id)(), 0);
      offerUndoSnackbar("Link added.", [`link:${body.link.id}`], () => deleteLink(body.link, { offer: false }));
      return "";
    },
  });
}

function editLink(link) {
  openEditor({
    title: "Edit link", focusBack: linkFocus(link.id), fields: linkFields(link),
    save: (changes) => saveLink(link.id, changes, { message: "Link updated.", undone: "Link edit undone." }),
  });
}

async function saveLink(id, payload, { message = "", undone = "", offer = true, aliasFrom = null } = {}) {
  const list = companyLinks();
  const place = (link) => {
    const index = list ? list.findIndex((item) => item.id === id) : -1;
    if (index >= 0) list[index] = link;
    rerenderRecords(linkFocus(id));
  };
  const { status, body, error } = await companyWrite(`/api/v1/company-links/${id}`, { method: "PATCH", body: JSON.stringify(payload) }, "Couldn't save the link. Retry shortly.");
  if (status === 404) return "This link was deleted in another tab.";
  // show what the other tab saved
  if (status === 409 && body.link) { place(body.link); return "It changed in another tab, so it now shows that version."; }
  if (error) return error;
  place(body.link);
  if (aliasFrom !== null) revisionAliases.set(`link:${id}@${aliasFrom}`, body.link.revision);
  if (offer) {
    const restore = pickFields(body.previous, Object.keys(payload));
    const after = body.link.revision;
    offerUndoSnackbar(message, [`link:${id}`], async () => {
      restore.expected_revision = currentRevision(`link:${id}`, after);
      const failed = await saveLink(id, restore, { offer: false, aliasFrom: body.previous.revision });
      showSnackbar(failed ? `Couldn't undo. ${failed}` : undone);
    }, { latest: `link:${id}` });
  }
  return "";
}

async function deleteLink(link, { offer = true } = {}) {
  const list = companyLinks();
  const index = list ? list.findIndex((item) => item.id === link.id) : -1;
  if (index < 0) return;
  const focus = focusAfterRemoval(list.map((item) => String(item.id)), [String(link.id)], ".company-link-row", "data-link-id", "[data-add-company-link]");
  const [removed] = list.splice(index, 1);
  rerenderRecords();
  focus();
  const { status, error } = await companyWrite(`/api/v1/company-links/${link.id}`, { method: "DELETE" }, "Couldn't delete the link.");
  // another tab got there first
  if (status === 404) { showSnackbar("Already deleted in another tab."); return; }
  if (error) {
    if (companyLinks() === list) list.splice(index, 0, removed);
    rerenderRecords(linkFocus(link.id));
    assertiveRegion.textContent = `${error} Change undone.`;
    showSnackbar(`${error} Change undone.`);
    return;
  }
  if (offer) offerUndoSnackbar("Link deleted.", [`link:${link.id}`], () => restoreLink(removed, index, list));
  else showSnackbar("Link removed.");
}

async function restoreLink(link, index, list) {
  const { body, error } = await companyWrite(`/api/v1/company-links/${link.id}/restore`, { method: "POST" }, "Couldn't restore the link.");
  if (error) { showSnackbar(`Couldn't undo. ${error}`); return; }
  // another company may be open now
  if (companyLinks() === list && !list.some((item) => item.id === link.id)) list.splice(Math.min(index, list.length), 0, body.link);
  rerenderRecords(linkFocus(link.id));
  showSnackbar("Link restored.");
}

function openProfileItem(c, role) {
  if (!c.surface) return;
  // the page reads until asked to edit
  if (c.surface.id === "profile-quick-fill" && !state.profileEdit) { state.profileEdit = true; renderProfileYou(); }
  focusProfileTarget(c.surface, { ref: `${c.kind}:${c.id}`, role, open: true });
}

function dropProfileItem({ key, item: dropped, to, keyboard }) {
  const item = dropped?.isConnected ? dropped : document.querySelector(`.profile-item[data-profile-ref="${CSS.escape(key)}"]`);
  const c = item && profileContext(item);
  if (!c) return null;
  moveProfileItem(c, to.index, keyboard ? { role: "[data-drag-handle]" } : { pointer: true });
  return c.surface?.querySelector(`.profile-item[data-profile-ref="${CSS.escape(key)}"]`) || null;
}

function updateQuickFillProfile(control) {
  const item = findProfileItem(control.dataset.profileKind, control.dataset.profileId);
  const property = control.dataset.profileProperty;
  if (!item || !property) return;
  item[property] = property === "competencies"
    ? control.value.split(",").map((value) => value.trim()).filter(Boolean)
    : control.value;
  const counter = control.closest(".quick-fill-edit-card")?.querySelector("small");
  if (counter && property === "body") counter.textContent = `${new Intl.NumberFormat().format(control.value.length)} characters before variables are replaced`;
  state.quickFillSaveVersion += 1;
  cancelAutosave();
  setQuickFillSaveState("Unsaved changes");
  state.quickFillSaveTimer = setTimeout(() => { state.quickFillSaveTimer = null; queueProfileSave(); }, 600);
}

function profileTyping(control) {
  const { profileKind: kind, profileId: id, profileProperty: property } = control.dataset;
  const ref = canonicalRef(`${kind}:${id}`);
  return { kind, id, property, ref, scope: `typing:${ref}:${property}` };
}

function beginProfileTyping(control) {
  const { kind, id, property, scope } = profileTyping(control);
  const item = property && findProfileItem(kind, id);
  if (item) textSessions.begin(scope, cloneJson(item[property] ?? ""));
}

// one undo per settled edit
function settleProfileTyping(control) {
  const { kind, id, property, ref, scope } = profileTyping(control);
  const before = textSessions.end(scope);
  const item = findProfileItem(kind, id);
  const change = item && textChange(before, cloneJson(item[property] ?? ""));
  if (!change) return;
  const saved = state.quickFillSaveTimer ? (cancelAutosave(), queueProfileSave()) : profileSaves.busy ? queueProfileSave(0) : Promise.resolve(null);
  const key = `profile:${ref}`;
  const entry = { message: "Quick-fill edit saved.", keys: [key], latest: key, run: () => undoProfileTyping(kind, id, property, change) };
  offerMoveSnackbar("Quick-fill edit saved.", "", entry, saved);
}

function undoProfileTyping(kind, id, property, { before, after }) {
  const item = findProfileItem(kind, id);
  if (!item) { showSnackbar("Couldn't undo. That item was deleted."); return; }
  // a newer edit owns it now
  if (textChange(after, item[property] ?? "")) { showSnackbar("Couldn't undo. It changed again since."); return; }
  const result = applyProfileOp({ type: "update", kind, id, patch: { [property]: cloneJson(before) } });
  if (result.error) { showSnackbar(`Couldn't undo. ${result.error}`); return; }
  rerenderProfile();
  saveProfileChange().then((error) => { if (!error) showSnackbar("Quick-fill edit undone."); });
}

// --- job and company details ---
// each field saves alone, in order
const contextSaves = new Map();
const contextPending = new Map();
const contextCommitted = new Map();
const contextLast = new Map();
const contextDrafts = new Map();

function commitContext(field, value) { contextCommitted.set(field.scope, { record: field.record, value }); }

function contextField(control, job) {
  const kind = control.dataset.contextKind;
  const name = kind === "override" ? control.dataset.contextKey : control.dataset.contextProperty;
  const record = kind === "override" ? `job:${job.dedupe_key}` : `company:${job.company.trim().toLowerCase()}`;
  return { kind, name, record, scope: `context:${record}:${kind}:${name}` };
}

function controlValue(control) {
  if (control.dataset.contextProperty !== "account_exists") return control.value;
  return control.value === "" ? null : control.value === "yes";
}

function contextValueIn(doc, { kind, name }) {
  if (kind === "override") return doc?.answer_overrides?.[name] ?? "";
  return doc?.company_account?.[name] ?? (name === "account_exists" ? null : "");
}

function setContextValue(doc, { kind, name }, value) {
  if (!doc) return;
  if (kind === "override") {
    doc.answer_overrides ||= {};
    if (value) doc.answer_overrides[name] = value; else delete doc.answer_overrides[name];
    return;
  }
  doc.company_account ||= { account_exists: null, sign_in_email: "", password_manager_url: "" };
  doc.company_account[name] = value;
}

const contextKeyOf = (job) => `${job.dedupe_key}\u0000${job.company}`;

// only the details on screen
function placeContextValue(job, field, value, { saved = true } = {}) {
  if (state.quickFillContextKey !== contextKeyOf(job)) return;
  setContextValue(state.quickFillProfile, field, value);
  if (saved) setContextValue(state.quickFillSavedContext, field, value);
}

function updateQuickFillContext(control) {
  if (!state.quickFillProfile) return;
  const job = currentJob();
  if (!job) return;
  const field = contextField(control, job);
  const value = controlValue(control);
  if (!contextCommitted.has(field.scope)) commitContext(field, contextValueIn(state.quickFillSavedContext, field));
  placeContextValue(job, field, value, { saved: false });
  clearTimeout(contextDrafts.get(field.scope)?.timer);
  const run = () => { contextDrafts.delete(field.scope); return queueContextField(job, field, value); };
  contextDrafts.set(field.scope, { timer: setTimeout(run, 600), run });
  setQuickFillSaveState("Unsaved changes");
}

// resolves to the outcome
function queueContextField(job, field, value, expected = undefined) {
  contextPending.set(field.record, (contextPending.get(field.record) || 0) + 1);
  const run = (contextSaves.get(field.record) || Promise.resolve()).then(() => sendContextField(job, field, value, expected));
  contextSaves.set(field.record, run);
  contextLast.set(field.scope, run);
  run.then(() => contextPending.set(field.record, contextPending.get(field.record) - 1));
  return run;
}

async function sendContextField(job, field, value, expected) {
  // the last committed value
  const prior = expected === undefined ? contextCommitted.get(field.scope)?.value : expected;
  const undoing = expected !== undefined;
  setQuickFillSaveState("Saving…");
  const { status, body, error } = await companyWrite("/api/v1/profile/context", { method: "PUT", body: JSON.stringify({
    dedupe_key: job.dedupe_key, company: job.company,
    field: { kind: field.kind, name: field.name, value, ...(prior === undefined ? {} : { expected: prior }) },
  }) }, "Job-specific Quick-fill details could not be saved.");
  if (status === 409) {
    commitContext(field, body.value);
    placeContextValue(job, field, body.value);
    rerenderProfile();
    setQuickFillSaveState("Reloaded");
    if (!undoing) showSnackbar("That detail changed elsewhere, so it now shows that version.");
    return { conflict: true, value: body.value };
  }
  if (error) {
    if (!undoing) placeContextValue(job, field, prior);
    rerenderProfile();
    setQuickFillSaveState("Not saved");
    if (!undoing) { assertiveRegion.textContent = `${error} Change undone.`; showSnackbar(`${error} Change undone.`); }
    return { error };
  }
  // write echoes it, skip reread
  const saved = body.value;
  commitContext(field, saved);
  placeContextValue(job, field, saved);
  setQuickFillSaveState("Saved automatically");
  return { saved };
}

function beginContextTyping(control) {
  const job = currentJob();
  if (job) textSessions.begin(contextField(control, job).scope, controlValue(control));
}

// one undo per settled field
async function settleContextTyping(control) {
  const job = currentJob();
  if (!job) return;
  const field = contextField(control, job);
  const before = textSessions.end(field.scope);
  const draft = contextDrafts.get(field.scope);
  if (draft) { clearTimeout(draft.timer); draft.run(); }
  const outcome = await contextLast.get(field.scope);
  if (!outcome || outcome.conflict || outcome.error) return;
  const change = textChange(before, contextCommitted.get(field.scope)?.value);
  if (!change) return;
  offerUndoSnackbar("Quick-fill detail saved.", [field.scope], () => undoContextField(job, field, change), { latest: field.scope });
}

async function undoContextField(job, field, { before, after }) {
  const outcome = await queueContextField(job, field, before, after);
  if (outcome.conflict) showSnackbar("Couldn't undo. That detail changed elsewhere, so it now shows that version.");
  else if (outcome.error) showSnackbar(`Couldn't undo. ${outcome.error}`);
  else { rerenderProfile(); showSnackbar("Quick-fill detail change undone."); }
}

// a reload knows the latest
function forgetCommittedContext() {
  for (const [scope, { record }] of [...contextCommitted]) if (!contextPending.get(record)) contextCommitted.delete(scope);
}

function exportQuickFillProfile() {
  const blob = new Blob([`${JSON.stringify(profileDocument(), null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "jobseer-profile.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  showSnackbar("Quick-fill JSON exported.");
}

async function importQuickFillProfile(file) {
  const previous = profileDocument();
  let candidate;
  try {
    const parsed = JSON.parse(await file.text());
    candidate = profileDocument(parsed.profile && typeof parsed.profile === "object" ? parsed.profile : parsed);
    candidate.documents = mergeDocuments(previous.documents, candidate.documents.filter((row) => row && typeof row === "object"));
  } catch {
    setQuickFillSaveState("Import failed");
    showSnackbar("The profile file isn't valid JSON.");
    return;
  }
  Object.assign(state.quickFillProfile, candidate);
  state.quickFillSaveVersion += 1;
  state.quickFillImportVersion = state.quickFillSaveVersion; // later edits send a plain save
  cancelAutosave();
  if (await queueProfileSave()) return;
  renderQuickFill();
  offerUndoSnackbar("Quick-fill JSON imported.", ["quick-fill-profile"], async () => {
    Object.assign(state.quickFillProfile, previous);
    state.quickFillSaveVersion += 1;
    renderQuickFill();
    if (!await queueProfileSave()) showSnackbar("Import undone.");
  });
}

function renderQuickFill() {
  if (!state.quickFillEnabled) return;
  keepSurface(quickFillSheet, () => { quickFillSheet.innerHTML = quickFillInnerMarkup(); });
  quickFillSheet.setAttribute("aria-hidden", state.quickFillOpen ? "false" : "true");
  quickFillTrigger.setAttribute("aria-expanded", String(state.quickFillOpen));
  quickFillTrigger.setAttribute("aria-label", `${state.quickFillOpen ? "Close" : "Open"} Quick-fill`);
  if (state.quickFillPopout && !state.quickFillPopout.closed) {
    const popoutSheet = state.quickFillPopout.document.querySelector("#quick-fill-sheet");
    if (popoutSheet) keepSurface(popoutSheet, () => { popoutSheet.innerHTML = quickFillInnerMarkup({ popout: true }); });
  }
  renderProfileYou();
}

function renderSessionQuickFill() {
  const surface = document.querySelector("#session-quick-fill");
  if (!surface || !state.quickFillEnabled || !state.quickFillProfile) return;
  keepSurface(surface, () => { surface.innerHTML = quickFillInnerMarkup({ embedded: true }); });
}

function renderQuickFillSurfaces() {
  renderQuickFill();
  renderSessionQuickFill();
}

async function loadQuickFillData() {
  try {
    const [profileResponse, orderResponse] = await Promise.all([
      fetch("/api/v1/profile", { credentials: "same-origin", headers: { Accept: "application/json" } }),
      fetch("/static/ats-ordering.json", { credentials: "same-origin", headers: { Accept: "application/json" } }),
    ]);
    if (!profileResponse.ok) throw new Error((await profileResponse.json().catch(() => ({}))).error || "Quick-fill data did not respond.");
    if (!orderResponse.ok) throw new Error("ATS field ordering did not respond.");
    state.quickFillProfile = (await profileResponse.json()).profile || {};
    state.quickFillSavedProfile = cloneJson(state.quickFillProfile);
    state.atsOrdering = await orderResponse.json();
    state.quickFillError = "";
  } catch (error) {
    state.quickFillError = error instanceof Error ? error.message : "Quick-fill data did not respond.";
  }
  renderQuickFill();
  renderSessionQuickFill();
  if (state.quickFillProfile && (state.quickFillOpen || state.quickFillPopout || window.location.pathname.startsWith("/queue/session/")) && currentJob()) {
    loadQuickFillContext();
  }
}

async function loadQuickFillContext() {
  const job = currentJob();
  if (!job || !state.quickFillProfile) return;
  const contextKey = `${job.dedupe_key}\u0000${job.company}`;
  if (contextKey === state.quickFillContextPendingKey) return;
  state.quickFillContextPendingKey = contextKey;
  state.quickFillContextKey = contextKey;
  state.quickFillContextLoadVersion += 1;
  const version = state.quickFillContextLoadVersion;
  state.quickFillProfile.answer_overrides = {};
  state.quickFillProfile.company_account = null;
  state.copiedByJob.set(job.dedupe_key, new Set());
  renderQuickFill();
  try {
    const params = new URLSearchParams({ job: job.dedupe_key, company: job.company });
    const response = await fetch(`/api/v1/profile?${params}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Job-specific Quick-fill details did not respond.");
    const profile = (await response.json()).profile || {};
    const selected = currentJob();
    if (version !== state.quickFillContextLoadVersion || !selected || `${selected.dedupe_key}\u0000${selected.company}` !== contextKey) return;
    state.quickFillProfile = profile;
    state.quickFillSavedProfile = cloneJson(profile);
    state.quickFillSavedContext = profileContextDocument(profile);
    forgetCommittedContext();
    state.copiedByJob.set(job.dedupe_key, new Set(profile.copied_fields || []));
    state.quickFillError = "";
  } catch (error) {
    if (version === state.quickFillContextLoadVersion) {
      state.quickFillError = error instanceof Error ? error.message : "Job-specific Quick-fill details did not respond.";
    }
  } finally {
    if (version === state.quickFillContextLoadVersion) {
      state.quickFillContextPendingKey = "";
      renderQuickFill();
      renderSessionQuickFill();
    }
  }
}

function openQuickFill() {
  if (!state.quickFillEnabled) return;
  state.quickFillOpen = true;
  renderQuickFill();
  loadQuickFillContext();
  requestAnimationFrame(() => quickFillSheet.querySelector("input")?.focus());
}

function closeQuickFill({ restoreFocus = true } = {}) {
  state.quickFillOpen = false;
  quickFillSheet.setAttribute("aria-hidden", "true");
  quickFillTrigger.setAttribute("aria-expanded", "false");
  if (restoreFocus && !quickFillTrigger.hidden) quickFillTrigger.focus();
}

// The async Clipboard API refuses without a secure context or a focused
// document. execCommand("copy") on a selected textarea still works from a click.
function copyTextFallback(text) {
  const area = document.createElement("textarea");
  area.className = "clipboard-fallback";
  area.value = text;
  area.setAttribute("readonly", "");
  document.body.append(area);
  area.select();
  let copied = false;
  try { copied = document.execCommand("copy"); } catch { /* Fall through to manual copy. */ }
  if (!copied) return area;
  area.remove();
  return null;
}

async function copyQuickFillItem(index) {
  const item = state.quickFillItems[index];
  if (!item) return;
  try {
    await navigator.clipboard.writeText(item.value);
  } catch {
    const manual = copyTextFallback(item.value);
    if (manual) {
      manual.setAttribute("aria-label", `${item.label}; press Control C to copy`);
      showSnackbar("Couldn't copy. Text selected.");
      setTimeout(() => manual.remove(), 6000);
      return;
    }
  }
  const jobKey = currentJob()?.dedupe_key || "none";
  if (!state.copiedByJob.has(jobKey)) state.copiedByJob.set(jobKey, new Set());
  state.copiedByJob.get(jobKey).add(item.key);
  state.copiedKey = item.key;
  renderQuickFillSurfaces();
  showSnackbar(`Copied ${item.label.toLowerCase()}.`);
  if (jobKey !== "none") {
    fetch("/api/v1/profile/copy", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify({ dedupe_key: jobKey, target_key: item.key }),
    }).then(async (response) => {
      noticeHidden(response);
      if (response.ok) return;
      state.copiedByJob.get(jobKey)?.delete(item.key); renderQuickFillSurfaces();
      showSnackbar((await response.json().catch(() => ({}))).error || "Copy marker could not be saved.");
    }).catch(() => {
      state.copiedByJob.get(jobKey)?.delete(item.key); renderQuickFillSurfaces(); showSnackbar("Copy marker could not be saved.");
    });
  }
  setTimeout(() => { if (state.copiedKey === item.key) { state.copiedKey = ""; renderQuickFillSurfaces(); } }, 1500);
}

const popoutBound = new WeakSet();

async function popOutQuickFill() {
  if (!state.quickFillEnabled) return;
  let target;
  try {
    if (window.documentPictureInPicture?.requestWindow) target = await window.documentPictureInPicture.requestWindow({ width: 380, height: 640 });
    else target = window.open("", "jobseer-quick-fill", "popup,width=380,height=640");
  } catch { target = window.open("", "jobseer-quick-fill", "popup,width=380,height=640"); }
  if (!target) { showSnackbar("The browser blocked the Quick-fill window."); return; }
  target.document.head.innerHTML = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quick-fill · JobSeer</title><link rel="stylesheet" href="/static/tokens.css"><link rel="stylesheet" href="/static/app.css">`;
  target.document.body.className = "quick-fill-popout";
  target.document.body.innerHTML = `<aside class="quick-fill-sheet" id="quick-fill-sheet" aria-label="Quick-fill" aria-hidden="false">${quickFillInnerMarkup({ popout: true })}</aside>`;
  state.quickFillPopout = target;
  bindQuickFillSurface(target.document.body, { popout: true });
  // a reused window keeps its listeners
  if (!popoutBound.has(target.document)) {
    popoutBound.add(target.document);
    bindObjectMenus(resolveObjectMenu, target.document);
    bindProfileDrag(target.document);
  }
  target.addEventListener("pagehide", () => { if (state.quickFillPopout === target) state.quickFillPopout = null; }, { once: true });
}

function renderCommands() {
  commandMatches = rankCommands(paletteEntries, commandInput.value);
  commandSelection = Math.min(commandSelection, Math.max(0, commandMatches.length - 1));
  commandResults.innerHTML = commandMatches.length ? commandMatches.map((command, index) => `<button class="command-item interactive" type="button" role="option" aria-selected="${index === commandSelection}" data-command="${escapeHtml(command.id)}">${icons[command.icon || command.id] || icons.go}<span><strong>${escapeHtml(command.label)}</strong><small>${escapeHtml(command.detail)}</small></span></button>`).join("") : '<p class="command-empty">No matching commands</p>';
  commandResults.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
}

function rememberDialogTrigger(trigger) { dialogTrigger = trigger instanceof HTMLElement ? trigger : document.activeElement; }
function restoreDialogTrigger() { if (dialogTrigger instanceof HTMLElement && dialogTrigger.isConnected) dialogTrigger.focus(); dialogTrigger = null; }

function openCommand(trigger) {
  if (commandDialog.open) return;
  if (filterDialog.open) filterDialog.close();
  rememberDialogTrigger(trigger);
  // closures bind the subject now
  paletteEntries = [...subjectCommands(dialogTrigger), ...commands];
  commandInput.value = ""; commandSelection = 0; renderCommands(); commandDialog.showModal(); commandInput.focus();
}

// the focused object, else the open job
function subjectCommands(trigger) {
  let found = trigger instanceof Element ? objectMenuAt(trigger) : null;
  const job = routeRoot() === "inbox" && state.jobs.find((item) => item.dedupe_key === state.selectedKey);
  if (!found && job) {
    const el = document.querySelector(`#job-list-layer .job-row[data-job-key="${CSS.escape(job.dedupe_key)}"]`);
    found = { type: objectMenus.find((type) => type.selector.startsWith(".job-row")), context: { el, key: job.dedupe_key, job, bulk: false } };
  }
  if (!found) return [];
  return menuCommands(menuItemsFor(found.type, found.context, { palette: true }), { prefix: "subject", detail: found.type.label(found.context), format: formatShortcut });
}

function openFilters(trigger) {
  rememberDialogTrigger(trigger);
  const sources = [...new Set(state.jobs.flatMap(sourceList))].sort((a, b) => a.localeCompare(b));
  sourceOptions.innerHTML = `<label class="check-row"><input type="radio" name="source" value="" ${state.source ? "" : "checked"}><span>Any source</span></label>${sources.map((source) => `<label class="check-row"><input type="radio" name="source" value="${escapeHtml(source)}" ${state.source === source ? "checked" : ""}><span>${escapeHtml(source)}</span></label>`).join("")}`;
  remoteFilter.checked = state.remote;
  const tags = tagOptions(state.jobs);
  tagGroup.hidden = !tags.length && !state.tag;
  tagOptionsList.innerHTML = `<label class="check-row"><input type="radio" name="tag" value="" ${state.tag ? "" : "checked"}><span>Any tag</span></label>${tags.map((tag) => `<label class="check-row"><input type="radio" name="tag" value="${escapeHtml(tag)}" ${hasTag({ tags: [tag] }, state.tag) ? "checked" : ""}><span>${escapeHtml(tag)}</span></label>`).join("")}`;
  savedViewName.value = "";
  filterDialog.showModal();
  sourceOptions.querySelector("input:checked")?.focus();
}

function runCommand(id) {
  const command = paletteEntries.find((item) => item.id === id);
  if (!command) return;
  // after focus returns to the trigger
  commandDialog.addEventListener("close", () => {
    if (command.run) command.run();
    else if (command.route) navigate(command.route);
    else if (command.action === "capture") openCapture();
    else if (command.action === "new-view") newSavedView();
  }, { once: true });
  commandDialog.close();
}

function newSavedView() {
  if (routeRoot() !== "inbox") navigate(inboxUrl(""));
  openFilters(document.querySelector("[data-open-filters]"));
  savedViewName.focus();
}

async function copyJobField(name, value) {
  try {
    await navigator.clipboard.writeText(value);
    showSnackbar(`Copied the ${name}.`);
  } catch {
    showSnackbar("Couldn't copy. Check clipboard permission and retry.");
  }
}

function openCapture(url = "", title = "") {
  if (!captureDialog || captureDialog.open) return;
  captureError.hidden = true;
  captureError.textContent = "";
  captureForm.reset();
  captureForm.elements.url.value = url;
  if (title) captureForm.elements.title.value = title;
  captureDialog.showModal();
  captureForm.elements.url.focus();
}

async function submitCapture() {
  const payload = Object.fromEntries(new FormData(captureForm));
  const button = document.querySelector("#capture-submit");
  button.disabled = true;
  captureError.hidden = true;
  try {
    const response = await fetch("/api/v1/capture", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": state.csrf, Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The posting could not be added.");
    jobsWriteLanded();
    captureDialog.close();
    state.status = "all";
    state.selectedKey = result.job.dedupe_key;
    state.scrollTop = 0;
    syncInboxUrl();
    await loadInbox();
    showSnackbar("Job added to Inbox.");
  } catch (error) {
    captureError.textContent = error instanceof Error ? error.message : "The posting could not be added.";
    captureError.hidden = false;
    document.querySelector("#capture-manual").open = true;
  } finally {
    button.disabled = false;
  }
}

function selectJob(key, { push = true, focusDetail = false } = {}) {
  if (!state.jobs.some((job) => job.dedupe_key === key)) return;
  const changed = key !== state.selectedKey;
  const update = () => {
    state.selectedKey = key;
    if (push) syncInboxUrl();
    renderSelectedJob();
  };
  const reduceMotion = document.documentElement.dataset.motion === "reduce";
  if (changed && !reduceMotion && document.startViewTransition && document.querySelector(".reading-pane")?.getClientRects().length) {
    jobViewTransition?.skipTransition();
    const transition = document.startViewTransition(update);
    jobViewTransition = transition;
    transition.finished.finally(() => {
      if (jobViewTransition === transition) jobViewTransition = null;
    }).catch(() => {});
    if (focusDetail) transition.updateCallbackDone.then(() => document.querySelector("#job-title")?.focus({ preventScroll: true })).catch(() => {});
  } else {
    update();
    if (focusDetail) document.querySelector("#job-title")?.focus({ preventScroll: true });
  }
}

function handleRowSelection(row, event) {
  const key = row.dataset.jobKey;
  if (event.shiftKey && state.rangeAnchor) {
    state.selectedKeys = rangeSelection(filteredJobs().map((job) => job.dedupe_key), state.rangeBase, state.rangeAnchor, key);
    state.selectedKey = key; syncInboxUrl(); renderInbox(); return;
  }
  if (state.copySelectionMode || event.ctrlKey || event.metaKey) {
    toggleInboxKey(key);
    state.selectedKey = key; syncInboxUrl(); renderInbox(); return;
  }
  state.selectedKeys.clear(); anchorInbox(key); syncVisibleJobSelection(); selectJob(key);
}

// shift extends from here
function anchorInbox(key) {
  state.rangeAnchor = key;
  state.rangeBase = new Set(state.selectedKeys);
}

function toggleInboxKey(key) {
  state.selectedKeys = toggleKey(state.selectedKeys, key);
  anchorInbox(key);
}

// virtual rows mount on scroll
function revealRow(key) {
  const viewport = document.querySelector("#job-viewport");
  const entry = state.entries.find((item) => item.type === "job" && item.job.dedupe_key === key);
  if (!viewport || !entry) return null;
  if (entry.offset < viewport.scrollTop) viewport.scrollTop = entry.offset;
  else if (entry.offset + entry.height > viewport.scrollTop + viewport.clientHeight) viewport.scrollTop = entry.offset + entry.height - viewport.clientHeight;
  state.scrollTop = viewport.scrollTop;
  renderVirtualRows();
  return viewport.querySelector(`.job-row[data-job-key="${CSS.escape(key)}"]`);
}

function listHasFocus() {
  const active = document.activeElement;
  return !active || active === document.body || Boolean(active.closest?.(".job-row, #job-viewport"));
}

function extendInbox(delta) {
  const keys = filteredJobs().map((job) => job.dedupe_key);
  const key = stepKey(keys, state.selectedKey, delta);
  if (!key) return;
  if (!state.rangeAnchor || !keys.includes(state.rangeAnchor)) anchorInbox(state.selectedKey || key);
  state.selectedKeys = rangeSelection(keys, state.rangeBase, state.rangeAnchor, key);
  state.selectedKey = key; syncInboxUrl({ replace: true }); renderSelectedJob();
  revealRow(key)?.focus({ preventScroll: true });
}

function toggleFocusedInbox() {
  if (!state.selectedKey) return;
  toggleInboxKey(state.selectedKey);
  syncVisibleJobSelection();
}

function selectAllInbox() {
  const keys = filteredJobs().map((job) => job.dedupe_key);
  if (!keys.length) return;
  state.selectedKeys = selectAllVisible(state.selectedKeys, keys);
  syncVisibleJobSelection();
  announce(`${new Intl.NumberFormat().format(state.selectedKeys.size)} selected.`);
}

// --- queue and tracker selection ---

const rowLists = {
  queue: { rows: ".queue-list > .queue-card[data-queue-key]", attr: "queueKey", after: ".queue-list" },
  // board walks column by column
  tracker: { rows: ".tracker-row[data-tracker-key], .board-card[data-tracker-key]", attr: "trackerKey", after: ".tracker-list, .tracker-board" },
};

function rowSelectMarkup(name, job) {
  return `<label class="row-select"><input type="checkbox" data-row-select="${name}" value="${escapeHtml(job.dedupe_key)}" aria-label="Select ${escapeHtml(job.title)} at ${escapeHtml(job.company)}" tabindex="-1"><span class="row-select-box" aria-hidden="true"></span></label>`;
}

function rowKeys(name) {
  return [...document.querySelectorAll(rowLists[name].rows)].map((row) => row.dataset[rowLists[name].attr]);
}

// in queue order, not click order
function selectedRows(name) {
  const picked = state.rowSelection[name].keys;
  return rowKeys(name).filter((key) => picked.has(key));
}

function activeRowList() {
  if (routeRoot() === "queue" && document.querySelector(".queue-list")) return "queue";
  if (routeRoot() === "tracker" && document.querySelector(".tracker-list, .tracker-board")) return "tracker";
  return "";
}

// a rerender keeps the focused box
function heldRowSelect() {
  const active = document.activeElement;
  return active?.matches?.("[data-row-select]") ? active.value : "";
}

function focusRowSelect(name, key) {
  const box = [...document.querySelectorAll(`[data-row-select="${name}"]`)].find((item) => item.value === key);
  box?.focus({ preventScroll: true });
  box?.closest(rowLists[name].rows)?.scrollIntoView({ block: "nearest" });
}

function syncRowSelection(name) {
  const selection = state.rowSelection[name];
  const keys = rowKeys(name);
  selection.keys = pruneKeys(selection.keys, keys); // filters hide rows
  if (!keys.includes(selection.focus)) selection.focus = keys[0] || "";
  for (const row of document.querySelectorAll(rowLists[name].rows)) {
    const key = row.dataset[rowLists[name].attr];
    const box = row.querySelector("[data-row-select]");
    const on = selection.keys.has(key);
    row.classList.toggle("is-selected", on);
    if (box) { box.checked = on; box.tabIndex = key === selection.focus ? 0 : -1; }
  }
  const all = document.querySelector(`[data-row-select-all="${name}"]`);
  if (all) { all.checked = keys.length > 0 && selection.keys.size === keys.length; all.indeterminate = selection.keys.size > 0 && !all.checked; }
  const old = document.querySelector(`[data-bulk-bar="${name}"]`);
  const markup = selection.keys.size ? bulkBarShell(name, selection.keys.size, name === "queue"
    ? ["queue-apply", "queue-save", "queue-tags", "queue-top", "queue-bottom", "queue-hide"]
    : ["tracker-status", "tracker-follow", "tracker-tags", "tracker-archive", "tracker-hide"]) : "";
  if (old && markup) old.outerHTML = markup;
  else if (old) old.remove();
  else if (markup) document.querySelector(rowLists[name].after)?.insertAdjacentHTML("afterend", markup);
  mountBulkBars();
}

function setRowSelection(name, keys, focus) {
  const selection = state.rowSelection[name];
  selection.keys = keys;
  if (focus) selection.focus = focus;
  syncRowSelection(name);
}

function anchorRows(name, key) {
  const selection = state.rowSelection[name];
  selection.anchor = key;
  selection.base = new Set(selection.keys);
}

function pickRow(name, key, event, fromBox) {
  const selection = state.rowSelection[name];
  const keys = rowKeys(name);
  if (event.shiftKey && keys.includes(selection.anchor)) setRowSelection(name, rangeSelection(keys, selection.base, selection.anchor, key), key);
  else {
    const toggle = fromBox || event.ctrlKey || event.metaKey;
    setRowSelection(name, toggle ? toggleKey(selection.keys, key) : new Set([key]), key);
    anchorRows(name, key);
  }
  if (!fromBox) focusRowSelect(name, key);
}

function stepRow(name, move, extend) {
  const selection = state.rowSelection[name];
  const keys = rowKeys(name);
  const next = move === "start" ? keys[0] : move === "end" ? keys.at(-1) : stepKey(keys, selection.focus, move);
  if (!next) return;
  if (extend) {
    if (!keys.includes(selection.anchor)) anchorRows(name, selection.focus || next);
    setRowSelection(name, rangeSelection(keys, selection.base, selection.anchor, next), next);
  } else {
    selection.focus = next;
    syncRowSelection(name);
    anchorRows(name, next);
  }
  focusRowSelect(name, next);
}

function selectAllRows(name) {
  setRowSelection(name, selectAllVisible(state.rowSelection[name].keys, rowKeys(name)));
  announce(`${new Intl.NumberFormat().format(state.rowSelection[name].keys.size)} selected.`);
}

function clearRows(name) {
  const selection = state.rowSelection[name];
  if (!name || !selection.keys.size) return false;
  const inBar = document.querySelector(`[data-bulk-bar="${name}"]`)?.contains(document.activeElement);
  setRowSelection(name, new Set());
  anchorRows(name, selection.focus);
  if (inBar) focusRowSelect(name, selection.focus); // the bar is gone
  return true;
}

function setStatusEverywhere(key, status) {
  for (const job of [state.jobs.find((item) => item.dedupe_key === key), state.trackerData?.applications?.find((item) => item.dedupe_key === key)]) {
    if (job) job.status = status;
  }
  const data = state.companiesData;
  for (const company of [data?.company, ...(data?.companies || [])]) {
    for (const job of company?.postings || []) if (job.dedupe_key === key) job.status = status;
  }
}

// one undo entry for the batch
async function bulkStatus(keys, status, { write = patchJob, message, undone, after = null }) {
  const jobs = keys.map(trackedJob).filter((job) => job && job.status !== status && !state.pending.has(job.dedupe_key));
  if (!jobs.length) return false;
  const previous = jobs.map((job) => ({ job, status: job.status, now: status }));
  const origin = effectOrigin(jobs[0].dedupe_key);
  jobs.forEach((job) => { state.pending.add(job.dedupe_key); state.statusSaving.add(job.dedupe_key); setStatusEverywhere(job.dedupe_key, status); });
  renderJobSurface();
  celebrate(status, previous.map((entry) => entry.status), origin);
  const results = await Promise.allSettled(jobs.map((job) => write(job, status)));
  jobs.forEach((job) => { state.pending.delete(job.dedupe_key); state.statusSaving.delete(job.dedupe_key); });
  results.forEach((result, index) => { if (result.status === "fulfilled") previous[index].now = result.value?.status || status; });
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    const landed = previous.filter((entry, index) => results[index].status === "fulfilled");
    previous.forEach((entry, index) => { if (results[index].status === "rejected") setStatusEverywhere(entry.job.dedupe_key, entry.status); });
    const { restored, kept } = await restoreStatuses(landed);
    const slotError = await placeRestored(restored, after);
    trackerWriteLanded(); renderJobSurface();
    const reason = failed.reason?.message || "Couldn't save the change.";
    // a half-undone batch must say so
    const gaps = [kept.length ? `Couldn't put back ${jobNames(kept)}.` : "", slotError ? "Their statuses are back but their queue order isn't." : ""].filter(Boolean);
    const text = gaps.length ? `${reason} ${gaps.join(" ")} Reloaded the latest.` : `${reason} Change undone.`;
    if (gaps.length) reloadJobs();
    assertiveRegion.textContent = text; showSnackbar(text);
    return false;
  }
  previous.forEach((entry) => setStatusEverywhere(entry.job.dedupe_key, entry.now));
  trackerWriteLanded(); renderJobSurface();
  offerUndoSnackbar(message(jobs.length), jobs.map((job) => job.dedupe_key), () => undoBulkStatus(previous, undone, after));
  return true;
}

// only jobs nobody moved since
async function restoreStatuses(entries) {
  // status only, newer notes stay
  const results = await Promise.allSettled(entries.map((entry) => patchJob(entry.job, entry.status, null, { expected: entry.now })));
  const restored = [], changed = [], kept = [];
  results.forEach((result, index) => {
    const entry = entries[index];
    if (result.status === "fulfilled") { restored.push(entry); setStatusEverywhere(entry.job.dedupe_key, result.value.status); }
    else if (result.reason?.conflict) { changed.push(entry); kept.push(entry); setStatusEverywhere(entry.job.dedupe_key, result.reason.conflict); }
    else { kept.push(entry); setStatusEverywhere(entry.job.dedupe_key, entry.now); }
  });
  return { restored, changed, kept };
}

// resolves to the save error
async function placeRestored(restored, after) {
  if (!restored.length || !after) return null;
  return after(restored.map((entry) => entry.job.dedupe_key));
}

function jobNames(entries) {
  return companyLabel(entries.map((entry) => `“${entry.job.title}”`));
}

async function undoBulkStatus(previous, undone, after) {
  previous.forEach((entry) => setStatusEverywhere(entry.job.dedupe_key, entry.status));
  renderJobSurface();
  const { restored, changed, kept } = await restoreStatuses(previous);
  trackerWriteLanded();
  const slotError = await placeRestored(restored, after);
  renderJobSurface();
  const failed = kept.filter((entry) => !changed.includes(entry));
  if (failed.length || slotError) reloadJobs();
  const notes = [
    changed.length ? `Skipped ${jobNames(changed)}, ${changed.length === 1 ? "it" : "they"} changed since.` : "",
    failed.length ? `Couldn't put back ${jobNames(failed)}.` : "",
    slotError ? "Their old queue order didn't save." : "",
    failed.length || slotError ? "Reloaded the latest." : "",
  ].filter(Boolean).join(" ");
  if (!notes) { showSnackbar(undone); return; }
  const text = restored.length ? `${undone} ${notes}` : `Nothing undone. ${notes}`;
  assertiveRegion.textContent = text; showSnackbar(text);
}

function rolesLabel(count) {
  return count === 1 ? "1 role" : `${new Intl.NumberFormat().format(count)} roles`;
}

function dequeueRows(keys) {
  const order = queueJobs().map((job) => job.dedupe_key);
  return bulkStatus(keys, "saved", {
    message: (count) => `Saved ${rolesLabel(count)} for later.`,
    undone: "Back in the queue.",
    after: (restored) => restoreQueueSlots(order, restored),
  });
}

// leaving the queue drops its slot
function restoreQueueSlots(order, restored) {
  const current = queueJobs().map((job) => job.dedupe_key);
  const next = restoreSlots(order, current, new Set(restored.filter((key) => current.includes(key))));
  if (!queueSaver.busy) queueSaver.reset(current);
  applyQueueOrder(next);
  arrangeQueue();
  return queueSaver.save(next);
}

function moveRowsToEdge(keys, edge) {
  const order = queueJobs().map((job) => job.dedupe_key);
  const next = moveGroup(order, new Set(keys), edge);
  const touched = order.filter((key, index) => next[index] !== key);
  if (!touched.length) { showSnackbar(`Already at the ${edge}.`); return; }
  if (!queueSaver.busy) queueSaver.reset(order);
  applyQueueOrder(next);
  arrangeQueue();
  syncRowSelection("queue");
  const message = `Moved ${rolesLabel(keys.length)} to the ${edge}.`;
  announce(message);
  offerMoveSnackbar(message, "queue-move", { message: "Queue move", keys: touched, run: () => undoQueueMove(order, touched) }, queueSaver.save(next));
}

function hideRows(name, trigger) {
  const keys = selectedRows(name);
  const order = rowKeys(name);
  const focus = name === "queue"
    ? focusAfterRemoval(order, keys, ".queue-card", "data-queue-key", "#queue-title")
    : focusAfterRemoval(order, keys, state.trackerView === "board" ? ".board-card" : ".tracker-row", "data-tracker-key", "#tracker-title");
  hideJobs(keys, { trigger, focus });
}

const eligibilityGated = new Set(["queued", "applying"]);

function trackerStatusItems(keys) {
  const jobs = keys.map(trackedJob).filter(Boolean);
  return MOVE_STATUSES.map((status) => ({
    label: statusLabel(status),
    icon: icons[laneIcons[status]],
    checked: jobs.length > 0 && jobs.every((job) => job.status === status),
    run: () => bulkTrackerStatus(keys, status),
  })).concat({ label: "Back to queue", icon: icons.queue, divider: true, run: () => bulkTrackerStatus(keys, "queued") });
}

async function bulkTrackerStatus(keys, status) {
  let targets = keys;
  let note = "";
  // same split as inbox queueing
  if (eligibilityGated.has(status)) {
    await Promise.all(keys.map((key) => loadEligibility(key, { force: Boolean(state.eligibility.get(key)?.error) })));
    const { eligible, blocked, unknown } = splitEligible(keys, (key) => eligibilityVerdict(state.eligibility.get(key), state.quickFillEnabled));
    const format = (value) => new Intl.NumberFormat().format(value);
    note = [blocked.length ? `Skipped ${format(blocked.length)} that failed the eligibility check.` : "", unknown.length ? `Skipped ${format(unknown.length)} that couldn't be checked.` : ""].filter(Boolean).join(" ");
    if (!eligible.length) { showSnackbar(`Nothing moved. ${note}`); return; }
    targets = eligible;
  }
  const write = (job, next) => writeTrackerStatus(job.dedupe_key, state.jobs.find((item) => item.dedupe_key === job.dedupe_key) || job, state.trackerData?.applications?.find((item) => item.dedupe_key === job.dedupe_key), next);
  const moved = await bulkStatus(targets, status, {
    write,
    message: (count) => `Moved ${rolesLabel(count)} to ${statusLabel(status)}.${note ? ` ${note}` : ""}`,
    undone: "Status change undone.",
  });
  if (moved) await loadTrackerData({ background: true });
}

function clearInboxSelection() {
  if (!state.selectedKeys.size && !state.copySelectionMode) return false;
  state.selectedKeys.clear(); state.copySelectionMode = false; anchorInbox(state.selectedKey);
  renderInbox();
  (document.querySelector('#job-list-layer .job-row[tabindex="0"]') || document.querySelector(".inbox-list h1"))?.focus({ preventScroll: true });
  return true;
}

// null status or notes keeps it
async function patchJob(job, status, notes = null, { notesOnly = false, expected = null, expectedNotes = null } = {}) {
  const response = await secureWrite(`/api/v1/jobs/${encodeURIComponent(job.dedupe_key)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      ...(status === null ? {} : { status }), ...(notes === null ? {} : { notes }),
      ...(expected ? { expected_status: expected } : {}), ...(expectedNotes === null ? {} : { expected_notes: expectedNotes }),
    }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    // lets undo skip newer moves
    throw Object.assign(new Error(body.error || "The change could not be saved."), {
      conflict: expected && response.status === 409 ? body.status : "",
      newerNotes: expectedNotes !== null && response.status === 409 ? body.notes ?? null : null,
    });
  }
  if (!notesOnly) jobsWriteLanded(); // notes dont move jobs
  return response.json();
}

function nextKeyAfter(keys) {
  const before = filteredJobs();
  const current = Math.max(0, before.findIndex((job) => job.dedupe_key === state.selectedKey));
  const remaining = before.filter((job) => !keys.includes(job.dedupe_key));
  return remaining[Math.min(current, remaining.length - 1)]?.dedupe_key || "";
}

async function performDecision(status, label, targets = null, { note = "", scope = "" } = {}) {
  const keys = targets || (state.selectedKeys.size ? [...state.selectedKeys] : [state.selectedKey]);
  const jobs = keys.map((key) => state.jobs.find((job) => job.dedupe_key === key)).filter(Boolean);
  if (!jobs.length || jobs.some((job) => state.pending.has(job.dedupe_key))) return;
  const previous = jobs.map((job) => ({ key: job.dedupe_key, status: job.status }));
  const nextKey = nextKeyAfter(keys);
  const before = listSnapshot(keys, status);
  jobs.forEach((job) => { state.pending.add(job.dedupe_key); job.status = status; });
  state.selectedKeys.clear(); state.selectedKey = nextKey || filteredJobs()[0]?.dedupe_key || ""; syncInboxUrl(); renderInbox();
  playDecision(before, status);
  const results = await Promise.allSettled(jobs.map((job) => patchJob(job, status)));
  const failed = results.some((result) => result.status === "rejected");
  if (failed) {
    previous.forEach((snapshot) => { const job = state.jobs.find((candidate) => candidate.dedupe_key === snapshot.key); if (job) job.status = snapshot.status; });
    await Promise.allSettled(results.map((result, index) => result.status === "fulfilled" ? patchJob(jobs[index], previous[index].status, null, { expected: result.value.status }) : Promise.resolve()));
    const reason = results.find((result) => result.status === "rejected")?.reason;
    assertiveRegion.textContent = `${reason?.message || "Couldn't save the change."} Change undone.`;
    showSnackbar(`${reason?.message || "Couldn't save the change."} Change undone.`);
  } else {
    results.forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      jobs[index].status = result.value.status;
      if (result.value.liveness) Object.assign(jobs[index], {
        liveness_status: result.value.liveness.status,
        liveness_evidence: result.value.liveness.evidence,
        liveness_checked_at: new Date().toISOString(),
      });
    });
    const undo = { previous, next: jobs.map((job) => ({ key: job.dedupe_key, status: job.status })) };
    const noun = jobs.length === 1 ? "role" : `${new Intl.NumberFormat().format(jobs.length)} roles`;
    const closed = results.filter((result) => result.status === "fulfilled" && result.value.status === "archived" && result.value.liveness?.status === "closed").length;
    const message = closed ? `${closed === 1 ? "Posting" : `${closed} postings`} closed and skipped.` : `${label} ${noun}${scope}.`;
    offerUndoSnackbar(note ? `${message} ${note}` : message, previous.map((snapshot) => snapshot.key), () => undoDecision(undo));
  }
  jobs.forEach((job) => state.pending.delete(job.dedupe_key));
  if (routeRoot() !== "inbox") return;
  // a quiet landing leaves the list alone, so its motion plays out
  if (failed || jobs.some((job) => job.status !== status)) renderInbox();
  else if (keys.includes(state.selectedKey)) renderSelectedJob();
}

async function queueSelection() {
  const jobs = state.jobs.filter((job) => state.selectedKeys.has(job.dedupe_key));
  await Promise.all(jobs.map((job) => loadEligibility(job.dedupe_key, { force: Boolean(state.eligibility.get(job.dedupe_key)?.error) })));
  const { eligible, blocked, unknown } = splitEligible(jobs, (job) => eligibilityVerdict(state.eligibility.get(job.dedupe_key), state.quickFillEnabled));
  const format = (value) => new Intl.NumberFormat().format(value);
  const note = [blocked.length ? `Skipped ${format(blocked.length)} that failed the eligibility check.` : "", unknown.length ? `Skipped ${format(unknown.length)} that couldn't be checked.` : ""].filter(Boolean).join(" ");
  if (!eligible.length) { showSnackbar(`Nothing queued. ${note}`); return; }
  await performDecision("queued", "Queued", eligible.map((job) => job.dedupe_key), { note });
}

function dismissSelectedCompanies() {
  const { companies, targets } = companyDismissTargets(state.jobs, state.selectedKeys);
  const where = companyLabel(companies);
  if (!targets.length) { showSnackbar(`No unapplied roles to dismiss at ${where}.`); return; }
  performDecision("archived", "Dismissed", targets.map((job) => job.dedupe_key), { scope: ` at ${where}` });
}

function applyToJob(job) {
  if (jobHasActiveBlocker(job)) { showSnackbar("Override the eligibility verdict before applying."); return; }
  openInNewTab(applicationUrl(job));
  performDecision("applying", "Opened", [job.dedupe_key]);
}

// undo can fire from any view
function refreshJobView() {
  if (routeRoot() === "inbox") renderInbox();
  else if (routeRoot() === "queue" && !window.location.pathname.startsWith("/queue/session/")) renderQueue();
  else if (routeRoot() === "tracker") loadTrackerData({ background: true });
}

// same conditional write as bulk undo
async function undoDecision(undo) {
  const landed = new Map(undo.next.map((snapshot) => [snapshot.key, snapshot.status]));
  const entries = undo.previous.map((snapshot) => ({ job: state.jobs.find((candidate) => candidate.dedupe_key === snapshot.key), status: snapshot.status, now: landed.get(snapshot.key) })).filter((entry) => entry.job);
  if (routeRoot() === "inbox") { state.selectedKey = undo.previous[0]?.key || state.selectedKey; syncInboxUrl(); }
  await undoBulkStatus(entries, "Decision undone.", null);
}

// in order, last typing wins
const noteSaves = new Map();

function queueNotes(key, value) {
  const run = (noteSaves.get(key) || Promise.resolve()).then(() => saveNotes(key, value));
  noteSaves.set(key, run);
  return run;
}

async function saveNotes(key, value) {
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  if (!job) return;
  const oldNotes = job.notes || "";
  job.notes = value;
  const notesState = document.querySelector("#notes-state");
  if (notesState) notesState.textContent = "Saving…";
  try {
    // notes only, newer moves stay
    await patchJob(job, null, value, { notesOnly: true });
    if (state.selectedKey === key && document.querySelector("#notes-state")) document.querySelector("#notes-state").textContent = "Saved automatically";
  } catch (error) {
    job.notes = oldNotes; assertiveRegion.textContent = `${error.message} Note restored.`; showSnackbar(`${error.message} Note restored.`);
    if (state.selectedKey === key) { if (state.applySession && window.location.pathname.startsWith("/queue/session/")) renderApplySession(); else renderInbox(); document.querySelector("#job-notes")?.focus(); }
  }
}

// a blur commits the typing
async function settleNotes(key) {
  const before = textSessions.end(`notes:${key}`);
  if (state.notesDraft?.key === key) {
    clearTimeout(state.notesTimer);
    queueNotes(key, state.notesDraft.value);
    state.notesDraft = null;
  }
  await noteSaves.get(key);
  const change = textChange(before, state.jobs.find((job) => job.dedupe_key === key)?.notes || "");
  if (!change) return;
  offerUndoSnackbar(change.after ? "Notes saved." : "Notes cleared.", [`notes:${key}`], () => undoNotes(key, change), { latest: `notes:${key}` });
}

async function undoNotes(key, { before, after }) {
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  if (!job) { showSnackbar("Couldn't undo. That job is no longer listed."); return; }
  try {
    // another tab may have typed since
    await patchJob(job, null, before, { notesOnly: true, expectedNotes: after });
    placeNotes(key, before);
    showSnackbar("Notes change undone.");
  } catch (error) {
    if (error.newerNotes === null || error.newerNotes === undefined) { showSnackbar(`Couldn't undo. ${error.message}`); return; }
    placeNotes(key, error.newerNotes);
    showSnackbar("Couldn't undo. The notes changed in another tab, so they now show that version.");
  }
}

function placeNotes(key, value) {
  const job = state.jobs.find((candidate) => candidate.dedupe_key === key);
  if (job) job.notes = value;
  const field = document.querySelector("#job-notes");
  if (field && field !== document.activeElement && field.closest("[data-job-key]")?.dataset.jobKey === key) field.value = value;
}

function moveSelection(delta) {
  const jobs = filteredJobs();
  if (!jobs.length) return;
  const current = jobs.findIndex((job) => job.dedupe_key === state.selectedKey);
  const next = Math.min(jobs.length - 1, Math.max(0, (current < 0 ? 0 : current) + delta));
  const key = jobs[next].dedupe_key;
  const follow = listHasFocus();
  anchorInbox(key); selectJob(key);
  const row = revealRow(key);
  if (follow) row?.focus({ preventScroll: true });
}

function clearAllFilters() {
  state.query = ""; state.status = "all"; state.source = ""; state.remote = false; state.tag = ""; state.scrollTop = 0; syncInboxUrl(); renderInbox();
}

function applySavedView(index) {
  const view = state.savedViews[index];
  if (!view) return;
  const filters = view.filters || {};
  state.query = filters.query || ""; state.status = allowedStatuses.has(filters.status) ? filters.status : "all"; state.sort = allowedSorts.has(view.sort) ? view.sort : "score"; state.source = filters.source || ""; state.remote = Boolean(filters.remote); state.tag = filters.tag || ""; state.scrollTop = 0; syncInboxUrl(); renderInbox();
}

function currentViewFilters() {
  return { query: state.query, status: state.status, source: state.source, remote: state.remote, tag: state.tag };
}

// a rerender rebuilds the chips
function savedViewFocus(id, role = "button[data-menu-trigger]") {
  return () => {
    const chip = document.querySelector(`.saved-view-wrap[data-saved-view-id="${id}"]`);
    (chip?.querySelector(role) || document.querySelector("[data-open-filters]"))?.focus({ preventScroll: true });
  };
}

function placeSavedView(view) {
  const index = state.savedViews.findIndex((item) => item.id === view.id);
  if (index >= 0) state.savedViews[index] = view; else state.savedViews.push(view);
  if (routeRoot() === "inbox") renderInbox();
}

async function loadSavedViews() {
  try {
    const response = await fetch("/api/v1/saved-views", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) return;
    adoptSavedViews(await response.json());
    if (routeRoot() === "inbox") renderInbox();
  } catch { /* the next load retries */ }
}

function adoptSavedViews(payload) {
  state.savedViews = Array.isArray(payload.saved_views) ? payload.saved_views : [];
  state.savedViewsOrderRevision = payload.order_revision ?? 0;
}

async function saveCurrentView() {
  const name = savedViewName.value.trim();
  if (!name) { savedViewName.focus(); savedViewName.setAttribute("aria-invalid", "true"); return; }
  savedViewName.removeAttribute("aria-invalid");
  const existing = state.savedViews.find((view) => view.name === name);
  if (existing) { await replaceSavedView(existing); return; }
  const { status, body, error } = await companyWrite("/api/v1/saved-views", { method: "POST", body: JSON.stringify({ name, filters: currentViewFilters(), sort: state.sort }) }, "The view could not be saved.");
  // another tab took the name
  if (status === 409 && body.saved_view) { placeSavedView(body.saved_view); await replaceSavedView(body.saved_view); return; }
  if (error) { showSnackbar(error); return; }
  state.savedViews.push(body.saved_view);
  filterDialog.close(); renderInbox(); showSnackbar(`Saved view “${name}”.`);
}

// carrel names the object
async function replaceSavedView(view) {
  const trigger = document.querySelector("#save-view-button");
  const replace = await confirmDelete({
    title: `Replace the “${view.name}” view?`,
    body: "A view with this name already exists. Replacing it swaps in the current filters and sort. You can undo right after. To keep both, pick another name.",
    action: "Replace", cancel: "Pick another name", trigger,
  });
  if (!replace) { savedViewName.focus(); savedViewName.select(); return; }
  const error = await saveViewEdit(view.id, { filters: currentViewFilters(), sort: state.sort }, { message: `Replaced the “${view.name}” view.`, undone: "Replace undone." });
  if (error) { showSnackbar(error); return; }
  savedViewName.value = "";
  filterDialog.close();
}

function renameSavedView(view) {
  openEditor({
    title: `Rename ${view.name}`, focusBack: savedViewFocus(view.id),
    fields: [{ name: "name", label: "Name", value: view.name, required: true, maxlength: 40 }],
    save: (changes) => saveViewEdit(view.id, changes, { message: "View renamed.", undone: "Rename undone." }),
  });
}

// undo sends the old view back
async function saveViewEdit(id, payload, { message = "", undone = "", offer = true, aliasFrom = null } = {}) {
  const known = state.savedViews.find((item) => item.id === id);
  // a stale tab gets a 409
  const sent = "expected_revision" in payload || !known ? payload : { ...payload, expected_revision: known.revision };
  const { status, body, error } = await companyWrite(`/api/v1/saved-views/${id}`, { method: "PATCH", body: JSON.stringify(sent) }, "Couldn't save the view. Retry shortly.");
  if (status === 404) { loadSavedViews(); return "This view was deleted in another tab."; }
  if (status === 409 && body.view) { placeSavedView(body.view); return "It changed in another tab, so it now shows that version."; }
  if (error) return error;
  placeSavedView(body.view);
  if (aliasFrom !== null) revisionAliases.set(`view:${id}@${aliasFrom}`, body.view.revision);
  if (offer) {
    const restore = pickFields(body.previous, Object.keys(payload).filter((name) => name !== "expected_revision"));
    const after = body.view.revision;
    offerUndoSnackbar(message, [`view:${id}`], async () => {
      const failed = await saveViewEdit(id, { ...restore, expected_revision: currentRevision(`view:${id}`, after) }, { offer: false, aliasFrom: body.previous.revision });
      showSnackbar(failed ? `Couldn't undo. ${failed}` : undone);
    }, { latest: `view:${id}` });
  }
  return "";
}

async function deleteSavedView(viewId) {
  const order = state.savedViews.map((view) => String(view.id));
  const removed = state.savedViews.find((view) => view.id === viewId);
  if (!removed) return;
  const { status, error } = await companyWrite(`/api/v1/saved-views/${viewId}`, { method: "DELETE" }, "The view could not be deleted.");
  if (error && status !== 404) { showSnackbar(error); return; }
  const focus = focusAfterRemoval(order, [String(viewId)], ".saved-view-wrap", "data-saved-view-id", "[data-open-filters]");
  state.savedViews = state.savedViews.filter((view) => view.id !== viewId);
  renderInbox();
  requestAnimationFrame(focus);
  if (status === 404) { showSnackbar("That view was already deleted in another tab."); return; }
  offerUndoSnackbar(`Deleted the “${removed.name}” view.`, [`view:${viewId}`], () => restoreSavedView(viewId), { latest: `view:${viewId}` });
}

// comes back in its old slot
async function restoreSavedView(viewId) {
  const { status, error } = await companyWrite(`/api/v1/saved-views/${viewId}/restore`, { method: "POST" }, "The view could not be restored.");
  if (error) {
    if (status === 404) loadSavedViews();
    showSnackbar(`Couldn't undo. ${status === 404 ? "It was already restored in another tab." : error}`);
    return;
  }
  await loadSavedViews();
  if (routeRoot() === "inbox") savedViewFocus(viewId)();
  showSnackbar("View restored.");
}

async function saveViewOrder(order, before, view, { offer = true, role = "button[data-menu-trigger]" } = {}) {
  const byId = new Map(state.savedViews.map((item) => [item.id, item]));
  const position = order.indexOf(view.id) + 1;
  state.savedViews = order.map((id) => byId.get(id)).filter(Boolean);
  if (routeRoot() === "inbox") { renderInbox(); savedViewFocus(view.id, role)(); }
  announce(`${view.name} moved to position ${position} of ${order.length}.`);
  const { status, body, error } = await companyWrite("/api/v1/saved-views/order", { method: "PUT", body: JSON.stringify({ ids: order, expected_revision: state.savedViewsOrderRevision }) }, "Couldn't reorder the views.");
  if (error) {
    const text = status === 409 ? "The views changed in another tab, so they've reloaded." : `${error} Change undone.`;
    if (status === 409) await loadSavedViews();
    else {
      state.savedViews = before.map((id) => byId.get(id)).filter(Boolean);
      if (routeRoot() === "inbox") { renderInbox(); savedViewFocus(view.id, role)(); }
    }
    assertiveRegion.textContent = text;
    showSnackbar(text);
    return false;
  }
  state.savedViewsOrderRevision = body.order_revision;
  if (offer) offerUndoSnackbar(`Moved ${view.name} to position ${position}.`, ["views-order"], async () => {
    if (await saveViewOrder(before, order, view, { offer: false })) showSnackbar("Move undone.");
  }, { latest: "views-order" });
  return true;
}

function moveSavedView(view, to, options) {
  const before = state.savedViews.map((item) => item.id);
  const order = moveId(before, view.id, to);
  if (order.join() !== before.join()) saveViewOrder(order, before, view, options);
}

// --- snackbars and undo ---
// carrel timing, wcag 2.2.1

function showSnackbar(message, { action = "", onAction = null, undoId = 0, merge = "" } = {}) {
  const now = performance.now();
  if (snackbarCurrent && !action && !snackbarCurrent.action && snackbarCurrent.message === message) { armSnackbar(snackbarCurrent, new Countdown(snackbarDuration(message, false)), now); return; }
  // carrel merges same kind messages
  const next = { message, action, onAction, undoId };
  if (merge && snackbarCurrent?.merge === merge && !snackbarCurrent.leaving) {
    Object.assign(snackbarCurrent, mergeSnackbar(snackbarCurrent, next));
    syncSnackbar(snackbarCurrent);
    armSnackbar(snackbarCurrent, new Countdown(snackbarDuration(message, Boolean(action))), now);
    return;
  }
  const queued = merge && snackbarQueue.find((item) => item.merge === merge);
  if (queued) { Object.assign(queued, mergeSnackbar(queued, next)); return; }
  snackbarQueue.push({ ...mergeSnackbar({}, next), merge });
  if (!snackbarCurrent) showNextSnackbar(); else if (!snackbarCurrent.leaving) scheduleSnackbarExit(snackbarCurrent);
}

function showNextSnackbar() {
  const next = snackbarQueue.shift();
  if (!next) { snackbarCurrent = null; return; }
  snackbarRegion.innerHTML = `<div class="snackbar" role="status"><span class="snackbar-message">${escapeHtml(next.message)}</span><button class="snackbar-close" type="button" data-snackbar-close aria-label="Dismiss">${icons.close}</button></div>`;
  const bar = snackbarRegion.firstElementChild;
  const item = { ...next, bar, shownAt: performance.now(), timer: 0, clock: null };
  snackbarCurrent = item;
  syncSnackbar(item);
  const clock = new Countdown(snackbarDuration(next.message, Boolean(next.action)));
  if (document.hidden) clock.hold("hidden", item.shownAt);
  if (!document.hasFocus()) clock.hold("blur", item.shownAt);
  bar.addEventListener("mouseenter", () => holdSnackbar("hover", true));
  bar.addEventListener("mouseleave", () => holdSnackbar("hover", false));
  bar.addEventListener("focusin", () => holdSnackbar("focus", true));
  bar.addEventListener("focusout", (event) => { if (!bar.contains(event.relatedTarget)) holdSnackbar("focus", false); });
  bar.querySelector("[data-snackbar-close]").addEventListener("click", () => exitSnackbar(item));
  armSnackbar(item, clock, item.shownAt);
}

// merges and withdrawals change both
function syncSnackbar(item) {
  if (!item.bar) return;
  const text = item.bar.querySelector(".snackbar-message");
  text.textContent = item.message;
  const button = item.bar.querySelector("[data-snackbar-action]");
  if (!item.action) { button?.remove(); return; }
  if (button) { button.textContent = item.action; return; }
  const added = document.createElement("button");
  Object.assign(added, { className: "snackbar-action", type: "button", textContent: item.action, title: `${item.action} (${formatShortcut("Mod+Z")})` });
  added.dataset.snackbarAction = "";
  added.setAttribute("aria-keyshortcuts", ariaKeyshortcuts(["Mod+Z", "u"]));
  // take before exit drops it
  added.addEventListener("click", () => { item.onAction?.(); exitSnackbar(item); });
  text.after(added);
}

function armSnackbar(item, clock, now) {
  clearTimeout(item.timer);
  for (const reason of item.clock?.holds || []) clock.hold(reason, now);
  item.clock = clock;
  clock.start(now);
  scheduleSnackbarExit(item);
}

// a reader holding it keeps it
function scheduleSnackbarExit(item) {
  clearTimeout(item.timer);
  const { clock } = item;
  const wait = exitDelay({ shownAt: item.shownAt, resumedAt: clock.resumedAt, deadline: clock.deadline, queued: snackbarQueue.length > 0, held: clock.holds.size > 0 }, performance.now());
  if (wait >= 0) item.timer = setTimeout(() => exitSnackbar(item), wait);
}

function holdSnackbar(reason, on) {
  const item = snackbarCurrent;
  if (!item || item.leaving) return;
  const now = performance.now();
  if (on) { if (item.clock.hold(reason, now)) clearTimeout(item.timer); return; }
  if (item.clock.release(reason, now) >= 0) scheduleSnackbarExit(item);
}

function exitSnackbar(item) {
  if (item.leaving || snackbarCurrent !== item) return;
  item.leaving = true;
  for (const id of closedUndoIds(item, closingUndos)) { undoStack.remove(id); closingUndos.delete(id); }
  clearTimeout(item.timer);
  if (item.bar.contains(document.activeElement)) document.activeElement.blur();
  item.bar.classList.add("leaving");
  const reduce = document.documentElement.dataset.motion === "reduce";
  setTimeout(() => { if (item.bar.isConnected) item.bar.remove(); showNextSnackbar(); }, reduce ? 100 : 150);
}

// undo works now, the bar waits
function offerMoveSnackbar(message, merge, entry, saved) {
  const undoId = undoStack.push(entry);
  saved.then((error) => {
    if (error) { withdrawUndo(undoId); return; }
    if (undoStack.has(undoId)) showSnackbar(message, { action: "Undo", undoId, merge, onAction: () => runUndo(undoStack.take(undoId)) });
  });
}

// a reverted move cant be undone
function withdrawUndo(undoId) {
  undoStack.remove(undoId);
  for (const item of [snackbarCurrent, ...snackbarQueue]) {
    const patch = item && withdrawSnackbar(item, undoId, (id) => undoStack.has(id));
    if (!patch) continue;
    Object.assign(item, patch);
    syncSnackbar(item);
  }
}

// lets undo spot stale entries
function offerUndoSnackbar(message, keys, run, { latest = "", untilClosed = false } = {}) {
  const undoId = undoStack.push({ message, keys, run, latest });
  if (untilClosed) closingUndos.add(undoId);
  showSnackbar(message, { action: "Undo", undoId, onAction: () => runUndo(undoStack.take(undoId)) });
}

function runUndo(taken) {
  if (!taken) { showSnackbar("Nothing to undo."); return; }
  // the newer undo stays offered
  if (taken.blocked) { showSnackbar("Couldn't undo. It changed again since, so undo the newer change first."); return; }
  // their snackbars are stale now
  const stale = new Set([taken.entry, ...taken.dropped].map((entry) => entry.id));
  for (let index = snackbarQueue.length - 1; index >= 0; index -= 1) if (stale.has(snackbarQueue[index].undoId)) snackbarQueue.splice(index, 1);
  if (stale.has(snackbarCurrent?.undoId)) exitSnackbar(snackbarCurrent);
  else if (snackbarCurrent && !snackbarCurrent.leaving) scheduleSnackbarExit(snackbarCurrent); // queue may be empty now
  taken.entry.run();
}

// --- object menus ---
// keeps later actions out of handlers

const copyFieldItems = [
  { label: "Copy title", palette: true, run: (c) => copyJobField("title", c.job.title) },
  { label: "Copy company", palette: true, run: (c) => copyJobField("company", c.job.company) },
  { label: "Copy link", when: (c) => c.job.url, run: (c) => copyJobField("posting link", c.job.url) },
];

// the selector each tracker row answers to
const trackerRowSelector = (c) => (c.table ? ".tracker-row" : ".board-card");

const trackerItems = [
  { label: "Open", run: (c) => navigate(jobHref(c.key)) },
  { label: "Open original posting", when: (c) => c.job.url, run: (c) => openInNewTab(c.job.url) },
  { label: "Open company", run: (c) => navigate(`/companies/${encodeURIComponent(c.job.company)}`) },
  { label: "Move up", divider: true, when: (c) => c.manual, disabled: (c) => c.index === 0, run: (c) => moveOnBoard(c, c.index - 1) },
  { label: "Move down", when: (c) => c.manual, disabled: (c) => c.index === c.column.length - 1, run: (c) => moveOnBoard(c, c.index + 1) },
  { label: "Move to top", when: (c) => c.manual, disabled: (c) => c.index === 0, run: (c) => moveOnBoard(c, 0) },
  { label: "Move to bottom", when: (c) => c.manual, disabled: (c) => c.index === c.column.length - 1, run: (c) => moveOnBoard(c, c.column.length - 1) },
  { label: "Edit next step", divider: true, run: (c) => editNextStep(c) },
  { label: "Remind me…", run: (c) => remindMe([c.key], { focusBack: recordFocus(`${trackerRowSelector(c)}[data-tracker-key="${CSS.escape(c.key)}"]`, "#tracker-title") }) },
  { label: "Add interview…", run: (c) => addInterview(c.key, { focusBack: recordFocus(`${trackerRowSelector(c)}[data-tracker-key="${CSS.escape(c.key)}"]`, "#tracker-title") }) },
  { label: "Edit posting…", run: (c) => editPosting(c.key, { focusBack: recordFocus(`${trackerRowSelector(c)}[data-tracker-key="${CSS.escape(c.key)}"]`, "#tracker-title") }) },
  ...copyFieldItems.map((item, index) => ({ ...item, divider: index === 0 })),
  { label: "Add tag…", divider: true, run: (c) => addTag([c.key]) },
  { label: "Remove tag…", when: (c) => (c.job.manual_tags || []).length > 0, run: (c) => removeTag([c.key]) },
  ...MOVE_STATUSES.map((status, index) => ({ label: statusLabel(status), icon: icons[laneIcons[status]], divider: index === 0, checked: (c) => c.job.status === status, run: (c) => setTrackerStatus(c.key, status) })),
  { label: "Back to queue", icon: icons.queue, run: (c) => setTrackerStatus(c.key, "queued") },
  { label: "Archive", divider: true, run: (c) => setTrackerStatus(c.key, "archived") },
  { label: "Hide permanently…", danger: true, run: (c) => hideJobs([c.key], {
    trigger: c.el.querySelector("button[data-menu-trigger]"),
    focus: focusAfterRemoval(rowKeys("tracker"), [c.key], trackerRowSelector(c), "data-tracker-key", "#tracker-title"),
  }) },
];

// rows on a company page
const companyRoleFocus = (key) => recordFocus(`.company-job[data-company-job="${CSS.escape(key)}"]`, "#company-title");

async function moveCompanyRole(c, status) {
  await bulkTrackerStatus([c.key], status);
  // the server may have moved more than the row
  if (routeRoot() === "companies") loadCompanies();
}

const companyRoleItems = [
  { label: "Open", run: (c) => navigate(jobHref(c.key)) },
  { label: "Open original posting", when: (c) => c.job.url, run: (c) => openInNewTab(c.job.url) },
  ...copyFieldItems.map((item, index) => ({ ...item, divider: index === 0 })),
  { label: "Queue", icon: icons.queue, divider: true, when: (c) => c.live && !c.tracked && c.job.status !== "queued", run: (c) => moveCompanyRole(c, "queued") },
  { label: "Mark applied", icon: icons.send, divider: (c) => c.job.status === "queued", when: (c) => c.live && !c.tracked, run: (c) => moveCompanyRole(c, "applied") },
  ...MOVE_STATUSES.map((status, index) => ({ label: statusLabel(status), icon: icons[laneIcons[status]], divider: index === 0, when: (c) => c.live && c.tracked, checked: (c) => c.job.status === status, run: (c) => moveCompanyRole(c, status) })),
  { label: "Back to queue", icon: icons.queue, when: (c) => c.live && c.tracked, run: (c) => moveCompanyRole(c, "queued") },
  { label: "Remind me…", divider: true, when: (c) => c.live && c.tracked, run: (c) => remindMe([c.key], { focusBack: companyRoleFocus(c.key) }) },
  { label: "Add interview…", when: (c) => c.live && c.tracked, run: (c) => addInterview(c.key, { focusBack: companyRoleFocus(c.key) }) },
  { label: "Edit posting…", divider: (c) => !c.tracked, when: (c) => c.live, run: (c) => editPosting(c.key, { focusBack: companyRoleFocus(c.key) }) },
  { label: "Dismiss", divider: true, when: (c) => c.live && !c.tracked && c.job.status !== "archived", run: (c) => moveCompanyRole(c, "archived") },
  { label: "Restore", divider: true, when: (c) => c.live && c.job.status === "archived", run: (c) => moveCompanyRole(c, "new") },
];

// list rows edit in place, cards in the dialog
function editNextStep(c) {
  const input = c.el.querySelector("[data-next-step]");
  // narrow lists hide the column
  if (input?.getClientRects().length) { input.focus(); return; }
  openEditor({
    title: "Next step", focusBack: recordFocus(`${trackerRowSelector(c)}[data-tracker-key="${CSS.escape(c.key)}"]`, "#tracker-title"),
    fields: [{ name: "next_step", label: `Next step for ${c.job.title}`, value: c.job.next_step || "", maxlength: 1000 }],
    save(changes) {
      saveTrackerNextStep(c.key, changes.next_step ?? c.job.next_step ?? "", null);
      return Promise.resolve("");
    },
  });
}

function trackerContext(el, table) {
  const key = el.dataset.trackerKey;
  const job = state.trackerData?.applications?.find((item) => item.dedupe_key === key);
  if (!job) return null;
  const lane = el.closest(".board-lane");
  const manual = Boolean(lane && lane.dataset.sorted === "order");
  const column = manual ? [...lane.querySelectorAll(".board-card[data-tracker-key]")].map((card) => card.dataset.trackerKey) : [];
  return { el, key, job, table, manual, column, index: column.indexOf(key) };
}

const reminderMenuItems = [
  { label: "Done", run: (c) => completeReminder(c.reminder.id) },
  { label: "Snooze…", run: (c) => openSnoozeMenu(c.reminder) },
  { label: "Open", divider: true, run: (c) => navigate(jobHref(c.reminder.dedupe_key)) },
  { label: "Open company", run: (c) => navigate(`/companies/${encodeURIComponent(c.reminder.company)}`) },
  { label: "Delete", danger: true, divider: true, when: (c) => c.reminder.kind === "manual", run: (c) => deleteReminder(c.reminder) },
];

const profileMenuItems = [
  { label: "Move up", disabled: (c) => c.index === 0, run: (c) => moveProfileItem(c, c.index - 1) },
  { label: "Move down", disabled: (c) => c.index === c.count - 1, run: (c) => moveProfileItem(c, c.index + 1) },
  { label: "Move to top", disabled: (c) => c.index === 0, run: (c) => moveProfileItem(c, 0) },
  { label: "Move to bottom", disabled: (c) => c.index === c.count - 1, run: (c) => moveProfileItem(c, c.count - 1) },
  { label: "Edit", divider: true, when: (c) => c.kind === "stories", run: (c) => openProfileItem(c, '[data-profile-property="title"]') },
  { label: "Edit", divider: true, when: (c) => c.kind === "documents", run: (c) => openProfileItem(c, '[data-profile-property="name"]') },
  { label: "Use as default resume", when: (c) => c.kind === "documents" && !c.item.default, run: (c) => setDefaultDocument(c, c.id) },
  { label: "Stop using as default", when: (c) => c.kind === "documents" && c.item.default, run: (c) => setDefaultDocument(c, null) },
  { label: "Rename", divider: true, when: (c) => c.kind === "answer_templates", run: (c) => openProfileItem(c, '[data-profile-property="name"]') },
  { label: "Rename", divider: true, when: (c) => c.kind === "fields", run: (c) => openProfileItem(c, '[data-profile-property="label"]') },
  { label: "Change group", when: (c) => c.kind === "fields", run: (c) => openProfileItem(c, '[data-profile-property="group"]') },
  { label: "Delete", danger: true, divider: true, run: (c) => deleteProfileItem(c) },
];

const rankChipItems = [
  { label: "Edit…", run: (c) => editRankRule(c.rule) },
  { label: (c) => c.rule.enabled ? "Pause" : "Enable", run: (c) => toggleRule(c.rule.id, !c.rule.enabled) },
  { label: (c) => Number(c.rule.value) < 0 ? "Move to Boost" : "Move to Bury", run: (c) => flipRankRule(c.rule) },
  { label: "Remove", danger: true, divider: true, run: (c) => deleteRule(c.rule) },
];

const ruleMenuItems = [
  { label: "Edit…", run: (c) => editRule(c.rule) },
  { label: (c) => c.rule.enabled ? "Pause" : "Enable", run: (c) => toggleRule(c.rule.id, !c.rule.enabled) },
  { label: "Move up", divider: true, when: (c) => c.count > 1, disabled: (c) => c.index === 0, run: (c) => moveRule(c, c.index - 1) },
  { label: "Move down", when: (c) => c.count > 1, disabled: (c) => c.index === c.count - 1, run: (c) => moveRule(c, c.index + 1) },
  { label: "Move to top", when: (c) => c.count > 1, disabled: (c) => c.index === 0, run: (c) => moveRule(c, 0) },
  { label: "Move to bottom", when: (c) => c.count > 1, disabled: (c) => c.index === c.count - 1, run: (c) => moveRule(c, c.count - 1) },
  { label: "Delete", danger: true, divider: true, run: (c) => deleteRule(c.rule) },
];

const companyMenuItems = [
  { label: "Open", when: (c) => !c.detail, run: (c) => navigate(`/companies/${encodeURIComponent(c.company.name)}`) },
  { label: "Rename…", run: (c) => renameCompany(c.company) },
  { label: "Merge into…", when: (c) => !c.company.hidden, run: (c) => pickMergeTarget(c) },
  { label: "Add link…", when: (c) => c.detail, run: () => addCompanyLink(document.querySelector("[data-add-company-link]")) },
  { label: (c) => c.company.hidden ? "Show in Companies" : "Hide from Companies", divider: true, run: (c) => setCompanyHidden(c, !c.company.hidden) },
];

const objectMenus = [
  {
    selector: ".saved-view-wrap[data-saved-view-id]", keyAttr: "data-saved-view-id", fallback: "[data-open-filters]",
    label: (c) => `${c.view.name} view`,
    context(el) {
      const index = state.savedViews.findIndex((view) => String(view.id) === el.dataset.savedViewId);
      return index < 0 ? null : { view: state.savedViews[index], index, count: state.savedViews.length };
    },
    items: [
      { label: "Apply", run: (c) => applySavedView(c.index) },
      { label: "Rename…", run: (c) => renameSavedView(c.view) },
      { label: "Move left", divider: true, when: (c) => c.count > 1, disabled: (c) => c.index === 0, run: (c) => moveSavedView(c.view, c.index - 1) },
      { label: "Move right", when: (c) => c.count > 1, disabled: (c) => c.index === c.count - 1, run: (c) => moveSavedView(c.view, c.index + 1) },
      { label: "Move to start", when: (c) => c.count > 1, disabled: (c) => c.index === 0, run: (c) => moveSavedView(c.view, 0) },
      { label: "Move to end", when: (c) => c.count > 1, disabled: (c) => c.index === c.count - 1, run: (c) => moveSavedView(c.view, c.count - 1) },
      { label: "Delete", danger: true, divider: true, run: (c) => deleteSavedView(c.view.id) },
    ],
  },
  {
    selector: ".rule-row[data-rule-id]", keyAttr: "data-rule-id", fallback: "#ranking-heading",
    label: (c) => c.rule.name,
    context(el) {
      const rows = rankRules(state.rules || []).rows;
      const index = rows.findIndex((item) => String(item.id) === el.dataset.ruleId);
      return index < 0 ? null : { rule: rows[index], index, count: rows.length };
    },
    items: ruleMenuItems,
  },
  {
    selector: ".rank-chip[data-rule-id]", keyAttr: "data-rule-id", fallback: "#ranking-heading",
    label: (c) => c.rule.pattern,
    context(el) {
      const rule = (state.rules || []).find((item) => String(item.id) === el.dataset.ruleId);
      return rule ? { rule } : null;
    },
    items: rankChipItems,
  },
  {
    selector: ".profile-item[data-profile-ref]", keyAttr: "data-profile-ref", fallback: "#you-heading, .quick-fill-header h2",
    label: (c) => c.name, context: profileContext, items: profileMenuItems,
  },
  {
    selector: ".job-row[data-job-key]", keyAttr: "data-job-key", fallback: "#job-list-layer .job-row[tabindex='0'], .inbox-list h1",
    label: (c) => c.bulk ? `${new Intl.NumberFormat().format(state.selectedKeys.size)} selected jobs` : `${c.job.title}, ${c.job.company}`,
    context(el) {
      const key = el.dataset.jobKey;
      const job = state.jobs.find((item) => item.dedupe_key === key);
      if (!job) return null;
      const bulk = state.selectedKeys.size > 1 && state.selectedKeys.has(key);
      return { el, key, job, bulk };
    },
    items: [
      { label: "Open", when: (c) => !c.bulk, run: (c) => selectJob(c.key, { focusDetail: true }) },
      { label: "Apply now", shortcut: "a", when: (c) => !c.bulk && applicationUrl(c.job), disabled: (c) => jobHasActiveBlocker(c.job), run: (c) => applyToJob(c.job) },
      { label: "Open original posting", when: (c) => !c.bulk && c.job.url, run: (c) => openInNewTab(c.job.url) },
      { label: "Open company", when: (c) => !c.bulk, run: (c) => navigate(`/companies/${encodeURIComponent(c.job.company)}`) },
      { label: "Edit posting…", when: (c) => !c.bulk, run: (c) => editPosting(c.key, { focusBack: recordFocus(`#job-list-layer .job-row[data-job-key="${CSS.escape(c.key)}"]`, ".inbox-list h1") }) },
      { label: "Override eligibility…", when: (c) => !c.bulk && jobHasActiveBlocker(c.job), run: (c) => overrideEligibility(c.key) },
      { label: "Revoke eligibility override", when: (c) => !c.bulk && (state.eligibility.get(c.key)?.value?.overrides || []).length > 0 && !jobHasActiveBlocker(c.job), run: (c) => revokeOverride(c.key) },
      { label: "Save", shortcut: "s", divider: true, when: (c) => c.bulk || c.job.status !== "saved", run: (c) => performDecision("saved", "Saved", c.bulk ? null : [c.key]) },
      { label: "Queue", shortcut: "q", when: (c) => c.bulk || c.job.status !== "queued", disabled: (c) => !c.bulk && jobHasActiveBlocker(c.job), run: (c) => c.bulk ? queueSelection() : performDecision("queued", "Queued", [c.key]) },
      { label: "Dismiss", shortcut: "x", when: (c) => c.bulk || c.job.status !== "archived", run: (c) => performDecision("archived", "Dismissed", c.bulk ? null : [c.key]) },
      { label: "Dismiss company", when: (c) => c.bulk, run: () => dismissSelectedCompanies() },
      { label: "Restore", when: (c) => c.bulk ? selectionArchived() : c.job.status === "archived", run: (c) => performDecision("new", "Restored", c.bulk ? null : [c.key]) },
      { label: "Add tag…", divider: true, run: (c) => addTag(c.bulk ? [...state.selectedKeys] : [c.key]) },
      { label: "Remove tag…", when: (c) => removableTags(c.bulk ? [...state.selectedKeys].map(trackedJob).filter(Boolean) : [c.job]).length > 0, run: (c) => removeTag(c.bulk ? [...state.selectedKeys] : [c.key]) },
      { label: "Copy", divider: true, run: (c) => copyInboxJobs(c.bulk ? filteredJobs().filter((job) => state.selectedKeys.has(job.dedupe_key)) : [c.job]) },
      ...copyFieldItems.map((item) => ({ ...item, when: (c) => !c.bulk && (!item.when || item.when(c)) })),
      { label: (c) => state.selectedKeys.has(c.key) ? "Deselect" : "Select", run: (c) => { if (state.selectedKeys.has(c.key)) state.selectedKeys.delete(c.key); else state.selectedKeys.add(c.key); syncVisibleJobSelection(); } },
      { label: "Hide permanently…", danger: true, divider: true, run: (c) => hideInboxJobs(c.bulk ? [...state.selectedKeys] : [c.key], c.el) },
    ],
  },
  {
    selector: ".queue-card[data-queue-key]", keyAttr: "data-queue-key", fallback: "#queue-title, .empty-state h2",
    label: (c) => `${c.job.title}, ${c.job.company}`,
    context(el) {
      const jobs = queueJobs();
      const index = jobs.findIndex((job) => job.dedupe_key === el.dataset.queueKey);
      return index < 0 ? null : { key: jobs[index].dedupe_key, job: jobs[index], index, count: jobs.length };
    },
    items: [
      { label: "Open", run: (c) => navigate(jobHref(c.key)) },
      { label: "Open original posting", when: (c) => c.job.url, run: (c) => openInNewTab(c.job.url) },
      { label: "Open company", run: (c) => navigate(`/companies/${encodeURIComponent(c.job.company)}`) },
      ...copyFieldItems,
      { label: "Apply now", divider: true, run: (c) => applyNow(c.key) },
      { label: "Mark applied", run: (c) => setTrackerStatus(c.key, "applied") },
      { label: "Move up", disabled: (c) => c.index === 0, run: (c) => reorderQueue(c.key, c.index - 1) },
      { label: "Move down", disabled: (c) => c.index === c.count - 1, run: (c) => reorderQueue(c.key, c.index + 1) },
      { label: "Move to top", disabled: (c) => c.index === 0, run: (c) => reorderQueue(c.key, 0) },
      { label: "Move to bottom", disabled: (c) => c.index === c.count - 1, run: (c) => reorderQueue(c.key, c.count - 1) },
      { label: "Edit posting…", run: (c) => editPosting(c.key, { focusBack: recordFocus(`.queue-card[data-queue-key="${CSS.escape(c.key)}"]`, "#queue-title") }) },
      { label: "Later", divider: true, run: (c) => removeFromQueue(c.key) },
      { label: "Remove from queue", run: (c) => backToInbox(c.key) },
      { label: "Hide permanently…", danger: true, divider: true, run: (c) => hideJobs([c.key], {
        trigger: document.querySelector(`.queue-card[data-queue-key="${CSS.escape(c.key)}"] button[data-menu-trigger]`),
        focus: focusAfterRemoval(queueJobs().map((job) => job.dedupe_key), [c.key], ".queue-card", "data-queue-key", "#queue-title, .empty-state h2"),
      }) },
    ],
  },
  {
    selector: ".queue-card[data-saved-key]", keyAttr: "data-saved-key", fallback: "#later-title, #queue-title",
    label: (c) => `${c.job.title}, ${c.job.company}`,
    context(el) {
      const job = savedJobs().find((item) => item.dedupe_key === el.dataset.savedKey);
      return job ? { key: job.dedupe_key, job } : null;
    },
    items: [
      { label: "Open", run: (c) => navigate(jobHref(c.key)) },
      { label: "Open original posting", when: (c) => c.job.url, run: (c) => openInNewTab(c.job.url) },
      { label: "Open company", run: (c) => navigate(`/companies/${encodeURIComponent(c.job.company)}`) },
      ...copyFieldItems,
      { label: "Back to queue", divider: true, run: (c) => queueSavedJob(c.key) },
      { label: "Mark applied", run: (c) => setTrackerStatus(c.key, "applied") },
      { label: "Remove from Later", run: (c) => backToInbox(c.key) },
      { label: "Hide permanently…", danger: true, divider: true, run: (c) => hideJobs([c.key], {
        trigger: document.querySelector(`.queue-card[data-saved-key="${CSS.escape(c.key)}"] button[data-menu-trigger]`),
        focus: focusAfterRemoval(savedJobs().map((job) => job.dedupe_key), [c.key], ".queue-card[data-saved-key]", "data-saved-key", "#later-title, #queue-title"),
      }) },
    ],
  },
  {
    selector: ".board-card[data-tracker-key]", keyAttr: "data-tracker-key", fallback: "#tracker-title",
    label: (c) => `${c.job.title}, ${c.job.company}`, context: (el) => trackerContext(el, false), items: trackerItems,
  },
  {
    selector: ".tracker-row[data-tracker-key]", keyAttr: "data-tracker-key", fallback: "#tracker-title",
    label: (c) => `${c.job.title}, ${c.job.company}`, context: (el) => trackerContext(el, true), items: trackerItems,
  },
  {
    selector: ".agenda-item[data-reminder-id], .calendar-chip[data-reminder-id]", keyAttr: "data-reminder-id", fallback: "#agenda-title, #tracker-title",
    label: (c) => reminderTitle(c.reminder),
    context(el) {
      const reminder = reminderById(el.dataset.reminderId);
      return reminder && { reminder };
    },
    items: reminderMenuItems,
  },
  {
    selector: ".agenda-item[data-interview-id], .calendar-event[data-interview-id]", keyAttr: "data-interview-id", fallback: "#tracker-title",
    label: (c) => `${c.interview.company} interview`,
    context(el) {
      const interview = state.trackerData?.interviews?.find((item) => String(item.id) === el.dataset.interviewId);
      return interview && { interview };
    },
    items: [
      { label: "Edit…", run: (c) => editInterview(c.interview) },
      { label: (c) => c.interview.cancelled_at ? "Mark as scheduled" : "Cancel interview", run: (c) => setInterviewCancelled(c.interview, !c.interview.cancelled_at) },
      { label: "Export .ics", divider: true, when: (c) => !c.interview.cancelled_at, run: (c) => { window.location.href = `/api/v1/interviews.ics?id=${c.interview.id}`; } },
      { label: "Open", divider: (c) => Boolean(c.interview.cancelled_at), run: (c) => navigate(jobHref(c.interview.dedupe_key)) },
      { label: "Open company", run: (c) => navigate(`/companies/${encodeURIComponent(c.interview.company)}`) },
      { label: "Delete…", danger: true, divider: true, run: (c) => deleteInterview(c.interview) },
    ],
  },
  {
    selector: ".company-job[data-company-job]", keyAttr: "data-company-job", fallback: "#company-title",
    label: (c) => c.job.title,
    context(el) {
      const job = state.companiesData?.company?.postings?.find((item) => item.dedupe_key === el.dataset.companyJob);
      // closed postings live outside the inbox, so they only open and copy
      return job && { el, key: job.dedupe_key, job, tracked: isApplication(job), live: Boolean(trackedJob(job.dedupe_key)) };
    },
    items: companyRoleItems,
  },
  {
    selector: ".contact-row[data-contact-id]", keyAttr: "data-contact-id", fallback: "#company-contacts-title",
    label: (c) => c.contact.name,
    context(el) {
      const contact = state.companiesData?.company?.contacts?.find((item) => String(item.id) === el.dataset.contactId);
      return contact && { contact };
    },
    items: [
      { label: "Email", when: (c) => c.contact.email, run: (c) => { window.location.href = `mailto:${encodeURIComponent(c.contact.email)}`; } },
      { label: "Open LinkedIn", when: (c) => safeHttpsUrl(c.contact.linkedin_url), run: (c) => openInNewTab(safeHttpsUrl(c.contact.linkedin_url)) },
      { label: "Edit…", divider: true, run: (c) => editContact(c.contact) },
      { label: "Delete", danger: true, divider: true, run: (c) => deleteContact(c.contact) },
    ],
  },
  {
    selector: ".company-card[data-company-key]", keyAttr: "data-company-key", fallback: "#companies-title",
    label: (c) => c.company.name,
    context(el) {
      const company = state.companiesData?.companies?.find((item) => item.key === el.dataset.companyKey);
      return company && { company, detail: false };
    },
    items: companyMenuItems,
  },
  {
    selector: ".company-detail-heading[data-company-key]", keyAttr: "data-company-key", fallback: "#company-title",
    label: (c) => c.company.name,
    context() {
      const company = state.companiesData?.company;
      return company && { company, detail: true };
    },
    items: companyMenuItems,
  },
  {
    selector: ".company-link-row[data-link-id]", keyAttr: "data-link-id", fallback: "#company-links-title",
    label: (c) => linkLabel(c.link),
    context(el) {
      const link = companyLinks()?.find((item) => String(item.id) === el.dataset.linkId);
      return link && { link };
    },
    items: [
      { label: "Open link", when: (c) => linkHref(c.link.url), run: (c) => openInNewTab(linkHref(c.link.url)) },
      { label: "Edit…", run: (c) => editLink(c.link) },
      { label: "Delete", danger: true, divider: true, run: (c) => deleteLink(c.link) },
    ],
  },
];

// palette rows stay out of menus
function menuItemsFor(type, context, { palette = false } = {}) {
  return type.items.filter((item) => (palette || !item.palette) && (!item.when || item.when(context))).map((item) => ({
    label: typeof item.label === "function" ? item.label(context) : item.label,
    shortcut: item.shortcut, divider: typeof item.divider === "function" ? item.divider(context) : item.divider, danger: item.danger,
    hint: typeof item.hint === "function" ? item.hint(context) : item.hint,
    icon: typeof item.icon === "function" ? item.icon(context) : item.icon,
    checked: item.checked?.(context), disabled: Boolean(item.disabled?.(context)),
    run: () => item.run(context),
  }));
}

function objectMenuAt(target) {
  for (const type of objectMenus) {
    const el = target.closest(type.selector);
    if (!el) continue;
    const context = type.context(el);
    return context ? { type, el, context } : null;
  }
  return null;
}

function resolveObjectMenu(target) {
  // popout nodes have another Element
  if (target?.nodeType !== 1) return null;
  for (const type of objectMenus) {
    const el = target.closest(type.selector);
    if (!el) continue;
    const context = type.context(el);
    if (!context) return null;
    const items = menuItemsFor(type, context);
    const value = el.getAttribute(type.keyAttr);
    // chips and events are their own trigger
    const focusTarget = (node) => node.matches(".job-row, [data-menu-trigger]") ? node : node.querySelector("button[data-menu-trigger]") || node.querySelector("button, a[href]");
    const doc = el.ownerDocument;
    const inside = el.contains(doc.activeElement) && doc.activeElement !== doc.body ? doc.activeElement : null;
    // the object may rerender or leave
    const refocus = () => {
      const again = doc.querySelector(`:is(${type.selector})[${type.keyAttr}="${CSS.escape(value)}"]`) || doc.querySelector(type.selector);
      (again ? focusTarget(again) : doc.querySelector(type.fallback))?.focus({ preventScroll: true });
    };
    const trigger = el.matches("[data-menu-trigger]") ? el : el.querySelector("[data-menu-trigger]");
    return { label: type.label(context), items, anchor: trigger || el, align: trigger ? "end" : "start", returnTo: inside || focusTarget(el), refocus };
  }
  return null;
}

// native select-all elsewhere
function selectAllShortcut() {
  if (routeRoot() === "inbox" && state.loaded) { selectAllInbox(); return true; }
  const name = activeRowList();
  const active = document.activeElement;
  if (!name || !(active === document.body || active?.closest?.(".queue-page, .tracker-main"))) return false;
  selectAllRows(name);
  return true;
}

const rowControls = "a, button, input, select, textarea, label, summary, [data-menu-trigger]";

let liftFrame = 0;
// sticky bars move on scroll
document.addEventListener("scroll", () => {
  if (!liftFrame) liftFrame = requestAnimationFrame(() => { liftFrame = 0; liftSnackbars(); });
}, { capture: true, passive: true });

// shift-click shouldnt select text
document.addEventListener("mousedown", (event) => {
  if (event.shiftKey && event.target.closest(".queue-card[data-queue-key], .tracker-row[data-tracker-key], .board-card[data-tracker-key]") && !event.target.closest(rowControls)) event.preventDefault();
});

function shortcutScopeAllows(event) {
  return !isTextEntry(event.target);
}

function handleGlobalKeydown(event) {
  if (confirmDialog.open || editDialog.open) return; // escape must reach the dialog
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openCommand(document.activeElement); return; }
  if (matchShortcut(event, "Mod+Z") && shortcutScopeAllows(event)) { event.preventDefault(); runUndo(undoStack.pop()); return; }
  if (matchShortcut(event, "Mod+A") && shortcutScopeAllows(event) && !commandDialog.open && !filterDialog.open && selectAllShortcut()) { event.preventDefault(); return; }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (commandDialog.open || filterDialog.open || !shortcutScopeAllows(event)) return;
  if (matchShortcut(event, "u")) { event.preventDefault(); runUndo(undoStack.pop()); return; }
  const now = performance.now();
  const key = event.key.toLowerCase();
  if (event.key === "Escape" && state.quickFillOpen) { event.preventDefault(); closeQuickFill(); return; }
  if (state.quickFillEnabled && now > goChordUntil && key === "c") { event.preventDefault(); state.quickFillOpen ? closeQuickFill() : openQuickFill(); return; }
  if (state.quickFillEnabled && now > goChordUntil && key === "p") { event.preventDefault(); popOutQuickFill(); return; }
  if (state.quickFillOpen && key === "/") { event.preventDefault(); quickFillSheet.querySelector("input")?.focus(); return; }
  if (state.quickFillOpen && /^[1-9]$/.test(key)) {
    const activeGroup = document.activeElement?.closest(".quick-fill-group") || quickFillSheet.querySelector(".quick-fill-group");
    const rows = [...(activeGroup?.querySelectorAll("[data-copy-index]") || [])];
    const row = rows[Number(key) - 1];
    if (row) { event.preventDefault(); copyQuickFillItem(Number(row.dataset.copyIndex)); }
    return;
  }
  const rowList = activeRowList();
  if (rowList) {
    const box = event.target.closest?.("[data-row-select]");
    const moves = { ArrowDown: 1, ArrowUp: -1, Home: "start", End: "end" };
    if (box && event.key in moves) { event.preventDefault(); stepRow(rowList, moves[event.key], event.shiftKey); return; }
    if (key === "j" || key === "k") { event.preventDefault(); stepRow(rowList, key === "j" ? 1 : -1, event.shiftKey); return; }
    if (event.key === "Escape" && !event.target.closest?.("[data-drag-handle]") && clearRows(rowList)) { event.preventDefault(); return; }
    if (rowList === "queue" && key === "s" && !event.shiftKey && state.rowSelection.queue.keys.size) { event.preventDefault(); runBulk("queue-save"); return; }
  }
  if (routeRoot() === "inbox" && state.loaded) {
    if (key === "/") { event.preventDefault(); document.querySelector("#job-search")?.focus(); return; }
    const arrow = (event.key === "ArrowDown" || event.key === "ArrowUp") && listHasFocus();
    if (key === "j" || key === "k" || arrow) {
      event.preventDefault();
      const delta = key === "j" || event.key === "ArrowDown" ? 1 : -1;
      if (event.shiftKey) extendInbox(delta); else moveSelection(delta);
      return;
    }
    if (event.key === " " && listHasFocus()) { event.preventDefault(); toggleFocusedInbox(); return; }
    if (event.key === "Escape" && clearInboxSelection()) { event.preventDefault(); return; }
    if (event.key === "Enter" && !event.target.closest("button:not(.job-row), a, summary")) { event.preventDefault(); document.querySelector("#job-title")?.focus({ preventScroll: true }); return; }
    if (key === "f") { event.preventDefault(); state.focus = !state.focus; syncInboxUrl(); renderInbox({ focus: true }); return; }
    if (key === "s") { event.preventDefault(); performDecision("saved", "Saved"); return; }
    if (key === "x") { event.preventDefault(); performDecision("archived", "Dismissed"); return; }
    if (key === "q") {
      event.preventDefault();
      if (state.selectedKeys.size) { queueSelection(); return; } // same eligibility split as the bar
      const job = state.jobs.find((candidate) => candidate.dedupe_key === state.selectedKey);
      if (jobHasActiveBlocker(job)) { showSnackbar("Override the eligibility verdict before queueing."); return; }
      performDecision("queued", "Queued"); return;
    }
    if (key === "a") {
      const job = state.jobs.find((candidate) => candidate.dedupe_key === state.selectedKey);
      if (jobHasActiveBlocker(job)) { event.preventDefault(); showSnackbar("Override the eligibility verdict before applying."); return; }
      if (job && applicationUrl(job)) { event.preventDefault(); openInNewTab(applicationUrl(job)); performDecision("applying", "Opened"); }
      return;
    }
  }
  if (key === "g") { goChordUntil = now + 1000; return; }
  if (now <= goChordUntil) {
    const routes = { i: "/inbox", q: "/queue", t: "/tracker", c: "/companies", p: "/profile" };
    goChordUntil = 0;
    if (routes[key]) { event.preventDefault(); navigate(routes[key]); }
  }
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-refresh-quick-fill-access]")) {
    loadInbox().then(() => showSnackbar(state.quickFillEnabled ? "Quick-fill is ready." : state.error || "Quick-fill is not enabled for this session."));
    return;
  }
  const copyMenu = event.target.closest("[data-copy-menu]");
  if (copyMenu) { toggleMenu(copyMenu, copyMenuItems(), { label: "Copy jobs" }); return; }
  const sortMenu = event.target.closest("[data-sort-menu]");
  if (sortMenu) { toggleMenu(sortMenu, sortMenuItems(), { label: "Sort jobs" }); return; }
  if (event.target.closest("[data-copy-selected]")) {
    copyInboxJobs(filteredJobs().filter((job) => state.selectedKeys.has(job.dedupe_key)), { finishSelection: true }); return;
  }
  if (event.target.closest("[data-cancel-copy-selection]")) {
    state.copySelectionMode = false; state.selectedKeys.clear(); renderInbox(); return;
  }
  if (event.target.closest("[data-open-capture]")) { openCapture(); return; }
  if (event.target.closest("[data-close-capture]")) { captureDialog.close(); return; }
  const route = event.target.closest("[data-route]");
  if (route instanceof HTMLAnchorElement) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(route.href); return;
  }
  const trackerView = event.target.closest("[data-tracker-view]");
  if (trackerView) {
    const view = trackerView.dataset.trackerView;
    if (view !== state.trackerView) { state.trackerView = view; syncTrackerUrl(); renderTracker(); }
    document.querySelector(`[data-tracker-view="${view}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest("[data-tracker-search]")) {
    const open = !(state.trackerSearchOpen || state.trackerQuery);
    state.trackerSearchOpen = open;
    if (!open && state.trackerQuery) { state.trackerQuery = ""; syncTrackerUrl({ replace: true }); }
    renderTracker();
    document.querySelector(open ? "#tracker-search" : "[data-tracker-search]")?.focus();
    return;
  }
  const trackerFilter = event.target.closest("[data-tracker-filter]");
  if (trackerFilter) { toggleMenu(trackerFilter, trackerFilterItems(), { label: "Filter" }); return; }
  const trackerSortMenu = event.target.closest("[data-tracker-sort-menu]");
  if (trackerSortMenu) { toggleMenu(trackerSortMenu, trackerSortItems(), { label: "Sort" }); return; }
  const trackerDisplayButton = event.target.closest("[data-tracker-display]");
  if (trackerDisplayButton) { toggleDisplayPanel(trackerDisplayButton, event.detail === 0); return; }
  if (event.target.closest("[data-tracker-clear]")) {
    state.trackerStatus = "all"; state.trackerQuery = ""; state.trackerSearchOpen = false;
    syncTrackerUrl(); renderTracker({ focus: true }); return;
  }
  const trackerFold = event.target.closest("[data-tracker-fold]");
  if (trackerFold) { toggleFold(trackerFold.dataset.trackerFold); return; }
  const trackerWeek = event.target.closest("[data-tracker-week]");
  if (trackerWeek) { state.trackerWeeks.set(trackerWeek.dataset.trackerWeek, trackerWeek.getAttribute("aria-expanded") !== "true"); renderTracker(); return; }
  const calendarDay = event.target.closest("[data-calendar-day]");
  if (calendarDay) { state.calendarDay = Number(calendarDay.dataset.calendarDay); renderTracker(); return; }
  if (event.target.closest("[data-calendar-more]")) { state.calendarAllDayOpen = !state.calendarAllDayOpen; renderTracker(); return; }
  const trackerStack = event.target.closest("[data-tracker-stack]");
  if (trackerStack) {
    const id = trackerStack.dataset.trackerStack;
    if (!state.trackerStacks.delete(id)) state.trackerStacks.add(id);
    renderTracker(); return;
  }
  const reminderDone = event.target.closest("[data-reminder-done]");
  if (reminderDone) { completeReminder(reminderDone.dataset.reminderDone); return; }
  const reminderSnooze = event.target.closest("[data-reminder-snooze]");
  if (reminderSnooze) {
    const reminder = reminderById(reminderSnooze.dataset.reminderSnooze);
    if (reminder) toggleMenu(reminderSnooze, snoozeItems(reminder), { label: "Snooze" });
    return;
  }
  const agendaAdd = event.target.closest("[data-agenda-add]");
  if (agendaAdd) { toggleMenu(agendaAdd, agendaAddItems(), { label: "Add" }); return; }
  const calendarStep = event.target.closest("[data-calendar-step]");
  if (calendarStep) { stepCalendar(Number(calendarStep.dataset.calendarStep)); return; }
  if (event.target.closest("[data-calendar-today]")) { stepCalendar(0); return; }
  if (event.target.closest("[data-export-tracker]")) { exportTrackerCsv(); return; }
  if (event.target.closest("[data-retry-tracker]")) { state.trackerData = null; state.trackerError = ""; loadTrackerData(); return; }
  if (event.target.closest("[data-retry-companies]")) { state.companiesData = null; state.companiesError = ""; loadCompanies(); return; }
  const addCompanyButton = event.target.closest("[data-add-company]");
  if (addCompanyButton) { addCompany(addCompanyButton); return; }
  const addLinkButton = event.target.closest("[data-add-company-link]");
  if (addLinkButton) { addCompanyLink(addLinkButton); return; }
  if (event.target.closest("[data-restore-company]") && state.companiesData?.company) { setCompanyHidden({ company: state.companiesData.company, detail: true }, false); return; }
  if (event.target.closest("[data-clear-company-filters]")) {
    state.companyQuery = ""; state.companyShow = "all"; state.companySearchOpen = false; syncCompaniesUrl(); renderCompanies();
    document.querySelector('[data-company-show="all"]')?.focus(); return;
  }
  const companyShowTab = event.target.closest("[data-company-show]");
  if (companyShowTab) { showCompanies(companyShowTab.dataset.companyShow); return; }
  if (event.target.closest("[data-company-search]")) {
    const open = !(state.companySearchOpen || state.companyQuery);
    state.companySearchOpen = open;
    if (!open && state.companyQuery) { state.companyQuery = ""; syncCompaniesUrl(); }
    renderCompanies();
    document.querySelector(open ? "#company-search" : "[data-company-search]")?.focus();
    return;
  }
  const companyFilterButton = event.target.closest("[data-company-filter]");
  if (companyFilterButton) { toggleMenu(companyFilterButton, companyFilterItems(), { label: "Filter" }); return; }
  const companySortButton = event.target.closest("[data-company-sort]");
  if (companySortButton) { toggleMenu(companySortButton, companySortItems(), { label: "Sort" }); return; }
  const companyMoreButton = event.target.closest("[data-company-more]");
  if (companyMoreButton) { toggleMenu(companyMoreButton, companyMoreItems(), { label: "Companies" }); return; }
  if (event.target.closest("[data-import-linkedin]")) { document.querySelector("#linkedin-csv")?.click(); return; }
  const companyGroup = event.target.closest("[data-company-group]");
  if (companyGroup) {
    // no rerender, a note may be mid save
    const open = companyGroup.getAttribute("aria-expanded") !== "true";
    if (open) state.companyFolds.delete(companyGroup.dataset.companyGroup);
    else state.companyFolds.add(companyGroup.dataset.companyGroup);
    companyGroup.setAttribute("aria-expanded", String(open));
    companyGroup.closest(".company-group").querySelector(".company-jobs").hidden = !open;
    return;
  }
  if (event.target.closest("[data-timeline-more]")) {
    state.companyTimelineAll = !state.companyTimelineAll;
    refreshCompanyTimeline();
    document.querySelector("[data-timeline-more]")?.focus();
    return;
  }
  if (event.target.closest("[data-company-hide]") && state.companiesData?.company) {
    const company = state.companiesData.company;
    setCompanyHidden({ company, detail: true }, !company.hidden);
    return;
  }
  if (event.target.closest("[data-retry-rules]")) { state.rules = null; state.rulesError = ""; loadRules(); return; }
  const undoRule = event.target.closest("[data-undo-rule-action]");
  if (undoRule) { undoRuleAction(Number(undoRule.dataset.undoRuleAction)); return; }
  const startSession = event.target.closest("[data-start-session]");
  if (startSession && startSession.getAttribute("aria-disabled") !== "true") { startApplySession(); return; }
  const queueApply = event.target.closest("[data-queue-apply]");
  if (queueApply) { applyNow(queueApply.dataset.queueApply); return; }
  const queueApplied = event.target.closest("[data-queue-applied]");
  if (queueApplied) { setTrackerStatus(queueApplied.dataset.queueApplied, "applied"); return; }
  const queueRemove = event.target.closest("[data-queue-remove]");
  if (queueRemove) { removeFromQueue(queueRemove.dataset.queueRemove); return; }
  const queueOut = event.target.closest("[data-queue-out], [data-saved-out]");
  if (queueOut) { backToInbox(queueOut.dataset.queueOut || queueOut.dataset.savedOut); return; }
  if (event.target.closest("[data-session-retry-check]")) {
    if (state.applySession) {
      state.applySession.checkError = "";
      verifySessionJob(state.applySession.keys[state.applySession.index]);
      renderApplySession();
    }
    return;
  }
  if (event.target.closest("[data-session-apply]")) { openSessionApplication(); return; }
  if (event.target.closest("[data-session-applied]")) { markSessionApplied(); return; }
  if (event.target.closest("[data-session-not-yet]")) { if (state.applySession) state.applySession.awaitingReturn = ""; renderApplySession({ focus: true }); return; }
  if (event.target.closest("[data-session-skip]")) { advanceApplySession(); return; }
  if (event.target.closest("[data-session-previous]")) { stepApplySession(-1); return; }
  if (event.target.closest("[data-session-next]")) { stepApplySession(1); return; }
  if (event.target.closest("[data-session-reload]")) { state.sessionLoad = ""; renderApplySession({ focus: true }); return; }
  if (event.target.closest("[data-session-end]")) { endApplySession(); return; }
  if (event.target.closest("[data-session-save-later]")) { saveSessionJobForLater(); return; }
  if (event.target.closest("[data-session-remove]")) { removeSessionJob(); return; }
  if (event.target.closest("[data-session-closed]")) { closeSessionPosting(); return; }
  const sessionMore = event.target.closest("[data-session-more]");
  if (sessionMore) { toggleMenu(sessionMore, sessionMoreItems(), { label: "More for this job" }); return; }
  const savedQueue = event.target.closest("[data-saved-queue]");
  if (savedQueue) { queueSavedJob(savedQueue.dataset.savedQueue); return; }
  const row = event.target.closest(".job-row[data-job-key]");
  if (row) { handleRowSelection(row, event); return; }
  const companyRole = event.target.closest(".company-role[data-job-key]");
  if (companyRole) { selectJob(companyRole.dataset.jobKey); return; }
  const overrideButton = event.target.closest("[data-override-eligibility]");
  if (overrideButton) { overrideEligibility(state.selectedKey, overrideButton); return; }
  if (event.target.closest("[data-revoke-override]")) { revokeOverride(); return; }
  const markApplied = event.target.closest("[data-mark-applied]");
  if (markApplied) { setTrackerStatus(markApplied.dataset.markApplied, "applied"); return; }
  const moveToQueue = event.target.closest("[data-move-to-queue]");
  if (moveToQueue) { setTrackerStatus(moveToQueue.dataset.moveToQueue, "queued"); return; }
  if (event.target.closest("[data-open-posting]")) {
    const job = currentJob();
    if (job && applicationUrl(job)) openInNewTab(applicationUrl(job));
    return;
  }
  const statusAction = event.target.closest("[data-status-action]");
  if (statusAction && statusAction.getAttribute("aria-disabled") !== "true") { performDecision(statusAction.dataset.statusAction, DECISION_LABELS[statusAction.dataset.statusAction] || "Updated"); return; }
  const apply = event.target.closest("[data-apply-now]");
  if (apply && apply.getAttribute("aria-disabled") !== "true") {
    const job = state.jobs.find((candidate) => candidate.dedupe_key === state.selectedKey);
    if (job && applicationUrl(job)) { openInNewTab(applicationUrl(job)); performDecision("applying", "Opened"); }
    return;
  }
  const stackBox = event.target.closest("[data-stack-select]");
  if (stackBox) { selectStack(stackBox.dataset.stackSelect); return; }
  const rowBox = event.target.closest("[data-row-select]");
  if (rowBox) { pickRow(rowBox.dataset.rowSelect, rowBox.value, event, true); return; }
  const allBox = event.target.closest("[data-row-select-all]");
  if (allBox) { if (allBox.checked) selectAllRows(allBox.dataset.rowSelectAll); else clearRows(allBox.dataset.rowSelectAll); return; }
  const pickable = event.target.closest(".queue-card[data-queue-key], .tracker-row[data-tracker-key], .board-card[data-tracker-key]");
  if (pickable && !event.target.closest(rowControls) && !window.getSelection()?.toString()) {
    pickRow(pickable.matches(".queue-card") ? "queue" : "tracker", pickable.dataset.queueKey || pickable.dataset.trackerKey, event, false);
    return;
  }
  const bulk = event.target.closest("[data-bulk]");
  if (bulk) { runBulk(bulk.dataset.bulk, bulk); return; }
  const bulkMore = event.target.closest("[data-bulk-more]");
  if (bulkMore) { toggleMenu(bulkMore, bulkMoreItems(bulkMore.closest(".bulk-bar"), bulkMore), { label: "More bulk actions" }); return; }
  const addTagButton = event.target.closest("[data-add-tag]");
  if (addTagButton && state.selectedKey) { addTag([state.selectedKey], addTagButton); return; }
  const clearSelection = event.target.closest("[data-clear-selection]");
  if (clearSelection) {
    if (clearSelection.dataset.clearSelection === "inbox") clearInboxSelection(); else clearRows(clearSelection.dataset.clearSelection);
    return;
  }
  const tab = event.target.closest("[data-status-tab]");
  if (tab) { state.status = tab.dataset.statusTab; state.scrollTop = 0; state.selectedKeys.clear(); syncInboxUrl(); renderInbox(); return; }
  if (event.target.closest("[data-open-filters]")) { openFilters(event.target.closest("[data-open-filters]")); return; }
  const chip = event.target.closest("[data-clear-filter]");
  if (chip) {
    if (chip.dataset.clearFilter === "query") state.query = "";
    if (chip.dataset.clearFilter === "source") state.source = "";
    if (chip.dataset.clearFilter === "remote") state.remote = false;
    if (chip.dataset.clearFilter === "tag") state.tag = "";
    syncInboxUrl(); renderInbox(); return;
  }
  if (event.target.closest("[data-clear-all-filters]")) { clearAllFilters(); return; }
  const savedView = event.target.closest("[data-saved-view]");
  if (savedView) { applySavedView(Number(savedView.dataset.savedView)); return; }
  if (event.target.closest("[data-exit-focus]")) { state.focus = false; syncInboxUrl(); renderInbox({ focus: true }); return; }
  if (event.target.closest("[data-back-to-list]")) { state.focus = false; navigate(inboxUrl("")); return; }
  if (event.target.closest("[data-retry-jobs]")) { state.loaded = false; state.error = ""; renderInbox(); loadInbox(); return; }
  if (event.target.closest("[data-retry-description]")) { state.descriptions.delete(state.selectedKey); loadDescription(state.selectedKey, { force: true }); renderSelectedJob(); return; }
  if (event.target.closest("[data-save-manual-description]")) { saveManualDescription(); return; }
  const editButton = event.target.closest("[data-edit-posting]");
  if (editButton) {
    const field = editButton.dataset.editPosting;
    if (editButton.getAttribute("aria-disabled") !== "true") editPosting(state.selectedKey, { trigger: editButton, focus: field, focusBack: () => document.querySelector(`[data-edit-posting="${field}"]`)?.focus() });
    return;
  }
  if (event.target.closest("[data-dismiss-overview]") && state.selectedKey) { setOverviewDismissed(state.selectedKey, true); return; }
  if (event.target.closest("[data-restore-overview]") && state.selectedKey) { setOverviewDismissed(state.selectedKey, false); return; }
  if (event.target.closest("[data-regenerate-overview]") && state.selectedKey) { regenerateOverview(state.selectedKey); return; }
  const dismissActivity = event.target.closest("[data-dismiss-activity]");
  if (dismissActivity) {
    const entry = state.trackerData?.history?.find((item) => String(item.id) === dismissActivity.dataset.dismissActivity);
    const order = [...document.querySelectorAll(".activity-timeline [data-activity-id]")].map((row) => row.dataset.activityId);
    if (entry) setActivityDismissed(entry, true, { order });
    return;
  }
  if (event.target.closest("[data-retry-overview]")) { loadOverview(state.selectedKey, { force: true }); return; }
  if (event.target.closest("[data-generate-overview]")) { loadOverview(state.selectedKey); if (routeRoot() === "inbox") renderSelectedJob(); else if (window.location.pathname.startsWith("/queue/session/")) renderApplySession(); return; }
  if (event.target.closest("[data-open-command]")) { openCommand(event.target.closest("[data-open-command]")); return; }
  if (event.target.closest("[data-quick-fill-toggle]")) { state.quickFillOpen ? closeQuickFill() : openQuickFill(); return; }
  const close = event.target.closest("[data-close-dialog]");
  if (close) { close.closest("dialog")?.close(); return; }
  const command = event.target.closest("[data-command]");
  if (command) runCommand(command.dataset.command);
});

function boardStatusOf(list) {
  return list.closest("[data-board-status]").dataset.boardStatus;
}

function boardApplication(item) {
  return state.trackerData?.applications?.find((job) => job.dedupe_key === item.dataset.trackerKey);
}

// a column hop shouldnt force manual
function boardSlot({ list, item, origin }) {
  const job = boardApplication(item);
  if (!job || list === origin?.list) return origin?.index ?? 0;
  const lane = list.closest(".board-lane");
  // date lanes place by date anyway
  if (lane?.dataset.sorted !== "order") return 0;
  return sortedInsertIndex(trackerApplications().filter((app) => trackerLane(app) === lane.dataset.lane), job, boardStatusOf(list), state.trackerSort);
}

// one list per lane, the lifted card keeps its own
function boardDropLists() {
  const lifted = document.querySelector(".board-card.is-lifted");
  const pointer = lifted?.style.position === "fixed";
  return [...document.querySelectorAll(".tracker-board > .board-lane")].flatMap((lane) => {
    if (lifted && lane.contains(lifted)) return [lifted.parentElement];
    // no reply is worked out, not set
    if (lane.dataset.lane === "no_reply") return [];
    if (lane.classList.contains("is-folded") && !pointer) return [];
    const list = lane.querySelector(".board-list:not([hidden])") || (pointer ? lane.querySelector(".board-list") : null);
    return list ? [list] : [];
  });
}

const laneName = (list) => LANE_LABELS[list.closest(".board-lane")?.dataset.lane] || "";

async function putBoardOrder(status, keys) {
  const response = await secureWrite("/api/v1/tracker/board-order", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ status, dedupe_keys: keys }),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "The board order could not be saved.");
}

// card status may still be old
function applyBoardOrder(status, keys) {
  const positions = new Map(keys.map((key, index) => [key, index]));
  for (const app of state.trackerData?.applications || []) {
    if (positions.has(app.dedupe_key)) app.board_position = positions.get(app.dedupe_key);
    else if (app.status === status) app.board_position = null;
  }
}

const boardSavers = new Map();

function boardSaver(status) {
  if (!boardSavers.has(status)) boardSavers.set(status, createOrderSaver({
    send: (keys) => putBoardOrder(status, keys),
    onLanded: trackerWriteLanded,
    // other clients may have moved cards
    onRevert: () => loadTrackerData({ background: true }),
  }));
  return boardSavers.get(status);
}

const boardOrderError = (error) => `${error.message.replace(/\.?$/, ".")} Reloading the board.`; // server errors lack a stop

// a reload mustnt drop unsaved moves
function overlayUnsavedOrders() {
  const apps = state.trackerData?.applications || [];
  for (const [status, saver] of boardSavers) {
    if (!saver.unsaved) continue;
    const here = new Set(apps.filter((app) => app.status === status).map((app) => app.dedupe_key));
    saver.prune((key) => here.has(key));
    applyBoardOrder(status, saver.unsaved);
  }
}

// every write queues behind its column
function saveBoardOrder(status, keys, confirmed) {
  const saver = boardSaver(status);
  if (!saver.busy) saver.reset(confirmed);
  return saver.save(keys);
}

async function saveBoardOrders(writes, confirmed) {
  const errors = (await Promise.all(writes.map(({ status, keys }) => saveBoardOrder(status, keys, confirmed.get(status) || [])))).filter(Boolean);
  if (errors.length) throw errors[0];
}

function renderBoardMove(animate) {
  if (routeRoot() !== "tracker") return;
  if (animate) flipKeyed(".board-card[data-tracker-key]", (card) => card.dataset.trackerKey, () => renderTracker());
  else renderTracker();
}

// dont switch sorts needlessly
function placeOnBoard(key, status, visible, index, { animate = true } = {}) {
  const apps = state.trackerData?.applications || [];
  const job = apps.find((app) => app.dedupe_key === key);
  if (!job || state.statusSaving.has(key)) return;
  const from = job.status;
  const previousSort = state.trackerSort;
  const base = columnKeys(apps, status, previousSort);
  const order = placeKey(base, visible, key, index);
  if (from === status && order.every((item, at) => item === base[at])) return;
  const columns = [...new Set([from, status])].filter((column) => boardStatuses.includes(column));
  const before = new Map(columns.map((column) => [column, positionedKeys(apps, column)]));
  const undoOrders = boardUndoOrders(apps, key, from, status, previousSort);
  const restore = (writes) => {
    if (state.trackerSort !== previousSort) { state.trackerSort = previousSort; syncTrackerUrl(); }
    [...writes].reverse().forEach(({ status: column, keys }) => applyBoardOrder(column, keys)); // null the card before placing it
  };
  const exactly = [...before].map(([column, keys]) => ({ status: column, keys }));
  const undo = () => {
    const current = new Map(columns.map((column) => [column, positionedKeys(apps, column)]));
    restore(undoOrders);
    return setTrackerStatus(key, from, { offerUndo: false, fallback: job, afterSave: () => saveBoardOrders(undoOrders, current) });
  };
  if (from !== status) {
    const natural = base.toSpliced(sortedInsertIndex(apps.filter((app) => app.status === status), job, status, previousSort), 0, key);
    if (order.every((item, at) => item === natural[at])) { setTrackerStatus(key, status, { undo, undoKeys: [key] }); return; }
  }
  // the origin would reshuffle under manual
  const fromOrder = from !== status && boardStatuses.includes(from) ? columnKeys(apps, from, previousSort).filter((item) => item !== key) : null;
  const writes = [{ status, keys: order }, ...(fromOrder ? [{ status: from, keys: fromOrder }] : [])];
  const touched = [...new Set([...order, ...(fromOrder || [])])];
  writes.forEach(({ status: column, keys }) => applyBoardOrder(column, keys));
  if (previousSort !== "manual") { state.trackerSort = "manual"; syncTrackerUrl(); }
  if (from === status) {
    const saved = saveBoardOrder(status, order, before.get(status));
    renderBoardMove(animate);
    const shown = trackerApplications().filter((app) => trackerLane(app) === trackerLane(job)).map((app) => app.dedupe_key);
    offerMoveSnackbar(moveAnnouncement(shown.indexOf(key), shown.length), "board-move", { message: "Board move", keys: touched, run: () => {
      restore(exactly);
      saveBoardOrder(status, before.get(status), order).then((error) => showSnackbar(error ? boardOrderError(error) : "Board move undone."));
      renderBoardMove(true);
    } }, saved);
    saved.then((error) => { if (error) showSnackbar(boardOrderError(error)); });
    return;
  }
  setTrackerStatus(key, status, { afterSave: () => saveBoardOrders(writes, before), onFail: () => restore(exactly), undoKeys: touched, undo });
}

function dropOnBoard({ key, to, keyboard }) {
  const lane = to.list.closest(".board-lane");
  const status = boardStatusOf(to.list);
  if (lane.dataset.sorted !== "order") {
    // a date lane only takes the status
    const job = state.trackerData?.applications?.find((app) => app.dedupe_key === key);
    if (job && job.status !== status) setTrackerStatus(key, status);
    else renderTracker();
  } else {
    const visible = [...to.list.querySelectorAll(":scope > .board-card[data-tracker-key]")].map((card) => card.dataset.trackerKey);
    placeOnBoard(key, status, visible, visible.indexOf(key), { animate: Boolean(keyboard) });
  }
  return document.querySelector(`.board-card[data-tracker-key="${CSS.escape(key)}"]`);
}

function moveOnBoard(c, index) {
  placeOnBoard(c.key, c.job.status, c.column, index);
}

bindDrag({
  handle: ".queue-drag-handle", item: ".queue-card[data-queue-key]",
  lists: () => [...document.querySelectorAll(".queue-list")],
  key: (item) => item.dataset.queueKey,
  drop: ({ key, to }) => reorderQueue(key, to.index),
  announce,
  lifted: (at) => liftAnnouncement(at.index, at.count),
  moved: (at) => moveAnnouncement(at.index, at.count),
  dropped: (at) => `Dropped, position ${at.index + 1} of ${at.count}.`,
  cancelled: (at) => cancelAnnouncement(at.index, at.count),
});

bindDrag({
  handle: ".saved-view-handle", item: ".saved-view-wrap[data-saved-view-id]", axis: "x",
  lists: () => [...document.querySelectorAll(".saved-view-list")],
  key: (item) => item.dataset.savedViewId,
  find: (key) => document.querySelector(`.saved-view-wrap[data-saved-view-id="${CSS.escape(key)}"]`),
  drop: ({ key, to, keyboard }) => {
    const view = state.savedViews.find((item) => String(item.id) === key);
    if (view) moveSavedView(view, to.index, { role: keyboard ? ".saved-view-handle" : "button[data-menu-trigger]" });
    return document.querySelector(`.saved-view-wrap[data-saved-view-id="${CSS.escape(key)}"]`);
  },
  announce,
  lifted: (at) => `Picked up, position ${at.index + 1} of ${at.count}. Use the left and right arrow keys to move, Space to drop, Escape to cancel.`,
  moved: (at) => moveAnnouncement(at.index, at.count),
  dropped: (at) => `Dropped, position ${at.index + 1} of ${at.count}.`,
  cancelled: (at) => cancelAnnouncement(at.index, at.count),
});

function bindProfileDrag(doc) {
  bindDrag({
    doc, handle: ".profile-drag-handle", item: ".profile-item[data-profile-ref]",
    // only the lifted items own list
    lists: () => { const list = doc.querySelector(".profile-item.is-lifted")?.parentElement; return list ? [list] : []; },
    key: (item) => item.dataset.profileRef,
    find: (key) => doc.querySelector(`.profile-item[data-profile-ref="${CSS.escape(key)}"]`),
    drop: dropProfileItem,
    announce,
    lifted: (at) => liftAnnouncement(at.index, at.count),
    moved: (at) => moveAnnouncement(at.index, at.count),
    dropped: (at) => `Dropped, position ${at.index + 1} of ${at.count}.`,
    cancelled: (at) => cancelAnnouncement(at.index, at.count),
  });
}

bindProfileDrag(document);

bindDrag({
  handle: ".board-drag-handle", item: ".board-card[data-tracker-key]",
  lists: boardDropLists,
  zone: (list) => list.closest(".board-lane"),
  key: (item) => item.dataset.trackerKey,
  find: (key) => document.querySelector(`.board-card[data-tracker-key="${CSS.escape(key)}"]`),
  keyboardSlot: boardSlot,
  drop: dropOnBoard,
  announce,
  lifted: (at) => `Picked up, ${laneName(at.list)}, position ${at.index + 1} of ${at.count}. Use the arrow keys to move, Space to drop, Escape to cancel.`,
  moved: (at) => `${laneName(at.list)}, position ${at.index + 1} of ${at.count}.`,
  dropped: (at) => `Dropped, still ${laneName(at.list)}, position ${at.index + 1} of ${at.count}.`,
  cancelled: (at) => `Move cancelled, back in ${laneName(at.list)}.`,
});

function searchInbox(value) {
  if (routeRoot() !== "inbox") return;
  state.query = value;
  state.scrollTop = 0;
  syncInboxUrl({ replace: true });
  searchTimer.schedule(value);
}

document.addEventListener("compositionend", (event) => {
  if (event.target.id === "job-search") searchInbox(event.target.value);
});

document.addEventListener("input", (event) => {
  if (event.target.id === "job-search") {
    if (!event.isComposing) searchInbox(event.target.value);
  } else if (event.target.id === "job-notes") {
    const key = state.selectedKey;
    const value = event.target.value;
    clearTimeout(state.notesTimer); document.querySelector("#notes-state").textContent = "Unsaved changes";
    state.notesDraft = { key, value };
    state.notesTimer = setTimeout(() => { state.notesDraft = null; queueNotes(key, value); }, 600);
  } else if (event.target.id === "manual-description-text") {
    state.manualDescriptionDrafts.set(state.selectedKey, event.target.value);
  } else if (event.target.id === "tracker-search") {
    state.trackerQuery = event.target.value; syncTrackerUrl({ replace: true }); renderTracker();
    const search = document.querySelector("#tracker-search"); search?.focus(); search?.setSelectionRange(state.trackerQuery.length, state.trackerQuery.length);
  } else if (event.target.id === "company-search") {
    state.companyQuery = event.target.value; syncCompaniesUrl(); renderCompanyResults();
  } else if (event.target.id === "company-note") {
    const { key, name: company } = state.companiesData?.company || {};
    const body = event.target.value;
    if (document.querySelector("#company-note-state")) document.querySelector("#company-note-state").textContent = "";
    clearTimeout(state.companyNoteTimer);
    state.companyNoteDraft = { key, body };
    state.companyNoteLocal = { key, body };
    state.companyNoteTimer = setTimeout(() => { state.companyNoteDraft = null; queueCompanyNote(key, company, body); }, 600);
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches("[data-job-status-select]")) setTrackerStatus(event.target.dataset.jobStatusSelect, event.target.value);
  else if (event.target.id === "linkedin-csv") { const file = event.target.files?.[0]; event.target.value = ""; importConnections(file); }
  else if (event.target.matches("[data-rule-toggle]")) toggleRule(Number(event.target.dataset.ruleToggle), event.target.checked);
  else if (event.target.matches("#edit-dialog select[name='kind']")) {
    const help = document.querySelector("#edit-value-help");
    if (help) help.textContent = ruleValueHelp(event.target.value);
  }
});

document.addEventListener("load", (event) => {
  if (event.target instanceof HTMLImageElement && event.target.closest(".job-logo, .detail-company-logo, .company-monogram")) {
    const logo = event.target.parentElement;
    if (!event.target.naturalWidth) return;
    shownLogos.add(event.target.getAttribute("src"));
    logo.classList.add("has-logo");
    if (logo.hasAttribute("data-logo-light")) logo.classList.add("logo-needs-light");
    sampleLogoTint(event.target);
  }
}, true);

document.addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement && event.target.closest(".job-logo, .detail-company-logo, .company-monogram")) {
    event.target.hidden = true;
    shownLogos.delete(event.target.getAttribute("src"));
    event.target.parentElement.classList.remove("has-logo", "logo-needs-light");
  }
}, true);

// starts one undoable edit
document.addEventListener("focusin", (event) => {
  if (event.target.id === "job-notes") {
    const key = event.target.closest("[data-job-key]")?.dataset.jobKey;
    const job = key && state.jobs.find((candidate) => candidate.dedupe_key === key);
    if (job) textSessions.begin(`notes:${key}`, job.notes || "");
  } else if (event.target.id === "company-note") {
    const company = state.companiesData?.company;
    if (company?.key) textSessions.begin(`company-note:${company.key}`, company.note?.body || "");
  }
});

document.addEventListener("focusout", (event) => {
  if (event.target.matches("[data-next-step]")) saveTrackerNextStep(event.target.dataset.nextStep, event.target.value, event.target);
  else if (event.target.id === "job-notes") {
    const key = event.target.closest("[data-job-key]")?.dataset.jobKey;
    if (key) settleNotes(key);
  } else if (event.target.id === "company-note") {
    const company = state.companiesData?.company;
    if (company?.key) settleCompanyNote(company.key, company.name);
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "capture-form") { event.preventDefault(); submitCapture(); }
  if (event.target.id === "edit-form") { event.preventDefault(); submitEditor(); }
  if (event.target.id === "contact-form") { event.preventDefault(); submitContact(event.target); }
});

document.addEventListener("paste", (event) => {
  if (routeRoot() !== "inbox" || captureDialog.open) return;
  if (isTextEntry(event.target)) return;
  const pasted = event.clipboardData?.getData("text/plain")?.trim() || "";
  if (!/^https:\/\/\S+$/i.test(pasted)) return;
  event.preventDefault();
  openCapture(pasted);
});

filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(filterForm);
  state.source = String(data.get("source") || ""); state.remote = remoteFilter.checked; state.tag = String(data.get("tag") || ""); state.scrollTop = 0; filterDialog.close(); syncInboxUrl(); renderInbox();
});

document.querySelector("#clear-filters").addEventListener("click", () => { state.source = ""; state.remote = false; state.tag = ""; sourceOptions.querySelector('input[value=""]')?.click(); tagOptionsList.querySelector('input[value=""]')?.click(); remoteFilter.checked = false; });
document.querySelector("#save-view-button").addEventListener("click", saveCurrentView);
commandInput.addEventListener("input", () => { commandSelection = 0; renderCommands(); });
commandInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") { event.preventDefault(); commandSelection = Math.min(commandMatches.length - 1, commandSelection + 1); renderCommands(); }
  else if (event.key === "ArrowUp") { event.preventDefault(); commandSelection = Math.max(0, commandSelection - 1); renderCommands(); }
  else if (event.key === "Enter" && commandMatches[commandSelection]) { event.preventDefault(); runCommand(commandMatches[commandSelection].id); }
});

confirmDialog.querySelector("[data-confirm-cancel]").addEventListener("click", () => confirmDialog.close());
for (const button of editDialog.querySelectorAll("[data-edit-cancel]")) button.addEventListener("click", cancelEditor);
// escape asks before dropping edits
editDialog.addEventListener("cancel", (event) => { event.preventDefault(); cancelEditor(); });
editDialog.addEventListener("click", (event) => {
  if (event.target !== editDialog) return;
  const bounds = editDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) cancelEditor();
});
confirmDialog.querySelector("[data-confirm-accept]").addEventListener("click", () => confirmDialog.close("confirm"));
confirmDialog.addEventListener("close", () => {
  const resolve = confirmResolve;
  confirmResolve = null;
  resolve?.(confirmDialog.returnValue === "confirm");
});

for (const dialog of [commandDialog, filterDialog, captureDialog, confirmDialog]) {
  dialog.addEventListener("close", restoreDialogTrigger);
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

bindQuickFillSurface(quickFillSheet);
bindObjectMenus(resolveObjectMenu);

window.addEventListener("popstate", (event) => { state.scrollTop = Number(event.state?.inboxScroll) || 0; renderRoute({ focus: true }); });
window.addEventListener("resize", () => { if (filterDialog.open) filterDialog.close(); if (routeRoot() === "inbox") renderVirtualRows(); });
document.addEventListener("keydown", handleGlobalKeydown);
document.addEventListener("visibilitychange", () => {
  holdSnackbar("hidden", document.hidden);
  if (!document.hidden) showSubmissionPrompt();
});
window.addEventListener("focus", () => { showSubmissionPrompt(); refreshApplySession(); });
window.addEventListener("focus", () => holdSnackbar("blur", false));
window.addEventListener("blur", () => holdSnackbar("blur", true));
async function resumeFromIdle() {
  if (document.hidden || !navigator.onLine) return;
  try {
    await refreshSession();
    clearTimeout(sessionRetryTimer);
    sessionRetryTimer = null;
    if (state.error || !state.loaded || Date.now() - inboxLoadedAt > 15 * 60 * 1000) await loadInbox();
    if (routeRoot() === "tracker" && state.trackerError) await loadTrackerData({ background: true });
  } catch (error) {
    if (!sessionRetryTimer) {
      sessionRetryTimer = setTimeout(() => { sessionRetryTimer = null; resumeFromIdle(); }, 15000);
    }
    if (Date.now() - lastNetworkNoticeAt > 60000) {
      showSnackbar(error instanceof Error ? error.message : "Connection interrupted. Retrying shortly…");
      lastNetworkNoticeAt = Date.now();
    }
  }
}
document.addEventListener("visibilitychange", resumeFromIdle);
document.addEventListener("visibilitychange", refreshScanFooter);
window.addEventListener("focus", resumeFromIdle);
window.addEventListener("online", () => { updateOfflineState(); loadInbox(); });
window.addEventListener("offline", updateOfflineState);

history.scrollRestoration = "manual";
if (window.location.pathname === "/" || window.location.pathname === "/index.html") navigate(readStart(storedValue(START_KEY)), { replace: true }); else renderRoute();

const shareParams = new URLSearchParams(window.location.search);
const sharedUrl = shareParams.get("share_url") || shareParams.get("url") || (shareParams.get("text") || "").match(/https:\/\/\S+/)?.[0];
if (sharedUrl && routeRoot() === "inbox") {
  history.replaceState(history.state, "", inboxUrl());
  openCapture(sharedUrl, shareParams.get("title") || "");
}
const bookmarklet = document.querySelector("#capture-bookmarklet");
bookmarklet.href = `javascript:(()=>{window.open(${JSON.stringify(`${window.location.origin}/inbox?share_url=`)}+encodeURIComponent(location.href),'_blank')})()`;
bookmarklet.addEventListener("click", (event) => { event.preventDefault(); showSnackbar("Drag this link to your bookmarks bar."); });

updateOfflineState();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("/service-worker.js").catch(() => {});
}
