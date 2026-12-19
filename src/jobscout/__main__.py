"""jobscout CLI: run | discover-boards | selftest."""
from __future__ import annotations

import argparse
import dataclasses
import datetime
import logging
import os
import sys

import psycopg
import yaml

from . import db as database
from . import discover as discovery
from . import filters, models, notify
from .config import Config
from .http import Fetcher
from .sources import boards as boards_source
from .sources import careerconnect, r2
from .sources import simplify

log = logging.getLogger("jobscout")


def _env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes"}


EXIT_MAIL = 6


def cmd_run(args) -> int:
    dsn = os.environ.get("DATABASE_URL")
    guard = None
    if dsn:
        try:
            guard = database.connect(dsn)
            if not database.try_scout_lock(guard):
                log.info("another scout run holds the lock; exiting without work")
                _record_skip(guard)
                _quiet_close(guard)
                return 0
        except psycopg.Error as error:
            # the run itself reports a dead database
            log.warning("could not take the run lock: %s", error)
    run_id = _record_start(guard)
    stats: dict[str, int] = {}
    code = 1
    try:
        code = _run_guarded(args, stats)
        return code
    finally:
        # an exception leaves code at 1
        _record_finish(guard, run_id, code, stats)
        _quiet_close(guard)


def _quiet_rollback(guard) -> None:
    # a dead connection must not raise
    try:
        guard.rollback()
    except Exception as error:
        log.warning("could not roll back the run record: %s", error)


def _quiet_close(guard) -> None:
    if guard is None:
        return
    try:
        guard.close()
    except Exception as error:
        log.warning("could not close the run lock: %s", error)


def _record_start(guard) -> int | None:
    if guard is None:
        return None
    trigger = "manual" if os.environ.get("JOBSCOUT_RUN_TRIGGER", "").strip() == "manual" else "scheduled"
    job_name = os.environ.get("JOBSCOUT_JOB_NAME") or None
    if trigger == "manual" and job_name is None:
        log.info("manual run without a job name; taking the oldest open reservation")
    try:
        return database.start_scout_run(guard, trigger, job_name)
    except Exception as error:
        _quiet_rollback(guard)
        log.warning("could not record the run start: %s", error)
        return None


def _record_skip(guard) -> None:
    # a manual scan must not look done
    if os.environ.get("JOBSCOUT_RUN_TRIGGER", "").strip() != "manual":
        return
    run_id = _record_start(guard)
    _record_finish(guard, run_id, 0, {}, note=database.SKIPPED_NOTE)


def _record_finish(guard, run_id, code, stats, note=None) -> None:
    if guard is None or run_id is None:
        return
    try:
        database.finish_scout_run(guard, run_id, code, stats.get("new_rows"), stats.get("notified"), note)
    except Exception as error:
        _quiet_rollback(guard)
        log.warning("could not record the run result: %s", error)


def _run_guarded(args, stats) -> int:
    settings = careerconnect.Settings.from_env()
    drains: list[careerconnect.DrainResult] = []
    code = _run(args, settings, drains, stats)
    # after the other sources
    problems = drains[0].problems(settings) if drains else []
    for line in problems:
        log.error("careerconnect: %s", line)
    if code == 0 and problems:
        return EXIT_MAIL
    return code


