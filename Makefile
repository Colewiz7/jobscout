.PHONY: test test-pg audit-phase2 audit-phase3 audit-quick-fill-empty audit-phase4 audit-queue-prod audit-phase5 audit-phase6 audit-overview audit-responsive

PYTHON ?= .venv/bin/python

test:
	$(PYTHON) -m pytest -q
	node --test tests/test_highlights.mjs tests/test_copy_text.mjs tests/test_motion.mjs tests/test_theme.mjs tests/test_selection.mjs tests/test_shortcuts.mjs tests/test_menu_logic.mjs tests/test_undo_stack.mjs tests/test_drag_logic.mjs tests/test_profile_edit.mjs tests/test_save_queue.mjs tests/test_record_edit.mjs tests/test_company_edit.mjs tests/test_inbox_edit.mjs tests/test_apply_session.mjs tests/test_command_palette.mjs tests/test_counts.mjs tests/test_day_count.mjs tests/test_service_worker.mjs tests/test_search.mjs tests/test_scan_run.mjs tests/test_initials_tone.mjs tests/test_job_marks.mjs tests/test_notifications.mjs tests/test_tracker_board.mjs tests/test_settings.mjs tests/test_celebrate.mjs

test-pg:
	PYTHON="$(PYTHON)" ./scripts/test-pg.sh

audit-phase2:
	node scripts/audit-phase2.mjs

audit-phase3:
	JOBSCOUT_AUDIT_QUICK_FILL=true node scripts/audit-phase2.mjs

audit-quick-fill-empty:
	JOBSCOUT_AUDIT_EMPTY_QUICK_FILL=true node scripts/audit-phase2.mjs

audit-phase4:
	JOBSCOUT_AUDIT_QUICK_FILL=true JOBSCOUT_AUDIT_APPLY_SESSION=true node scripts/audit-phase2.mjs

audit-queue-prod:
	JOBSCOUT_AUDIT_APPLY_SESSION=true JOBSCOUT_AUDIT_SESSION_NO_PROFILE=true node scripts/audit-phase2.mjs

audit-phase5:
	JOBSCOUT_AUDIT_TRACKER=true node scripts/audit-phase2.mjs

audit-phase6:
	JOBSCOUT_AUDIT_ELIGIBILITY=true node scripts/audit-phase2.mjs

audit-overview:
	JOBSCOUT_AUDIT_OVERVIEW=true node scripts/audit-phase2.mjs

audit-responsive:
	JOBSCOUT_AUDIT_RESPONSIVE=true node scripts/audit-phase2.mjs
