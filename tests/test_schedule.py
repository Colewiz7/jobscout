import pytest

from jobscout import schedule


def test_parse_every_reads_units():
    assert schedule.parse_every("30m") == 1800
    assert schedule.parse_every("6h") == 21600
    assert schedule.parse_every(" 1d ") == 86400


@pytest.mark.parametrize("text", ["", "6", "h", "0m", "-5m", "6 hours", "1.5h"])
def test_parse_every_refuses_nonsense(text):
    with pytest.raises(ValueError):
        schedule.parse_every(text)


def test_overviews_only_run_with_an_llm():
    assert [task.name for task in schedule.tasks_from_env({})] == ["scan", "icons"]
    names = [task.name for task in schedule.tasks_from_env({"JOBSCOUT_LLM_URL": "http://llm:11434"})]
    assert names == ["scan", "icons", "overviews"]


def test_intervals_come_from_env():
    tasks = schedule.tasks_from_env({"JOBSCOUT_SCAN_EVERY": "2h", "JOBSCOUT_ICONS_EVERY": "15m"})
    assert [task.every for task in tasks] == [7200, 900]


def test_loop_runs_everything_at_start_then_on_its_own_interval():
    now = [0.0]
    ran = []
    tasks = [schedule.Task("scan", ["run"], 100), schedule.Task("icons", ["refresh-icons"], 30)]

    def sleep(seconds):
        now[0] += seconds

    def runner(task):
        ran.append((now[0], task.name))
        return 0

    schedule.loop(tasks, clock=lambda: now[0], sleep=sleep, runner=runner, rounds=5)
    assert ran == [(0, "scan"), (0, "icons"), (30, "icons"), (60, "icons"), (90, "icons"), (100, "scan")]


def test_a_failing_task_does_not_stop_the_others():
    now = [0.0]
    ran = []
    tasks = [schedule.Task("scan", ["run"], 10), schedule.Task("icons", ["refresh-icons"], 10)]

    def runner(task):
        ran.append(task.name)
        return 1

    schedule.loop(tasks, clock=lambda: now[0], sleep=lambda s: now.__setitem__(0, now[0] + s), runner=runner, rounds=2)
    assert ran == ["scan", "icons", "scan", "icons"]