def _run(args, settings, drains, stats) -> int:
    config = Config.load(args.config)
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2

    with Fetcher() as fetcher:
        simplify_rows = simplify.fetch(fetcher)
        board_rows, fetched = boards_source.fetch(
            fetcher, config.boards, config.board_companies, config.workday_search_terms
        )

        # A source that parses to nothing where it used to have thousands of
        # rows is a format change, not an empty job market. Fail loudly rather
        # than quietly reporting "no new jobs" forever, which is exactly how a
        # broken scraper hides.
        for source, rows in simplify_rows.items():
            if not rows:
                log.error("%s parsed zero rows; refusing to treat that as empty", source)
                return 3

        matched_simplify, closed_keys = [], {}
        for source, rows in simplify_rows.items():
            closed_keys[source] = []
            for posting in rows:
                if not filters.keep(posting, config):
                    continue
                if posting.closed:
                    closed_keys[source].append(posting.fallback_key)
                else:
                    matched_simplify.append(posting)

        matched_boards = [p for p in board_rows if filters.keep(p, config)]

        # Workday's list view collapses a multi-site posting to "3 Locations"
        # and names none of them, so the location rule has nothing to read and
        # lets it through. Only the ones that survived everything else are
        # worth a detail request, which is a handful per run rather than one
        # per posting.
        resolved, rejected = 0, 0
        checked = []
        for posting in matched_boards:
            if posting.source != "workday" or not filters.location_is_collapsed(
                posting.location
            ):
                checked.append(posting)
                continue
            places = boards_source.workday_resolve_location(fetcher, posting)
            if places is None:
                # Unreadable detail is not evidence of being abroad; the title
                # guard already caught the obvious cases.
                checked.append(posting)
                continue
            resolved += 1
            posting = dataclasses.replace(posting, location=places)
            if filters.location_matches(places, config, posting.remote):
                checked.append(posting)
            else:
                rejected += 1
                log.info("%s: %r is not US, dropping", posting.company, places)
        if resolved:
            log.info("resolved %d collapsed locations, %d were not US", resolved, rejected)
        matched_boards = checked

        # unset means the source is off
        mail_bucket = r2.Bucket.from_env(client=None, get_timeout=settings.r2_timeout)

        log.info(
            "matched: %d simplify open, %d simplify closed, %d board",
            len(matched_simplify),
            sum(len(v) for v in closed_keys.values()),
            len(matched_boards),
        )
        conn = database.connect(dsn)
        try:
            database.require_schema(conn)
            new_rows = database.upsert_open(conn, matched_simplify + matched_boards)
            stats["new_rows"] = new_rows

            if mail_bucket is not None:
                drains.append(careerconnect.drain(
                    mail_bucket, lambda rows: _store_alerts(conn, config, rows), settings
                ))
                stats["new_rows"] += drains[-1].new

            for source, keys in closed_keys.items():
                if keys:
                    log.info("%s: closed %d", source, database.mark_closed(conn, source, keys))

            # Only boards that answered are eligible to age their postings out.
            seen_ids: dict[tuple[str, str], set[str]] = {}
            for posting in matched_boards:
                seen_ids.setdefault((posting.source, posting.board), set()).add(posting.source_id)
            aged = database.close_missing_boards(conn, fetched, seen_ids)
            log.info("new rows: %d, closed by absence: %d", new_rows, aged)

            if _env_flag("JOBSCOUT_SEED"):
                marked = database.seed(conn)
                log.info("seed mode: marked %d rows notified, pushed nothing", marked)
                return 0

            base = os.environ.get("NTFY_URL", "")
            topic = os.environ.get("NTFY_TOPIC", "")
            token = os.environ.get("NTFY_TOKEN", "")

            # Before the no-matches exit on purpose. A board pointed at the
            # wrong employer is most worth saying on exactly the quiet run
            # where nothing else is sent.
            if base and topic:
                for key, message in boards_source.NOTICES:
                    if database.notice_once(conn, key):
                        notify.push(
                            fetcher, base, topic, token,
                            "jobscout board needs checking", message,
                        )

            pending = database.pending(conn)
            if not pending:
                log.info("no new matches")
                return 0

            ranked = filters.rank(pending, config)
            if len(ranked) < len(pending):
                log.info("%d rows collapsed to %d jobs", len(pending), len(ranked))

            scored = [(row, *filters.score_breakdown(row, config)) for row in ranked]
            database.record_scores(
                conn, [(row["dedupe_key"], total, detail) for row, total, detail in scored]
            )

            # Below the floor a posting is kept and explained but never sent,
            # so a quiet week cannot eventually promote the dross.
            worthy = [row for row, total, _ in scored if total >= config.min_notify_score]
            dropped = len(scored) - len(worthy)

            # And a queue that never empties is a queue that grows forever.
            cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(
                days=config.notify_queue_days
            )
            fresh, stale = [], 0
            for row in worthy:
                seen = row.get("first_seen")
                if seen is not None and seen < cutoff:
                    stale += 1
                    continue
                fresh.append(row)
            if dropped or stale:
                log.info(
                    "%d below the score floor, %d older than %d days, neither sent",
                    dropped, stale, config.notify_queue_days,
                )

            # no ntfy at all is a choice, half of one is a mistake
            if not base and not topic:
                # count these as sent so turning ntfy on later
                # doesnt push the whole backlog at once
                database.mark_notified(conn, [key for row in fresh for key in row.get("duplicate_keys", [row["dedupe_key"]])])
                log.info("ntfy not set up; %d matches are in the dashboard only", len(fresh))
                return 0
            if not base or not topic:
                log.error("NTFY_URL/NTFY_TOPIC not set; %d matches unsent", len(fresh))
                return 4

            sending = fresh[: config.max_notify_per_run]
            held = fresh[config.max_notify_per_run :]

            for row in sending:
                title, body = notify.format_posting(row)
                if not notify.push(fetcher, base, topic, token, title, body, click=row["url"]):
                    return 5
            if held:
                # A summary so the backlog is visible, but the held rows stay
                # unnotified: they are the next run's first pushes rather than
                # something marked seen and never sent.
                title, body = notify.format_held(held)
                if not notify.push(fetcher, base, topic, token, title, body):
                    return 5

            database.mark_notified(conn, [key for row in sending
                                           for key in row.get("duplicate_keys", [row["dedupe_key"]])])
            stats["notified"] = len(sending)
            log.info(
                "notified %d matches, %d held for the next run", len(sending), len(held)
            )
        finally:
            conn.close()
    return 0


