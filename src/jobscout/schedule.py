"""Run the scout's jobs on a timer when there is no Kubernetes CronJob."""
from __future__ import annotations

import dataclasses
import logging
import os
import re
import signal
import subprocess
import sys
import time

log = logging.getLogger(__name__)

UNITS = {"s": 1, "m": 60, "h": 3600, "d": 86400}


@dataclasses.dataclass
class Task:
    name: str
    args: list[str]
    every: float
    next_at: float = 0.0


def parse_every(text: str) -> float:
    match = re.fullmatch(r"\s*(\d+)\s*([smhd])\s*", text or "")
    if not match or int(match.group(1)) == 0:
        raise ValueError("expected a duration like 30m, 6h or 1d, got %r" % text)
    return int(match.group(1)) * UNITS[match.group(2)]


def tasks_from_env(env=os.environ) -> list[Task]:
    tasks = [
        Task("scan", ["run"], parse_every(env.get("JOBSCOUT_SCAN_EVERY", "6h"))),
        Task("icons", ["refresh-icons"], parse_every(env.get("JOBSCOUT_ICONS_EVERY", "1h"))),
    ]
    # overviews need an llm, skip without one
    if env.get("JOBSCOUT_LLM_URL"):
        tasks.append(Task("overviews", ["process-overviews"], parse_every(env.get("JOBSCOUT_OVERVIEWS_EVERY", "5m"))))
    return tasks


def due(tasks: list[Task], now: float) -> list[Task]:
    return [task for task in tasks if task.next_at <= now]


def run_task(task: Task) -> int:
    code = subprocess.call([sys.executable, "-m", "jobscout", *task.args])
    # 4 is a scan with no ntfy set
    if code not in (0, 4):
        log.warning("%s exited %d, trying again in %ds", task.name, code, task.every)
    return code


def loop(tasks: list[Task], *, clock=time.monotonic, sleep=time.sleep, runner=run_task, rounds: int | None = None) -> None:
    for task in tasks:
        task.next_at = clock()
    while rounds is None or rounds > 0:
        for task in due(tasks, clock()):
            log.info("running %s", task.name)
            runner(task)
            task.next_at = clock() + task.every
        if rounds is not None:
            rounds -= 1
        sleep(max(1.0, min(task.next_at for task in tasks) - clock()))


def main() -> int:
    # pid 1 in a container ignores sigterm otherwise
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    tasks = tasks_from_env()
    log.info("schedule: %s", ", ".join("%s every %ds" % (task.name, task.every) for task in tasks))
    loop(tasks)
    return 0