def _store_alerts(conn, config, postings) -> tuple[int, int]:
    # misses are stored already archived
    held = {}
    for posting in postings:
        why = filters.reject_reason(posting, config)
        if why:
            held[posting.dedupe_key] = why
    try:
        new = database.upsert_open(conn, postings, held=held)
    except Exception:
        # keep the connection usable
        conn.rollback()
        raise
    return new, len(held)


def cmd_check(args) -> int:
    """Hold a config to the documented behaviour.

    Run against the deployed configmap this is the drift guard: the two config
    files legitimately differ, so what is pinned is what they do, not what
    they contain.
    """
    import pathlib

    import yaml

    config = Config.load(args.config)
    cases_path = args.cases or (pathlib.Path(__file__).resolve().parents[2]
                                / "tests" / "contract_cases.yaml")
    cases = yaml.safe_load(pathlib.Path(cases_path).read_text())

    failures = []
    for title, expected in cases.get("titles", []):
        if filters.title_matches(title, config) is not expected:
            failures.append(f"title {title!r}: expected {expected}")
    for location, expected in cases.get("locations", []):
        if filters.location_matches(location, config) is not expected:
            failures.append(f"location {location!r}: expected {expected}")
    for title, employment, expected in cases.get("levels", []):
        posting = models.Posting(
            source="contract", company="", title=title, location="", url="",
            employment_type=employment,
        )
        if filters.posting_level_matches(posting, config) is not expected:
            failures.append(f"level {title!r} ({employment}): expected {expected}")

    total = sum(len(cases.get(k, [])) for k in ("titles", "locations", "levels"))
    for line in failures:
        log.error("%s", line)
    log.info("%d/%d contract cases pass", total - len(failures), total)
    return 1 if failures else 0


def cmd_release_held(args) -> int:
    """Re-check postings the filters archived on arrival against the current
    config, and move the ones that now pass back to the inbox.

    Held postings are archived for good otherwise, so loosening a filter would
    only ever help jobs that arrive after the change.
    """
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    config = Config.load(args.config)
    conn = database.connect(dsn)
    try:
        rows = database.held_postings(conn)
        passing = []
        for row in rows:
            posting = models.Posting(
                source=row["source"], company=row["company"], title=row["title"],
                location=row["location"] or "", url=row["url"] or "", terms=row["terms"] or "",
                board=row["board"], remote=bool(row["remote"]),
            )
            if filters.reject_reason(posting, config) is None:
                passing.append(row)
        for row in passing:
            log.info("passes now: %s | %s", row["company"], row["title"])
        if args.dry_run:
            log.info("held: %d, would release %d (dry run)", len(rows), len(passing))
            return 0
        released = database.release_held(conn, [row["dedupe_key"] for row in passing])
        log.info("held: %d, released %d to the inbox", len(rows), len(released))
    finally:
        conn.close()
    return 0


def cmd_export(args) -> int:
    """Dump every open posting as markdown, newest first.

    Seeding marks postings notified so they never push, which is right for a
    first run but would otherwise mean never hearing about the backlog at all.
    This is how the backlog gets read.
    """
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    conn = database.connect(dsn)
    try:
        rows = database.open_postings(conn, only_unnotified=False)
    finally:
        conn.close()

    # Newest first; unknown age sorts last rather than pretending to be new.
    rows.sort(key=lambda r: (r["age_days"] is None, r["age_days"] or 0))

    lines = [
        f"# jobscout matches ({len(rows)} open)",
        "",
        "| Age | Company | Role | Locations | Terms | Link |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        link = f"[apply]({row['url']})" if row["url"] else "-"
        lines.append(
            "| {age} | {company} | {title} | {location} | {terms} | {link} |".format(
                age=models.age_label(row["age_days"]),
                company=row["company"].replace("|", "/"),
                title=row["title"].replace("|", "/"),
                location=(row["location"] or "-").replace("|", "/"),
                terms=row["terms"] or "-",
                link=link,
            )
        )
    text = "\n".join(lines) + "\n"
    if args.out:
        with open(args.out, "w") as handle:
            handle.write(text)
        log.info("wrote %s (%d postings)", args.out, len(rows))
    else:
        sys.stdout.write(text)
    return 0


def cmd_discover(args) -> int:
    with Fetcher() as fetcher:
        result = discovery.discover(fetcher)
    payload = {
        "# generated by": "python -m jobscout discover-boards",
        "boards": {provider: [row["slug"] for row in rows] for provider, rows in result.items()},
        "board_companies": {
            provider: {row["slug"]: row["company"] for row in rows}
            for provider, rows in result.items()
        },
    }
    text = yaml.safe_dump(payload, sort_keys=False, allow_unicode=True, width=100)
    if args.out:
        with open(args.out, "w") as handle:
            handle.write(text)
        log.info("wrote %s", args.out)
    else:
        sys.stdout.write(text)
    return 0


def cmd_selftest(args) -> int:
    """Prove the image actually contains a working package.

    The unit tests run from the source tree, so they cannot catch a module that
    exists in git but was never copied into the image.
    """
    config = Config.load(args.config)
    from .models import Posting

    sample = Posting(
        source="simplify-s27",
        company="Acme",
        title="Cloud Infrastructure Intern",
        location="Austin, TX",
        url="https://boards.greenhouse.io/acme/jobs/123",
    )
    assert filters.keep(sample, config), "filter rejected a known-good posting"
    assert sample.dedupe_key == "greenhouse:123", sample.dedupe_key
    assert simplify.FILES and boards_source.PROVIDERS
    print(f"jobscout selftest ok: {len(boards_source.PROVIDERS)} providers, config loaded")
    return 0


def cmd_dashboard(args) -> int:
    """Serve the focused application workspace."""
    from .dashboard import serve

    dsn = os.environ.get("DATABASE_URL")
    if not args.demo and not dsn:
        log.error("DATABASE_URL is not set (or pass --demo for a local preview)")
        return 2
    serve(
        dsn=dsn,
        host=args.host,
        port=args.port,
        profile_path=args.profile,
        demo=args.demo,
    )
    return 0


def cmd_migrate(args) -> int:
    """Apply schema changes for the Argo CD PreSync Job."""
    from . import migrations

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    with database.connect(dsn) as conn:
        applied = migrations.run(conn)
    if applied:
        log.info("applied %d migration(s); database is current", len(applied))
    else:
        log.info("database is current")
    return 0


def cmd_refresh_icons(args) -> int:
    from . import company_icons

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    with database.connect(dsn) as conn:
        database.require_schema(conn)
        counts = company_icons.refresh(conn)
    log.info("company icons: checked %(checked)d, added %(added)d, unverified %(unverified)d", counts)
    return 0


def cmd_queue_overviews(args) -> int:
    from .dashboard import PostgresStore

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    store = PostgresStore(dsn)
    try:
        keys = [job["dedupe_key"] for job in store.jobs()]
        with database.connect(dsn) as conn:
            database.require_schema(conn)
            queued = database.enqueue_overviews(conn, keys)
        log.info("AI overviews: %d newly queued from %d visible jobs", queued, len(keys))
    finally:
        store.close()
    return 0


def cmd_process_overviews(args) -> int:
    from .overview import OverviewService
    from .overview_jobs import process

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    service = OverviewService(
        os.environ.get("JOBSCOUT_LLM_URL", "http://ollama.ai.svc.cluster.local:11434"),
        os.environ.get("JOBSCOUT_LLM_MODEL", "qwen3.5:9b"),
    )
    counts = process(dsn, service, limit=args.limit)
    log.info("AI overview batch: %(ready)d ready, %(retry)d retrying, %(failed)d failed", counts)
    return cmd_process_taglines(argparse.Namespace(limit=10, now=False))


def cmd_process_taglines(args) -> int:
    from . import tagline

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        log.error("DATABASE_URL is not set")
        return 2
    template = tagline.load_prompt(os.environ.get("JOBSCOUT_TAGLINE_PROMPT_FILE"))
    if template is None:
        log.info("taglines: no prompt file configured, skipping")
        return 0
    service = tagline.TaglineService(
        os.environ.get("JOBSCOUT_LLM_URL", "http://ollama.ai.svc.cluster.local:11434"),
        os.environ.get("JOBSCOUT_LLM_MODEL", "qwen3.5:9b"),
        template,
    )
    counts = tagline.process(
        dsn, service, limit=args.limit, force=getattr(args, "now", False),
        pause=float(os.environ.get("JOBSCOUT_TAGLINE_PAUSE", "3")),
        max_load=float(os.environ.get("JOBSCOUT_TAGLINE_MAX_LOAD", "6")),
    )
    log.info("taglines: %(ready)d ready, %(unclear)d unclear, %(retry)d retrying, %(stopped)d held back", counts)
    return 0


def cmd_schedule(args) -> int:
    from . import schedule

    if not os.environ.get("DATABASE_URL"):
        log.error("DATABASE_URL is not set")
        return 2
    try:
        return schedule.main()
    except ValueError as error:
        log.error("%s", error)
        return 2


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="jobscout")
    parser.add_argument("--config", default=None, help="path to filters YAML")
    parser.add_argument("-v", "--verbose", action="store_true")
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("run", help="fetch, filter, store, notify")
    check_parser = sub.add_parser("check", help="hold a config to the documented behaviour")
    check_parser.add_argument("--cases", default=None, help="path to contract cases YAML")
    discover_parser = sub.add_parser("discover-boards", help="derive and probe board slugs")
    discover_parser.add_argument("-o", "--out", help="write YAML here instead of stdout")
    release_parser = sub.add_parser("release-held", help="return held postings that now pass the filters to the inbox")
    release_parser.add_argument("--dry-run", action="store_true", help="list what would be released and change nothing")
    export_parser = sub.add_parser("export", help="dump open postings as markdown")
    export_parser.add_argument("-o", "--out", help="write markdown here instead of stdout")
    dashboard_parser = sub.add_parser("dashboard", help="serve the application workspace")
    dashboard_parser.add_argument("--host", default="0.0.0.0")
    dashboard_parser.add_argument("--port", default=8080, type=int)
    dashboard_parser.add_argument("--profile", default=None, help="path to profile YAML")
    dashboard_parser.add_argument("--demo", action="store_true", help="serve sample jobs without Postgres")
    sub.add_parser("migrate", help="apply database migrations and exit")
    sub.add_parser("refresh-icons", help="refresh verified company icons and exit")
    sub.add_parser("queue-overviews", help="queue an AI overview for every visible job")
    overview_parser = sub.add_parser("process-overviews", help="process queued AI overviews")
    overview_parser.add_argument("--limit", type=int, default=20)
    tagline_parser = sub.add_parser("process-taglines", help="write one-line posting taglines")
    tagline_parser.add_argument("--limit", type=int, default=10)
    tagline_parser.add_argument("--now", action="store_true", help="run outside the quiet morning window")
    sub.add_parser("selftest", help="import and filter smoke test")
    sub.add_parser("schedule", help="run scans and upkeep on a timer, for setups without CronJobs")

    args = parser.parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    return {
        "run": cmd_run,
        "discover-boards": cmd_discover,
        "export": cmd_export,
        "release-held": cmd_release_held,
        "selftest": cmd_selftest,
        "dashboard": cmd_dashboard,
        "migrate": cmd_migrate,
        "refresh-icons": cmd_refresh_icons,
        "queue-overviews": cmd_queue_overviews,
        "process-overviews": cmd_process_overviews,
        "process-taglines": cmd_process_taglines,
        "check": cmd_check,
        "schedule": cmd_schedule,
        None: cmd_run,
    }[args.command](args)


if __name__ == "__main__":
    raise SystemExit(main())
